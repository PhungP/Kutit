// Interface skins: "classic" (ui.css, the 1.8.4 look), "typo" (ui-typo.css, typography-first) and "gallery" (ui-gallery.css: it @imports ui-typo.css and restyles it). The choice is kept in localStorage 'g2p.skin'; only the chosen stylesheet is loaded,
// so an unused skin costs no RAM. The page picks the stylesheet before first paint (index.html); changing it later swaps the <link> and re-renders.
(function () {
  const KEY = 'g2p.skin', FILES = { classic: 'ui.css', typo: 'ui-typo.css', gallery: 'ui-gallery.css' }, NAMES = { classic: 'Gốc', typo: 'Typography', gallery: 'Gallery' }, LIST = ['classic', 'typo', 'gallery'];
  const read = () => { try { const v = localStorage.getItem(KEY); return Object.prototype.hasOwnProperty.call(FILES, v) ? v : 'classic'; } catch (e) { return 'classic'; } };
  let id = read();
  const S = {
    get id() { return id; }, is: x => id === x, rich: () => id !== 'classic',   /* every skin except the classic one uses the typography-style markup */ names: NAMES, list: LIST, files: FILES,
    set(v, done) {
      if (!FILES[v] || v === id) { if (done) done(); return; }
      id = v; try { localStorage.setItem(KEY, v); } catch (e) {}
      const l = document.getElementById('skincss'); let fin = false; const end = () => { if (fin) return; fin = true; if (done) done(); };
      if (!l) return end(); l.onload = end; l.onerror = end; setTimeout(end, 800); l.setAttribute('href', FILES[v]);
    },
    next() { return LIST[(LIST.indexOf(id) + 1) % LIST.length]; },
  };
  (self.G2P = self.G2P || {}).skin = S;
})();
