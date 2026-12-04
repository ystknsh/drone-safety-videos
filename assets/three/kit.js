// Shared stage for every scene: renderer, lights, camera, timing helpers, colours, overlay labels.
// three.js r147 as a global (THREE), loaded from the CDN by the build script. Units are metres; +y is up.
// Every scene must be a pure function of t = frame / fps (no Date.now, no Math.random, no frame-to-frame physics).

const el = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp01((t - a) / (b - a)); // 0 before a, 1 after b
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
// deterministic pseudo-random in [0, 1)
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Colour roles are fixed across all videos: red = danger / what got hit, green = the correct procedure.
const COLORS = {
  bg: 0xd9dde1,
  ground: 0xa3a9ae,
  gridMajor: 0x7d848a,
  gridMinor: 0x8f959a,
  ink: 0x24282d,
  danger: 0xe0322b,
  safe: 0x1f9d55,
  drone: 0xf1f2f3,
  carbon: 0x3a3f45,
  dummy: 0xe9c246,
  joint: 0x30353a,
};
const CSS_COLORS = { ink: '#24282d', danger: '#e0322b', safe: '#1f9d55', bg: '#d9dde1' };

const LIGHTING = {
  fogNear_m: 14, fogFar_m: 38,
  skyColor: 0xffffff, groundBounce: 0x9aa0a6, ambient: 0.85,
  sunIntensity: 0.75, sunPosition: [4, 9, 6],
  shadowMap_px: 2048, shadowHalfExtent_m: 5, shadowFar_m: 30, shadowBias: -0.0004, shadowSoftness: 4,
};
const CAMERA = { near_m: 0.05, far_m: 100 };

function addSun(scene) {
  const L = LIGHTING, sun = new THREE.DirectionalLight(L.skyColor, L.sunIntensity);
  sun.position.set(...L.sunPosition);
  sun.castShadow = true;
  sun.shadow.mapSize.set(L.shadowMap_px, L.shadowMap_px);
  const e = L.shadowHalfExtent_m;
  Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: L.shadowFar_m });
  sun.shadow.bias = L.shadowBias;
  sun.shadow.radius = L.shadowSoftness;
  scene.add(sun);
  return sun;
}

function makeRenderer(canvasId, w, h) {
  const R = new THREE.WebGLRenderer({ canvas: el(canvasId), antialias: true, alpha: false, preserveDrawingBuffer: true });
  R.setPixelRatio(1);
  R.setSize(w, h, false);
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  return R;
}

function makeStage(canvasId, { w = 1280, h = 720, fov = 35 } = {}) {
  const R = makeRenderer(canvasId, w, h);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.bg);
  scene.fog = new THREE.Fog(COLORS.bg, LIGHTING.fogNear_m, LIGHTING.fogFar_m);
  scene.add(new THREE.HemisphereLight(LIGHTING.skyColor, LIGHTING.groundBounce, LIGHTING.ambient));
  const sun = addSun(scene);
  const cam = new THREE.PerspectiveCamera(fov, w / h, CAMERA.near_m, CAMERA.far_m);
  return { R, scene, cam, sun, w, h, render() { R.render(scene, cam); } };
}

// Place the camera on a circle around `target` (azimuth / elevation in degrees, 0° azimuth = in front, on +z).
function orbit(stage, target, radius, azDeg, elDeg) {
  const az = azDeg * DEG, e = elDeg * DEG;
  stage.cam.position.set(target.x + radius * Math.cos(e) * Math.sin(az), target.y + radius * Math.sin(e), target.z + radius * Math.cos(e) * Math.cos(az));
  stage.cam.lookAt(target);
  stage.cam.updateMatrixWorld(); // so labels projected before the next render use this frame's camera
}

// World position -> pixel position on the stage (for HTML labels on top of the canvas).
function toScreen(stage, v) {
  const p = v.clone().project(stage.cam);
  return { x: (p.x + 1) / 2 * stage.w, y: (1 - p.y) / 2 * stage.h, behind: p.z > 1 };
}

// Pin an absolutely positioned HTML element to a world position. anchor: 'center' | 'above' | 'below'.
function pinLabel(stage, id, v, { dx = 0, dy = 0, anchor = 'center' } = {}) {
  const e = el(id), s = toScreen(stage, v);
  const ty = anchor === 'above' ? '-100%' : anchor === 'below' ? '0%' : '-50%';
  e.style.left = `${s.x + dx}px`;
  e.style.top = `${s.y + dy}px`;
  e.style.transform = `translate(-50%, ${ty})`;
  e.style.visibility = s.behind ? 'hidden' : 'visible';
}

// A label set off from a world point with an arrow pointing at it. Markup: <div id="<id>Arrow" class="arrow"></div>
// before <div id="<id>" class="tag callout">…</div> (common.html styles .arrow). dx, dy: the label's centre from the point,
// in pixels; the arrow runs from the label to `gap_px` short of the point. opacity fades both together.
function pinCallout(stage, id, v, { dx = 0, dy = 0, gap_px = 6, opacity = 1 } = {}) {
  const tag = el(id), arrow = el(`${id}Arrow`), s = toScreen(stage, v);
  const lx = s.x + dx, ly = s.y + dy, len = Math.hypot(dx, dy);
  Object.assign(tag.style, { left: `${lx}px`, top: `${ly}px`, transform: 'translate(-50%, -50%)' });
  Object.assign(arrow.style, {
    left: `${lx}px`, top: `${ly}px`, width: `${Math.max(len - gap_px, 0)}px`,
    transform: `rotate(${Math.atan2(-dy, -dx)}rad)`,
  });
  const shown = s.behind ? 'hidden' : 'visible';
  [tag, arrow].forEach((e) => { e.style.visibility = shown; e.style.opacity = opacity; });
}

// A thin solid rod between two points (WebGL lines are always 1 px, too faint at 720p).
function rodBetween(mesh, a, b) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.scale.set(1, Math.max(len, 1e-4), 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
}
const shadowed = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };

function makeRod(radius, material) {
  return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 8), material);
}

async function waitFonts() { if (document.fonts) await document.fonts.ready; }
