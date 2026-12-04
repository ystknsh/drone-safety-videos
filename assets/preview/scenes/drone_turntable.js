// html: <canvas id="gl"></canvas><div class="title"><div class="no">ASSET 01</div><div class="name">機体</div><div class="sub">4 枚プロペラの汎用機。回転中はプロペラの回転面を薄い円で示す</div></div>
const HOVER_Y_m = 1.2, BOB_m = 0.02, ORBIT_R_m = 2.3, ORBIT_EL_DEG = 16, ORBIT_SWEEP_DEG = 150;
const SCENE = {
  build(root) {
    root.add(makeGround());
    const drone = makeDrone();
    root.add(drone.group);
    return { drone };
  },
  update({ drone }, t) {
    drone.group.position.y = HOVER_Y_m + BOB_m * Math.sin(t * 2);
    drone.setSpin(spinTurns(t), 1);
  },
  view(stage, world, t) {
    orbit(stage, new THREE.Vector3(0, HOVER_Y_m - 0.1, 0), ORBIT_R_m, -40 + ORBIT_SWEEP_DEG * easeIO(t / D), ORBIT_EL_DEG);
  },
  solids: () => [],
};
