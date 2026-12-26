// shared drawing helpers for the microscope scenes
import * as THREE from 'three';

// ---------------------------------------------------------------- small helpers
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...o });
export const glass = (color, opacity = 0.35) => mat(color, { transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function tag(obj, name, text, next) { obj.userData.info = { name, text, next: !!next }; return obj; }
export function tube(pts, r, color, seg = 48, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts, closed);
  return new THREE.Mesh(new THREE.TubeGeometry(c, seg, r, 8, closed), mat(color));
}
export function sphere(r, color, pos, scale) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), color.isMaterial ? color : mat(color));
  if (pos) m.position.copy(pos);
  if (scale) m.scale.set(...scale);
  return m;
}
// cylinder whose axis runs along X
export function rod(r, len, color, pos, open = false, r2 = r) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, len, 24, 1, open), color.isMaterial ? color : mat(color));
  m.rotation.z = Math.PI / 2;
  if (pos) m.position.copy(pos);
  return m;
}
export function instances(geo, material, list) {
  const im = new THREE.InstancedMesh(geo, material, list.length);
  const d = new THREE.Object3D();
  list.forEach((t, i) => {
    d.position.copy(t.p); d.rotation.set(0, 0, 0);
    if (t.q) d.quaternion.copy(t.q); else if (t.r) d.rotation.set(...t.r);
    d.scale.setScalar(1); if (t.s) (Array.isArray(t.s) ? d.scale.set(...t.s) : d.scale.setScalar(t.s));
    d.updateMatrix(); im.setMatrixAt(i, d.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
  return im;
}
export function hex(rings, step) {           // hexagonal packing of circle centres
  const out = [];
  for (let q = -rings; q <= rings; q++) for (let r = -rings; r <= rings; r++) {
    if (Math.abs(q + r) > rings) continue;
    out.push([step * (q + r / 2), step * r * 0.866]);
  }
  return out;
}
export function stripes() {                   // banding of a myofibril: Z line, light band, dark band
  const c = document.createElement('canvas'); c.width = 8; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e9a59b'; g.fillRect(0, 0, 8, 64);
  g.fillStyle = '#b5433a'; g.fillRect(0, 14, 8, 36);
  g.fillStyle = '#c96a60'; g.fillRect(0, 29, 8, 6);
  g.fillStyle = '#5c1f1a'; g.fillRect(0, 0, 8, 2); g.fillRect(0, 62, 8, 2);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

