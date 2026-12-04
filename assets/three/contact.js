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
// Scale: capsules, rods and discs need equal scale on the two axes across their axis (a round cross-section);
// anything else throws, as does any non-finite position, size or gap — a check must fail loudly, never pass quietly.

const CONTACT = {
  touch_m: 0.003,        // overlaps up to this depth count as touching (a grip), deeper ones as penetration
  ternaryIters: 48,      // golden-section search along a segment (the distance functions are convex)
  scanStep_s: 1 / 120,   // first-contact search step; scripts/check-scenes.mjs verifies nothing can pass a disc in one step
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
  const { across } = crossScale(object, c.name);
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

// First time in [0, duration] at which hazardContacts() is non-empty. `poseAt(t)` must put the world in its state at t.
// Returns { t, a, b } (a = body part, b = hazard) or null. Scan with CONTACT.scanStep_s, then bisection on the crossing.
// A contact shorter than one step could be missed; scripts/check-scenes.mjs bounds the motion per step to rule it out.
function findFirstContact(poseAt, contactsAt, duration_s) {
  const hitAt = (t) => { poseAt(t); return contactsAt(); };
  const steps = Math.ceil(duration_s / CONTACT.scanStep_s);
  for (let i = 0; i <= steps; i++) {
    const t = Math.min(i * CONTACT.scanStep_s, duration_s);
    if (hitAt(t).length) return i === 0 ? { t, ...hitAt(t)[0] } : refineContact(hitAt, (i - 1) * CONTACT.scanStep_s, t);
  }
  return null;
}

function refineContact(hitAt, lo, hi) {
  for (let i = 0; i < CONTACT.refineIters; i++) {
    const mid = (lo + hi) / 2;
    if (hitAt(mid).length) hi = mid; else lo = mid;
  }
  return { t: hi, ...hitAt(hi)[0] };
}

// Nearest pair between body capsules and active hazard discs, measured surface to surface:
// { part, hazard, gap, from, to } — from = on the body part's surface, to = on the disc.
function nearestHazard(body, hazards) {
  const parts = collidersOf(body).filter((c) => c.kind === 'capsule'), discs = collidersOf(hazards).filter((c) => !c.solid);
  const pairs = parts.flatMap((p) => discs.map((d) => ({ p, d, gap: capsuleGap(p, d) })));
  if (!pairs.length) return null;
  const best = pairs.reduce((x, y) => (y.gap < x.gap ? y : x));
  const { s } = minimiseOnUnit((u) => pointDistance(pointOnSegment(best.p.a, best.p.b, u), best.d));
  const axisPoint = pointOnSegment(best.p.a, best.p.b, s), to = closestOnDisc(axisPoint, best.d);
  const toward = new THREE.Vector3().subVectors(to, axisPoint);
  const from = toward.lengthSq() > 0 ? axisPoint.clone().addScaledVector(toward.normalize(), best.p.r) : axisPoint;
  return { part: best.p.name, hazard: best.d.name, gap: best.gap, from, to };
}

// Points that follow every collider under root (capsule ends, box centres, four points on each disc rim). The checker
// compares them between search steps to prove that no body part can jump over a disc within one step.
function trackedPoints(root) {
  return collidersOf(root).flatMap((c) => {
    if (c.kind === 'capsule') return [c.a, c.b];
    if (c.kind === 'disc') return discRim(c);
    return [c.centre];
  });
}

function discRim(disc) {
  const u = new THREE.Vector3(1, 0, 0).cross(disc.axis);
  if (u.lengthSq() < 1e-6) u.set(0, 0, 1).cross(disc.axis);
  u.normalize();
  const v = new THREE.Vector3().crossVectors(disc.axis, u);
  return [disc.centre.clone(), ...[u, v, u.clone().negate(), v.clone().negate()].map((dir) => disc.centre.clone().addScaledVector(dir, disc.R))];
}

// The thinnest thing that could slip through a disc between two search steps: the slimmest body capsule's diameter
// plus the disc's thickness. Motion per step must stay below this for findFirstContact() to be exact.
function tunnellingLimit_m(body, hazards) {
  const capsules = collidersOf(body).filter((c) => c.kind === 'capsule'), discs = collidersOf(hazards).filter((c) => !c.solid);
  if (!capsules.length || !discs.length) return Infinity;
  return 2 * Math.min(...capsules.map((c) => c.r)) + 2 * Math.min(...discs.map((d) => d.halfThickness));
}
