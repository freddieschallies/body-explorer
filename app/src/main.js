import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Micro, kindFor } from './micro.js';
import { Flow, ACTIONS, LEGEND, attachmentsFor, regionOf } from './extras.js';

// ---------------------------------------------------------------- config
const SYSTEMS = [
  { key: 'skeleton',   label: 'Skeleton',            on: true },
  { key: 'joints',     label: 'Joints & ligaments',  on: true },
  { key: 'organs',     label: 'Organs',              on: true },
  { key: 'cardio',     label: 'Heart & blood vessels', on: true },
  { key: 'nervous',    label: 'Brain & nerves',      on: true },
  { key: 'lymph',      label: 'Lymph nodes',         on: true },
  { key: 'muscles',    label: 'Muscles',             on: true },
  { key: 'skin',       label: 'Skin',                on: true },
  { key: 'insertions', label: 'Muscle attachment points', on: false, lazy: true },
  { key: 'female',     label: 'Female organs',        on: false, lazy: true, auto: true },
];
const SYS = Object.fromEntries(SYSTEMS.map(s => [s.key, s]));
// peel order, outside in. The last layer never peels away.
const LAYERS = ['Skin', 'Fascia', 'Outer muscles', 'Deep muscles', 'Vessels & nerves', 'Organs', 'Skeleton'];
const TICKS = ['Skin', 'Fascia', 'Outer', 'Deep', 'Vessels', 'Organs', 'Bone'];
const LAST = LAYERS.length - 1;

function layerOf(sys, tags) {
  switch (sys) {
    case 'skin': case 'fskin': return 0;
    case 'female': return tags.includes('Breast') ? 1 : 5;
    case 'muscles':
      if (tags.includes('Fascia') || tags.includes('Fasciae')) return 1;
      return tags.includes('Superficial muscles') ? 2 : 3;
    case 'cardio': return tags.includes('Heart') ? 5 : 4;
    case 'nervous': return (tags.includes('Central nervous system') || tags.includes('Brain')) ? 5 : 4;
    case 'lymph': return 4;
    case 'organs': return 5;
    default: return LAST;
  }
}

const MALE_ONLY = /testis|epididymis|ductus deferens|penis|prostate|seminal gland|ejaculatory|scrot|spermatic|cremaster|bulbospongiosus|ischiocavernosus|testicular|pampiniform|deferential|bulbourethral|cavernos|spongios|glans|prepuce|dartos/i;

// ---------------------------------------------------------------- state
const state = {
  peel: 0,
  sel: null,          // selected part
  isolate: false,
  xray: false,
  cut: null,          // {axis, t}
  flow: false,        // blood flow running
  route: null,        // traced vessel path {ids:Set, r}
  attach: null,       // muscle attachment points {o:Set, e:Set}
  explode: 0,         // muscles pulled apart, 0..1
  actions: false,     // colour muscles by action
  move: null,         // the joint movement being demonstrated
  work: null,         // the organ being shown working
  inspect: null,      // the part or organ being looked at on its own
  cutT: 0,            // how far it is cut open while inspecting, 0..1
  sex: 'm',           // which version of the body is shown
};
const parts = new Map();          // id -> part
const bySystem = {};              // key -> part[]
const loaded = {};                // key -> true
const defsCache = {};
const bodyBox = new THREE.Box3();

// ---------------------------------------------------------------- three setup
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
{ // backdrop: lighter behind the head, fading to near black at the floor
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#16233a'); gr.addColorStop(0.55, '#0b1220'); gr.addColorStop(1, '#04070c');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
}
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
scene.add(camera);
// soft studio lighting reflected in every surface, so tissue looks moist instead of flat
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.4;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4660, 0.45));
// the main light stays put in the room and casts shadows, so parts shade each other and depth reads properly
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;            // only redrawn when something in the body changes
const sun = new THREE.DirectionalLight(0xfff1e4, 2.3);
sun.position.set(1.3, 2.9, 2.4); sun.target.position.set(0, 0.85, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.25, right: 1.25, top: 1.25, bottom: -1.25, near: 0.5, far: 7 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.006; sun.shadow.radius = 3.5;
scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(1.7, 64), new THREE.ShadowMaterial({ opacity: 0.42 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const shadowDirty = () => { renderer.shadowMap.needsUpdate = true; };
const key = new THREE.DirectionalLight(0xffffff, 0.75);
key.position.set(0.6, 0.9, 1.4);
camera.add(key);                                   // light follows the viewer
const fill = new THREE.DirectionalLight(0x9bbcff, 0.6);
fill.position.set(-1, 0.2, -0.6);
camera.add(fill);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.zoomToCursor = true;
controls.minDistance = 0.004;
controls.maxDistance = 9;
controls.rotateSpeed = 0.8;
controls.zoomSpeed = 1.3;

const root = new THREE.Group();
scene.add(root);
const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

let needsRender = true;
const invalidate = () => { needsRender = true; };
controls.addEventListener('change', invalidate);

// keep the subject clear of the bottom bar and the info sheet by shifting the picture up
function viewShift() {
  const w = window.innerWidth, h = window.innerHeight;
  if (h < w * 1.05) return h > 480 ? 46 : 0;
  if (document.body.classList.contains('micro')) return Math.round(h * 0.17);
  const shown = k => !document.getElementById(k).classList.contains('hidden');
  const open = ['cut', 'mlab', 'olab', 'blab', 'insp', 'mvlab'].some(shown) || (shown('sheet') && !document.getElementById('sheet').classList.contains('mini'));
  if (!open && (shown('sheet') || state.rm)) return 80;
  if (state.move) return Math.round(h * 0.09);
  return Math.round(open ? h * 0.2 : document.body.classList.contains('peelmin') ? 14 : 48);
}
let shiftNow = 0, shiftGoal = 0, micro = null;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  shiftGoal = viewShift();
  shiftNow = shiftGoal;
  camera.setViewOffset(w, h, 0, shiftNow, w, h);
  camera.updateProjectionMatrix();
  if (micro) micro.resize(w, h, shiftNow);
  invalidate();
}
function layoutChanged() { shiftGoal = viewShift(); invalidate(); }
window.addEventListener('resize', resize);

const flow = new Flow(scene);
let lastNow = 0, ride = null;
const rideP = new THREE.Vector3();

// camera fly-to
let fly = null;
function flyTo(target, dist, dir, ms = 650) {
  const fromT = controls.target.clone(), fromP = camera.position.clone();
  const d = (dir || camera.position.clone().sub(controls.target)).clone().normalize();
  const toP = target.clone().add(d.multiplyScalar(dist));
  fly = { t0: performance.now(), ms, fromT, fromP, toT: target.clone(), toP };
  invalidate();
}
function fitBox(box, margin = 1.15) {
  const s = box.getSize(new THREE.Vector3());
  const v = THREE.MathUtils.degToRad(camera.fov) / 2;
  const h = Math.atan(Math.tan(v) * camera.aspect);
  const halfW = Math.max(s.x, s.z) / 2, halfH = s.y / 2;
  return Math.max(halfH / Math.tan(v), halfW / Math.tan(h)) * margin + Math.max(s.x, s.z) / 2;
}
function homeView(animated = true) {
  const c = bodyBox.getCenter(new THREE.Vector3());
  const s = bodyBox.getSize(new THREE.Vector3());
  const portrait = camera.aspect < 1;
  const dist = fitBox(bodyBox, portrait ? 1.34 : 1.42);
  const dir = new THREE.Vector3(0.22, 0.04, 1);
  if (animated) flyTo(c, dist, dir);
  else { controls.target.copy(c); camera.position.copy(c).add(dir.normalize().multiplyScalar(dist)); controls.update(); }
}

function tick(now) {
  requestAnimationFrame(tick);
  if (micro && micro.active) { micro.frame(); return; }
  if (fly) {
    const k = Math.min(1, (now - fly.t0) / fly.ms);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    controls.target.lerpVectors(fly.fromT, fly.toT, e);
    camera.position.lerpVectors(fly.fromP, fly.toP, e);
    if (k >= 1) fly = null;
    needsRender = true;
  }
  const dt = Math.min(0.05, (now - lastNow) / 1000) || 0; lastNow = now;
  if (state.work) stepWork(dt);
  if (state.move) { BEND.uMT.value += dt; invalidate(); }
  if (state.move && state.move.play) { state.move.ph += dt; setMoveT(0.5 - 0.5 * Math.cos(state.move.ph * 1.3), true); invalidate(); }
  if (lifts.length) { stepLifts(now); needsRender = true; }
  if (flow.active) {
    flow.update(dt);
    flow.mat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    needsRender = true;
  }
  if (ride && state.route) {       // follow one drop of blood along the traced path
    ride.s += dt * 0.09;
    flow.at(state.route.r.line, ride.s, rideP);
    const dir = camera.position.clone().sub(controls.target).normalize();
    controls.target.lerp(rideP, 0.1);
    camera.position.copy(controls.target).addScaledVector(dir, 0.2);
  }
  if (controls.update()) needsRender = true;
  if (Math.abs(shiftGoal - shiftNow) > 0.5) {
    shiftNow += (shiftGoal - shiftNow) * 0.22;
    camera.setViewOffset(window.innerWidth, window.innerHeight, 0, shiftNow, window.innerWidth, window.innerHeight);
    needsRender = true;
  }
  updateOpen();
  if (!needsRender) return;
  needsRender = false;
  const dist = camera.position.distanceTo(controls.target);
  camera.near = Math.max(0.0004, dist * 0.02);
  camera.far = dist + 12;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- muscle fibre grain
// Each muscle gets a "fibre coordinate" per vertex: its position across (xy) and along (z) the muscle's long axis.
// The shader draws fine streaks that are constant along that axis, so the grain runs the way the fibres do.
const FIB_GLSL = `
float eH;
float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fnz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(fh(i), fh(i+vec2(1.,0.)), f.x), mix(fh(i+vec2(0.,1.)), fh(i+vec2(1.,1.)), f.x), f.y); }
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }`;
// what each kind of tissue looks like up close: colour mottling plus a fine relief that catches the light
const SURF = {
  skin: [`{ vec3 dl = (p - uLip.xyz) / vec3(0.024, 0.0078, 0.03); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.32, 0.33), uLip.w * (1.0 - smoothstep(0.5, 1.0, length(dl)))); }
        float mot = 0.6 * n3(p * 38.0) + 0.4 * n3(p * 9.0);
        diffuseColor.rgb *= 0.92 + 0.13 * mot;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.88, 0.84), 0.55 * smoothstep(0.5, 0.9, n3(p * 6.0 + 3.1)));
        eH = (0.7 * n3(p * 1300.0) + 0.3 * n3(p * 420.0)) * (1.0 - smoothstep(0.00025, 0.0011, w));`, '0.00016'],
  bone: [`float mot = 0.5 * n3(p * 70.0) + 0.5 * n3(p * 17.0);
        diffuseColor.rgb *= mix(vec3(0.84, 0.77, 0.62), vec3(1.03, 1.02, 0.97), mot);
        eH = (0.6 * n3(p * 900.0) + 0.4 * n3(p * 240.0)) * (1.0 - smoothstep(0.0004, 0.0016, w));`, '0.00026'],
  organ: [`float mot = 0.55 * n3(p * 48.0) + 0.45 * n3(p * 150.0);
        diffuseColor.rgb *= 0.86 + 0.24 * mot;
        eH = (0.5 * n3(p * 430.0) + 0.5 * n3(p * 120.0)) * (1.0 - smoothstep(0.0008, 0.0035, w));`, '0.0006'],
  soft: [`diffuseColor.rgb *= 0.9 + 0.18 * n3(p * 90.0);
        eH = n3(p * 650.0) * (1.0 - smoothstep(0.0005, 0.002, w));`, '0.0002'],
};
const BEND = { uJ: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(1, 0, 0) }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uAng: { value: 0 }, uBlend: { value: 0.05 }, uBulge: { value: 0 }, uRad: { value: 0 }, uMT: { value: 0 }, uR0: { value: 0.08 }, uR1: { value: 0.15 } };
const LIP = { value: new THREE.Vector4(0, 1.531, 0.096, 0.45) };
const WORK = { uWC: { value: new THREE.Vector3() }, uWAx: { value: new THREE.Vector3(0, 1, 0) }, uWT: { value: new THREE.Vector2() }, uWMode: { value: 0 }, uWAmp: { value: 0 }, uWLen: { value: 0.1 } };
function fibreize(m) {
  const kind = m.userData.fibre, surf = m.userData.surf;
  if (!kind && !surf) return m;
  m.envMapIntensity = 1;
  let colour, bump;
  if (kind) {
    const F1 = kind === 1 ? '250.0' : '420.0', F2 = kind === 1 ? '860.0' : '1300.0', lo1 = kind === 1 ? '0.5' : '0.82', lo2 = kind === 1 ? '0.74' : '0.9';
    colour = `vec2 fx = vFib.xy;
        float wob = fnz(vec2(vFib.z * 26.0, dot(fx, vec2(-0.6, 0.8)) * 40.0));
        float ph1 = dot(fx, vec2(0.8, 0.6)) * ${F1} + 0.9 * wob;            // bundles of fibres
        float ph2 = dot(fx, vec2(-0.55, 0.83)) * ${F2} + 1.7 * wob;         // single fibres
        float fade = 1.0 - smoothstep(0.3, 0.95, fwidth(ph1)), fade2 = 1.0 - smoothstep(0.3, 0.95, fwidth(ph2));
        float g1 = smoothstep(0.0, 0.32, abs(fract(ph1) - 0.5) * 2.0), g2 = smoothstep(0.0, 0.45, abs(fract(ph2) - 0.5) * 2.0);   // 0 in the groove between fibres
        float n = fnz(fx * 300.0 + wob);
        diffuseColor.rgb *= mix(1.0, mix(${lo1}, 1.1, g1), fade) * mix(1.0, mix(${lo2}, 1.06, g2), fade2) * (0.9 + 0.2 * n3(p * 30.0));
        eH = g1 * fade * 0.7 + g2 * fade2 * 0.3;` + (kind === 1 ? `
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.86, 0.78) * (0.86 + 0.2 * n), smoothstep(0.25, 0.85, vTen.x) * 0.9);` : '') + (m.userData.pull ? `
        { float band = pow(0.5 + 0.5 * sin(6.2832 * (abs(vFib.z) * 24.0 + uMT * uPull)), 5.0) * (1.0 - vTen.x);
          diffuseColor.rgb += vec3(1.0, 0.9, 0.7) * band * 0.3 * min(1.0, abs(uPull)); }` : '');
    bump = kind === 1 ? '0.0012' : '0.0005';
  } else [colour, bump] = SURF[surf];
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fib;\nattribute vec2 ten;\nvarying vec3 vFib;\nvarying vec2 vTen;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFib = fib;\nvTen = ten;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    if (m.userData.pull) { sh.uniforms.uPull = m.userData.pull; sh.uniforms.uMT = BEND.uMT; }
    if (surf === 'skin' && !kind) sh.uniforms.uLip = LIP;
    if (m.userData.bend) {
      Object.assign(sh.uniforms, BEND);
      sh.vertexShader = 'uniform vec3 uJ; uniform vec3 uAxis; uniform vec3 uDir; uniform float uAng; uniform float uBlend; uniform float uBulge; uniform float uRad; uniform float uR0; uniform float uR1;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec4 bw = modelMatrix * vec4(transformed, 1.0);
        bw.xyz += normalize(mat3(modelMatrix) * objectNormal) * uBulge * ${(m.userData.bulge || 0).toFixed(2)} * (1.0 - ten.x) * (1.0 - ten.y * ten.y);
        { vec3 rel = bw.xyz - uJ;
          float al = dot(rel, uDir), rr = length(rel - uDir * al), cone = 0.3 * max(al, 0.0);
          float a = uAng * (uRad > 0.0 ? 1.0 - smoothstep(uRad, uRad * 2.4, length(rel)) : ${m.userData.rigid ? m.userData.rigid.toFixed(2) : m.userData.span ? 'smoothstep(-uBlend, uBlend, al) * (1.0 - smoothstep(uR0, uR1, rr)) * (1.0 - smoothstep(0.12, 0.26, al))' : 'smoothstep(-uBlend, uBlend, al)'});
          bw.xyz = uJ + rel * cos(a) + cross(uAxis, rel) * sin(a) + uAxis * dot(uAxis, rel) * (1.0 - cos(a)); }
        vec4 mvPosition = viewMatrix * bw;
        gl_Position = projectionMatrix * mvPosition;`);
    }
    if (m.userData.work && !m.userData.bend) {
      Object.assign(sh.uniforms, WORK);
      sh.vertexShader = 'uniform vec3 uWC; uniform vec3 uWAx; uniform vec2 uWT; uniform float uWMode; uniform float uWAmp; uniform float uWLen;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec4 bw = modelMatrix * vec4(transformed, 1.0);
        if (uWMode > 0.5) {
          vec3 rel = bw.xyz - uWC; float al = dot(rel, uWAx); vec3 rad = rel - uWAx * al;
          if (uWMode < 1.5) {            // heart: top chambers squeeze first, then the big lower chambers, with a slight wring
            float sq = mix(uWT.y, uWT.x, smoothstep(-0.15, 0.3, al / uWLen));
            float tw = 0.22 * uWT.y * (1.0 - smoothstep(-0.9, 0.3, al / uWLen));
            rad = rad * cos(tw) + cross(uWAx, rad) * sin(tw);
            bw.xyz = uWC + uWAx * al * (1.0 - 0.06 * sq) + rad * (1.0 - uWAmp * sq);
          } else if (uWMode < 2.5) {     // lungs and bladder: swell and shrink, mostly downward
            bw.xyz = uWC + rel * (1.0 + uWAmp * uWT.x) - vec3(0.0, uWAmp * uWT.x * uWLen * 0.5, 0.0);
          } else {                       // gut: rings of squeezing that travel along
            float sq = pow(max(0.0, sin(al / uWLen * 7.0 - uWT.x)), 3.0);
            bw.xyz -= normalize(mat3(modelMatrix) * objectNormal) * uWAmp * sq;
          }
        }
        vec4 mvPosition = viewMatrix * bw;
        gl_Position = projectionMatrix * mvPosition;`);
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFib;\nvarying vec2 vTen;\nvarying vec3 vWPos;' + (m.userData.pull ? '\nuniform float uPull; uniform float uMT;' : '') + (surf === 'skin' && !kind ? '\nuniform vec4 uLip;' : '') + FIB_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 p = vWPos; float w = max(max(fwidth(p.x), fwidth(p.y)), fwidth(p.z));
        ${colour} }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1) * faceDirection;
        vec3 g = sign(det) * (dFdx(eH) * r1 + dFdy(eH) * r2);
        normal = normalize(abs(det) * normal - ${bump} * g); }`);
    // skin: light scatters under the surface, which shows as a warm glow where it turns away from you
    if (surf === 'skin') sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      `outgoingLight += diffuseColor.rgb * vec3(0.55, 0.2, 0.14) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5) * 0.4;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'enh' + (kind || 0) + (surf || '') + (m.userData.bend ? 'b' + (m.userData.rigid || 0) + (m.userData.span ? 's' : '') + (m.userData.bulge || 0) : m.userData.work ? 'w' : '') + (m.userData.pull ? 'p' : '');
  return m;
}
// Some organ models have holes punched in them (the stomach had one in its front wall). Close every small
// opening with a shallow dome; big rims, like the edge of a sheet, are left alone.
const holeStats = { meshes: 0, loops: 0 };
function fillHoles(mesh, maxRim = 0.42) {
  const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index;
  if (!idx || geo.userData.holes) return; geo.userData.holes = 1;
  const wid = new Map(), vid = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { const k = Math.round(pos.getX(i) * 2e4) + ',' + Math.round(pos.getY(i) * 2e4) + ',' + Math.round(pos.getZ(i) * 2e4); let w = wid.get(k); if (w === undefined) { w = wid.size; wid.set(k, w); } vid[i] = w; }
  const E = new Map();
  for (let t = 0; t < idx.count; t += 3) for (let j = 0; j < 3; j++) {
    const a = idx.getX(t + j), b = idx.getX(t + (j + 1) % 3), x = vid[a], y = vid[b]; if (x === y) continue;
    const k = x < y ? x + '_' + y : y + '_' + x, e = E.get(k);
    if (e) e.n++; else E.set(k, { n: 1, a, b });
  }
  const next = new Map(); let nb = 0;
  for (const e of E.values()) if (e.n === 1) { if (next.has(vid[e.a])) return; next.set(vid[e.a], e); nb++; }   // tangled rim: leave it
  if (nb < 3 || nb > 600) return;
  geo.computeBoundingBox(); const diag = geo.boundingBox.getSize(new THREE.Vector3()).length();
  const loops = [], seen = new Set(), v = new THREE.Vector3();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let w = start, ok = true;
    while (!seen.has(w)) { seen.add(w); const e = next.get(w); if (!e) { ok = false; break; } loop.push(e); w = vid[e.b]; }
    if (!ok || w !== start || loop.length < 3) continue;
    const c = new THREE.Vector3(); for (const e of loop) c.add(v.fromBufferAttribute(pos, e.a)); c.multiplyScalar(1 / loop.length);
    let r = 0; for (const e of loop) r = Math.max(r, v.fromBufferAttribute(pos, e.a).distanceTo(c));
    if (r * 2 < diag * maxRim) loops.push({ loop, c, r });
  }
  if (!loops.length) return;
  const n0 = pos.count, n1 = n0 + loops.length, extra = loops.reduce((a, l) => a + l.loop.length * 3, 0);
  const ni = new (n1 > 65535 ? Uint32Array : idx.array.constructor)(idx.count + extra); ni.set(idx.array);
  let o = idx.count;
  loops.forEach((l, li) => { for (const e of l.loop) { ni[o++] = e.b; ni[o++] = e.a; ni[o++] = n0 + li; } });
  for (const [name, at] of Object.entries(geo.attributes).sort((x, y) => (y[0] === 'position') - (x[0] === 'position'))) {
    const na = new THREE.BufferAttribute(new at.array.constructor(n1 * at.itemSize), at.itemSize, at.normalized);
    for (let i = 0; i < n0; i++) for (let k = 0; k < at.itemSize; k++) na.setComponent(i, k, at.getComponent(i, k));   // also un-weaves interleaved data
    loops.forEach((l, li) => {
      for (let k = 0; k < at.itemSize; k++) { let sum = 0; for (const e of l.loop) sum += at.getComponent(e.a, k); na.setComponent(n0 + li, k, sum / l.loop.length); }
      if (name === 'position') {           // dome it out a little, along the average direction the rim faces
        const nor = geo.attributes.normal, d = new THREE.Vector3();
        if (nor) for (const e of l.loop) d.add(v.fromBufferAttribute(nor, e.a));
        if (d.lengthSq() > 1e-9) { d.normalize(); l.d = d; na.setXYZ(n0 + li, na.getX(n0 + li) + d.x * l.r * 0.22, na.getY(n0 + li) + d.y * l.r * 0.22, na.getZ(n0 + li) + d.z * l.r * 0.22); }
      }
      if (name === 'normal' && l.d) na.setXYZ(n0 + li, l.d.x, l.d.y, l.d.z);
    });
    geo.setAttribute(name, na);
  }
  geo.setIndex(new THREE.BufferAttribute(ni, 1));
  holeStats.meshes++; holeStats.loops += loops.length;
}
function addFibreCoords(mesh) {
  const geo = mesh.geometry;
  if (geo.attributes.fib) return;
  const pos = geo.attributes.position, n = pos.count, v = new THREE.Vector3(), P = new Float32Array(n * 3);
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; mx += v.x; my += v.y; mz += v.z; }
  mx /= n; my /= n; mz /= n;
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < n; i++) { const x = P[i * 3] - mx, y = P[i * 3 + 1] - my, z = P[i * 3 + 2] - mz; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
  // longest direction of the muscle = dominant eigenvector, by power iteration
  let a = new THREE.Vector3(0.3, 1, 0.2).normalize();
  for (let k = 0; k < 24; k++) a.set(xx * a.x + xy * a.y + xz * a.z, xy * a.x + yy * a.y + yz * a.z, xz * a.x + yz * a.y + zz * a.z).normalize();
  const u = new THREE.Vector3(1, 0, 0); if (Math.abs(a.x) > 0.8) u.set(0, 0, 1);
  u.addScaledVector(a, -u.dot(a)).normalize();
  const w = new THREE.Vector3().crossVectors(a, u), F = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = P[i * 3] - mx, y = P[i * 3 + 1] - my, z = P[i * 3 + 2] - mz; F[i * 3] = x * u.x + y * u.y + z * u.z; F[i * 3 + 1] = x * w.x + y * w.y + z * w.z; F[i * 3 + 2] = x * a.x + y * a.y + z * a.z; }
  geo.setAttribute('fib', new THREE.BufferAttribute(F, 3));
  // slice the muscle along its length; thin slices near the ends are tendon
  const NB = 28, T = new Float32Array(n * 2), rad = new Float32Array(NB), cx = new Float32Array(NB), cy = new Float32Array(NB), cnt = new Float32Array(NB);
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { const z = F[i * 3 + 2]; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const zl = Math.max(1e-6, z1 - z0), bin = i => Math.min(NB - 1, Math.floor((F[i * 3 + 2] - z0) / zl * NB));
  for (let i = 0; i < n; i++) { const b = bin(i); cx[b] += F[i * 3]; cy[b] += F[i * 3 + 1]; cnt[b]++; }
  for (let b = 0; b < NB; b++) if (cnt[b]) { cx[b] /= cnt[b]; cy[b] /= cnt[b]; }
  for (let i = 0; i < n; i++) { const b = bin(i), d = Math.hypot(F[i * 3] - cx[b], F[i * 3 + 1] - cy[b]); if (d > rad[b]) rad[b] = d; }
  let rmax = 0; for (let b = 0; b < NB; b++) if (rad[b] > rmax) rmax = rad[b];
  const long = zl > rmax * 3.2;                       // only long, rope-like muscles get tendon ends
  for (let i = 0; i < n; i++) {
    const u = (F[i * 3 + 2] - z0) / zl, f = Math.min(NB - 1.001, Math.max(0, u * NB - 0.5)), b = Math.floor(f), k = f - b;
    const r = (rad[b] * (1 - k) + rad[Math.min(NB - 1, b + 1)] * k) / (rmax || 1), end = Math.abs(u - 0.5) * 2;
    const thin = 1 - Math.min(1, Math.max(0, (r - 0.22) / 0.26)), nearEnd = Math.min(1, Math.max(0, (end - 0.45) / 0.3));
    T[i * 2] = long ? thin * nearEnd : 0; T[i * 2 + 1] = end;
  }
  geo.setAttribute('ten', new THREE.BufferAttribute(T, 2));
}

