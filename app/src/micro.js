// Microscope levels: tissue -> cell -> molecules. Everything here is drawn by code.
// These are simplified teaching models, not scans.
import * as THREE from 'three';

import { mat, glass, V, rng, tag, tube, sphere, rod, instances, hex, stripes } from './util.js';
import * as ORGAN from './organs.js';

// ---------------------------------------------------------------- scenes
// each returns { group, d0 (starting camera distance), dir (view direction), focus (where "deeper" is) }

function bone() {
  const g = new THREE.Group(), R = rng(7);
  const centres = [[0, 0]]; for (let i = 0; i < 6; i++) centres.push([2.06 * Math.cos(i * Math.PI / 3), 2.06 * Math.sin(i * Math.PI / 3)]);
  const lac = [];
  centres.forEach(([x, z], k) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 5, 40), mat(k % 2 ? 0xe9dbb9 : 0xe4d3ac));
    o.position.set(x, 0, z); g.add(tag(o, 'Osteon', 'Compact bone is built from these tightly packed cylinders. Each one is a set of rings laid down around a central canal, which is what makes bone so strong for its weight.'));
    for (const r of [0.32, 0.52, 0.72, 0.92]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 6, 48), mat(0xa88d5e));
      t.rotation.x = Math.PI / 2; t.position.set(x, 2.505, z);
      g.add(tag(t, 'Lamellae', 'Rings of hard mineral and collagen fibres, laid down layer by layer like the rings of a tree.'));
      for (let i = 0; i < 7; i++) { const a = R() * 6.283, rr = r - 0.1; lac.push({ p: V(x + rr * Math.cos(a), 2.5, z + rr * Math.sin(a)), r: [0, -a, 0], s: [1.5, 0.5, 0.8] }); }
    }
    const canal = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5.02, 20), mat(0x55261f));
    canal.position.set(x, 0, z); g.add(tag(canal, 'Central canal', 'A channel down the middle of every osteon that carries the blood vessels and nerves feeding the bone.'));
    g.add(tag(tube([V(x - 0.04, 2.2, z), V(x - 0.05, 2.9, z + 0.05), V(x - 0.2, 3.3, z + 0.1)], 0.04, 0xc0392b, 12), 'Artery', 'Brings oxygen-rich blood into the bone.'));
    g.add(tag(tube([V(x + 0.05, 2.2, z), V(x + 0.06, 2.9, z - 0.04), V(x + 0.22, 3.3, z - 0.1)], 0.04, 0x3d5fc0, 12), 'Vein', 'Carries blood back out of the bone.'));
  });
  g.add(tag(instances(new THREE.SphereGeometry(0.045, 8, 6), mat(0x4a3320), lac), 'Bone cells (osteocytes)', 'Each dark speck is a small cave holding one living bone cell. Zoom in to see one.', true));
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.25, 4.96, 60), mat(0xd9c8a3));
  g.add(tag(fill, 'Bone matrix', 'The hard material between the osteons: mostly calcium phosphate mineral woven through collagen.'));
  const peri = new THREE.Mesh(new THREE.CylinderGeometry(3.42, 3.42, 5, 60, 1, true, 0.9, Math.PI * 1.25), mat(0xd9897a, { side: THREE.DoubleSide }));
  g.add(tag(peri, 'Periosteum', 'A tough skin wrapped round the outside of the bone. It carries blood vessels and the cells that repair breaks.'));
  // the one we zoom into
  const star = sphere(0.1, 0x2f6fdf, V(0.62, 2.52, 0), [1.6, 0.6, 0.9]);
  g.add(tag(star, 'Osteocyte', 'One bone cell in its cave. Zoom in to go inside it.', true));
  return { group: g, d0: 15, dir: V(0.35, 0.75, 1), focus: V(0.4, 2.3, 0) };
}

function cell(shape, label, tint = 0xe8b7a6) {
  const g = new THREE.Group(), R = rng(11), RAD = 4;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(RAD, 48, 32, 0, Math.PI * 1.5), glass(tint, 0.42));
  g.add(tag(shell, 'Cell membrane', 'The thin, flexible skin of the cell. It decides what gets in and out. Part of it is cut away here so you can see inside.'));
  if (shape === 'star') {
    for (let i = 0; i < 16; i++) {
      const d = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize();
      if (d.x > 0.2 && d.z > 0.2) continue;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.42, 4.2, 10), mat(tint));
      c.quaternion.setFromUnitVectors(V(0, 1, 0), d); c.position.copy(d.multiplyScalar(RAD + 1.7));
      g.add(tag(c, 'Cell processes', 'Long thin arms that reach through tiny tunnels in the bone to touch neighbouring bone cells, so they can pass signals and food along.'));
    }
  }
  const nuc = new THREE.Mesh(new THREE.SphereGeometry(1.35, 36, 24, 0, Math.PI * 1.5), mat(0x7558b0, { side: THREE.DoubleSide }));
  g.add(tag(nuc, 'Nucleus', 'The control room. It holds the DNA, the full set of instructions for building and running the body. Zoom in to see the DNA.', true));
  g.add(tag(sphere(0.48, 0x3f2a73, V(-0.2, 0.1, -0.2)), 'Nucleolus', 'A dense knot inside the nucleus where the cell builds its ribosomes, the protein-making machines.'));
  // rough ER: folded sheets hugging the nucleus
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.6 + i * 0.2, 32, 12, Math.PI * 1.05, Math.PI * 0.9, 0.9 + i * 0.05, 1.3), mat(0x4f8fd9, { side: THREE.DoubleSide }));
    g.add(tag(s, 'Rough ER', 'Folded sheets studded with ribosomes. Proteins are assembled here and sent on for finishing.'));
  }
  const rib = [];
  for (let i = 0; i < 160; i++) { const th = 0.9 + R() * 1.3, ph = Math.PI * 1.05 + R() * Math.PI * 0.9, r = 2.24; rib.push({ p: V(-r * Math.cos(ph) * Math.sin(th), r * Math.cos(th), r * Math.sin(ph) * Math.sin(th)) }); }
  g.add(tag(instances(new THREE.SphereGeometry(0.035, 6, 4), mat(0x1f3f7a), rib), 'Ribosomes', 'Tiny machines that read genetic instructions and chain amino acids together into proteins.'));
  // Golgi: a stack of curved discs
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.75 + i * 0.05, 0.07, 8, 28, Math.PI * 0.95), mat(0xe2b23c));
    t.position.set(1.9, -1.0 + i * 0.17, -1.6); t.rotation.set(Math.PI / 2, 0, 0.6); t.scale.set(1, 1, 2.2);
    g.add(tag(t, 'Golgi apparatus', 'The packing and posting department. It finishes proteins, wraps them in little bubbles and ships them where they are needed.'));
  }
  for (const p of [[2.7, -0.6, -1.2], [2.5, -1.3, -2.1], [1.4, -1.6, -2.4]]) g.add(tag(sphere(0.13, 0xf1d27a, V(...p)), 'Vesicle', 'A small bubble carrying cargo from one part of the cell to another.'));
  // mitochondria
  for (const [x, y, z, a] of [[2.3, 1.6, -1.2, 0.4], [1.2, 2.5, -1.9, 1.2], [2.9, 0.4, -2.0, 2.0], [0.6, -2.6, -2.2, 0.9], [2.4, -2.1, -0.6, 2.6], [0.4, 1.9, -2.9, 1.7]]) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.7, 6, 14), mat(0xe2703a));
    m.position.set(x, y, z); m.rotation.set(a, a * 1.7, a * 0.6);
    g.add(tag(m, 'Mitochondrion', 'The power stations. They burn sugar and oxygen to make the energy currency (ATP) that every job in the cell runs on.'));
  }
  for (const p of [[1.6, 0.5, -3.0], [3.0, 1.2, -0.7], [0.9, -1.0, -3.2], [2.0, 2.4, -0.7]]) g.add(tag(sphere(0.19, 0x58b368, V(...p)), 'Lysosome', 'A bag of digestive enzymes that breaks down worn-out parts and anything the cell has swallowed.'));
  g.add(tag(tube([V(2.6, 0.2, -2.8), V(2.2, -0.3, -3.0), V(2.7, -0.8, -2.6), V(2.2, -1.2, -2.9), V(2.8, -1.6, -2.3)], 0.07, 0x7fc4e8, 40), 'Smooth ER', 'A web of tubes that makes fats and hormones and helps clear toxins.'));
  const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 9), mat(0xcfd6de)); c1.position.set(1.3, 1.2, -1.3);
  const c2 = c1.clone(); c2.rotation.z = Math.PI / 2; c2.position.set(1.55, 1.2, -1.3);
  g.add(tag(c1, 'Centrioles', 'A pair of small barrels that organise the cell\'s internal scaffolding and pull the chromosomes apart when the cell divides.'), tag(c2, 'Centrioles', 'A pair of small barrels that organise the cell\'s internal scaffolding and pull the chromosomes apart when the cell divides.'));
  const pts = [];
  for (let i = 0; i < 26; i++) { const d = V(R() * 1, R() * 2 - 1, -R()).normalize(); pts.push(d.clone().multiplyScalar(1.5), d.clone().multiplyScalar(RAD - 0.05)); }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x9fb0c6, transparent: true, opacity: 0.45 })));
  if (shape === 'spindle') g.scale.set(1.9, 0.75, 1);
  return { group: g, d0: shape === 'star' ? 24 : shape === 'spindle' ? 24 : 17, dir: V(1, 0.35, -1), focus: V(0, 0, 0), label };
}

