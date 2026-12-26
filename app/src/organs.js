// Organ-by-organ tissue scenes. Simplified teaching models drawn by code.
import * as THREE from 'three';
import { mat, glass, V, rng, tag, tube, sphere, rod, instances, stripes } from './util.js';

const PI = Math.PI;
const box = (w, h, d, color, pos) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color.isMaterial ? color : mat(color)); m.position.copy(pos); return m; };
const post = (r, h, color, pos, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 16), color.isMaterial ? color : mat(color)); m.position.copy(pos); return m; };
// a stack of labelled layers, like a slice through a wall. rows: [y0, y1, colour, name, text, next]
function layers(g, W, D, rows) {
  for (const [y0, y1, c, n, t, nx] of rows) g.add(tag(box(W, y1 - y0, D, c, V(0, (y0 + y1) / 2, 0)), n, t, nx));
}
const MUSCLE = 'Smooth muscle. You cannot control it by will; it works on its own.';

export function cardiac() {
  const g = new THREE.Group(), R = rng(41);
  const tex = stripes(); tex.repeat.set(1, 3);
  const cm = mat(0xffffff, { map: tex, transparent: true, opacity: 0.72 });
  const discs = [], nuc = [], rows = [-2.2, -1.1, 0, 1.1, 2.2];
  rows.forEach((y, ri) => {
    let x = -5.2 + (ri % 2) * 0.8;
    for (let k = 0; k < 6; k++) {
      const len = 1.5 + R() * 0.5, cx = x + len / 2, mid = ri === 2 && k === 3;
      g.add(tag(rod(0.46, len - 0.05, cm, V(cx, y, 0)), 'Heart muscle cell', mid ? 'One heart muscle cell. It is striped like ordinary muscle because it uses the same sliding filaments. Zoom in to see them.' : 'Short, thick cells joined end to end and side to side into a net. Each has its own nucleus in the middle and is packed with energy-making mitochondria, because it can never stop to rest.', true));
      nuc.push({ p: V(cx, y, 0), s: [1.7, 0.8, 0.8] });
      discs.push({ p: V(x + len, y, 0), r: [0, 0, PI / 2] });
      x += len;
    }
  });
  for (let i = 0; i < 7; i++) {
    const b = rod(0.3, 1.3, cm, V(-3.7 + i * 1.25, rows[i % 4] + 0.55, 0)); b.rotation.z = PI / 2 + (i % 2 ? 1 : -1);
    g.add(tag(b, 'Branch', 'Heart cells branch and join their neighbours. That is what lets a squeeze spread through the whole wall instead of along one line.'));
  }
  g.add(tag(instances(new THREE.CylinderGeometry(0.49, 0.49, 0.07, 20), mat(0x6e1f1a), discs), 'Intercalated disc', 'The join between two heart cells. It rivets them together so they do not tear apart, and it has tiny channels that let the electrical signal pass straight through, so the cells fire together as one beat.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.2, 12, 8), mat(0x47296b), nuc), 'Nucleus', 'Most heart muscle cells have one nucleus, in the middle. They are almost never replaced, so the cells you have now are mostly the ones you were born with.'));
  for (const y of [-1.65, -0.55, 0.55, 1.65]) g.add(tag(rod(0.07, 10.6, y > 0 ? 0xd0392b : 0x3d5fc0, V(0, y, 0.5)), 'Capillary', 'Every heart cell sits next to a capillary. The heart muscle takes more oxygen out of its blood than any other organ.'));
  return { group: g, d0: 15, dir: V(0.2, 0.35, 1), focus: V(0.5, 0, 0) };
}

export function alveoli() {
  const g = new THREE.Group(), R = rng(43);
  g.add(tag(tube([V(-4.2, 4.6, 0), V(-2.4, 2.9, 0), V(-0.8, 1.4, 0), V(0, 0.2, 0)], 0.42, 0xe8a59c, 30), 'Smallest airway (bronchiole)', 'The last and narrowest branch of the airway tree, about half a millimetre wide. It has no cartilage, only a thin ring of muscle.'));
  const sac = glass(0xf2b6b0, 0.55);
  for (let i = 0; i < 17; i++) {
    const d = V(R() * 2 - 1, R() * 1.5 - 1.1, R() * 2 - 1).normalize(), p = d.multiplyScalar(1.5 + R() * 1.0);
    g.add(tag(sphere(0.95, sac, p), 'Air sac (alveolus)', 'A tiny bubble of air with a wall one cell thick. Breathing in fills them; the oxygen then has only a hair\'s breadth to travel to reach the blood.'));
    for (let k = 0; k < 2; k++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.035, 6, 28), mat(k ? 0xd0392b : 0x3d5fc0));
      t.position.copy(p); t.rotation.set(R() * 3, R() * 3, 0);
      g.add(tag(t, 'Capillary net', 'Each air sac is wrapped in a mesh of capillaries so fine that red blood cells pass through in single file. Blue blood arrives short of oxygen; red blood leaves loaded with it.'));
    }
  }
  const open = new THREE.Mesh(new THREE.SphereGeometry(1.0, 28, 20, 0, PI * 1.5), mat(0xf0a59c, { side: THREE.DoubleSide }));
  open.position.set(0.5, -0.9, 2.6); open.rotation.y = Math.PI - 0.6;
  g.add(tag(open, 'One air sac, opened', 'Zoom in to see how oxygen gets from the air into the blood.', true));
  g.add(tag(tube([V(-3.4, 5, 0.8), V(-1.6, 3.2, 0.9), V(0.2, 1.8, 1.4), V(1.6, 1.2, 1.2)], 0.14, 0x3d5fc0, 30), 'Artery from the heart', 'Brings used, oxygen-poor blood from the right side of the heart.'));
  g.add(tag(tube([V(-4.6, 4.2, -0.8), V(-2.8, 2.2, -1.0), V(-1.6, 0.8, -1.4), V(-1.2, -0.8, -1.6)], 0.14, 0xd0392b, 30), 'Vein to the heart', 'Carries freshly oxygenated blood back to the left side of the heart, to be pumped round the body.'));
  return { group: g, d0: 16, dir: V(0.35, 0.2, 1), focus: V(0.5, -0.9, 2.6) };
}