// ---------------------------------------------------------------- materials
const layerMats = new Map();       // `${layer}|${uuid}` -> material
const hiMats = new Map();
function layerMat(layer, base) {
  const k = layer + '|' + base.uuid;
  let m = layerMats.get(k);
  if (!m) {
    m = fibreize(base.clone());
    m.userData.layer = layer;
    m.userData.glass = !!base.userData.glass;
    m.userData.baseSide = base.side;
    layerMats.set(k, m);
  }
  return m;
}
function hiMat(base) {
  let m = hiMats.get(base.uuid);
  if (!m) {
    m = fibreize(base.clone());
    m.emissive = new THREE.Color(0x2f7bff);
    m.emissiveIntensity = 0.3;
    // sits in the transparent queue so it draws after any ghosted layers and stays readable
    m.transparent = true; m.opacity = 1; m.depthWrite = true;
    m.userData.baseSide = base.side;
    hiMats.set(base.uuid, m);
  }
  return m;
}
const SKIN = new THREE.Color(0xcf9a7c), MEAT = new THREE.Color(0x8f241c);
function prepMaterial(m, sys) {
  m.metalness = 0;
  m.roughness = { muscles: 0.4, organs: 0.27, female: 0.3, cardio: 0.3, nervous: 0.42, lymph: 0.36, joints: 0.46, skeleton: 0.68, insertions: 0.5 }[sys] || 0.6;
  m.userData.surf = { skin: 'skin', fskin: 'skin', skeleton: 'bone', organs: 'organ', female: 'organ', lymph: 'organ' }[sys] || 'soft';
  if (sys === 'organs' || sys === 'female') m.side = THREE.DoubleSide;      // hollow organs have open ends: show the inner wall there, not a see-through hole
  if (sys === 'muscles') {
    if (ACTIONS[m.name] || /muscle|diaphragm|superficial/i.test(m.name)) { m.userData.fibre = 1; m.color.lerp(MEAT, 0.42); }      // muscle belly
    else if (/tendon|ligament|fascia/i.test(m.name)) { m.userData.fibre = 2; m.roughness = 0.34; }   // tendon: finer, paler grain
  }
  if (sys === 'skin' || sys === 'fskin') {
    const lum = m.color.r * 0.3 + m.color.g * 0.6 + m.color.b * 0.1;
    if (lum < 0.15 || /black|hair/i.test(m.name)) { m.color.set(0x2b1e15); m.roughness = 0.5; m.userData.surf = 'soft'; }      // hair, brows, lashes
    else if (/nail/i.test(m.name)) { m.color.lerp(SKIN, 0.3); m.roughness = 0.32; m.userData.surf = 'soft'; }
    else if (/skin-in/i.test(m.name)) { m.color.lerp(SKIN, 0.35); m.roughness = 0.4; }
    else { m.color.lerp(SKIN, 0.9); m.roughness = 0.58; }
  }
  return m;
}

function layerOpacity(layer) {
  if (layer >= LAST) return 1;
  const p = state.peel;
  if (p <= layer) return 1;
  if (p >= layer + 1) return 0;
  return 1 - (p - layer);
}

