// Contact detection without a physics engine: every frame is still a pure function of t.
// Parts carry a simple collider shape in `object.userData.collider`; this file turns those into world-space shapes
// and measures gaps between them. Needs kit.js.
//
// Collider kinds (all in the object's local space; the capsule / disc axis is local y):
//   { kind: 'capsule', r, half: Vector3 }  segment from -half to +half, radius r (limbs, head, hand)
//   { kind: 'rod' }                         a makeRod() cylinder: radius from its geometry, length from its scale
//   { kind: 'box' }                         oriented box from the geometry's bounding box (body, battery, motor)
//   { kind: 'disc', R, halfThickness }      the swept volume of a spinning rotor (a short solid cylinder)
// `solid: false` marks hazards (rotor discs): touching them is an event to show, not a modelling error.
// `active: false` switches a collider off (a stopped rotor has no swept disc).
// Scale: capsules, rods and discs need equal scale on the two axes across their axis (a round cross-section), and a
// capsule also along it, unless its spec says `stretchChecked: true` (its author has shown that the capsule — segment
// stretched, radius not — still encloses the stretched mesh, as the head does). Anything else throws, as does any
// non-finite position, size or gap — a check must fail loudly, never pass quietly.

const CONTACT = {
  touch_m: 0.003,        // overlaps up to this depth count as touching (a grip), deeper ones as penetration
  ternaryIters: 48,      // golden-section search along a segment (the distance functions are convex)
  maxSpeed_mps: 8,       // default speed limit of any collider point (a drone falling 3 m reaches 7.7 m/s); SCENE.maxSpeed_mps overrides
  maxStep_s: 1 / 120,    // longest first-contact search step (also how late a rotor switched on round a hand can be seen)
  minStep_s: 1e-4,       // shortest step: a graze shallower than 2 * maxSpeed * minStep (1.6 mm) can be missed
  refineIters: 24,       // bisection on the crossing
  scaleTolerance: 1e-6,
};

const tagCollider = (object, name, spec) => { object.userData.collider = { name, solid: true, active: true, ...spec }; return object; };

const toWorld = (object, local) => object.localToWorld(local.clone());
const isFiniteVector = (v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

// The scale across and along the local y axis; throws when the cross-section would not stay round.
function crossScale(object, name) {
  const s = object.getWorldScale(new THREE.Vector3());
  if (Math.abs(s.x - s.z) > CONTACT.scaleTolerance) throw new Error(`collider ${name}: unequal x/z scale (${s.x}, ${s.z}) is not supported`);
  return { across: s.x, along: s.y };
}

function capsuleShape(object, c) {
  const { across, along } = crossScale(object, c.name);
  if (c.kind === 'capsule' && !c.stretchChecked && Math.abs(along - across) > CONTACT.scaleTolerance) {
    throw new Error(`collider ${c.name}: a capsule scaled differently along its axis (${along} vs ${across}) needs stretchChecked`);
  }
  if (c.kind === 'rod') {
    const r = object.geometry.parameters.radiusTop * across;
    return { kind: 'capsule', a: toWorld(object, new THREE.Vector3(0, -0.5, 0)), b: toWorld(object, new THREE.Vector3(0, 0.5, 0)), r };
  }
  return { kind: 'capsule', a: toWorld(object, c.half.clone().negate()), b: toWorld(object, c.half), r: c.r * across };
}

function boxShape(object) {
  const g = object.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const scale = object.getWorldScale(new THREE.Vector3());
  const halfSize = g.boundingBox.getSize(new THREE.Vector3()).multiply(scale).multiplyScalar(0.5);
  const centre = toWorld(object, g.boundingBox.getCenter(new THREE.Vector3()));
  const rotation = object.getWorldQuaternion(new THREE.Quaternion());
  return { kind: 'box', centre, halfSize, rotation, inverse: rotation.clone().invert() };
}

function discShape(object, c) {
  const { across, along } = crossScale(object, c.name);
  const centre = object.getWorldPosition(new THREE.Vector3());
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(object.getWorldQuaternion(new THREE.Quaternion()));
  return { kind: 'disc', centre, axis, R: c.R * across, halfThickness: c.halfThickness * along };
}

function assertFiniteShape(shape) {
  const points = shape.kind === 'capsule' ? [shape.a, shape.b] : [shape.centre];
  const sizes = shape.kind === 'capsule' ? [shape.r] : shape.kind === 'disc' ? [shape.R, shape.halfThickness] : [shape.halfSize.x, shape.halfSize.y, shape.halfSize.z];
  if (!points.every(isFiniteVector) || !sizes.every(Number.isFinite)) throw new Error(`collider ${shape.name}: non-finite position or size`);
}

function worldShape(object) {
  const c = object.userData.collider;
  const shape = c.kind === 'box' ? boxShape(object) : c.kind === 'disc' ? discShape(object, c) : capsuleShape(object, c);
  const named = { ...shape, name: c.name, solid: c.solid, object };
  assertFiniteShape(named);
  return named;
}

// Every visible, active collider under `root`, in world space. Call after root.updateMatrixWorld(true).
function collidersOf(root) {
  const out = [];
  root.traverseVisible((o) => { if (o.userData.collider && o.userData.collider.active !== false) out.push(worldShape(o)); });
  return out;
}

const pointOnSegment = (a, b, s) => a.clone().lerp(b, s);

function closestOnSegment(p, a, b) {
  const ab = new THREE.Vector3().subVectors(b, a), len2 = ab.lengthSq();
  return pointOnSegment(a, b, len2 > 0 ? clamp01(new THREE.Vector3().subVectors(p, a).dot(ab) / len2) : 0);
}

// Signed: negative inside the box.
function pointToBox(p, box) {
  const q = new THREE.Vector3().subVectors(p, box.centre).applyQuaternion(box.inverse);
  const d = new THREE.Vector3(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z)).sub(box.halfSize);
  const outside = new THREE.Vector3(Math.max(d.x, 0), Math.max(d.y, 0), Math.max(d.z, 0)).length();
  return outside + Math.min(Math.max(d.x, d.y, d.z), 0);
}

