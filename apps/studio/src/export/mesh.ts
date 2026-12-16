// Mesh-format exporters built on three.js: GLB, glTF, OBJ, STL, PLY, USDZ.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { PLYExporter } from 'three/examples/jsm/exporters/PLYExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';

export type MeshFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'ply' | 'usdz';

export const MESH_FORMATS: { id: MeshFormat; label: string; mime: string }[] = [
  { id: 'glb', label: 'glTF binary (.glb)', mime: 'model/gltf-binary' },
  { id: 'gltf', label: 'glTF JSON (.gltf)', mime: 'model/gltf+json' },
  { id: 'obj', label: 'Wavefront (.obj)', mime: 'text/plain' },
  { id: 'stl', label: 'STL (.stl)', mime: 'model/stl' },
  { id: 'ply', label: 'PLY (.ply)', mime: 'application/octet-stream' },
  { id: 'usdz', label: 'USDZ (.usdz)', mime: 'model/vnd.usdz+zip' },
];

/** Copy without helpers, invisible nodes or video textures (exporters can't serialise those). */
function clean(root: THREE.Object3D): THREE.Object3D {
  const c = root.clone(true);
  const drop: THREE.Object3D[] = [];
  c.traverse((n) => {
    if (!n.visible || n.name === 'forward_marker' || (n as THREE.Line).isLine || (n as THREE.Points).isPoints) drop.push(n);
    const m = n as THREE.Mesh;
    if (m.isMesh) {
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mat) => {
        const mm = (mat as THREE.MeshStandardMaterial).clone();
        if (mm.map && (mm.map as THREE.VideoTexture).isVideoTexture) mm.map = null;
        return mm;
      });
      m.material = Array.isArray(m.material) ? mats : mats[0];
    }
  });
  for (const n of drop) n.parent?.remove(n);
  return c;
}

export async function exportMesh(root: THREE.Object3D, format: MeshFormat): Promise<Blob> {
  const obj = clean(root);
  obj.updateMatrixWorld(true);
  switch (format) {
    case 'glb': {
      const buf = (await new GLTFExporter().parseAsync(obj, { binary: true, onlyVisible: true })) as ArrayBuffer;
      return new Blob([buf], { type: 'model/gltf-binary' });
    }
    case 'gltf': {
      const json = await new GLTFExporter().parseAsync(obj, { binary: false, onlyVisible: true, embedImages: true });
      return new Blob([JSON.stringify(json)], { type: 'model/gltf+json' });
    }
    case 'obj':
      return new Blob([new OBJExporter().parse(obj)], { type: 'text/plain' });
    case 'stl': {
      const dv = new STLExporter().parse(obj, { binary: true }) as DataView;
      return new Blob([dv.buffer as ArrayBuffer], { type: 'model/stl' });
    }
    case 'ply':
      return new Promise((resolve) =>
        new PLYExporter().parse(obj, (res) => resolve(new Blob([res as ArrayBuffer], { type: 'application/octet-stream' })), { binary: true }),
      );
    case 'usdz': {
      const arr = await new USDZExporter().parseAsync(obj);
      return new Blob([arr as Uint8Array<ArrayBuffer>], { type: 'model/vnd.usdz+zip' });
    }
  }
}