const actMats = {}, ghostMats = new Map();
function actMat(p) { const c = p.act[1]; if (!actMats[c]) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0 }); m.userData.fibre = 1; actMats[c] = fibreize(m); } return actMats[c]; }
function ghostMat(base) {
  let m = ghostMats.get(base.uuid);
  if (!m) { m = fibreize(base.clone()); m.transparent = true; m.opacity = 0.3; m.depthWrite = false; ghostMats.set(base.uuid, m); }
  return m;
}
const ATT = {
  o: new THREE.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0x7a1c10, roughness: 0.5, side: THREE.DoubleSide }),
  e: new THREE.MeshStandardMaterial({ color: 0x4da3ff, emissive: 0x0f3a7a, roughness: 0.5, side: THREE.DoubleSide }),
};

// one place that turns state into what is drawn
function apply() {
  const cutting = !!state.cut;
  const flowOn = state.flow || !!state.route, att = state.attach, insp = state.inspect, mv = state.move;
  // x-ray: the chosen part solid, with only a faint skin outline and skeleton left for context
  const xr = state.xray && !!state.sel && !flowOn && !att;
  let op;
  if (flowOn) op = LAYERS.map((_, i) => (i === 0 ? 0.06 : i === LAST ? 0.2 : i === 4 || i === 5 ? (state.route ? 0.14 : 0.42) : 0));
  else if (att) op = LAYERS.map((_, i) => (i === 0 ? 0.06 : i === LAST ? 1 : 0));
  else if (xr) op = LAYERS.map((_, i) => (i === 0 ? 0.09 : i === LAST ? 0.28 : 0));
  else op = LAYERS.map((_, i) => layerOpacity(i));
  for (const m of layerMats.values()) {
    const o = op[m.userData.layer] * (m.userData.glass ? 0.16 : 1);
    m.opacity = o;
    m.transparent = o < 0.999;
    m.depthWrite = o > 0.55;
    m.side = cutting ? THREE.DoubleSide : m.userData.baseSide;
    m.clippingPlanes = cutting ? [cutPlane] : null;
  }
  for (const m of layerMats.values()) m.clipShadows = cutting;
  shadowDirty();
  for (const m of hiMats.values()) {
    m.side = cutting ? THREE.DoubleSide : m.userData.baseSide;
    m.clippingPlanes = cutting ? [cutPlane] : null;
  }
  // while the skin is solid nothing underneath can be seen, so don't draw it
  const fem = state.sex === 'f', skinSys = 'skin';
  let skinSolid = op[0] > 0.999 && SYS[skinSys].on && loaded[skinSys] === true && !cutting && !(state.sel && (state.xray || state.isolate));
  if (skinSolid) for (const p of bySystem[skinSys]) if (p.hidden) { skinSolid = false; break; }
  for (const p of parts.values()) {
    if (!p.meshes.length) continue;
    const isSel = p === state.sel;
    const onRoute = !!state.route && state.route.ids.has(p.id);
    const ak = att ? (att.o.has(p) ? 'o' : att.e.has(p) ? 'e' : null) : null;
    let vis = SYS[p.sys].on && !p.hidden && op[p.layer] > 0.02;
    if (fem ? p.maleOnly : p.sys === 'female') vis = false;
    if (skinSolid && p.layer > 0 && !p.surface) vis = false;
    if ((xr || att) && p.layer === LAST && p.sys !== 'skeleton') vis = false;
    if (flowOn && (p.layer === LAST ? p.sys !== 'skeleton' : p.layer > 0 && p.sys !== 'cardio')) vis = false;
    if (state.isolate && state.sel && !flowOn && !att) vis = isSel;
    const pulled = (p.grp && p.grp.out) || (p.solo && p.solo.out);
    if (isSel || onRoute || ak || pulled) vis = true;
    const inOpen = !!insp && insp.set.has(p);
    if (insp) vis = inOpen;
    if (mv) vis = mv.unit ? mv.unit.has(p) || (p.sys === 'skeleton' && !/Zygomatic|Lacrimal|Maxilla|Frontal|Sphenoid|Ethmoid|Nasal|Palatine/i.test(p.name)) : (p.sys === 'skeleton' || p.sys === 'joints' || p.sys === 'muscles') && p.layer !== 1 && !p.hidden;
    for (const mesh of p.meshes) {
      const base = state.actions && p.act ? actMat(p) : mesh.userData.base;
      mesh.visible = vis;
      mesh.material = mv ? moveMat(p, mesh.userData.base) : inOpen ? (state.cutT > 0 || state.work ? openMat(base) : layerMat(LAST, base)) : ak ? ATT[ak] : att && isSel ? ghostMat(base) : isSel || onRoute ? hiMat(base) : layerMat(pulled ? LAST : p.layer, base);
      mesh.renderOrder = isSel || onRoute || ak ? 10 : 0;
      mesh.castShadow = vis && !(mv && mv.limb.has(p)) && (!!mv || inOpen || isSel || onRoute || !!ak || pulled || op[p.layer] > 0.6) && !(att && isSel);
    }
  }
  invalidate();
}

// ---------------------------------------------------------------- loading
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const $ = id => document.getElementById(id);

function setLoad(text, frac) {
  $('loadText').textContent = text;
  $('barFill').style.width = Math.round(frac * 100) + '%';
}

const loading = {};
function loadSystem(key) {
  if (!loading[key]) loading[key] = loadSystemNow(key);
  return loading[key];
}
async function loadSystemNow(key) {
  loaded[key] = 'loading';
  const gltf = await loader.loadAsync(`models/${key}.glb`);
  const matSeen = new Map();
  let unknown = 0;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    let n = o, part = null;
    while (n && !part) { part = parts.get(n.userData && n.userData.name) || parts.get(n.name); n = n.parent; }
    if (!part) { unknown++; o.visible = false; return; }
    const mk = o.material.uuid + (part.glass ? 'g' : '');
    let base = matSeen.get(mk);
    if (!base) {
      base = prepMaterial(part.glass ? o.material.clone() : o.material, key);
      if (part.glass) { base.userData.glass = true; base.color.set(0xdfeeff); base.roughness = 0.1; }
      matSeen.set(mk, base);
    }
    o.userData.base = base;
    o.userData.part = part;
    if (key === 'organs' || key === 'female' || key === 'lymph') fillHoles(o, /^Sigmoid colon/.test(part.name) ? 0.95 : 0.42);
    if (base.userData.fibre) addFibreCoords(o);
    o.matrixAutoUpdate = false;
    o.castShadow = true; o.receiveShadow = !part.surface;      // the eyes stay bright under the lids
    part.meshes.push(o);
  });
  root.add(gltf.scene);
  loaded[key] = true;
  if (state.sex === 'f' && key !== 'female') for (const p of bySystem[key]) for (const m of p.meshes) shapeMesh(m, p, true);
  if (unknown) console.warn(key, 'meshes without a part record:', unknown);
}

async function boot(saved = {}) {
  resize();
  requestAnimationFrame(tick);
  setLoad('Reading the part list…', 0.03);
  const idx = await (await fetch('data/parts.json')).json();
  for (const s of SYSTEMS) {
    bySystem[s.key] = [];
    for (const [id, name0, side, tags, defSys, base, matName] of idx[s.key] || []) {
      const name = PLAIN_NAME[name0] || name0;
      const p = { id, name, side, tags, defSys, base, maleOnly: MALE_ONLY.test(name), act: s.key === 'muscles' ? ACTIONS[matName] || null : null, sys: s.key, layer: layerOf(s.key, tags), meshes: [], hidden: false,
        surface: s.key === 'nervous' && /^(Sclera|Iris|Cornea|Lens)\b/.test(name), glass: /^Cornea\b/.test(name) };
      parts.set(id, p);
      bySystem[s.key].push(p);
    }
  }
  buildUI();
  const first = SYSTEMS.filter(s => !s.lazy);
  let done = 0;
  for (const s of first) {
    setLoad(`Loading ${s.label.toLowerCase()}…`, 0.05 + 0.95 * done / first.length);
    await loadSystem(s.key);
    done++;
    if (s.key === 'skeleton') {
      bodyBox.setFromObject(root);
      homeView(false);
    }
    apply();
  }
  bodyBox.setFromObject(root);
  floor.position.y = bodyBox.min.y - 0.002;
  homeView(false);
  apply();
  initOrgans();
  // put back where the viewer was if the page was reloaded under them
  if (typeof saved.peel === 'number') setPeel(saved.peel);
  if (saved.sel && parts.get(saved.sel)) select(parts.get(saved.sel));
  setLoad('Ready', 1);
  $('loading').classList.add('done');
  setTimeout(() => $('hint').classList.add('gone'), 6000);
  window.__ready = true;
}

// ---------------------------------------------------------------- picking
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const list = [];
  for (const p of parts.values()) {
    if (!p.meshes.length || !p.meshes[0].visible) continue;
    if (p !== state.sel && !(state.xray && state.sel) && layerOpacity(p.layer) < 0.35) continue;
    for (const m of p.meshes) list.push(m);
  }
  const hits = ray.intersectObjects(list, false);
  for (const h of hits) {
    if (state.cut && cutPlane.distanceToPoint(h.point) < 0) continue;
    return h.object.userData.part;
  }
  return null;
}
let down = null;
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, multi: false }; });
canvas.addEventListener('pointermove', e => { if (down && e.pointerId !== down.id) down.multi = true; });
canvas.addEventListener('pointerup', e => {
  if (!down || down.multi || e.pointerId !== down.id) { down = null; return; }
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const dt = performance.now() - down.t;
  down = null;
  if (moved > 7 || dt > 450) return;
  if (micro && micro.active) { micro.tap(e.clientX, e.clientY); return; }
  if (state.inspect || state.move) return;
  const p = pick(e.clientX, e.clientY);
  if (state.rm) { if (p) removeUnit(p); return; }
  select(p);
});

// ---------------------------------------------------------------- reading aloud
const canSpeak = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
let speaking = null;                               // the button whose text is being read
function hush() {
  if (canSpeak) try { speechSynthesis.cancel(); } catch (e) { /* nothing to stop */ }
  if (speaking) { speaking.textContent = 'Read aloud'; speaking = null; }
}
let noteTimer = 0;
function note(text) {                              // a short message at the top of the screen
  const h = $('hint'); h.textContent = text; h.classList.remove('gone'); h.style.display = 'block';
  clearTimeout(noteTimer); noteTimer = setTimeout(() => h.classList.add('gone'), 6000);
}
const NO_VOICE = 'This screen has no voice. Open the page in Chrome to hear it read aloud.';
function say(text, btn) {
  if (!text) return;
  if (!canSpeak) { note(NO_VOICE); return; }
  hush();
  try {
    const u = new SpeechSynthesisUtterance(text.replace(/\s+/g, ' ').slice(0, 1800)); u.lang = 'en-GB'; u.rate = 0.92;
    let started = false;
    const done = () => { if (btn && speaking === btn) { btn.textContent = 'Read aloud'; speaking = null; } };
    u.onstart = () => { started = true; };
    u.onend = done;
    u.onerror = () => { done(); if (!started) note(NO_VOICE); };
    if (btn) { btn.textContent = 'Stop'; speaking = btn; }
    speechSynthesis.speak(u);
    setTimeout(() => { if (!started && speaking === btn && !speechSynthesis.speaking && !speechSynthesis.pending) { done(); note(NO_VOICE); } }, 2500);
  } catch (e) { note(NO_VOICE); }
}

// ---------------------------------------------------------------- selection + info sheet
function partBox(p) {
  const b = new THREE.Box3();
  for (const m of p.meshes) b.expandByObject(m);
  return b;
}
function focus(p) {
  const b = partBox(p);
  if (b.isEmpty()) return;
  flyTo(b.getCenter(new THREE.Vector3()), Math.max(fitBox(b, camera.aspect < 1 ? 2.3 : 1.7), 0.02));
}
const SIDE = { L: 'left', R: 'right' };
async function showDef(p) {
  const el = $('pDef');
  el.textContent = '';
  if (!p.defSys) return;
  try {
    if (!defsCache[p.defSys]) defsCache[p.defSys] = fetch(`data/defs_${p.defSys}.json`).then(r => r.json());
    const d = await defsCache[p.defSys];
    if (state.sel === p) { renderDef(el, d[p.base] || ''); el.scrollTop = 0; }
  } catch (e) { /* offline or missing: just show no text */ }
}
function renderDef(el, text) {
  const out = [];
  for (const block of text.split(/\n{2,}/)) {
    const t = block.trim();
    if (!t) continue;
    const h = t.match(/^=+\s*(.*?)\s*=+$/);
    const node = document.createElement(h ? 'h4' : 'p');
    node.textContent = h ? h[1] : t;
    out.push(node);
  }
  el.replaceChildren(...out);
}
function select(p, opts = {}) {
  if (state.sel !== p) { clearRoute(); state.attach = null; }
  hush();
  if (!p) {
    if (!state.sel) return;
    state.sel = null; state.isolate = false; state.xray = false;
    $('sheet').classList.add('hidden');
    layoutChanged();
    apply();
    return;
  }
  if (state.sel !== p) { state.isolate = false; state.xray = false; }
  if (state.sel !== p) $('sheet').classList.add('mini'), $('aMore').textContent = 'More';
  state.sel = p;
  p.hidden = false;
  $('pName').textContent = p.name + (p.side ? ` (${SIDE[p.side]})` : '');
  $('pSub').textContent = SYS[p.sys].label + ' · layer: ' + LAYERS[p.layer].toLowerCase();
  const tags = p.tags.filter(t => !/^(Left|Right) /.test(t) && t !== p.name).slice(0, 6);
  $('pTags').replaceChildren(...tags.map(t => Object.assign(document.createElement('span'), { textContent: t })));
  $('aIsolate').classList.toggle('on', state.isolate);
  $('aXray').classList.toggle('on', state.xray);
  $('aDeeper').classList.toggle('hidden', !kindFor(p));
  buildExtra(p);
  if (state.autoSay) say($('pName').textContent);
  $('sheet').classList.remove('hidden');
  $('cut').classList.add('hidden');
  $('hint').classList.add('gone');
  layoutChanged();
  showDef(p);
  apply();
  if (opts.focus) focus(p);
}

// make a part reachable: switch its system on, un-peel down to its layer, ghost everything else
async function reveal(p) {
  const s = SYS[p.sys];
  await loadSystem(p.sys);
  if (!s.on) { s.on = true; syncSystemsUI(); }
  if (p.layer < LAST && state.peel > p.layer) setPeel(p.layer);
  select(p);
  state.xray = true; state.isolate = false;
  refreshSheetButtons();
  apply();
  focus(p);
}

// ---------------------------------------------------------------- peel + cut
function setPeel(v, fromUI) {
  state.peel = Math.max(0, Math.min(LAST, v));
  const i = Math.min(LAST, Math.floor(state.peel + 0.001));
  $('peelLabel').textContent = LAYERS[i];
  if (!fromUI) $('peelRange').value = Math.round(state.peel * 100);
  apply();
}
function setCut(axis, t) {
  if (axis == null) { state.cut = null; apply(); return; }
  state.cut = { axis, t };
  const min = bodyBox.min, max = bodyBox.max;
  const pad = 0.01;
  if (axis === 'z') { cutPlane.normal.set(0, 0, -1); cutPlane.constant = THREE.MathUtils.lerp(max.z + pad, min.z - pad, t); }
  if (axis === 'x') { cutPlane.normal.set(-1, 0, 0); cutPlane.constant = THREE.MathUtils.lerp(max.x + pad, min.x - pad, t); }
  if (axis === 'y') { cutPlane.normal.set(0, -1, 0); cutPlane.constant = THREE.MathUtils.lerp(max.y + pad, min.y - pad, t); }
  apply();
}

