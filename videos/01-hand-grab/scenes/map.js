// html: <div class="map"><div class="title"><div class="no">状況</div><div class="name">帰還先が、飛行制限区域の緩衝帯の中にあった</div><div class="sub">模式図（縮尺は正確ではない）</div></div><svg id="svg" viewBox="0 0 1280 720" width="1280" height="720"><!--include:map-base.svg--><path id="route" d="M60 300 C 260 300, 420 330, 560 420 L 640 470" fill="none" stroke="#f2c230" stroke-width="7" stroke-linecap="round"/><path d="M640 470 L 672 490" fill="none" stroke="#f2c230" stroke-width="7" stroke-dasharray="4 10" stroke-linecap="round" opacity=".7"/><g id="home"><circle cx="672" cy="490" r="18" fill="#1f9d55"/><text x="664" y="497" fill="#fff" font-weight="700" font-size="20">H</text></g><text id="homeLbl" x="700" y="508" class="lbl">ホームポイント（緩衝帯の中）</text><circle id="drone" cx="60" cy="300" r="13" fill="#24282d" stroke="#fff" stroke-width="4"/><g id="stop"><circle cx="640" cy="470" r="30" fill="none" stroke="#e0322b" stroke-width="4"/><text x="290" y="532" class="lbl red">境で止まり、車の上でホバリング</text></g><g id="why"><rect x="60" y="628" width="560" height="84" rx="6" fill="rgba(255,255,255,.92)"/><text x="80" y="662" class="lbl">車が障害物で、自動着陸できない</text><text x="80" y="696" class="lbl">帰還モードのままでは、手動操作を受け付けない</text></g></svg></div>
// Top-down sketch (not to scale) of why the drone stopped: the home point was inside the buffer zone of a restricted
// zone, so the return-to-home flight stopped at the buffer's edge, over the parking lot. An HTML beat: no 3D.
// Seconds, following the narration (sentence starts measured from its audio).
const MAP = { fly: [0.8, 13.0], home: 5.1, stop: 12.4, why: 20.6, fade_s: 0.5 };
const showAt = (id, t, at) => { document.getElementById(id).style.opacity = clamp((t - at) / MAP.fade_s); };

async function render(frame, totalFrames, fps) {
  const t = frame / fps, k = easeInOut(clamp((t - MAP.fly[0]) / (MAP.fly[1] - MAP.fly[0])));
  const route = document.getElementById('route'), length = route.getTotalLength(), p = route.getPointAtLength(length * k);
  route.style.strokeDasharray = `${length}`;
  route.style.strokeDashoffset = `${length * (1 - k)}`;
  document.getElementById('drone').setAttribute('cx', p.x);
  document.getElementById('drone').setAttribute('cy', p.y);
  showAt('stop', t, MAP.stop);
  showAt('homeLbl', t, MAP.home);
  showAt('why', t, MAP.why);
}
const clamp = (x) => Math.max(0, Math.min(1, x));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
