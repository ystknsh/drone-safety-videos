// html: <canvas id="gl"></canvas><div class="title"><div class="no">ASSET 01</div><div class="name">機体の状態</div><div class="sub">停止・ガード付きで回転・羽根の破損（破片つき）を切り替えられる</div></div><div id="l0" class="tag">停止</div><div id="l1" class="tag">ガード付き・回転中</div><div id="l2" class="tag danger">羽根の破損と破片</div>
const SPACING_m = 1.2, FRAGMENT_AT = [0.5, 0.004, 0.5], MARK_R_m = 0.12;
function markBroken(root, drone, frag) {
  frag.updateMatrixWorld(true);
  const fragCentre = new THREE.Box3().setFromObject(frag).getCenter(new THREE.Vector3());
  const fragRing = makeZone(MARK_R_m, COLORS.danger);
  fragRing.position.set(fragCentre.x, 0, fragCentre.z);
  const rotorRing = makeZone(MARK_R_m * 2.2, COLORS.danger);
  rotorRing.position.y = DRONE.motor_h;
  drone.rotors[0].group.add(rotorRing);
  root.add(fragRing);
}
const SCENE = {
  build(root) {
    root.add(makeGround());
    const drones = [-1, 0, 1].map((i) => {
      const d = makeDrone();
      d.group.position.set(i * SPACING_m, d.landedHeight_m, 0);
      root.add(d.group);
      return d;
    });
    drones[1].setGuards(true);
    drones[2].setBroken(0, true);
    const frag = drones[2].fragment;
    frag.position.set(SPACING_m + FRAGMENT_AT[0], FRAGMENT_AT[1], FRAGMENT_AT[2]);
    frag.rotation.y = 0.8;
    root.add(frag);
    markBroken(root, drones[2], frag);
    return { drones };
  },
  update({ drones }, t) {
    drones[0].setSpin(0, 0);
    drones[1].setSpin(spinTurns(t), 1);
    drones[2].setSpin(0, 0);
  },
  view(stage, { drones }, t) {
    const k = easeIO(t / D);
    orbit(stage, new THREE.Vector3(0.15, 0.12, 0.15), lerp(3.7, 3.4, k), lerp(-10, 10, k), 30);
    drones.forEach((d, i) => pinLabel(stage, `l${i}`, d.group.position.clone().setY(-0.02), { anchor: 'below', dy: 30 }));
  },
  // landed machines must not touch each other
  solids: ({ drones }) => [[drones[0].group, drones[1].group], [drones[1].group, drones[2].group]],
};
