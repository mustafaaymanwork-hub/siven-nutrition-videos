// SIVEN · PRE-ALPHA — 3D stage (real GLB tubs, droplets) + lightning / energy canvas.
// Every frame is a pure function of timeline time t (seconds), drawn in the hf-seek listener.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 1080, H = 1920, TAU = Math.PI * 2;

// ───────────────────────── timing ─────────────────────────
// Bolt targets are screen pixels; the dose numbers in compositions/doses.html sit on them.
const RED = '#ff2238', BLUE = '#3d8bff';
const STRIKES = [
  { t: 3.6,   kick: -1, bolts: [{ from: [170, -80], to: [300, 800], color: RED, seed: 11 }] },
  { t: 6.1,   kick:  1, bolts: [{ from: [910, -80], to: [780, 800], color: BLUE, seed: 23 }] },
  { t: 8.6,   kick: 0.6, bolts: [
      { from: [40, -80],   to: [330, 1200], color: RED,  seed: 37 },
      { from: [1040, -80], to: [750, 1200], color: BLUE, seed: 41 }] },
  { t: 24.25, kick: 0.3, bolts: [
      { from: [80, -80],   to: [470, 380], color: RED,  seed: 53 },
      { from: [1000, -80], to: [610, 380], color: BLUE, seed: 59 }] },
];

// ───────────────────────── helpers ─────────────────────────
const E = {
  lin: (x) => x,
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3),
  in: (x) => x * x * x,
  outExpo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  ioExpo: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2),
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;