// ---------------------------------------------------------------- blood flow, tracing, muscle breakdown
async function setFlow(on) {
  clearRoute(false);
  state.flow = on;
  $('bFlow').classList.toggle('on', on);
  if (on) { await flow.load(); await loadSystem('cardio'); if (state.flow) flow.all(); } else flow.stop();
  apply();
}
function clearRoute(restore = true) {
  if (!state.route && !ride) return;
  state.route = null; ride = null;
  if (restore) { if (state.flow) flow.all(); else flow.stop(); }
}
async function trace(p) {
  await flow.load();
  const r = flow.route(p.id);
  if (!r) { $('pExtra').replaceChildren(el('div', 'tip', 'No path data for this vessel yet.')); return; }
  state.route = { ids: new Set(r.ids), r }; ride = null;
  flow.showRoute(r);
  const b = new THREE.Box3();
  for (let i = 0; i < r.line.n; i++) b.expandByPoint(rideP.set(r.line.pts[i * 3], r.line.pts[i * 3 + 1], r.line.pts[i * 3 + 2]));
  flyTo(b.getCenter(new THREE.Vector3()), Math.max(fitBox(b, camera.aspect < 1 ? 1.9 : 1.4), 0.15), new THREE.Vector3(0.25, 0.05, 1));
  buildExtra(p);
  apply();
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
function buildExtra(p) {
  const box = $('pExtra'); box.replaceChildren();
  const kv = (k, v) => { const d = el('div', 'kv'); d.append(el('b', '', k + ': '), v); return d; };
  if (p.sys === 'muscles') {
    if (p.act) box.append(kv('What it does', p.act[0]));
    const nerves = p.tags.filter(t => /nerve|plexus/i.test(t)).slice(0, 3);
    if (nerves.length) {
      const span = el('span');
      nerves.forEach((t, i) => {
        const q = bySystem.nervous.find(n => n.name === t && (!p.side || !n.side || n.side === p.side)) || bySystem.nervous.find(n => n.name.startsWith(t.replace(/ \(.*\)$/, '')));
        const a = el(q ? 'a' : 'span', '', t); if (q) a.addEventListener('click', () => reveal(q));
        if (i) span.append(', '); span.append(a);
      });
      box.append(kv('Controlled by', span));
    }
    const b = el('button', 'wide deep' + (state.attach ? ' on' : ''), state.attach ? 'Hide attachment points' : 'Show where it attaches to bone');
    b.addEventListener('click', async () => {
      if (state.attach) state.attach = null;
      else {
        await loadSystem('insertions');
        const a = attachmentsFor(p, bySystem.insertions);
        state.attach = { o: new Set(a.o), e: new Set(a.e), none: !a.o.length && !a.e.length };
        const bx = partBox(p);
        for (const q of [...a.o, ...a.e]) bx.union(partBox(q));
        flyTo(bx.getCenter(new THREE.Vector3()), Math.max(fitBox(bx, camera.aspect < 1 ? 2.2 : 1.6), 0.05));
      }
      buildExtra(p); apply();
    });
    box.append(b);
    if (state.attach) box.append(el('div', 'tip', state.attach.none ? 'The atlas has no attachment points recorded for this muscle.' : 'Red marks where the muscle starts (its anchored end). Blue marks where it pulls. When the muscle shortens, the blue end moves towards the red end.'));
  }
  if (p.grp) {
    const b = el('button', 'wide deep' + (p.grp.out ? ' on' : ''), p.grp.out ? 'Put it back in the body' : 'Lift this organ out');
    b.addEventListener('click', () => lift(p.grp, !p.grp.out));
    box.append(b);
  } else {
    const g = p.solo;
    const b = el('button', 'wide deep' + (g && g.out ? ' on' : ''), g && g.out ? 'Put it back' : 'Pull this part out of the way');
    b.addEventListener('click', () => { const sg = soloOf(p); lift(sg, !sg.out, false); });
    box.append(b);
  }
  if (p.sys === 'cardio' && p.layer === 4) {
    const on = !!state.route;
    const b = el('button', 'wide deep' + (on ? ' on' : ''), on ? 'Stop tracing' : 'Trace the blood through this vessel');
    b.addEventListener('click', () => { if (state.route) { clearRoute(); buildExtra(p); apply(); } else trace(p); });
    box.append(b);
    if (on) {
      const r = state.route.r, crumbs = el('div', 'crumbs');
      const names = [r.start, ...r.ids.map(id => parts.get(id)), r.end].filter(Boolean);
      names.forEach((n, i) => {
        if (i) crumbs.append(' \u2192 ');
        if (typeof n === 'string') crumbs.append(el('b', '', n));
        else { const a = el('a', n === p ? 'here' : '', n.name); a.addEventListener('click', () => { const q = n; select(q); trace(q); }); crumbs.append(a); }
      });
      box.append(crumbs);
      box.append(el('div', 'tip', `${r.kind === 'a' || r.kind === 'pv' ? 'Oxygen-rich' : 'Oxygen-poor'} blood, ${r.kind === 'a' || r.kind === 'pa' ? 'travelling away from the heart' : 'on its way back to the heart'}. This path is about ${Math.round(r.line.len * 100)} cm long.`));
      const rb = el('button', 'wide' + (ride ? ' on' : ''), ride ? 'Stop the ride' : 'Ride along with the blood');
      rb.addEventListener('click', () => { ride = ride ? null : { s: 0 }; fly = null; buildExtra(p); });
      box.append(rb);
    }
  }
}
let exReady = false; const regC = {};
function prepExplode() {
  const groups = {};
  for (const p of bySystem.muscles) {
    if (!p.meshes.length) continue;
    p.c = partBox(p).getCenter(new THREE.Vector3()); p.reg = regionOf(p);
    (groups[p.reg] || (groups[p.reg] = [])).push(p.c);
    for (const m of p.meshes) { m.userData.m0 = m.matrix.clone(); m.userData.pw = m.parent.matrixWorld.clone(); m.userData.pwi = m.userData.pw.clone().invert(); }
  }
  for (const r in groups) { const c = new THREE.Vector3(); groups[r].forEach(v => c.add(v)); regC[r] = c.multiplyScalar(1 / groups[r].length); }
  exReady = true;
}
// pull the muscles apart, each one away from the middle of its own limb
function setExplode(k) {
  if (!exReady) { if (k === 0) return; prepExplode(); }
  state.explode = k;
  const body = bodyBox.getCenter(new THREE.Vector3()), T = new THREE.Matrix4(), d = new THREE.Vector3();
  for (const p of bySystem.muscles) {
    if (!p.c) continue;
    const rc = regC[p.reg];
    d.set((p.c.x - rc.x) * 2.6 + (rc.x - body.x) * 0.9, (p.c.y - rc.y) * 0.45 + (rc.y - body.y) * 0.2, (p.c.z - rc.z) * 2.6 + (rc.z - body.z) * 0.9).multiplyScalar(k);
    T.makeTranslation(d.x, d.y, d.z);
    for (const m of p.meshes) { m.matrix.copy(m.userData.pwi).multiply(T).multiply(m.userData.pw).multiply(m.userData.m0); m.updateMatrixWorld(true); }
  }
  shadowDirty(); invalidate();
}

// ---------------------------------------------------------------- organ lab: lift organs out one at a time
// in the order you would meet them working from the front of the body to the back
// everyday names for parts the source data only lists under their formal name
const PLAIN_NAME = { 'Vermiform appendix': 'Appendix (vermiform appendix)', 'Meso-appendix': 'Fold that holds the appendix (meso-appendix)', 'Sigmoid colon': 'Sigmoid colon and rectum' };
const ORGAN_GROUPS = [
  ['Fatty apron (omentum)', 'organs', /omentum/i],
  ['Liver and gallbladder', 'organs', /liver|gallbladder|^bile duct/i],
  ['Stomach', 'organs', /^stomach/i],
  ['Small intestine', 'organs', /duodenum|jejunum|ileum/i],
  ['Appendix', 'organs', /appendix/i],
  ['Large intestine', 'organs', /colon$|colon and|taenia|mesocolon|rectum/i],
  ['Pancreas', 'organs', /pancrea/i],
  ['Spleen', 'lymph', /^spleen/i],
  ['Kidneys and ureters', 'organs', /^kidney|renal pelvis|suprarenal|^ureter/i],
  ['Bladder and urethra', 'organs', /urinary bladder|urethra|prostate|seminal|ejaculatory/i],
  ['Chest lining (pleura)', 'organs', /^pleura/i],
  ['Right lung', 'organs', /of right lung|^right .*bronch|intermediate bronchus|middle lobar/i],
  ['Left lung', 'organs', /of left lung|^left .*bronch/i],
  ['Heart', 'cardio', null],
  ['Windpipe', 'organs', /^trachea|epiglottis/i],
  ['Thyroid', 'organs', /thyroid/i],
  ['Gullet and throat', 'organs', /oesophagus|pharynx/i],
  ['Brain', 'nervous', null],
  ['Reproductive organs', 'organs', /testis|epididymis|ductus deferens|penis/i],
];
const OG = [], lifts = [], liftT = new THREE.Matrix4(), outG = new Set();
function moveMesh(m, T) {
  if (!m.userData.m0) { m.userData.m0 = m.matrix.clone(); m.userData.pw = m.parent.matrixWorld.clone(); m.userData.pwi = m.userData.pw.clone().invert(); }
  m.matrix.copy(m.userData.pwi).multiply(T).multiply(m.userData.pw).multiply(m.userData.m0);
  m.updateMatrixWorld(true);
}
function initOrgans() {
  if (OG.length) return;
  for (const [label, sys, re] of ORGAN_GROUPS) {
    const list = bySystem[sys].filter(p => p.meshes.length && !p.grp && (re ? re.test(p.name) : sys === 'cardio' ? p.tags.includes('Heart') : p.tags.includes('Brain')));
    if (!list.length) continue;
    const g = { label, parts: list, out: false, slot: -1, off: new THREE.Vector3(), box: new THREE.Box3() };
    for (const p of list) { p.grp = g; p.layer = 5; g.box.union(partBox(p)); }
    g.c = g.box.getCenter(new THREE.Vector3());
    if (label === 'Reproductive organs') g.male = true;
    OG.push(g);
  }
  femaleGroups();
  renderChips();
}
const groups = () => OG.filter(g => (state.sex === 'f' ? !g.male : !g.female));
function renderChips() {
  $('oChips').replaceChildren(...groups().map(g => { const b = el('button', g.out ? 'on' : '', g.label); g.chip = b; b.addEventListener('click', () => lift(g, !g.out)); return b; }));
}
function femaleGroups() {
  if (!OG.length || loaded.female !== true || OG.some(g => g.female)) return;
  for (const [label, test] of [['Womb, ovaries and tubes', p => !p.tags.includes('Breast') && p.name !== 'Breast'], ['Breasts', p => p.tags.includes('Breast') || p.name === 'Breast']]) {
    const list = bySystem.female.filter(p => p.meshes.length && test(p));
    if (!list.length) continue;
    const g = { label, parts: list, out: false, slot: -1, off: new THREE.Vector3(), box: new THREE.Box3(), female: true };
    for (const p of list) { p.grp = g; g.box.union(partBox(p)); }
    g.c = g.box.getCenter(new THREE.Vector3());
    OG.push(g);
  }
}
// ---- the female body: every layer of the same body is reshaped together, so skin, muscle and bone still fit
const FK = 0.93;                                   // overall size
const SX = [[0, 1], [0.5, 1], [0.7, 1.05], [0.86, 1.1], [0.93, 1.08], [1.0, 0.95], [1.06, 0.875], [1.15, 0.895], [1.25, 0.895], [1.4, 0.875], [1.47, 0.9], [1.52, 0.95], [1.75, 0.96]];   // width by height
const SZ = [[0, 1], [0.5, 1], [0.7, 1.03], [0.86, 1.05], [0.95, 1.0], [1.06, 0.91], [1.25, 0.91], [1.4, 0.92], [1.47, 0.92], [1.52, 0.96], [1.75, 0.97]];                                            // depth by height
const AB = [[0, 0.21], [1.0, 0.21], [1.06, 0.178], [1.2, 0.178], [1.3, 0.21], [1.75, 0.21]];                                                                                          // where the arm starts
const tab = (t, y) => { if (y <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (y <= t[i][0]) { const a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); } return t[t.length - 1][1]; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const FS = { hairY: 1.66 };
const rimR = v => Math.hypot(v.x / 0.04, (v.y - 0.82) / (v.y > 0.82 ? 0.06 : 0.04), (v.z - 0.02) / (v.z > 0.02 ? 0.062 : 0.06));
const groinR = v => Math.hypot(v.x / 0.03, (v.y - 0.832) / (v.y > 0.832 ? 0.04 : 0.03), (v.z - 0.004) / 0.05);
function femShape(v, kind) {
  if (kind === 2 && v.y < FS.hairY) {               // longer hair: the back and sides hang down to the shoulders
    const w = ss(0.045, -0.02, v.z), y0 = v.y;
    v.y = y0 - (FS.hairY - y0) * 1.7 * w; v.z -= 0.012 * w * ss(FS.hairY, FS.hairY - 0.08, y0);
  }
  if (kind === 9) { v.y = 1.6165 + (v.y - 1.6145) * 0.55; kind = 1; }        // finer eyebrows
  if (v.y > 1.46 && v.z > -0.02) {                  // the face: narrower jaw, smaller chin and nose, softer brow, fuller lips
    const fy = v.y, wf = ss(-0.02, 0.04, v.z);
    const jw = fy < 1.49 ? 1 - 0.14 * ss(1.46, 1.49, fy) : fy < 1.52 ? 0.86 + (fy - 1.49) / 0.03 * 0.04 : fy < 1.56 ? 0.9 + (fy - 1.52) / 0.04 * 0.06 : fy < 1.6 ? 0.96 + (fy - 1.56) / 0.04 * 0.04 : 1;
    v.x *= 1 + (jw - 1) * wf;
    const ch = ss(1.535, 1.5, fy) * ss(1.465, 1.49, fy) * ss(0.04, 0.07, v.z);
    v.z -= 0.005 * ch; v.y += 0.004 * ch;
    const gn = Math.exp(-((v.x / 0.02) ** 2 + ((fy - 1.565) / 0.026) ** 2)) * ss(0.082, 0.105, v.z);
    v.z -= 0.006 * gn; v.x *= 1 - 0.14 * gn;
    v.z -= 0.004 * Math.exp(-(((fy - 1.617) / 0.012) ** 2)) * ss(0.07, 0.09, v.z);
    v.z += 0.003 * Math.exp(-((v.x / 0.022) ** 2 + ((fy - 1.531) / 0.008) ** 2)) * ss(0.08, 0.095, v.z);
  }
  // the female pelvis, front to back: bladder, then vagina and womb, then rectum. The male bladder is large and fills that
  // space, so it is made smaller and the womb and vagina are set between it and the rectum, joined end to end.
  if (kind === 5) { v.x *= 0.62; v.y = 0.829 + (v.y - 0.829) * 0.62; v.z = 0.044 + (v.z - 0.044) * 0.62; }
  else if (kind === 6) {
    const t = Math.min(1, Math.max(0, (v.y - 0.81) / 0.066));
    v.x *= 0.85; v.z = 0.002 + (-0.017 - 0.002) * t + (v.z + 0.0055) * 0.45; v.y = 0.876 - (0.876 - v.y) * 1.2;
  } else if (kind === 7) { v.y += 0.012; v.z -= 0.012; }
  const y = v.y, ax = Math.abs(v.x), sg = v.x < 0 ? -1 : 1;
  const sx = tab(SX, y), sz = tab(SZ, y), a = tab(AB, y), lo = a - 0.022 - 0.05 * ss(1.2, 1.28, y);
  const wa = ss(lo, a, ax) * (1 - ss(1.42, 1.47, y));               // 1 on the arm, 0 on the trunk, legs and head
  // arms: moved in with the shoulders and made a little slimmer about their own middle line
  const thin = 1 - 0.1 * ss(1.4, 1.25, y) * ss(0.8, 0.86, y), xc = 0.213 + (1.2 - Math.min(1.25, Math.max(0.8, y))) * 0.168, zc = y > 1.0 ? -0.02 - (y - 1.0) * 0.033 : -0.02 + (1.0 - y) * 0.31;
  let x = ax * sx * (1 - wa) + (xc + (ax - xc) * thin - 0.029) * wa, z = v.z * sz * (1 - wa) + (zc + (v.z - zc) * thin) * wa, yy = v.y;
  if (kind === 1 && v.z > 0) {                      // breasts, on the skin only
    const dx = (x - 0.077) / 0.068, dy = (y - 1.287) / (y > 1.287 ? 0.105 : 0.062), g = Math.exp(-1.5 * (dx * dx + dy * dy)) * ss(0, 0.06, v.z);
    z += 0.064 * g; yy -= 0.012 * g;
  }
  v.set(sg * x * FK, yy * FK, z * FK);
  return v;
}
const geoOwner = new Map(), _sv = new THREE.Vector3(), _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sn = new THREE.Vector3(), _sM = new THREE.Matrix4(), _sMi = new THREE.Matrix4(), _s3 = new THREE.Matrix3(), _s3t = new THREE.Matrix3();
const baseWorld = (mesh, out) => mesh.userData.m0 ? out.multiplyMatrices(mesh.userData.pw, mesh.userData.m0) : out.copy(mesh.matrixWorld);
// The female groin. The skin patch there is taken as one sheet, its outer edge is held where it joins the skin around it,
// and everything inside is relaxed into the smooth surface that spans that edge, with a shallow fold down the middle.
function groinPatch(p) {
  if (p._gp) return p._gp;
  const ids = new Map(), P = [], maps = new Map(), v = new THREE.Vector3(), M = new THREE.Matrix4(), E = new Map(), tris = [];
  const inner = new Set();
  for (const m of p.meshes) {
    const g = m.geometry, pos = g.userData.p0 || g.attributes.position, idx = g.index; if (!idx) continue;
    if ((m.userData.base0 || m.userData.base).name === 'Skin-in') { inner.add(m); continue; }      // the skin's inner face is not part of the sheet
    baseWorld(m, M); const map = new Int32Array(pos.count), flip = M.determinant() < 0;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); const k = Math.round(v.x * 2e4) + ',' + Math.round(v.y * 2e4) + ',' + Math.round(v.z * 2e4); let id = ids.get(k); if (id === undefined) { id = P.length; ids.set(k, id); P.push(v.clone()); } map[i] = id; }
    for (let t = 0; t < idx.count; t += 3) {
      const a = map[idx.getX(t)], b = map[idx.getX(t + 1)], c = map[idx.getX(t + 2)]; if (a === b || b === c || a === c) continue;
      if (flip) tris.push(a, c, b); else tris.push(a, b, c);
      for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = x < y ? x + '_' + y : y + '_' + x, e = E.get(k); if (e) e.n++; else E.set(k, { n: 1, a: x, b: y }); }
    }
    maps.set(m, map);
  }
  const n = P.length, adj = Array.from({ length: n }, () => []), fixed = new Uint8Array(n), mid = new Uint8Array(n), loose = new Set();
  for (let i = 0; i < n; i++) mid[i] = Math.abs(P[i].x) < 0.0006 ? 1 : 0;
  // points of the neighbouring skin, so the true outer edge of the patch can be told from small openings inside it
  const near = new Set(), cell = q => Math.round(q.x * 5e3) + ',' + Math.round(q.y * 5e3) + ',' + Math.round(q.z * 5e3);
  for (const o of bySystem.skin) {
    if (o === p || /Urogenital|hair/i.test(o.name)) continue;
    for (const m of o.meshes) {
      const g = m.geometry, pos = g.userData.p0 || g.attributes.position; if (!g.boundingBox) g.computeBoundingBox();
      baseWorld(m, M); const bb = g.boundingBox.clone().applyMatrix4(M); if (bb.min.y > 0.92 || bb.max.y < 0.68 || bb.min.x > 0.12 || bb.max.x < -0.12) continue;
      for (let i = 0; i < pos.count; i++) near.add(cell(v.fromBufferAttribute(pos, i).applyMatrix4(M)));
    }
  }
  const joined = q => { for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (near.has((Math.round(q.x * 5e3) + dx) + ',' + (Math.round(q.y * 5e3) + dy) + ',' + (Math.round(q.z * 5e3) + dz))) return true; return false; };
  for (const e of E.values()) {
    adj[e.a].push(e.b); adj[e.b].push(e.a);
    if (e.n === 1) for (const i of [e.a, e.b]) { if (joined(P[i])) fixed[i] = 1; else if (!mid[i]) loose.add(i); }
  }
  // the ring just inside the edge also stays where it is when it already lies on the body, so the new surface leaves the edge smoothly
  for (const i of loose) if (fixed[i]) loose.delete(i);
  const tied = new Uint8Array(n), queue = [];
  for (let i = 0; i < n; i++) if (fixed[i]) { tied[i] = 1; queue.push(i); }
  while (queue.length) { const i = queue.pop(); for (const j of adj[i]) if (!tied[j]) { tied[j] = 1; queue.push(j); } }
  let X = new Float32Array(n * 3), Y = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const q = P[i]; if (!tied[i]) { q.set(0, 0.87, -0.01); fixed[i] = 1; } else if (!fixed[i]) { const r = groinR(q); if (r > 1) { q.x /= r; q.y = 0.832 + (q.y - 0.832) / r; q.z = 0.004 + (q.z - 0.004) / r; } }
    X[i * 3] = q.x; X[i * 3 + 1] = q.y; X[i * 3 + 2] = q.z;
  }
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      if (fixed[i] || !adj[i].length) { Y[o] = X[o]; Y[o + 1] = X[o + 1]; Y[o + 2] = X[o + 2]; continue; }
      let sx = 0, sy = 0, sz = 0; for (const j of adj[i]) { sx += X[j * 3]; sy += X[j * 3 + 1]; sz += X[j * 3 + 2]; }
      const c = adj[i].length; Y[o] = mid[i] ? 0 : sx / c; Y[o + 1] = sy / c; Y[o + 2] = sz / c;
    }
    if (loose.size) {                                 // an opening inside the sheet is drawn shut onto one point on the midline
      let cy = 0, cz = 0; for (const i of loose) { cy += Y[i * 3 + 1]; cz += Y[i * 3 + 2]; } cy /= loose.size; cz /= loose.size;
      for (const i of loose) { Y[i * 3] = 0; Y[i * 3 + 1] = cy; Y[i * 3 + 2] = cz; }
    }
    const t = X; X = Y; Y = t;
  }
  for (const i of loose) mid[i] = 1;
  const N = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const normals = () => {
    N.fill(0);
    for (let t = 0; t < tris.length; t += 3) {
      a.fromArray(X, tris[t] * 3); b.fromArray(X, tris[t + 1] * 3).sub(a); c.fromArray(X, tris[t + 2] * 3).sub(a); b.cross(c);
      for (let j = 0; j < 3; j++) { const o = tris[t + j] * 3; N[o] += b.x; N[o + 1] += b.y; N[o + 2] += b.z; }
    }
    for (let i = 0; i < n; i++) {
      const o = i * 3; if (mid[i]) N[o] = 0;
      let l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1;
      if (N[o] * X[o] + N[o + 1] * (X[o + 1] - 0.87) + N[o + 2] * (X[o + 2] + 0.02) < 0) l = -l;      // always pointing out of the body
      N[o] /= l; N[o + 1] /= l; N[o + 2] /= l;
    }
  };
  normals();
  for (let i = 0; i < n; i++) {                       // the outer folds (labia majora) and the cleft between them
    if (fixed[i]) continue; const o = i * 3, x = Math.abs(X[o]);
    const env = ss(0.842, 0.822, X[o + 1]) * ss(-0.035, -0.008, X[o + 2]);
    const d = env * (0.0042 * Math.exp(-(((x - 0.0105) / 0.0065) ** 2)) - 0.0065 * Math.exp(-((x / 0.0032) ** 2)));
    X[o] += N[o] * d; X[o + 1] += N[o + 1] * d; X[o + 2] += N[o + 2] * d;
  }
  normals();
  return (p._gp = { X, N, maps, fixed, inner });
}
// The female urethra is short and straight: the male one is re-laid along a short line from the bladder to just in front of the vagina.
function urethraLine(g, M) {
  if (g.userData.ur) return g.userData.ur;
  const pos = g.userData.p0, n = pos.count, W = new Float32Array(n * 3), v = new THREE.Vector3(), NB = 24;
  let y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  const KEEP = 0.33, cy = new Float32Array(NB), cz = new Float32Array(NB), cn = new Float32Array(NB), tt = y => (y1 - y) / (y1 - y0 + 1e-9) / KEEP, bin = t => Math.min(NB - 1, Math.floor(t * NB));
  let zTop = 0, yTop = -1e9; for (let i = 0; i < n; i++) if (W[i * 3 + 1] > yTop) { yTop = W[i * 3 + 1]; zTop = W[i * 3 + 2]; }
  const far = i => W[i * 3 + 2] > zTop + 0.012;                 // the part that runs forward belongs to the male anatomy
  for (let i = 0; i < n; i++) { const t = tt(W[i * 3 + 1]); if (t >= 1 || far(i)) continue; const b = bin(t); cy[b] += W[i * 3 + 1]; cz[b] += W[i * 3 + 2]; cn[b]++; }
  for (let b = 0; b < NB; b++) if (cn[b]) { cy[b] /= cn[b]; cz[b] /= cn[b]; }
  const Ay = 0.829 + (cy[0] - 0.829) * 0.62, Az = 0.044 + (cz[0] - 0.044) * 0.62, By = 0.8, Bz = Az + 0.004;     // from the (smaller) bladder's neck to the opening
  for (let i = 0; i < n; i++) {
    const y = W[i * 3 + 1], t = tt(y);
    if (t >= 1 || far(i)) { W[i * 3] = 0; W[i * 3 + 1] = By; W[i * 3 + 2] = Bz; continue; }
    const b = bin(t);
    W[i * 3 + 1] = Ay + (By - Ay) * t + (y - cy[b]) * 0.4; W[i * 3 + 2] = Az + (Bz - Az) * t + (W[i * 3 + 2] - cz[b]);
  }
  return (g.userData.ur = W);
}
const shapeKind = p => p.sys === 'skin' ? (/^Hairs of head/.test(p.name) ? 2 : /Urogenital/.test(p.name) ? 3 : /^Hairs of eyebrow/.test(p.name) ? 9 : 1)
  : p.sys === 'female' ? (/^Vagina/.test(p.name) ? 6 : /^Breast/.test(p.name) ? 0 : 7)
  : p.sys === 'organs' ? (p.name === 'Urinary bladder' ? 5 : p.name === 'Urethra' ? 8 : 0) : 0;
