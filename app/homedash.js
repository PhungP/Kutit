// Home dashboard (Luxury skin). Reads only what is already known (index, history, speaker and source lists): no scan, no network, nothing invented.
(function () {
  const { h } = self.G2P.ui;
  const ACTIVE = ['Playing', 'Buffering', 'Seeking', 'Preparing'];
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const mins = ms => Math.round(ms / 60000);
  const dur = ms => (ms >= 3600000 ? Math.floor(ms / 3600000) + ' giờ ' + Math.floor(ms / 60000) % 60 + ' phút' : mins(ms) + ' phút');
  const SYSTEM_STORES = ['music', 'downloads', 'documents'];

  // Album and artist counts walk the whole index, so they are kept until the library changes
  let counted = null;
  function counts(c) {
    const key = c.lib.rev + ':' + c.lib.size;
    if (!counted || counted.key !== key) counted = { key, lib: c.lib, albums: c.lib.size ? c.lib.albums().length : 0, artists: c.lib.size ? c.lib.artists().length : 0 };
    return { tracks: c.lib.size, albums: counted.albums, artists: counted.artists, lists: c.pls.list().length };
  }
  function artBox(c, t, cls) {
    const box = h('div', { class: cls }, self.G2P.nowplaying.ico('note', 'art-ph')), u = t && c.coverUrl(t), im = u && self.G2P.ui.coverImg(u, 24);
    if (im) box.appendChild(im);
    return box;
  }
  const section = (title, body) => h('div', { class: 'dsec' }, h('h2', { text: title }), body);

  function hero(c, ui) {
    const t = c.s.track, d = c.selected;
    const card = (key, go, art, ...info) => h('div', { class: 'f dcard dhero', 'data-key': key, 'data-first': '', onclick: go }, art, h('div', { class: 'dh-info' }, ...info));
    if (!t) {
      const empty = c.lib.size === 0;
      return card(empty ? 'h:addsrc' : 'h:browse', () => ui.go(empty ? 'src' : 'lib', true), artBox(c, null, 'dh-art'),
        h('div', { class: 'eyebrow', text: 'KutitPlay' }),
        h('div', { class: 'dh-title', text: empty ? 'Thêm nhạc của bạn' : 'Chọn nhạc để nghe' }),
        h('div', { class: 'dh-sub', text: empty ? 'Cắm USB rồi quét trong mục Nguồn.' : c.lib.size + ' bài trong thư viện' }));
    }
    const pct = c.s.duration ? Math.min(100, (c.s.position / c.s.duration) * 100) : 0, active = ACTIVE.includes(c.pb.state);
    return card('h:continue', () => ui.go('np', true), artBox(c, t, 'dh-art'),
      h('div', { class: 'eyebrow' }, h('span', { text: active ? 'Đang phát' : 'Tiếp tục nghe' })),
      h('div', { class: 'dh-title', text: t.title }),
      h('div', { class: 'dh-sub', text: t.artist || 'Không rõ nghệ sĩ' }),
      h('div', { class: 'dh-album', text: t.album || '' }),
      self.G2P.nowplaying.fmtMeta(t),
      h('div', { class: 'dh-bar' }, h('i', { style: 'width:' + pct + '%' })),
      h('div', { class: 'dh-time' }, h('span', { text: fmt(c.s.position) }), h('span', { text: d ? c.stateText() : 'Chưa chọn loa' }), h('span', { text: c.s.duration ? fmt(c.s.duration) : '--:--' })));
  }
  function output(c, ui) {
    const d = c.selected, st = c.pb.state, gone = !!d && d.available === false;
    const tone = !d || gone ? 'warn' : st === 'Playing' ? 'ok' : (st === 'Error' || st === 'Disconnected') ? 'bad' : '';
    const kind = !d ? '' : d.kind === 'local' ? 'Loa TV' : d.kind === 'cast' ? 'Google Cast' : 'UPnP/DLNA';
    return h('div', { class: 'f dcard dout', 'data-key': 'h:spk', onclick: () => ui.go('spk', true) },
      h('div', { class: 'eyebrow', text: 'Thiết bị phát' }),
      h('div', { class: 'do-name', text: d ? c.displayName(d) : 'Chưa chọn loa' }),
      h('div', { class: 'do-sub' }, h('span', { class: 'dot ' + tone }), d && kind !== c.displayName(d) ? h('span', { text: kind }) : null, h('span', { class: 'dim', text: !d ? 'Chọn loa trong mục Loa để bắt đầu phát.' : gone ? 'Không thấy' : c.stateText() })));
  }
  function stats(c, ui) {
    const n = counts(c), cell = (v, label) => h('div', { class: 'ds-cell' }, h('div', { class: 'ds-n', text: String(v) }), h('div', { class: 'ds-l', text: label }));
    return h('div', { class: 'f dcard dstats', 'data-key': 'h:lib', onclick: () => ui.go('lib', true) }, cell(n.tracks, 'Bài hát'), cell(n.albums, 'Album'), cell(n.artists, 'Nghệ sĩ'), cell(n.lists, 'Danh sách'));
  }
  function recents(c, ui) {
    const list = c.lib.recents().slice(0, 6);
    if (!list.length) return h('div', { class: 'dempty', text: 'Chưa phát bài nào từ thư viện.' });
    return h('div', { class: 'dstrip' }, ...list.map(t => h('div', { class: 'f dtile', 'data-key': 'h:recent:' + t.id, onclick: () => ui.trackMenu(t, list) },
      artBox(c, t, 'dt-art'), h('div', { class: 'dt-t mqf' }, h('span', { class: 'mq', text: t.title })), h('div', { class: 'dt-s', text: t.album || t.artist || '' }))));
  }
  function favorites(c, ui) {
    const list = c.lib.favorites().slice(0, 3);
    if (!list.length) return h('div', { class: 'dempty', text: 'Chưa có bài yêu thích.' });
    return h('div', { class: 'dfavs' }, ...list.map(t => h('div', { class: 'f dfav', 'data-key': 'h:fav:' + t.id, onclick: () => ui.trackMenu(t, list) },
      artBox(c, t, 'df-art'), h('div', { class: 'df-info' }, h('div', { class: 'dt-t mqf' }, h('span', { class: 'mq', text: t.title })), h('div', { class: 'dt-s', text: t.artist || t.album || '' })))));
  }
  function history(c, ui) {
    const hb = c.lib.habits(), max = Math.max(1, ...hb.week.map(x => x.ms));
    const fig = (label, ms) => h('div', { class: 'dh-fig' }, h('div', { class: 'ds-l', text: label }), h('div', { class: 'dh-v', text: dur(ms) }));
    return h('div', { class: 'f dcard dhist', 'data-key': 'h:hist', onclick: () => { self.G2P.libui.st.tab = 'habits'; ui.go('lib', true); } },
      fig('Hôm nay', hb.todayMs), fig('7 ngày', hb.weekMs),
      h('div', { class: 'dbars', 'aria-hidden': 'true' }, ...hb.week.map(x => h('i', { style: 'height:' + Math.max(3, Math.round(x.ms / max * 56)) + 'px' }))));
  }
  // A source that is already set up opens its own menu; otherwise the button starts the existing "add" flow
  function quick(c, ui) {
    const nets = c.netSources.list(), usb = (c.storages || []).filter(x => !SYSTEM_STORES.includes(x.label)).length;
    const tile = (key, name, on, fn) => h('div', { class: 'f dq', 'data-key': 'h:q:' + key, onclick: fn }, h('span', { class: 'dq-n', text: name }), h('span', { class: 'dq-s' + (on ? ' on' : ''), text: on ? 'Đã thêm' : 'Thêm' }));
    const net = (key, name, match, add) => { const x = nets.find(match); return tile(key, name, !!x, x ? () => ui.netSourceMenu(x.id) : add); };
    return h('div', { class: 'dquick' },
      h('div', { class: 'f dq', 'data-key': 'h:q:usb', onclick: () => ui.go('src', true) }, h('span', { class: 'dq-n', text: 'USB' }), h('span', { class: 'dq-s' + (usb ? ' on' : ''), text: usb ? 'Đang cắm' : 'Chưa cắm' })),
      net('dlna', 'DLNA', x => x.type === 'dlna', () => ui.addDlnaFlow()),
      net('webdav', 'WebDAV', x => x.type === 'webdav', () => ui.addWebdavFlow()),
      net('gdrive', 'Google Drive', x => x.type === 'cloud' && x.provider === 'gdrive', () => ui.cloudFlow('gdrive')),
      net('onedrive', 'OneDrive', x => x.type === 'cloud' && x.provider === 'onedrive', () => ui.cloudFlow('onedrive')));
  }
  function render(c, ui) {
    const upd = c.updateInfo;
    return h('div', { class: 'dash' },
      h('div', { class: 'dhead1' }, h('div', { class: 'eyebrow', text: 'Trang chủ' }),
        upd ? h('div', { class: 'f btn small', 'data-key': 'h:upd', onclick: () => { self.G2P.settingsui.S.view = 'updates'; ui.go('set', true); } }, 'Có bản mới ' + upd.version) : null),
      h('div', { class: 'dtop' }, hero(c, ui), h('div', { class: 'dside' }, output(c, ui), stats(c, ui))),
      section('Nghe gần đây', recents(c, ui)),
      h('div', { class: 'dmid' }, section('Yêu thích', favorites(c, ui)), section('Lịch sử nghe', history(c, ui))),
      section('Truy cập nhanh', quick(c, ui)));
  }
  // Per-second tick: only the progress bar and the elapsed time of the hero card
  function patch(c) {
    const bar = document.querySelector('.dash .dh-bar > i'), time = document.querySelector('.dash .dh-time > span'); if (!bar || !time) return false;
    bar.style.width = (c.s.duration ? Math.min(100, (c.s.position / c.s.duration) * 100) : 0) + '%'; time.textContent = fmt(c.s.position); return true;
  }
  (self.G2P = self.G2P || {}).homedash = { render, patch, counts };
})();