function track(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1, e] = keys[i];
      if (t <= t1) { const [t0, v0] = keys[i - 1]; return v0 + (v1 - v0) * E[e || 'io']((t - t0) / (t1 - t0)); }
    }
    return keys[keys.length - 1][1];
  };
}
function colorTrack(keys) { // [t, hex] — linear blend between neighbours
  const cs = keys.map(([t, h]) => [t, new THREE.Color(h)]);
  const out = new THREE.Color();
  return (t) => {
    if (t <= cs[0][0]) return out.copy(cs[0][1]);
    for (let i = 1; i < cs.length; i++) if (t <= cs[i][0]) {
      const u = (t - cs[i - 1][0]) / (cs[i][0] - cs[i - 1][0]);
      return out.copy(cs[i - 1][1]).lerp(cs[i][1], u);
    }
    return out.copy(cs[cs.length - 1][1]);
  };
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────── tub choreography (screen px) ─────────────────────────
const hero = {
  // opening: the tub waits in the dark at centre, turns slowly to face camera while the light finds it
  px: track([[0, 540], [3.3, 540], [3.6, 805], [5.8, 805], [6.1, 275], [8.3, 275], [8.6, 540], [23.5, 540], [24.4, 730, 'outExpo']]),
  py: track([[0, 905], [2.9, 880, 'out'], [3.3, 880], [3.6, 860], [8.3, 860], [8.6, 700], [11.1, 700],
             [11.6, 800], [13.7, 800], [14.25, 950, 'outExpo'], [23.5, 950], [24.4, 880, 'outExpo']]),
  h:  track([[0, 660], [2.9, 740, 'out'], [3.0, 772, 'outExpo'], [3.3, 760], [3.6, 640], [8.3, 640], [8.6, 560], [11.1, 560], [11.6, 600], [13.7, 600],
             [14.25, 860, 'outExpo'], [23.5, 860], [24.4, 520, 'outExpo']]),
  ry: track([[0, -1.25], [2.9, -0.06, 'out'], [3.3, 0], [3.6, -0.3], [5.8, -0.3], [6.1, 0.3], [8.3, 0.3],
             [8.6, 0], [11.6, 0], [12.3, TAU], [14.0, TAU], [14.25, TAU + 0.5, 'outExpo'], [18.7, TAU - 0.3],
             [19.3, 2 * TAU + 0.5, 'ioExpo'], [23.5, 2 * TAU - 0.25], [24.4, 2 * TAU - 0.35, 'outExpo']]),
  rx: track([[0, 0.12], [2.9, 0.08, 'out']]),
};
// opening light-up: rims first (silhouette), then key + environment fill; a power surge at 2.92
const rimI = track([[0, 0], [0.25, 0], [1.6, 4.2, 'out'], [2.85, 4.6], [2.95, 10, 'outExpo'], [3.6, 5, 'out']]);
const keyI = track([[0, 0], [0.9, 0], [2.6, 1.5], [2.95, 2.4, 'outExpo'], [3.5, 1.7, 'out']]);
const envI = track([[0, 0.03], [1.0, 0.03], [2.7, 0.34], [3.3, 0.38]]);
const SURGE = 2.92;
const left = { // the Blood tub returning for the end card
  px: track([[23.5, -380], [24.4, 350, 'outExpo']]),
  py: track([[23.5, 880]]),
  h:  track([[23.5, 520]]),
  ry: track([[23.5, -1.4], [24.4, 0.35, 'outExpo']]),
};
const rimL = colorTrack([[0, '#ff1a2a'], [13.9, '#ff1a2a'], [14.3, '#ff2a0a'], [18.99, '#ff2a0a'], [19.0, '#ffa000'], [23.4, '#ffa000'], [23.6, '#ff1a2a']]);
const rimR = colorTrack([[0, '#ff1a2a'], [13.9, '#ff1a2a'], [14.3, '#b0000e'], [18.99, '#b0000e'], [19.0, '#ffd060'], [28, '#ffc040']]);

function strikeAge(s, t) { return t - s.t; }
function flash(age) {
  if (age < 0) return 0;
  const env = age < 0.04 ? 1 : Math.exp(-(age - 0.04) * 8);
  const flick = [1, 0.35, 1, 0.5, 0.85, 0.3, 0.6, 0.4][Math.floor(age * 30)] ?? 0.45;
  return env * flick;
}

// ───────────────────────── renderer / scene ─────────────────────────
const canvas = document.getElementById('stage3d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
const DPR = Math.min(2, window.devicePixelRatio || 1);
renderer.setPixelRatio(DPR);
renderer.setSize(W, H, false);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const D = 10, FOV = 28;
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 100);
camera.position.set(0, 0, D);
const visH = 2 * D * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const visW = visH * (W / H);
const toX = (px) => ((px - W / 2) / W) * visW;
const toY = (py) => ((H / 2 - py) / H) * visH;
const toS = (h) => (h / H) * visH;

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.38;

const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-2.5, 3, 5); scene.add(key);
const rimLeft = new THREE.DirectionalLight(0xff1a2a, 5); rimLeft.position.set(-5, 1.5, -3); scene.add(rimLeft);
const rimRight = new THREE.DirectionalLight(0xff1a2a, 5); rimRight.position.set(5, 1, -3); scene.add(rimRight);
const under = new THREE.DirectionalLight(0x400008, 0.8); under.position.set(0, -4, 3); scene.add(under);
// a white light that glides across the label during the reveal
const sweep = new THREE.PointLight(0xffffff, 0, 0, 2); scene.add(sweep);

const boltLights = [];
STRIKES.forEach((s) => s.bolts.forEach((b) => {
  const L = new THREE.PointLight(b.color, 0, 0, 1.6);
  L.position.set(toX(b.to[0]), toY(b.to[1]), 1.6);
  scene.add(L); boltLights.push({ L, s });
}));

// ───────────────────────── tubs ─────────────────────────
function prepTub(gltf) {
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
  const unit = new THREE.Group(); unit.add(model); unit.scale.setScalar(1 / size.y);
  const outer = new THREE.Group(); outer.add(unit);
  model.traverse((o) => { if (o.isMesh) { o.material.envMapIntensity = 1.0; } });
  return { outer, radius: size.x / 2 / size.y };
}

// ───────────────────────── liquid ─────────────────────────
const liquidRed = new THREE.MeshPhysicalMaterial({ color: 0xd0001c, roughness: 0.2, metalness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.06, emissive: 0x3a0006, envMapIntensity: 0.9 });
const liquidGold = new THREE.MeshPhysicalMaterial({ color: 0xf0a010, roughness: 0.16, metalness: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.05, emissive: 0x2a1500, envMapIntensity: 0.8 });
const liquidCream = new THREE.MeshPhysicalMaterial({ color: 0xf1e7d2, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });

let R_TUB = 0.36;

