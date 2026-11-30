// Library UI: tabs (albums/artists/songs/folders/genres/favorites/recent/search), album cover grid, windowed lists, on-screen keyboard.
// Playlists and Sources are their own screens but reuse listBody and sourcesView from here.
(function () {
  const { h } = self.G2P.ui; const ROWS = 7, COLS = 5, GROWS = 2, PAGE_G = COLS * GROWS; const LB = self.G2P.library;
  const fmtDur = s => (s ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : '--:--');
  const TABS = [['albums', 'Album'], ['artists', 'Nghệ sĩ'], ['songs', 'Bài hát'], ['folders', 'Thư mục'], ['genres', 'Thể loại'], ['favs', 'Yêu thích'], ['recent', 'Lịch sử'], ['habits', 'Thói quen'], ['search', 'Tìm']];
  const SORTS = { songs: [['title', 'Tên'], ['artist', 'Nghệ sĩ'], ['album', 'Album'], ['added', 'Mới thêm']], albums: [['name', 'Tên'], ['artist', 'Nghệ sĩ'], ['year', 'Năm'], ['added', 'Mới thêm']] };
  const PREF_KEY = 'g2p.libview.v1';
  const prefs = { tab: 'albums', albumView: 'grid', folderView: 'list', sortSongs: 'title', sortAlbums: 'name', fmt: 'all' };
  try { const o = JSON.parse(localStorage.getItem(PREF_KEY) || 'null'); if (o) { if (TABS.some(t => t[0] === o.tab) && o.tab !== 'search') prefs.tab = o.tab; if (['grid', 'list'].includes(o.albumView)) prefs.albumView = o.albumView; if (['grid', 'list'].includes(o.folderView)) prefs.folderView = o.folderView; if (SORTS.songs.some(x => x[0] === o.sortSongs)) prefs.sortSongs = o.sortSongs; if (SORTS.albums.some(x => x[0] === o.sortAlbums)) prefs.sortAlbums = o.sortAlbums; if (typeof o.fmt === 'string') prefs.fmt = o.fmt; } } catch (e) {}
  const savePrefs = () => { try { prefs.tab = st.tab === 'search' ? prefs.tab : st.tab; localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {} };
  const st = { tab: prefs.tab, stack: [], offset: 0, query: '', shift: true, p: { offset: 0, open: null }, q: { offset: 0 } };   // st.p = playlist detail, st.q = queue (own scroll offsets, so the Library keeps its position)
  const KB = ['abcdefghij', 'klmnopqrst', 'uvwxyz0123', '456789-.&\''];
  const qual = t => [t.fmt.toUpperCase(), t.sr ? (t.sr / 1000) + 'k' + (t.bits ? '/' + t.bits : '') : ''].filter(Boolean).join(' ');
  const srcLabel = x => { const l = self.G2P.app && self.G2P.app.c.labelOf(x); if (/^vol:/.test(x)) return 'USB · ' + (l || x.slice(4)); if (/^(dlna|dav|cloud):/.test(x) && l) return (/^dlna:/.test(x) ? 'DLNA · ' : /^cloud:/.test(x) ? 'Đám mây · ' : 'WebDAV · ') + l; return /^usb:/.test(x) ? 'USB · ' + x.slice(4) : ({ music: 'Bộ nhớ TV · Music', downloads: 'Bộ nhớ TV · Downloads', documents: 'Bộ nhớ TV · Documents' }[x] || x); };
  const fmtPred = () => (prefs.fmt === 'all' ? null : t => LB.fmtGroup(t) === prefs.fmt);
  const trackRow = (c, ui, t, list, extra) => ({ key: 'row:' + t.id, label: (c.lib.isFav(t.id) ? '♥ ' : '') + t.title, sub: [t.artist, t.album].filter(Boolean).join(' · '), right: (c.offline && c.offline.has(t.src) ? 'nguồn không có  ' : '') + fmtDur(t.dur) + '  ' + qual(t), ok: () => ui.trackMenu(t, list, extra) });
  const histText = p => { if (!p.n) return ''; const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(p.last).setHours(0, 0, 0, 0)) / 86400000); return p.n + ' lần · ' + (d <= 0 ? 'hôm nay' : d === 1 ? 'hôm qua' : new Date(p.last).getDate() + '/' + (new Date(p.last).getMonth() + 1)); };
  const rowsOf = (c, ui, l) => l.map(t => trackRow(c, ui, t, l));
  // Empty state: icon + message + (when the whole library is empty) a way forward. Spans the full width, also inside the cover grid.
  const emptyEl = (c, ui, text) => h('div', { class: 'empty' }, note(), h('div', { class: 'et', text: text || '' }), c.lib && c.lib.size === 0 ? h('div', { class: 'f btn', 'data-key': 'emptygo', 'data-first': '', onclick: () => ui.go('src') }, 'Đến mục Nguồn') : null);
  const note = () => { const s = document.createElement('span'); s.className = 'ico art-ph'; s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 18V5l11-2v13M9 18a3 3 0 11-3-3 3 3 0 013 3zm11-2a3 3 0 11-3-3 3 3 0 013 3z"/></svg>'; return s; };
  // Cover box: gradient + note icon, with the embedded picture layered on top when the service can serve it (the picture is only requested for tiles currently on screen).
  function coverBox(c, track, cls) { const b = h('div', { class: 'tcov ' + (cls || '') }, note()), u = track && c.coverUrl(track); const im = u && self.G2P.ui.coverImg(u); if (im) b.appendChild(im); return b; }
  // Detail header for an album/artist/folder/genre/list: cover, title, facts and the Play / Shuffle buttons.
  function detailHead(c, ui, d) { const total = d.list.reduce((a, t) => a + (t.dur || 0), 0);
    return h('div', { class: 'dhead' }, d.cover !== undefined ? coverBox(c, d.cover, 'small') : null, h('div', { class: 'dinfo' }, h('div', { class: 'dtitle', text: d.title }), d.sub ? h('div', { class: 'dim', text: d.sub }) : null, h('div', { class: 'dim', text: d.list.length + ' bài' + (total ? ' · ' + Math.floor(total / 60) + ' phút' : '') }),
      h('div', { class: 'ctl' }, h('div', { class: 'f btn primary', 'data-key': 'dplay', 'data-first': '', onclick: () => ui.playList(d.list, false) }, 'Phát'), h('div', { class: 'f btn', 'data-key': 'dshuf', onclick: () => ui.playList(d.list, true) }, 'Xáo trộn'), h('div', { class: 'f btn', 'data-key': 'dq', onclick: () => self.G2P.app.c.enqueue(d.list) }, '+ Hàng đợi'), h('div', { class: 'f btn', 'data-key': 'dpl', onclick: () => ui.addToPlaylist(d.list) }, '+ Danh sách')))); }
  const detail = (c, ui, d) => ({ title: d.title, headFn: () => detailHead(c, ui, d), rows: rowsOf(c, ui, d.list), empty: 'Trống.' });
  const actions = (ui, list) => () => h('div', { class: 'ctl' }, h('div', { class: 'f btn primary', 'data-key': 'dplay', 'data-first': '', onclick: () => ui.playList(list, false) }, 'Phát tất cả'), h('div', { class: 'f btn', 'data-key': 'dshuf', onclick: () => ui.playList(list, true) }, 'Xáo trộn'), h('div', { class: 'f btn', 'data-key': 'dq', onclick: () => self.G2P.app.c.enqueue(list) }, '+ Hàng đợi'), h('div', { class: 'f btn', 'data-key': 'dpl', onclick: () => ui.addToPlaylist(list) }, '+ Danh sách'));
  function folderView(c, ui, src, dir) {
    const R = c.lib.folderChildren(src, dir, t => c.coverState(t)), list = c.lib.tracksUnder(src, dir);
    const title = (dir ? dir.split('/').pop() : srcLabel(src)) + (dir ? '   — ' + srcLabel(src) : ''), grid = prefs.folderView === 'grid', open = d => () => push(ui, folderView(c, ui, d.src, d.path));
    const head = () => { const a = list.length ? actions(ui, list)() : h('div', { class: 'ctl' }); a.append(viewBtn(ui)); return a; };
    const base = { title, headFn: head, rebuild: () => folderView(c, ui, src, dir), _fv: prefs.folderView, _cr: c.covers ? c.covers.rev : 0, _firstKey: list.length ? 'dplay' : 'fview', empty: 'Thư mục trống.' };
    if (grid) return Object.assign(base, { grid: true, items: [...R.dirs.map(d => ({ key: 'dir:' + d.src + ':' + d.path, title: d.name, sub: d.tracks + ' bài', cover: d.cover, ok: open(d) })), ...rowsOf(c, ui, R.tracks).map((r, i) => ({ key: r.key, title: r.label, sub: r.sub, cover: R.tracks[i], ok: r.ok }))] });
    return Object.assign(base, { rows: [...R.dirs.map(d => ({ key: 'dir:' + d.src + ':' + d.path, label: '▸ ' + d.name, sub: '', right: d.tracks + ' bài', ok: open(d) })), ...rowsOf(c, ui, R.tracks)] });
  }
  // Lưới / Danh sách for the Folders tab and the folders inside it (the choice is remembered)
  const viewBtn = ui => h('div', { class: 'f btn small flt', 'data-key': 'fview', onclick: () => { prefs.folderView = prefs.folderView === 'grid' ? 'list' : 'grid'; st.offset = 0; savePrefs(); ui.refresh('fview'); } }, 'Xem: ' + (prefs.folderView === 'grid' ? 'Lưới' : 'Danh sách'));
  // The big tabs (thousands of tracks) are expensive to build and were rebuilt on every key press that scrolled the list, which froze the TV. Build once per (library revision, favourites, offline set, sort, filter).
  const memo = new Map();
  const cached = (c, name, deps, fn) => { const sig = c.lib.rev + '|' + c.lib.favs.size + '|' + (c.offline ? c.offline.size : 0) + '|' + deps, m = memo.get(name); if (m && m.sig === sig) return m.v; const v = fn(); memo.set(name, { sig, v }); return v; };
  function view(c, ui) {
    if (st.stack.length) { let v = st.stack[st.stack.length - 1]; if (v.rebuild && (v._fv !== prefs.folderView || v._cr !== (c.covers ? c.covers.rev : 0))) { const nv = v.rebuild(); nv._ret = v._ret; st.stack[st.stack.length - 1] = nv; v = nv; } return v; }   // folder views follow the Lưới/Danh sách choice, also when you come Back to them
    const L = c.lib, pred = fmtPred();
    const deps = prefs.fmt + '|' + prefs.sortSongs + '|' + prefs.sortAlbums + '|' + prefs.albumView + '|' + prefs.folderView + '|' + (c.svc ? c.svc.port : 0) + '|' + (c.covers ? c.covers.rev : 0);   // svc: embedded USB covers are served by the background service, which may start after the first render
    if (['albums', 'artists', 'songs', 'folders', 'genres'].includes(st.tab)) return cached(c, st.tab, deps, () => buildView(c, ui, L, pred));
    return buildView(c, ui, L, pred);
  }
  function buildView(c, ui, L, pred) {
    switch (st.tab) {
      case 'albums': { const list = L.sortAlbums(L.albums(undefined, pred, t => c.coverState(t)), prefs.sortAlbums), open = a => { const l = L.tracksOfAlbum(a.key).filter(t => !pred || pred(t)); push(ui, detail(c, ui, { title: a.album, sub: [a.artist, a.year || ''].filter(Boolean).join(' · '), cover: a.cover, list: l })); };
        if (prefs.albumView === 'grid') return { title: 'Album', grid: true, items: list.map(a => ({ key: 'alb:' + a.key, title: a.album, sub: [a.artist, a.year || ''].filter(Boolean).join(' · '), cover: a.cover, ok: () => open(a) })), empty: 'Chưa có album. Vào mục Nguồn để quét USB.', controls: 'albums' };
        return { title: 'Album', rows: list.map(a => ({ key: 'alb:' + a.key, label: a.album, sub: a.artist, right: (a.year || '') + '  ' + a.tracks + ' bài', ok: () => open(a) })), empty: 'Chưa có album. Vào mục Nguồn để quét USB.', controls: 'albums' }; }
      case 'artists': return { title: 'Nghệ sĩ', rows: L.artists().map(a => ({ key: 'art:' + a.name, label: a.name, sub: a.albums + ' album', right: a.tracks + ' bài', ok: () => push(ui, detail(c, ui, { title: a.name, list: L.tracksOfArtist(a.raw) })) })), empty: 'Chưa có nghệ sĩ.' };
      case 'songs': { let l = L.all(prefs.sortSongs); if (pred) l = l.filter(pred); return { title: 'Tất cả bài hát', rows: rowsOf(c, ui, l), empty: 'Chưa có bài nào. Vào mục Nguồn để quét USB hoặc bộ nhớ.', controls: 'songs' }; }
      case 'folders': { const R = L.folderChildren(undefined, '', t => c.coverState(t)); if (prefs.folderView === 'grid') return { title: 'Thư mục', grid: true, controls: 'folders', items: R.dirs.map(d => ({ key: 'src:' + d.src, title: srcLabel(d.src), sub: d.tracks + ' bài', cover: d.cover, ok: () => push(ui, folderView(c, ui, d.src, '')) })), empty: 'Chưa có nguồn nào được quét.' }; return { title: 'Thư mục', controls: 'folders', rows: R.dirs.map(d => ({ key: 'src:' + d.src, label: srcLabel(d.src), sub: '', right: d.tracks + ' bài', ok: () => push(ui, folderView(c, ui, d.src, '')) })), empty: 'Chưa có nguồn nào được quét.' }; }
      case 'genres': return { title: 'Thể loại', rows: L.genres().map(g => ({ key: 'gen:' + g.name, label: g.name, sub: '', right: g.tracks + ' bài', ok: () => push(ui, detail(c, ui, { title: g.name, list: L.tracksOfGenre(g.name) })) })), empty: 'Chưa có thể loại.' };
      case 'favs': { const l = L.favorites(); return { title: 'Yêu thích', headFn: l.length ? actions(ui, l) : null, rows: rowsOf(c, ui, l), empty: 'Chưa có bài yêu thích. Mở một bài và chọn "Thêm vào yêu thích".' }; }
      case 'recent': { const l = L.recents(); return { title: 'Lịch sử nghe (50 bài gần nhất)', rows: l.map(t => Object.assign(trackRow(c, ui, t, l), { right: histText(L.playInfo(t.id)) })), empty: 'Chưa phát bài nào từ thư viện.' }; }
      case 'habits': { const hb = L.habits(), tb = L.topAlbums(5), ta = L.topArtists(5), top = L.top(10, 1), fm = ms => (ms >= 3600000 ? Math.floor(ms / 3600000) + ' giờ ' + Math.floor(ms / 60000) % 60 + ' phút' : Math.max(0, Math.round(ms / 60000)) + ' phút'), mx = Math.max(60000, ...hb.week.map(x => x.ms));
        const head = () => h('div', { style: 'margin-bottom:16px' }, h('div', { class: 'row' }, h('span', { text: 'Hôm nay' }), h('span', { class: 'dim', text: fm(hb.todayMs) })), h('div', { class: 'row' }, h('span', { text: '7 ngày qua' }), h('span', { class: 'dim', text: fm(hb.weekMs) })), h('div', { class: 'row' }, h('span', { text: 'Tổng cộng' }), h('span', { class: 'dim', text: fm(hb.totalMs) })),
          h('div', { class: 'bars' }, ...hb.week.map(x => h('div', { class: 'bcol' }, h('div', { class: 'bfill', style: 'height:' + Math.round(x.ms / mx * 100) + 'px' }), h('div', { class: 'blab dim', text: x.d.slice(8) })))),
          ta.length ? h('div', { class: 'dim', text: 'Nghệ sĩ nghe nhiều: ' + ta.map(a => a.name + ' (' + a.plays + ')').join(', ') }) : null, tb.length ? h('div', { class: 'dim', text: 'Album nghe nhiều: ' + tb.map(a => a.album + ' (' + a.plays + ')').join(', ') }) : null);
        return { title: 'Thói quen nghe', rowsMax: 3, headFn: head, rows: top.map(t => Object.assign(trackRow(c, ui, t, top), { right: histText(L.playInfo(t.id)) })), empty: 'Chưa có dữ liệu nghe. Nghe vài bài rồi quay lại (dữ liệu chỉ lưu trên TV này; xóa được ở Cài đặt).' }; }
      case 'search': { const l = st.query ? L.search(st.query, 100) : []; return { title: 'Tìm: ' + (st.query || '…'), keyboard: true, rows: rowsOf(c, ui, l), empty: st.query ? 'Không có kết quả.' : 'Nhập vài chữ (không cần dấu).', rowsMax: 3 }; }
    }
  }
  const push = (ui, v) => { v._ret = { key: self.G2P.ui.Focus.key(), offset: st.offset }; st.stack.push(v); st.offset = 0; ui.refresh(v._firstKey || (v.headFn ? 'dplay' : '@row')); };   // remember where we came from, so Back lands on the same tile/row
  function keyboard(onKey, symbols) {
    const key = (k, label, w) => h('div', { class: 'f btn key', style: 'min-width:' + (w || 64) + 'px;padding:10px 0', 'data-key': 'kb:' + k, onclick: () => onKey(k) }, label);
    return h('div', {}, ...KB.map(r => h('div', {}, [...r].map(ch => key(ch, st.shift ? ch.toUpperCase() : ch)))), symbols ? h('div', {}, ...[...':/_@?=%+~#.-'].map(ch => key(ch, ch))) : null, h('div', {}, key(' ', 'Dấu cách', 220), key('<', 'Xóa', 120), key('^', st.shift ? 'Aa: HOA' : 'aa: thường', 160), key('!', 'Xóa hết', 140)));
  }
  // Sort / format / view buttons above the songs and albums lists
  function controlsBar(c, ui, kind) {
    if (kind === 'folders') return h('div', { class: 'ctl flts' }, viewBtn(ui));
    const fmts = ['all', ...c.lib.formats().map(f => f.name)], btn = (key, label, fn) => h('div', { class: 'f btn small flt', 'data-key': key, onclick: fn }, label);
    const cyc = (arr, cur) => arr[(arr.indexOf(cur) + 1) % arr.length];
    const sortKey = kind === 'songs' ? 'sortSongs' : 'sortAlbums', list = SORTS[kind], name = (list.find(x => x[0] === prefs[sortKey]) || list[0])[1];
    return h('div', { class: 'ctl flts' }, btn('sort', 'Sắp xếp: ' + name, () => { prefs[sortKey] = cyc(list.map(x => x[0]), prefs[sortKey]); st.offset = 0; savePrefs(); ui.refresh('sort'); }),
      btn('fmt', 'Định dạng: ' + (prefs.fmt === 'all' || fmts.includes(prefs.fmt) ? (prefs.fmt === 'all' ? 'Tất cả' : prefs.fmt) : 'Tất cả'), () => { prefs.fmt = cyc(fmts, fmts.includes(prefs.fmt) ? prefs.fmt : 'all'); st.offset = 0; savePrefs(); ui.refresh('fmt'); }),
      kind === 'albums' ? btn('view', 'Xem: ' + (prefs.albumView === 'grid' ? 'Lưới' : 'Danh sách'), () => { prefs.albumView = prefs.albumView === 'grid' ? 'list' : 'grid'; st.offset = 0; savePrefs(); ui.refresh('view'); }) : null);
  }
  const headOf = v => (typeof v.headFn === 'function' ? v.headFn() : v.head || null);
  // Cover grid: COLS x GROWS tiles per page; only these tiles (and their pictures) exist in the DOM.
  function gridBody(c, ui, v, o) {
    const items = v.items || []; const maxOff = Math.max(0, Math.ceil(items.length / COLS) * COLS - PAGE_G); if (o.offset > maxOff) o.offset = maxOff; o.offset -= o.offset % COLS;
    const slice = items.slice(o.offset, o.offset + PAGE_G);
    return h('div', {}, headOf(v), h('div', { class: 'grid' }, slice.length ? slice.map((a, i) => h('div', { class: 'f tile', 'data-key': a.key, 'data-idx': o.offset + i, onclick: a.ok }, coverBox(c, a.cover), h('div', { class: 'ttitle mqf' }, h('span', { class: 'mq', text: a.title })), h('div', { class: 'tsub dim', text: a.sub || '' }))) : emptyEl(c, ui, v.empty)),
      items.length > PAGE_G ? h('div', { class: 'dim', style: 'margin-top:10px', text: (o.offset + 1) + '–' + Math.min(items.length, o.offset + PAGE_G) + ' / ' + items.length }) : null);
  }
  // Windowed list of rows (8 at a time) + optional on-screen keyboard; `o` holds the scroll offset.
  function listBody(c, ui, v, o) {
    if (v.grid) return gridBody(c, ui, v, o);
    const rows = v.rows || []; const max = v.rowsMax || ROWS; if (o.offset > Math.max(0, rows.length - max)) o.offset = Math.max(0, rows.length - max); const slice = rows.slice(o.offset, o.offset + max);
    return h('div', {}, headOf(v), v.keyboard ? keyboard(k => { if (k === '<') st.query = st.query.slice(0, -1); else if (k === '!') st.query = ''; else if (k === '^') st.shift = !st.shift; else st.query += (st.shift && k !== ' ' ? k.toUpperCase() : k); o.offset = 0; ui.refresh('kb:' + k); }) : null,
      h('div', { class: 'list' }, slice.length ? slice.map((r, i) => h('div', { class: 'f row' + (r.grab ? ' grab' : ''), 'data-key': r.key, 'data-idx': o.offset + i, onclick: r.ok }, ...(self.G2P.skin.rich() ? [h('span', { class: 'ix', text: String(o.offset + i + 1).padStart(2, '0') })] : []), h('span', {}, h('div', { class: 'mqf' }, h('span', { class: 'mq', text: r.label })), r.sub ? h('div', { class: 'sub dim mqf', style: 'font-size:22px' }, h('span', { class: 'mq', text: r.sub })) : null), h('span', { class: 'dim', style: 'font-size:22px', text: r.right || '' }))) : emptyEl(c, ui, v.empty)),
      rows.length > max ? h('div', { class: 'dim', text: (o.offset + 1) + '–' + Math.min(rows.length, o.offset + max) + ' / ' + rows.length }) : null);
  }
  function render(c, ui) {
    const v = view(c, ui);
    const tabs = h('div', { class: 'tabbar', role: 'tablist' }, TABS.map(([k, t]) => h('div', { class: 'f tab' + (k === st.tab ? ' sel' : ''), role: 'tab', 'aria-selected': k === st.tab ? 'true' : 'false', 'data-key': 'tab:' + k, ...(k === st.tab ? { 'data-first': '' } : {}), onclick: () => { st.tab = k; st.stack = []; st.offset = 0; savePrefs(); ui.refresh('tab:' + k); } }, t)));
    const deep = st.stack.length;
    return h('div', {}, h('h1', { text: 'Thư viện' }), tabs, deep ? h('h2', { text: v.title + '   (Back: quay lại)' }) : (v.grid || v.controls ? null : h('h2', { text: v.title + ' · ' + c.lib.size + ' bài trong thư viện' })), !deep && v.controls ? controlsBar(c, ui, v.controls) : null, listBody(c, ui, v, st));
  }
  // Playlist detail (shown inside the Playlists screen)
  const plActive = () => !!st.p.open;
  function plView(c, ui) { try { return ui.playlistView(st.p.open); } catch (e) { st.p.open = null; return null; } }
  function renderPlaylist(c, ui) { const v = plView(c, ui); if (!v) return null; return h('div', {}, h('h1', { text: v.title }), h('h2', { text: 'Back: quay lại danh sách' }), listBody(c, ui, v, st.p)); }
  function sourcesView(c, ui) {
    const s = c.scan, sum = s.summary;
    return h('div', {}, h('div', { class: 'ctl' }, h('div', { class: 'f btn', 'data-key': 'refstore', onclick: () => c.refreshStorages() }, 'Tải lại danh sách')),
      h('div', { class: 'list' }, c.storages.length ? c.storages.map(x => h('div', { class: 'f row', 'data-key': 'src:' + x.label, onclick: () => ui.sourceMenu(x) }, h('span', { text: srcName(x) }), h('span', { class: 'dim', style: 'font-size:22px', text: x.type === 'EXTERNAL' ? 'USB / ngoài' : 'bộ nhớ TV' }))) : h('div', { class: 'dim', text: 'Chưa thấy nguồn nào. Cắm USB rồi bấm "Tải lại danh sách".' })),
      (off => off.length ? h('div', {}, h('h2', { class: 'mt', text: 'Ổ USB đã rút (bài còn trong thư viện)' }), h('div', { class: 'list' }, ...off.map(x => h('div', { class: 'f row', 'data-key': 'off:' + x.src, onclick: () => ui.offlineMenu(x) }, h('span', {}, h('div', { text: 'USB đã rút · ' + x.name }), h('div', { class: 'sub dim', style: 'font-size:22px', text: x.sample })), h('span', { class: 'dim', style: 'font-size:22px', text: x.tracks + ' bài' }))))) : null)(c.offlineSources()),
      h('h2', { class: 'mt', text: 'Nguồn mạng' }),
      h('div', { class: 'list' }, ...(c.netSourceList().map(x => h('div', { class: 'f row', 'data-key': 'net:' + x.id, onclick: () => ui.netSourceMenu(x.id) }, h('span', {}, h('div', {}, h('span', { class: 'dot ' + (x.lastScan && !x.lastScan.errors ? 'ok' : 'warn'), style: 'display:inline-block;margin-right:14px' }), x.name), h('div', { class: 'sub dim', style: 'font-size:22px' }, h('span', { class: 'badge', text: x.type === 'dlna' ? 'DLNA' : x.type === 'cloud' ? (x.provider === 'gdrive' ? 'Google Drive' : 'OneDrive') : 'WebDAV' }), ' ' + x.tracks + ' bài · ' + (x.lastScan ? 'quét ' + self.G2P.profiles.ago(x.lastScan.at, Date.now()) + (x.lastScan.errors ? ' (' + x.lastScan.errors + ' lỗi)' : '') : 'chưa quét'))), h('span', { class: 'dim', style: 'font-size:22px', text: x.type === 'webdav' && x.hasAuth ? 'có đăng nhập' : '' }))).concat([h('div', { class: 'f btn', 'data-key': 'addnet', onclick: () => ui.addNetSourceMenu() }, '+ Thêm nguồn mạng')]))),
      s.running ? h('div', { class: 'row mt' }, h('span', { text: 'Đang quét ' + s.label + ': ' + (s.progress.tracks || 0) + ' bài / ' + (s.progress.files || 0) + ' tệp' }), h('div', { class: 'f btn', 'data-key': 'scancancel', onclick: () => c.cancelScan2() }, 'Hủy quét')) : null,
      sum && !s.running ? h('div', { class: 'dim mt', text: 'Lần quét gần nhất (' + s.label + '): ' + (sum.tracks || 0) + ' bài đọc, ' + (sum.skipped || 0) + ' không đổi, ' + ((sum.errors && sum.errors.length) || 0) + ' lỗi, ' + (sum.ms || 0) + ' ms' + (sum.cancelled ? ' — đã hủy' : '') + (sum.limited ? ' — chạm giới hạn ' + sum.limited : '') + (sum.errors && sum.errors[0] ? '\nLỗi đầu: ' + sum.errors[0] : '') }) : null,
      h('div', { class: 'dim mt', text: c.storeInfo().backend === 'indexeddb' ? 'Chỉ mục lưu trong IndexedDB của ứng dụng (tối đa khoảng 64 MB: hàng chục nghìn bài).' : 'Chỉ mục lưu trong bộ nhớ ứng dụng (tối đa khoảng 4,5 MB, khoảng 16.000 bài).' }));
  }
  const srcName = x => ({ music: 'Bộ nhớ TV · Music', downloads: 'Bộ nhớ TV · Downloads', documents: 'Bộ nhớ TV · Documents',  }[x.label] || ('USB · ' + x.label));
  // which scrollable view is active (library tab, open playlist or queue) -> {v, o}
  function active(ui) { const c = self.G2P.app.c; if (ui.screen === 'np' && ui.npView === 'queue') return { v: self.G2P.nowplaying.queueView(c, ui), o: st.q }; if (ui.screen === 'lists' && plActive()) return { v: plView(c, ui), o: st.p }; if (ui.screen === 'set' && self.G2P.settingsui.S.view === 'log') return { v: self.G2P.settingsui.logView(c, ui), o: self.G2P.settingsui.S.log }; if (ui.screen === 'lib') return { v: view(c, ui), o: st }; return null; }
  const L = { render, renderPlaylist, sourcesView, listBody, actions, st, push, keyboard, view, srcName,
    openPlaylist(ui, id) { st.p.open = id; st.p.offset = 0; ui.refresh('@row'); },
    back(ui) { if (ui.screen === 'set') return self.G2P.settingsui.back(ui); if (ui.screen === 'np') { if (ui.npView !== 'queue' && ui.npView !== 'lyrics') return false; const k = ui.npView === 'lyrics' ? 'lyr' : 'queue'; ui.npView = 'main'; ui.refresh(k); return true; } if (ui.screen === 'lists') { if (!st.p.open) return false; st.p.open = null; ui.refresh(); return true; } if (st.stack.length) { const v = st.stack.pop(), r = v._ret || {}; st.offset = r.offset || 0; ui.refresh(r.key || undefined); return true; } return false; },
    // D-pad Up/Down at the edge of the visible window scrolls it instead of jumping out of the list. Returns true when it handled the key.
    edge(ui, dir) { const a = active(ui), el = self.G2P.ui.Focus.cur; if (!a || !a.v || !el || el.getAttribute('data-idx') === null) return false; const idx = Number(el.getAttribute('data-idx')), o = a.o;
      if (a.v.grid) { const n = (a.v.items || []).length; if (dir > 0 ? (idx >= o.offset + PAGE_G - COLS && o.offset + PAGE_G < n) : (idx < o.offset + COLS && o.offset > 0)) { const t = Math.max(0, Math.min(n - 1, idx + dir * COLS)); o.offset = Math.max(0, Math.floor(t / COLS) * COLS - (dir > 0 ? PAGE_G - COLS : 0)); ui.refresh(a.v.items[t].key); return true; } return false; }
      const n = (a.v.rows || []).length, max = a.v.rowsMax || ROWS; if (dir > 0 ? (idx === o.offset + max - 1 && idx < n - 1) : (idx === o.offset && o.offset > 0)) { o.offset += dir; ui.refresh(a.v.rows[dir > 0 ? idx + 1 : idx - 1].key); return true; } return false; },
    shift(ui, dir) { const a = active(ui); if (!a || !a.v || a.v.grid) return false; const o = a.o, v = a.v, max = v.rowsMax || ROWS, n = (v.rows || []).length, no = o.offset + dir; if (no < 0 || no > Math.max(0, n - max)) return false; o.offset = no; ui.refresh(v.rows[dir > 0 ? no + max - 1 : no].key); return true; } };
  (self.G2P = self.G2P || {}).libui = L;
})();
