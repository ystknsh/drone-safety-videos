#!/usr/bin/env node
// Runs every preview scene in node (three.js r147, no WebGL) on every frame and fails when
//   - solids sink into each other deeper than a touch (SCENE.solids: a hand through the landing gear), or
//   - a scene's own checks report a problem (SCENE.checks: an arm inside the torso, a hand that lost its grip).
// It also prints the first hazard contact (SCENE.hazards: which body part enters a rotor disc, and when).
// Usage: node scripts/check-scenes.mjs   (exit 1 on any problem). build-preview.mjs runs it before writing.
import { createRequire } from "node:module";
import vm from "node:vm";
import { FPS, SCENES, beatScript } from "./preview-config.mjs";

const require = createRequire(import.meta.url);
const THREE = require("three");
const MAX_REPORTED_PER_SCENE = 5;

// Just enough of a 2D canvas for the dummy's target texture; nothing is drawn in node.
const canvasStub = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) });
const documentStub = { createElement: () => canvasStub(), fonts: { ready: Promise.resolve() } };

function loadScene(beat) {
  const context = vm.createContext({ THREE, document: documentStub, console, Math, Number, Object, Array, Set, Map, Promise, Proxy });
  vm.runInContext(`${beatScript(beat)}\nthis.__api = { SCENE, prepareWorld, penetrations };`, context, { filename: `${beat.id}.js` });
  return context.__api;
}

const isAllowed = (allowed, p) => allowed.some(([a, b]) => (p.a === a && p.b === b) || (p.a === b && p.b === a));

function frameProblems(api, world, t) {
  const allowed = api.SCENE.allowed ? api.SCENE.allowed(world, t) : [];
  const sunk = api.SCENE.solids(world).flatMap(([a, b]) => api.penetrations(a, b))
    .filter((p) => !isAllowed(allowed, p))
    .map((p) => `${p.a} sinks ${(-p.gap * 1000).toFixed(1)} mm into ${p.b}`);
  const own = api.SCENE.checks ? api.SCENE.checks(world, t) : [];
  return [...sunk, ...own];
}

function checkScene(beat) {
  const api = loadScene(beat), root = new THREE.Scene();
  const world = api.prepareWorld(api.SCENE, root, beat.seconds);
  const frames = Math.floor(beat.seconds * FPS);
  const problems = [];
  for (let frame = 0; frame <= frames; frame++) {
    const t = frame / FPS;
    api.SCENE.update(world, t);
    root.updateMatrixWorld(true);
    frameProblems(api, world, t).forEach((p) => problems.push(`t=${t.toFixed(2)}s ${p}`));
  }
  return { id: beat.id, problems, firstContact: world.firstContact };
}

export function checkScenes() {
  const results = SCENES.map(checkScene);
  results.forEach(({ id, problems, firstContact }) => {
    const contact = firstContact ? ` first contact: ${firstContact.a} -> ${firstContact.b} at t=${firstContact.t.toFixed(3)}s` : "";
    console.log(`${problems.length ? "FAIL" : "ok  "} ${id}${contact}`);
    problems.slice(0, MAX_REPORTED_PER_SCENE).forEach((p) => console.log(`       ${p}`));
    if (problems.length > MAX_REPORTED_PER_SCENE) console.log(`       ... ${problems.length - MAX_REPORTED_PER_SCENE} more`);
  });
  return results.every((r) => !r.problems.length);
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(checkScenes() ? 0 : 1);
