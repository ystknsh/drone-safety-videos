// The shared stage of video 01 (NTSB CEN21LA224): a drone hovering about 7 ft (2.13 m) above the ground over the edge
// of a parked car, and a person beside the car who grabs its landing gear, pulls, holds on, and finally reaches up
// for the battery. Positions are this model's, not the real aircraft's. Needs every asset file.

const STAGE = {
  hover_m: 2.13,                              // body centre above the ground ("about 7 ft agl")
  droneAt: [0, 0.74],                         // x, z of the body centre: over the car's +z edge
  carAt: [0.3, 0],
  personAt: [0, 1.1],                         // x, z of the feet: against the car's side, facing the car (-z)
  bob: { m: 0.01, radPerS: 2.1 },
  grip: { L: 0.25, R: 0.75, near_m: 0.06 },   // where each hand holds the near skid (0 = rear, 1 = nose)
};

// The reconstruction's timeline, in seconds. A scene plays it (or part of it) at its own speed through world.clock:
// scene time -> timeline time (the identity unless the scene sets another, e.g. slow motion).
// Timed to the reconstruction's narration (sentence starts measured from its audio).
const TL = {
  grip: [0.6, 2.4],         // both hands up to the skid
  pull: [2.8, 7.6],         // leans back and pulls; the drone tilts toward him and returns
  hold: [7.6, 16.4],        // keeps holding while the attendee tries to stop the motors
  reach: [16.4, 20.4],      // right hand lets go and reaches for the battery
  recoil_s: 0.35,
  glow_s: 0.25,
};
const PULL = { lean_deg: -9, tilt_deg: 4, give_m: 0.03 };
// Elbows turn from back (as the arms hang) to out and down (overhead), as the hands rise (dummy frame: +x is its left).
const ELBOW_POLE = { L: [1, -0.7, 0], R: [-1, -0.7, 0] };
const elbowPole = (side, k) => IK.defaultPole.map((v, i) => lerp(v, ELBOW_POLE[side][i], k));
const REACH_PATH = [[0.13, -0.06, 0.29], [0.11, 0.2, 0.23], [0.04, 0.2, 0.06]]; // after the grip, relative to the body centre

function buildStage(root) {
  root.add(makeGround());
  const car = makeCar(), drone = makeDrone(), dummy = makeDummy();
  car.group.position.set(STAGE.carAt[0], 0, STAGE.carAt[1]);
  dummy.group.position.set(STAGE.personAt[0], 0, STAGE.personAt[1]);
  dummy.group.rotation.y = Math.PI;
  root.add(car.group, drone.group, dummy.group);
  return { car, drone, dummy, clock: (t) => t };
}

// Pull strength 0..1 over the pull phase (up and back down: the drone wins).
const pullAt = (t) => Math.sin(Math.PI * seg(t, ...TL.pull));

function placeDrone(drone, t, { spin = 1 } = {}) {
  const p = pullAt(t), y = STAGE.hover_m + STAGE.bob.m * Math.sin(t * STAGE.bob.radPerS);
  drone.group.position.set(STAGE.droneAt[0], y, STAGE.droneAt[1] + PULL.give_m * p);
  drone.group.rotation.set(PULL.tilt_deg * DEG * p, Math.PI / 2, 0);
  drone.setSpin(spinTurns(t), spin);
}

const gripPoint = (drone, side) => drone.toWorld(drone.skidPoint('R', STAGE.grip[side]));
const bodyCentre = (drone) => drone.group.position.clone();

// The right hand's way from the skid to the battery: out past the rotor, up, then in over the body.
function reachPoint(drone, k) {
  const c = bodyCentre(drone), points = [gripPoint(drone, 'R'), ...REACH_PATH.map(([x, y, z]) => c.clone().add(new THREE.Vector3(x, y, z)))];
  return new THREE.CatmullRomCurve3(points).getPoint(k);
}

// How far along the reach path the hand is at timeline time tl: it stops where it was hit and pulls back a little.
function reachK(world, tl) {
  const k = easeIO(seg(tl, ...TL.reach)), hit = world.firstContact;
  const hitTl = hit ? world.clock(hit.t) : Infinity;
  if (tl < hitTl) return k;
  const atHit = easeIO(seg(hitTl, ...TL.reach));
  return Math.max(0, atHit - 0.12 * easeOut(seg(tl - hitTl, 0, TL.recoil_s)));
}

function placeDummy(world, t) {
  const { dummy, drone } = world, up = easeIO(seg(t, ...TL.grip));
  dummy.pose({ spine: [PULL.lean_deg * pullAt(t), 0, 0] });
  if (up <= 0) return;
  ['L', 'R'].forEach((side) => dummy.reach(side, dummy.worldOf(`hand${side}`).lerp(gripPoint(drone, side), up), elbowPole(side, up)));
  const k = reachK(world, t);
  if (k > 0) dummy.reach('R', reachPoint(drone, k), ELBOW_POLE.R);
}

// Everything at scene time t.
function stageAt(world, t, options) {
  const tl = world.clock(t);
  placeDrone(world.drone, tl, options);
  placeDummy(world, tl);
  const since = sinceContact(world, t);
  if (world.firstContact) world.dummy.hit(world.firstContact.a, since >= 0 ? seg(since, 0, TL.glow_s) : 0);
}

// Hands round the skid overlap it on purpose, while they are at their grip.
function gripOverlaps({ dummy, drone }) {
  return ['L', 'R'].filter((s) => dummy.worldOf(`hand${s}`).distanceTo(gripPoint(drone, s)) < STAGE.grip.near_m)
    .flatMap((s) => [[`hand${s}`, 'skidR'], [`hand${s}`, 'leg']]);
}

const stageSolids = ({ dummy, drone, car }) => [[dummy.group, drone.group], [dummy.group, car.group], [drone.group, car.group]];
const stageHazards = ({ dummy, drone }) => [dummy.group, drone.group];

// Points on the drone that the narration names, for arrows (pinCallout). The landing gear arrow points at the middle
// of the far-side leg nearest the camera (the near skid is under the hands); the battery arrow at the battery's top.
const DRONE_PARTS = {
  gear: (drone) => {
    const x = DRONE.gear_track / 2, y0 = -DRONE.body[1] / 2, z = DRONE.skid_len * 0.275;
    return drone.toWorld(new THREE.Vector3(x * 0.75, y0 - DRONE.gear_h / 2, z));
  },
  battery: (drone) => drone.battery.localToWorld(new THREE.Vector3(0, DRONE.battery[1] / 2, 0)),
};

// Fades a callout in over CALLOUT_FADE_S from `from`, and out so that it is gone by `to` (scene seconds).
const CALLOUT_FADE_S = 0.4;
const calloutOpacity = (t, from, to) => Math.min(clamp01((t - from) / CALLOUT_FADE_S), clamp01((to - t) / CALLOUT_FADE_S));

// A dimension line from one body part to the nearest spinning disc, with its label (id) above the middle,
// shifted sideways by dx pixels (to keep two labels apart).
function showPartGap(stage, world, dim, labelId, part, text, dx = 0) {
  const near = nearestHazard(world.dummy.group, world.drone.group, part);
  dim.group.visible = Boolean(near) && near.gap > 0;
  el(labelId).style.opacity = dim.group.visible ? 1 : 0;
  if (!dim.group.visible) return;
  dim.set(near.from, near.to);
  pinLabel(stage, labelId, dim.mid, { anchor: 'above', dy: -12, dx });
  el(labelId).textContent = `${text} ${near.gap.toFixed(2)} m`;
}