export function gasExchange() {
  const g = new THREE.Group(), R = rng(47);
  g.add(tag(box(9.5, 0.14, 4, glass(0xf2b6b0, 0.8), V(0, 0.55, 0)), 'Air sac wall', 'One very thin, flat cell. Together with the capillary wall beneath it, it is about 0.0005 mm thick, roughly a hundredth of the thickness of a sheet of paper.'));
  g.add(tag(rod(1.0, 9.5, glass(0xd0392b, 0.3), V(0, -0.6, 0), true), 'Capillary wall', 'Also one cell thick. Blood spends less than a second passing an air sac, and that is long enough.'));
  const rbc = []; for (let i = 0; i < 8; i++) rbc.push({ p: V(-4.1 + i * 1.18, -0.6 + (R() - 0.5) * 0.3, (R() - 0.5) * 0.5), r: [R() * 0.6, 0, R() * 0.6 + PI / 2], s: [1, 0.42, 1] });
  g.add(tag(instances(new THREE.SphereGeometry(0.62, 18, 12), mat(0xb3202a), rbc), 'Red blood cells', 'They squeeze through one at a time, picking up oxygen as they go. Each one carries about a billion oxygen molecules.'));
  const o2 = [], co2 = [];
  for (let i = 0; i < 46; i++) o2.push({ p: V((R() - 0.5) * 9, 0.8 + R() * 2.4, (R() - 0.5) * 3.6) });
  for (let i = 0; i < 16; i++) o2.push({ p: V((R() - 0.5) * 8, -0.5 + R() * 1.1, (R() - 0.5) * 1.2) });
  for (let i = 0; i < 12; i++) co2.push({ p: V((R() - 0.5) * 8.5, -1.3 + R() * 1.2, (R() - 0.5) * 1.3) });
  for (let i = 0; i < 12; i++) co2.push({ p: V((R() - 0.5) * 9, 0.7 + R() * 2.6, (R() - 0.5) * 3.6) });
  g.add(tag(instances(new THREE.SphereGeometry(0.075, 8, 6), mat(0x49d6ff, { emissive: 0x0a3a55 }), o2), 'Oxygen', 'Plentiful in the air you breathe in and scarce in the incoming blood, so it drifts across the wall into the blood without any pumping.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.075, 8, 6), mat(0xb9b9b9), co2), 'Carbon dioxide', 'The waste gas from burning fuel in your cells. It drifts the other way, out of the blood into the air sac, and leaves when you breathe out.'));
  g.add(tag(new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 2), mat(0xe6e0c8)).translateX(2.7).translateY(1.2).translateZ(0.7), 'Dust-eating cell (macrophage)', 'A cleaner that crawls around inside the air sac swallowing dust, smoke particles and germs that got past the nose and airways.'));
  g.add(tag(sphere(0.42, 0xd98aa0, V(-2.6, 0.72, -0.6), [1.3, 0.6, 1]), 'Surfactant cell', 'Makes a soapy film that coats the inside of the sac. Without it, the wet walls would stick together and the sac would collapse every time you breathed out.'));
  return { group: g, d0: 15, dir: V(0.3, 0.3, 1), focus: V(0, 0.2, 0) };
}

export function airway() {
  const g = new THREE.Group(), R = rng(53), T0 = 1.285, TL = PI * 1.5;
  const at = (x, r, th) => V(x, r * Math.sin(th), r * Math.cos(th));
  const shell = (r, c, n, t) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 7, 48, 1, true, T0, TL), c); m.rotation.z = PI / 2; g.add(tag(m, n, t)); };
  shell(2.2, mat(0xe8a59c, { side: THREE.DoubleSide }), 'Airway wall', 'Soft tissue carrying blood vessels, glands and the muscle that can narrow the tube.');
  shell(1.93, glass(0xe6e08a, 0.4), 'Mucus', 'A sticky blanket that traps dust, pollen and germs before they reach the lungs.');
  for (let i = 0; i < 4; i++) {
    const pts = []; for (let k = 0; k <= 30; k++) pts.push(at(-2.55 + i * 1.7, 2.46, T0 + TL * k / 30));
    g.add(tag(tube(pts, 0.24, 0xcfe3ea, 60), 'Cartilage ring', 'C-shaped hoops of cartilage hold the windpipe open so it cannot collapse when you breathe in. The open side of the C faces the gullet, which lets food bulge past.'));
    if (i < 3) { const q = []; for (let k = 0; k <= 30; k++) q.push(at(-1.7 + i * 1.7, 2.3, T0 + TL * k / 30)); g.add(tag(tube(q, 0.06, 0xc0443c, 60), 'Airway muscle', MUSCLE + ' When it tightens the airway narrows, which is what happens in an asthma attack.')); }
  }
  const cilia = [], gob = [], dust = [];
  for (let i = 0; i < 650; i++) { const th = T0 + R() * TL, x = -3.4 + R() * 6.8; cilia.push({ p: at(x, 2.02, th), q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0.35, -Math.sin(th), -Math.cos(th)).normalize()) }); }
  for (let i = 0; i < 34; i++) gob.push({ p: at(-3.3 + R() * 6.6, 2.12, T0 + R() * TL) });
  for (let i = 0; i < 30; i++) dust.push({ p: at(-3.3 + R() * 6.6, 1.9, T0 + R() * TL) });
  g.add(tag(instances(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 4), mat(0xf7d9d2), cilia), 'Cilia', 'Microscopic hairs that beat about 12 times a second, all in the same direction, sweeping the mucus and everything stuck in it up towards the throat to be swallowed. Zoom in to see the cell they grow from.', true));
  g.add(tag(instances(new THREE.SphereGeometry(0.12, 10, 8), mat(0x3fa7a0), gob), 'Mucus cell (goblet cell)', 'Cells scattered through the lining that make the mucus.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.05, 6, 5), mat(0x3a3a3a), dust), 'Trapped dust', 'Caught in the mucus and on its way back out.'));
  return { group: g, d0: 15, dir: V(1, 0.5, 0.9), focus: V(0, -1.2, -1.2) };
}

export function liver() {
  const g = new THREE.Group();
  g.add(tag(new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 2.2, 6), mat(0x9c4a3a)), 'Liver lobule', 'One working unit of the liver. Blood enters at the six corners, seeps inward past rows of liver cells, and drains out through the vein in the middle.'));
  g.add(tag(post(0.38, 2.3, 0x3d5fc0, V(0, 0, 0)), 'Central vein', 'Collects the cleaned, processed blood and sends it on towards the heart.'));
  for (let k = 0; k < 6; k++) {
    const a = k * PI / 3, c = V(3.02 * Math.sin(a), 0.1, 3.02 * Math.cos(a)), t = V(Math.cos(a), 0, -Math.sin(a));
    g.add(tag(post(0.19, 2.5, 0x8a5fc0, c.clone()), 'Portal vein branch', 'Brings blood straight from the gut, loaded with everything you have just absorbed. About three quarters of the liver\'s blood arrives this way, so the liver gets first look at it before the rest of the body does.'));
    g.add(tag(post(0.11, 2.5, 0xd0392b, c.clone().addScaledVector(t, 0.32)), 'Liver artery branch', 'Brings oxygen-rich blood from the heart to keep the liver cells themselves alive.'));
    g.add(tag(post(0.11, 2.5, 0x4a9a4a, c.clone().addScaledVector(t, -0.32)), 'Bile duct', 'Bile, made by the liver cells, flows outward in the opposite direction to the blood, into these ducts and on to the gallbladder and gut, where it helps digest fat.'));
  }
  const cells = [], sin = [];
  for (let k = 0; k < 24; k++) {
    const a = k * PI / 12, far = 2.95 / Math.cos(((a + PI / 6) % (PI / 3)) - PI / 6) * 0.9;
    for (let r = 0.62; r < far - 0.25; r += 0.27) cells.push({ p: V(r * Math.sin(a), 1.13, r * Math.cos(a)), r: [0, a, 0] });
    const b = a + PI / 24, len = far - 0.9;
    sin.push({ p: V((0.5 + len / 2) * Math.sin(b), 1.11, (0.5 + len / 2) * Math.cos(b)), r: [0, b, 0], s: [1, 1, len] });
  }
  g.add(tag(instances(new THREE.BoxGeometry(0.2, 0.1, 0.23), mat(0xc87055), cells), 'Liver cells (hepatocytes)', 'The chemists of the body. They store sugar, make blood proteins and bile, and break down alcohol, drugs and waste. The liver is the one organ that can regrow after a large part is removed. Zoom in to go inside one.', true));
  g.add(tag(instances(new THREE.BoxGeometry(0.05, 0.04, 1), mat(0x6e1612), sin), 'Blood channels (sinusoids)', 'Leaky channels between the rows of cells. Blood from the gut and from the heart mixes here and trickles slowly past the liver cells so they can work on it.'));
  return { group: g, d0: 13, dir: V(0.3, 0.9, 1), focus: V(1.4, 1.1, 0.8) };
}