// ───────────────────────── droplets ─────────────────────────
const sphere = new THREE.SphereGeometry(1, 20, 14);
function makeBurst({ mat, count, seed, t0, life, speed, drag, grav, size, spawn, parent, bias }) {
  const mesh = new THREE.InstancedMesh(sphere, mat, count); mesh.frustumCulled = false;
  parent.add(mesh);
  const rng = mulberry32(seed), parts = [];
  for (let i = 0; i < count; i++) {
    const p0 = new THREE.Vector3(), dir = new THREE.Vector3();
    spawn(rng, p0, dir);
    if (bias) dir.add(bias).normalize();
    parts.push({ p0, dir, v: lerp(speed[0], speed[1], rng()), s: lerp(size[0], size[1], Math.pow(rng(), 2)), d: rng() * 0.12, st: 0.7 + rng() * 0.6 });
  }
  return { mesh, parts, t0, life, drag, grav };
}
const _m = new THREE.Matrix4(), _pos = new THREE.Vector3(), _quat = new THREE.Quaternion(), _scl = new THREE.Vector3(), _vel = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1);
function updateBurst(b, t) {
  const age0 = t - b.t0;
  b.mesh.visible = age0 > -0.01 && age0 < b.life + 0.2;
  if (!b.mesh.visible) return;
  b.parts.forEach((p, i) => {
    const a = age0 - p.d;
    if (a <= 0) { _m.makeScale(0, 0, 0); b.mesh.setMatrixAt(i, _m); return; }
    const k = b.drag, travel = (p.v * (1 - Math.exp(-k * a))) / k;
    _pos.copy(p.p0).addScaledVector(p.dir, travel); _pos.y -= 0.5 * b.grav * a * a;
    const sp = p.v * Math.exp(-k * a);
    _vel.copy(p.dir).multiplyScalar(sp); _vel.y -= b.grav * a;
    const stretch = 1 + Math.min(2.2, _vel.length() * 0.35) * p.st;
    _quat.setFromUnitVectors(_Z, _vel.lengthSq() > 1e-8 ? _vel.normalize() : _Z);
    const grow = Math.min(1, a * 14), fade = 1 - smooth(b.life - 0.6, b.life, a);
    const s = p.s * grow * fade;
    _scl.set(s, s, s * stretch);
    _m.compose(_pos, _quat, _scl); b.mesh.setMatrixAt(i, _m);
  });
  b.mesh.instanceMatrix.needsUpdate = true;
}

const fxHero = new THREE.Group(); scene.add(fxHero);
const bursts = [];
function buildBursts() {
  const blast = (r, p, d) => { p.set((r() - 0.5) * 0.3, (r() - 0.5) * 0.5, -0.15 - r() * 0.2);
    const a = r() * TAU, e = (r() - 0.5) * 2.2; d.set(Math.cos(a), Math.sin(a) * 1.25, 0.35 + r() * 0.9 + e * 0.1).normalize(); };
  bursts.push(makeBurst({ mat: liquidRed, count: 260, seed: 202, t0: 14.15, life: 4.9, speed: [1.6, 5.6], drag: 2.4, grav: 0.12, size: [0.004, 0.024], parent: fxHero, spawn: blast }));
  bursts.push(makeBurst({ mat: liquidGold, count: 200, seed: 303, t0: 19.05, life: 4.6, speed: [1.6, 5.4], drag: 2.4, grav: 0.12, size: [0.004, 0.022], parent: fxHero, spawn: blast }));
  bursts.push(makeBurst({ mat: liquidCream, count: 110, seed: 404, t0: 19.1, life: 4.5, speed: [1.2, 4.6], drag: 2.4, grav: 0.1, size: [0.004, 0.02], parent: fxHero, spawn: blast }));
}

