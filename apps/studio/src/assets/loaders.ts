import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import URDFLoader from 'urdf-loader';
import type { AssetFormat, AssetRecord, Vec3 } from '../types';
import { blobUrl, getBlob } from '../lib/storage';
import { ext } from '../lib/files';
import { convertWithBridge, convertBlobWithBridge } from './bridge';

export const ASSET_EXTENSIONS: AssetFormat[] = ['glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'dae', 'usdz', 'usd', 'usda', 'usdc', 'urdf'];
export const isUsd = (f: string) => f === 'usd' || f === 'usda' || f === 'usdc' || f === 'usdz';

const cache = new Map<string, Promise<THREE.Object3D>>();

/** Loads (once) and returns a fresh clone of the asset's 3D object. */
export async function instantiateAsset(rec: AssetRecord, opts: { bridgeUrl: string; bridgeOnline: boolean }): Promise<THREE.Object3D> {
  let p = cache.get(rec.id);
  if (!p) {
    p = loadAsset(rec, opts)
      .catch((err) => {
        // A library asset that cannot be fetched (offline, blocked) still shows as its true-size box.
        if (rec.usdUrl && rec.bounds) return placeholderBox(rec.bounds, rec.name);
        throw err;
      })
      .then(prepare);
    cache.set(rec.id, p);
    p.catch(() => cache.delete(rec.id));
  }
  const base = await p;
  return cloneDeep(base);
}

export function forgetAsset(id: string): void {
  cache.delete(id);
}

function cloneDeep(o: THREE.Object3D): THREE.Object3D {
  const c = o.clone(true);
  c.traverse((n) => {
    const m = n as THREE.Mesh;
    if (m.isMesh) {
      m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
    }
  });
  return c;
}

/** Shadows on, and the object's origin moved to the centre of its footprint at floor level. */
function prepare(o: THREE.Object3D): THREE.Object3D {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  o.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o);
  const wrapper = new THREE.Group();
  wrapper.name = o.name || 'asset';
  if (!box.isEmpty()) {
    const c = box.getCenter(new THREE.Vector3());
    o.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  }
  wrapper.add(o);
  return wrapper;
}

function placeholderBox(b: Vec3, name: string): THREE.Object3D {
  const m = new THREE.Mesh(new THREE.BoxGeometry(b[0], b[1], b[2]), new THREE.MeshStandardMaterial({ color: '#9aa4b2', roughness: 0.8, transparent: true, opacity: 0.6 }));
  m.position.y = b[1] / 2;
  m.name = `${name} (placeholder)`;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

export function boundsOf(o: THREE.Object3D): Vec3 {
  const b = new THREE.Box3().setFromObject(o);
  if (b.isEmpty()) return [0, 0, 0];
  const s = b.getSize(new THREE.Vector3());
  return [+s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3)];
}

async function sourceUrl(rec: AssetRecord): Promise<string> {
  if (rec.blobKey) {
    const u = await blobUrl(rec.blobKey);
    if (u) return u;
  }
  if (rec.url) return rec.url;
  throw new Error(`No file stored for ${rec.name}`);
}

/** URL modifier so multi-file formats (glTF + bin, OBJ + MTL, URDF + meshes) find their siblings. */
async function siblingManager(rec: AssetRecord): Promise<THREE.LoadingManager> {
  const manager = new THREE.LoadingManager();
  if (!rec.files) return manager;
  const map = new Map<string, string>();
  for (const [path, key] of Object.entries(rec.files)) {
    const u = await blobUrl(key);
    if (u) {
      map.set(path.toLowerCase(), u);
      map.set((path.split('/').pop() ?? path).toLowerCase(), u);
    }
  }
  manager.setURLModifier((url) => {
    const clean = decodeURIComponent(url).replace(/^package:\/\/[^/]+\//, '').replace(/^blob:[^/]+\/\/[^/]+\//, '').replace(/^\.?\//, '');
    const hit = map.get(clean.toLowerCase()) ?? map.get((clean.split('/').pop() ?? clean).toLowerCase());
    return hit ?? url;
  });
  return manager;
}

async function loadAsset(rec: AssetRecord, opts: { bridgeUrl: string; bridgeOnline: boolean }): Promise<THREE.Object3D> {
  const format = rec.format;
  const manager = await siblingManager(rec);
  const url = await sourceUrl(rec);

  switch (format) {
    case 'glb':
    case 'gltf': {
      const g = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
      return g.scene;
    }
    case 'obj': {
      const loader = new OBJLoader(manager);
      const mtlKey = rec.files && Object.keys(rec.files).find((k) => ext(k) === 'mtl');
      if (mtlKey && rec.files) {
        const mtlUrl = await blobUrl(rec.files[mtlKey]);
        if (mtlUrl) {
          const mats = await new MTLLoader(manager).loadAsync(mtlUrl);
          mats.preload();
          loader.setMaterials(mats);
        }
      }
      return loader.loadAsync(url);
    }
    case 'fbx':
      return new FBXLoader(manager).loadAsync(url);
    case 'stl': {
      const geo = await new STLLoader(manager).loadAsync(url);
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#a8b0bb', roughness: 0.6 }));
    }
    case 'ply': {
      const geo = await new PLYLoader(manager).loadAsync(url);
      geo.computeVertexNormals();
      const hasColor = !!geo.getAttribute('color');
      return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: hasColor ? '#ffffff' : '#a8b0bb', vertexColors: hasColor }));
    }
    case 'dae': {
      const d = await new ColladaLoader(manager).loadAsync(url);
      if (!d) throw new Error('Collada file could not be read');
      return d.scene;
    }
    case 'urdf':
      return loadUrdf(url, manager);
    case 'usdz':
    case 'usd':
    case 'usda':
    case 'usdc':
      return loadUsd(rec, url, opts);
    default:
      throw new Error(`Unsupported format: ${format}`);
  }
}

