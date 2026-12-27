// Shrinks baked SimReady GLBs for the web: merge, weld, simplify to a triangle budget,
// quantize and meshopt-compress. Usage: node tools/simready/optimize.mjs <dir> [maxTriangles]
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, flatten, join as joinMeshes, prune, quantize, simplify, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const dir = process.argv[2];
const budget = Number(process.argv[3] ?? 12000);
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

function triangles(doc) {
  let n = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  return n;
}

for (const f of (await readdir(dir)).filter((x) => x.endsWith('.glb'))) {
  const path = join(dir, f);
  const before = (await stat(path)).size;
  const doc = await io.read(path);
  await doc.transform(dedup(), flatten(), joinMeshes(), weld());
  const tris = triangles(doc);
  if (tris > budget) {
    // Lower the ratio until the budget is met, keeping the error bound small for silhouettes.
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / tris, error: 0.01, lockBorder: false }));
  }
  await doc.transform(prune(), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(path, doc);
  const after = (await stat(path)).size;
  console.log(`${f}: ${Math.round(tris)} -> ${Math.round(triangles(doc))} triangles, ${(before / 1024).toFixed(0)} -> ${(after / 1024).toFixed(0)} KB`);
}
