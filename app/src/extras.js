// Blood flow along the vessel centre-lines, vessel tracing, and muscle breakdown data.
import * as THREE from 'three';

// ---------------------------------------------------------------- blood flow
const WARM = [1.0, 0.36, 0.26], COOL = [0.36, 0.56, 1.0];
const oxy = k => k === 'a' || k === 'pv';           // oxygen-rich blood
const fromHeart = k => k === 'a' || k === 'pa';

function mkLine(pts, kind) {
  const n = pts.length / 3, cum = new Float32Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1]);
  return { pts, cum, len: cum[n - 1], kind, n };
}
function nearest(line, x, y, z) {
  let best = 1e9, bi = 0;
  for (let i = 0; i < line.n; i++) { const d = (line.pts[i * 3] - x) ** 2 + (line.pts[i * 3 + 1] - y) ** 2 + (line.pts[i * 3 + 2] - z) ** 2; if (d < best) { best = d; bi = i; } }
  return [best, bi];
}

export class Flow {
  constructor(scene) {
    this.scene = scene; this.active = false; this.v = null; this.points = null; this.t = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { size: { value: 0.0035 }, scale: { value: 800 } },
      vertexShader: 'attribute vec3 aCol; uniform float size; uniform float scale; varying vec3 vC; void main(){ vC=aCol; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(size*scale/-mv.z,1.6,26.0); }',
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(vC*1.25, smoothstep(0.5,0.12,d)); }',
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
  }
  async load() {
    if (this.v) return;
    const raw = await (await fetch('data/vessels.json')).json();
    this.v = {};
    for (const id in raw) {
      const [kind, parent, lines] = raw[id];
      this.v[id] = { kind, parent, lines: lines.map(l => mkLine(Float32Array.from(l, c => c / 10000), kind)).filter(l => l.len > 0.002) };
    }
    if (this.shape) this.reshape(this.shape);
  }
  // move every vessel line through a reshaping function (or back to the original with null)
  reshape(fn) {
    this.shape = fn; if (!this.v) return;
    const v = new THREE.Vector3();
    for (const id in this.v) this.v[id].lines = this.v[id].lines.map(l => {
      const p0 = l.p0 || l.pts; let pts = p0;
      if (fn) { pts = new Float32Array(p0.length); for (let i = 0; i < p0.length; i += 3) { fn(v.set(p0[i], p0[i + 1], p0[i + 2])); pts[i] = v.x; pts[i + 1] = v.y; pts[i + 2] = v.z; } }
      const nl = mkLine(pts, l.kind); nl.p0 = p0; return nl;
    });
  }
  // put particles on a set of lines. density = particles per metre
  seed(lines, density, size) {
    if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); }
    let count = 0; for (const l of lines) count += Math.max(1, Math.round(l.len * density));
    this.pl = new Uint16Array(count); this.ps = new Float32Array(count); this.pseg = new Uint16Array(count);
    this.lines = lines;
    const col = new Float32Array(count * 3);
    let k = 0;
    lines.forEach((l, li) => {
      const n = Math.max(1, Math.round(l.len * density)), c = oxy(l.kind) ? WARM : COOL;
      for (let i = 0; i < n; i++, k++) { this.pl[k] = li; this.ps[k] = (i + Math.random()) / n * l.len; col.set(c, k * 3); }
    });
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 3);
    this.points = new THREE.Points(geo, this.mat);
    this.points.renderOrder = 50; this.points.frustumCulled = false;
    this.mat.uniforms.size.value = size;
    this.scene.add(this.points);
    this.active = true;
    this.update(0);
  }
  all() { const ls = []; for (const id in this.v) { if (this.skip && this.skip.has(id)) continue; ls.push(...this.v[id].lines); } this.seed(ls, 115, 0.0034); }
  stop() { if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); this.points = null; } this.active = false; }
  // heartbeat: arteries surge with each beat, veins flow steadily
  beat() { const ph = (this.t * 72 / 60) % 1; return Math.exp(-((ph - 0.14) ** 2) / 0.012); }
  update(dt) {
    if (!this.points) return;
    this.t += dt;
    const surge = 0.3 + 1.9 * this.beat(), base = 0.13 * dt;
    const { pl, ps, pseg, pos, lines } = this;
    for (let i = 0; i < pl.length; i++) {
      const l = lines[pl[i]];
      let s = ps[i] + base * (fromHeart(l.kind) ? surge : 0.6), g = pseg[i];
      if (s >= l.len) { s -= l.len; g = 0; }
      while (g < l.n - 2 && l.cum[g + 1] < s) g++;
      const f = (s - l.cum[g]) / ((l.cum[g + 1] - l.cum[g]) || 1), a = g * 3;
      pos[i * 3] = l.pts[a] + (l.pts[a + 3] - l.pts[a]) * f;
      pos[i * 3 + 1] = l.pts[a + 1] + (l.pts[a + 4] - l.pts[a + 1]) * f;
      pos[i * 3 + 2] = l.pts[a + 2] + (l.pts[a + 5] - l.pts[a + 2]) * f;
      ps[i] = s; pseg[i] = g;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
  // the full path blood takes between the heart and this vessel
  route(id) {
    const v = this.v[id]; if (!v || !v.lines.length) return null;
    const chain = []; let k = id;
    while (k && this.v[k] && !chain.includes(k)) { chain.push(k); k = this.v[k].parent; }
    const out = fromHeart(v.kind), seq = out ? chain.slice().reverse() : chain;
    const longest = x => x.lines.reduce((a, b) => (b.len > a.len ? b : a));
    const pts = [];
    const push = (l, i0, i1) => { for (let i = i0; i <= i1; i++) pts.push(l.pts[i * 3], l.pts[i * 3 + 1], l.pts[i * 3 + 2]); };
    for (let j = 0; j < seq.length; j++) {
      const cur = this.v[seq[j]]; if (!cur.lines.length) continue;
      if (out) {
        if (j === seq.length - 1) { const l = longest(cur); push(l, 0, l.n - 1); continue; }
        const nx = this.v[seq[j + 1]]; if (!nx.lines.length) continue;
        const s = longest(nx).pts; let best = null;
        for (const l of cur.lines) { const [d, i] = nearest(l, s[0], s[1], s[2]); if (!best || d < best[0]) best = [d, l, i]; }
        push(best[1], 0, best[2]);
      } else {
        if (!pts.length) { const l = longest(cur); push(l, 0, l.n - 1); continue; }
        const n = pts.length; let best = null;
        for (const l of cur.lines) { const [d, i] = nearest(l, pts[n - 3], pts[n - 2], pts[n - 1]); if (!best || d < best[0]) best = [d, l, i]; }
        push(best[1], best[2], best[1].n - 1);
      }
    }
    if (pts.length < 6) return null;
    const ends = { a: ['Heart: left ventricle', null], v: [null, 'Heart: right atrium'], pa: ['Heart: right ventricle', 'Lungs'], pv: ['Lungs', 'Heart: left atrium'] }[v.kind];
    const last = seq[seq.length - 1];
    if (v.kind === 'v' && /portal/i.test(last)) ends[1] = 'Liver';
    return { ids: seq, line: mkLine(Float32Array.from(pts), v.kind), start: ends[0], end: ends[1], kind: v.kind };
  }
  showRoute(r) { this.seed([r.line], 420, 0.006); }
  at(line, s, out) {
    s = ((s % line.len) + line.len) % line.len;
    let g = 0; while (g < line.n - 2 && line.cum[g + 1] < s) g++;
    const f = (s - line.cum[g]) / ((line.cum[g + 1] - line.cum[g]) || 1), a = g * 3;
    return out.set(line.pts[a] + (line.pts[a + 3] - line.pts[a]) * f, line.pts[a + 1] + (line.pts[a + 4] - line.pts[a + 1]) * f, line.pts[a + 2] + (line.pts[a + 5] - line.pts[a + 2]) * f);
  }
}

// ---------------------------------------------------------------- muscles
// what each muscle mainly does, following the atlas's own colour grouping
export const ACTIONS = {
  'Flexion': ['Bends a joint (flexor)', 0x4f8fd9], 'Flexion fingers': ['Bends the fingers or toes', 0x74b4f2], 'Flexion hand/foot': ['Bends the wrist or ankle', 0x3d6fd6],
  'Extension': ['Straightens a joint (extensor)', 0xd64f4f], 'Extensor extremities': ['Straightens the fingers or toes', 0xf08a7a], 'Extension hand/foot': ['Straightens the wrist or ankle', 0xb83d36],
  'Abductor': ['Moves a part away from the midline (abductor)', 0x58b368], 'Adductor': ['Pulls a part in towards the midline (adductor)', 0xe2b23c],
  'Internal rotator': ['Turns a limb inward', 0x9b6fd6], 'External rotation': ['Turns a limb outward', 0xd66fb8],
  'Levator': ['Lifts (levator)', 0x4fc6c6], 'Depressor': ['Pulls down (depressor)', 0x8a7a5a], 'Orbicularis/Constrictor': ['Closes an opening (ring muscle)', 0xe9853a],
  'Biarticular': ['Works across two joints', 0x7fbf5a], 'Ingestion': ['Swallowing and tongue movement', 0xc98ab0], 'Phonation': ['Voice', 0xb0a0e8],
  'Masticator': ['Chewing', 0xd9b98a], 'Diaphragm': ['Breathing', 0x6fa8dc], 'Trapezius': ['Moves the shoulder blade', 0x58b368],
};
export const LEGEND = [['Bends', 0x4f8fd9], ['Straightens', 0xd64f4f], ['Moves away', 0x58b368], ['Pulls in', 0xe2b23c], ['Turns in', 0x9b6fd6], ['Turns out', 0xd66fb8], ['Lifts', 0x4fc6c6], ['Closes', 0xe9853a]];
const norm = s => s.toLowerCase().replace(/ muscles?\b/g, '').replace(/\s+/g, ' ').trim();
export function attachmentsFor(muscle, insertions) {
  const mb = norm(muscle.base), o = [], e = [];
  for (const p of insertions) {
    if (muscle.side && p.side && p.side !== muscle.side) continue;
    const ib = norm(p.base);
    if (ib !== mb && !(ib.length > 6 && mb.includes(ib)) && !(mb.length > 6 && ib.includes(mb))) continue;
    (/\.o\d*[lr]?$/.test(p.id) ? o : e).push(p);
  }
  return { o, e };
}
const REGIONS = ['Left upper limb', 'Right upper limb', 'Left lower limb', 'Right lower limb', 'Head', 'Neck'];
export const regionOf = p => REGIONS.find(r => p.tags.includes(r)) || 'Trunk';
