import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const RATIO = { skeleton: 0.6, insertions: 0.5, joints: 0.6, muscles: 0.38, cardio: 0.4, lymph: 0.6, nervous: 0.4, organs: 0.7, skin: 1.0 };
const dir = process.argv[2], out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
for (const [k, ratio] of Object.entries(RATIO)) {
  const doc = await io.read(`${dir}/${k}.raw.glb`);
  doc.setLogger({debug(){},info(){},warn(){},error(m){console.error(m)}});
  for (const m of doc.getRoot().listMaterials()) {
    for (const e of m.listExtensions()) m.setExtension(e.extensionName, null);
    m.setEmissiveFactor([0, 0, 0]).setMetallicFactor(0).setAlphaMode('OPAQUE');
    const c = m.getBaseColorFactor(); m.setBaseColorFactor([c[0], c[1], c[2], 1]);
  }
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName.startsWith('KHR_materials')) e.dispose();
  const steps = [dedup(), weld()];
  if (ratio < 1) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.0008 }));
  steps.push(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await doc.transform(...steps);
  let tris = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
  await io.write(`${out}/${k}.glb`, doc);
  console.log(k.padEnd(11), 'nodes', doc.getRoot().listNodes().length, 'tris', Math.round(tris), (fs.statSync(`${out}/${k}.glb`).size / 1e6).toFixed(2), 'MB');
}
