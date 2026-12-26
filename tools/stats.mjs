import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let tot=0;
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  let tris=0, prims=0, verts=0;
  const meshes = doc.getRoot().listMeshes();
  for (const m of meshes) for (const p of m.listPrimitives()) { prims++; const idx=p.getIndices(); const pos=p.getAttribute('POSITION'); verts+=pos.getCount(); tris += (idx? idx.getCount(): pos.getCount())/3; }
  const nodes = doc.getRoot().listNodes().length;
  const mats = doc.getRoot().listMaterials().length;
  tot+=tris;
  console.log(f.split('/').pop().padEnd(22), 'nodes',nodes,'meshes',meshes.length,'prims',prims,'mats',mats,'verts',verts,'tris',Math.round(tris));
}
console.log('TOTAL tris', Math.round(tot));