// ───────────────────────── lightning canvas ─────────────────────────
const bc = document.getElementById('bolts');
bc.width = W * DPR; bc.height = H * DPR;
const ctx = bc.getContext('2d');
function displace(rng, pts, disp, depth) {
  for (let d = 0; d < depth; d++) {
    const np = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      const off = (rng() - 0.5) * disp;
      np.push([(ax + bx) / 2 + (-dy / len) * off, (ay + by) / 2 + (dx / len) * off], pts[i]);
    }
    pts = np; disp *= 0.56;
  }
  return pts;
}
function buildBolt(b) {
  const rng = mulberry32(b.seed);
  const [x0, y0] = b.from, [x1, y1] = b.to, L = Math.hypot(x1 - x0, y1 - y0);
  const main = displace(rng, [[x0, y0], [x1, y1]], L * 0.3, 8);
  const branches = [];
  for (let k = 0; k < 6; k++) {
    const i = Math.floor(lerp(0.15, 0.8, rng()) * (main.length - 1));
    const [sx, sy] = main[i], [nx, ny] = main[Math.min(main.length - 1, i + 8)];
    const ang = Math.atan2(ny - sy, nx - sx) + (rng() < 0.5 ? -1 : 1) * lerp(0.35, 0.9, rng());
    const bl = L * lerp(0.12, 0.32, rng());
    branches.push({ pts: displace(rng, [[sx, sy], [sx + Math.cos(ang) * bl, sy + Math.sin(ang) * bl]], bl * 0.35, 6), at: i / (main.length - 1) });
  }
  const sparks = [];
  for (let k = 0; k < 46; k++) {
    const a = -Math.PI / 2 + (rng() - 0.5) * 2.6;
    sparks.push({ vx: Math.cos(a) * lerp(300, 1500, rng()), vy: Math.sin(a) * lerp(300, 1500, rng()), life: lerp(0.3, 0.85, rng()), w: lerp(1.5, 4, rng()) });
  }
  return { ...b, main, branches, sparks };
}
const BOLTS = STRIKES.map((s) => ({ s, bolts: s.bolts.map(buildBolt) }));

function strokePath(pts, upto) {
  const n = Math.max(2, Math.floor(pts.length * upto));
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}
function rgba(hex, a) { const c = new THREE.Color(hex); return `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${Math.max(0, Math.min(1, a))})`; }

