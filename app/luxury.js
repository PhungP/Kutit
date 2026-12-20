// Pure Listening and Ambient (Luxury skin and, via the "Nghe thuần" button, the classic skin): "Nghe thuần" (Pure Listening: full black, cover, title) and "Môi trường" (Ambient: round cover, dimmer), both with a quiet visualizer in five styles.
// The visualizer is DECORATIVE: the music plays on the speaker, so the TV has no audio signal to analyse. It only moves while a track is playing, stays dim for the OLED and stands still when the TV asks for reduced motion.
// Keys: OK / Right = next style, Left = previous style, Up/Down = switch Pure <-> Ambient, Back = leave; Play/Pause and the other media keys keep working.
(function () {
  const STYLES = ['waveform', 'bars', 'spectrum', 'circle', 'ambient'], LABEL = { waveform: 'Sóng tối giản', bars: 'Cột tần số', spectrum: 'Phổ tần', circle: 'Vòng tròn', ambient: 'Ánh sáng môi trường' };
  const GOLD = '#cba36b'; const tone = () => { try { return self.G2P.skin.is('luxury') ? GOLD : (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || GOLD); } catch (e) { return GOLD; } };   // gold in Luxury, the skin's own accent in the classic skin
  // Pure helpers (unit-tested): level 0..1 of band i at time t (ms), a smooth deterministic mix of sines capped at peak; next/previous style.
  function level(i, t, peak) { const x = t / 1000; const v = 0.5 + 0.25 * Math.sin(x * 1.7 + i * 0.63) + 0.15 * Math.sin(x * 2.9 + i * 1.31) + 0.1 * Math.sin(x * 0.7 + i * 0.21); return Math.max(0.04, Math.min(1, v)) * (peak || 1); }
  const next = (s, d) => STYLES[(STYLES.indexOf(s) + d + STYLES.length) % STYLES.length];
  function draw(g, style, t, on, W, H, TONE) {
    TONE = TONE || GOLD; g.clearRect(0, 0, W, H); const k = on ? 1 : 0.15; g.lineWidth = 2; g.strokeStyle = TONE; g.fillStyle = TONE; g.globalAlpha = 0.7;
    if (style === 'waveform') { g.beginPath(); for (let x = 0; x <= 1920; x += 8) { const y = 900 + (level(x / 40, t, 1) - 0.5) * 120 * k * Math.sin(x / 1920 * Math.PI); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    else if (style === 'bars') { for (let i = 0; i < 64; i++) { const h = 8 + level(i, t, 1) * 110 * k; g.fillRect(480 + i * 15, 940 - h, 6, h); } }
    else if (style === 'spectrum') { g.beginPath(); g.moveTo(360, 940); for (let i = 0; i <= 96; i++) g.lineTo(360 + i * 15.6, 940 - level(i * 0.5, t, 1) * 130 * k * (1 - Math.abs(i - 48) / 80)); g.lineTo(1860, 940); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 0.8; g.stroke(); }
    else if (style === 'circle') { g.translate(960, 350); for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2, r0 = 250, r1 = r0 + 8 + level(i, t, 1) * 60 * k; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke(); } g.setTransform(1, 0, 0, 1, 0, 0); }
    else { for (let j = 0; j < 3; j++) { const r = 330 + j * 90 + Math.sin(t / 2600 + j) * 18 * k; g.globalAlpha = 0.16 - j * 0.04; g.beginPath(); g.arc(960, 350, r, 0, Math.PI * 2); g.stroke(); } }
    g.globalAlpha = 1;
  }
  const L = { STYLES, LABEL, level, next, draw, active: null };
  if (typeof document !== 'undefined' && typeof module === 'undefined') {
    const still = () => { try { return !!(self.matchMedia && self.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
    function close() { const a = L.active; if (!a) return; clearInterval(a.timer); a.el.remove(); L.active = null; }
    function open(c, mode) {
      if (L.active) close(); if (!c.s.track) return;
      let style = 'bars'; try { style = localStorage.getItem('g2p.luxstyle') || 'bars'; } catch (e) {} if (STYLES.indexOf(style) < 0) style = 'bars';
      const { h } = self.G2P.ui, tr = self.G2P.i18n.tr, cv = h('canvas', {}); cv.width = 1920; cv.height = 1080; const g = cv.getContext('2d');
      const art = h('div', { class: 'lux-art' }), k = h('div', { class: 'lux-k' }), tt = h('div', { class: 'lux-h' }), ar = h('div', { class: 'lux-a' }), fm = h('div', { class: 'lux-f' }), bar = h('i'), vz = h('div', { class: 'lux-vz' });
      const el = h('div', { id: 'lux', class: mode }, h('div', { class: 'lux-in' }, cv, art, h('div', { class: 'lux-t' }, k, tt, ar, fm), h('div', { class: 'lux-p' }, bar), vz, h('div', { class: 'lux-hint', text: 'OK ◀ ▶ đổi kiểu hiệu ứng · ▲ ▼ Nghe thuần ↔ Môi trường · Back thoát' })));
      document.body.appendChild(el); const st = { el, mode, timer: 0 }; L.active = st; let shown = '';
      const info = () => { const t = c.s.track; if (!t) return close(); const sig = t.id + '|' + st.mode; if (sig !== shown) { shown = sig; el.className = st.mode; art.textContent = ''; const u = c.coverUrl(t), im = u && self.G2P.ui.coverImg(u, 8); if (im) art.appendChild(im);
          k.textContent = tr(st.mode === 'pure' ? 'Nghe thuần' : 'Môi trường'); tt.textContent = t.title || ''; ar.textContent = [t.artist, t.album].filter(Boolean).join(' · ');
          const dsd = t.fmt === 'dsf' || t.fmt === 'dff'; fm.textContent = [String(t.fmt || '').toUpperCase(), dsd ? 'DSD' : (t.bits && t.sr ? t.bits + '-bit / ' + (t.sr / 1000) + ' kHz' : '')].filter(Boolean).join('  ·  '); }
        bar.style.width = (c.s.duration ? Math.min(100, c.s.position / c.s.duration * 100) : 0) + '%'; vz.textContent = tr(LABEL[style]); };
      const frame = () => { info(); if (!L.active) return; draw(g, style, Date.now(), ['Playing', 'Buffering'].indexOf(c.pb.state) >= 0 && !still(), 1920, 1080, tone()); };
      st.timer = setInterval(frame, 66); st.setStyle = d => { style = next(style, d); try { localStorage.setItem('g2p.luxstyle', style); } catch (e) {} frame(); }; st.setMode = m => { st.mode = m; frame(); }; frame();
    }
    // capture phase: while the layer is up it owns the keys (media keys fall through so Play/Pause, Stop and seek still work)
    document.addEventListener('keydown', e => { const a = L.active; if (!a) return; const k = e.keyCode; if ([415, 19, 413, 417, 412, 10252].indexOf(k) >= 0) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (k === 10009 || k === 27 || k === 8) close(); else if (k === 13 || k === 39) a.setStyle(1); else if (k === 37) a.setStyle(-1); else if (k === 38 || k === 40) a.setMode(a.mode === 'pure' ? 'ambient' : 'pure'); }, true);
    L.open = open; L.close = close;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else (self.G2P = self.G2P || {}).luxury = L;
})();
