// Project save/load (JSON and .sahaiya.zip bundles with every imported file) and the
// "Export everything" zip that writes each part of the project in every supported format.
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import type * as THREE from 'three';
import type { Project } from '../types';
import { getBlob, putBlob } from '../lib/storage';
import { ext, slug } from '../lib/files';
import { exportMesh, type MeshFormat } from './mesh';
import { projectToUsda } from './usda';
import { projectToSdfWorld, projectToMjcf, projectToWorldPack } from './world';
import { robotToUrdf, robotToSdf, robotToMjcf } from './robot';
import { trainingCsv, envConfigJson, policyJson, pythonPackage } from './policy';
import { projectToEnvSpec } from '../rl/spec';

export interface SceneSource {
  exportRoot(onlyId?: string): THREE.Object3D;
  objectOf(id: string): THREE.Object3D | undefined;
}

export function projectJson(p: Project): string {
  return JSON.stringify(p, null, 2);
}

export function parseProject(text: string): Project {
  const p = JSON.parse(text) as Project;
  if (p.format !== 'sahaiya-studio-project') throw new Error('Not a SAHAIYA Studio project file');
  return p;
}

function storedKeys(p: Project): { key: string; name: string }[] {
  const out: { key: string; name: string }[] = [];
  for (const a of p.assets) {
    if (a.blobKey) out.push({ key: a.blobKey, name: `${a.name}.${a.format === 'usd' && a.blobKey.endsWith('.glb') ? 'glb' : a.format}` });
    for (const [path, key] of Object.entries(a.files ?? {})) out.push({ key, name: path });
  }
  for (const m of p.media) if (m.blobKey) out.push({ key: m.blobKey, name: m.name });
  return out;
}

