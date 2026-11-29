// DOM helper + D-pad focus manager (spatial). No animation; focus is always visible.
(function () {
  // Every string shown on screen passes through tr() (interface language); data attributes used as keys (data-key, id, class) are left alone.
  const TR = k => (self.G2P && self.G2P.i18n ? self.G2P.i18n.tr(k) : k), TRATTR = { 'aria-label': 1, alt: 1, title: 1, placeholder: 1 };
  const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = TR(v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v !== undefined && v !== null) e.setAttribute(k, v === true ? '' : (TRATTR[k] ? TR(String(v)) : v)); } for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(TR(String(k)))); return e; };
  const Focus = {
    cur: null, root: document,
    items() { return [...document.querySelectorAll('.f:not(.disabled)')].filter(e => e.offsetParent !== null && (!Focus.scope || Focus.scope.contains(e))); },
    set(el) { if (Focus.cur) Focus.cur.classList.remove('focus'); Focus.cur = el; if (el) { el.classList.add('focus'); try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {} } try { self.G2P.ui.focusMarquee(el); } catch (e) {} },
    key() { return Focus.cur ? Focus.cur.getAttribute('data-key') : null; },
    restore(key) { const all = Focus.items(); const el = (key && all.find(e => e.getAttribute('data-key') === key)) || all.find(e => e.hasAttribute('data-first')) || all[0]; Focus.set(el || null); },
    move(dir, zone) {
      const all = Focus.items().filter(e => !zone || zone.contains(e) || e === Focus.cur); if (!all.length) return; if (!Focus.cur || !all.includes(Focus.cur)) return Focus.set(all[0]);
      const r = Focus.cur.getBoundingClientRect(); let best = null, bs = Infinity;
      for (const e of all) { if (e === Focus.cur) continue; const b = e.getBoundingClientRect(); let p, s;
        const gx = Math.max(0, b.left - r.right, r.left - b.right), gy = Math.max(0, b.top - r.bottom, r.top - b.bottom);   // edge gaps: wide elements are handled by overlap, not centre distance
        const sameRow = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) >= 0.5 * Math.min(r.height, b.height);
        if (dir === 'right') { if (!sameRow || b.left + b.width / 2 <= r.left + r.width / 2) continue; p = Math.max(0, b.left - r.right); s = 0; }
        else if (dir === 'left') { if (!sameRow || b.left + b.width / 2 >= r.left + r.width / 2) continue; p = Math.max(0, r.left - b.right); s = 0; }
        else if (dir === 'down') { if (b.top < r.bottom - 8 && b.top + b.height / 2 <= r.top + r.height / 2) continue; p = Math.max(0, b.top - r.bottom); s = gx; }
        else { if (b.bottom > r.top + 8 && b.top + b.height / 2 >= r.top + r.height / 2) continue; p = Math.max(0, r.top - b.bottom); s = gx; }
        const sc = p + 4 * s + (s === 0 ? 0 : 40); if (sc < bs) { bs = sc; best = e; } }
      if (best) Focus.set(best); return !!best;
    },
    activate() { if (Focus.cur) Focus.cur.click(); },
  };
  // One <img> element per cover URL, reused across re-renders: re-creating the element on every screen refresh makes the picture blink (and re-requests it).
  // The old screen is discarded right after the new one is built, so a cached element is simply moved. Within ONE render the same URL may be wanted twice
  // (same art on two tiles): the first gets the cached element, the others a fresh <img>. main.js calls coverReset() at the start of each render.
  const imgs = new Map(); let used = new Set(); const coverReset = () => { used = new Set(); };
  const badUntil = new Map(), markBad = url => { badUntil.set(url, Date.now() + 20000); if (badUntil.size > 200) badUntil.delete(badUntil.keys().next().value); };   // a picture that failed is not asked for again for 20 s (re-asking on every render made the tiles blink)
  // Every <img> fades in when loaded (160 ms) and a picture that is not (nearly) square is shown whole on a dark ground instead of being cropped. Cached, already-loaded elements keep their classes, so they appear at once.
  const wireImg = (im, url, persist) => { im.classList.add('fd'); const ok = () => { im.classList.add('ld'); if (im.naturalWidth && im.naturalHeight && Math.abs(im.naturalWidth / im.naturalHeight - 1) > 0.08) im.classList.add('fit'); };
    im.addEventListener('load', ok); im.addEventListener('error', () => { im.remove(); if (persist) imgs.delete(url); markBad(url); }); if (im.complete && im.naturalWidth) ok(); return im; };
  const coverImg = (url, max = 40) => {
    const bad = badUntil.get(url); if (bad && bad > Date.now()) return null;
    if (used.has(url)) return wireImg(Object.assign(document.createElement('img'), { alt: '', src: url, decoding: 'async' }), url, false); used.add(url);
    let im = imgs.get(url); if (im) { imgs.delete(url); imgs.set(url, im); return im; }
    im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.src = url; wireImg(im, url, true); imgs.set(url, im); while (imgs.size > max) imgs.delete(imgs.keys().next().value); return im;
  };
  // Long text that scrolls instead of being cut off: marquee(text, class) builds the box; fitMarquee() (called after each render) starts the motion only where the text really overflows.
  const marquee = (text, cls, extra) => h('div', Object.assign({ class: (cls ? cls + ' ' : '') + 'mqwrap' }, extra || {}), h('span', { class: 'mq', text }));
  const fitMarquee = (root) => { try { for (const w of (root || document).querySelectorAll('.mqwrap')) { const s = w.firstElementChild; if (!s) continue; s.classList.remove('run'); s.style.removeProperty('--d'); const d = s.offsetWidth - w.clientWidth; if (w.clientWidth > 0 && d > 4) { s.style.setProperty('--d', -d + 'px'); s.style.setProperty('--t', Math.max(5, d / 70 + 2).toFixed(1) + 's'); s.classList.add('run'); } } } catch (e) {} };
  // Focus marquee: only the focused tile/row slides its long title (.mqf > .mq); everything else stays cut with an ellipsis. Speed ≈ 70 px/s, pauses at both ends (same keyframes as fitMarquee).
  const focusMarquee = el => { for (const s of document.querySelectorAll('.mqf .mq.run')) s.classList.remove('run'); if (!el) return;
    for (const w of el.querySelectorAll('.mqf')) { const s = w.firstElementChild; if (!s) continue; const d = s.scrollWidth - w.clientWidth; if (w.clientWidth > 0 && d > 4) { s.style.setProperty('--d', -d + 'px'); s.style.setProperty('--t', Math.max(5, d / 70 + 2).toFixed(1) + 's'); s.classList.add('run'); } } };
  const U = { h, Focus, coverImg, coverReset, marquee, fitMarquee, focusMarquee };
  if (typeof module !== 'undefined' && module.exports) module.exports = U; else (self.G2P = self.G2P || {}).ui = U;
})();