function dna() {
  const g = new THREE.Group();
  const cm = mat(0x8a6fd1);
  for (const [a, y] of [[0.42, 1], [-0.42, 1], [0.42, -1], [-0.42, -1]]) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 2.3, 8, 16), cm);
    m.position.set(-8.6 + Math.sin(a) * y * 1.45 * -1, y * 1.45 * Math.cos(a), 0); m.rotation.z = a * y;
    g.add(tag(m, 'Chromosome', 'When a cell is about to divide, each long DNA thread is packed into a compact X shape like this. Humans have 46 of them in almost every cell.'));
  }
  // beads on a string
  const path = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; path.push(V(-7.6 + t * 4.4, Math.sin(t * 9) * 0.7, Math.cos(t * 7) * 0.6)); }
  g.add(tag(tube(path, 0.05, 0xd7dbe3, 120), 'DNA thread', 'Unpacked, the DNA in one cell would be about two metres long. It fits because it is wound up very tightly.'));
  const beads = []; for (let i = 3; i < 40; i += 3) beads.push({ p: path[i] });
  g.add(tag(instances(new THREE.SphereGeometry(0.27, 14, 10), mat(0x4fb0c6), beads), 'Nucleosomes', 'DNA is wound twice round each of these protein spools (histones), like thread on a bobbin. This is the first step of packing.'));
  // the double helix
  const N = 34, rise = 0.33, x0 = -3, rad = 1, off = 2.3;
  const s1 = [], s2 = [];
  for (let i = -1; i <= N * 4 + 1; i++) { const a = i * 0.157, x = x0 + i * rise / 4; s1.push(V(x, rad * Math.cos(a), rad * Math.sin(a))); s2.push(V(x, rad * Math.cos(a + off), rad * Math.sin(a + off))); }
  g.add(tag(tube(s1, 0.13, 0x3d6fd6, 260), 'Backbone', 'Each side rail of the ladder is a chain of sugar and phosphate. The two rails twist round each other, which gives the double helix its shape.'));
  g.add(tag(tube(s2, 0.13, 0x3d6fd6, 260), 'Backbone', 'Each side rail of the ladder is a chain of sugar and phosphate. The two rails twist round each other, which gives the double helix its shape.'));
  const cols = { A: 0x58b368, T: 0xd64f4f, G: 0xe2b23c, C: 0x4fb0c6 }, pair = { A: 'T', T: 'A', G: 'C', C: 'G' };
  const seq = 'ATGCCGTATAGCTTAGGCATCGATTACGGCTAAT';
  const half = { A: [], T: [], G: [], C: [] };
  for (let i = 0; i < N; i++) {
    const a = i * 0.628, x = x0 + i * rise;
    const p1 = V(x, rad * Math.cos(a), rad * Math.sin(a)), p2 = V(x, rad * Math.cos(a + off), rad * Math.sin(a + off));
    const mid = p1.clone().lerp(p2, 0.5), len = p1.distanceTo(p2) / 2;
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), p2.clone().sub(p1).normalize());
    const b = seq[i % seq.length];
    half[b].push({ p: p1.clone().lerp(mid, 0.5), q, s: [1, len, 1] });
    half[pair[b]].push({ p: p2.clone().lerp(mid, 0.5), q, s: [1, len, 1] });
  }
  const names = { A: 'Adenine (A)', T: 'Thymine (T)', G: 'Guanine (G)', C: 'Cytosine (C)' };
  for (const k of 'ATGC') g.add(tag(instances(new THREE.CylinderGeometry(0.085, 0.085, 1, 8), mat(cols[k]), half[k]), names[k],
    'One of the four letters of the genetic code. A always pairs with T, and G always pairs with C. The order of these letters along the strand is the instruction itself: about 3 billion pairs in a full human set.'));
  return { group: g, d0: 19, dir: V(0.15, 0.3, 1), focus: V(1.5, 0, 0) };
}

function muscleTissue() {
  const g = new THREE.Group(), R = rng(3);
  const ft = stripes(); ft.repeat.set(1, 46);
  const fm = [mat(0xffffff, { map: ft, roughness: 0.4 }), mat(0xf2dcdc, { map: ft, roughness: 0.4 }), mat(0xffecec, { map: ft, roughness: 0.4 })];
  const nuc = [];
  hex(2, 1.04).forEach(([y, z], i) => {
    const centre = y === 0 && z === 0, len = centre ? 9.5 : 7;
    const f = rod(0.5, len, fm[i % 3], V(centre ? 1.25 : 0, y, z));
    g.add(tag(f, centre ? 'Muscle fibre' : 'Muscle fibres', centre ? 'One muscle fibre is a single, very long cell. This one is pulled out so you can zoom in and open it up.' : 'Each rod is one muscle cell. They run the length of the muscle and shorten together when a nerve tells them to.', centre));
    for (let k = 0; k < 4; k++) { const a = R() * 6.283; nuc.push({ p: V((R() - 0.5) * (len - 1) + (centre ? 1.25 : 0), y + 0.5 * Math.cos(a), z + 0.5 * Math.sin(a)), r: [a, 0, 0], s: [2.2, 0.45, 1] }); }
  });
  g.add(tag(instances(new THREE.SphereGeometry(0.09, 10, 8), mat(0x47296b), nuc), 'Nuclei', 'A muscle fibre has many nuclei, pushed out to the edge so they do not get in the way of the machinery that contracts.'));
  for (const [y, z, c, n] of [[0.52, 0.9, 0xd0392b, 'Capillary'], [-0.52, -0.9, 0xd0392b, 'Capillary'], [1.04, 0, 0x3d5fc0, 'Capillary'], [-0.52, 0.9, 0xd0392b, 'Capillary']])
    g.add(tag(rod(0.06, 7.3, c, V(0, y, z)), n, 'Hair-thin blood vessels thread between the fibres, bringing oxygen and fuel and carrying away waste and heat.'));
  const sheath = rod(2.85, 4.2, glass(0xf2d6c9, 0.38), V(-1.4, 0, 0), true);
  g.add(tag(sheath, 'Sheath (perimysium)', 'A sleeve of connective tissue bundles the fibres into a fascicle. Many fascicles bundled together make the whole muscle.'));
  g.add(tag(tube([V(2.2, 3.4, 1.6), V(2.6, 2.4, 1.2), V(2.9, 1.4, 0.6), V(3.2, 0.52, 0.1)], 0.07, 0xe9d36a, 24), 'Motor nerve ending', 'The nerve fibre that tells this muscle fibre when to contract.'));
  g.add(tag(sphere(0.16, 0xe9d36a, V(3.2, 0.5, 0.1), [1.6, 0.5, 1.2]), 'Motor nerve ending', 'The nerve fibre that tells this muscle fibre when to contract.'));
  return { group: g, d0: 17, dir: V(1, 0.45, 0.9), focus: V(4.6, 0, 0) };
}

