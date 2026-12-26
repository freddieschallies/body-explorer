import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, meshopt, flatten, join, mergeDocuments, unpartition } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
const quiet = { debug() {}, info() {}, warn() {}, error(m) { console.error(m); } };
const SRC = '../src/hra/VH_Female', OUT = '../app/models';
const uni = (a, b) => ({ min: a.min.map((v, i) => Math.min(v, b.min[i])), max: a.max.map((v, i) => Math.max(v, b.max[i])) });
const ctr = b => b.min.map((v, i) => (v + b.max[i]) / 2);

// where the pelvis sits in each body
const male = await io.read(`${OUT}/skeleton.glb`);
let mp = null;
for (const n of male.getRoot().listNodes()) if (/^(Hip bone|Sacrum|Coccyx)/.test(n.getName())) { const b = getBounds(n); if (isFinite(b.min[0])) mp = mp ? uni(mp, b) : b; }
const fpDoc = await io.read(`${SRC}/v1.2/VH_F_Pelvis.glb`);
const fp = getBounds(fpDoc.getRoot().listScenes()[0]);
const mskin = getBounds((await io.read(`${OUT}/skin.glb`)).getRoot().listScenes()[0]);
const fskinDoc = await io.read(`${SRC}/v1.3/VH_F_skin.glb`);
const fskin = getBounds(fskinDoc.getRoot().listScenes()[0]);
console.log('male pelvis', mp.min.map(v => v.toFixed(3)), mp.max.map(v => v.toFixed(3)), 'female pelvis', fp.min.map(v => v.toFixed(3)), fp.max.map(v => v.toFixed(3)));
// pelvic organs: scale so the female pelvis matches the width of this skeleton's pelvis, then centre it there
const sP = (mp.max[0] - mp.min[0]) / (fp.max[0] - fp.min[0]), cM = ctr(mp), cF = ctr(fp);
const TP = { s: sP, t: cM.map((v, i) => v - cF[i] * sP) };
// body surface and breasts: scale by height, feet on the floor, centred
const sS = (mskin.max[1] - mskin.min[1]) / (fskin.max[1] - fskin.min[1]), cs = ctr(fskin), cm = ctr(mskin);
const TS = { s: sS, t: [cm[0] - cs[0] * sS, mskin.min[1] - fskin.min[1] * sS, cm[2] - cs[2] * sS] };
console.log('pelvic scale', sP.toFixed(3), 'surface scale', sS.toFixed(3));

async function part(file, id, color, T, ratio, target = null, error = 0.002, keep = null) {
  const doc = typeof file === 'string' ? await io.read(`${SRC}/${file}`) : file;
  doc.setLogger(quiet);
  if (keep) for (const n of doc.getRoot().listNodes()) if (n.getMesh() && !keep.test(n.getName())) n.setMesh(null);
  for (const m of doc.getRoot().listMaterials()) m.dispose();
  const mat = doc.createMaterial(id).setBaseColorFactor([...color, 1]).setRoughnessFactor(0.5).setMetallicFactor(0);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { p.setMaterial(mat); for (const s of p.listSemantics()) if (!['POSITION', 'NORMAL'].includes(s)) p.setAttribute(s, null); }
  await doc.transform(flatten(), join(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error, lockBorder: false }), prune());
  const sc = doc.getRoot().listScenes()[0];
  const wrap = doc.createNode(id).setScale([T.s, T.s, T.s]).setTranslation(T.t);
  for (const c of sc.listChildren()) { sc.removeChild(c); wrap.addChild(c); }
  sc.addChild(wrap);
  if (target) { mergeDocuments(target, doc); const scenes = target.getRoot().listScenes(); for (const s of scenes.slice(1)) { for (const c of s.listChildren()) scenes[0].addChild(c); s.dispose(); } }
  const b = getBounds(wrap);
  let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
  console.log(id.padEnd(34), b.min.map(v => v.toFixed(3)).join(','), '|', b.max.map(v => v.toFixed(3)).join(','), 'tris', tris);
  return doc;
}
const organs = await part('v1.2/VH_F_Uterus.glb', 'Uterus', [0.85, 0.5, 0.5], TP, 0.4);
await part('v1.2/VH_F_Ovary_L.glb', 'Ovary.l', [0.93, 0.8, 0.66], TP, 1, organs);
await part('v1.2/VH_F_Ovary_R.glb', 'Ovary.r', [0.93, 0.8, 0.66], TP, 1, organs);
await part('v1.2/VH_F_Fallopian_Tube_L.glb', 'Uterine tube.l', [0.9, 0.62, 0.62], TP, 0.5, organs);
await part('v1.2/VH_F_Fallopian_Tube_R.glb', 'Uterine tube.r', [0.9, 0.62, 0.62], TP, 0.5, organs);
await part('v1.2/VH_F_Vagina.glb', 'Vagina', [0.86, 0.56, 0.6], TP, 0.6, organs);
await part('v1.2/VH_F_Ligaments_Uterus_Ovaries.glb', 'Ligaments of uterus and ovaries', [0.93, 0.87, 0.8], TP, 0.25, organs);
await part('v1.3/VH_F_mammary_gland_L.glb', 'Breast.l', [0.92, 0.74, 0.62], TS, 0.25, organs, 0.01, /fat|nipple|areola_[LR]$/i);
await part('v1.3/VH_F_mammary_gland_R.glb', 'Breast.r', [0.92, 0.74, 0.62], TS, 0.25, organs, 0.01, /fat|nipple|areola_[LR]$/i);
organs.setLogger(quiet);
await organs.transform(unpartition(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(`${OUT}/female.glb`, organs);
const skin = await part(fskinDoc, 'Female body surface', [0.85, 0.66, 0.54], TS, 0.2);
await skin.transform(unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(`${OUT}/fskin.glb`, skin);
