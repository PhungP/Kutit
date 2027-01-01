// Screens: Now Playing, Library, Speakers, Settings + dialogs. Pure rendering from controller state.
(function () {
  const { h, Focus } = self.G2P.ui; const { ST_VN, PRESET_NAMES } = self.G2P.controller;
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const LV = { discovery: 'Thấy', description: 'Mô tả', avtransport: 'AVT', soap: 'SOAP', mediaDelivery: 'Tải', playback: 'Nghe' };
  const btn = (key, label, fn, o = {}) => h('div', { class: 'f btn' + (o.primary ? ' primary' : '') + (o.disabled ? ' disabled' : ''), 'data-key': key, ...(o.first ? { 'data-first': '' } : {}), onclick: fn }, label);
  const REP = { off: 'Lặp: tắt', all: 'Lặp: tất cả', one: 'Lặp: 1 bài' };

  function nowPlaying(c, ui) { return self.G2P.nowplaying.render(c, ui); }
  function library(c, ui) { return self.G2P.libui.render(c, ui); }
  // The TV's own speakers: a button beside the scan buttons (no extra row, so the screen stays inside the safe area); it opens the usual speaker menu (choose / favourite / default / rename / details).
  const tvBtn = (c, ui) => { const d = c.reg.get('local:tv'); return d ? btn('spk:' + d.udn, (d.udn === c.s.selectedUdn ? '● ' : '') + c.displayName(d), () => ui.speakerMenu(d.udn)) : null; };
  // Which kind of speaker is in use: three fixed chips (Loa TV / UPnP-DLNA / Google Cast), all always visible; the one in use is lit and carries the speaker's name, the others say "chưa chọn".
  function kindChips(c) {
    const sel = c.selected, k = sel ? (sel.kind === 'local' ? 'tv' : sel.kind === 'cast' ? 'cast' : 'upnp') : '';
    return [['tv', 'Loa TV'], ['upnp', 'UPnP/DLNA'], ['cast', 'Google Cast']].map(function (x) {
      const on = k === x[0], tr = self.G2P.i18n.tr;
      return h('span', { class: 'chip' + (on ? ' on' : ''), style: 'margin:0;font-size:24px;padding:6px 16px;max-width:560px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, tr(x[1]) + ': ' + (on ? '● ' + c.displayName(sel) : tr('chưa chọn')));
    });
  }
  function speakers(c, ui) {
    const P = self.G2P.profiles, list = c.orderedSpeakers();
    return h('div', {}, h('h1', { text: 'Loa' }),
      h('div', { class: 'ctl' }, c.s.scanning ? btn('scan', 'Hủy quét', () => c.cancelScan(), { first: true }) : btn('scan', 'Quét lại', () => { c.discover(); c.castScan(); }, { first: true }), btn('addip', 'Thêm loa theo IP', () => ui.addIpDialog()), tvBtn(c, ui), h('span', { class: 'dim', text: c.s.scanNote })),
      h('div', { class: 'row', style: 'margin-bottom:14px' }, h('span', { style: 'display:flex;gap:12px' }, ...kindChips(c)), h('span', { class: 'dim', text: c.selected ? c.stateText() : 'Chọn một loa bên dưới để phát' })),
      h('div', { class: 'list' }, list.length ? list.map(d => {
        const sel = d.udn === c.s.selectedUdn, st = P.statusOf(d), fav = c.reg.isFavorite(d.udn), def = c.reg.defaultUdn === d.udn, prof = P.match(d);
        return h('div', { class: 'f card', 'data-key': 'spk:' + d.udn, onclick: () => ui.speakerMenu(d.udn) },
          h('div', {}, h('div', { class: 'name', text: (sel ? '● ' : '') + c.displayName(d) + (fav ? '  ★' : '') }), h('div', { class: 'sub', text: [d.manufacturer, d.model].filter(Boolean).join(' · ') + (def ? ' · loa mặc định' : '') + (prof && prof.status === 'untested' ? ' · chưa thử' : '') })),
          h('div', { style: 'text-align:right' }, h('span', { class: 'badge ' + st.tone, text: st.text }), sel ? h('div', { class: 'sub', text: c.stateText() }) : null));
      }) : h('div', { class: 'dim', text: c.s.scanning ? '' : 'Chưa có loa nào. Hãy bật loa (cùng mạng với TV) rồi bấm Quét lại, hoặc Thêm loa theo IP.' })),
      castSection(c, ui, list));
  }
  // Google Cast speakers (found by multicast DNS, kept in the registry): selectable like any speaker. Compact: three rows at most (fewer when there are several UPnP speakers, so the screen stays inside
  // the safe area); the rest is one OK away in a dialog. OK on a row opens the usual speaker menu (choose, favourite, default, rename, details, forget).
  function castSection(c, ui, upnp) {
    const tr = self.G2P.i18n.tr, cast = c.s.cast || { scanning: false, list: [], note: '' }, kind = { audio: 'Loa', group: 'Nhóm loa', video: 'Video', unknown: 'Khác' }, mine = new Set(upnp.map(d => d.ip).filter(Boolean));
    const rank = { audio: 0, group: 1, video: 2, unknown: 3 }, found = c.reg.list().filter(d => d.kind === 'cast').sort((a, b) => (b.available ? 1 : 0) - (a.available ? 1 : 0) || (rank[a.castKind] === undefined ? 3 : rank[a.castKind]) - (rank[b.castKind] === undefined ? 3 : rank[b.castKind]) || String(a.userName || a.friendlyName).localeCompare(String(b.userName || b.friendlyName)));   /* reachable first, then speakers, groups, video devices */
    const rows = upnp.length <= 1 ? 3 : upnp.length === 2 ? 1 : 0, all = () => ui.castMenu(found);
    return h('div', {}, h('h2', { class: 'mt', text: 'Google Cast' }),
      h('div', { class: 'ctl' }, btn('castscan', 'Quét Google Cast', () => c.castScan()), h('span', { class: 'dim', text: cast.note })),
      found.length ? h('div', { class: 'list' }, ...found.slice(0, rows).map(d => { const sel = d.udn === c.s.selectedUdn; return h('div', { class: 'f row', 'data-key': 'cast:' + d.udn, onclick: () => ui.speakerMenu(d.udn) }, h('span', {}, h('div', { text: (sel ? '● ' : '') + c.displayName(d) }), h('div', { class: 'sub dim', style: 'font-size:22px', text: [d.model, d.ip].filter(Boolean).join(' · ') + (mine.has(d.ip) ? ' · ' + tr('Đã có trong danh sách loa') : '') })), h('span', { class: 'dim', style: 'font-size:22px', text: d.available ? (sel ? c.stateText() : kind[d.castKind] || kind.unknown) : 'Không thấy' })); }),
        found.length > rows ? h('div', { class: 'f row', 'data-key': 'castmore', onclick: all }, h('span', { text: rows ? '… và ' + (found.length - rows) + ' thiết bị khác' : 'Xem danh sách thiết bị Google Cast' }), h('span', {})) : null) : null);
  }
  function settings(c, ui) { return self.G2P.settingsui.render(c, ui); }
  // ---- Home: continue listening + a few recent/favourite tracks. Cheap: reads only already-indexed data, no scan, no artwork load.
  function home(c, ui) {
    if (self.G2P.skin.rich()) return self.G2P.homedash.render(c, ui);   /* Luxury: the dashboard */
    const t = c.s.track, active = ['Playing', 'Buffering', 'Seeking', 'Preparing'].includes(c.pb.state), LU = self.G2P.libui;
    let room = 0;   /* classic skin: pixel room left for list rows under the 56 px safe margin, so the last row is never cut off at the bottom */
    const secRows = (id, title, list, n) => { n = Math.min(n, list.length, Math.max(0, Math.floor((room - 66) / 109))); if (n > 0) room -= 76 + 109 * n; return n > 0 ? [h('h2', { class: 'mt', text: title }), ...list.slice(0, n).map(x => h('div', { class: 'f row', 'data-key': 'h:' + id + ':' + x.id, onclick: () => ui.trackMenu(x, list) }, h('span', {}, h('div', { text: (c.lib.isFav(x.id) ? '♥ ' : '') + x.title }), h('div', { class: 'sub dim', style: 'font-size:22px', text: [x.artist, x.album].filter(Boolean).join(' · ') })), h('span', { class: 'dim', style: 'font-size:22px', text: fmt(x.dur) })))] : []; };
    const empty = c.lib.size === 0;
    const upd = c.updateInfo, updCard = upd ? h('div', { class: 'f card', 'data-key': 'h:upd', onclick: () => { self.G2P.settingsui.S.view = 'updates'; ui.go('set', true); } }, h('div', {}, h('div', { class: 'name', text: 'Có bản mới ' + upd.version }), h('div', { class: 'sub', text: 'Mở để xem cách tải và cài trên TV.' }))) : null;
    room = (self.innerHeight || 1080) - 124 - 92 - 143 * (1 + (c.selected ? 0 : 1) + (upd ? 1 : 0));
    return h('div', {}, h('h1', { text: 'Trang chủ' }), updCard,
      t ? h('div', { class: 'f card', 'data-key': 'h:continue', 'data-first': '', onclick: () => ui.go('np', true) }, h('div', {}, h('div', { class: 'sub', text: active ? 'Đang phát' : 'Tiếp tục nghe' }), h('div', { class: 'name', text: t.title }), h('div', { class: 'sub', text: [t.artist, c.selected ? 'Loa: ' + c.displayName(c.selected) : 'chưa chọn loa'].filter(Boolean).join(' · ') })), c.stateText() !== (active ? 'Đang phát' : 'Tiếp tục nghe') ? h('span', { class: 'badge', text: c.stateText() }) : null)
        : empty ? h('div', { class: 'f card', 'data-key': 'h:addsrc', 'data-first': '', onclick: () => ui.go('src', true) }, h('div', {}, h('div', { class: 'name', text: 'Thêm nhạc của bạn' }), h('div', { class: 'sub', text: 'Cắm USB rồi quét trong mục Nguồn.' })))
        : h('div', { class: 'f card', 'data-key': 'h:browse', 'data-first': '', onclick: () => ui.go('lib', true) }, h('div', {}, h('div', { class: 'name', text: 'Chọn nhạc để nghe' }), h('div', { class: 'sub', text: c.lib.size + ' bài trong thư viện' }))),
      !c.selected ? h('div', { class: 'f card', 'data-key': 'h:spk', onclick: () => ui.go('spk', true) }, h('div', {}, h('div', { class: 'name', text: 'Chưa chọn loa' }), h('div', { class: 'sub', text: 'Chọn loa trong mục Loa để bắt đầu phát.' }))) : null,
      ...secRows('recent', 'Nghe gần đây', c.lib.recents(), 5), ...secRows('top', 'Nghe nhiều', c.lib.top(5, 2), 5), ...secRows('fav', 'Yêu thích', c.lib.favorites(), 5));
  }
  // ---- Playlists (list, or the open playlist's tracks)
  function playlists(c, ui) {
    const LU = self.G2P.libui, open = LU.renderPlaylist(c, ui); if (open) return open;
    return h('div', {}, h('h1', { text: 'Danh sách phát' }), h('div', { class: 'ctl' }, btn('newlist', '+ Danh sách mới', () => ui.newPlaylist(), { first: true })),
      h('h2', { text: 'Danh sách thông minh' }), h('div', { class: 'ctl' }, ...self.G2P.library.SMART.map(x => btn('smart:' + x.id, x.title, () => ui.openSmart(x.id)))), h('h2', { text: 'Của bạn' }),
      h('div', { class: 'list' }, c.pls.list().length ? c.pls.list().map(p => h('div', { class: 'f row', 'data-key': 'pl:' + p.id, onclick: () => ui.playlistMenu(p.id) }, h('span', { text: p.name }), h('span', { class: 'dim', style: 'font-size:22px', text: p.count + ' bài' }))) : h('div', { class: 'dim', text: 'Chưa có danh sách phát. Tạo mới, rồi mở một bài trong Thư viện và chọn "Thêm vào danh sách phát".' })));
  }
  // ---- Sources (USB/TV storage, scan)
  function sources(c, ui) { return h('div', {}, h('h1', { text: 'Nguồn nhạc' }), self.G2P.libui.sourcesView(c, ui)); }
  // ---- Mini player in the rail: visible whenever a track is loaded and Now Playing is not on screen
  function mini(c, ui) {
    const t = c.s.track; if (!t || ui.screen === 'np') return null;
    const art = () => { const b = h('div', { class: 'mart' }, self.G2P.nowplaying.ico('note')), u = c.coverUrl(t), im = u && self.G2P.ui.coverImg(u, 24); if (im) b.appendChild(im); return b; };
    const rich = self.G2P.skin.rich(), f = [String(t.fmt || '').toUpperCase(), t.bits ? t.bits + ' bit' : '', t.sr ? (t.sr / 1000).toString().replace('.', ',') + ' kHz' : ''].filter(Boolean).join(' · ');
    return h('div', { class: 'f mini', 'data-key': 'nav:np', onclick: () => ui.go('np', true) }, rich ? art() : null, h('div', { class: 'dim', style: 'font-size:20px', text: c.stateText() }), self.G2P.ui.marquee(t.title, 'mt1'), rich && t.artist ? h('div', { class: 'mart-a', text: t.artist }) : null, f ? h('div', { class: 'mfmt', text: f }) : null);
  }
  const S = { nowPlaying, library, speakers, settings, home, playlists, sources, mini };
  (self.G2P = self.G2P || {}).screens = S;
})();