function shapeMesh(mesh, p, fem) {
  let g = mesh.geometry;
  const owner = geoOwner.get(g);
  if (owner && owner !== mesh) { const ud = g.userData; g = mesh.geometry = g.clone(); g.userData = { holes: ud.holes, p0: ud.p0, n0: ud.n0 }; }   // two meshes shared this shape
  geoOwner.set(g, mesh);
  if (!g.userData.p0) { g.userData.p0 = g.attributes.position; g.userData.n0 = g.attributes.normal; }
  if (!fem) { g.setAttribute('position', g.userData.p0); if (g.userData.n0) g.setAttribute('normal', g.userData.n0); }
  else {
    const src = g.userData.p0, n = src.count, arr = new Float32Array(n * 3);
    const M = baseWorld(mesh, _sM); _sMi.copy(M).invert();
    const kind = shapeKind(p), fk = kind === 3 || kind === 8 ? 0 : kind;
    const patch = kind === 3 ? groinPatch(p) : null, pm = patch ? patch.maps.get(mesh) : null, ur = kind === 8 ? urethraLine(g, M) : null;
    const nsrc = (kind >= 1 && kind <= 3) || kind === 9 ? g.userData.n0 : null, narr = nsrc ? new Float32Array(n * 3) : null, e = 0.0015;
    if (narr) { _s3.getNormalMatrix(M); _s3t.setFromMatrix4(M).transpose(); }
    for (let i = 0; i < n; i++) {
      if (pm) _sv.fromArray(patch.X, pm[i] * 3); else if (patch && patch.inner.has(mesh)) _sv.set(0, 0.87, -0.01); else if (ur) _sv.fromArray(ur, i * 3); else _sv.fromBufferAttribute(src, i).applyMatrix4(M);
      if (narr) {                                   // carry the surface direction through the reshaping, so light falls right on the new curves
        if (pm && !patch.fixed[pm[i]]) _sn.fromArray(patch.N, pm[i] * 3); else _sn.fromBufferAttribute(nsrc, i).applyMatrix3(_s3).normalize();
        _sa.set(Math.abs(_sn.x) < 0.8 ? 1 : 0, Math.abs(_sn.x) < 0.8 ? 0 : 1, 0).cross(_sn).normalize(); _sb.crossVectors(_sn, _sa);
        _sa.multiplyScalar(e).add(_sv); _sb.multiplyScalar(e).add(_sv);
        femShape(_sa, fk); femShape(_sb, fk);
      }
      femShape(_sv, fk);
      if (narr) { _sa.sub(_sv); _sb.sub(_sv); _sn.crossVectors(_sa, _sb); if (_sn.lengthSq() < 1e-16) _sn.fromBufferAttribute(nsrc, i); else _sn.applyMatrix3(_s3t).normalize(); narr[i * 3] = _sn.x; narr[i * 3 + 1] = _sn.y; narr[i * 3 + 2] = _sn.z; }
      _sv.applyMatrix4(_sMi); arr[i * 3] = _sv.x; arr[i * 3 + 1] = _sv.y; arr[i * 3 + 2] = _sv.z;
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    if (narr) g.setAttribute('normal', new THREE.BufferAttribute(narr, 3));
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
}
function shapeAll(fem) {
  for (const p of parts.values()) {
    for (const m of p.meshes) shapeMesh(m, p, fem); delete p._mc;
    if (p.sys === 'skin' && /Urogenital/.test(p.name)) {
      const big = p.meshes.reduce((a, m) => (m.geometry.attributes.position.count > a.geometry.attributes.position.count ? m : a), p.meshes[0]);
      const hyp = bySystem.skin.find(o => o.name === 'Hypogastric region' && o.meshes.length), hm = hyp && hyp.meshes[0];
      const skinBase = hm ? hm.userData.base : big.userData.base0 || big.userData.base;
      for (const m of p.meshes) { if (!m.userData.base0) m.userData.base0 = m.userData.base; m.userData.base = fem ? skinBase : m.userData.base0; }
    }
  }
  flow.reshape(fem ? v => femShape(v, 0) : null);
  flow.skip = fem ? new Set(bySystem.cardio.filter(p => p.maleOnly).map(p => String(p.id))) : null;
  if (fem) { femShape(_sv.set(0, 1.531, 0.096), 0); LIP.value.set(0, _sv.y, _sv.z, 0.75); } else LIP.value.set(0, 1.531, 0.096, 0.45);
  exReady = false;
  for (const g of OG) { g.box.makeEmpty(); for (const p of g.parts) g.box.union(partBox(p)); g.c = g.box.getCenter(new THREE.Vector3()); }
  shadowDirty(); invalidate();
}
async function setSex(sex) {
  if (sex === state.sex) return;
  exitMove(); exitInspect(); select(null);
  if (state.flow) await setFlow(false);
  setExplode(0); $('exRange').value = 0; setBoneExplode(0); $('boneRange').value = 0; organsBack();
  if (sex === 'f') { await loadSystem('female'); SYS.female.on = true; }
  state.sex = sex;
  shapeAll(sex === 'f');
  $('bSex').textContent = sex === 'f' ? 'Male body' : 'Female body';
  femaleGroups();
  if (OG.length) { renderChips(); organStatus(); }
  apply(); homeView();
}
// display spots beside the body: two sides, four rows, as many columns as needed
function slotPos(i) {
  const side = i % 2 ? 1 : -1, row = (i >> 1) % 4, col = i >> 3;
  return new THREE.Vector3(side * (0.6 + 0.42 * col), 1.62 - row * 0.37, 0.12);
}
function setOffset(g, v) {
  g.off.copy(v); liftT.makeTranslation(v.x, v.y, v.z);
  for (const p of g.parts) for (const m of p.meshes) moveMesh(m, liftT);
}
function lift(g, out, look = true) {
  if (g.out === out) return;
  g.out = out;
  if (out) { const used = new Set([...outG].map(x => x.slot)); let i = 0; while (used.has(i)) i++; g.slot = i; outG.add(g); } else outG.delete(g);
  const to = out ? slotPos(g.slot).sub(g.c) : new THREE.Vector3();
  for (let i = lifts.length - 1; i >= 0; i--) if (lifts[i].g === g) lifts.splice(i, 1);
  lifts.push({ g, from: g.off.clone(), to, t0: performance.now() });
  if (g.chip) g.chip.classList.toggle('on', out);
  if (out && look) {
    const b = g.box.clone().translate(to);
    flyTo(b.getCenter(new THREE.Vector3()), Math.max(fitBox(b, camera.aspect < 1 ? 3.4 : 2.6), 0.3), new THREE.Vector3(to.x > 0 ? -0.25 : 0.25, 0.1, 1));
  }
  if (OG.length) organStatus();
  if (state.sel && (state.sel.grp === g || state.sel.solo === g)) buildExtra(state.sel);
  apply();
}
function stepLifts(now) {
  for (let i = lifts.length - 1; i >= 0; i--) {
    const a = lifts[i], k = Math.min(1, (now - a.t0) / 900), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const v = a.from.clone().lerp(a.to, e); v.z += 0.22 * Math.sin(Math.PI * e);      // arc forward to clear the ribs
    setOffset(a.g, v); shadowDirty();
    if (k >= 1) lifts.splice(i, 1);
  }
}
function organStatus() {
  const out = groups().filter(g => g.out);
  $('oNow').textContent = out.length ? `Out of the body: ${out.length} of ${groups().length}. Tap an organ to read about it or go deeper.` : 'Everything is in place. Take the organs out one at a time, front to back.';
  const nx = groups().find(g => !g.out);
  $('oNext').textContent = nx ? 'Take out: ' + nx.label : 'All organs are out';
  $('oNext').disabled = !nx;
}
function organsBack() { for (const g of [...outG]) lift(g, false, false); }
// any single part can be pulled out of the way on its own
function soloOf(p) {
  if (!p.solo) { const box = partBox(p); p.solo = { label: p.name, parts: [p], out: false, slot: -1, off: new THREE.Vector3(), box, c: box.getCenter(new THREE.Vector3()) }; }
  return p.solo;
}
// spread the whole skeleton out from the middle of the body
let boneReady = false;
function setBoneExplode(k) {
  const list = [...bySystem.skeleton, ...bySystem.joints];
  if (!boneReady) { if (k === 0) return; for (const p of list) if (p.meshes.length) p.bc = partBox(p).getCenter(new THREE.Vector3()); boneReady = true; }
  const b = bodyBox.getCenter(new THREE.Vector3()), T = new THREE.Matrix4();
  for (const p of list) {
    if (!p.bc || (p.solo && p.solo.out)) continue;
    T.makeTranslation((p.bc.x - b.x) * 1.15 * k, (p.bc.y - b.y) * 0.6 * k, (p.bc.z - b.z) * 1.7 * k);
    for (const m of p.meshes) moveMesh(m, T);
  }
  $('bBones').classList.toggle('on', k > 0 || !SYS.skeleton.on);
  shadowDirty(); invalidate();
}
function setBones(show) {
  SYS.skeleton.on = show; SYS.joints.on = show;
  $('bBonesT').textContent = show ? 'Hide the bones' : 'Show the bones';
  $('bBones').classList.toggle('on', !show || +$('boneRange').value > 0);
  syncSystemsUI(); apply();
}

// ---------------------------------------------------------------- open an organ by zooming into it
// The closer you get, the deeper a cut plane slices in from your side. Solid organs show a cut face;
// hollow ones show their inner wall. Once you are inside, turning the view looks around the interior.
const openPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), openMats = new Map();
const HOLLOW = /stomach|intestine|bladder|windpipe|gullet|heart|pleura|omentum/i;
function openMat(base) {
  let m = openMats.get(base.uuid);
  if (!m) { m = base.clone(); m.userData.work = true; fibreize(m); m.side = THREE.DoubleSide; m.clippingPlanes = [openPlane]; m.clipShadows = true; m.transparent = false; m.opacity = 1; openMats.set(base.uuid, m); }
  return m;
}
const capMat = new THREE.MeshStandardMaterial({ color: 0x9c4a3a, roughness: 0.45, metalness: 0, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0,
  stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp });
capMat.userData.surf = 'soft'; fibreize(capMat);
const cap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), capMat);
cap.renderOrder = 1.1; cap.visible = false; cap.onAfterRender = r => r.clearStencil(); scene.add(cap);
// the thing that opens is one organ: for paired organs (kidneys, testes) just the side you tapped
const ZERO3 = new THREE.Vector3();
function openUnit(sel) {
  const g = sel.grp || sel._pg || (sel._pg = { label: sel.name, parts: [sel], get off() { return sel.solo ? sel.solo.off : ZERO3; } });
  const side = sel.side && g.parts.some(p => p.side && p.side !== sel.side) ? sel.side : 'all';
  g.units = g.units || {}; g.sten = g.sten || {};
  if (g.units[sel.id]) return g.units[sel.id];
  const parts = side === 'all' ? g.parts : g.parts.filter(p => p.side === sel.side);
  // centred on the part you tapped, so a long attachment like the ureter doesn't drag the view away
  const u = { g, parts, set: new Set(parts), box: new THREE.Box3(), inner: new Set(), stencil: [], hollow: HOLLOW.test(g.label) };
  for (const m of sel.meshes) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); u.box.union(m.geometry.boundingBox.clone().applyMatrix4(m.userData.m0 ? m.userData.pw.clone().multiply(m.userData.m0) : m.matrixWorld)); }
  u.c = u.box.getCenter(new THREE.Vector3()); u.R = Math.max(0.012, u.box.getBoundingSphere(new THREE.Sphere()).radius);
  // vessels and nerves that run through the organ come along, so you see them inside
  const inner = u.box.clone().expandByScalar(-0.004);
  for (const k of ['cardio', 'nervous']) for (const p of bySystem[k]) {
    if (p.grp || !p.meshes.length) continue;
    if (!p._c) p._c = partBox(p).getCenter(new THREE.Vector3());
    if (inner.containsPoint(p._c)) u.inner.add(p);
  }
  if (!u.hollow && g.sten[side]) u.stencil = g.sten[side];
  else if (!u.hollow) {
    const mk = (side, op) => new THREE.MeshBasicMaterial({ side, clippingPlanes: [openPlane], depthWrite: false, depthTest: false, colorWrite: false,
      stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
    const mb = mk(THREE.BackSide, THREE.IncrementWrapStencilOp), mf = mk(THREE.FrontSide, THREE.DecrementWrapStencilOp);
    for (const p of parts) for (const m of p.meshes) for (const mat of [mb, mf]) {
      const h = new THREE.Mesh(m.geometry, mat); h.renderOrder = 1; h.visible = false; h.matrixAutoUpdate = false;
      m.add(h); h.updateMatrixWorld(true); u.stencil.push(h);
    }
    g.sten[side] = u.stencil;
  }
  if (!u.hollow) {
    u.cut = /brain/i.test(g.label) ? new THREE.Color(0xe6d9c4) : parts[0].meshes[0].userData.base.color.clone().multiplyScalar(0.8);
  }
  return (g.units[sel.id] = u);
}
const _oc = new THREE.Vector3(), _on = new THREE.Vector3();
function updateOpen() {
  const u = state.inspect;
  if (!u) return;
  if (!(state.cutT > 0)) { openPlane.constant = 1e6; return; }
  _oc.copy(u.c).add(u.g.off);
  _on.copy(_oc).sub(camera.position).normalize();                       // away from the viewer
  const P = _oc.clone().addScaledVector(_on, u.R * (2 * state.cutT - 1) * 0.98);   // slides from the near side to the far side
  openPlane.normal.copy(_on); openPlane.constant = -_on.dot(P);
  cap.position.copy(P).addScaledVector(_on, 0.0004);
  cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _on.clone().negate());
  cap.scale.setScalar(u.R * 2.6);
}
function setCutT(t) {
  const u = state.inspect; if (!u) return;
  state.cutT = t;
  for (const h of u.stencil) h.visible = t > 0;
  cap.visible = t > 0 && !u.hollow;
  if (u.cut) capMat.color.copy(u.cut);
  apply();
}
// organs at work: what moves, how fast, and what to say about it
const WORKS = [
  [/^heart$/i, { mode: 1, amp: 0.13, per: 1.05, ax: [-0.45, 0.75, -0.45], say: 'The two top chambers squeeze first and top up the two big chambers below. Then those squeeze hard and wring, pushing blood out to the lungs and the body. A resting heart does this about 70 times a minute.' }],
  [/lung/i, { mode: 2, amp: 0.07, per: 4.2, ax: [0, 1, 0], say: 'The diaphragm under the lungs pulls down, the lungs stretch and air is drawn in. When it relaxes the lungs spring back and air flows out. At rest that is 12 to 16 breaths a minute.' }],
  [/^stomach/i, { mode: 3, amp: 0.006, per: 3.2, ax: [-0.45, -0.9, 0], say: 'Rings of muscle squeeze in waves from the top down, churning food with acid and pushing it a little at a time into the small intestine. About three waves a minute, shown faster here.' }],
  [/small intestine|duodenum|jejunum|ileum/i, { mode: 3, amp: 0.0035, per: 2.6, ax: [0.3, -0.95, 0], len: 0.35, say: 'Waves of squeezing push food along while the wall soaks up nutrients into the blood.' }],
  [/large intestine|colon|rectum/i, { mode: 3, amp: 0.005, per: 4.5, ax: [0.3, -0.95, 0], len: 0.35, say: 'Slow waves move what is left along while water is drawn back into the body.' }],
  [/gullet|oesophagus/i, { mode: 3, amp: 0.003, per: 2.2, ax: [0, -1, 0], len: 0.5, say: 'A wave of squeezing carries each swallow down to the stomach, even if you are upside down.' }],
  [/bladder/i, { mode: 2, amp: 0.1, per: 6, ax: [0, 1, 0], say: 'The bladder stretches as it fills with urine from the kidneys, then its muscle wall squeezes to empty it. Shown much faster here.' }],
  [/womb|uterus|ovar|uterine tube/i, { mode: 3, amp: 0.0012, per: 3.5, ax: [0, -1, 0], len: 0.8, say: 'Each month an ovary releases an egg. Tiny waves in the tube carry it toward the womb, whose lining has thickened to receive it. If no pregnancy starts, the lining is shed and the cycle begins again. The womb wall is muscle, and in labour it squeezes in strong waves like these.' }],
  [/kidney|ureter/i, { mode: 3, amp: 0.0012, per: 2.4, ax: [0, -1, 0], len: 0.6, say: 'The kidney filters blood all the time. Small waves in the ureter milk the urine down to the bladder.' }],
];
const workFor = u => { const n = u.g.label + ' ' + u.parts[0].name; const w = WORKS.find(([re]) => re.test(u.g.label) || re.test(u.parts[0].name)); return w ? w[1] : null; };
function setWork(on) {
  const u = state.inspect, w = u && workFor(u);
  state.work = on && w ? { w, t: 0 } : null;
  WORK.uWMode.value = 0;
  if (state.work) { WORK.uWAx.value.set(...w.ax).normalize(); WORK.uWAmp.value = w.amp; WORK.uWLen.value = (w.len || 1) * u.R; }
  $('iWork').textContent = state.work ? 'Stop' : 'Watch it work';
  $('iWorkText').textContent = state.work ? w.say : '';
  $('iWorkText').classList.toggle('hidden', !state.work);
  layoutChanged(); apply();
}
function stepWork(dt) {
  const k = state.work, u = state.inspect; if (!k || !u) return;
  k.t += dt;
  const w = k.w, ph = (k.t / w.per) % 1, bump = (a, b) => ph > a && ph < b ? Math.sin((ph - a) / (b - a) * Math.PI) ** 2 : 0;
  WORK.uWC.value.copy(u.c).add(u.g.off); WORK.uWMode.value = w.mode;
  if (w.mode === 1) WORK.uWT.value.set(bump(0, 0.2), bump(0.17, 0.55));
  else if (w.mode === 2) WORK.uWT.value.set(0.5 - 0.5 * Math.cos(ph * Math.PI * 2), 0);
  else WORK.uWT.value.set(ph * Math.PI * 2, 0);
  invalidate();
}
// the whole organ a part belongs to (one side only for paired organs), or just the part itself
const unitOf = p => openUnit(p);
function refreshRemoved() {
  let n = 0; for (const p of parts.values()) if (p.hidden) n++;
  $('bBack').classList.toggle('hidden', !n);
  $('bBack').textContent = 'Put back what I removed';
}
// skin comes off a whole region at a time: head, trunk, an arm or a leg
function skinZone(p) {
  const fem = state.sex === 'f', c = partBox(p).getCenter(new THREE.Vector3()).multiplyScalar(fem ? 1 / FK : 1), ax = Math.abs(c.x), sd = c.x < 0 ? 'R' : 'L';
  return c.y > 1.47 ? 'head' : ax + (fem ? 0.029 : 0) > tab(AB, c.y) - 0.01 && c.y < 1.44 ? 'arm' + sd : c.y < 0.84 && ax > 0.03 ? 'leg' + sd : 'trunk';
}
const undoStack = [];
function removeUnit(p) {            // take it away to see what is left
  let list;
  if (p.sys === 'skin') { const z = skinZone(p); list = bySystem.skin.filter(q => q.meshes.length && !q.hidden && skinZone(q) === z); }
  else list = unitOf(p).parts.filter(q => !q.hidden);
  if (state.inspect) exitInspect();
  select(null);
  for (const q of list) q.hidden = true;
  undoStack.push(list);
  refreshRemoved(); apply();
}
function undoRemove() { const l = undoStack.pop(); if (l) for (const q of l) q.hidden = false; refreshRemoved(); apply(); }
function putAllBack() { for (const p of parts.values()) p.hidden = false; undoStack.length = 0; refreshRemoved(); apply(); }
function setRm(on) {                // remove mode: every tap takes a part away
  state.rm = on; if (on) { exitMove(); exitInspect(); select(null); }
  document.body.classList.toggle('rm', on);
  $('rmbar').classList.toggle('hidden', !on); $('bRemove').classList.toggle('on', on);
  layoutChanged();
}
function inspect(p) {               // look at it on its own
  const u = unitOf(p);
  state.inspect = u; state.cutT = 0; state.xray = false; state.isolate = false;
  $('cutT').value = 0;
  $('iName').textContent = u.g.label === p.name || !p.grp ? p.name + (p.side ? ` (${SIDE[p.side]})` : '') : u.g.label;
  $('iDeep').classList.toggle('hidden', !kindFor(p));
  $('iWork').classList.toggle('hidden', !workFor(u)); setWork(false);
  $('sheet').classList.add('hidden'); $('insp').classList.remove('hidden');
  for (const k of ['cut', 'mlab', 'olab', 'blab', 'systems', 'search']) $(k).classList.add('hidden');
  layoutChanged();
  flyTo(u.c.clone().add(u.g.off), fitBox(u.box, camera.aspect < 1 ? 2.0 : 1.35), null, 900);
  apply();
}
function exitInspect() {
  const u = state.inspect; if (!u) return;
  for (const h of u.stencil) h.visible = false;
  cap.visible = false; state.cutT = 0; state.inspect = null; state.work = null; WORK.uWMode.value = 0;
  $('insp').classList.add('hidden');
  if (state.sel) $('sheet').classList.remove('hidden');
  layoutChanged(); apply();
}