export function nephron() {
  const g = new THREE.Group(), R = rng(59);
  g.add(tag(box(11, 3.6, 0.3, glass(0xc98a6a, 0.22), V(0, 2.5, -1.2)), 'Outer kidney (cortex)', 'The filters and the coiled tubes sit in this outer zone.'));
  g.add(tag(box(11, 5.2, 0.3, glass(0x8c4a3a, 0.28), V(0, -1.9, -1.2)), 'Inner kidney (medulla)', 'The long loops dip down into this salty inner zone. The saltiness is what lets the kidney pull water back and make concentrated urine.'));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 18, 0, PI * 1.5), mat(0xe2c46a, { side: THREE.DoubleSide }));
  cap.position.set(-2.6, 2.6, 0); cap.rotation.y = Math.PI - 0.5;
  g.add(tag(cap, 'Filter cup (Bowman\'s capsule)', 'A cup that catches the fluid squeezed out of the knot of capillaries inside it.'));
  const knot = []; for (let i = 0; i < 22; i++) knot.push(V(-2.6 + (R() - 0.5) * 1.0, 2.6 + (R() - 0.5) * 1.0, (R() - 0.5) * 1.0));
  g.add(tag(tube(knot, 0.08, 0xd0392b, 160), 'Filter (glomerulus)', 'A knot of leaky capillaries. Blood pressure forces water, salt, sugar and waste out through the walls, while blood cells and proteins are too big and stay behind.'));
  g.add(tag(tube([V(-5.2, 3.5, 0), V(-4, 3.1, 0), V(-3.1, 2.8, 0)], 0.1, 0xd0392b, 16), 'Blood in', 'A small artery feeding the filter. About a fifth of all the blood the heart pumps goes to the kidneys.'));
  g.add(tag(tube([V(-3.1, 2.3, 0), V(-4, 1.8, 0), V(-4.6, 1.0, 0.2), V(-1, 0.4, 0.5), V(0.6, -1.5, 0.5), V(1.6, -3.4, 0.4), V(2.6, -1.5, 0.5), V(3.4, 0.6, 0.5)], 0.06, 0xc0392b, 80), 'Blood out, and round the tubes', 'After the filter, the same blood runs alongside the tubes and picks back up nearly everything worth keeping.'));
  g.add(tag(tube([V(-1.7, 2.6, 0), V(-1.0, 3.3, 0.2), V(-0.4, 2.5, -0.2), V(0.2, 3.3, 0.2), V(0.8, 2.6, 0), V(1.2, 1.8, 0)], 0.2, 0xe2b23c, 60), 'First coiled tube', 'Takes back all the sugar and most of the water and salt straight away. Zoom in to see one of the cells that does it.', true));
  g.add(tag(tube([V(1.2, 1.8, 0), V(1.2, -1, 0), V(1.25, -3.5, 0), V(1.6, -3.95, 0), V(1.95, -3.5, 0)], 0.1, 0xd9c27a, 50), 'Loop, going down', 'The thin part of the loop lets water out into the salty surroundings.'));
  g.add(tag(tube([V(1.95, -3.5, 0), V(2.0, -1, 0), V(2.0, 1.6, 0)], 0.17, 0xcfae5c, 40), 'Loop, coming up', 'The thick part pumps salt out but keeps water in. That keeps the inner kidney salty.'));
  g.add(tag(tube([V(2.0, 1.6, 0), V(2.6, 2.5, 0.2), V(3.1, 1.9, -0.2), V(3.6, 2.7, 0.1), V(4.1, 2.2, 0), V(4.4, 1.8, 0)], 0.19, 0xc9a25c, 50), 'Second coiled tube', 'Fine tuning. Hormones tell it how much salt and water to keep, which is how the body controls blood pressure.'));
  g.add(tag(tube([V(4.4, 3.6, 0), V(4.4, 0, 0), V(4.4, -4.4, 0)], 0.3, 0xb98a5a, 30), 'Collecting duct', 'Many nephrons empty into one duct. What is left at the bottom is urine: about 1.5 litres a day out of the 180 that were filtered.'));
  return { group: g, d0: 18, dir: V(0.1, 0.1, 1), focus: V(-0.2, 2.9, 0) };
}

