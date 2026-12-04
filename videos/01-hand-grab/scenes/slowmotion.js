// html: <canvas id="gl"></canvas><div class="title"><div class="no">スロー</div><div class="name">脚をつかむ手は回転面の下、バッテリーは上</div></div><div id="rate" class="tc">1/6 倍速</div><div id="dl" class="tag">—</div><div id="dr" class="tag">—</div><div id="lc" class="tag danger">接触</div>
// The reach again, slowed down, with the distance from each hand to the nearest spinning disc.
const SLOW_LABEL_DX = { L: -200, R: 180 };   // pixels: the two hands' labels side by side
const SLOW = { from: TL.reach[0] - 0.4, to: TL.reach[0] + 2.4 };  // timeline seconds shown, stretched over the beat

function showSlowContact(stage, world, t) {
  const c = world.firstContact, hit = sinceContact(world, t) >= 0;
  el('lc').style.opacity = hit ? 1 : 0;
  if (!c) return;
  el('lc').textContent = `${partLabelJa(c.a)}が回転面に入る`;
  pinLabel(stage, 'lc', world.dummy.worldOf(partOfCollider(c.a)), { anchor: 'above', dy: -30, dx: SLOW_LABEL_DX.R });
}

const SCENE = {
  build(root) {
    const world = buildStage(root);
    world.clock = (t) => lerp(SLOW.from, SLOW.to, clamp01(t / D));
    world.dimL = makeDimension({ color: COLORS.ink });
    world.dimR = makeDimension({ color: COLORS.danger });
    root.add(world.dimL.group, world.dimR.group);
    return world;
  },
  update: (world, t) => stageAt(world, t),
  view(stage, world, t) {
    orbit(stage, new THREE.Vector3(0.15, 2.0, 0.8), 1.9, lerp(70, 84, t / D), 10);
    el('rate').textContent = `1/${Math.round(D / (SLOW.to - SLOW.from))} 倍速`;
    showPartGap(stage, world, world.dimL, 'dl', 'handL', '脚をつかむ左手から回転面まで', SLOW_LABEL_DX.L);
    const hit = sinceContact(world, t) >= 0;
    if (hit) { world.dimR.group.visible = false; el('dr').style.opacity = 0; } else showPartGap(stage, world, world.dimR, 'dr', 'handR', '右手から回転面まで', SLOW_LABEL_DX.R);
    showSlowContact(stage, world, t);
  },
  solids: stageSolids,
  hazards: stageHazards,
  checks: (world) => selfContacts(world.dummy),
  allowed: gripOverlaps,
};
