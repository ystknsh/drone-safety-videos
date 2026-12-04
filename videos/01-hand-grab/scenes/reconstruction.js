// html: <canvas id="gl"></canvas><div class="title"><div class="no">再現</div><div class="name">着陸脚をつかみ、バッテリーに手を伸ばす</div></div><div id="tc" class="tc">T+0.00s</div><div id="cap" class="tag caption">—</div><div id="cgArrow" class="arrow"></div><div id="cg" class="tag callout">着陸脚</div><div id="cbArrow" class="arrow"></div><div id="cb" class="tag callout">バッテリー</div><div id="lc" class="tag danger">接触</div>
// The reconstruction at real speed: the timeline in world.js, once through.
// [from second, caption], following the narration.
const CAPTIONS = [
  [0, '着陸脚を両手でつかむ'],
  [TL.pull[0], '車から離そうと引く'],
  [5.9, '機体は位置を保ち、動かない'],
  [9.3, '送信機を渡し、モーターを止めてもらおうとする'],
  [TL.reach[0] - 1.9, 'バッテリーを外そうと、右手を伸ばす'],
];
// Arrows name the parts as the narration reaches them: the landing gear while it is held, the battery once the
// hand goes for it (until the contact). Offsets in pixels from the part.
const CALLOUTS = {
  cg: { part: 'gear', from: 0.2, to: TL.reach[0] - 1.9, dx: 190, dy: 40 },
  cb: { part: 'battery', from: TL.reach[0] - 1.9, dx: 190, dy: -40 },
};

function showCallouts(stage, world, t) {
  const contact_s = world.firstContact ? world.firstContact.t : D;
  Object.entries(CALLOUTS).forEach(([id, c]) => {
    const opacity = calloutOpacity(t, c.from, c.to ?? contact_s);
    pinCallout(stage, id, DRONE_PARTS[c.part](world.drone), { dx: c.dx, dy: c.dy, opacity });
  });
}

const captionAt = (t) => CAPTIONS.filter(([from]) => t >= from).pop()[1];

function showInjury(stage, world, t) {
  const c = world.firstContact, hit = sinceContact(world, t) >= 0;
  el('lc').style.opacity = hit ? 1 : 0;
  if (!c) return;
  el('lc').textContent = `${partLabelJa(c.a)}: 腱と神経を損傷（重傷）`;
  pinLabel(stage, 'lc', world.dummy.worldOf(partOfCollider(c.a)), { anchor: 'above', dy: -34 });
}

const SCENE = {
  build: (root) => buildStage(root),
  update: (world, t) => stageAt(world, t),
  view(stage, world, t) {
    orbit(stage, new THREE.Vector3(0.1, 1.8, 0.7), 3.2, lerp(80, 92, t / D), 10);
    el('cap').textContent = sinceContact(world, t) >= 0 ? 'プロペラが右手に何度も当たる' : captionAt(t);
    showInjury(stage, world, t);
    showCallouts(stage, world, t);
    el('tc').textContent = `T+${t.toFixed(2)}s`;
  },
  solids: stageSolids,
  hazards: stageHazards,
  checks: (world) => selfContacts(world.dummy),
  allowed: gripOverlaps,
};