async function loadUrdf(url: string, manager: THREE.LoadingManager): Promise<THREE.Object3D> {
  // Count outstanding loads ourselves: URDFLoader returns before its meshes finish.
  let pending = 0;
  const start = manager.itemStart.bind(manager);
  const end = manager.itemEnd.bind(manager);
  manager.itemStart = (u: string) => {
    pending++;
    start(u);
  };
  manager.itemEnd = (u: string) => {
    pending--;
    end(u);
  };
  const loader = new URDFLoader(manager);
  loader.parseCollision = false;
  const robot = await new Promise<THREE.Object3D>((resolve, reject) => {
    loader.load(url, (r) => resolve(r), undefined, (e) => reject(e instanceof Error ? e : new Error(String(e))));
  });
  // URDF is Z-up; wait for meshes (they load after the robot object is returned).
  await new Promise((r) => {
    manager.onLoad = () => r(null);
    if (pending <= 0) r(null);
    setTimeout(() => r(null), 20000);
  });
  robot.rotation.x = -Math.PI / 2;
  const g = new THREE.Group();
  g.add(robot);
  return g;
}

async function loadUsd(rec: AssetRecord, url: string, opts: { bridgeUrl: string; bridgeOnline: boolean }): Promise<THREE.Object3D> {
  const errors: string[] = [];
  // 1. The local OpenUSD bridge composes references, payloads and instancing exactly.
  if (opts.bridgeOnline) {
    try {
      const glb = rec.url && !rec.blobKey
        ? await convertWithBridge(opts.bridgeUrl, rec.url)
        : await convertBlobWithBridge(opts.bridgeUrl, (await getBlob(rec.blobKey!))!, rec.name.endsWith(`.${rec.format}`) ? rec.name : `${rec.name}.${rec.format}`);
      const g = await new GLTFLoader().parseAsync(await glb.arrayBuffer(), '');
      return g.scene;
    } catch (e) {
      errors.push(`USD bridge: ${(e as Error).message}`);
    }
  }
  // 2. three.js reads USDZ with USDA inside.
  if (rec.format === 'usdz' || rec.format === 'usda') {
    try {
      const o = await new USDLoader().loadAsync(url);
      if (countMeshes(o) > 0) return o;
    } catch (e) {
      errors.push(`three.js USD: ${(e as Error).message}`);
    }
  }
  // 3. TinyUSDZ (WebAssembly) reads many binary .usd/.usdc files in the browser.
  try {
    const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const { loadUsdWithTinyUsdz } = await import('./tinyusd');
    const o = await loadUsdWithTinyUsdz(buf, rec.name, rec.origin === 'nvidia' ? 'Z' : undefined);
    if (countMeshes(o) > 0) return o;
    errors.push('TinyUSDZ: the file composes its meshes from other files or instances');
  } catch (e) {
    errors.push(`TinyUSDZ: ${(e as Error).message}`);
  }
  throw new Error(
    `Could not open ${rec.name} in the browser. ${errors.join(' | ')}. ` +
      (opts.bridgeOnline ? '' : 'Start the USD bridge (tools/usd-bridge) for full OpenUSD support.'),
  );
}

export function countMeshes(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) n++;
  });
  return n;
}

export function formatOf(name: string): AssetFormat | undefined {
  const e = ext(name) as AssetFormat;
  return ASSET_EXTENSIONS.includes(e) ? e : undefined;
}