function fibre() {
  const g = new THREE.Group(), R = rng(5);
  const tex = stripes(); tex.repeat.set(1, 9);
  const mm = mat(0xffffff, { map: tex });
  const mito = [];
  hex(2, 0.78).forEach(([y, z]) => {
    const centre = y === 0 && z === 0, len = centre ? 11.5 : 9;
    const m = rod(0.36, len, mm, V(centre ? 1.25 : 0, y, z));
    g.add(tag(m, 'Myofibril', centre ? 'A myofibril is a chain of identical units called sarcomeres, end to end. The stripes are those units. Zoom in on this one.' : 'Hundreds of these striped threads fill the fibre. They are the parts that actually shorten.', centre));
    for (let k = 0; k < 3; k++) mito.push({ p: V((R() - 0.5) * 8, y + 0.39, z + 0.2), r: [0, 0, Math.PI / 2], s: [1, 1, 1] });
  });
  g.add(tag(instances(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8), mat(0xe2703a), mito), 'Mitochondria', 'Muscle is packed with these power stations because contracting uses a great deal of energy.'));
  const sr = [];
  for (let i = -4; i <= 4; i++) sr.push({ p: V(i * 0.98 + 1.25, 0, 0), r: [0, Math.PI / 2, 0] });
  g.add(tag(instances(new THREE.TorusGeometry(0.4, 0.03, 6, 20), mat(0xe9d36a), sr), 'Sarcoplasmic reticulum', 'A lacy sleeve round each myofibril that stores calcium. When the nerve signal arrives it releases the calcium, and that is the trigger for contraction.'));
  g.add(tag(rod(2.3, 5.2, glass(0xe8a79b, 0.4), V(-1.9, 0, 0), true), 'Cell membrane (sarcolemma)', 'The outer skin of the muscle fibre. It carries the electrical signal from the nerve along the whole length of the cell.'));
  for (const [x, a] of [[-3.5, 0.4], [-1.6, 2.2], [-0.4, 4.0], [-2.8, 5.2]]) g.add(tag(sphere(0.3, 0x47296b, V(x, 2.25 * Math.cos(a), 2.25 * Math.sin(a)), [1.8, 0.5, 1]), 'Nucleus', 'One of the fibre\'s many nuclei, sitting just under the membrane.'));
  return { group: g, d0: 20, dir: V(1, 0.4, 0.9), focus: V(5.6, 0, 0) };
}

function sarcomere() {
  const g = new THREE.Group();
  const zm = mat(0x58b368, { transparent: true, opacity: 0.7, side: THREE.DoubleSide });
  const half = [new THREE.Group(), new THREE.Group()]; g.add(half[0], half[1]);
  [-4, 4].forEach((x, i) => half[i].add(tag(rod(2.4, 0.12, zm, V(x, 0, 0)), 'Z disc', 'The end wall of the sarcomere. The thin filaments are anchored to it. When the muscle contracts the two Z discs are pulled towards each other.')));
  g.add(tag(rod(2.2, 0.06, mat(0xd9b23c, { transparent: true, opacity: 0.55 }), V(0, 0, 0)), 'M line', 'The middle of the sarcomere, where the thick filaments are tied together.'));
  const thick = [], heads = [], thin = [[], []];
  hex(2, 0.85).forEach(([y, z]) => {
    thick.push({ p: V(0, y, z), r: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 26; i++) { const x = -2.35 + i * 0.188; if (Math.abs(x) < 0.3) continue; const a = i * 2.1; heads.push({ p: V(x, y + 0.13 * Math.cos(a), z + 0.13 * Math.sin(a)) }); }
  });
  hex(4, 0.49).forEach(([y, z]) => { if (Math.hypot(y, z) > 2.25) return; [-1, 1].forEach((sg, i) => thin[i].push({ p: V(sg * 2.55, y + 0.24, z), r: [0, 0, Math.PI / 2] })); });
  g.add(tag(instances(new THREE.CylinderGeometry(0.075, 0.075, 4.8, 8), mat(0xc0443c), thick), 'Thick filaments (myosin)', 'Bundles of the motor protein myosin. Their little heads grab the thin filaments and pull, using energy from ATP.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.055, 8, 6), mat(0xeb9a8f), heads), 'Myosin heads', 'Each head attaches to a thin filament, swings like an oar, lets go and reaches forward again, many times a second. Billions of these tiny pulls add up to the force of a muscle.'));
  const tm = mat(0x4f8fd9), tt = 'Rails of the protein actin. They slide in between the thick filaments as the myosin heads pull on them, so the whole unit gets shorter. The filaments themselves do not shrink. Watch them slide in and out.';
  thin.forEach((list, i) => half[i].add(tag(instances(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 6), tm, list), 'Thin filaments (actin)', tt)));
  // contract and relax: the two ends slide towards the middle and back
  const animate = t => { const k = 0.5 - 0.5 * Math.cos(t * 1.4); half[0].position.x = k * 0.8; half[1].position.x = -k * 0.8; };
  return { group: g, d0: 17, dir: V(0.5, 0.35, 1), focus: V(0, 0, 0), animate };
}

function nerve() {
  const g = new THREE.Group(), R = rng(9);
  g.add(tag(rod(3, 6, 0xe9dcb0, V(-1, 0, 0)), 'Outer coat (epineurium)', 'A tough protective sleeve round the whole nerve, with fat and blood vessels packed inside it.'));
  const axons = [], cores = [];
  for (const [y, z] of [[1.25, 0.4], [-1.2, 0.8], [0.0, -1.45], [-0.1, 0.2]].slice(0, 3)) {
    g.add(tag(rod(1.08, 7.2, 0xd6bd72, V(-0.35, y, z)), 'Fascicle', 'A bundle of nerve fibres inside its own sleeve (the perineurium). A nerve is several of these bundles running side by side.'));
    for (let i = 0; i < 46; i++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * 0.92, len = 0.3 + R() * 1.3;
      const p = V(3.25 + len / 2, y + r * Math.cos(a), z + r * Math.sin(a));
      axons.push({ p, r: [0, 0, Math.PI / 2], s: [1, len, 1] });
      cores.push({ p: p.clone().setX(3.25 + len + 0.02), r: [0, 0, Math.PI / 2] });
    }
  }
  g.add(tag(instances(new THREE.CylinderGeometry(0.075, 0.075, 1, 8), mat(0xf4e9a8), axons), 'Nerve fibres', 'Each strand is the long cable (axon) of one nerve cell, wrapped in fatty insulation. A big nerve holds many thousands.'));
  g.add(instances(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 6), mat(0x8a6a2a), cores));
  g.add(tag(rod(0.13, 6.6, 0xc0392b, V(-0.7, -0.75, 1.9)), 'Artery', 'Nerves have their own blood supply. Cut it off and the nerve stops working within minutes, which is why a limb "goes to sleep".'));
  g.add(tag(rod(0.13, 6.6, 0x3d5fc0, V(-0.7, -1.15, 1.75)), 'Vein', 'Drains blood back out of the nerve.'));
  // the long fibre we follow
  const ax = new THREE.Group();
  ax.add(rod(0.06, 4.6, 0xb98a3a, V(5.6, 1.25, 0.4)));
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.62, 6, 12), mat(0xf7efc4)); m.rotation.z = Math.PI / 2; m.position.set(4.0 + i * 1.05, 1.25, 0.4); ax.add(m); }
  g.add(tag(ax, 'One nerve fibre', 'A single axon with its insulating sheath. Zoom in to see the whole nerve cell it belongs to.', true));
  return { group: g, d0: 18, dir: V(1, 0.4, 0.8), focus: V(5.6, 1.25, 0.4) };
}

