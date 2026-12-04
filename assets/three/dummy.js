// A crash-test style dummy (adult, about 1.9 m to the top of the head). Needs kit.js. Origin = between the feet on the ground; faces +z.
// Joints are Groups you rotate through pose({ joint: [x, y, z] degrees }). hit(part, k) turns a body part red
// (k = 0..1) — this is how the videos show an injury, instead of drawing wounds.

const DUMMY = {
  pelvis_y: 0.99,
  pelvis: { r: 0.13, len: 0.12 },
  spine_up: 0.08,
  torso: { r: 0.15, len: 0.3, centre: 0.25 },
  shoulder: { up: 0.47, out: 0.21 },
  neck: { up: 0.56, r: 0.045, len: 0.08 },
  head: { up: 0.19, r: 0.11, stretch: 1.15 },
  upperArm: { r: 0.05, len: 0.2, elbow: 0.31 },
  forearm: { r: 0.044, len: 0.18, wrist: 0.28 },
  hand: { size: [0.08, 0.11, 0.035], drop: 0.065, collider_r: 0.03 },
  hip: { out: 0.1, down: 0.05 },
  thigh: { r: 0.07, len: 0.3, knee: 0.44 },
  shin: { r: 0.058, len: 0.3, ankle: 0.43 },
  foot: { size: [0.1, 0.07, 0.25], forward: 0.06 },
  joint_r_scale: 1.05,
  target_r: 0.055,
};

// Collider names that are not a body part themselves (joint balls, neck, feet) light up the part next to them.
const COLLIDER_TO_PART = {
  shoulderJointL: 'upperArmL', shoulderJointR: 'upperArmR', elbowJointL: 'forearmL', elbowJointR: 'forearmR',
  hipJointL: 'thighL', hipJointR: 'thighR', kneeJointL: 'shinL', kneeJointR: 'shinR', footL: 'shinL', footR: 'shinR', neck: 'head',
};
const partOfCollider = (name) => COLLIDER_TO_PART[name] || name;

const PART_LABELS_JA = {
  head: '頭', torso: '胴', pelvis: '腰', upperArmL: '左上腕', upperArmR: '右上腕', forearmL: '左前腕', forearmR: '右前腕',
  handL: '左手', handR: '右手', thighL: '左太もも', thighR: '右太もも', shinL: '左すね', shinR: '右すね',
};
const partLabelJa = (collider) => PART_LABELS_JA[partOfCollider(collider)] || collider;

const DUMMY_NEUTRAL = {
  shoulderL: [0, 0, 8], shoulderR: [0, 0, -8], elbowL: [-8, 0, 0], elbowR: [-8, 0, 0],
  hipL: [0, 0, 0], hipR: [0, 0, 0], kneeL: [0, 0, 0], kneeR: [0, 0, 0],
  spine: [0, 0, 0], neck: [0, 0, 0], wristL: [0, 0, 0], wristR: [0, 0, 0],
};

// Black-and-yellow quadrant target, the classic crash-test marker.
function targetTexture() {
  const size = 128, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), h = size / 2;
  [0, 1, 2, 3].forEach((q) => {
    g.fillStyle = q % 2 === 0 ? '#1d2024' : '#e9c246';
    g.beginPath(); g.moveTo(h, h); g.arc(h, h, h - 2, q * Math.PI / 2, (q + 1) * Math.PI / 2); g.closePath(); g.fill();
  });
  return new THREE.CanvasTexture(c);
}

const capsuleSpec = (r, halfLen) => ({ kind: 'capsule', r, half: new THREE.Vector3(0, halfLen, 0) });

function limb(r, len, mat, centreY, name) {
  const m = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), mat));
  m.position.y = centreY;
  return tagCollider(m, name, capsuleSpec(r, len / 2));
}

function jointBall(r, mat, name) {
  const radius = r * DUMMY.joint_r_scale;
  return tagCollider(shadowed(new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), mat)), name, capsuleSpec(radius, 0));
}