export function stomach() {
  const g = new THREE.Group(), R = rng(61), W = 8, D = 3.6, zf = D / 2 + 0.02;
  layers(g, W, D, [
    [-2.4, -2.3, 0xe9d8c4, 'Outer skin (serosa)', 'A slippery outer coat that lets the stomach slide against its neighbours as it churns.'],
    [-2.3, -1.6, 0xb8423a, 'Muscle: lengthways layer', MUSCLE],
    [-1.6, -0.9, 0xc5524a, 'Muscle: circular layer', MUSCLE],
    [-0.9, -0.2, 0xb04a44, 'Muscle: slanting layer', 'Only the stomach has this third layer. Three layers pulling in three directions is what lets it knead food into a paste.'],
    [-0.2, 0.6, 0xf0dcc8, 'Supporting layer', 'Loose tissue carrying the blood vessels and nerves that supply the lining.'],
    [0.6, 2.6, 0xe59a9a, 'Lining (mucosa)', 'Packed with millions of narrow pits. The whole lining is replaced every few days because it works in such harsh conditions.'],
  ]);
  g.add(tag(box(W, 0.16, D, glass(0xf1e7a8, 0.6), V(0, 2.68, 0)), 'Mucus barrier', 'A thick alkaline slime that stops the stomach digesting itself. When it fails, acid reaches the wall and you get an ulcer.'));
  const muc = [], par = [], chief = [];
  for (let i = 0; i < 6; i++) {
    const x = -3 + i * 1.2;
    g.add(tag(tube([V(x, 2.62, zf), V(x + 0.05, 1.8, zf), V(x - 0.05, 0.85, zf)], 0.15, 0xa84e60, 20), 'Gastric pit', 'A narrow well running down into the lining. The cells along its walls pour their products up into the stomach.'));
    for (let k = 0; k < 14; k++) { const y = 0.85 + k * 0.125, s = k % 2 ? 0.25 : -0.25, p = { p: V(x + s, y, zf + 0.02) }; (y > 2.0 ? muc : y > 1.35 ? par : chief).push(p); }
  }
  g.add(tag(instances(new THREE.SphereGeometry(0.11, 10, 8), mat(0xf6cdd0), muc), 'Mucus cells', 'Make the protective slime.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.13, 10, 8), mat(0xf08a2e), par), 'Acid cells (parietal cells)', 'Pump out hydrochloric acid strong enough to dissolve metal. It kills most germs in food and switches on the digestive enzyme. Zoom in to go inside one.', true));
  g.add(tag(instances(new THREE.SphereGeometry(0.11, 10, 8), mat(0x7a5fc0), chief), 'Enzyme cells (chief cells)', 'Release pepsin in a safe, inactive form. The acid switches it on, and it starts cutting proteins into shorter pieces.'));
  g.add(tag(rod(0.09, W, 0xd0392b, V(0, 0.3, zf)), 'Artery', 'Feeds the busy lining.'), tag(rod(0.09, W, 0x3d5fc0, V(0, 0.05, zf)), 'Vein', 'Drains towards the liver.'));
  return { group: g, d0: 15, dir: V(0.3, 0.3, 1), focus: V(0, 1.7, zf) };
}

export function gut(colon) {
  const g = new THREE.Group(), R = rng(67), W = 8.4, D = 3.8, zf = D / 2 + 0.02;
  const top = colon ? 1.0 : -0.3;
  layers(g, W, D, [
    [-2.6, -2.0, 0xb8423a, 'Muscle: lengthways layer', MUSCLE + ' It shortens the gut.'],
    [-2.0, -1.4, 0xc5524a, 'Muscle: circular layer', MUSCLE + ' Rings of it squeeze in a wave behind the food and push it along.'],
    [-1.4, -0.9, 0xf0dcc8, 'Supporting layer', 'Carries the blood and lymph vessels that take absorbed food away.'],
    [-0.9, top, 0xe7a0a0, 'Lining (mucosa)', colon ? 'A thick, flat lining full of deep pits.' : 'The base of the lining, between the villi.'],
  ]);
  g.add(tag(rod(0.09, W, 0xd0392b, V(0, -1.05, zf)), 'Artery', 'Brings blood to the lining.'), tag(rod(0.09, W, 0x3d5fc0, V(0, -1.25, zf)), 'Vein', 'Carries absorbed food to the liver first.'));
  const gob = [];
  if (!colon) {
    const pink = mat(0xea9c9c), clear = glass(0xea9c9c, 0.35), geo = new THREE.CapsuleGeometry(0.42, 1.7, 8, 18);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) {
      const x = -3.3 + i * 1.65, z = -1.2 + k * 1.2, front = k === 2;
      const v = new THREE.Mesh(geo, front ? clear : pink); v.position.set(x, 0.95, z);
      g.add(tag(v, 'Villus', 'A finger of lining about a millimetre tall. Millions of them, each covered in still smaller folds, give the small intestine a huge surface for absorbing food. Zoom in to go inside one of its cells.', true));
      if (front) {
        g.add(tag(post(0.09, 1.9, 0xf6efc8, V(x, 0.85, z)), 'Lacteal', 'A lymph vessel in the core of each villus. Fats are too big for the blood capillaries, so they are absorbed here instead and reach the blood by a back route.'));
        g.add(tag(tube([V(x - 0.24, -0.3, z), V(x - 0.25, 1.4, z), V(x - 0.1, 1.95, z)], 0.035, 0xd0392b, 16), 'Capillaries', 'Sugars and amino acids pass straight into these and are carried to the liver.'));
        g.add(tag(tube([V(x + 0.1, 1.95, z), V(x + 0.25, 1.4, z), V(x + 0.24, -0.3, z)], 0.035, 0x3d5fc0, 16), 'Capillaries', 'Sugars and amino acids pass straight into these and are carried to the liver.'));
      }
      for (let m = 0; m < 5; m++) { const a = R() * 6.283; gob.push({ p: V(x + 0.43 * Math.cos(a), 0.2 + R() * 1.5, z + 0.43 * Math.sin(a)) }); }
    }
  } else {
    const holes = [];
    for (let i = 0; i < 9; i++) {
      for (let k = 0; k < 4; k++) holes.push({ p: V(-3.6 + i * 0.9, top + 0.005, -1.35 + k * 0.9) });
      const x = -3.6 + i * 0.9;
      g.add(tag(tube([V(x, top, zf), V(x + 0.04, 0.2, zf), V(x - 0.03, -0.65, zf)], 0.13, 0xa84e60, 16), 'Crypt', 'A deep, straight pit. New lining cells are born at the bottom and ride up the walls, so the whole lining renews itself about once a week.', true));
      for (let m = 0; m < 9; m++) gob.push({ p: V(x + (m % 2 ? 0.2 : -0.2), -0.55 + m * 0.17, zf + 0.02) });
    }
    g.add(tag(instances(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 14), mat(0x8c3a4c), holes), 'Crypt openings', 'The mouths of the pits, seen from above.'));
    g.add(tag(box(W, 0.14, D, glass(0xdfe7a8, 0.5), V(0, top + 0.09, 0)), 'Mucus and gut bacteria', 'A layer of slime that eases the contents along and keeps trillions of gut bacteria at arm\'s length from the wall. Those bacteria ferment the fibre you cannot digest. Meanwhile the lining takes back water and salt.'));
  }
  g.add(tag(instances(new THREE.SphereGeometry(0.075, 8, 6), mat(0x3fa7a0), gob), 'Mucus cells (goblet cells)', 'Make the slippery mucus that protects the lining and helps things slide past.'));
  return { group: g, d0: 15, dir: V(0.35, 0.4, 1), focus: colon ? V(0, 0.2, zf) : V(0, 1.0, 1.2) };
}