// The point of the solid disc (cylinder) nearest to p; p itself when inside.
function closestOnDisc(p, disc) {
  const v = new THREE.Vector3().subVectors(p, disc.centre), along = v.dot(disc.axis);
  const radial = v.clone().addScaledVector(disc.axis, -along), len = radial.length();
  if (len > disc.R) radial.multiplyScalar(disc.R / len);
  const h = Math.max(-disc.halfThickness, Math.min(disc.halfThickness, along));
  return disc.centre.clone().add(radial).addScaledVector(disc.axis, h);
}

const pointDistance = (p, shape) => {
  if (shape.kind === 'box') return pointToBox(p, shape);
  if (shape.kind === 'disc') return p.distanceTo(closestOnDisc(p, shape));
  return p.distanceTo(closestOnSegment(p, shape.a, shape.b)) - shape.r;
};

// Where on [0, 1] a convex function is smallest (golden-section search), and its value there.
function minimiseOnUnit(f) {
  const g = (Math.sqrt(5) - 1) / 2;
  let lo = 0, hi = 1;
  for (let i = 0; i < CONTACT.ternaryIters; i++) {
    const m1 = hi - g * (hi - lo), m2 = lo + g * (hi - lo);
    if (f(m1) < f(m2)) hi = m2; else lo = m1;
  }
  return [0, 1, (lo + hi) / 2].map((s) => ({ s, value: f(s) })).reduce((x, y) => (y.value < x.value ? y : x));
}

const capsuleGap = (capsule, other) => minimiseOnUnit((s) => pointDistance(pointOnSegment(capsule.a, capsule.b, s), other)).value - capsule.r;

// --- box against box (a disc taken as its bounding square prism): separating axis test ---------------------------
const boxAxes = (box) => [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((v) => v.applyQuaternion(box.rotation));
const boxExtentOn = (box, axes, n) => axes.reduce((sum, a, i) => sum + Math.abs(a.dot(n)) * box.halfSize.getComponent(i), 0);

// A disc as a box that contains it (conservative: a contact can be reported a little early, never late).
function discAsBox(disc) {
  const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), disc.axis);
  return { kind: 'box', centre: disc.centre, halfSize: new THREE.Vector3(disc.R, disc.halfThickness, disc.R), rotation, inverse: rotation.clone().invert() };
}