function neuron() {
  const g = new THREE.Group(), R = rng(21);
  const col = 0xe0b85c, soma = V(-5, 0, 0);
  g.add(tag(sphere(1.15, mat(col, { transparent: true, opacity: 0.8 }), soma), 'Cell body', 'The main body of the nerve cell. It keeps the cell alive and adds up all the incoming signals to decide whether to fire.'));
  g.add(tag(sphere(0.5, 0x7558b0, soma), 'Nucleus', 'Holds the cell\'s DNA, the same as in every other cell.'));
  const dend = new THREE.Group();
  const grow = (from, dir, len, r, depth) => {
    const to = from.clone().add(dir.clone().multiplyScalar(len));
    const mid = from.clone().lerp(to, 0.5).add(V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(len * 0.25));
    dend.add(tube([from, mid, to], r, col, 10));
    if (depth > 0) for (let k = 0; k < 2; k++) grow(to, dir.clone().add(V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.3)).normalize(), len * 0.72, r * 0.68, depth - 1);
  };
  for (let i = 0; i < 6; i++) { const d = V(-0.2 - R(), R() * 2 - 1, R() * 2 - 1).normalize(); grow(soma.clone().add(d.clone().multiplyScalar(1.0)), d, 1.5, 0.13, 3); }
  g.add(tag(dend, 'Dendrites', 'Branching antennae that receive signals from other nerve cells. One neuron can have thousands of connections on its dendrites.'));
  g.add(tag(rod(0.11, 9.6, col, V(0.2, 0, 0)), 'Axon', 'The cell\'s output cable. An electrical pulse travels down it at up to about 100 metres a second. Some axons in the leg are a metre long.'));
  const my = new THREE.Group(), nodes = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9, 6, 14), mat(0xf7efc4)); m.rotation.z = Math.PI / 2; m.position.set(-3.1 + i * 1.5, 0, 0); my.add(m); if (i) nodes.push({ p: V(-3.85 + i * 1.5, 0, 0), r: [0, Math.PI / 2, 0] }); }
  g.add(tag(my, 'Myelin sheath', 'Fatty insulation wrapped round the axon in segments. It makes the signal jump from gap to gap, which is far faster than creeping along a bare cable.'));
  g.add(tag(instances(new THREE.TorusGeometry(0.17, 0.035, 6, 16), mat(0xd0392b), nodes), 'Node of Ranvier', 'A small bare gap between two insulated segments. The signal is boosted here, then leaps to the next gap.'));
  const term = new THREE.Group();
  for (const [y, z] of [[0.9, 0.3], [0.2, -0.8], [-0.7, 0.5], [-0.1, 0.9]]) { const end = V(6.6, y, z); term.add(tube([V(5, 0, 0), V(5.8, y * 0.5, z * 0.5), end], 0.06, col, 10)); term.add(sphere(0.2, col, end)); }
  g.add(tag(term, 'Axon terminals', 'The far end of the cell, where it passes its message on to the next cell across a tiny gap. Zoom in on one.', true));
  return { group: g, d0: 21, dir: V(0.15, 0.3, 1), focus: V(6.6, 0.9, 0.3) };
}

function synapse() {
  const g = new THREE.Group(), R = rng(31);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(3, 40, 28, 0, Math.PI * 1.5, 0, Math.PI * 0.62), glass(0xe0b85c, 0.5));
  bulb.position.y = 1.9;
  g.add(tag(bulb, 'Axon terminal', 'The swollen tip of the sending nerve cell. When an electrical pulse arrives, it makes the tip release chemical messengers.'));
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 2.2, 24, 1, true), glass(0xe0b85c, 0.5)); stalk.position.set(0, 5.3, 0);
  g.add(tag(stalk, 'Axon', 'The cable the signal arrived along.'));
  const ves = [], inside = [];
  for (let i = 0; i < 14; i++) { const p = V((R() - 0.5) * 3.2, 1.5 + R() * 2.4, (R() - 0.5) * 3.2 - 0.3); if (p.distanceTo(V(0, 1.9, 0)) > 2.4) continue; ves.push({ p }); for (let k = 0; k < 5; k++) inside.push({ p: p.clone().add(V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.3)) }); }
  g.add(tag(instances(new THREE.SphereGeometry(0.3, 14, 10), glass(0x7fc4e8, 0.55), ves), 'Vesicles', 'Small bubbles filled with neurotransmitter, waiting at the tip. A signal makes them merge with the membrane and empty into the gap.'));
  const nt = inside.slice();
  for (let i = 0; i < 70; i++) nt.push({ p: V((R() - 0.5) * 3.4, 0.05 + R() * 0.75 - 0.5, (R() - 0.5) * 3.0) });
  g.add(tag(instances(new THREE.SphereGeometry(0.05, 6, 5), mat(0xffe066, { emissive: 0x554400 }), nt), 'Neurotransmitter', 'The chemical messenger. It drifts across the gap in under a thousandth of a second and locks onto receptors on the other side.'));
  for (const [x, z, a] of [[-1.3, -0.6, 0.5], [1.2, -1.0, 1.9]]) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.8, 6, 12), mat(0xe2703a)); m.position.set(x, 3.2, z); m.rotation.set(a, a, a); g.add(tag(m, 'Mitochondrion', 'Supplies the energy needed to refill and recycle the vesicles.')); }
  g.add(tag(sphere(3.6, 0xc98a5c, V(0, -2.6, 0), [1, 0.55, 1]), 'Receiving cell', 'The surface of the next cell: another neuron, a muscle fibre or a gland. The gap between the two cells is about 20 millionths of a millimetre.'));
  const rec = [];
  for (let i = 0; i < 18; i++) { const x = (R() - 0.5) * 4.2, z = (R() - 0.5) * 3.6; const y = -2.6 + 1.98 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 12.96)); rec.push({ p: V(x, y + 0.08, z) }); }
  g.add(tag(instances(new THREE.CylinderGeometry(0.13, 0.09, 0.34, 8), mat(0x9b6fd6), rec), 'Receptors', 'Docking proteins shaped to fit one kind of neurotransmitter. When enough of them are filled, the receiving cell responds: it fires, contracts or secretes.'));
  return { group: g, d0: 19, dir: V(1, 0.15, -1), focus: V(0, 0, 0) };
}

