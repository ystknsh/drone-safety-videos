// html: <canvas id="gl"></canvas><div class="title"><div class="no">ASSET 03</div><div class="name">地面・寸法線・時刻表示</div><div class="sub">組み合わせの確かめ（場面の例ではない。距離は形から計算した値）</div></div><div id="tc" class="tc">T+0.00s</div><div id="ld" class="tag">0.00 m</div><div id="lz" class="tag danger">ゾーン表示（例）</div>
const DRONE_AT = [-0.3, 1.45, 0.8], ZONE_R_m = 1.6, REACH_S = [0.6, 2.8], HIT_S = 3.0;
const REACH_POSE = { shoulderR: [-82, 0, -12], elbowR: [-12, 0, 0], spine: [6, 0, 0], neck: [10, 0, 0] };
let S;
function setup() {
  const stage = makeStage('gl');
  stage.scene.add(makeGround());
  const dummy = makeDummy(), drone = makeDrone(), dim = makeDimension(), zone = makeZone(ZONE_R_m, COLORS.danger);
  drone.group.position.set(...DRONE_AT);
  zone.position.set(DRONE_AT[0], 0, DRONE_AT[2]);
  stage.scene.add(dummy.group, drone.group, dim.group, zone);
  return { stage, dummy, drone, dim };
}
function nearestHub(drone, p) {
  const hubs = drone.rotors.map((r) => r.hub.getWorldPosition(new THREE.Vector3()));
  return hubs.reduce((best, h) => (h.distanceTo(p) < best.distanceTo(p) ? h : best));
}
async function render(frame, totalFrames, fps) {
  if (!S) { await waitFonts(); S = setup(); }
  const t = frame / fps;
  S.dummy.pose(blendPose({}, REACH_POSE, easeIO(seg(t, ...REACH_S))));
  S.dummy.hit('handR', seg(t, HIT_S, HIT_S + 0.3));
  S.drone.setSpin(spinTurns(t), 1);
  S.stage.scene.updateMatrixWorld(true);
  const hand = S.dummy.worldOf('handR'), hub = nearestHub(S.drone, hand);
  S.dim.set(hand, hub);
  orbit(S.stage, new THREE.Vector3(-0.15, 1.25, 0.6), 3.9, lerp(-100, -80, t / D), 6);
  S.stage.render();
  pinLabel(S.stage, 'ld', S.dim.mid, { anchor: 'above', dy: -14 });
  el('ld').textContent = `回転の中心まで ${S.dim.length.toFixed(2)} m`;
  pinLabel(S.stage, 'lz', new THREE.Vector3(DRONE_AT[0] - ZONE_R_m, 0, DRONE_AT[2]), { anchor: 'below', dy: 8 });
  el('tc').textContent = `T+${t.toFixed(2)}s`;
}