export function gland(islet) {
  const g = new THREE.Group(), R = rng(71);
  const ac = [], ends = [];
  for (let i = 0; i < 400 && ac.length < 46; i++) {
    const p = V((R() - 0.5) * 9, (R() - 0.5) * 5, (R() - 0.5) * 3.4);
    if (islet && p.length() < 1.9) continue;
    if (ac.some(q => q.p.distanceTo(p) < 0.95)) continue;
    ac.push({ p, s: 0.85 + R() * 0.35 }); if (ac.length % 3 === 0) ends.push(p);
  }
  g.add(tag(instances(new THREE.IcosahedronGeometry(0.5, 1), mat(0xc98ab0, { flatShading: true }), ac), islet ? 'Enzyme clusters (acini)' : 'Secreting clusters (acini)', islet ? 'Each berry is a ring of cells that make digestive enzymes: about a litre and a half of pancreatic juice a day, strong enough to break down fats, proteins and starch.' : 'Each berry is a ring of cells that make the gland\'s secretion and release it into a tiny central space. Zoom in to go inside one of the cells.', !islet));
  g.add(tag(tube([V(-4.8, -0.3, 0.6), V(-2, -1.6, 1.2), V(1, -1.9, 1.3), V(4.8, -0.6, 0.6)], 0.17, 0xd9b98a, 50), 'Duct', islet ? 'Collects the juice and carries it to the gut. It also carries an antacid that neutralises stomach acid as food arrives.' : 'Carries the secretion away to where it is needed.'));
  for (const p of ends) g.add(tag(tube([p, p.clone().lerp(V(p.x * 0.8, -1.6, 1.2), 0.6), V(p.x * 0.8, -1.7, 1.2)], 0.06, 0xd9b98a, 12), 'Small ducts', 'A tree of fine tubes drains every cluster into the main duct.'));
  if (islet) {
    const beta = [], alpha = [];
    for (let i = 0; i < 90; i++) { const d = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(Math.cbrt(R()) * 1.35); (d.length() > 1.05 && i % 2 ? alpha : beta).push({ p: d }); }
    g.add(tag(instances(new THREE.SphereGeometry(0.2, 10, 8), mat(0x6fa8dc), beta), 'Beta cells', 'Make insulin, the hormone that tells the body to take sugar out of the blood after a meal. Zoom in to go inside one.', true));
    g.add(tag(instances(new THREE.SphereGeometry(0.2, 10, 8), mat(0xe9853a), alpha), 'Alpha cells', 'Make glucagon, which does the opposite of insulin: it tells the liver to release stored sugar when blood sugar runs low.'));
    g.add(tag(tube([V(-2.4, 2.2, 0.4), V(-0.8, 0.6, 0.2), V(0.4, -0.4, -0.2), V(2.2, -1.9, -0.6)], 0.09, 0xd0392b, 40), 'Capillary', 'The islet has a rich blood supply and no duct. Its hormones go straight into the blood.'));
  }
  return { group: g, d0: 16, dir: V(0.2, 0.3, 1), focus: V(0, 0, 0) };
}

export function thyroid() {
  const g = new THREE.Group(), R = rng(73), fo = [];
  for (let i = 0; i < 300 && fo.length < 12; i++) {
    const p = V((R() - 0.5) * 8, (R() - 0.5) * 5, (R() - 0.5) * 3), r = 0.75 + R() * 0.45;
    if (fo.some(f => f.p.distanceTo(p) < f.r + r + 0.05)) continue;
    fo.push({ p, r });
    g.add(tag(sphere(r, glass(0xd98aa0, 0.5), p), 'Follicle cells', 'A single layer of cells forms the wall of each ball. They take iodine from the blood and use it to build thyroid hormone. Zoom in to go inside one.', true));
    g.add(tag(sphere(r * 0.78, 0xedbfd2, p), 'Stored hormone (colloid)', 'A gel in the middle of the follicle that holds a couple of months\' supply of thyroid hormone, the hormone that sets how fast the body burns energy.'));
  }
  const cc = []; for (let i = 0; i < 14; i++) { const f = fo[i % fo.length], d = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); cc.push({ p: f.p.clone().addScaledVector(d, f.r + 0.12) }); }
  g.add(tag(instances(new THREE.SphereGeometry(0.15, 10, 8), mat(0xe9853a), cc), 'C cells', 'Sit between the follicles and make calcitonin, a hormone that helps keep the calcium level in the blood steady.'));
  for (let i = 0; i < 4; i++) { const pts = []; for (let k = 0; k < 7; k++) pts.push(V(-4.4 + k * 1.45, (R() - 0.5) * 4.5, (R() - 0.5) * 2.6)); g.add(tag(tube(pts, 0.07, i % 2 ? 0x3d5fc0 : 0xd0392b, 80), 'Capillaries', 'For its size the thyroid has one of the richest blood supplies in the body, so its hormone reaches everywhere quickly.')); }
  return { group: g, d0: 15, dir: V(0.2, 0.25, 1), focus: V(0, 0, 0) };
}

