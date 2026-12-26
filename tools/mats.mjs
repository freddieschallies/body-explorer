import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  console.log('##', f.split('/').pop(), 'ext:', doc.getRoot().listExtensionsUsed().map(e=>e.extensionName).join(','));
  for (const m of doc.getRoot().listMaterials().slice(0, 9)) {
    console.log('  ', m.getName().padEnd(22), 'base', m.getBaseColorFactor().map(x=>x.toFixed(2)).join(' '), 'emis', m.getEmissiveFactor().map(x=>x.toFixed(2)).join(' '), 'rough', m.getRoughnessFactor().toFixed(2), 'metal', m.getMetallicFactor().toFixed(2), 'alpha', m.getAlphaMode(), 'ds', m.getDoubleSided(), Object.keys(m.listExtensions().map(e=>e.extensionName)));
  }
}
