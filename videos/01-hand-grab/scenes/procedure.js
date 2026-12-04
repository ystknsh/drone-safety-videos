// html: <canvas id="gl"></canvas><div class="title"><div class="no">正しい手順 2・3</div><div class="name">こうしていれば、けがは防げた</div></div><div class="steps"><div id="s1" class="tag safe">飛行前に制限区域を確かめ、着陸地点とホームポイントを区域から離す</div><div id="s2" class="tag safe">降りないときは帰還モードを解除し、手動で着陸させる</div><div id="s3" class="tag safe">飛んでいる機体には手を出さない</div></div>
// The safe version: the person stands back, the drone is flown off the car by hand and landed, the rotors stop.
const SAFE = {
  personAt: [-1.9, 3.3], landAt: [1.2, 3.5],        // 3.1 m apart, in front of the car
  // seconds, following the narration: step 1 (the previous beat's) is already up, the others appear as their sentences
  // start, and the drone is flown off the car as "手動で着陸させること" is said
  move: [4.6, 7.6], descend: [7.6, 10.6], spinDown: [11.0, 12.4],
  steps: [-1, 0.3, 13.4],
};

function safeDrone(drone, t) {
  const k = easeIO(seg(t, ...SAFE.move)), down = easeIO(seg(t, ...SAFE.descend));
  const x = lerp(STAGE.droneAt[0], SAFE.landAt[0], k), z = lerp(STAGE.droneAt[1], SAFE.landAt[1], k);
  drone.group.position.set(x, lerp(STAGE.hover_m, drone.landedHeight_m, down), z);
  drone.group.rotation.set(0, Math.PI / 2, 0);
  const ramp = { from: 1, to: 0, t0: SAFE.spinDown[0], t1: SAFE.spinDown[1] };
  drone.setSpin(spinTurns(t, ramp), spinLevel(t, ramp));
}

const SCENE = {
  build(root) {
    const world = buildStage(root);
    world.dummy.group.position.set(SAFE.personAt[0], 0, SAFE.personAt[1]);
    world.dummy.group.rotation.y = Math.atan2(SAFE.landAt[0] - SAFE.personAt[0], SAFE.landAt[1] - SAFE.personAt[1]);
    return world;
  },
  update(world, t) {
    safeDrone(world.drone, t);
    world.dummy.pose({});
  },
  view(stage, world, t) {
    orbit(stage, new THREE.Vector3(-0.2, 1.1, 2.4), 7.0, lerp(14, 4, t / D), 17);
    SAFE.steps.forEach((at, i) => { el(`s${i + 1}`).style.opacity = clamp01((t - at) / 0.4); });
  },
  solids: stageSolids,
  hazards: stageHazards,
};
