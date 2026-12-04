#!/usr/bin/env node
// Runs every preview scene in node (three.js r147, no WebGL) on every frame and fails when
//   - solids sink into each other deeper than a touch (SCENE.solids: a hand through the landing gear), or
//   - a scene's own checks report a problem (SCENE.checks: an arm inside the torso, a hand that lost its grip).
//   - anything throws (non-finite geometry, an unsupported collider pair), or
//   - a body part or a rotor disc moves so far within one contact-search step that it could pass through a disc
//     unseen (the first contact would then be wrong).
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
  vm.runInContext(`${beatScript(beat)}\nthis.__api = { SCENE, prepareWorld, penetrations, trackedPoints, tunnellingLimit_m, CONTACT };`, context, { filename: `${beat.id}.js` });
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

const maxMove = (before, after) => before.reduce((m, p, i) => Math.max(m, p.distanceTo(after[i])), 0);

// Rigid parts move affinely, so the largest move of a shape is at its tracked extreme points; disc rims are sampled
// at four points, hence the √2 margin for a tilt between them.
function tunnellingProblems(api, world, root, seconds) {
  if (!api.SCENE.hazards) return [];
  const [body, hazards] = api.SCENE.hazards(world), step = api.CONTACT.scanStep_s, problems = [];
  const poseAt = (t) => { api.SCENE.update(world, t); root.updateMatrixWorld(true); return [api.trackedPoints(body), api.trackedPoints(hazards)]; };
  let [prevBody, prevHazards] = poseAt(0);
  for (let t = step; t <= seconds + 1e-9; t += step) {
    const [bodyPts, hazardPts] = poseAt(t), limit = api.tunnellingLimit_m(body, hazards);
    const moved = bodyPts.length === prevBody.length && hazardPts.length === prevHazards.length
      ? maxMove(prevBody, bodyPts) + Math.SQRT2 * maxMove(prevHazards, hazardPts) : Infinity;
    if (!(moved < limit)) problems.push(`t=${t.toFixed(3)}s moved ${(moved * 1000).toFixed(1)} mm in one search step (limit ${(limit * 1000).toFixed(1)} mm): a contact could be skipped`);
    [prevBody, prevHazards] = [bodyPts, hazardPts];
  }
  return problems;
}

function checkScene(beat) {
  const api = loadScene(beat), root = new THREE.Scene();
  const world = api.prepareWorld(api.SCENE, root, beat.seconds);
  const frames = Math.floor(beat.seconds * FPS);
  const problems = [];
  for (let frame = 0; frame <= frames; frame++) {
    const t = frame / FPS;
    const found = safely("error", () => {
      api.SCENE.update(world, t);
      root.updateMatrixWorld(true);
      return frameProblems(api, world, t);
    });
    found.forEach((p) => problems.push(`t=${t.toFixed(2)}s ${p}`));
  }
  safely("error", () => tunnellingProblems(api, world, root, beat.seconds)).forEach((p) => problems.push(p));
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