// ---------------------------------------------------------------- movement lab
// Bend one joint and see which muscles do the work, which let go, and which ligaments hold it together.
// The limb is bent in the shader: everything past the joint swings about the joint's axis.
const MOVES = {
  elbow: { label: 'Elbow', zone: 'armL', bend: 'Bending the elbow', back: 'Straightening the elbow', max: 2.2, prox: 'Humerus.l', dist: 'Ulna.l', ref: [0, 0, 1], sign: 1, r0: 0.075, r1: 0.14, cam: 1.45, view: [1, 0.1, 0.35],
    ago: /biceps brachii|\bbrachialis|brachioradialis/i, ant: /triceps brachii|anconeus/i, lig: /collateral|anular|annular/i },
  knee: { label: 'Knee', zone: 'legL', bend: 'Bending the knee', back: 'Straightening the knee', max: 2.1, prox: 'Femur.l', dist: 'Tibia.l', ref: [0, 0, 1], sign: -1, r0: 0.1, r1: 0.18, cam: 1.6, view: [1, 0.05, 0.3],
    ago: /biceps femoris|semitendinosus|semimembranosus|gastrocnemius|popliteus/i, ant: /rectus femoris|vastus/i, lig: /cruciate|collateral|patellar ligament|menisc/i },
  hip: { label: 'Hip', zone: 'legL', span: /glute|iliacus|psoas|piriformis|obturator|gemellus|quadratus femoris|tensor fasciae/i, bend: 'Lifting the leg forward', back: 'Lowering the leg', max: 1.3, root: 'Femur.l', ref: [0, 0, 1], sign: 1, r0: 0.06, r1: 0.14, cam: 2.2, view: [1, 0.05, 0.4],
    ago: /iliacus|psoas major|rectus femoris|sartorius|tensor fasciae|pectineus/i, ant: /gluteus maximus|biceps femoris|semitendinosus|semimembranosus/i, lig: /iliofemoral|pubofemoral|ischiofemoral/i },
  shoulder: { label: 'Shoulder', zone: 'armL', span: /deltoid|pectoralis major|latissimus dorsi|teres (major|minor)|supraspinatus|infraspinatus|subscapularis|coracobrachialis|biceps brachii|triceps brachii/i, bend: 'Raising the arm sideways', back: 'Lowering the arm', max: 1.6, root: 'Humerus.l', ref: [1, 0, 0], sign: 1, r0: 0.04, r1: 0.085, cam: 1.9, view: [0.25, 0.1, 1],
    ago: /deltoid muscle|supraspinatus/i, ant: /latissimus dorsi|pectoralis major|teres major/i, lig: /glenohumeral|coracohumeral|coraco-?acromial/i },
  eyeh: { label: 'Eye sideways', eye: 'h', bend: 'Turning the eye outward', back: 'Turning the eye in toward the nose', max: 0.55, cam: 0.2,
    ago: /lateral rectus/i, ant: /medial rectus/i },
  eyev: { label: 'Eye up, down', eye: 'v', bend: 'Looking up', back: 'Looking down', max: 0.5, cam: 0.2,
    ago: /superior rectus|inferior oblique/i, ant: /inferior rectus|superior oblique/i },
};
const PROX = /scapula|clavicle|\brib\b|stern|vertebra|hip bone|sacrum|coccyx/i;      // bones on the body side of a joint never swing with the limb
const EYE_PARTS = /^(Sclera|Cornea|Iris|Lens|Retina|Vitreous body|Anterior segment of eyeball|Posterior segment of eyeball|Anterior chamber of eyeball|Optic nerve \(II\)|(Lateral|Medial|Superior|Inferior) rectus muscle|(Superior|Inferior) oblique muscle|Trochlea of superior oblique muscle)$/;
const ROLE_COL = { work: new THREE.Color(0xe32a1c), rest: new THREE.Color(0x3d78e6), lig: new THREE.Color(0xf2c230) }, DULL = new THREE.Color(0x77696a);
function endOf(id, top, frac = 0.05) {       // centre of one end of a long bone
  const part = parts.get(id), v = new THREE.Vector3(), pts = [];
  for (const m of part.meshes) { const pos = m.geometry.attributes.position; for (let i = 0; i < pos.count; i += 3) pts.push(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).clone()); }
  let lo = Infinity, hi = -Infinity; for (const q of pts) { lo = Math.min(lo, q.y); hi = Math.max(hi, q.y); }
  const c = new THREE.Vector3(); let n = 0;
  for (const q of pts) if (top ? q.y > hi - (hi - lo) * frac : q.y < lo + (hi - lo) * frac) { c.add(q); n++; }
  return c.multiplyScalar(1 / n);
}
function moveMat(p, base) {
  const mv = state.move, role = mv.role.get(p) || '', bent = mv.limb.has(p), rigid = !bent || p.sys !== 'skeleton' ? 0 : mv.key === 'knee' && /Patella/.test(p.name) ? 0.55 : 1, span = bent && mv.span.has(p);
  const k = base.uuid + role + (bent ? 'b' + rigid + (span ? 's' : '') : '');
  let m = mv.mats.get(k);
  if (!m) {
    m = base.clone(); m.transparent = false; m.opacity = 1; m.depthWrite = true;
    m.userData.bend = bent; m.userData.rigid = rigid; m.userData.span = span; m.userData.bulge = role === 'ago' ? 1 : role === 'ant' ? -0.4 : 0;
    if (!role && p.sys === 'muscles') m.color.lerp(DULL, 0.6).multiplyScalar(0.8);        // muscles not involved step back
    if (mv.eye && p.sys === 'skeleton') { m.transparent = true; m.opacity = 0.16; m.depthWrite = false; }
    if (role) { m.userData.role = role; m.userData.c0 = m.color.clone(); if (role !== 'lig') m.userData.pull = { value: 0 }; }
    fibreize(m); mv.mats.set(k, m);
  }
  return m;
}
function startMove(key) {
  exitInspect(); select(null); if (state.flow) setFlow(false);
  setExplode(0); $('exRange').value = 0;
  const d0 = MOVES[key], mv = { key, d: d0, span: new Set(), limb: new Set(), role: new Map(), mats: new Map(), t: 0, dir: 1, play: false, ph: 0 };
  if (d0.eye) return startEye(key, d0, mv);
  BEND.uRad.value = 0; BEND.uR0.value = d0.r0; BEND.uR1.value = d0.r1;
  const J = d0.root ? endOf(d0.root, true, 0.035) : endOf(d0.prox, false).lerp(endOf(d0.dist, true), 0.5);
  const tip = endOf(d0.root || d0.dist, false), dir = tip.clone().sub(J), len = dir.length(); dir.normalize();
  const axis = dir.clone().cross(new THREE.Vector3(...d0.ref)).normalize().multiplyScalar(d0.sign);
  BEND.uJ.value.copy(J); BEND.uDir.value.copy(dir); BEND.uAxis.value.copy(axis); BEND.uAng.value = 0; BEND.uBulge.value = 0;
  BEND.uBlend.value = d0.root ? 0.035 : 0.05;
  const rel = new THREE.Vector3(), names = { ago: new Set(), ant: new Set(), lig: new Set() };
  for (const k of ['skeleton', 'joints', 'muscles']) for (const p of bySystem[k]) {
    if (!p.meshes.length || p.side === 'R') continue;
    if (!p._mc) p._mc = partBox(p).getCenter(new THREE.Vector3());
    rel.copy(p._mc).sub(J);
    const t = rel.dot(dir), r = rel.addScaledVector(dir, -t).length();
    // what swings: the limb itself (bones rigidly, soft parts from the joint outward), plus the muscles and ligaments that
    // span from the body onto the limb, which follow only where they lie against it and stretch in between
    const mine = skinZone(p) === d0.zone;
    const spans = !mine && p.side !== 'R' && (k === 'muscles' ? !!d0.span && d0.span.test(p.name) : k === 'joints' && p._mc.distanceTo(J) < 0.09);
    const inLimb = k === 'skeleton' ? mine && (t > 0.02 || /Patella/.test(p.name)) && !PROX.test(p.name) : mine || spans;
    if (spans) mv.span.add(p);
    if (inLimb) mv.limb.add(p);
    if (p.side !== 'L') continue;
    if (k === 'muscles' && inLimb && !/bursa|sheath/i.test(p.name)) { const role = d0.ago.test(p.name) ? 'ago' : d0.ant.test(p.name) ? 'ant' : ''; if (role) { mv.role.set(p, role); names[role].add(p.name); } }
    if (k === 'joints' && d0.lig.test(p.name) && p._mc.distanceTo(J) < 0.13) { mv.role.set(p, 'lig'); names.lig.add(p.name); }
  }
  mv.names = names; state.move = mv; document.body.classList.add('moving');
  if (state.peel < 2 || state.peel > 3) setPeel(2);
  moveUI(key);
  document.querySelectorAll('#mvJoints button').forEach(b => b.classList.toggle('on', b.dataset.k === key));
  flyTo(J.clone().addScaledVector(dir, len * (d0.root ? 0.5 : 0.25)), d0.cam * (camera.aspect < 1 ? 1.5 : 1), new THREE.Vector3(...d0.view), 900);
  setMoveT(0); layoutChanged(); apply();
}
function moveUI(key) {
  $('mvPlay').textContent = 'Play';
  document.querySelectorAll('#mvJoints button').forEach(b => b.classList.toggle('on', b.dataset.k === key));
}
// the eye: the ball turns in its socket, pulled by six small muscles that are fixed at the back of the socket
function startEye(key, d0, mv) {
  const byName = n => [...bySystem.nervous, ...bySystem.muscles].find(p => p.side === 'L' && p.name === n && p.meshes.length);
  const sclera = byName('Sclera'), cornea = byName('Cornea');
  if (!sclera) return;
  const J = partBox(sclera).getCenter(new THREE.Vector3());
  const fwd = cornea ? partBox(cornea).getCenter(new THREE.Vector3()).sub(J).normalize() : new THREE.Vector3(0, 0, 1);
  const R = partBox(sclera).getSize(new THREE.Vector3()).x / 2;
  mv.unit = new Set(); mv.eye = true; mv.t = 0.5;
  const names = { ago: new Set(), ant: new Set(), lig: new Set() };
  for (const k of ['nervous', 'muscles']) for (const p of bySystem[k]) {
    if (p.side !== 'L' || !p.meshes.length || !EYE_PARTS.test(p.name)) continue;
    mv.unit.add(p);
    if (!/Trochlea/.test(p.name)) mv.limb.add(p);
    const role = k === 'muscles' && !/Trochlea/.test(p.name) && (d0.ago.test(p.name) ? 'ago' : d0.ant.test(p.name) ? 'ant' : '');
    if (role) { mv.role.set(p, role); names[role].add(p.name); }
  }
  BEND.uJ.value.copy(J); BEND.uDir.value.copy(fwd); BEND.uRad.value = R * 1.12; BEND.uBulge.value = 0;
  BEND.uAxis.value.copy(d0.eye === 'h' ? new THREE.Vector3(0, Math.sign(J.x) || 1, 0) : new THREE.Vector3(-1, 0, 0));
  mv.names = names; state.move = mv; document.body.classList.add('moving');
  moveUI(key);
  flyTo(J.clone().addScaledVector(fwd, -R * 0.9), d0.cam * (camera.aspect < 1 ? 1.5 : 1), new THREE.Vector3(Math.sign(J.x) * 1.0, 0.45, 0.5), 900);
  setMoveT(0.5); layoutChanged(); apply();
}
function setMoveT(t, fromPlay) {
  const mv = state.move; if (!mv) return;
  if (Math.abs(t - mv.t) > 1e-4) mv.dir = t > mv.t ? 1 : -1;
  mv.t = t;
  BEND.uAng.value = mv.eye ? (t * 2 - 1) * mv.d.max : t * mv.d.max; BEND.uBulge.value = mv.eye ? 0.0006 : 0.012 * t;
  $('mvAng').value = Math.round(t * 100);
  // whoever is shortening is doing the work (red); the opposite group is letting go (blue)
  for (const m of mv.mats.values()) {
    const r = m.userData.role; if (!r) continue;
    const working = (r === 'ago') === (mv.dir > 0);
    m.color.copy(m.userData.c0).lerp(r === 'lig' ? ROLE_COL.lig : working ? ROLE_COL.work : ROLE_COL.rest, r === 'lig' ? 0.8 : working ? 0.55 : 0.75);
    if (m.userData.pull) m.userData.pull.value = working ? 1.5 : -0.5;      // bands run toward the middle of a pulling muscle, and drift outward on one letting go
  }
  const short = x => x.replace(/ \(.*\)$/, '').replace(/ muscle$/, '').replace(/^(long|short|medial|lateral|anterior|posterior|superficial|deep) (head|part|belly) of /i, '').replace(/^(\w)/, c => c.toLowerCase());
  const list = set => { const a = [...new Set([...set].map(short))]; return a.length ? a.slice(0, 2).join(', ') + (a.length > 2 ? ` +${a.length - 2}` : '') : 'none'; }, fwd = mv.dir > 0, n = mv.names;
  $('mvTitle').textContent = fwd ? mv.d.bend : mv.d.back;
  $('mvWork').textContent = list(fwd ? n.ago : n.ant); $('mvRest').textContent = list(fwd ? n.ant : n.ago);
  $('mvLig').textContent = list(n.lig); $('mvLigRow').style.display = n.lig.size ? '' : 'none';
  shadowDirty(); invalidate();
}
function exitMove() {
  if (!state.move) return;
  state.move = null; document.body.classList.remove('moving'); BEND.uAng.value = 0; BEND.uBulge.value = 0; BEND.uRad.value = 0;
  $('mvlab').classList.add('hidden'); layoutChanged(); apply(); homeView();
}