function vessel(vein) {
  const g = new THREE.Group(), R = rng(13);
  const radii = vein ? [2.2, 2.05, 1.9] : [2.6, 2.25, 1.9];
  const layers = [
    ['Outer coat (adventitia)', vein ? 0xd9d3e6 : 0xe6dccb, -1.0, 'A sleeve of tough collagen that anchors the vessel to the tissue around it and stops it over-stretching.'],
    ['Muscle layer (media)', vein ? 0x8f79b5 : 0xc0564a, 0.5, vein ? 'A thin layer of smooth muscle and elastic fibres. Veins carry blood at low pressure, so their walls are much thinner than an artery\'s.' : 'A thick band of smooth muscle and elastic fibres. It stretches with each heartbeat and springs back, and it tightens or relaxes to control blood pressure and flow.'],
    ['Inner lining (intima)', vein ? 0xc9b9e6 : 0xf0b7a8, 2.0, 'A single layer of flat cells, as smooth as glass, so blood slides past without clotting.'],
  ];
  layers.forEach(([n, c, end, t], i) => {
    const len = end + 4;
    g.add(tag(rod(radii[i], len, mat(c, { side: THREE.DoubleSide }), V(-4 + len / 2, 0, 0), true), n, t));
    const ring = new THREE.Mesh(new THREE.RingGeometry(i < 2 ? radii[i + 1] : 1.78, radii[i], 48), mat(c, { side: THREE.DoubleSide }));
    ring.rotation.y = Math.PI / 2; ring.position.x = end; g.add(tag(ring, n, t));
  });
  // red cells: biconcave discs
  const prof = []; for (let i = 0; i <= 14; i++) { const u = i / 14, r = u * 0.3; prof.push(new THREE.Vector2(r, 0.035 + 0.075 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 2 * (u < 0.87 ? 1 : (1 - u) / 0.13))); }
  for (let i = 14; i >= 0; i--) prof.push(new THREE.Vector2(prof[i].x, -prof[i].y));
  const rbc = [];
  for (let i = 0; i < 150; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 1.5; rbc.push({ p: V(-3.8 + R() * 8.6, r * Math.cos(a), r * Math.sin(a)), r: [R() * 3, R() * 3, R() * 3] }); }
  g.add(tag(instances(new THREE.LatheGeometry(prof, 18), mat(0xb3202a), rbc), 'Red blood cells', 'Dimpled discs packed with haemoglobin, the iron protein that carries oxygen. They have no nucleus, which leaves more room for cargo. About 5 million fit in a drop of blood the size of a pinhead.'));
  const pl = []; for (let i = 0; i < 30; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 1.6; pl.push({ p: V(-3.5 + R() * 8, r * Math.cos(a), r * Math.sin(a)), s: [1, 0.45, 1], r: [R() * 3, 0, R() * 3] }); }
  g.add(tag(instances(new THREE.SphereGeometry(0.09, 8, 6), mat(0xe8d48a), pl), 'Platelets', 'Tiny cell fragments that rush to any break in the vessel wall and clump together to start a clot.'));
  for (const p of [[1.2, 0.6, -0.5], [-1.5, -0.7, 0.4]]) g.add(tag(new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 2), mat(0xf4f1ea)).translateX(p[0]).translateY(p[1]).translateZ(p[2]), 'White blood cell', 'Part of the immune system. They patrol the blood and squeeze out through the vessel wall to fight infection.'));
  const w = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 2), mat(0xf4f1ea)); w.position.set(3.9, 0.2, 0.3);
  g.add(tag(w, 'White blood cell', 'This one has drifted out of the cut end. Zoom in to go inside it.', true));
  return { group: g, d0: 18, dir: V(1, 0.35, 0.75), focus: V(3.9, 0.2, 0.3) };
}

function skin() {
  const g = new THREE.Group(), R = rng(17), W = 8, D = 4, zf = D / 2 + 0.02;
  const slab = (y0, y1, c, n, t, nx) => { const m = new THREE.Mesh(new THREE.BoxGeometry(W, y1 - y0, D), mat(c)); m.position.y = (y0 + y1) / 2; g.add(tag(m, n, t, nx)); return m; };
  slab(-3.4, -1.5, 0xe8c76a, 'Fat layer (hypodermis)', 'A cushion of fat under the skin. It pads the body, keeps heat in and stores energy.');
  slab(-1.5, 1.2, 0xe89a8a, 'Dermis', 'The thick, tough middle layer, made mostly of collagen. It holds the blood vessels, nerves, sweat glands and hair roots.');
  slab(1.2, 1.72, 0xd9a98a, 'Epidermis', 'The outer layer, only about a tenth of a millimetre thick in most places. New cells are made at the bottom and pushed upward. Zoom in to see one.', true);
  slab(1.72, 1.82, 0xecd2bb, 'Dead cell layer', 'The surface is 15 to 20 layers of flat, dead, toughened cells. They flake off all the time and are replaced from below about once a month.');
  const fat = []; for (let i = 0; i < 46; i++) fat.push({ p: V((R() - 0.5) * (W - 0.6), -3.1 + R() * 1.35, zf - 0.1), s: 0.75 + R() * 0.6 });
  g.add(tag(instances(new THREE.SphereGeometry(0.26, 12, 8), mat(0xf2d77c), fat), 'Fat cells', 'Each ball is one fat cell, swollen with a single droplet of stored oil.'));
  // hair + its bits
  g.add(tag(tube([V(-2.2, -1.75, zf), V(-2.1, 0, zf), V(-1.85, 1.75, zf)], 0.22, 0xb5706a, 20), 'Hair follicle', 'A pocket of skin growing down into the dermis. The hair is made at the bottom of it.'));
  g.add(tag(sphere(0.3, 0x8f4a44, V(-2.2, -1.8, zf)), 'Hair bulb', 'The living root. Cells here divide fast, harden and are pushed up as the hair shaft.'));
  g.add(tag(tube([V(-2.2, -1.6, zf + 0.05), V(-2.08, 0, zf + 0.05), V(-1.8, 1.8, zf + 0.05), V(-1.2, 3.6, zf + 0.3)], 0.085, 0x3b2a20, 30), 'Hair shaft', 'The hair you can see is dead, hardened protein (keratin), which is why a haircut does not hurt.'));
  g.add(tag(sphere(0.3, 0xf0e0a0, V(-1.55, 0.35, zf), [1, 1.3, 0.7]), 'Oil gland', 'Makes the oil (sebum) that keeps hair and skin supple and waterproof.'));
  g.add(tag(tube([V(-2.3, -0.9, zf), V(-2.9, 0.2, zf), V(-3.3, 1.15, zf)], 0.07, 0xc0443c, 12), 'Hair muscle', 'A tiny muscle that pulls the hair upright when you are cold or frightened. That is a goosebump.'));
  // sweat gland: a coil with a duct
  const coil = []; for (let i = 0; i <= 60; i++) { const t = i / 60 * 6 * Math.PI; coil.push(V(1.6 + 0.42 * Math.cos(t) * (0.7 + 0.3 * Math.sin(t * 0.37)), -1.3 + 0.3 * Math.sin(t * 1.3) + 0.25 * Math.cos(t * 0.5), zf + 0.05 + 0.1 * Math.sin(t))); }
  g.add(tag(tube(coil, 0.075, 0x8fb7d9, 160), 'Sweat gland', 'A coiled tube that draws water and salt out of the blood. Evaporating sweat is how the body sheds heat.'));
  const duct = []; for (let i = 0; i <= 20; i++) { const t = i / 20; duct.push(V(1.6 + 0.12 * Math.sin(t * 14) * (t > 0.6 ? 1 : 0.3), -0.95 + t * 2.8, zf + 0.05)); }
  g.add(tag(tube(duct, 0.05, 0x8fb7d9, 60), 'Sweat duct', 'Carries sweat up to a pore on the surface.'));
  // blood supply
  const loop = (c, y, dx) => { const p = [V(-W / 2, y, zf)]; for (let i = 0; i < 5; i++) { const x = -3 + i * 1.5 + dx; p.push(V(x - 0.25, y, zf), V(x - 0.08, 0.95, zf), V(x + 0.08, 0.95, zf), V(x + 0.25, y, zf)); } p.push(V(W / 2, y, zf)); return tube(p, 0.045, c, 200); };
  g.add(tag(loop(0xd0392b, -1.25, 0), 'Arteries and capillaries', 'Small loops of blood vessel rise towards the surface to feed the skin. Widening them dumps heat (you flush); narrowing them saves it (you go pale).'));
  g.add(tag(loop(0x3d5fc0, -1.4, 0.4), 'Veins', 'Carry the blood back down and away.'));
  g.add(tag(tube([V(3.2, -3.4, zf), V(3.1, -1.5, zf), V(3.25, 0.2, zf), V(3.1, 0.9, zf)], 0.05, 0xe9d36a, 30), 'Nerve', 'Carries touch, pressure, heat, cold and pain signals to the spinal cord and brain.'));
  g.add(tag(sphere(0.17, 0xe9d36a, V(3.1, 0.98, zf), [0.8, 1.3, 0.8]), 'Touch sensor', 'A nerve ending wrapped in a little capsule just under the epidermis. Fingertips have the most.'));
  return { group: g, d0: 17, dir: V(0.25, 0.25, 1), focus: V(0.4, 1.46, zf) };
}

