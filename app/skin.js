// Interface skins: "classic" (ui.css, the 1.8.4 look) and "luxury" (ui-luxury.css: typography-first layout in OLED black and champagne gold). The choice is kept in localStorage 'g2p.skin'; only the chosen stylesheet is loaded,
// so an unused skin costs no RAM. The page picks the stylesheet before first paint (index.html); changing it later swaps the <link> and re-renders. The removed Typography and Gallery skins map to Luxury.
// Effects ("Hiệu ứng", localStorage 'g2p.fx' = 'on'): Luxury only; adds ui-luxury-fx.css (gradients, glow) as a second stylesheet, off by default because the TV's Chromium is slow with them.
(function () {
  const KEY = 'g2p.skin', FXKEY = 'g2p.fx', FILES = { classic: 'ui.css', luxury: 'ui-luxury.css' }, NAMES = { classic: 'Gốc', luxury: 'Luxury' }, LIST = ['classic', 'luxury'], FXFILE = 'ui-luxury-fx.css';
  const read = () => { try { const v = localStorage.getItem(KEY); return v === 'typo' || v === 'gallery' ? 'luxury' : Object.prototype.hasOwnProperty.call(FILES, v) ? v : 'classic'; } catch (e) { return 'classic'; } };
  const readFx = () => { try { return localStorage.getItem(FXKEY) === 'on'; } catch (e) { return false; } };
  let id = read(), fx = readFx();
  const applyFx = () => { const l = document.getElementById('fxcss'), want = fx && id === 'luxury'; if (want && !l) { const n = document.createElement('link'); n.id = 'fxcss'; n.rel = 'stylesheet'; n.href = FXFILE; document.head.appendChild(n); } else if (!want && l) l.remove(); };
  const S = {
    get id() { return id; }, is: x => id === x, rich: () => id !== 'classic',   /* every skin except the classic one uses the typography-style markup */ names: NAMES, list: LIST, files: FILES, fxFile: FXFILE,
    fx: () => fx, setFx(on) { fx = !!on; try { localStorage.setItem(FXKEY, fx ? 'on' : 'off'); } catch (e) {} applyFx(); },
    set(v, done) {
      if (!FILES[v] || v === id) { if (done) done(); return; }
      id = v; try { localStorage.setItem(KEY, v); } catch (e) {}
      const l = document.getElementById('skincss'); let fin = false; const end = () => { if (fin) return; fin = true; applyFx(); if (done) done(); };
      if (!l) return end(); l.onload = end; l.onerror = end; setTimeout(end, 800); l.setAttribute('href', FILES[v]);
    },
    next() { return LIST[(LIST.indexOf(id) + 1) % LIST.length]; },
  };
  (self.G2P = self.G2P || {}).skin = S;
})();