// ---------------------------------------------------------------- microscope levels
const microUI = {
  fade(on) { $('fade').classList.toggle('on', on); },
  level(path, i, part) {
    document.body.classList.add('micro');
    const lv = path[i];
    $('mTitle').textContent = lv.title;
    $('mScale').textContent = lv.scale;
    $('mFrom').textContent = part.name + (part.side ? ` (${SIDE[part.side]})` : '');
    $('mChips').replaceChildren(...path.map((l, k) => {
      const b = Object.assign(document.createElement('button'), { textContent: l.title, className: k === i ? 'on' : '' });
      b.addEventListener('click', () => micro.go(k));
      return b;
    }));
    microUI.intro = lv.intro + (i < path.length - 1 ? ' Zoom in to go deeper.' : ' This is as deep as this view goes for now.');
    microUI.info(null);
    resize();
  },
  info(info) {
    $('mName').textContent = info ? info.name : '';
    $('mText').textContent = info ? info.text : microUI.intro;
  },
  closed() { document.body.classList.remove('micro'); controls.enabled = true; resize(); },
};
micro = new Micro({ renderer, canvas, OrbitControls, ui: microUI, env: envTex });
function goDeeper(p) {
  const k = kindFor(p);
  if (!k) return;
  controls.enabled = false; fly = null;
  micro.open(p, k);
}