function connective() {
  const g = new THREE.Group(), R = rng(23);
  const fm = [mat(0xf1ead8), mat(0xe8dfc8), mat(0xf6f0e2)];
  hex(3, 0.44).forEach(([y, z], i) => {
    if (Math.hypot(y, z) > 1.45) return;
    const ph = R() * 6.283, pts = [];
    for (let k = 0; k <= 24; k++) { const x = -4.5 + k * 0.375; pts.push(V(x, y + 0.09 * Math.sin(x * 2.4 + ph), z + 0.06 * Math.cos(x * 2.0 + ph))); }
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.2, 7), fm[i % 3]);
    g.add(tag(t, 'Collagen fibres', 'Tendons, ligaments and fascia are mostly collagen, a protein spun into ropes. Weight for weight it is about as strong as steel. The slight wave lets it give a little before it pulls tight.'));
  });
  const cells = [[-2.4, 0.3], [0.2, 1.4], [2.3, 2.6], [-0.9, 4.4], [1.4, 5.3]];
  cells.forEach(([x, a], i) => {
    const p = V(x, 1.62 * Math.cos(a), 1.62 * Math.sin(a)), first = i === 1;
    const c = sphere(0.5, first ? 0x2f6fdf : 0x9b6fd6, p, [1.7, 0.2, 0.45]); c.rotation.x = a - Math.PI / 2;
    g.add(tag(c, 'Fibroblast', first ? 'The cell that spins collagen and repairs the tissue after a strain. Zoom in to go inside it.' : 'Flat, stretched-out cells lying between the fibres. They make the collagen and keep it in repair.', first));
  });
  g.add(tag(rod(0.07, 8.6, 0xd0392b, V(0, -1.72, 0.4)), 'Blood vessel', 'There are very few of these. A poor blood supply is why tendons and ligaments heal so slowly.'));
  return { group: g, d0: 16, dir: V(0.8, 0.75, 0.9), focus: V(0.2, 1.7, 0.3) };
}

function cartilage() {
  const g = new THREE.Group(), R = rng(27);
  const block = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 4), glass(0xcfe6ee, 0.38));
  g.add(tag(block, 'Matrix', 'A firm, slippery gel of collagen and molecules that hold water like a sponge. Squeeze it and it springs back, which makes it an ideal cushion in joints.'));
  const top = new THREE.Mesh(new THREE.BoxGeometry(7, 0.22, 4), mat(0xe3a59a)); top.position.y = 2.11;
  g.add(tag(top, 'Outer skin (perichondrium)', 'A layer that feeds most cartilage and can lay down new cells. Cartilage has no blood vessels of its own, so it heals poorly once damaged.'));
  const lac = [], ch = [];
  for (let i = 0; i < 26; i++) {
    const p = V((R() - 0.5) * 6, (R() - 0.5) * 3.2, (R() - 0.5) * 3.2);
    lac.push({ p, s: [1.25, 1, 1] });
    if (R() > 0.4) { ch.push({ p: p.clone().add(V(-0.17, 0, 0)) }, { p: p.clone().add(V(0.17, 0, 0)) }); } else ch.push({ p });
  }
  g.add(tag(instances(new THREE.SphereGeometry(0.42, 14, 10), glass(0x9fc3cf, 0.45), lac), 'Lacuna', 'A small pocket in the gel. Each one holds one or two cartilage cells.'));
  g.add(tag(instances(new THREE.SphereGeometry(0.2, 12, 8), mat(0x7a6fd1), ch), 'Cartilage cells (chondrocytes)', 'The cells that make and maintain the gel around them. They often sit in pairs because one has just divided. Zoom in to go inside one.', true));
  return { group: g, d0: 16, dir: V(0.6, 0.45, 1), focus: V(0, 0, 0) };
}

function epithelium() {
  const g = new THREE.Group(), R = rng(29);
  const solid = mat(0xe7a0a0), clear = glass(0xe7a0a0, 0.4);
  const geo = new THREE.BoxGeometry(0.94, 1.1, 0.94);
  const cellsS = [], cellsC = [], nuc = [], villi = [];
  for (let i = 0; i < 7; i++) for (let k = 0; k < 4; k++) {
    const p = V(-3 + i, 0.55, -1.5 + k);
    (k === 3 ? cellsC : cellsS).push({ p });
    nuc.push({ p: p.clone().setY(0.42) });
    for (let m = 0; m < 9; m++) villi.push({ p: V(p.x + (R() - 0.5) * 0.8, 1.16, p.z + (R() - 0.5) * 0.8) });
  }
  g.add(tag(instances(geo, solid, cellsS), 'Lining cells', 'Organs and glands are built from sheets and clusters of working cells like these, each kind specialised for its job: absorbing, filtering or secreting. Zoom in to go inside one.', true));
  g.add(tag(instances(geo, clear, cellsC), 'Lining cells', 'The front row is shown see-through so you can see a nucleus in each cell.', true));
  g.add(tag(instances(new THREE.SphereGeometry(0.26, 14, 10), mat(0x7558b0), nuc), 'Nucleus', 'Every one of these cells carries a full copy of your DNA.'));
  g.add(tag(instances(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 5), mat(0xf2c4c4), villi), 'Microvilli', 'Microscopic fingers on the surface of many lining cells. They multiply the surface area for absorbing or secreting.'));
  const bm = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.1, 4.1), mat(0xb48ad6)); bm.position.set(0, -0.06, 0);
  g.add(tag(bm, 'Basement membrane', 'A thin mat of protein that the cells sit on and are anchored to.'));
  const ct = new THREE.Mesh(new THREE.BoxGeometry(7.1, 1.5, 4.1), mat(0xf0d9c4)); ct.position.set(0, -0.87, 0);
  g.add(tag(ct, 'Supporting tissue', 'Loose connective tissue underneath carries the blood vessels and nerves. The lining cells have no blood vessels of their own, so food and oxygen seep up from here.'));
  g.add(tag(rod(0.13, 7.3, 0xd0392b, V(0, -0.75, 2.06)), 'Capillary', 'Brings oxygen and nutrients to the cells above and takes away what they produce.'));
  g.add(tag(rod(0.13, 7.3, 0x3d5fc0, V(0, -1.2, 2.06)), 'Small vein', 'Drains blood away from the tissue.'));
  return { group: g, d0: 15, dir: V(0.35, 0.5, 1), focus: V(0, 0.6, 1.5) };
}

