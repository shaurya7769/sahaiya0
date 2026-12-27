import * as THREE from 'three';
import init from 'tinyusdz/tinyusdz.js';
import wasmUrl from 'tinyusdz/tinyusdz.wasm?url';

// In-browser USD reading with TinyUSDZ (Apache-2.0 / MIT, WebAssembly). It reads USDA, USDC
// and USDZ, but does not compose every reference or instance, so the studio prefers the
// OpenUSD bridge when it is running.

let nativePromise: Promise<any> | null = null;
const native = () => (nativePromise ??= init({ locateFile: () => wasmUrl }));

interface UsdNode {
  nodeType: string;
  primName: string;
  contentId?: number;
  localMatrix?: number[];
  children?: UsdNode[];
}

function sniffUpAxis(buf: Uint8Array): 'Y' | 'Z' | undefined {
  const head = new TextDecoder('latin1').decode(buf.subarray(0, Math.min(buf.length, 4096)));
  const m = head.match(/upAxis\s*=\s*"([YZ])"/);
  return m ? (m[1] as 'Y' | 'Z') : undefined;
}

export async function loadUsdWithTinyUsdz(buf: Uint8Array, name: string, defaultUp?: 'Y' | 'Z'): Promise<THREE.Object3D> {
  const mod = await native();
  const usd = new mod.TinyUSDZLoaderNative();
  if (!usd.loadFromBinary(buf, name)) throw new Error(String(usd.error?.() ?? 'parse failed'));

  const materials = new Map<number, THREE.Material>();
  const matFor = (id: number | undefined): THREE.Material => {
    const key = id ?? -1;
    let m = materials.get(key);
    if (!m) {
      const src = key >= 0 ? usd.getMaterial(key) : undefined;
      const c = src?.diffuseColor;
      m = new THREE.MeshStandardMaterial({
        color: c ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color('#a8b0bb'),
        roughness: src?.roughness ?? 0.6,
        metalness: src?.metallic ?? 0.05,
        side: THREE.DoubleSide,
      });
      materials.set(key, m);
    }
    return m;
  };

  const build = (n: UsdNode): THREE.Object3D => {
    let o: THREE.Object3D;
    if (n.nodeType === 'mesh' && n.contentId !== undefined) {
      const mesh = usd.getMesh(n.contentId);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(mesh.points, 3));
      g.setIndex(new THREE.BufferAttribute(mesh.faceVertexIndices, 1));
      if (mesh.normals && mesh.normals.length === mesh.points.length) g.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
      else g.computeVertexNormals();
      o = new THREE.Mesh(g, matFor(mesh.materialId));
    } else {
      o = new THREE.Group();
    }
    if (n.localMatrix && n.localMatrix.length === 16) {
      const a = n.localMatrix;
      // TinyUSDZ gives row-major matrices with translation in the last row (USD convention).
      const m = new THREE.Matrix4().set(a[0], a[4], a[8], a[12], a[1], a[5], a[9], a[13], a[2], a[6], a[10], a[14], a[3], a[7], a[11], a[15]);
      m.decompose(o.position, o.quaternion, o.scale);
    }
    o.name = n.primName;
    for (const c of n.children ?? []) o.add(build(c));
    return o;
  };

  const root = build(usd.getDefaultRootNode() as UsdNode);
  const up = sniffUpAxis(buf) ?? defaultUp;
  const out = new THREE.Group();
  if (up === 'Z') root.rotation.x = -Math.PI / 2;
  out.add(root);
  return out;
}
