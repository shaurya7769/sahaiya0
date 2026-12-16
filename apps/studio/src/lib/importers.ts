// Everything a user can drop or pick: 3D assets (single or multi-file, zips), media for the
// environment, studio projects and bundles, World Packs, trained policies, and URLs.
import { unzipSync } from 'fflate';
import type { AssetRecord, MediaRecord, PolicyWeights, Project } from '../types';
import { useStudio } from '../store';
import { putBlob } from './storage';
import { ext, baseName } from './files';
import { newId, nowIso, assetEntity, transform } from './defaults';
import { formatOf, ASSET_EXTENSIONS } from '../assets/loaders';
import { mediaTypeOf } from '../assets/media';
import { importBundle, parseProject } from '../export/bundle';
import { isWorldPack, worldPackToProject } from '../export/world';
import { getViewport } from '../ui/viewportRef';

const MAIN_PRIORITY = ['urdf', 'gltf', 'glb', 'usdz', 'usd', 'usda', 'usdc', 'fbx', 'obj', 'dae', 'ply', 'stl'];

interface VFile {
  path: string;
  blob: Blob;
}

function relPath(f: File): string {
  return (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
}

async function expand(files: File[]): Promise<{ vfiles: VFile[]; projects: Project[] }> {
  const vfiles: VFile[] = [];
  const projects: Project[] = [];
  for (const f of files) {
    if (ext(f.name) === 'zip') {
      const buf = await f.arrayBuffer();
      const entries = unzipSync(new Uint8Array(buf));
      if (entries['project.json']) {
        projects.push(await importBundle(buf));
        continue;
      }
      for (const [path, bytes] of Object.entries(entries)) {
        if (path.endsWith('/') || path.includes('__MACOSX') || bytes.length === 0) continue;
        vfiles.push({ path, blob: new Blob([bytes as Uint8Array<ArrayBuffer>]) });
      }
    } else vfiles.push({ path: relPath(f), blob: f });
  }
  return { vfiles, projects };
}

export interface ImportResult {
  assets: AssetRecord[];
  media: MediaRecord[];
  project?: Project;
  policy?: PolicyWeights;
  skipped: string[];
}

/** Stores files in IndexedDB and registers them. Multi-file assets share one sibling map. */
export async function importFiles(files: File[], opts: { place?: boolean } = {}): Promise<ImportResult> {
  const st = useStudio.getState();
  const res: ImportResult = { assets: [], media: [], skipped: [] };
  const { vfiles, projects } = await expand(files);
  if (projects.length) res.project = projects[0];

  const jsons = vfiles.filter((v) => ext(v.path) === 'json');
  for (const j of jsons) {
    const text = await j.blob.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      res.skipped.push(j.path);
      continue;
    }
    const d = data as { format?: string };
    if (d.format === 'sahaiya-studio-project') res.project = parseProject(text);
    else if (d.format === 'sahaiya-mlp-v1') res.policy = data as PolicyWeights;
    else if (isWorldPack(data)) res.project = worldPackToProject(data);
    else if (ext(j.path) === 'json' && vfiles.some((v) => ext(v.path) === 'gltf')) continue; // glTF sidecar
    else res.skipped.push(j.path);
  }

  const media = vfiles.filter((v) => mediaTypeOf(v.path));
  const models = vfiles.filter((v) => formatOf(v.path));
  const others = vfiles.filter((v) => !mediaTypeOf(v.path) && !formatOf(v.path) && ext(v.path) !== 'json');

  // Pick main model files: a URDF or glTF owns the meshes/textures next to it.
  const owners = models.filter((m) => ['urdf', 'gltf', 'obj'].includes(ext(m.path)));
  const ownedPaths = new Set<string>();
  const sharedFiles: Record<string, string> = {};
  if (owners.length) {
    const urdfText = (await Promise.all(owners.filter((o) => ext(o.path) === 'urdf').map((o) => o.blob.text()))).join('\n').toLowerCase();
    for (const v of [...vfiles]) {
      if (owners.includes(v)) continue;
      const file = (v.path.split('/').pop() ?? v.path).toLowerCase();
      const isMeshForUrdf = !!urdfText && ['stl', 'dae', 'obj', 'glb', 'gltf'].includes(ext(v.path)) && urdfText.includes(file);
      const isSibling = ['bin', 'mtl', 'png', 'jpg', 'jpeg', 'webp', 'ktx2', 'tga'].includes(ext(v.path)) || isMeshForUrdf;
      if (!isSibling) continue;
      const key = `file:${newId('f')}:${v.path}`;
      await putBlob(key, v.blob);
      sharedFiles[v.path] = key;
      ownedPaths.add(v.path);
    }
  }
  const mains = models
    .filter((m) => !ownedPaths.has(m.path))
    .sort((a, b) => MAIN_PRIORITY.indexOf(ext(a.path)) - MAIN_PRIORITY.indexOf(ext(b.path)));
  for (const m of mains) {
    const format = formatOf(m.path)!;
    const key = `asset:${newId('a')}:${m.path}`;
    await putBlob(key, m.blob);
    const rec: AssetRecord = {
      id: newId('asset'),
      name: baseName(m.path),
      format,
      origin: 'import',
      blobKey: key,
      files: Object.keys(sharedFiles).length ? sharedFiles : undefined,
      bytes: m.blob.size,
      addedAt: nowIso(),
    };
    st.addAsset(rec);
    res.assets.push(rec);
  }
  for (const v of media) {
    if (ownedPaths.has(v.path)) continue;
    const type = mediaTypeOf(v.path)!;
    const key = `media:${newId('m')}:${v.path}`;
    await putBlob(key, v.blob);
    const rec: MediaRecord = { id: newId('media'), name: v.path.split('/').pop() ?? v.path, type, mime: v.blob.type || type, blobKey: key, bytes: v.blob.size, addedAt: nowIso() };
    st.addMedia(rec);
    res.media.push(rec);
  }
  for (const o of others) if (!ownedPaths.has(o.path)) res.skipped.push(o.path);

  if (opts.place) placeAssets(res.assets);
  return res;
}