function addTarget(parent, tex, position, normalY) {
  const t = new THREE.Mesh(new THREE.CircleGeometry(DUMMY.target_r, 32), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  t.position.copy(position);
  t.rotation.y = normalY;
  parent.add(t);
}

function makeDummyMaterials() {
  const skin = () => new THREE.MeshStandardMaterial({ color: COLORS.dummy, roughness: 0.55, emissive: COLORS.danger, emissiveIntensity: 0 });
  return { skin, joint: new THREE.MeshStandardMaterial({ color: COLORS.joint, roughness: 0.5 }), target: targetTexture() };
}

function buildTorso(root, M, parts, joints) {
  const D = DUMMY, pelvis = new THREE.Group();
  pelvis.position.y = D.pelvis_y;
  root.add(pelvis);
  parts.pelvis = limb(D.pelvis.r, D.pelvis.len, M.skin(), 0, 'pelvis');
  parts.pelvis.rotation.z = Math.PI / 2;
  const spine = new THREE.Group();
  spine.position.y = D.spine_up;
  parts.torso = limb(D.torso.r, D.torso.len, M.skin(), D.torso.centre, 'torso');
  spine.add(parts.torso);
  pelvis.add(parts.pelvis, spine);
  addTarget(spine, M.target, new THREE.Vector3(0, D.torso.centre + 0.08, D.torso.r + 0.002), 0);
  joints.spine = spine;
  return { pelvis, spine };
}

function buildHead(spine, M, parts, joints) {
  const D = DUMMY, neck = new THREE.Group();
  neck.position.y = D.neck.up;
  neck.add(limb(D.neck.r, D.neck.len, M.joint, D.neck.len / 2, 'neck'));
  parts.head = shadowed(new THREE.Mesh(new THREE.SphereGeometry(D.head.r, 32, 24), M.skin()));
  // The head is a sphere stretched along y (an ellipsoid with half-height r * stretch). Its capsule has world
  // half-length r * (stretch - 1) and radius r: same top and sides, and it contains the ellipsoid
  // (x² + (y - r(s-1))² <= r² holds for every ellipsoid point with y > r(s-1)). Local units are divided by the stretch.
  tagCollider(parts.head, 'head', { ...capsuleSpec(D.head.r, D.head.r * (D.head.stretch - 1) / D.head.stretch), stretchChecked: true });
  parts.head.scale.y = D.head.stretch;
  parts.head.position.y = D.head.up;
  neck.add(parts.head);
  [-1, 1].forEach((s) => addTarget(neck, M.target, new THREE.Vector3(s * (D.head.r + 0.002), D.head.up, 0), s * Math.PI / 2));
  spine.add(neck);
  joints.neck = neck;
}

function buildArm(spine, M, parts, joints, side) {
  const D = DUMMY, sx = side === 'L' ? 1 : -1, shoulder = new THREE.Group();
  shoulder.position.set(sx * D.shoulder.out, D.shoulder.up, 0);
  shoulder.add(jointBall(D.upperArm.r, M.joint, `shoulderJoint${side}`));
  parts[`upperArm${side}`] = limb(D.upperArm.r, D.upperArm.len, M.skin(), -D.upperArm.elbow / 2, `upperArm${side}`);
  const elbow = new THREE.Group();
  elbow.position.y = -D.upperArm.elbow;
  elbow.add(jointBall(D.forearm.r, M.joint, `elbowJoint${side}`));
  parts[`forearm${side}`] = limb(D.forearm.r, D.forearm.len, M.skin(), -D.forearm.wrist / 2, `forearm${side}`);
  const wrist = new THREE.Group();
  wrist.position.y = -D.forearm.wrist;
  parts[`hand${side}`] = shadowed(new THREE.Mesh(new THREE.BoxGeometry(...D.hand.size), M.skin()));
  parts[`hand${side}`].position.y = -D.hand.drop;
  tagCollider(parts[`hand${side}`], `hand${side}`, capsuleSpec(D.hand.collider_r, D.hand.size[1] / 2 - D.hand.collider_r));
  wrist.add(parts[`hand${side}`]);
  elbow.add(parts[`forearm${side}`], wrist);
  shoulder.add(parts[`upperArm${side}`], elbow);
  spine.add(shoulder);
  Object.assign(joints, { [`shoulder${side}`]: shoulder, [`elbow${side}`]: elbow, [`wrist${side}`]: wrist });
}

function buildLeg(pelvis, M, parts, joints, side) {
  const D = DUMMY, sx = side === 'L' ? 1 : -1, hip = new THREE.Group();
  hip.position.set(sx * D.hip.out, -D.hip.down, 0);
  hip.add(jointBall(D.thigh.r, M.joint, `hipJoint${side}`));
  parts[`thigh${side}`] = limb(D.thigh.r, D.thigh.len, M.skin(), -D.thigh.knee / 2, `thigh${side}`);
  const knee = new THREE.Group();
  knee.position.y = -D.thigh.knee;
  knee.add(jointBall(D.shin.r, M.joint, `kneeJoint${side}`));
  parts[`shin${side}`] = limb(D.shin.r, D.shin.len, M.skin(), -D.shin.ankle / 2, `shin${side}`);
  const foot = tagCollider(shadowed(new THREE.Mesh(new THREE.BoxGeometry(...D.foot.size), M.joint)), `foot${side}`, { kind: 'box' });
  foot.position.set(0, -D.shin.ankle - D.foot.size[1] / 2, D.foot.forward);
  knee.add(parts[`shin${side}`], foot);
  hip.add(parts[`thigh${side}`], knee);
  pelvis.add(hip);
  Object.assign(joints, { [`hip${side}`]: hip, [`knee${side}`]: knee });
}

function makeDummy() {
  const M = makeDummyMaterials(), group = new THREE.Group(), parts = {}, joints = {};
  const { pelvis, spine } = buildTorso(group, M, parts, joints);
  buildHead(spine, M, parts, joints);
  ['L', 'R'].forEach((s) => { buildArm(spine, M, parts, joints, s); buildLeg(pelvis, M, parts, joints, s); });
  const dummy = { group, parts, joints };
  dummy.pose = (p) => setJointAngles(joints, { ...DUMMY_NEUTRAL, ...p });
  dummy.hit = (collider, k) => { const part = partOfCollider(collider); if (parts[part]) hitPart(parts[part], k); };
  dummy.worldOf = (part) => parts[part].getWorldPosition(new THREE.Vector3());
  dummy.reach = (side, target, pole) => reachArm(dummy, side, target, pole);
  dummy.pose({});
  return dummy;
}

function setJointAngles(joints, p) {
  Object.entries(p).forEach(([name, deg]) => { if (joints[name]) joints[name].rotation.set(deg[0] * DEG, deg[1] * DEG, deg[2] * DEG); });
}

// k = 0..1. The part glows red; the colour also shifts so it still reads red in shadow.
function hitPart(mesh, k) {
  mesh.material.emissiveIntensity = 0.9 * k;
  mesh.material.color.setHex(COLORS.dummy).lerp(new THREE.Color(COLORS.danger), 0.6 * k);
}

// Linear blend of two poses (degrees), for keyframed motion: blendPose(a, b, easeIO(seg(t, t0, t1))).
function blendPose(a, b, k) {
  const out = {};
  new Set([...Object.keys(a), ...Object.keys(b)]).forEach((name) => {
    const from = a[name] || DUMMY_NEUTRAL[name] || [0, 0, 0], to = b[name] || DUMMY_NEUTRAL[name] || [0, 0, 0];
    out[name] = from.map((v, i) => lerp(v, to[i], k));
  });
  return out;
}

const IK = {
  maxStretch: 0.999,                          // never lock the elbow completely straight
  minFold: 1.001,                             // nor fold it completely shut
  defaultPole: [0, -1, -0.4],                 // elbows point down and a little back (in the dummy's own frame)
  fallbackPoles: [[0, 0, 1], [1, 0, 0]],      // used when the pole is parallel to the reach (dummy frame)
  parallel: 1e-6,                             // |pole x reach| below this: pick another pole
  singular_m2: 1e-18,                         // target on the shoulder itself: no direction to keep
};

// Two-bone arm IK: puts the centre of the hand on `target` (world). The elbow bends toward `pole`, a direction in
// the dummy's own frame. Call after pose(); it overrides that side's shoulder and elbow and straightens the wrist
// (the solve treats the hand as part of the forearm). Targets outside the reachable shell — farther than the two
// bones end to end, or nearer than their difference — get the closest reachable point in the same direction.
function reachArm(dummy, side, target, pole = IK.defaultPole) {
  const D = DUMMY, shoulder = dummy.joints[`shoulder${side}`];
  dummy.joints[`wrist${side}`].rotation.set(0, 0, 0);
  dummy.group.updateMatrixWorld(true);
  const S = shoulder.getWorldPosition(new THREE.Vector3());
  const upper = D.upperArm.elbow, lower = D.forearm.wrist + D.hand.drop;
  const toTarget = new THREE.Vector3().subVectors(target, S);
  const reach = Math.max(Math.abs(upper - lower) * IK.minFold, Math.min(toTarget.length(), (upper + lower) * IK.maxStretch));
  const dir = toTarget.lengthSq() > IK.singular_m2 ? toTarget.normalize() : dummyAxis(dummy, [0, 0, 1]);
  const cosShoulder = (upper * upper + reach * reach - lower * lower) / (2 * upper * reach);
  const elbowPos = S.clone().addScaledVector(dir, upper * cosShoulder)
    .addScaledVector(bendDirection(dummy, dir, pole), upper * Math.sqrt(Math.max(0, 1 - cosShoulder * cosShoulder)));
  setArm(shoulder, dummy.joints[`elbow${side}`], S, elbowPos, S.clone().addScaledVector(dir, reach));
}

const dummyAxis = (dummy, v) => new THREE.Vector3(...v).applyQuaternion(dummy.group.getWorldQuaternion(new THREE.Quaternion())).normalize();

// The pole direction made perpendicular to the shoulder->target line (another axis when they are parallel).
function bendDirection(dummy, dir, pole) {
  const candidates = [pole, ...IK.fallbackPoles].map((p) => dummyAxis(dummy, p));
  const perp = candidates.map((p) => p.addScaledVector(dir, -p.dot(dir))).find((p) => p.lengthSq() > IK.parallel);
  return perp.normalize();
}

// Orient the shoulder so its local -y runs to the elbow and its local +z leans toward the hand, then bend the elbow.
function setArm(shoulder, elbow, S, E, H) {
  const upperDir = E.clone().sub(S).normalize(), foreDir = H.clone().sub(E).normalize();
  const yAxis = upperDir.clone().negate();
  const zAxis = foreDir.clone().addScaledVector(upperDir, -foreDir.dot(upperDir));
  if (zAxis.lengthSq() < 1e-10) zAxis.set(0, 0, 1).addScaledVector(upperDir, -upperDir.z);
  zAxis.normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis);
  const worldQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  const parentQ = shoulder.parent.getWorldQuaternion(new THREE.Quaternion());
  shoulder.quaternion.copy(parentQ.invert().multiply(worldQ));
  elbow.rotation.set(-Math.acos(Math.max(-1, Math.min(1, upperDir.dot(foreDir)))), 0, 0);
}

// Arms sunk into the dummy's own body (an IK target behind the back, a pose that folds the arm into the chest).
// Returns readable problems, empty when fine. Call after the matrices are up to date.
const SELF_CHECK = {
  arms: (side) => [`upperArm${side}`, `forearm${side}`, `hand${side}`],
  body: ['torso', 'pelvis', 'head', 'thighL', 'thighR'],
};
function selfContacts(dummy) {
  const shapes = collidersOf(dummy.group), named = (n) => shapes.filter((c) => c.name === n);
  const armShapes = ['L', 'R'].flatMap((s) => SELF_CHECK.arms(s).flatMap(named));
  const bodyShapes = SELF_CHECK.body.flatMap(named);
  return armShapes.flatMap((a) => bodyShapes.map((b) => ({ a, b, gap: gapBetween(a, b) })))
    .filter((p) => p.gap < -CONTACT.touch_m)
    .map((p) => `${p.a.name} sinks ${(-p.gap * 1000).toFixed(0)} mm into ${p.b.name}`);
}