export function bladder() {
  const g = new THREE.Group(), W = 8, D = 3.6, zf = D / 2 + 0.02;
  layers(g, W, D, [
    [-2.8, -2.65, 0xe9d8c4, 'Outer coat', 'Holds the bladder in place.'],
    [-2.65, -1.95, 0xb8423a, 'Bladder muscle', 'Three interwoven layers of smooth muscle. They stay relaxed while the bladder fills and all squeeze together to empty it.'],
    [-1.95, -1.25, 0xc5524a, 'Bladder muscle', 'Three interwoven layers of smooth muscle. They stay relaxed while the bladder fills and all squeeze together to empty it.'],
    [-1.25, -0.55, 0xb04a44, 'Bladder muscle', 'Three interwoven layers of smooth muscle. They stay relaxed while the bladder fills and all squeeze together to empty it.'],
    [-0.55, 0.4, 0xf0dcc8, 'Supporting layer', 'Stretchy tissue with blood vessels and the nerves that tell you when the bladder is filling.'],
  ]);
  g.add(tag(box(W, 1.15, D, glass(0xe7a0a0, 0.45), V(0, 0.975, 0)), 'Lining (urothelium)', 'A waterproof lining found only in the urinary system. Empty, it is five or six cells thick; full, the cells slide over each other and it thins to two or three, so the bladder can hold about half a litre.'));
  const a = [], b = [], c = [];
  for (let i = 0; i < 26; i++) a.push({ p: V(-3.75 + i * 0.3, 0.55, zf - 0.15) });
  for (let i = 0; i < 20; i++) b.push({ p: V(-3.7 + i * 0.39, 0.88, zf - 0.15) });
  for (let i = 0; i < 12; i++) c.push({ p: V(-3.6 + i * 0.655, 1.28, zf - 0.15), s: [1.25, 0.75, 1] });
  g.add(tag(instances(new THREE.SphereGeometry(0.13, 10, 8), mat(0xc77f8f), a), 'Base cells', 'Divide to replace the cells above them.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.18, 10, 8), mat(0xd9909c), b), 'Middle cells', 'Shuffle sideways as the wall stretches.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.26, 12, 8), mat(0xeaa8ae), c), 'Umbrella cells', 'Big dome-shaped cells on the surface. They flatten out like opening umbrellas as the bladder fills, and their tough top surface keeps urine from soaking back into the body. Zoom in to go inside one.', true));
  return { group: g, d0: 15, dir: V(0.3, 0.3, 1), focus: V(0, 1.1, zf) };
}

export function retina() {
  const g = new THREE.Group(), R = rng(79), rods = [], cones = [[], [], []], pn = [], bi = [], ga = [], wires = [];
  g.add(tag(box(7.6, 0.5, 2.6, 0x4a2f1f, V(0, -3.15, 0)), 'Pigment layer', 'A dark backing that soaks up stray light so it does not bounce around and blur the picture. It also feeds and recycles the light sensors.'));
  g.add(tag(box(7.6, 0.12, 2.6, glass(0xffffff, 0.18), V(0, 2.6, 0)), 'Light comes in here', 'Light arrives from this side and has to pass through the nerve cells before reaching the sensors at the back. Strange, but it works.'));
  for (let i = 0; i < 20; i++) for (let k = 0; k < 4; k++) {
    const x = -3.6 + i * 0.38, z = -1.05 + k * 0.7, cone = (i + k * 2) % 5 === 0;
    if (cone) cones[(i + k) % 3].push({ p: V(x, -2.2, z) }); else rods.push({ p: V(x, -1.95, z) });
    pn.push({ p: V(x, -0.75 + (i % 2) * 0.22, z) });
    if (k === 3) wires.push(V(x, cone ? -1.75 : -1.2, z), V(x, -0.75 + (i % 2) * 0.22, z));
  }
  for (let i = 0; i < 10; i++) { const x = -3.4 + i * 0.76; bi.push({ p: V(x, 0.45, 1.05) }); wires.push(V(x - 0.19, -0.6, 1.05), V(x, 0.45, 1.05), V(x + 0.19, -0.6, 1.05), V(x, 0.45, 1.05)); }
  for (let i = 0; i < 5; i++) { const x = -3.0 + i * 1.5; ga.push({ p: V(x, 1.5, 1.05) }); wires.push(V(x - 0.38, 0.45, 1.05), V(x, 1.5, 1.05), V(x + 0.38, 0.45, 1.05), V(x, 1.5, 1.05)); g.add(tag(tube([V(x, 1.5, 1.05), V(x + 0.4, 2.0, 1.05), V(3.9, 2.05 + i * 0.07, 1.05)], 0.035, 0xe9853a, 20), 'Nerve fibres to the brain', 'About a million of these fibres from each eye bundle together to form the optic nerve.')); }
  g.add(tag(instances(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 8), mat(0xa9b7d6), rods), 'Rods', 'Sensors for dim light. They see only in shades of grey but can respond to a single particle of light. Each eye has about 120 million.'));
  const cc = [0xd64f4f, 0x58b368, 0x4f8fd9], cn = ['red', 'green', 'blue'];
  cones.forEach((list, i) => g.add(tag(instances(new THREE.CylinderGeometry(0.035, 0.14, 0.95, 8), mat(cc[i]), list), 'Cones', `Sensors for colour and fine detail, about 6 million per eye, packed most tightly at the centre of your gaze. These ones respond best to ${cn[i]} light; the brain mixes the three kinds to make every colour you see.`)));
  g.add(tag(instances(new THREE.SphereGeometry(0.13, 8, 6), mat(0x8a7fc0), pn), 'Sensor cell bodies', 'The nuclei of the rods and cones.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.17, 10, 8), mat(0xe9d36a), bi), 'Relay cells (bipolar cells)', 'Collect signals from the sensors and pass them on. Already at this stage the retina is sharpening edges and comparing light with dark.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.25, 12, 8), mat(0xe9853a), ga), 'Output cells (ganglion cells)', 'The final stage. These are full nerve cells whose long fibres run all the way to the brain. Zoom in to see a nerve cell.', true));
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wires), new THREE.LineBasicMaterial({ color: 0xcdbf8a, transparent: true, opacity: 0.7 })));
  return { group: g, d0: 15, dir: V(0.25, 0.15, 1), focus: V(0, 1.5, 1.05) };
}