/** .sahaiya.zip: project.json + files/<key> for every imported asset and media file. */
export async function projectBundle(p: Project): Promise<Blob> {
  const entries: Record<string, Uint8Array> = { 'project.json': strToU8(projectJson(p)) };
  const index: Record<string, string> = {};
  for (const { key, name } of storedKeys(p)) {
    const b = await getBlob(key);
    if (!b) continue;
    const path = `files/${encodeURIComponent(key)}`;
    entries[path] = new Uint8Array(await b.arrayBuffer());
    index[key] = name;
  }
  entries['files/index.json'] = strToU8(JSON.stringify(index, null, 2));
  return new Blob([zipSync(entries, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

export async function importBundle(data: ArrayBuffer): Promise<Project> {
  const files = unzipSync(new Uint8Array(data));
  const pj = files['project.json'];
  if (!pj) throw new Error('The zip has no project.json');
  const p = parseProject(strFromU8(pj));
  for (const [path, bytes] of Object.entries(files)) {
    if (!path.startsWith('files/') || path === 'files/index.json') continue;
    const key = decodeURIComponent(path.slice('files/'.length));
    await putBlob(key, new Blob([bytes as Uint8Array<ArrayBuffer>]));
  }
  return p;
}

export interface ExportAllProgress {
  (step: string): void;
}

/** One zip with every part of the project in every format. */
export async function exportEverything(p: Project, scene: SceneSource, progress: ExportAllProgress = () => {}): Promise<Blob> {
  const out: Record<string, Uint8Array> = {};
  const put = (path: string, data: string | Uint8Array) => (out[path] = typeof data === 'string' ? strToU8(data) : data);
  const blobBytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  const base = slug(p.name);

  progress('project');
  put(`project/${base}.project.json`, projectJson(p));

  progress('scene meshes');
  const root = scene.exportRoot();
  for (const fmt of ['glb', 'gltf', 'obj', 'stl', 'ply', 'usdz'] as MeshFormat[]) {
    try {
      put(`scene/${base}.${fmt}`, await blobBytes(await exportMesh(root, fmt)));
    } catch (e) {
      put(`scene/${base}.${fmt}.error.txt`, String((e as Error).message));
    }
  }

  progress('simulator formats');
  // Per-asset meshes so SDF and MJCF reference real geometry.
  const glbPaths: Record<string, string> = {};
  const stlPaths: Record<string, string> = {};
  for (const a of p.assets) {
    const ent = p.entities.find((e) => e.kind === 'asset' && e.assetId === a.id);
    const obj = ent && scene.objectOf(ent.id);
    if (!ent || !obj) continue;
    const single = scene.exportRoot(ent.id);
    const name = slug(a.name);
    try {
      put(`simulators/meshes/${name}.glb`, await blobBytes(await exportMesh(single, 'glb')));
      glbPaths[a.id] = `meshes/${name}.glb`;
      put(`simulators/meshes/${name}.stl`, await blobBytes(await exportMesh(single, 'stl')));
      stlPaths[a.id] = `meshes/${name}.stl`;
    } catch {
      /* keep the box fallback */
    }
  }
  put(`simulators/${base}.usda`, projectToUsda(p, { objectOf: (id) => scene.objectOf(id) }));
  put(`simulators/${base}.sdf`, projectToSdfWorld(p, { meshPaths: glbPaths }));
  put(`simulators/${base}.mjcf.xml`, projectToMjcf(p, { meshPaths: stlPaths }));
  put(`simulators/${base}.worldpack.json`, JSON.stringify(projectToWorldPack(p), null, 2));

  progress('robots');
  for (const e of p.entities) {
    if (e.kind !== 'robot') continue;
    const n = slug(e.name);
    put(`robots/${n}/${n}.urdf`, robotToUrdf(e.robot));
    put(`robots/${n}/${n}.sdf`, robotToSdf(e.robot));
    put(`robots/${n}/${n}.mjcf.xml`, robotToMjcf(e.robot));
    put(`robots/${n}/${n}.usda`, projectToUsda(p, { onlyId: e.id }));
    put(`robots/${n}/${n}.spec.json`, JSON.stringify(e.robot, null, 2));
    try {
      put(`robots/${n}/${n}.glb`, await blobBytes(await exportMesh(scene.exportRoot(e.id), 'glb')));
    } catch {
      /* ignore */
    }
  }

  progress('reinforcement learning');
  try {
    const spec = projectToEnvSpec(p);
    put('rl/env.json', envConfigJson(spec, p));
    put('rl/sahaiya_nav.py', pythonPackage(spec, p.policy));
  } catch (e) {
    put('rl/README.txt', `No RL environment: ${(e as Error).message}`);
  }
  if (p.policy) put('rl/policy.json', policyJson(p.policy));
  if (p.training.length) put('rl/training.csv', trainingCsv(p.training));

  progress('media and imported assets');
  for (const { key, name } of storedKeys(p)) {
    const b = await getBlob(key);
    if (!b) continue;
    const folder = p.media.some((m) => m.blobKey === key) ? 'media' : 'assets';
    const e = ext(name);
    put(`${folder}/${slug(name.replace(/\.[^.]+$/, ''))}${e ? '.' + e : ''}`, await blobBytes(b));
  }
  put(
    'README.txt',
    [
      `${p.name}: exported from SAHAIYA Sim Studio on ${new Date().toISOString()}`,
      '',
      'project/     studio project (re-import with Open project)',
      'scene/       whole scene as GLB, glTF, OBJ, STL, PLY, USDZ',
      'simulators/  USDA with UsdPhysics (Isaac Sim), SDF world (Gazebo), MJCF (MuJoCo), World Pack (SAHAIYA sim)',
      'robots/      each robot as URDF, SDF, MJCF, USDA, GLB and its spec',
      'rl/          environment spec, Python Gymnasium env + policy runner, policy weights, training curve',
      'media/       imported images, HDRIs and videos',
      'assets/      imported 3D files',
      '',
      'All simulator formats are Z-up, metres. The studio is Y-up; conversion is done on export.',
    ].join('\n'),
  );
  progress('zipping');
  return new Blob([zipSync(out, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}