// Largest separation along the 15 SAT axes: > 0 means apart (a lower bound of the distance), < 0 the overlap depth.
function boxGap(a, b) {
  const axesA = boxAxes(a), axesB = boxAxes(b), d = new THREE.Vector3().subVectors(b.centre, a.centre);
  const crosses = axesA.flatMap((u) => axesB.map((v) => new THREE.Vector3().crossVectors(u, v))).filter((n) => n.lengthSq() > 1e-12);
  return [...axesA, ...axesB, ...crosses.map((n) => n.normalize())]
    .map((n) => Math.abs(d.dot(n)) - boxExtentOn(a, axesA, n) - boxExtentOn(b, axesB, n))
    .reduce((x, y) => Math.max(x, y));
}

// Gap between any two shapes: < 0 means they overlap by about that much.
function gapBetween(a, b) {
  if (a.kind === 'capsule') return capsuleGap(a, b);
  if (b.kind === 'capsule') return capsuleGap(b, a);
  if (a.kind === 'disc' && b.kind === 'disc') throw new Error(`collider pair ${a.name} / ${b.name}: disc against disc is not supported`);
  return boxGap(a.kind === 'disc' ? discAsBox(a) : a, b.kind === 'disc' ? discAsBox(b) : b);
}

// A sphere around each shape, for skipping pairs that are clearly far apart before the exact search.
function boundingSphere(shape) {
  if (shape.kind === 'capsule') return { c: shape.a.clone().add(shape.b).multiplyScalar(0.5), r: shape.a.distanceTo(shape.b) / 2 + shape.r };
  if (shape.kind === 'box') return { c: shape.centre, r: shape.halfSize.length() };
  return { c: shape.centre, r: Math.hypot(shape.R * Math.SQRT2, shape.halfThickness) }; // also covers discAsBox()
}
const clearlyApart = (a, b, limit_m) => a.c.distanceTo(b.c) - a.r - b.r > limit_m;

// All pairs between shapes in `listA` and `listB` closer than `limit_m`, deepest first. Throws on a non-finite gap.
function pairsWithin(listA, listB, limit_m) {
  const spheresB = listB.map(boundingSphere), hits = [];
  listA.forEach((a) => {
    const sa = boundingSphere(a);
    listB.forEach((b, i) => {
      if (clearlyApart(sa, spheresB[i], limit_m)) return;
      const gap = gapBetween(a, b);
      if (!Number.isFinite(gap)) throw new Error(`collider pair ${a.name} / ${b.name}: non-finite gap`);
      if (gap < limit_m) hits.push({ a: a.name, b: b.name, gap });
    });
  });
  return hits.sort((x, y) => x.gap - y.gap);
}

// Solids sunk into each other deeper than a touch: these are modelling errors (a hand through the landing gear).
const penetrations = (rootA, rootB) => pairsWithin(collidersOf(rootA).filter((c) => c.solid), collidersOf(rootB).filter((c) => c.solid), -CONTACT.touch_m);

// Body parts inside a hazard (a spinning rotor's disc): the injury events.
const hazardContacts = (body, hazards) => pairsWithin(collidersOf(body).filter((c) => c.solid), collidersOf(hazards).filter((c) => !c.solid), 0);

// Smallest gap between any solid body part and any active hazard (Infinity when there is none).
function hazardGap(body, hazards) {
  const parts = collidersOf(body).filter((c) => c.solid), discs = collidersOf(hazards).filter((c) => !c.solid);
  return parts.reduce((best, p) => discs.reduce((m, d) => Math.min(m, gapBetween(p, d)), best), Infinity);
}

// First time in [0, duration] at which a body part is inside a hazard. `poseAt(t)` puts the world in its state at t;
// `gapNow()` measures hazardGap() for that state. Conservative advancement: when the gap is g and no collider point
// moves faster than maxSpeed_mps, nothing can touch for g / (2 * maxSpeed) seconds, so the search jumps that far
// (between minStep_s and maxStep_s) and bisects the first step that ends inside. scripts/check-scenes.mjs checks the
// speed limit. Returns { t, a, b } (a = body part, b = hazard) or null.
function findFirstContact(poseAt, gapNow, contactsNow, duration_s, maxSpeed_mps) {
  if (!(Number.isFinite(maxSpeed_mps) && maxSpeed_mps > 0)) throw new Error(`speed limit must be positive and finite (got ${maxSpeed_mps})`);
  const gapAt = (t) => { poseAt(t); return gapNow(); };
  let previous = 0;
  for (let t = 0, gap = gapAt(0); ; gap = gapAt(t)) {
    if (gap < 0) return t === 0 ? { t, ...contactsNow()[0] } : refineContact((u) => gapAt(u) < 0, previous, t, contactsNow);
    if (t >= duration_s) return null;
    const step = Math.min(CONTACT.maxStep_s, Math.max(CONTACT.minStep_s, gap / (2 * maxSpeed_mps)));
    if (!(step > 0)) throw new Error(`contact search cannot advance (gap ${gap}, speed limit ${maxSpeed_mps})`);
    [previous, t] = [t, Math.min(t + step, duration_s)];
  }
}

