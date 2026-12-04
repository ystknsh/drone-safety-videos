// html: <canvas id="gl"></canvas><div class="title"><div class="no">ASSET 03</div><div class="name">接触の判定</div><div class="sub">手は機体のアームを掴んで止まり、回転面に入った瞬間は計算で求める（場面の例ではない）</div></div><div id="tc" class="tc">T+0.00s</div><div id="ld" class="tag">—</div><div id="lc" class="tag danger">接触</div>
const TIMES = { reach: [0.8, 2.8], glow_s: 0.25 };
// Placement found by search: at the start no rotor disc is within 0.2 m of the dummy, the arm of rotor 3 (the one
// nearest the dummy) is within reach of the right hand, and on the way there only the hand enters a rotor disc.
// With this 0.9 m machine, reaching for its landing gear from below never brings the hand into a disc (the discs sit
// 0.28 m above the skids) — what does is reaching for the body or an arm, as people do when they catch a drone by hand.
const DRONE_AT = [-0.5, 1.65, 0.8];               // body centre, metres
const BOB = { m: 0.012, radPerS: 2.2 };
const GRIP = { rotor: 3, along: 0.75, maxError_m: 0.005, near_m: 0.08 };

function animateDrone(drone, t) {
  drone.group.position.set(DRONE_AT[0], DRONE_AT[1] + BOB.m * Math.sin(t * BOB.radPerS), DRONE_AT[2]);
  drone.setSpin(spinTurns(t), 1);
}

// The hand closes round the arm of the rotor nearest the dummy.
const gripTarget = (drone) => drone.toWorld(drone.armPoint(GRIP.rotor, GRIP.along));

function animateDummy(dummy, drone, t) {
  dummy.pose({});
  const k = easeIO(seg(t, ...TIMES.reach));
  if (k > 0) dummy.reach('R', dummy.worldOf('handR').lerp(gripTarget(drone), k));
}

function gripProblems({ dummy, drone }, t) {
  if (t < TIMES.reach[1]) return [];
  const error = dummy.worldOf('handR').distanceTo(gripTarget(drone));
  return error <= GRIP.maxError_m ? [] : [`hand is ${(error * 1000).toFixed(0)} mm off the grip (out of reach?)`];
}

function showMeasure(stage, world, t) {
  const near = nearestHazard(world.dummy.group, world.drone.group), hit = sinceContact(world, t) >= 0;
  world.dim.group.visible = !hit && near.gap > 0;
  if (world.dim.group.visible) world.dim.set(near.from, near.to);
  pinLabel(stage, 'ld', world.dim.mid, { anchor: 'above', dy: -14 });
  el('ld').textContent = `${partLabelJa(near.part)}から回転面まで ${Math.max(near.gap, 0).toFixed(2)} m`;
  el('ld').style.opacity = world.dim.group.visible ? 1 : 0;
}

function showContact(stage, world, t) {
  const c = world.firstContact, hit = sinceContact(world, t) >= 0;
  el('lc').style.opacity = hit ? 1 : 0;
  if (!c) return;
  el('lc').textContent = `接触: ${partLabelJa(c.a)}（T+${c.t.toFixed(2)}s）`;
  pinLabel(stage, 'lc', world.dummy.worldOf(partOfCollider(c.a)), { anchor: 'above', dy: -30 });
}

const SCENE = {
  build(root) {
    root.add(makeGround());
    const dummy = makeDummy(), drone = makeDrone(), dim = makeDimension({ color: COLORS.danger });
    root.add(dummy.group, drone.group, dim.group);
    return { dummy, drone, dim };
  },
  update(world, t) {
    animateDrone(world.drone, t);
    animateDummy(world.dummy, world.drone, t);
    const since = sinceContact(world, t);
    if (world.firstContact) world.dummy.hit(world.firstContact.a, since >= 0 ? seg(since, 0, TIMES.glow_s) : 0);
  },
  view(stage, world, t) {
    orbit(stage, new THREE.Vector3(-0.3, 1.35, 0.45), 3.8, lerp(-128, -112, t / D), 20);
    showMeasure(stage, world, t);
    showContact(stage, world, t);
    el('tc').textContent = `T+${t.toFixed(2)}s`;
  },
  solids: ({ dummy, drone }) => [[dummy.group, drone.group]],
  hazards: ({ dummy, drone }) => [dummy.group, drone.group],
  checks: (world, t) => [...selfContacts(world.dummy), ...gripProblems(world, t)],
  // A hand closing round the arm overlaps it on purpose — but only once the hand has arrived at the grip.
  allowed: ({ dummy, drone }) => (dummy.worldOf('handR').distanceTo(gripTarget(drone)) < GRIP.near_m ? [['handR', 'arm']] : []),
};
