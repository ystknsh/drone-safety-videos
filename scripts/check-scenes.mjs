#!/usr/bin/env node
// Runs every 3D scene (the preview's and each video's) in node (three.js r147, no WebGL) on every frame and fails when
//   - solids sink into each other deeper than a touch (SCENE.solids: a hand through the landing gear), or
//   - a scene's own checks report a problem (SCENE.checks: an arm inside the torso, a hand that lost its grip).
//   - anything throws (non-finite geometry anywhere in the scene, an unsupported collider pair or scale), or
//   - in a scene with hazards, a collider point moves faster than the scene's speed limit (SCENE.maxSpeed_mps). The
//     first-contact search relies on that limit; it is sampled here every SPEED_STEP_S, so motion that breaks it only
//     between two samples (out and back within a millisecond) is not seen.
// It also prints the first hazard contact (SCENE.hazards: which body part enters a rotor disc, and when).
// Usage: node scripts/check-scenes.mjs   (exit 1 on any problem). build-preview.mjs / build-video.mjs run it on their
// own scenes before writing.
import { createRequire } from "node:module";
import vm from "node:vm";
import { FPS, SCENES, beatScript } from "./preview-config.mjs";
import { allVideoThreeBeats } from "./video-config.mjs";

const require = createRequire(import.meta.url);
const THREE = require("three");
const MAX_REPORTED_PER_SCENE = 5;
const SPEED_STEP_S = 1 / 960;

// Just enough of a 2D canvas for the dummy's target texture; nothing is drawn in node.
const canvasStub = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) });
const documentStub = { createElement: () => canvasStub(), fonts: { ready: Promise.resolve() } };

function loadScene(beat) {
  const context = vm.createContext({ THREE, document: documentStub, console, Math, Number, Object, Array, Set, Map, Promise, Proxy });
  vm.runInContext(`${beatScript(beat)}\nthis.__api = { SCENE, prepareWorld, penetrations, collidersOf, colliderPoses, fastestMove, speedLimitOf };`, context, { filename: `${beat.id}.js` });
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

const safely = (label, fn) => {
  try {
    return fn();
  } catch (error) {
    return [`${label}: ${error.message}`];
  }
};

function speedProblems(api, world, root, seconds) {
  if (!api.SCENE.hazards) return [];
  const limit = api.speedLimitOf(api.SCENE), problems = [];
  const poseAt = (t) => { api.SCENE.update(world, t); root.updateMatrixWorld(true); return api.colliderPoses(root); };
  const steps = Math.ceil(seconds / SPEED_STEP_S);
  let before = poseAt(0);
  for (let i = 1; i <= steps; i++) {
    const t = Math.min(i * SPEED_STEP_S, seconds), after = poseAt(t);
    const speed = api.fastestMove(before, after) / (t - (i - 1) * SPEED_STEP_S);
    if (!(speed <= limit)) problems.push(`t=${t.toFixed(4)}s a collider point moves at ${speed.toFixed(2)} m/s (limit ${limit} m/s): the first-contact search could miss a contact`);
    before = after;
  }
  return problems;
}

function checkScene(beat) {
  const api = loadScene(beat), root = new THREE.Scene();
  let world;
  try {
    world = api.prepareWorld(api.SCENE, root, beat.seconds);
  } catch (error) {
    return { id: beat.name ?? beat.id, problems: [`error while preparing the scene: ${error.message}`], firstContact: null };
  }
  const frames = Math.floor(beat.seconds * FPS);
  const problems = [];
  for (let frame = 0; frame <= frames; frame++) {
    const t = frame / FPS;
    const found = safely("error", () => {
      api.SCENE.update(world, t);
      root.updateMatrixWorld(true);
      api.collidersOf(root); // throws on non-finite geometry anywhere, queried or not
      return frameProblems(api, world, t);
    });
    found.forEach((p) => problems.push(`t=${t.toFixed(2)}s ${p}`));
  }
  safely("error", () => speedProblems(api, world, root, beat.seconds)).forEach((p) => problems.push(p));
  return { id: beat.name ?? beat.id, problems, firstContact: world.firstContact };
}

// beats: [{ id, seconds, dir?, prelude?, name? }] — the preview's scenes by default.
export function checkScenes(beats = SCENES) {
  const results = beats.map(checkScene);
  results.forEach(({ id, problems, firstContact }) => {
    const contact = firstContact ? ` first contact: ${firstContact.a} -> ${firstContact.b} at t=${firstContact.t.toFixed(3)}s` : "";
    console.log(`${problems.length ? "FAIL" : "ok  "} ${id}${contact}`);
    problems.slice(0, MAX_REPORTED_PER_SCENE).forEach((p) => console.log(`       ${p}`));
    if (problems.length > MAX_REPORTED_PER_SCENE) console.log(`       ... ${problems.length - MAX_REPORTED_PER_SCENE} more`);
  });
  return results.every((r) => !r.problems.length);
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(checkScenes([...SCENES, ...(await allVideoThreeBeats())]) ? 0 : 1);