export function tooth() {
  const g = new THREE.Group(), PH = PI * 1.5, ds = { side: THREE.DoubleSide };
  const v2 = p => p.map(([x, y]) => new THREE.Vector2(x, y));
  const part = (pts, face, color, n, t) => {
    g.add(tag(new THREE.Mesh(new THREE.LatheGeometry(v2(pts), 40, 0, PH), mat(color, ds)), n, t));
    const geo = new THREE.ShapeGeometry(new THREE.Shape(v2(face)));
    for (const ry of [-PI / 2, PI]) { const m = new THREE.Mesh(geo, mat(color, ds)); m.rotation.y = ry; g.add(tag(m, n, t)); }
  };
  const den = [[0.001, -4], [0.35, -3.9], [0.6, -2.5], [0.85, -1], [1.15, 0], [1.35, 1], [1.3, 1.9], [0.9, 2.5], [0.001, 2.7]];
  const pulp = [[0.001, -3.7], [0.12, -3.4], [0.25, -1.5], [0.45, 0], [0.55, 1.2], [0.3, 1.8], [0.001, 1.9]];
  const en = [[1.17, 0], [1.45, 1], [1.42, 2.0], [1.0, 2.7], [0.001, 2.95]];
  part(den, [...den, ...pulp.slice().reverse()], 0xe9dcb8, 'Dentine', 'The bulk of the tooth. It is harder than bone but slightly springy, which stops the brittle enamel from cracking. Tiny tubes run through it to the nerve, which is why a worn or chipped tooth is sensitive to cold.');
  part(en, [...en, [0.001, 2.7], [0.9, 2.5], [1.3, 1.9], [1.35, 1], [1.15, 0]], 0xf7f5ee, 'Enamel', 'The hardest substance in the body, almost pure mineral. It has no living cells, so once it is worn away or decayed it cannot grow back.');
  g.add(tag(new THREE.Mesh(new THREE.LatheGeometry(v2(pulp), 30), mat(0xd9606a, { transparent: true, opacity: 0.75 })), 'Pulp', 'The soft living core, holding the blood vessels that feed the tooth and the nerve that makes toothache hurt.'));
  g.add(tag(tube([V(0, -4.7, 0.05), V(0.03, -2, 0.05), V(0.05, 1.3, 0.05)], 0.05, 0xf1e06a, 20), 'Nerve', 'Enters through a tiny hole at the tip of the root.'));
  g.add(tag(tube([V(-0.08, -4.7, 0), V(-0.08, -2, 0), V(-0.15, 1.2, 0)], 0.04, 0xd0392b, 20), 'Artery', 'Feeds the living cells inside the tooth.'));
  const bone = [[0.72, -4.4], [2.7, -4.4], [2.7, -0.75], [1.3, -0.75], [0.98, -1.2], [0.72, -2.6], [0.47, -4.0]];
  part(bone, bone, 0xdccba6, 'Jaw bone', 'The tooth sits in a socket in the jaw. It is not fused to the bone: thousands of tiny fibres (the periodontal ligament) sling it in place and act as a shock absorber when you bite.');
  const gum = [[1.3, -0.75], [2.7, -0.75], [2.7, -0.35], [1.6, 0.25], [1.2, 0.18]];
  part(gum, gum, 0xe58f96, 'Gum', 'Seals round the neck of the tooth to keep bacteria out of the socket. When plaque inflames it, the seal loosens, and that is how gum disease starts.');
  g.add(tag(new THREE.Mesh(new THREE.LatheGeometry(v2([[0.37, -3.9], [0.62, -2.5], [0.87, -1], [1.0, -0.5]]), 40, 0, PH), mat(0xcbb98a, ds)), 'Cementum', 'A thin bone-like coat on the root that the anchoring fibres grip onto.'));
  return { group: g, d0: 15, dir: V(-1, 0.25, 1), focus: V(0, 0, 0) };
}

const MYO = 'A thick coat of smooth muscle, woven in three directions. It stretches enormously in pregnancy, and in labour it squeezes in waves to push the baby out. Period cramps are this muscle tightening.';
export function uterus() {
  const g = new THREE.Group(), R = rng(91), W = 8, D = 3.6, zf = D / 2 + 0.02;
  layers(g, W, D, [
    [-3.4, -3.2, 0xe9d8c4, 'Outer coat', 'A thin, slippery skin that lets the womb slide against the bladder and the bowel.'],
    [-3.2, -2.2, 0xb8423a, 'Womb muscle (myometrium)', MYO],
    [-2.2, -1.2, 0xc5524a, 'Womb muscle (myometrium)', MYO],
    [-1.2, -0.2, 0xb04a44, 'Womb muscle (myometrium)', MYO],
    [-0.2, 0.5, 0xe2a39a, 'Base layer of the lining', 'This layer stays put every month. After a period it regrows the layer above it.'],
  ]);
  g.add(tag(box(W, 2.1, D, glass(0xf3b9b4, 0.5), V(0, 1.55, 0)), 'Monthly lining (endometrium)', 'Thickens every month, ready to receive a fertilised egg. If none arrives it is shed as a period, and then it grows again from the base layer.'));
  for (let i = 0; i < 7; i++) {
    const x0 = -3.4 + i * 1.13, pts = [];
    for (let k = 0; k <= 10; k++) pts.push(V(x0 + Math.sin(k * 1.3 + i) * 0.16, 2.55 - k * 0.25, zf - 0.1));
    g.add(tag(tube(pts, 0.11, 0xd77f92, 60), 'Gland', 'Narrow tubes that open into the womb. After an egg is released they coil up and pour out a sugary fluid that feeds an embryo for its first days.'));
  }
  for (let i = 0; i < 6; i++) {
    const x0 = -2.85 + i * 1.13, pts = [];
    for (let k = 0; k <= 40; k++) { const a = k * 0.75; pts.push(V(x0 + Math.cos(a) * 0.16, -0.6 + k * 0.073, zf - 0.12 + Math.sin(a) * 0.12)); }
    g.add(tag(tube(pts, 0.05, 0xd0392b, 120), 'Spiral artery', 'Corkscrew arteries that grow up into the lining each month. When hormone levels drop they clamp shut, the lining above them dies and is shed. That is a period.'));
  }
  const top = []; for (let i = 0; i < 30; i++) top.push({ p: V(-3.8 + i * 0.262, 2.68, zf - 0.15), s: [1, 1.25, 1] });
  g.add(tag(instances(new THREE.SphereGeometry(0.12, 10, 8), mat(0xf0a6b0), top), 'Surface cells', 'The single layer of cells facing the inside of the womb. This is where an embryo lands and burrows in.'));
  void R;
  return { group: g, d0: 16, dir: V(0.3, 0.25, 1), focus: V(0, 0.2, zf) };
}

