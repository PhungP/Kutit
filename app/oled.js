// OLED burn-in protection for the QD-OLED TV: slow pixel shift, dim after idle, then a black screensaver with a moving "now playing" line. Any key wakes it (and is swallowed).
(function () {
  const DEF = { shiftMax: 6, shiftEveryMs: 60000, dimAfterMs: 5 * 60000, saverAfterMs: 15 * 60000, moveEveryMs: 20000 };
  // Pure helpers (unit-tested)
  function stage(idleMs, cfg = DEF) { return idleMs >= cfg.saverAfterMs ? 'saver' : idleMs >= cfg.dimAfterMs ? 'dim' : 'active'; }
  const ORBIT = [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];   // 9-point orbit, scaled by shiftMax; changes once per shiftEveryMs
  function shift(nowMs, cfg = DEF) { const p = ORBIT[Math.floor(nowMs / cfg.shiftEveryMs) % ORBIT.length]; return { x: p[0] * cfg.shiftMax, y: p[1] * cfg.shiftMax }; }
  // Position of the saver text inside a w*h screen for a text box tw*th, a different spot each moveEveryMs (golden-ratio walk, never touches the edges).
  function saverPos(nowMs, w, h, tw, th, cfg = DEF) { const n = Math.floor(nowMs / cfg.moveEveryMs), fr = v => v - Math.floor(v), m = 80; return { x: Math.round(m + fr(n * 0.61803398875) * Math.max(0, w - tw - 2 * m)), y: Math.round(m + fr(n * 0.41421356237 + 0.3) * Math.max(0, h - th - 2 * m)) }; }
  const O = { DEF, stage, shift, saverPos };
  if (typeof document !== 'undefined' && typeof module === 'undefined') {
    let cfg = Object.assign({}, DEF), last = Date.now(), cur = 'active', getText = () => '', sv = null, enabled = true;
    try { enabled = localStorage.getItem('g2p.oled') !== 'off'; } catch (e) {}
    const app = () => document.getElementById('app');
    function apply() {
      const a = app(); if (!a) return; const now = Date.now(); const st = enabled ? stage(now - last, cfg) : 'active';
      const s = enabled ? shift(now, cfg) : { x: 0, y: 0 }; a.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px)';
      document.body.classList.toggle('oled-dim', st === 'dim');
      if (st === 'saver') {
        if (!sv) { sv = document.createElement('div'); sv.id = 'oled-saver'; sv.appendChild(document.createElement('div')); document.body.appendChild(sv); }
        const t = sv.firstChild, txt = getText() || 'KutitPlay'; if (t.textContent !== txt) t.textContent = txt; const p = saverPos(now, 1920, 1080, Math.min(1000, t.offsetWidth || 600), t.offsetHeight || 120, cfg); t.style.left = p.x + 'px'; t.style.top = p.y + 'px';
      } else if (sv) { sv.remove(); sv = null; }
      cur = st;
    }
    O.touch = () => { last = Date.now(); if (cur !== 'active') apply(); };
    O.init = o => { if (o && o.getText) getText = o.getText; setInterval(apply, 1000); apply(); };
    O.enabled = () => enabled; O.setEnabled = on => { enabled = !!on; try { localStorage.setItem('g2p.oled', on ? 'on' : 'off'); } catch (e) {} last = Date.now(); apply(); };
    // Capture phase so it runs before the app's own key handling; a key that wakes the screen is swallowed (media keys still work).
    document.addEventListener('keydown', e => { const wasIdle = cur !== 'active'; O.touch(); const media = [415, 19, 413, 417, 412, 10252].includes(e.keyCode); if (wasIdle && !media) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    document.addEventListener('mousemove', () => O.touch());
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = O; else (self.G2P = self.G2P || {}).oled = O;
})();