// ---------------------------------------------------------------- which path a body part takes
const L = (title, scale, intro, make) => ({ title, scale, intro, make });
const CELL = (shape, name, tint) => L(name, 'about 0.02 mm across', 'One living cell, with part of its skin cut away. Tap the parts inside.', () => cell(shape, name, tint));
const DNA = L('DNA', 'the helix is 2 millionths of a mm wide', 'Inside the nucleus: a chromosome unpacking into the double helix. The coloured rungs are the letters of the genetic code.', dna);
const PATHS = {
  bone: [L('Bone tissue', 'about 1 mm across', 'A plug of compact bone. Bone is living tissue with its own blood supply.', bone), CELL('star', 'Bone cell (osteocyte)', 0xd9c8a3), DNA],
  muscle: [L('Muscle bundle', 'about 0.5 mm across', 'A bundle of muscle fibres. Each rod is one cell.', muscleTissue), L('Muscle fibre', 'about 0.05 mm across', 'One muscle cell opened up. It is stuffed with striped threads called myofibrils.', fibre), L('Sarcomere', 'about 0.002 mm long', 'The engine of movement, shown contracting and relaxing: two sets of protein filaments slide past each other. Every movement you make is billions of these shortening at once.', sarcomere)],
  nerve: [L('Nerve', 'about 2 mm across', 'A nerve is a cable of thousands of fibres, bundled and insulated.', nerve), L('Nerve cell (neuron)', 'cell body about 0.05 mm across', 'A single nerve cell. Signals come in on the left and go out on the right.', neuron), L('Synapse', 'gap is 0.00002 mm', 'Where one nerve cell passes its message to the next. The signal crosses the gap as a chemical.', synapse)],
  brain: [L('Nerve cell (neuron)', 'cell body about 0.05 mm across', 'The brain holds about 86 billion of these, each wired to thousands of others.', neuron), L('Synapse', 'gap is 0.00002 mm', 'Where one nerve cell passes its message to the next. Learning is largely these connections getting stronger or weaker.', synapse)],
  artery: [L('Artery', 'a few mm across', 'An artery with its wall peeled back in layers, and blood inside.', () => vessel(false)), CELL('round', 'White blood cell', 0xdfe6ee), DNA],
  vein: [L('Vein', 'a few mm across', 'A vein with its wall peeled back in layers, and blood inside.', () => vessel(true)), CELL('round', 'White blood cell', 0xdfe6ee), DNA],
  skin: [L('Skin', 'about 4 mm deep', 'A block of skin seen from the side, with everything that lives in it.', skin), CELL('round', 'Skin cell (keratinocyte)', 0xe3b79c), DNA],
  connective: [L('Tendon and ligament tissue', 'about 0.5 mm across', 'Ropes of collagen, with a few cells that maintain them.', connective), CELL('spindle', 'Fibroblast', 0xcdb7e8), DNA],
  cartilage: [L('Cartilage', 'about 0.5 mm across', 'A block of cartilage. The cells live in little pockets in a firm gel.', cartilage), CELL('round', 'Cartilage cell (chondrocyte)', 0xbfdbe6), DNA],
  organ: [L('Organ tissue', 'about 0.1 mm across', 'A simplified sheet of organ lining cells. Each organ has its own special arrangement; organ-by-organ detail comes next.', epithelium), CELL('round', 'Organ cell', 0xe7a0a0), DNA],
  lymph: [CELL('round', 'White blood cell (lymphocyte)', 0xdfe6ee), DNA],
};
const SARC = PATHS.muscle[2], NEURON = PATHS.nerve[1], SYN = PATHS.nerve[2];
Object.assign(PATHS, {
  cardiac: [L('Heart muscle', 'about 0.2 mm across', 'Heart muscle cells are short, branched and locked end to end, so the whole wall squeezes as one. They never rest: about 100,000 beats a day.', ORGAN.cardiac), SARC],
  alveoli: [L('Air sacs (alveoli)', 'each sac about 0.2 mm across', 'The end of the airway: a bunch of tiny air sacs wrapped in blood vessels. The lungs hold hundreds of millions of them, with a combined surface of roughly 70 square metres.', ORGAN.alveoli), L('Gas exchange', 'wall is 0.0005 mm thick', 'The wall between air and blood. Oxygen crosses into the blood and carbon dioxide crosses out, simply by drifting from where there is more to where there is less.', ORGAN.gasExchange)],
  airway: [L('Airway wall', 'windpipe is about 20 mm across', 'A piece of airway, opened along one side so you can see the lining.', ORGAN.airway), CELL('round', 'Ciliated lining cell', 0xf0b7a8), DNA],
  liver: [L('Liver lobule', 'about 1 mm across', 'The liver is built from about a million of these six-sided units. Blood flows in from the corners, past the liver cells, to the vein in the middle.', ORGAN.liver), CELL('round', 'Liver cell (hepatocyte)', 0xc98a6a), DNA],
  kidney: [L('Nephron', 'about 30 mm long if uncoiled', 'The kidney\'s filter unit. Each kidney has about a million. Together they filter about 180 litres of fluid a day and take 99% of it back.', ORGAN.nephron), CELL('round', 'Kidney tubule cell', 0xe2c46a), DNA],
  stomach: [L('Stomach wall', 'about 5 mm thick', 'A slice through the stomach wall: a pitted lining that makes acid and enzymes, on top of three layers of muscle that churn the food.', ORGAN.stomach), CELL('round', 'Acid-making cell (parietal cell)', 0xe9a25c), DNA],
  smallgut: [L('Intestinal lining', 'villi about 0.5 to 1 mm tall', 'The inside of the small intestine is a carpet of tiny fingers called villi. This is where food is absorbed into the blood.', () => ORGAN.gut(false)), CELL('round', 'Absorbing cell (enterocyte)', 0xe7a0a0), DNA],
  colon: [L('Colon lining', 'about 3 mm thick', 'The large intestine has no villi. Its lining is flat, dotted with deep pits, and its job is to take back water and move things along.', () => ORGAN.gut(true)), CELL('round', 'Colon lining cell', 0xe7a0a0), DNA],
  pancreas: [L('Pancreas tissue', 'about 1 mm across', 'Two organs in one: clusters that make digestive juice, and scattered islands of cells that make the hormones controlling blood sugar.', () => ORGAN.gland(true)), CELL('round', 'Beta cell (makes insulin)', 0x9cc3e8), DNA],
  gland: [L('Gland tissue', 'about 1 mm across', 'Berry-like clusters of cells make the secretion, and a tree of ducts carries it away.', () => ORGAN.gland(false)), CELL('round', 'Gland cell', 0xd9a6c4), DNA],
  thyroid: [L('Thyroid tissue', 'follicles about 0.2 mm across', 'The thyroid is packed with hollow balls of cells. Each ball stores thyroid hormone in its centre until the body calls for it.', ORGAN.thyroid), CELL('round', 'Thyroid cell', 0xd98aa0), DNA],
  bladder: [L('Bladder wall', 'about 3 mm thick when empty', 'A stretchy waterproof lining on top of a thick coat of muscle.', ORGAN.bladder), CELL('round', 'Lining cell (urothelium)', 0xe7a0a0), DNA],
  retina: [L('Retina', 'about 0.25 mm thick', 'The light-sensing layer at the back of the eye, seen edge-on. Light comes in from the top and has to pass through the wiring to reach the sensors at the bottom.', ORGAN.retina), NEURON, SYN],
  tooth: [L('Inside a tooth', 'about 20 mm long', 'A tooth with a quarter cut away, sitting in its socket in the jaw.', ORGAN.tooth)],
});
function organKind(n) {
  if (/lobe of (left|right) lung/i.test(n)) return 'alveoli';
  if (/bronch|trachea/i.test(n)) return 'airway';
  if (/liver/i.test(n)) return 'liver';
  if (/^kidney/i.test(n)) return 'kidney';
  if (/renal pelvis|ureter|bladder|urethra/i.test(n)) return 'bladder';
  if (/^stomach/i.test(n)) return 'stomach';
  if (/duodenum|jejunum|ileum/i.test(n)) return 'smallgut';
  if (/colon$|appendix$|rectum/i.test(n) && !/meso/i.test(n)) return 'colon';
  if (/^pancreas$/i.test(n)) return 'pancreas';
  if (/parotid gland|submandibular gland|sublingual gland|prostate|seminal gland/i.test(n)) return 'gland';
  if (/^thyroid/i.test(n)) return 'thyroid';
  if (/^tongue/i.test(n)) return 'muscle';
  return 'organ';
}
Object.assign(PATHS, {
  uterus: [L('Womb wall', 'about 20 mm thick', 'A slice through the wall of the womb: a thick coat of muscle, and on top of it the lining that is rebuilt every month.', ORGAN.uterus), CELL('spindle', 'Womb muscle cell', 0xd98a80), DNA],
  ovary: [L('Inside an ovary', 'about 30 mm long', 'An ovary with its outer layer made see-through. It stores the eggs, each in its own ball of cells, and you can see them at every stage of growing.', ORGAN.ovary), CELL('round', 'Egg cell', 0xf6e3b0), DNA],
  breast: [L('Milk gland', 'one cluster is about 2 mm across', 'Deep in the breast: a cluster of milk sacs and the ducts that drain them, packed in fat.', ORGAN.breast), CELL('round', 'Milk-making cell', 0xf0c4cf), DNA],
});
export function kindFor(p) {
  const n = p.name, t = p.tags;
  const has = (...x) => x.some(k => t.includes(k));
  switch (p.sys) {
    case 'skin': return /hair|nail/i.test(n) ? null : 'skin';
    case 'muscles': return (has('Fascia', 'Fasciae', 'Tendon sheaths', 'Bursae') || /tendon|fascia|aponeurosis|retinaculum|bursa|sheath|ligament|tract|septum|linea/i.test(n)) ? 'connective' : 'muscle';
    case 'skeleton': return has('Teeth') || /tooth|teeth|incisor|canine|molar/i.test(n) ? 'tooth' : (has('Cartilages', 'Costal cartilages') || /cartilage/i.test(n)) ? 'cartilage' : 'bone';
    case 'joints': return /disc|cartilage|menisc|labrum/i.test(n) ? 'cartilage' : 'connective';
    case 'cardio': return has('Heart') ? (/leaflet|valve/i.test(n) ? 'connective' : 'cardiac') : (has('Systemic veins', 'Pulmonary veins', 'Venous system') || /\bvein|venous|sinus\b/i.test(n)) ? 'vein' : 'artery';
    case 'nervous': return /^Retina/.test(n) ? 'retina' : /^(Sclera|Cornea)/.test(n) ? 'connective' : /^(Iris|Lens)/.test(n) || /ventricle|aqueduct/i.test(n) ? null : has('Central nervous system', 'Brain') ? 'brain' : 'nerve';
    case 'organs': return organKind(n);
    case 'lymph': return 'lymph';
    case 'female': return /breast/i.test(n) ? 'breast' : /uterus|womb/i.test(n) ? 'uterus' : /^ovary/i.test(n) ? 'ovary' : /tube/i.test(n) ? 'airway' : 'organ';
    case 'fskin': return 'skin';
    default: return null;
  }
}