function refineContact(insideAt, lo, hi, contactsNow) {
  for (let i = 0; i < CONTACT.refineIters; i++) {
    const mid = (lo + hi) / 2;
    if (insideAt(mid)) hi = mid; else lo = mid;
  }
  insideAt(hi);
  return { t: hi, ...contactsNow()[0] };
}

// Nearest pair between body capsules and active hazard discs, measured surface to surface:
// { part, hazard, gap, from, to } — from = on the body part's surface, to = on the disc. `onlyPart` (a collider name)
// measures from that part alone. null when there is no such pair (no active disc).
function nearestHazard(body, hazards, onlyPart) {
  const parts = collidersOf(body).filter((c) => c.kind === 'capsule' && (!onlyPart || c.name === onlyPart));
  const discs = collidersOf(hazards).filter((c) => !c.solid);
  const pairs = parts.flatMap((p) => discs.map((d) => ({ p, d, gap: capsuleGap(p, d) })));
  if (!pairs.length) return null;
  const best = pairs.reduce((x, y) => (y.gap < x.gap ? y : x));
  const { s } = minimiseOnUnit((u) => pointDistance(pointOnSegment(best.p.a, best.p.b, u), best.d));
  const axisPoint = pointOnSegment(best.p.a, best.p.b, s), to = closestOnDisc(axisPoint, best.d);
  const toward = new THREE.Vector3().subVectors(to, axisPoint);
  const from = toward.lengthSq() > 0 ? axisPoint.clone().addScaledVector(toward.normalize(), best.p.r) : axisPoint;
  return { part: best.p.name, hazard: best.d.name, gap: best.gap, from, to };
}

// Every active collider under root in world space, keyed so the same collider can be found in another pose.
const colliderPoses = (root) => new Map(collidersOf(root).map((c) => [c.object.uuid, c]));

const boxCorners = (c) => [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) =>
  new THREE.Vector3(x * c.halfSize.x, y * c.halfSize.y, z * c.halfSize.z).applyQuaternion(c.rotation).add(c.centre))));

// An upper bound on how far any point of a shape moved between two poses of the same collider.
// Capsule / box: every point is a fixed blend of the segment ends / corners, so it moves no farther than the farthest
// of them (plus any change of radius). Disc: spinning about its own axis does not move it; tilting the axis by a chord
// |Δaxis| moves a rim or face point at most (R + halfThickness) · |Δaxis|, whatever way the tilt goes.
function shapeMove(before, after) {
  if (after.kind === 'capsule') return Math.max(after.a.distanceTo(before.a), after.b.distanceTo(before.b)) + Math.abs(after.r - before.r);
  if (after.kind === 'box') {
    const old = boxCorners(before);
    return boxCorners(after).reduce((m, p, i) => Math.max(m, p.distanceTo(old[i])), 0);
  }
  return after.centre.distanceTo(before.centre) + (after.R + after.halfThickness) * after.axis.distanceTo(before.axis)
    + Math.abs(after.R - before.R) + Math.abs(after.halfThickness - before.halfThickness);
}

// Fastest move between two poses, over colliders active in both (switching one on or off is not motion).
const fastestMove = (before, after) => [...after].reduce((m, [key, c]) => (before.has(key) ? Math.max(m, shapeMove(before.get(key), c)) : m), 0);

// The scene's speed limit, checked: the contact search divides by it, so it must be a positive, finite number.
function speedLimitOf(scene) {
  const limit = scene.maxSpeed_mps === undefined ? CONTACT.maxSpeed_mps : scene.maxSpeed_mps;
  if (!(typeof limit === 'number' && Number.isFinite(limit) && limit > 0)) throw new Error(`SCENE.maxSpeed_mps must be a positive finite number (got ${limit})`);
  return limit;
}
