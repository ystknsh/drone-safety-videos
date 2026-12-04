// html: <canvas id="gl"></canvas><div class="cover"><div class="no">ドローン安全講習 01</div><div class="name">着陸しないドローンを<br>手でつかむ</div><div class="sub">NTSB 事故報告 CEN21LA224（2021年）にもとづく再現</div></div>
// Opening: the drone hovering over the car, the person beside it, nothing happening yet.
const SCENE = {
  build: (root) => buildStage(root),
  update: (world, t) => stageAt(world, 0 * t),
  view(stage, world, t) {
    // the target sits left of the scene, so the car, drone and person fill the right half beside the title
    orbit(stage, new THREE.Vector3(-0.9, 1.3, 2.2), 6.6, lerp(66, 56, easeOut(t / D)), 13);
  },
  solids: stageSolids,
  hazards: stageHazards,
};