// ---------------------------------------------------------------- the microscope itself
export class Micro {
  constructor({ renderer, canvas, OrbitControls, ui, env }) {
    this.renderer = renderer; this.canvas = canvas; this.ui = ui; this.env = env;
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.05, 400);
    const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(0.5, 0.9, 1.3); this.cam.add(key);
    const fill = new THREE.DirectionalLight(0x9bbcff, 0.5); fill.position.set(-1, -0.3, -0.5); this.cam.add(fill);
    this.ctl = new OrbitControls(this.cam, canvas);
    this.ctl.enableDamping = true; this.ctl.dampingFactor = 0.12; this.ctl.enabled = false; this.ctl.enablePan = false;
    this.ctl.addEventListener('change', () => { this.dirty = true; });
    this.active = false; this.dirty = false; this.busy = false;
    this.ray = new THREE.Raycaster(); this.shift = 0;
  }
  open(part, kind) {
    this.path = PATHS[kind]; this.part = part; this.active = true; this.ctl.enabled = true;
    this.go(0);
  }
  close() { this.active = false; this.ctl.enabled = false; this.scene = null; this.ui.closed(); }
  go(i) {
    if (this.busy) return;
    if (i < 0) { this.fadeThen(() => this.close()); return; }
    if (i >= this.path.length) return;
    this.busy = true;
    this.fadeThen(() => {
      try { this.build(i); } catch (e) { console.error(e); this.busy = false; this.close(); return; }
      this.busy = false;
    });
  }
  build(i) {
    const lv = this.path[i]; this.i = i; this.level = lv;
    const built = lv.make();
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0a111c);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x3a4660, 0.6), built.group, this.cam);
    sc.environment = this.env; sc.environmentIntensity = 0.5;
    this.scene = sc; this.anim = built.animate || null;
    // start far enough back to see the whole model on this screen shape
    const sph = new THREE.Box3().setFromObject(built.group).getBoundingSphere(new THREE.Sphere());
    const v = THREE.MathUtils.degToRad(this.cam.fov) / 2, h = Math.atan(Math.tan(v) * this.cam.aspect);
    this.d0 = Math.max(built.d0 * 0.8, (sph.radius * 0.86) / Math.sin(Math.min(v, h)));
    const last = i === this.path.length - 1;
    // start centred on the whole model; as you zoom in the view drifts onto the part that leads deeper
    this.centre = sph.center.clone(); this.focus = built.focus.clone();
    this.ctl.target.copy(this.centre);
    this.cam.position.copy(this.centre).add(built.dir.clone().normalize().multiplyScalar(this.d0));
    this.ctl.minDistance = this.d0 * (last ? 0.1 : 0.22); this.ctl.maxDistance = this.d0 * 2.3;
    this.ctl.update();
    this.ui.level(this.path, i, this.part);
    this.dirty = true;
  }
  fadeThen(fn) { this.ui.fade(true); setTimeout(() => { fn(); this.ui.fade(false); }, 230); }
  resize(w, h, shift) { this.cam.aspect = w / h; this.shift = shift; this.cam.setViewOffset(w, h, 0, shift, w, h); this.cam.updateProjectionMatrix(); this.dirty = true; }
  frame() {
    if (!this.scene) return;
    if (this.ctl.update()) this.dirty = true;
    if (!this.busy) {
      const d = this.cam.position.distanceTo(this.ctl.target);
      const t = Math.min(1, Math.max(0, 1 - (d - this.d0 * 0.3) / (this.d0 * 0.6)));
      this.ctl.target.lerpVectors(this.centre, this.focus, t * t);
      if (d < this.d0 * 0.26 && this.i < this.path.length - 1) { this.go(this.i + 1); return; }
      if (d > this.d0 * 2.2) { this.go(this.i - 1); return; }
    }
    if (this.anim) { this.anim(performance.now() / 1000); this.dirty = true; }
    if (!this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.cam);
  }
  tap(x, y) {
    if (!this.scene) return;
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.cam);
    for (const h of this.ray.intersectObjects(this.scene.children, true)) {
      let o = h.object;
      while (o && !o.userData.info) o = o.parent;
      if (o) { this.ui.info(o.userData.info); return; }
    }
    this.ui.info(null);
  }
}
