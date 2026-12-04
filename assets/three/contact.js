// Contact detection without a physics engine: every frame is still a pure function of t.
// Parts carry a simple collider shape in `object.userData.collider`; this file turns those into world-space shapes
// and measures gaps between them. Needs kit.js.
//
// Collider kinds (all in the object's local space):
//   { kind: 'capsule', r, half: Vector3 }  segment from -half to +half, radius r (limbs, head, hand)
//   { kind: 'rod' }                         a makeRod() cylinder: radius from its geometry, length from its scale
//   { kind: 'box' }                         oriented box from the geometry's bounding box (body, battery, feet)
//   { kind: 'disc', R, halfThickness }      the swept area of a spinning rotor, axis = local y
// `solid: false` marks hazards (rotor discs): touching them is an event to show, not a modelling error.

const CONTACT = {
  touch_m: 0.003,        // overlaps up to this depth count as touching (a grip), deeper ones as penetration
  ternaryIters: 48,      // search along a segment for the closest point (convex distance functions)
  scanStep_s: 1 / 60,    // first-contact search: coarse scan step
  refineIters: 24,       // then bisection on the crossing
};

const tagCollider = (object, name, spec) => { object.userData.collider = { name, solid: true, ...spec }; return object; };

const toWorld = (object, local) => object.localToWorld(local.clone());

function capsuleShape(object, c) {
  if (c.kind === 'rod') {
    const r = object.geometry.parameters.radiusTop;
    return { kind: 'capsule', a: toWorld(object, new THREE.Vector3(0, -0.5, 0)), b: toWorld(object, new THREE.Vector3(0, 0.5, 0)), r };
  }
  return { kind: 'capsule', a: toWorld(object, c.half.clone().negate()), b: toWorld(object, c.half), r: c.r };
}

function boxShape(object) {
  const g = object.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const scale = object.getWorldScale(new THREE.Vector3());
  const halfSize = g.boundingBox.getSize(new THREE.Vector3()).multiply(scale).multiplyScalar(0.5);
  const centre = toWorld(object, g.boundingBox.getCenter(new THREE.Vector3()));
  const inverse = object.getWorldQuaternion(new THREE.Quaternion()).invert();
  return { kind: 'box', centre, halfSize, inverse };
}

function discShape(object, c) {
  const centre = object.getWorldPosition(new THREE.Vector3());
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(object.getWorldQuaternion(new THREE.Quaternion()));
  return { kind: 'disc', centre, axis, R: c.R, halfThickness: c.halfThickness };
}

function worldShape(object) {
  const c = object.userData.collider;
  const shape = c.kind === 'box' ? boxShape(object) : c.kind === 'disc' ? discShape(object, c) : capsuleShape(object, c);
  return { ...shape, name: c.name, solid: c.solid, object };
}

// Every visible collider under `root`, in world space. Call after root.updateMatrixWorld(true).
function collidersOf(root) {
  const out = [];
  root.traverseVisible((o) => { if (o.userData.collider) out.push(worldShape(o)); });
  return out;
}

const pointOnSegment = (a, b, s) => a.clone().lerp(b, s);

function pointToSegment(p, a, b) {
  const ab = new THREE.Vector3().subVectors(b, a), len2 = ab.lengthSq();
  const s = len2 > 0 ? clamp01(new THREE.Vector3().subVectors(p, a).dot(ab) / len2) : 0;
  return p.distanceTo(pointOnSegment(a, b, s));
}

// Signed: negative inside the box.
function pointToBox(p, box) {
  const q = new THREE.Vector3().subVectors(p, box.centre).applyQuaternion(box.inverse);
  const d = new THREE.Vector3(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z)).sub(box.halfSize);
  const outside = new THREE.Vector3(Math.max(d.x, 0), Math.max(d.y, 0), Math.max(d.z, 0)).length();
  return outside + Math.min(Math.max(d.x, d.y, d.z), 0);
}

// Distance to a solid cylinder (the disc); 0 inside.
function pointToDisc(p, disc) {
  const v = new THREE.Vector3().subVectors(p, disc.centre), along = v.dot(disc.axis);
  const radial = v.addScaledVector(disc.axis, -along).length();
  const dz = Math.max(Math.abs(along) - disc.halfThickness, 0), dr = Math.max(radial - disc.R, 0);
  return Math.hypot(dz, dr);
}

const pointDistance = (p, shape) => {
  if (shape.kind === 'box') return pointToBox(p, shape);
  if (shape.kind === 'disc') return pointToDisc(p, shape);
  return pointToSegment(p, shape.a, shape.b) - shape.r;
};

