// html: <canvas id="gl"></canvas><div class="title"><div class="no">ASSET 02</div><div class="name">ダミー人形</div><div class="sub">衝突試験用の人形。関節を曲げられ、当たった部位を赤く光らせる</div></div><div id="lh" class="tag danger">当たった部位の表示（例: 右手）</div>
const ORBIT_R_m = 3.7, ORBIT_EL_DEG = 10, CENTRE_Y_m = 0.95, HIT_FROM_S = 2.5, PULSE_HZ = 1.2;
const SCENE = {
  build(root) {
    root.add(makeGround());
    const dummy = makeDummy();
    root.add(dummy.group);
    return { dummy };
  },
  update({ dummy }, t) {
    dummy.pose({ elbowR: [-35, 0, 0], shoulderR: [-20, 0, -10] });
    const k = seg(t, HIT_FROM_S, HIT_FROM_S + 0.4);
    dummy.hit('handR', k * (0.75 + 0.25 * Math.sin(t * Math.PI * 2 * PULSE_HZ)));
  },
  view(stage, { dummy }, t) {
    orbit(stage, new THREE.Vector3(0, CENTRE_Y_m, 0), ORBIT_R_m, 25 + 300 * (t / D), ORBIT_EL_DEG);
    pinLabel(stage, 'lh', dummy.worldOf('handR'), { anchor: 'above', dy: -24 });
    el('lh').style.opacity = seg(t, HIT_FROM_S, HIT_FROM_S + 0.4);
  },
  // the bent arm must not pass through the torso
  solids: () => [],
  checks: ({ dummy }) => selfContacts(dummy),
};