export function placeAssets(assets: AssetRecord[]): void {
  const st = useStudio.getState();
  const vp = getViewport();
  const at = vp?.dropPoint() ?? [0, 0, 0];
  const taken = st.project.entities.map((e) => e.transform.position);
  const ents = assets.map((a) => {
    // step sideways until the spot is clear of other objects
    let x = at[0];
    for (let k = 0; k < 40 && taken.some((p) => Math.hypot(p[0] - x, p[2] - at[2]) < 0.9); k++) x += 1.0;
    taken.push([x, 0, at[2]]);
    return assetEntity(a.id, a.name, { transform: transform([x, 0, at[2]]), source: { generator: 'import' } });
  });
  if (ents.length) st.addEntities(ents);
}

export async function importUrl(url: string): Promise<AssetRecord | MediaRecord> {
  const st = useStudio.getState();
  const u = new URL(url);
  const name = decodeURIComponent(u.pathname.split('/').pop() || 'remote');
  const mt = mediaTypeOf(name);
  if (mt) {
    const m: MediaRecord = { id: newId('media'), name, type: mt, mime: mt, url, addedAt: nowIso() };
    st.addMedia(m);
    return m;
  }
  const format = formatOf(name);
  if (!format) throw new Error(`Unsupported file type. Supported: ${ASSET_EXTENSIONS.join(', ')} and images, HDR/EXR, video.`);
  const rec: AssetRecord = { id: newId('asset'), name: baseName(name), format, origin: 'url', url, addedAt: nowIso() };
  st.addAsset(rec);
  return rec;
}

export const IMPORT_ACCEPT = [
  ...ASSET_EXTENSIONS.map((e) => `.${e}`),
  '.bin', '.mtl', '.zip', '.json',
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif', '.hdr', '.exr', '.mp4', '.webm', '.mov', '.ogv', '.mp3', '.wav', '.ogg', '.m4a',
].join(',');