// Minimum of a convex function on [0, 1] (golden-section search).
function minimiseOnUnit(f) {
  const g = (Math.sqrt(5) - 1) / 2;
  let lo = 0, hi = 1;
  for (let i = 0; i < CONTACT.ternaryIters; i++) {
    const m1 = hi - g * (hi - lo), m2 = lo + g * (hi - lo);
    if (f(m1) < f(m2)) hi = m2; else lo = m1;
  }
  return Math.min(f(0), f(1), f((lo + hi) / 2));
}

// Gap between a capsule and any shape: < 0 means they overlap by that much.
function gapBetween(capsule, other) {
  return minimiseOnUnit((s) => pointDistance(pointOnSegment(capsule.a, capsule.b, s), other)) - capsule.r;
}

// A sphere around each shape, for skipping pairs that are clearly far apart before the exact search.
function boundingSphere(shape) {
  if (shape.kind === 'capsule') return { c: shape.a.clone().add(shape.b).multiplyScalar(0.5), r: shape.a.distanceTo(shape.b) / 2 + shape.r };
  if (shape.kind === 'box') return { c: shape.centre, r: shape.halfSize.length() };
  return { c: shape.centre, r: Math.hypot(shape.R, shape.halfThickness) };
}
const clearlyApart = (a, b, limit_m) => a.c.distanceTo(b.c) - a.r - b.r > limit_m;

// All pairs (capsules from `movers` against shapes in `targets`) closer than `limit_m`, deepest first.
function pairsWithin(movers, targets, limit_m) {
  const hits = [], targetSpheres = targets.map(boundingSphere);
  movers.filter((m) => m.kind === 'capsule').forEach((m) => {
    const ms = boundingSphere(m);
    targets.forEach((t, i) => {
      if (clearlyApart(ms, targetSpheres[i], limit_m)) return;
      const gap = gapBetween(m, t);
      if (gap < limit_m) hits.push({ a: m.name, b: t.name, gap });
    });
  });
  return hits.sort((x, y) => x.gap - y.gap);
}

// Solids sunk into each other deeper than a touch: these are modelling errors (a hand through the landing gear).
const penetrations = (rootA, rootB) => pairsWithin(collidersOf(rootA).filter((c) => c.solid), collidersOf(rootB).filter((c) => c.solid), -CONTACT.touch_m);

// Body parts inside a hazard (rotor disc): the injury events.
const hazardContacts = (body, hazards) => pairsWithin(collidersOf(body), collidersOf(hazards).filter((c) => !c.solid), 0);

// First time in [0, duration] at which hazardContacts() is non-empty. `poseAt(t)` must put the world in its state at t.
// Returns { t, a, b } (a = body part, b = hazard) or null. Coarse scan, then bisection on the crossing.
function findFirstContact(poseAt, contactsAt, duration_s) {
  const hitAt = (t) => { poseAt(t); return contactsAt(); };
  let before = 0;
  for (let t = 0; t <= duration_s + 1e-9; t += CONTACT.scanStep_s) {
    if (hitAt(t).length) return refineContact(hitAt, before, t);
    before = t;
  }
  return null;
}

function refineContact(hitAt, lo, hi) {
  if (hitAt(lo).length) return { t: lo, ...hitAt(lo)[0] };
  for (let i = 0; i < CONTACT.refineIters; i++) {
    const mid = (lo + hi) / 2;
    if (hitAt(mid).length) hi = mid; else lo = mid;
  }
  return { t: hi, ...hitAt(hi)[0] };
}

// The point of the disc (a flat circle of radius R) nearest to p — for drawing a dimension line to the rotor's edge.
function closestPointOnDisc(p, disc) {
  const v = new THREE.Vector3().subVectors(p, disc.centre), along = v.dot(disc.axis);
  const radial = v.addScaledVector(disc.axis, -along), len = radial.length();
  if (len > disc.R) radial.multiplyScalar(disc.R / len);
  return disc.centre.clone().add(radial);
}

// Nearest pair between body capsules and hazard discs: { part, hazard, gap, from, to } (from = body, to = disc edge).
function nearestHazard(body, hazards) {
  const parts = collidersOf(body).filter((c) => c.kind === 'capsule'), discs = collidersOf(hazards).filter((c) => !c.solid);
  const pairs = parts.flatMap((p) => discs.map((d) => ({ p, d, gap: gapBetween(p, d) })));
  if (!pairs.length) return null;
  const best = pairs.reduce((x, y) => (y.gap < x.gap ? y : x));
  const from = best.p.a.clone().add(best.p.b).multiplyScalar(0.5);
  return { part: best.p.name, hazard: best.d.name, gap: best.gap, from, to: closestPointOnDisc(from, best.d) };
}