function drawBolts(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, bc.width, bc.height);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const { s, bolts } of BOLTS) {
    const age = t - s.t;
    if (age < -0.1 || age > 0.95) continue;
    const I = flash(age);
    // whole-frame flash
    if (age >= 0 && age < 0.5) {
      ctx.fillStyle = rgba(bolts[0].color, 0.2 * I); ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(255,255,255,${0.14 * I})`; ctx.fillRect(0, 0, W, H);
    }
    for (const b of bolts) {
      if (age < 0) { // stepped leader
        const f = (age + 0.1) / 0.1;
        ctx.shadowBlur = 0; ctx.strokeStyle = rgba(b.color, 0.45); ctx.lineWidth = 3; strokePath(b.main, f * 0.95);
        continue;
      }
      if (age < 0.5) {
        const layers = [[40, rgba(b.color, 0.14 * I), 0], [16, rgba(b.color, 0.42 * I), 34], [5, `rgba(255,255,255,${0.95 * I})`, 12]];
        for (const [w, c, blur] of layers) {
          ctx.shadowBlur = blur; ctx.shadowColor = b.color; ctx.strokeStyle = c; ctx.lineWidth = w;
          strokePath(b.main, 1);
          ctx.lineWidth = w * 0.45; for (const br of b.branches) strokePath(br.pts, 1);
        }
        // impact bloom
        const [x, y] = b.to, R = 300 * (0.55 + I);
        const g = ctx.createRadialGradient(x, y, 0, x, y, R);
        g.addColorStop(0, `rgba(255,255,255,${0.9 * I})`); g.addColorStop(0.18, rgba(b.color, 0.6 * I)); g.addColorStop(1, rgba(b.color, 0));
        ctx.shadowBlur = 0; ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
      }
      // sparks
      ctx.shadowBlur = 0;
      for (const sp of b.sparks) {
        if (age > sp.life) continue;
        const k = 1 - age / sp.life;
        const x = b.to[0] + sp.vx * age, y = b.to[1] + sp.vy * age + 1300 * age * age;
        const vx = sp.vx, vy = sp.vy + 2600 * age, sc = 0.022;
        ctx.strokeStyle = age < 0.12 ? `rgba(255,255,255,${k})` : rgba(b.color, k);
        ctx.lineWidth = sp.w * k;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - vx * sc, y - vy * sc); ctx.stroke();
      }
    }
  }
}

// ───────────────────────── opening energy: embers, crackle arcs on the tub, power surge ─────────────────────────
const EMBERS = (() => {
  const rng = mulberry32(777), out = [];
  for (let i = 0; i < 90; i++) {
    out.push({ x: rng() * W, y: 420 + rng() * 1500, v: lerp(35, 150, rng()), sw: lerp(8, 42, rng()), f: lerp(0.6, 2.2, rng()), ph: rng() * TAU,
      r: lerp(1.4, 4.2, Math.pow(rng(), 2)), hot: rng(), tw: lerp(5, 11, rng()), push: lerp(160, 620, rng()) });
  }
  return out;
})();
function drawEmbers(t, cx, cy) {
  const vis = smooth(0.15, 1.3, t) * (1 - smooth(3.25, 3.9, t));
  if (vis <= 0) return;
  ctx.shadowBlur = 0;
  const sa = Math.max(0, t - SURGE), boom = sa > 0 ? 1 - Math.exp(-4.5 * sa) : 0;
  for (const e of EMBERS) {
    let x = e.x + Math.sin(e.ph + t * e.f) * e.sw, y = e.y - e.v * t;
    if (boom > 0) { const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1; x += (dx / L) * e.push * boom; y += (dy / L) * e.push * boom; }
    const tw = 0.55 + 0.45 * Math.sin(e.ph * 3 + t * e.tw);
    const a = vis * tw * (0.35 + 0.65 * e.hot) * (1 + 1.2 * boom * Math.exp(-2 * sa));
    const R = e.r * 4;
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    const core = e.hot > 0.82 ? '255,235,215' : e.hot > 0.4 ? '255,90,70' : '255,40,60';
    g.addColorStop(0, `rgba(${core},${Math.min(1, a)})`); g.addColorStop(0.25, `rgba(255,40,60,${Math.min(1, a * 0.55)})`); g.addColorStop(1, 'rgba(255,20,40,0)');
    ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
  }
}
function drawCrackle(t, cx, cy, hh, hw) {
  if (t < 1.05 || t > SURGE + 0.05) return;
  const ramp = smooth(1.05, 2.75, t);
  const bucket = Math.floor(t * 18);
  const n = 1 + Math.floor(ramp * 5);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let j = 0; j < n; j++) {
    const rng = mulberry32(5000 + bucket * 31 + j * 7);
    if (rng() > 0.35 + 0.65 * ramp) continue;
    const side = rng() < 0.5 ? -1 : 1;
    const color = (bucket + j) % 2 ? RED : BLUE;
    const y0 = cy + lerp(-0.44, 0.4, rng()) * hh, len = lerp(90, 260, rng()) * (0.6 + 0.6 * ramp);
    const y1 = y0 + (rng() < 0.5 ? -1 : 1) * len;
    const xe = cx + side * hw * 1.0;
    const bulge = side * lerp(25, 95, rng());
    let pts = [[xe, y0], [xe + bulge, (y0 + y1) / 2], [xe + side * lerp(-8, 30, rng()), y1]];
    pts = displace(rng, pts, len * 0.32, 5);
    const I = (0.55 + 0.45 * rng()) * (0.5 + 0.5 * ramp);
    const layers = [[18, rgba(color, 0.16 * I), 0], [7, rgba(color, 0.55 * I), 22], [2.2, `rgba(255,255,255,${0.95 * I})`, 8]];
    for (const [w, c, blur] of layers) { ctx.shadowBlur = blur; ctx.shadowColor = color; ctx.strokeStyle = c; ctx.lineWidth = w; strokePath(pts, 1); }
    // contact glow where the arc touches the tub
    ctx.shadowBlur = 0;
    const g = ctx.createRadialGradient(xe, y0, 0, xe, y0, 70);
    g.addColorStop(0, rgba('#ffffff', 0.5 * I)); g.addColorStop(0.3, rgba(color, 0.35 * I)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(xe - 70, y0 - 70, 140, 140);
  }
}
function drawSurge(t, cx, cy, hh, hw) {
  const a = t - SURGE;
  if (a < 0 || a > 0.9) return;
  ctx.shadowBlur = 0;
  // soft bloom around the tub
  const I = Math.exp(-a * 5);
  const R = 620 + 300 * a;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, `rgba(255,255,255,${0.32 * I})`); g.addColorStop(0.35, `rgba(255,34,56,${0.3 * I})`); g.addColorStop(1, 'rgba(255,34,56,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  // shockwave ring on the floor plane under the tub
  const by = cy + hh * 0.5, u = E.outExpo(Math.min(1, a / 0.8));
  const rx = 120 + 880 * u, ry = rx * 0.2, fade = 1 - smooth(0.15, 0.9, a);
  for (const [w, c] of [[26, `rgba(255,34,56,${0.22 * fade})`], [9, `rgba(255,70,90,${0.6 * fade})`], [2.5, `rgba(255,255,255,${0.95 * fade})`]]) {
    ctx.lineWidth = w * (1 - 0.6 * u); ctx.strokeStyle = c;
    // front half passes in front of the tub; the back half is hidden behind it
    ctx.beginPath(); ctx.ellipse(cx, by, rx, ry, 0, 0, Math.PI); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(cx - hw * 1.02, cy - hh * 0.5, hw * 2.04, hh * 1.0); ctx.clip('evenodd');
    ctx.beginPath(); ctx.ellipse(cx, by, rx, ry, 0, Math.PI, TAU); ctx.stroke(); ctx.restore();
  }
}

// ───────────────────────── frame ─────────────────────────
let tubA = null, tubB = null, lastT = 0;
function place(obj, px, py, h, ry, rx, rz) {
  obj.position.set(toX(px), toY(py), 0);
  obj.scale.setScalar(toS(h));
  obj.rotation.set(rx || 0, ry || 0, rz || 0);
}
function renderAt(t) {
  lastT = t;
  if (!tubA) return;
  // strike kicks
  let kz = 0, kx = 0;
  for (const s of STRIKES) { const a = t - s.t; if (a > 0 && a < 1.2) { kz += s.kick * 0.13 * Math.exp(-6 * a) * Math.sin(20 * a); kx += 16 * Math.exp(-9 * a) * Math.sin(46 * a); } }
  const endDrift = 1 + 0.035 * smooth(24.4, 28, t);
  const hpx = hero.px(t) + kx, hpy = hero.py(t), hh = hero.h(t) * endDrift;

  const aOn = t < 19.0 || t >= 23.5;
  tubA.outer.visible = aOn; tubB.outer.visible = t >= 19.0;
  if (t < 19.0) place(tubA.outer, hpx, hpy, hh, hero.ry(t), hero.rx(t), kz);
  else if (t >= 23.5) place(tubA.outer, left.px(t), left.py(t), left.h(t) * endDrift, left.ry(t), 0.1, 0);
  if (t >= 19.0) place(tubB.outer, hpx, hpy, hh, hero.ry(t), hero.rx(t), kz);

  fxHero.position.set(toX(hero.px(t)), toY(hpy), 0); fxHero.scale.setScalar(toS(hh));

  rimLeft.color.copy(rimL(t)); rimRight.color.copy(rimR(t));
  rimLeft.intensity = rimRight.intensity = rimI(t);
  key.intensity = keyI(t);
  scene.environmentIntensity = envI(t);
  { const u = clamp01((t - 1.25) / 1.4); sweep.intensity = 34 * Math.sin(Math.PI * u);
    sweep.position.set(toX(lerp(170, 910, E.io(u))), toY(760), 2.0); }
  scene.environmentRotation.y = t * 0.22;
  for (const { L, s } of boltLights) L.intensity = 90 * flash(t - s.t);
  for (const b of bursts) updateBurst(b, t);
  renderer.render(scene, camera);
  drawBolts(t);
  if (t < 4) {
    const hw = R_TUB * hh;
    drawEmbers(t, hpx, hpy);
    drawCrackle(t, hpx, hpy, hh, hw);
    drawSurge(t, hpx, hpy, hh, hw);
  }
}
window.addEventListener('hf-seek', (e) => renderAt(e.detail.time));

const loader = new GLTFLoader();
Promise.all([loader.loadAsync('assets/models/prealpha-blood.glb'), loader.loadAsync('assets/models/prealpha-binacolada.glb')])
  .then(([a, b]) => {
    tubA = prepTub(a); tubB = prepTub(b);
    R_TUB = tubA.radius;
    scene.add(tubA.outer, tubB.outer);
    buildBursts();
    renderer.compile(scene, camera);
    renderAt(lastT);
    window.__stageReady && window.__stageReady();
  })
  .catch((err) => { console.error('stage build failed', err); window.__stageReady && window.__stageReady(); });