// ---------------------------------------------------------------- UI
function syncSystemsUI() {
  for (const s of SYSTEMS) { const cb = document.querySelector(`#sysList input[data-k="${s.key}"]`); if (cb) cb.checked = s.on; }
}
function togglePanel(id) {
  for (const k of ['systems', 'search', 'cut', 'mlab', 'olab', 'blab']) $(k).classList.toggle('hidden', k !== id || !$(k).classList.contains('hidden'));
  if (['cut', 'mlab', 'olab', 'blab'].includes(id) && !$(id).classList.contains('hidden')) $('sheet').classList.add('hidden');
  layoutChanged();
}
function buildUI() {
  // layer ticks
  $('ticks').replaceChildren(...LAYERS.map((l, i) => Object.assign(document.createElement('span'), { textContent: TICKS[i] })));
  $('peelRange').max = LAST * 100;
  $('peelRange').addEventListener('input', e => setPeel(e.target.value / 100, true));
  const peelMin = on => {
    document.body.classList.toggle('peelmin', on);
    $('peelToggle').textContent = on ? 'Show layers' : 'Hide';
    $('peelToggle').setAttribute('aria-expanded', String(!on));
    try { localStorage.setItem('peelmin', on ? '1' : ''); } catch (e) { /* storage can be unavailable */ }
    layoutChanged();
  };
  $('peelToggle').addEventListener('click', () => peelMin(!document.body.classList.contains('peelmin')));
  try { if (localStorage.getItem('peelmin')) peelMin(true); } catch (e) { /* ignore */ }

  // systems list
  const list = $('sysList');
  for (const s of SYSTEMS) {
    if (s.auto) continue;
    const row = document.createElement('label');
    const left = document.createElement('span');
    left.textContent = s.label;
    const n = Object.assign(document.createElement('span'), { className: 'n', textContent: bySystem[s.key].length + ' parts' });
    left.appendChild(n);
    const cb = Object.assign(document.createElement('input'), { type: 'checkbox', checked: s.on });
    cb.dataset.k = s.key;
    cb.addEventListener('change', async () => {
      s.on = cb.checked;
      if (s.on && loaded[s.key] !== true) { n.textContent = 'loading…'; await loadSystem(s.key); n.textContent = bySystem[s.key].length + ' parts'; }
      apply();
    });
    row.append(left, cb);
    list.appendChild(row);
  }
  $('bShowAll').addEventListener('click', () => {
    for (const p of parts.values()) p.hidden = false; refreshRemoved();
    for (const s of SYSTEMS) if (!s.lazy) s.on = true;
    state.isolate = false; state.xray = false;
    syncSystemsUI(); setPeel(0);
  });

  $('bSystems').addEventListener('click', () => togglePanel('systems'));
  $('bSearch').addEventListener('click', () => { togglePanel('search'); if (!$('search').classList.contains('hidden')) $('q').focus(); });
  $('bCut').addEventListener('click', () => {
    togglePanel('cut');
    if (!$('cut').classList.contains('hidden') && !state.cut) { setCut('z', 0.5); $('cutPos').value = 500; }
  });
  $('bFlow').addEventListener('click', () => setFlow(!state.flow));
  $('bBones').addEventListener('click', () => togglePanel('blab'));
  $('bBonesT').addEventListener('click', () => setBones(!SYS.skeleton.on));
  $('boneRange').addEventListener('input', e => setBoneExplode(e.target.value / 100));
  $('bOrgans').addEventListener('click', () => {
    togglePanel('olab');
    if (!$('olab').classList.contains('hidden')) { initOrgans(); organStatus(); if (state.flow) setFlow(false); if (state.peel !== 5) setPeel(5); }
  });
  $('bSex').addEventListener('click', () => setSex(state.sex === 'f' ? 'm' : 'f'));
  $('oNext').addEventListener('click', () => { const g = groups().find(x => !x.out); if (g) lift(g, true); });
  $('oBack').addEventListener('click', () => { const out = OG.filter(x => x.out); if (out.length) lift(out.reduce((a, b) => (b.slot > a.slot ? b : a)), false); });
  $('oAll').addEventListener('click', () => { organsBack(); homeView(true); });
  const menu = on => { document.body.classList.toggle('menu', on); $('tab').setAttribute('aria-expanded', String(on)); };
  $('tab').addEventListener('click', () => menu(!document.body.classList.contains('menu')));
  $('modes').addEventListener('click', e => { if (e.target.closest('button')) menu(false); });
  canvas.addEventListener('pointerdown', () => menu(false));
  $('bMove').addEventListener('click', () => {
    if (state.move) { exitMove(); return; }
    for (const k of ['cut', 'mlab', 'olab', 'blab', 'systems', 'search', 'sheet']) $(k).classList.add('hidden');
    $('mvlab').classList.remove('hidden'); startMove('elbow');
  });
  document.querySelectorAll('#mvJoints button').forEach(b => b.addEventListener('click', () => startMove(b.dataset.k)));
  $('mvAng').addEventListener('input', e => { if (state.move) { state.move.play = false; $('mvPlay').textContent = 'Play'; setMoveT(e.target.value / 100); } });
  $('mvPlay').addEventListener('click', () => { const mv = state.move; if (!mv) return; mv.play = !mv.play; mv.ph = Math.acos(1 - 2 * mv.t) / 1.3; $('mvPlay').textContent = mv.play ? 'Pause' : 'Play'; });
  $('mvClose').addEventListener('click', exitMove);
  $('bMuscle').addEventListener('click', () => {
    togglePanel('mlab');
    if (!$('mlab').classList.contains('hidden')) { if (state.flow) setFlow(false); if (state.peel < 2 || state.peel > 3) setPeel(2); }
  });
  $('exRange').addEventListener('input', e => setExplode(e.target.value / 100));
  $('actChk').addEventListener('change', e => { state.actions = e.target.checked; $('legend').classList.toggle('hidden', !state.actions); apply(); });
  $('legend').replaceChildren(...LEGEND.map(([n, c]) => { const s = el('span', '', n); s.style.setProperty('--c', '#' + c.toString(16).padStart(6, '0')); return s; }));
  $('bReset').addEventListener('click', () => {
    exitMove(); exitInspect(); select(null); setCut(null); $('cut').classList.add('hidden'); $('mlab').classList.add('hidden'); $('olab').classList.add('hidden');
    $('blab').classList.add('hidden'); organsBack(); $('boneRange').value = 0; setBoneExplode(0); setBones(true);
    if (state.flow) setFlow(false);
    setExplode(0); $('exRange').value = 0; state.actions = false; $('actChk').checked = false; $('legend').classList.add('hidden');
    for (const p of parts.values()) p.hidden = false; refreshRemoved();
    setPeel(0); homeView(true);
  });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { $(b.dataset.close).classList.add('hidden'); layoutChanged(); }));

  // part sheet
  $('bClose').addEventListener('click', () => select(null));
  $('aFocus').addEventListener('click', () => state.sel && focus(state.sel));
  $('aIsolate').addEventListener('click', () => state.sel && inspect(state.sel));
  $('iBack').addEventListener('click', exitInspect);
  $('iWork').addEventListener('click', () => setWork(!state.work));
  $('iRemove').addEventListener('click', () => state.sel && removeUnit(state.sel));
  $('iDeep').addEventListener('click', () => state.sel && goDeeper(state.sel));
  $('cutT').addEventListener('input', e => setCutT(e.target.value / 100));
  $('bBack').addEventListener('click', putAllBack);
  $('aXray').addEventListener('click', () => { state.xray = !state.xray; if (state.xray) state.isolate = false; refreshSheetButtons(); apply(); });
  $('aDeeper').addEventListener('click', () => state.sel && goDeeper(state.sel));
  $('mBack').addEventListener('click', () => micro.go(-1));
  $('aHide').addEventListener('click', () => state.sel && removeUnit(state.sel));
  $('aMore').addEventListener('click', () => { const mini = $('sheet').classList.toggle('mini'); $('aMore').textContent = mini ? 'More' : 'Less'; layoutChanged(); });
  $('bRemove').addEventListener('click', () => setRm(!state.rm));
  $('aSay').addEventListener('click', () => { if (speaking === $('aSay')) hush(); else say($('pName').textContent + '. ' + $('pDef').textContent, $('aSay')); });
  $('mSay').addEventListener('click', () => { if (speaking === $('mSay')) hush(); else say(($('mName').textContent || $('mTitle').textContent) + '. ' + $('mText').textContent, $('mSay')); });
  $('mBack').addEventListener('click', hush);
  const autoSay = on => { state.autoSay = on; $('bSpeak').classList.toggle('on', on); try { localStorage.setItem('autoSay', on ? '1' : ''); } catch (e) { /* storage can be unavailable */ } if (!on) hush(); };
  $('bSpeak').addEventListener('click', () => autoSay(!state.autoSay));
  try { if (localStorage.getItem('autoSay')) autoSay(true); } catch (e) { /* ignore */ }
  if (canSpeak) try { speechSynthesis.getVoices(); } catch (e) { /* voices load in the background */ }
  $('rmUndo').addEventListener('click', undoRemove);
  $('rmAll').addEventListener('click', putAllBack);
  $('rmDone').addEventListener('click', () => setRm(false));

  // cut
  let axis = 'z';
  document.querySelectorAll('#cutAxes button').forEach(b => b.addEventListener('click', () => {
    axis = b.dataset.axis;
    document.querySelectorAll('#cutAxes button').forEach(x => x.classList.toggle('on', x === b));
    setCut(axis, $('cutPos').value / 1000);
  }));
  $('cutPos').addEventListener('input', e => setCut(axis, e.target.value / 1000));
  $('cutOff').addEventListener('click', () => { setCut(null); $('cut').classList.add('hidden'); layoutChanged(); });

  // search
  const q = $('q'), res = $('results');
  const run = () => {
    const t = q.value.trim().toLowerCase();
    res.replaceChildren();
    if (t.length < 2) return;
    const words = t.split(/\s+/);
    const out = [];
    for (const p of parts.values()) {
      const n = p.name.toLowerCase();
      if (!words.every(w => n.includes(w))) continue;
      out.push([n.startsWith(t) ? 0 : 1, n.length, p]);
      if (out.length > 400) break;
    }
    out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (!out.length) { res.appendChild(Object.assign(document.createElement('div'), { className: 'none', textContent: 'Nothing by that name.' })); return; }
    for (const [, , p] of out.slice(0, 40)) {
      const d = document.createElement('div');
      d.textContent = p.name + (p.side ? ` (${SIDE[p.side]})` : '');
      d.appendChild(Object.assign(document.createElement('small'), { textContent: SYS[p.sys].label }));
      d.addEventListener('click', () => { $('search').classList.add('hidden'); q.blur(); reveal(p); });
      res.appendChild(d);
    }
  };
  q.addEventListener('input', run);
}
function refreshSheetButtons() {
  $('aIsolate').classList.toggle('on', state.isolate);
  $('aXray').classList.toggle('on', state.xray);
}

// hooks for automated checks
window.__app = { reveal, setRm, removeUnit, undoRemove, pick, FS, shapeAll, holeStats, setWork, WORK, startMove, setMoveT, exitMove, BEND, inspect, removeUnit, exitInspect, setCutT, THREE, openPlane, setSex, soloOf, setBoneExplode, OG, lift, initOrgans, setBones, flow, setFlow, trace, setExplode, bySystem, micro, goDeeper, kindFor, state, parts, SYS, setPeel, setCut, select, reveal, focus, homeView, apply, pick, camera, controls, renderer, loaded,
  stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, parts: parts.size }) };

const start = d => boot(d || {}).catch(e => { console.error(e); setLoad('Could not load: ' + e.message, 0); });
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ peel: state.peel, sel: state.sel ? state.sel.id : null }));
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
