// html: <div class="map"><div class="title"><div class="no">正しい手順 1</div><div class="name">飛行前に、帰る先を制限区域から離す</div><div class="sub">模式図（縮尺は正確ではない）</div></div><svg id="svg" viewBox="0 0 1280 720" width="1280" height="720"><!--include:map-base.svg--><path id="check" d="M640 170 H1160 V650 H640 Z" fill="rgba(224,50,43,.12)" stroke="#e0322b" stroke-width="12" opacity="0"/><g id="oldHome"><circle cx="672" cy="490" r="18" fill="#8a9097"/><text x="664" y="497" fill="#fff" font-weight="700" font-size="20">H</text><path id="cross" d="M654 472 L690 508 M690 472 L654 508" stroke="#e0322b" stroke-width="5" stroke-linecap="round" opacity="0"/><text x="700" y="508" class="lbl">元のホームポイント（緩衝帯の中）</text></g><path id="move" d="M650 500 C 520 650, 300 640, 196 576" fill="none" stroke="#1f9d55" stroke-width="5" stroke-dasharray="10 8" opacity="0"/><g id="newHome" opacity="0"><circle cx="180" cy="566" r="22" fill="#1f9d55"/><text x="170" y="574" fill="#fff" font-weight="700" font-size="24">H</text><rect x="40" y="600" width="560" height="112" rx="6" fill="rgba(255,255,255,.92)"/><text x="60" y="634" class="lbl">着陸地点とホームポイントを、</text><text x="60" y="668" class="lbl">制限区域から離れた場所に</text></g><path id="route" d="M520 120 C 380 140, 240 300, 180 540" fill="none" stroke="#f2c230" stroke-width="7" stroke-linecap="round"/><circle id="drone" cx="520" cy="120" r="13" fill="#24282d" stroke="#fff" stroke-width="4" opacity="0"/><g id="landed" opacity="0"><circle cx="180" cy="566" r="36" fill="none" stroke="#1f9d55" stroke-width="4"/><text x="60" y="702" class="lbl" fill="#1f9d55" style="fill:#1f7a45">→ 境で止まらず、帰って着陸できる</text></g></svg></div>
// The first safe step, on the same top-down sketch as the "map" beat: check the restricted zone, move the home point
// (and landing spot) out of it, and the return flight is no longer stopped at the buffer's edge. An HTML beat.
// Seconds, following the narration (sentence parts measured from its audio).
const PREVENT = { check: [1.9, 3.6], move: [4.1, 6.6], fly: [6.9, 10.2], landed: 10.0, fade_s: 0.5 };
const showAt = (id, t, at) => { document.getElementById(id).style.opacity = clamp((t - at) / PREVENT.fade_s); };

function pulseCheck(t) {
  const [from, to] = PREVENT.check, inside = t >= from && t <= to;
  document.getElementById('check').style.opacity = inside ? 0.45 + 0.55 * Math.abs(Math.sin((t - from) * Math.PI * 1.5)) : 0;
}

function drawLine(id, k) {
  const line = document.getElementById(id), length = line.getTotalLength();
  line.style.strokeDasharray = `${length}`;
  line.style.strokeDashoffset = `${length * (1 - k)}`;
  return line.getPointAtLength(length * k);
}

async function render(frame, totalFrames, fps) {
  const t = frame / fps;
  pulseCheck(t);
  const moveK = easeInOut(clamp((t - PREVENT.move[0]) / (PREVENT.move[1] - PREVENT.move[0])));
  drawLine('move', moveK);
  document.getElementById('move').style.opacity = moveK > 0 ? 1 : 0;
  document.getElementById('oldHome').style.opacity = 1 - 0.6 * moveK;
  showAt('cross', t, PREVENT.move[0]);
  showAt('newHome', t, PREVENT.move[1] - PREVENT.fade_s);
  const flyK = easeInOut(clamp((t - PREVENT.fly[0]) / (PREVENT.fly[1] - PREVENT.fly[0])));
  const p = drawLine('route', flyK), drone = document.getElementById('drone');
  drone.setAttribute('cx', p.x);
  drone.setAttribute('cy', p.y);
  drone.style.opacity = t >= PREVENT.fly[0] ? 1 : 0;
  showAt('landed', t, PREVENT.landed);
}
const clamp = (x) => Math.max(0, Math.min(1, x));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
