import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
for (const f of process.argv.slice(2)) {
  try {
    const doc = await io.read(f); const sc = doc.getRoot().listScenes()[0]; const b = getBounds(sc);
    let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
    console.log(f.split('/').pop().padEnd(34), 'min', b.min.map(v => v.toFixed(3)).join(','), 'max', b.max.map(v => v.toFixed(3)).join(','), 'tris', Math.round(tris), 'nodes', doc.getRoot().listNodes().map(n => n.getName()).slice(0, 6).join('|'));
  } catch (e) { console.log(f, 'ERR', e.message.slice(0, 120)); }
}
