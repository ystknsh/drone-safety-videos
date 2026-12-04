// html: <canvas id="gl"></canvas><div class="title"><div class="no">スロー（この再現のモデル）</div><div class="name">脚をつかむ手は回転面の下、バッテリーは上</div></div><div id="rate" class="tc">1/5 倍速</div><div id="dl" class="tag">—</div><div id="dr" class="tag">—</div><div id="lc" class="tag danger">接触</div><div id="cbArrow" class="arrow"></div><div id="cb" class="tag callout">バッテリー</div>
// The reach again, slowed down, with the distance from each hand to the nearest spinning disc.
const SLOW_LABEL_DX = { L: -200, R: 180 };   // pixels: the two hands' labels side by side
const BATTERY_CALLOUT = { dx: 170, dy: -70 };  // pixels from the battery's top: up and right, clear of the hand labels
// Timeline seconds from `from` on, played at `rate`; the contact then falls in the narration's last sentence.
const SLOW = { rate: 1 / 5, from: TL.reach[0] - 1.0 };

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
    world.clock = (t) => SLOW.from + SLOW.rate * t;
    world.dimL = makeDimension({ color: COLORS.ink });
    world.dimR = makeDimension({ color: COLORS.danger });
    root.add(world.dimL.group, world.dimR.group);
    return world;
  },
  update: (world, t) => stageAt(world, t),
  view(stage, world, t) {
    orbit(stage, new THREE.Vector3(0.15, 2.0, 0.8), 1.9, lerp(70, 84, t / D), 10);
    showPartGap(stage, world, world.dimL, 'dl', 'handL', '脚をつかむ左手から回転面まで', SLOW_LABEL_DX.L);
    const hit = sinceContact(world, t) >= 0;
    if (hit) { world.dimR.group.visible = false; el('dr').style.opacity = 0; } else showPartGap(stage, world, world.dimR, 'dr', 'handR', '右手から回転面まで', SLOW_LABEL_DX.R);
    showSlowContact(stage, world, t);
    pinCallout(stage, 'cb', DRONE_PARTS.battery(world.drone), { ...BATTERY_CALLOUT, opacity: hit ? 0 : clamp01(t / CALLOUT_FADE_S) });
  },
  solids: stageSolids,
  hazards: stageHazards,
  checks: (world) => selfContacts(world.dummy),
  allowed: gripOverlaps,
};
