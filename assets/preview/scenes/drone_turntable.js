// html: <canvas id="gl"></canvas><div class="title"><div class="no">ASSET 01</div><div class="name">機体</div><div class="sub">4 枚プロペラの汎用機。回転中はプロペラの回転面を薄い円で示す</div></div>
const HOVER_Y_m = 1.2, BOB_m = 0.02, ORBIT_R_m = 2.3, ORBIT_EL_DEG = 16, ORBIT_SWEEP_DEG = 150;
let S;
function setup() {
  const stage = makeStage('gl');
  stage.scene.add(makeGround());
  const drone = makeDrone();
  stage.scene.add(drone.group);
  return { stage, drone };
}
async function render(frame, totalFrames, fps) {
  if (!S) { await waitFonts(); S = setup(); }
  const t = frame / fps;
  S.drone.group.position.y = HOVER_Y_m + BOB_m * Math.sin(t * 2);
  S.drone.setSpin(spinTurns(t), 1);
  orbit(S.stage, new THREE.Vector3(0, HOVER_Y_m - 0.1, 0), ORBIT_R_m, -40 + ORBIT_SWEEP_DEG * easeIO(t / D), ORBIT_EL_DEG);
  S.stage.render();
}
