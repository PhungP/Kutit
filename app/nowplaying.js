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
    const t = c.s.track, d = c.selected, st = c.pb.state, active = ['Playing', 'Buffering', 'Seeking', 'Preparing'].includes(st), can = !!d && !!t;
    const pct = c.s.duration ? Math.min(100, (c.s.position / c.s.duration) * 100) : 0;
    const tone = st === 'Playing' ? 'ok' : (st === 'Error' || st === 'Disconnected') ? 'bad' : 'warn';
    const fav = !!(t && c.lib.get(t.id)), isFav = fav && c.lib.isFav(t.id), volTxt = c.s.volume === null ? '--' : (c.s.mute ? 'Tắt' : String(c.s.volume));
    const info = h('div', { class: 'info' },
      self.G2P.ui.marquee(t ? t.title : 'Chưa phát bài nào', 'title'),
      self.G2P.ui.marquee(t ? (t.artist || 'Không rõ nghệ sĩ') : 'Chọn nhạc trong Thư viện', 'artist'),
      t && t.album ? self.G2P.ui.marquee(t.album, 'album') : null,
      fmtChips(t),
      h('div', { class: 'spk' }, h('span', { class: 'dot ' + tone }), h('span', { text: d ? c.displayName(d) : 'Chưa chọn loa' }), h('span', { class: 'dim', text: ' · ' + c.stateText() })),
      h('div', { class: 'f seek' + (can ? '' : ' disabled'), 'data-key': 'seek', role: 'slider', 'aria-label': 'Tua', 'aria-valuenow': Math.round(pct) }, h('div', { class: 'bar' }, h('i', { style: 'width:' + pct + '%' }))),
      h('div', { class: 'time' }, h('span', { text: fmt(c.s.position) }), h('span', { text: c.s.duration ? fmt(c.s.duration) : '--:--' })),
      h('div', { class: 'ctlrow main' },
        cbtn('shf', 'shuffle', 'Ngẫu nhiên', () => c.toggleShuffle(), { on: c.q.shuffle }), cbtn('prev', 'prev', 'Trước', () => c.prev(), { disabled: !can }),
        cbtn('play', active ? 'pause' : 'play', active ? 'Tạm dừng' : 'Phát', () => c.togglePlay(), { big: true, first: true, disabled: !d }), cbtn('next', 'next', 'Sau', () => c.next(), { disabled: !can }),
        cbtn('rep', 'repeat', REP_LABEL[c.q.repeat], () => c.cycleRepeat(), { on: c.q.repeat !== 'off' })),
      h('div', { class: 'ctlrow sub' },
        h('div', { class: 'grp' },
          cbtn('fav', isFav ? 'heartOn' : 'heart', isFav ? 'Đã thích' : 'Yêu thích', () => { if (c.lib.toggleFav(t.id) !== undefined) { c.lib.saveUser(); ui.refresh('fav'); } }, { on: isFav, disabled: !fav }),
          cbtn('queue', 'queue', 'Hàng đợi', () => ui.openQueue(), { disabled: !c.q.length }), cbtn('lyr', 'lyrics', 'Lời', () => ui.openLyrics(), { disabled: !t }),
          cbtn('details', 'info', 'Chi tiết', () => ui.details(t), { disabled: !t })),
        h('div', { class: 'grp vgrp', role: 'group', 'aria-label': 'Âm lượng' },
          vbtn('vdn', '−', 'Âm −', () => c.changeVolume(-5), !can), h('span', { class: 'vol' + (c.s.mute ? ' muted' : ''), text: volTxt }), vbtn('vup', '+', 'Âm +', () => c.changeVolume(5), !can),
          h('div', { class: 'f cbtn vbtn' + (c.s.mute ? ' on' : '') + (can ? '' : ' disabled'), 'data-key': 'mute', onclick: () => c.toggleMute(), role: 'button', 'aria-label': c.s.mute ? 'Bật tiếng' : 'Tắt tiếng' }, ico('mute')))));
    return h('div', { class: 'np' }, cover(c, t), info);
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
    const sk = document.querySelector('.np .seek'); if (sk) sk.setAttribute('aria-valuenow', Math.round(pct)); return true;
  }
  const N = { render, patch, patchLyrics, dsdName, queueView: (c, ui) => ({ rows: queueRows(c, ui) }), detailLines, ico, cbtn, SEEK_STEP };
  (self.G2P = self.G2P || {}).nowplaying = N;
})();
