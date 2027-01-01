// Now Playing screen: artwork, title/artist/album, speaker status, focusable seek bar, one row of main controls, one row of secondary actions,
// plus the queue view and the track Details text. Reads controller state only; every action goes through the existing controller methods.
(function () {
  const { h } = self.G2P.ui;
  const SEEK_STEP = 10;
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // Inline SVG icons (24x24 viewBox, currentColor) so they render the same on every TV font set.
  const P = {
    prev: '<path d="M6 5h2v14H6zM20 5v14L9.5 12z"/>', next: '<path d="M16 5h2v14h-2zM4 5v14l10.5-7z"/>', play: '<path d="M7 4.5v15L19.5 12z"/>', pause: '<path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/>',
    shuffle: '<path d="M16 4h5v5l-1.8-1.8L14 12.4l5.2 5.2L21 15.8V21h-5l1.8-1.8-5.3-5.3-5.5 5.5L5.6 18l5.5-5.5L5.6 7 7 5.6l5.5 5.5 5.3-5.3z"/>',
    repeat: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2zM17 17H7v-3l-4 4 4 4v-3h12v-6h-2z"/>', heart: '<path d="M12 20.5l-1.3-1.2C5.9 15 3 12.4 3 9.2 3 6.6 5 4.6 7.5 4.6c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2C18 4.6 20 6.6 20 9.2c0 3.200-2.900 5.800-7.700 10.100z" fill="none" stroke="currentColor" stroke-width="2"/>',
    heartOn: '<path d="M12 20.5l-1.3-1.2C5.9 15 3 12.4 3 9.2 3 6.6 5 4.6 7.5 4.6c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2C18 4.6 20 6.6 20 9.2c0 3.200-2.900 5.800-7.700 10.100z"/>',
    queue: '<path d="M3 6h14v2H3zM3 11h14v2H3zM3 16h9v2H3zM17 14v6l5-3z"/>', vol: '<path d="M4 9h4l5-4v14l-5-4H4zM16 8.500c1.800 1.700 1.800 5.300 0 7M18.500 6c3.200 3.200 3.200 9.800 0 13" fill="none" stroke="currentColor" stroke-width="2"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2"/>', info: '<path d="M12 2a10 10 0 100 20 10 10 0 000-20zm-1 5h2v2h-2zm0 4h2v6h-2z"/>',
    lyrics: '<path d="M4 5h16v2H4zM4 9h16v2H4zM4 13h10v2H4zM4 17h13v2H4z"/>',
    home: '<path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3z"/>', lists: '<path d="M3 6h14v2H3zM3 11h14v2H3zM3 16h8v2H3zM19 10v7.5a2.5 2.5 0 11-2-2.450V10z"/>', src: '<path d="M3 5h7l2 2h9v12H3z"/>',
    upnp: '<path d="M4 10h2.500v4H4zM8.500 6h2.500v12H8.500zM13 3h2.500v18H13zM17.500 8H20v8h-2.500z"/>',
    spk: '<path d="M7 3h10a1 1 0 011 1v16a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1zm5 9a3 3 0 100 6 3 3 0 000-6zm0-6a1.500 1.500 0 100 3 1.500 1.500 0 000-3z"/>',
    set: '<circle cx="12" cy="12" r="3.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900L7 7M17 17l2.100 2.100M19.100 4.900L17 7M7 17l-2.100 2.100" stroke="currentColor" stroke-width="2"/>', np: '<path d="M5 12h3v8H5zM10.500 6h3v14h-3zM16 9h3v11h-3z"/>',
    pure: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" />',
    ambient: '<circle cx="12" cy="12" r="2.4"/><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".7"/>',
    plus: '<path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/>', addlist: '<path d="M3 6h12v2H3zM3 11h12v2H3zM3 16h7v2H3zM17 13h2v3h3v2h-3v3h-2v-3h-3v-2h3z"/>',
    note: '<path d="M9 18V5l11-2v13M9 18a3 3 0 11-3-3 3 3 0 013 3zm11-2a3 3 0 11-3-3 3 3 0 013 3z" fill="none" stroke="currentColor" stroke-width="1.500"/>',
  };
  const ico = (n, cls) => { const s = document.createElement('span'); s.className = 'ico' + (cls ? ' ' + cls : ''); s.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (P[n] || '') + '</svg>'; return s; };
  const cbtn = (key, icon, cap, fn, o = {}) => h('div', { class: 'f cbtn' + (o.big ? ' big' : '') + (o.on ? ' on' : '') + (o.disabled ? ' disabled' : ''), 'data-key': key, ...(o.first ? { 'data-first': '' } : {}), onclick: fn, role: 'button', 'aria-label': cap }, ico(icon), o.big ? null : h('span', { class: 'cap', text: cap }));
  const REP_LABEL = { off: 'Lặp: tắt', all: 'Lặp: tất cả', one: 'Lặp: 1 bài' };

  function cover(c, t) {
    const art = h('div', { class: 'art' }, ico('note', 'art-ph')), u = c.coverUrl(t);
    const im = u && self.G2P.ui.coverImg(u, 16); if (im) art.appendChild(im);
    return art;
  }
  // Format chips come only from what the file itself reports (tags/headers); nothing is guessed. "Hi-Res" uses the same rule as the Hi-res smart list.
  function fmtChips(t) { if (!t) return null; const out = [], dsd = t.fmt === 'dsf' || t.fmt === 'dff', hires = dsd || t.bits >= 24 || t.sr > 48000;
    const name = dsd ? (t.sr ? dsdName(t.sr) : 'DSD') : String(t.fmt || '').toUpperCase(); if (name) out.push(h('span', { class: 'chip', text: name })); if (!dsd && t.bits) out.push(h('span', { class: 'chip', text: t.bits + '-bit' })); if (!dsd && t.sr) out.push(h('span', { class: 'chip', text: (t.sr / 1000).toString().replace('.', ',') + ' kHz' }));
    if (hires) out.push(h('span', { class: 'chip hi', text: 'Hi-Res' })); return out.length ? h('div', { class: 'fmtrow' }, ...out) : null; }
  const vbtn = (key, sym, label, fn, disabled) => h('div', { class: 'f cbtn vbtn' + (disabled ? ' disabled' : ''), 'data-key': key, onclick: fn, role: 'button', 'aria-label': label }, h('span', { class: 'vsym', text: sym }));
  function render(c, ui) {
    if (ui.npView === 'queue') return queueScreen(c, ui);
    if (ui.npView === 'lyrics') return lyricsScreen(c, ui);
    if (self.G2P.skin.rich()) return renderTypo(c, ui);
    const t = c.s.track, d = c.selected, st = c.pb.state, active = ['Playing', 'Buffering', 'Seeking', 'Preparing'].includes(st), can = !!d && !!t;
    const pct = c.s.duration ? Math.min(100, (c.s.position / c.s.duration) * 100) : 0;
    const tone = st === 'Playing' ? 'ok' : (st === 'Error' || st === 'Disconnected') ? 'bad' : 'warn';
    const fav = !!(t && c.lib.get(t.id)), isFav = fav && c.lib.isFav(t.id), volTxt = c.s.volume === null ? '--' : (c.s.mute ? 'Tắt' : String(c.s.volume));
    const info = h('div', { class: 'info' },
      self.G2P.ui.marquee(t ? t.title : 'Chưa phát bài nào', 'title'),
      self.G2P.ui.marquee(t ? (t.artist || 'Không rõ nghệ sĩ') : 'Chọn nhạc trong Thư viện', 'artist'),
      t && t.album ? self.G2P.ui.marquee(t.album, 'album') : null,
      fmtChips(t),
      h('div', { class: 'f seek' + (can ? '' : ' disabled'), 'data-key': 'seek', role: 'slider', 'aria-label': 'Tua', 'aria-valuenow': Math.round(pct) }, h('div', { class: 'bar' }, h('i', { style: 'width:' + pct + '%' }))),
      h('div', { class: 'time' }, h('span', { text: fmt(c.s.position) }), h('span', { text: c.s.duration ? fmt(c.s.duration) : '--:--' })),
      h('div', { class: 'ctlrow main' },
        cbtn('shf', 'shuffle', 'Ngẫu nhiên', () => c.toggleShuffle(), { on: c.q.shuffle }), cbtn('prev', 'prev', 'Trước', () => c.prev(), { disabled: !can }),
        cbtn('play', active ? 'pause' : 'play', active ? 'Tạm dừng' : 'Phát', () => c.togglePlay(), { big: true, first: true, disabled: !d }), cbtn('next', 'next', 'Sau', () => c.next(), { disabled: !can }),
        cbtn('rep', 'repeat', REP_LABEL[c.q.repeat], () => c.cycleRepeat(), { on: c.q.repeat !== 'off' })),
    );
    const subRow = h('div', { class: 'ctlrow sub' },
        h('div', { class: 'grp' },
          cbtn('fav', isFav ? 'heartOn' : 'heart', isFav ? 'Đã thích' : 'Yêu thích', () => { if (c.lib.toggleFav(t.id) !== undefined) { c.lib.saveUser(); ui.refresh('fav'); } }, { on: isFav, disabled: !fav }),
          cbtn('queue', 'queue', 'Hàng đợi', () => ui.openQueue(), { disabled: !c.q.length }), cbtn('lyr', 'lyrics', 'Lời', () => ui.openLyrics(), { disabled: !t }),
          cbtn('details', 'info', 'Chi tiết', () => ui.details(t), { disabled: !t }), cbtn('pure', 'pure', 'Nghe thuần', () => self.G2P.luxury.open(c, 'pure'), { disabled: !t })),
        h('div', { class: 'grp vgrp', role: 'group', 'aria-label': 'Loa và âm lượng' }, spkBlock(c), volBar(c, false, true)));
    return h('div', { class: 'np' }, h('div', { class: 'npbody' }, cover(c, t), info), subRow);
  }
  // ---- Typography skin (ui-typo.css): big wrapping title, artwork on the right, "Up next" strip, clock. Same controls and data-keys as the classic screen.
  const clock = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  // Audio line: only what the file itself reports (tags/headers), set as small tracked capitals separated by "/". "HI-RES" uses the same rule as the Hi-res smart list. Nothing is guessed.
  function fmtMeta(t) { const box = h('div', { class: 'meta' }); if (!t) return box; const dsd = t.fmt === 'dsf' || t.fmt === 'dff', hires = dsd || t.bits >= 24 || t.sr > 48000, parts = [];
    const name = dsd ? (t.sr ? dsdName(t.sr) : 'DSD') : String(t.fmt || '').toUpperCase(); if (name) parts.push(h('span', { text: name })); if (!dsd && t.bits) parts.push(h('span', { text: t.bits + ' BIT' })); if (!dsd && t.sr) parts.push(h('span', { text: (t.sr / 1000).toString().replace('.', ',') + ' KHZ' })); if (hires) parts.push(h('span', { class: 'hi', text: 'HI-RES' }));
    parts.forEach((p, i) => { if (i) box.append(h('span', { class: 'sep', text: '/' })); box.append(p); }); return box; }
  // Luxury skin: the small text buttons become round icon buttons (the label stays as aria-label / title)
  const IBTN = { shf: () => 'shuffle', rep: () => 'repeat', fav: o => (o.on ? 'heartOn' : 'heart'), queue: () => 'queue', lyr: () => 'lyrics', mute: o => (o.on ? 'mute' : 'vol'), details: () => 'info', pure: () => 'pure', ambient: () => 'ambient' };
  const tbtn = (key, label, fn, o = {}) => (self.G2P.skin.is('luxury') && IBTN[key] ? h('div', { class: 'f ibtn' + (o.on ? ' on' : '') + (o.disabled ? ' disabled' : ''), 'data-key': key, onclick: fn, role: 'button', 'aria-label': label, title: label }, ico(IBTN[key](o))) : tbtn0(key, label, fn, o));
  const tbtn0 = (key, label, fn, o = {}) => h('div', { class: 'f tbtn' + (o.on ? ' on' : '') + (o.disabled ? ' disabled' : ''), 'data-key': key, onclick: fn, role: 'button', 'aria-label': label, text: label });
  const tvbtn = (key, sym, label, fn, disabled) => h('div', { class: 'f vbtn' + (disabled ? ' disabled' : ''), 'data-key': key, onclick: fn, role: 'button', 'aria-label': label, text: sym });
  // The song title is the focal point: biggest size that fits in the title box (up to 5 lines at 40 px), wrapping instead of cutting; only beyond 4 lines at the smallest size is it clamped.
  function fit() { const el = document.querySelector('.np .title'); if (!el) return; el.style.display = ''; el.style.webkitLineClamp = ''; const lim = parseFloat(getComputedStyle(el).maxHeight) || 280; for (const s of [78, 69, 60, 51, 44, 36, 30]) { el.style.fontSize = s + 'px'; if (el.scrollHeight <= lim) return; } el.style.display = '-webkit-box'; el.style.webkitBoxOrient = 'vertical'; el.style.webkitLineClamp = '5'; }
  function renderTypo(c, ui) {
    const t = c.s.track, d = c.selected, st = c.pb.state, active = ['Playing', 'Buffering', 'Seeking', 'Preparing'].includes(st), can = !!d && !!t;
    const pct = c.s.duration ? Math.min(100, (c.s.position / c.s.duration) * 100) : 0;
    const tone = st === 'Playing' ? 'ok' : (st === 'Error' || st === 'Disconnected') ? 'bad' : 'warn';
    const fav = !!(t && c.lib.get(t.id)), isFav = fav && c.lib.isFav(t.id), volTxt = c.s.volume === null ? '--' : (c.s.mute ? 'Tắt' : String(c.s.volume)), pos = t && c.q && c.q.pos >= 0 ? c.q.pos + 1 : 0;
    const info = h('div', { class: 'info' },
      h('div', { class: 'top' }, h('div', { class: 'ehead' }, h('div', { class: 'eyebrow' }, h('span', { text: 'Đang phát' }))), h('div', { class: 'title', text: t ? t.title : 'Chưa phát bài nào' })),
      h('div', { class: 'bottom' },
        self.G2P.ui.marquee(t ? (t.artist || 'Không rõ nghệ sĩ') : 'Chọn nhạc trong Thư viện', 'artist'),
        t && t.album ? self.G2P.ui.marquee(t.album, 'album') : null,
        fmtMeta(t),
        h('div', { class: 'f seek' + (can ? '' : ' disabled'), 'data-key': 'seek', role: 'slider', 'aria-label': 'Tua', 'aria-valuenow': Math.round(pct) }, h('div', { class: 'bar' }, h('i', { style: 'width:' + pct + '%' }))),
        h('div', { class: 'time' }, h('span', { text: fmt(c.s.position) }), h('span', { text: c.s.duration ? fmt(c.s.duration) : '--:--' })),
        h('div', { class: 'ctlrow main' },
          tbtn('shf', 'Ngẫu nhiên', () => c.toggleShuffle(), { on: c.q.shuffle }),
          cbtn('prev', 'prev', 'Trước', () => c.prev(), { disabled: !can }), cbtn('play', active ? 'pause' : 'play', active ? 'Tạm dừng' : 'Phát', () => c.togglePlay(), { big: true, first: true, disabled: !d }), cbtn('next', 'next', 'Sau', () => c.next(), { disabled: !can }),
          tbtn('rep', REP_LABEL[c.q.repeat], () => c.cycleRepeat(), { on: c.q.repeat !== 'off' })),
        h('div', { class: 'ctlrow sub' },
          tbtn('fav', isFav ? 'Đã thích' : 'Yêu thích', () => { if (c.lib.toggleFav(t.id) !== undefined) { c.lib.saveUser(); ui.refresh('fav'); } }, { on: isFav, disabled: !fav }),
          tbtn('queue', 'Hàng đợi', () => ui.openQueue(), { disabled: !c.q.length }), tbtn('lyr', 'Lời', () => ui.openLyrics(), { disabled: !t }),
          tbtn('details', 'Chi tiết', () => ui.details(t), { disabled: !t }), ...(self.G2P.skin.is('luxury') ? [tbtn('pure', 'Nghe thuần / Môi trường', () => self.G2P.luxury.open(c, 'pure'), { disabled: !t })] : [])),
        h('div', { class: 'npaudio' }, spkBlock(c), volBar(c, false, true))));   // speaker + volume under the title column (Luxury)
    const SK = self.G2P.skin.id, q = c.q, items = q.order.map(i => q.items[i]).filter(Boolean), cur = q.current(), at = cur ? items.findIndex(x => x.id === cur.id) : -1, next = at >= 0 ? items.slice(at + 1, at + 5) : [];
    const thumb = x => { const b = h('div', { class: 'uth' }), u = c.coverUrl(x), im = u && self.G2P.ui.coverImg(u, 16); if (im) b.appendChild(im); return b; };
    // Typography and Gallery: artist, album and the format line join the title block (no gap under a short title)
    const top = info.querySelector('.top'), bottom = info.querySelector('.bottom');
    for (const sel of ['.artist', '.album', '.meta']) { const el = bottom.querySelector(sel); if (el) top.appendChild(el); }
    const tile = (x, cls, key, fn) => h('div', { class: 'f ' + cls, 'data-key': key, onclick: fn }, thumb(x), h('div', { class: 'ut' }, h('div', { class: 'un1', text: x.title }), h('div', { class: 'un2', text: x.artist || '' })));
    let up = null;
    {
      const rows = next;
      up = rows.length ? h('div', { class: 'upnext' }, h('div', { class: 'eyebrow', text: 'Tiếp theo' }), h('div', { class: 'ulist' },
        ...rows.map(x => tile(x, 'un', 'un:' + x.id, () => c.queueJump(x.id))),
        h('div', { class: 'f unall', 'data-key': 'unall', onclick: () => ui.openQueue(), text: 'Xem tất cả' }))) : null;
    }
    // Luxury queue preview: the next track in play order (OK plays it)
    if (SK === 'luxury' && next.length) bottom.appendChild(h('div', { class: 'f npnext', 'data-key': 'un:' + next[0].id, onclick: () => c.queueJump(next[0].id) }, h('span', { class: 'eyebrow', text: 'Tiếp theo' }), h('span', { class: 'nn-t', text: next[0].title + (next[0].artist ? ' · ' + next[0].artist : '') })));
    return h('div', { class: 'np np-' + SK }, h('div', { class: 'clock', text: clock() }), h('div', { class: 'npmain' }, info, cover(c, t)), SK === 'luxury' ? null : up);   // Luxury: the queue preview is one line in the title column, the cover keeps the full height
  }
  // ---- Queue (read-only list in play order; Enter starts playback from that track)
  function queueRows(c, ui) {
    const q = c.q, items = q.order.map(i => q.items[i]).filter(Boolean), cur = q.current();
    return items.map((t, i) => ({ key: 'row:' + t.id, label: (cur && cur.id === t.id ? '▶ ' : '') + t.title, sub: [t.artist, t.album].filter(Boolean).join(' · '), right: fmt(t.dur), grab: !!(ui.grab && ui.grab.kind === 'queue' && ui.grab.id === t.id), ok: () => (ui.grab ? ui.endGrab() : ui.queueMenu(t)) }));
  }
  function queueScreen(c, ui) {
    const LU = self.G2P.libui, rows = queueRows(c, ui), v = { rows, empty: 'Hàng đợi trống.', headFn: rows.length ? ui.queueActions : null };
    return h('div', {}, h('h1', { text: 'Hàng đợi' }), h('h2', { text: rows.length + ' bài' + (c.q.shuffle ? ' · đang xáo trộn' : '') + '   (Back: quay lại)' }), LU.listBody(c, ui, v, LU.st.q));
  }
  // ---- Lyrics (loaded on demand by the controller; synchronised lines follow the playback position)
  const LROWS = 9, LPAGE = 10;
  const lyricRows = (v, pos) => { const LY = self.G2P.lyrics, w = LY.windowAt(v.lines, pos, LROWS); const rows = []; for (let i = w.from; i < w.to; i++) rows.push(h('div', { class: 'lyr-line' + (i === w.current ? ' cur' : ''), text: v.lines[i].text || '♪' })); return { rows, key: w.from + ':' + w.current }; };
  function lyricsScreen(c, ui) {
    const t = c.s.track, st = ui.lyr || { state: 'loading', offset: 0 }, v = st.v; let body;
    if (st.state === 'loading') body = h('div', { class: 'dim', text: 'Đang tìm lời bài hát…' });
    else if (!v || !v.found) body = h('div', { class: 'dim', text: (v && v.reason) || 'Không có lời bài hát.' });
    else if (v.synced) { const r = lyricRows(v, c.s.position); body = h('div', { id: 'lyr-lines', class: 'lyr synced', 'data-k': r.key }, ...r.rows); }
    else { const off = Math.max(0, Math.min(st.offset || 0, Math.max(0, v.lines.length - LPAGE))); body = h('div', {}, h('div', { class: 'lyr' }, ...v.lines.slice(off, off + LPAGE).map(l => h('div', { class: 'lyr-line plain', text: l.text || ' ' }))), v.lines.length > LPAGE ? h('div', { class: 'dim', text: (off + 1) + '–' + Math.min(v.lines.length, off + LPAGE) + ' / ' + v.lines.length + '   (Lên/Xuống: cuộn)' }) : null); }
    return h('div', { class: 'lyrics' }, h('div', { class: 'title small', text: t ? t.title : '' }), h('div', { class: 'artist', text: t ? (t.artist || '') : '' }), body, v && v.found ? h('div', { class: 'dim', style: 'margin:12px 0', text: 'Nguồn: ' + v.source + (v.synced ? ' · đồng bộ theo thời gian' : '') }) : null,
      h('div', { class: 'f btn', 'data-key': 'lyrback', 'data-first': '', onclick: () => ui.closeLyrics() }, 'Quay lại'));
  }
  // per-second tick: only swap the visible lines when the current line changed
  function patchLyrics(c, ui) { const el = document.getElementById('lyr-lines'), st = ui.lyr; if (!el || !st || !st.v || !st.v.synced) return false; const r = lyricRows(st.v, c.s.position); if (el.getAttribute('data-k') === r.key) return true; el.setAttribute('data-k', r.key); el.textContent = ''; for (const x of r.rows) el.appendChild(x); return true; }
  // ---- Details: only facts present in the indexed file info; nothing inferred
  // DSD64 = 64 x 44.1 kHz = 2.8224 MHz; only the standard multiples get a name
  const dsdName = sr => { const m = sr / 44100; return Number.isInteger(m) && [64, 128, 256, 512].includes(m) ? 'DSD' + m : 'DSD (' + sr + ' Hz)'; };
  const MB = n => (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
  function detailLines(c, t) {
    const L = [], add = (k, v) => { if (v !== '' && v !== null && v !== undefined && v !== 0) L.push(k + ': ' + v); };
    add('Tiêu đề', t.title); add('Nghệ sĩ', t.artist); add('Album', t.album); add('Thể loại', t.genre); add('Năm', t.year);
    add('Định dạng', (t.fmt || '').toUpperCase()); add('Codec', t.codec);
    if (t.fmt === 'dsf' || t.fmt === 'dff') add('Tần số DSD', t.sr ? dsdName(t.sr) + ' · ' + (t.sr / 1000000).toFixed(4).replace('.', ',') + ' MHz' : ''); else add('Tần số lấy mẫu', t.sr ? (t.sr / 1000).toString().replace('.', ',') + ' kHz' : '');
    add('Độ sâu bit', t.bits); add('Kênh', t.ch); add('Bitrate', t.kbps ? t.kbps + ' kbps' : ''); add('Thời lượng', t.dur ? fmt(t.dur) : ''); add('Kích thước', t.size ? MB(t.size) : '');
    add('Nguồn', (c.labelOf && c.labelOf(t.src)) ? ((/^vol:/.test(t.src) ? 'USB · ' : /^dlna:/.test(t.src) ? 'DLNA · ' : /^dav:/.test(t.src) ? 'WebDAV · ' : /^cloud:/.test(t.src) ? 'Đám mây · ' : '') + c.labelOf(t.src)) : /^usb:/.test(t.src || '') ? 'USB · ' + t.src.slice(4) : t.src); add('Đường dẫn', t.path);
    const d = c.selected; L.push('Đường truyền: ' + (String(c.s.server).indexOf('service:') === 0 || c.s.server === 'listening' ? 'Nguồn → tệp gốc (không chuyển mã) → HTTP trên LAN → ' + (d ? c.displayName(d) : 'loa') : 'chưa phát'));
    return L.join('\n');
  }
  // Per-second position tick: update only the progress bar and the two time labels, leave everything else (cover, buttons, focus) untouched.
  function patch(c) {
    const bar = document.querySelector('.np .bar > i'), spans = document.querySelectorAll('.np .time span'); if (!bar || spans.length < 2) return false;
    const pct = c.s.duration ? Math.min(100, (c.s.position / c.s.duration) * 100) : 0; bar.style.width = pct + '%'; spans[0].textContent = fmt(c.s.position); spans[1].textContent = c.s.duration ? fmt(c.s.duration) : '--:--';
    const sk = document.querySelector('.np .seek'); if (sk) sk.setAttribute('aria-valuenow', Math.round(pct)); const ck = document.querySelector('.np .clock'); if (ck && ck.textContent !== clock()) ck.textContent = clock(); return true;
  }
  // Luxury: the volume buttons live at the bottom of the left menu column (main.js puts this under the mini player)
  // Volume. Luxury (left menu): one slider, left/right change the level, OK mutes. Classic (split): the speaker icon mutes/unmutes and the slider must be "opened" with OK first; only then do left/right change the level
  // (OK or Back closes it again), so moving focus across the bottom row never changes the volume by accident.
  const volBar = (c, spk, split) => { const can = !!c.selected && !!c.s.track, v = c.s.volume, pct = v === null ? 0 : Math.max(0, Math.min(100, v)), txt = v === null ? '--' : (c.s.mute ? 'Tắt' : pct + '%');
    const track = h('div', { class: 'vtrack' }, h('i', { style: 'width:' + (c.s.mute ? 0 : pct) + '%' })), num = h('span', { class: 'vol', text: txt });
    if (split) { const ui = self.G2P.app.ui, ed = !!ui.volEdit;
      return h('div', { class: 'volrow' + (c.s.mute ? ' muted' : '') }, h('div', { class: 'f cbtn vbtn mutebtn' + (c.s.mute ? ' on' : '') + (can ? '' : ' disabled'), 'data-key': 'mute', role: 'button', 'aria-label': c.s.mute ? 'Bật tiếng' : 'Tắt tiếng', onclick: () => c.toggleMute() }, ico(c.s.mute ? 'mute' : 'vol')),
        h('div', { class: 'f volbar split' + (ed ? ' editing' : '') + (can ? '' : ' disabled'), 'data-key': 'vol', role: 'slider', 'aria-label': 'Âm lượng', 'aria-valuenow': pct, onclick: () => { ui.volEdit = !ui.volEdit; ui.refresh('vol'); } }, track, num)); }
    const bar = h('div', { class: 'f volbar' + (can ? '' : ' disabled') + (c.s.mute ? ' muted' : ''), 'data-key': 'vol', role: 'slider', 'aria-label': 'Âm lượng', 'aria-valuenow': pct, onclick: () => c.toggleMute() }, ico(c.s.mute ? 'mute' : 'vol'), track, num);
    return spk ? h('div', { class: 'railaudio' }, spkBlock(c), bar) : bar; };
  const spkBlock = c => { const d = c.selected, st = c.pb.state, tone = st === 'Playing' ? 'ok' : (st === 'Error' || st === 'Disconnected') ? 'bad' : 'warn'; return h('div', { class: 'spkinfo' }, h('div', { class: 'spkname' }, h('span', { class: 'dot ' + tone }), h('span', { text: d ? c.displayName(d) : 'Chưa chọn loa' })), h('div', { class: 'dim', text: c.stateText() })); };
  const N = { fmtMeta, volBar, spkBlock, render, fit, patch, patchLyrics, dsdName, queueView: (c, ui) => ({ rows: queueRows(c, ui) }), detailLines, ico, cbtn, SEEK_STEP };
  (self.G2P = self.G2P || {}).nowplaying = N;
})();