export function ovary() {
  const g = new THREE.Group(), R = rng(57);
  g.add(tag(sphere(3.2, glass(0xf2cfc6, 0.22), V(0, 0, 0), [1.45, 1, 0.9]), 'Outer layer (cortex)', 'The firm outer part of the ovary, where the eggs are stored and grow.'));
  const seeds = [];
  for (let i = 0; i < 90; i++) { const a = R() * 6.283, b = Math.acos(2 * R() - 1), r = 2.75 + R() * 0.25; seeds.push({ p: V(Math.sin(b) * Math.cos(a) * r * 1.45, Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r * 0.9) }); }
  g.add(tag(instances(new THREE.SphereGeometry(0.09, 8, 6), mat(0xf6e3b0), seeds), 'Resting eggs', 'A girl is born with all her eggs, a million or more, each asleep in a tiny shell of cells. Only about 400 will ever be released.'));
  const grow = [[-2.6, 0.9, 0.4, 0.42], [-1.2, -1.3, 0.5, 0.6], [0.4, 1.4, -0.3, 0.5], [2.9, -0.9, 0.2, 0.38]];
  for (const [x, y, z, r] of grow) {
    g.add(tag(sphere(r, glass(0xe9a6bd, 0.55), V(x, y, z)), 'Growing follicle', 'Each month a handful of resting eggs wake up. The cells around each one multiply and start making the hormone oestrogen.'));
    g.add(tag(sphere(r * 0.42, 0xf6e3b0, V(x, y, z)), 'Egg', 'The egg cell, the largest cell in the body, just big enough to see with the naked eye.'));
  }
  g.add(tag(sphere(1.25, glass(0xcfe3f2, 0.4), V(1.9, 0.9, 0.6)), 'Ripe follicle', 'One follicle wins the race. It swells with fluid to about 2 cm and bulges from the surface of the ovary. Around day 14 it bursts and the egg is released.'));
  g.add(tag(sphere(1.05, glass(0xe9a6bd, 0.3), V(1.9, 0.9, 0.6)), 'Hormone-making cells', 'The wall of the ripe follicle. These cells make most of the body\'s oestrogen.'));
  g.add(tag(sphere(0.2, 0xf6e3b0, V(2.55, 1.35, 0.9)), 'Egg', 'The ripe egg sits on a little mound at one side, ready to be swept into the tube.'));
  const lumps = []; for (let i = 0; i < 26; i++) { const a = R() * 6.283, b = Math.acos(2 * R() - 1); lumps.push({ p: V(-0.4 + Math.sin(b) * Math.cos(a) * 0.55, -0.2 + Math.cos(b) * 0.55, -0.4 + Math.sin(b) * Math.sin(a) * 0.55) }); }
  g.add(tag(instances(new THREE.SphereGeometry(0.34, 10, 8), mat(0xe8c24a), lumps), 'Yellow body (corpus luteum)', 'What is left of a follicle after its egg has gone. It turns yellow and makes progesterone, the hormone that keeps the womb lining thick. With no pregnancy it shrinks after about two weeks, and the period follows.'));
  for (let i = 0; i < 4; i++) { const pts = []; for (let k = 0; k < 8; k++) pts.push(V(-4.4 + k * 0.85, (R() - 0.5) * 1.2 - 0.2, (R() - 0.5) * 0.9)); g.add(tag(tube(pts, 0.08, i % 2 ? 0x3d5fc0 : 0xd0392b, 80), 'Blood vessels', 'Enter through the middle of the ovary and carry its hormones out to the rest of the body.')); }
  return { group: g, d0: 15, dir: V(0.2, 0.3, 1), focus: V(0, 0, 0) };
}

export function breast() {
  const g = new THREE.Group(), R = rng(63), sacs = [], lum = [], fat = [];
  const tips = [];
  for (let i = 0; i < 16; i++) {
    const a = R() * 6.283, b = Math.acos(2 * R() - 1) * 0.75, r = 1.5 + R() * 0.7, p = V(Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r + 0.8, Math.sin(b) * Math.sin(a) * r * 0.8);
    sacs.push({ p }); lum.push({ p }); tips.push(p);
  }
  g.add(tag(instances(new THREE.SphereGeometry(0.52, 14, 10), glass(0xf0b6c6, 0.5), sacs), 'Milk sac (alveolus)', 'A hollow ball lined with milk-making cells. In pregnancy the hormones multiply these sacs many times over. Zoom in to see a single cell.', true));
  g.add(tag(instances(new THREE.SphereGeometry(0.3, 10, 8), mat(0xfff4e2), lum), 'Milk', 'Made from what the blood brings: water, fat, sugar, protein and antibodies. It collects in the middle of each sac.'));
  for (const p of tips) g.add(tag(tube([p.clone(), p.clone().multiplyScalar(0.45).add(V(0, -0.2, 0)), V(0, -1.2, 0)], 0.09, 0xd99aae, 24), 'Small duct', 'Each sac drains into a fine tube. Thin muscle-like cells wrapped around the sacs squeeze the milk into them when the baby suckles.'));
  g.add(tag(tube([V(0, -1.2, 0), V(0.2, -2.4, 0.1), V(0.1, -3.6, 0)], 0.26, 0xd99aae, 30), 'Milk duct', 'About fifteen to twenty of these run to the nipple, one from each lobe of the gland.'));
  for (let i = 0; i < 40; i++) { const a = R() * 6.283, r = 3.2 + R() * 1.2, y = (R() - 0.5) * 6; fat.push({ p: V(Math.cos(a) * r, y, Math.sin(a) * r * 0.7), s: [1, 1, 1].map(() => 0.8 + R() * 0.5) }); }
  g.add(tag(instances(new THREE.SphereGeometry(0.62, 12, 8), glass(0xf3dc8a, 0.35), fat), 'Fat cells', 'Most of the breast is fat, which gives it its size and shape. The amount of fat has nothing to do with how much milk can be made.'));
  for (let i = 0; i < 3; i++) { const pts = []; for (let k = 0; k < 7; k++) pts.push(V(-2.8 + k * 0.95, 2.6 - i * 2.2 + (R() - 0.5) * 0.8, 1.6 + (R() - 0.5) * 0.5)); g.add(tag(tube(pts, 0.06, i % 2 ? 0x3d5fc0 : 0xd0392b, 60), 'Capillaries', 'Bring the raw materials for milk and the hormones that switch production on.')); }
  return { group: g, d0: 15, dir: V(0.25, 0.2, 1), focus: V(0, 0, 0) };
}
