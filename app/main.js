// App shell: rail navigation, dialogs, key handling (D-pad, OK, Back, media keys).
(function () {
  const { h, Focus } = self.G2P.ui; const { Controller, PRESET_NAMES, CFG } = self.G2P.controller; const SC = self.G2P.screens; const LU = self.G2P.libui;
  const c = new Controller(); self.G2P.screens.upnp = (cc, uu) => self.G2P.upnpmon.screen(cc, uu); const ui = { screen: 'spk', dialog: null, prevKey: null }; if (self.G2P.localplayer) self.G2P.localplayer.install(c);
  const { T, BRAND } = self.G2P.i18n; const NAV = ['home', 'lib', 'lists', 'src', 'spk', 'upnp', 'set'].map(k => [k, T('nav.' + k)]); const SCREENS = { home: 'home', np: 'nowPlaying', lib: 'library', lists: 'playlists', src: 'sources', spk: 'speakers', upnp: 'upnp', set: 'settings' };
  const root = document.getElementById('app'); let railEl, mainEl;
  ui.mem = {};                                   // last focused main-area key per screen, so leaving and coming back lands where you were
  const remember = () => { if (!ui.dialog && Focus.cur && mainEl && mainEl.contains(Focus.cur)) ui.mem[ui.screen] = Focus.key(); };
  const enterMain = fresh => { const all = Focus.items().filter(x => mainEl.contains(x)); const m = !fresh && ui.mem[ui.screen] && all.find(x => x.getAttribute('data-key') === ui.mem[ui.screen]); const t = m || all.find(x => x.hasAttribute('data-first')) || all[0]; if (t) Focus.set(t); };
  ui.npView = 'main';
  ui.lyr = null;
  ui.openLyrics = () => { const t = c.s.track; if (!t) return; ui.npView = 'lyrics'; ui.lyr = { state: 'loading', id: t.id, offset: 0 }; ui.refresh('lyrback'); c.loadLyrics(t).then(v => { if (ui.lyr && ui.lyr.id === t.id) { ui.lyr = { state: 'done', id: t.id, v, offset: 0 }; if (ui.npView === 'lyrics' && ui.screen === 'np') ui.refresh('lyrback'); } }); };
  ui.closeLyrics = () => { ui.npView = 'main'; ui.refresh('lyr'); };
  ui.openQueue = () => { const q = self.G2P.app.c.q, cur = q.current(), idx = cur ? q.order.map(i => q.items[i]).findIndex(t => t.id === cur.id) : 0; LU.st.q.offset = Math.max(0, idx - 1); ui.npView = 'queue'; ui.refresh(cur ? 'row:' + cur.id : '@row'); };
  // Play a whole list (album/artist/folder/...). Shuffle turns shuffle on and starts at a random track; plain play keeps the user's current shuffle/repeat mode.
  ui.playList = async (list, shuffle) => { if (!list.length) return c.toast('Danh sách trống'); c.setQueueSource(list.slice()); if (shuffle) c.q.setShuffle(true); const t = shuffle ? list[Math.floor(Math.random() * list.length)] : list[0]; const r = await c.playTrack(t); r.need === 'speaker' ? ui.go('spk', true) : ui.go('np', true); };
  // Open a web address on the TV browser. Samsung TV web apps may not be allowed to; then the address is shown instead (NOT yet verified on the TV).
  ui.openLink = url => { let done = false; const fallback = why => { if (done) return; done = true; c.log.warn('app', 'Không mở được trình duyệt (' + why + ')'); ui.info('Mở liên kết', 'Không mở được trình duyệt trên TV.\n\nĐịa chỉ:\n' + url + '\n\nHãy mở địa chỉ này trên điện thoại hoặc máy tính.'); };
    try { if (self.tizen && tizen.application && tizen.ApplicationControl) { const ctl = new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/view', url, null, null, null); tizen.application.launchAppControl(ctl, null, () => { if (!done) { done = true; c.log.info('app', 'Đã gửi lệnh mở trình duyệt'); } }, e => fallback(String(e && e.message || e || 'lỗi')), null); setTimeout(() => fallback('không có phản hồi sau 4 giây'), 4000); return; } } catch (e) { fallback(String(e && e.message || e)); return; } fallback('không có API của TV'); };
  ui.info = (title, text) => { openDlg(); ui.dialog = { title, body: text, pre: true, buttons: [{ label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  ui.details = t => { if (!t) return; openDlg(); ui.dialog = { title: t.title, body: self.G2P.nowplaying.detailLines(c, t), pre: true, buttons: [{ label: 'Kiểm tra phổ tần', fn: () => ui.spectrum(t), keep: true }, ...ui.coverButtons(t), { label: 'Ẩn bài này', fn: () => ui.hideTrackAsk(t), keep: true }, { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  // Spectrum check: plot of the averaged spectrum, the frequency where the content stops and a verdict; poor tracks/folders can be hidden from here.
  // Spek-style picture: time across, frequency up, colour = level (dBFS), colour scale on the right.
  // Spek's "spectrum" palette (the SoX spectrogram palette): level 0..1 -> RGB
  const gramColor = v => { const x = v / 255, H = Math.PI / 2; const r = x < 0.13 ? 0 : x < 0.73 ? Math.sin(((x - 0.13) / 0.6) * H) : 1, g = x < 0.6 ? 0 : x < 0.91 ? Math.sin(((x - 0.6) / 0.31) * H) : 1, b = x < 0.6 ? 0.5 * Math.sin((x / 0.6) * Math.PI) : x < 0.78 ? 0 : (x - 0.78) / 0.22; return [r * 255, g * 255, b * 255]; };
  const spectrumCanvas = (r, v, gm, title) => { const W = 900, H = 460, L = 74, R = 96, T = 34, B = 42, pw = W - L - R, ph = H - T - B, cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.style.cssText = 'width:100%;max-width:760px;background:#000;border-radius:6px'; const g = cv.getContext('2d');
    const img = document.createElement('canvas'); img.width = gm.cols; img.height = gm.rows; const ic = img.getContext('2d'), id = ic.createImageData(gm.cols, gm.rows); const lut = []; for (let i = 0; i < 256; i++) lut.push(gramColor(i));
    for (let x = 0; x < gm.cols; x++) for (let y = 0; y < gm.rows; y++) { const c = lut[gm.data[x * gm.rows + y]], o = ((gm.rows - 1 - y) * gm.cols + x) * 4; id.data[o] = c[0]; id.data[o + 1] = c[1]; id.data[o + 2] = c[2]; id.data[o + 3] = 255; } ic.putImageData(id, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(img, L, T, pw, ph); g.font = '15px sans-serif'; g.fillStyle = '#ddd'; g.strokeStyle = '#ddd'; g.lineWidth = 1; g.fillText(title, L, 20);
    const kstep = r.nyquist > 30000 ? 4000 : 2000; g.textAlign = 'right'; for (let f = 0; f <= r.nyquist + 1; f += kstep) { const y = T + ph - (f / r.nyquist) * ph; g.beginPath(); g.moveTo(L - 5, y); g.lineTo(L, y); g.stroke(); g.fillText((f / 1000) + ' kHz', L - 8, y + 5); }
    g.textAlign = 'center'; const tstep = gm.secs > 240 ? 60 : gm.secs > 90 ? 30 : gm.secs > 40 ? 10 : 5; for (let s = 0; s <= gm.secs; s += tstep) { const x = L + (s / gm.secs) * pw; g.beginPath(); g.moveTo(x, T + ph); g.lineTo(x, T + ph + 5); g.stroke(); g.fillText(Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0'), x, T + ph + 22); }
    const cx = W - R + 22; for (let y = 0; y < ph; y++) { const c = gramColor(255 - (y / ph) * 255); g.fillStyle = 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; g.fillRect(cx, T + y, 16, 1); }
    g.fillStyle = '#ddd'; g.textAlign = 'left'; for (let d = 0; d >= -120; d -= 20) { const y = T + ((0 - d) / 120) * ph; g.beginPath(); g.moveTo(cx + 16, y); g.lineTo(cx + 21, y); g.stroke(); g.fillText(d + ' dB', cx + 24, y + 5); }
    if (r.cutoffHz < r.nyquist) { const y = T + ph - (r.cutoffHz / r.nyquist) * ph; g.setLineDash([6, 4]); g.strokeStyle = v.level === 'good' || v.level === 'fair' ? '#81c784' : '#ffffff'; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke(); g.setLineDash([]); g.fillStyle = g.strokeStyle; g.textAlign = 'left'; g.fillText((r.cutoffHz / 1000).toFixed(1).replace('.', ',') + ' kHz', L + 6, y - 5); } return cv; };
  ui.spectrum = t => { if (!t) return; let st = { state: 'busy', note: 'Đang đọc tệp để phân tích…' };
    const kHz = hz => (hz / 1000).toFixed(1).replace('.', ',');
    const view = () => { const kids = []; if (st.state === 'busy') kids.push(h('div', { text: st.note })); else if (!st.out.ok) kids.push(h('div', { text: 'Không phân tích được: ' + st.out.error })); else { const o = st.out, r = o.res, v = o.verdict;
        if (!r.ok) kids.push(h('div', { text: 'Chưa đủ dữ liệu để kết luận (bài quá ngắn, quá yên lặng hoặc định dạng không đọc được).' })); else { if (o.gram) kids.push(spectrumCanvas(r, v, o.gram, (t.title || '') + ' · ' + (t.fmt || '').toUpperCase() + ' · ' + kHz(r.sr) + ' kHz')); const ct = r.cutoffHz >= r.nyquist ? 'Nội dung kéo dài tới giới hạn ' + kHz(r.nyquist) + ' kHz.' : 'Nội dung dừng ở ' + kHz(r.cutoffHz) + ' kHz (giới hạn tần số mẫu: ' + kHz(r.nyquist) + ' kHz).'; kids.push(h('div', { class: 'mt', text: ct }));
          const lines = { good: 'Chất lượng tốt: dải tần đầy đủ.', fair: 'Khá: dải tần hơi hẹp (thường là nhạc nén chất lượng cao hoặc bản thu cũ).', low: 'Thấp: dải tần hẹp, giống MP3 128–160 kbps.', poor: 'Kém: dải tần rất hẹp.', unknown: 'Chưa đủ dữ liệu để kết luận (bài quá ngắn, quá yên lặng hoặc định dạng không đọc được).' }; kids.push(h('div', { class: 'name', text: lines[v.level] }));
          if (v.fake) kids.push(h('div', { text: 'Tệp lossless nhưng phổ như nhạc nén: nhiều khả năng chuyển từ MP3/AAC.' })); if (v.upsampled) kids.push(h('div', { text: 'Tần số lấy mẫu cao nhưng nội dung chỉ tới ' + kHz(r.cutoffHz) + ' kHz: nhiều khả năng nâng mẫu từ nguồn thấp hơn.' }));
          if (o.truncated) kids.push(h('div', { class: 'dim', text: 'Phân tích dựa trên phần đầu của tệp (' + o.mb + ' MB).' })); } }
      return h('div', {}, ...kids); };
    const open = () => { ui.dialog = { title: 'Phổ tần: ' + t.title, build: view, row: true, buttons: [...(st.state === 'done' ? [{ label: 'Ẩn bài này', fn: () => ui.hideTrackAsk(t), keep: true }, ...(c._folderOf(t) ? [{ label: 'Ẩn thư mục chứa bài', fn: () => ui.hideFolderAsk(t), keep: true }] : [])] : []), { label: 'Đóng', fn: () => {} }] }; render('dlg:' + (ui.dialog.buttons.length - 1)); };   /* the focus starts on Đóng */
    openDlg(); open(); c.spectrumOf(t, (got, want) => { if (ui.dialog && ui.dialog.build === view) { st.note = 'Đang đọc tệp… ' + Math.round(got * 100 / want) + '%'; render('dlg:0'); } }).then(out => { if (!(ui.dialog && ui.dialog.build === view)) return; st = { state: 'done', out }; open(); }); };
  ui.go = (s, into) => { remember(); if (s !== ui.screen) ui.npView = 'main'; ui.screen = s; try { if (c.settings && ['home', 'lib', 'lists', 'src', 'spk', 'set'].includes(s)) c.settings.set('lastScreen', s); } catch (e) {} ui.dialog = null; render(`nav:${s}`); if (into) enterMain(s === 'np' || !ui.mem[s]); };
  // Every confirmation guards something that removes, replaces or quits: "Hủy" comes first and has the focus, so a stray OK never does it.
  ui.confirm = (title, body, yes, action) => { openDlg(); ui.dialog = { kind: 'confirm', row: true, title, body, buttons: [{ label: 'Hủy', fn: () => {} }, { label: action || 'Đồng ý', primary: true, danger: true, fn: () => { yes(); } }] }; render('dlg:0'); };
  // Back on any page except Now Playing asks before leaving (the app's own dialog; the remote's Exit key is still handled by Tizen itself)
  ui.askExit = () => ui.confirm('Thoát ứng dụng?', 'Bạn có muốn thoát KutitPlay?', () => { try { tizen.application.getCurrentApplication().exit(); } catch (err) {} }, 'Thoát');
  // Hiding always asks first; the focus starts on "Hủy". Hidden items come back in Settings > Library > Hidden items.
  ui.hideTrackAsk = t => { if (t) ui.confirm('Ẩn bài này?', t.title + '\nBài sẽ không hiện trong thư viện (kể cả sau khi quét lại). Hiện lại ở Cài đặt → Thư viện → Bài và thư mục đã ẩn.', () => c.hideTrackItem(t), 'Ẩn'); };
  ui.hideFolderAsk = t => { if (!t) return; const dir = c._folderOf(t); if (!dir) return c.toast('Bài nằm ở thư mục gốc: hãy ẩn riêng bài này'); ui.confirm('Ẩn thư mục chứa bài này?', dir + '\nThư mục và mọi bài trong đó sẽ không hiện trong thư viện (kể cả sau khi quét lại). Hiện lại ở Cài đặt → Thư viện → Bài và thư mục đã ẩn.', () => c.hideFolderOf(t), 'Ẩn'); };
  ui.speakerMenu = udn => { const d = c.reg.get(udn); if (!d) return; openDlg(); const sel = udn === c.s.selectedUdn, fav = c.reg.isFavorite(udn), def = c.reg.defaultUdn === udn, P = self.G2P.profiles, st = P.statusOf(d);
    ui.dialog = { title: c.displayName(d), body: [d.manufacturer, d.model].filter(Boolean).join(' · ') + '\n' + st.text + (sel ? ' · đang dùng' : '') + (def ? ' · loa mặc định' : ''), buttons: [
      sel ? { label: 'Ngắt kết nối', fn: () => c.disconnect() } : { label: 'Chọn loa này', fn: () => c.select(udn) },
      ...(d.kind === 'cast' || d.kind === 'local' ? [] : [{ label: 'Kết nối lại', fn: () => c.reconnect(udn) }]),
      { label: fav ? 'Bỏ yêu thích' : 'Thêm vào yêu thích', fn: () => c.setFavorite(udn, !fav) },
      { label: def ? 'Bỏ loa mặc định' : 'Đặt làm loa mặc định', fn: () => c.setDefaultSpeaker(def ? null : udn) },
      { label: 'Đổi tên', fn: () => ui.renameMenu(udn), keep: true }, { label: 'Chi tiết', fn: () => ui.speakerDetails(udn), keep: true },
      ...(d.kind === 'cast' || d.kind === 'local' ? [] : [{ label: 'Xử lý sự cố', fn: () => ui.testMenu(udn), keep: true }]),
      ...(d.kind === 'local' ? [] : [{ label: 'Quên loa này', danger: true, fn: () => ui.confirm('Quên loa này?', 'Loa sẽ bị xóa khỏi danh sách (quét lại sẽ tìm thấy nếu còn bật).', () => c.forget(udn), 'Quên loa'), keep: true }]), { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  // ---- network sources (DLNA / WebDAV)
  ui.addNetSourceMenu = () => { openDlg(); ui.dialog = { title: 'Thêm nguồn mạng', body: 'Máy chủ DLNA/UPnP (Plex, MiniDLNA, Synology, Jellyfin…) hoặc thư mục WebDAV, hoặc ổ đĩa đám mây (đăng nhập bằng điện thoại, quét mã QR). SMB chưa được hỗ trợ.', buttons: [{ label: 'Máy chủ DLNA trong mạng', fn: () => ui.addDlnaFlow() }, { label: 'Thư mục WebDAV', fn: () => ui.addWebdavFlow() }, { label: 'Google Drive (mã QR)', fn: () => ui.cloudFlow('gdrive') }, { label: 'OneDrive (mã QR)', fn: () => ui.cloudFlow('onedrive') }, { label: 'Hủy', fn: () => {} }] }; render('dlg:0'); };
  ui.addDlnaFlow = async () => { c.toast('Đang tìm máy chủ DLNA…', 8000); const list = await c.discoverMediaServers(); openDlg(); ui.dialog = { title: 'Máy chủ DLNA', body: list.length ? 'Chọn máy chủ để thêm. Nhạc phát thẳng từ máy chủ tới loa.' : 'Không thấy máy chủ nào. Kiểm tra máy chủ đang bật, cùng mạng và đã bật DLNA/UPnP.', buttons: [...list.map(x => ({ label: (x.added ? '✔ ' : '') + x.name, fn: () => { const id = c.addDlnaServer(x); if (id) c.scanNetSource(id); } })), { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  ui.addWebdavFlow = () => ui.kbDialog('Địa chỉ WebDAV (ví dụ http://nas.local:5005/music)', 'http://', url => ui.kbDialog('Tên đăng nhập (để trống nếu không cần)', '', user => { if (!user) return c.addWebdav({ url, user: '', pass: '' }).then(id => id && c.scanNetSource(id)); ui.kbDialog('Mật khẩu (lưu trên TV này, không hiển thị)', '', pass => c.addWebdav({ url, user, pass }).then(id => id && c.scanNetSource(id)), { symbols: true, mask: true, raw: true }); }, { symbols: true, raw: true }), { symbols: true });
  ui.netSourceMenu = id => { const x = c.netSourceList().find(y => y.id === id); if (!x) return; openDlg(); ui.dialog = { title: x.name, body: (x.type === 'dlna' ? 'Máy chủ DLNA' : x.type === 'cloud' ? (x.provider === 'gdrive' ? 'Google Drive' : 'OneDrive') + (x.who ? ' · ' + x.who : '') : 'WebDAV ' + x.url) + '\n' + x.tracks + ' bài trong thư viện', buttons: [
    c.scan.running ? { label: 'Hủy quét đang chạy', fn: () => c.cancelScan2() } : { label: 'Quét lại', fn: () => c.scanNetSource(id) },
    ...(x.type === 'cloud' ? [{ label: 'Đăng nhập lại (mã QR)', fn: () => ui.cloudFlow(x.provider, id) }] : []),
    { label: 'Đổi tên', fn: () => ui.kbDialog('Đổi tên nguồn', x.name, n => c.renameNetSource(id, n)), keep: true },
    { label: 'Xóa nguồn và các bài của nó', danger: true, fn: () => ui.confirm('Xóa nguồn "' + x.name + '"?', 'Các bài từ nguồn này sẽ bị xóa khỏi thư viện (cùng yêu thích). Không đụng tới tệp trên máy chủ.', () => c.removeNetSource(id), 'Xóa nguồn'), keep: true }, { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  // ---- cloud drives: the user signs in on their phone. The TV shows a QR code that opens a setup page served by the TV itself.
  const qrCanvas = (text, px) => { const q = self.G2P.qr.encode(text, 'M'), n = q.size + 8, sc = Math.max(2, Math.floor(px / n)), cv = document.createElement('canvas'); cv.width = cv.height = n * sc; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000'; for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.modules[y][x]) g.fillRect((x + 4) * sc, (y + 4) * sc, sc, sc); cv.className = 'qr'; return cv; };
  ui.cloudFlow = async (provider, replaceId) => {
    const name = provider === 'gdrive' ? 'Google Drive' : 'OneDrive'; let pair = null, st = { state: 'idle' }, timer = null, finished = false, dlg = null;
    const stop = () => { clearInterval(timer); timer = null; if (pair && !finished) c.cloudPairCancel(pair.token); finished = true; };
    try { c.toast('Đang tạo mã QR…', 4000); pair = await c.cloudPairNew(provider, self.G2P.i18n.lang); } catch (e) { return c.toast('Không tạo được mã QR: ' + e.message, 9000); }
    const status = () => st.error === 'expired' || st.expired ? 'Phiên đã hết hạn. Đóng cửa sổ này và thử lại.' : st.state === 'wait-device' ? 'Đã nhận Client ID. Trên điện thoại: mở trang đăng nhập Microsoft và nhập mã ' + st.userCode + '. TV sẽ tự nhận khi xong.' : st.state === 'wait-paste' ? 'Đã nhận Client ID. Trên điện thoại: đăng nhập Google rồi dán địa chỉ trang lỗi vào ô cuối trang.' : st.state === 'error' ? 'Lỗi: ' + (st.error || '') + ' (làm lại trên điện thoại)' : 'Đang chờ điện thoại…';
    const build = () => h('div', { class: 'qrbox' }, qrCanvas(pair.url, 380), h('div', { class: 'qrtext' }, h('div', { text: '1. Dùng điện thoại (cùng Wi-Fi với TV) quét mã QR.' }), h('div', { text: '2. Làm theo hướng dẫn trên điện thoại: tạo khóa API (Client ID) và đăng nhập ' + name + '.' }), h('div', { text: '3. TV tự nhận và thêm nguồn khi xong.' }), h('pre', { class: 'qrurl', text: pair.url }), h('div', { class: 'qrstate', text: status() })));
    openDlg(); dlg = ui.dialog = { title: 'Thêm ' + name + (replaceId ? ' (đăng nhập lại)' : ''), build, buttons: [{ label: 'Hủy', fn: stop }] }; render('dlg:0');
    let last = '';
    timer = setInterval(async () => {
      if (ui.dialog !== dlg) return stop();                                        // closed with Back
      let s; try { s = await c.cloudPairPoll(pair.token); } catch (e) { if (e.status === 410) s = { state: 'error', expired: true, error: 'expired' }; else return; }
      if (ui.dialog !== dlg) return stop();
      if (s.state === 'done' && s.result) { finished = true; stop(); ui.dialog = null; render(ui.prevKey); if (replaceId) c.cloudRelogin(replaceId, s.result); else { const id = c.cloudAddFromPair(s.result); if (id) c.scanNetSource(id); } return; }
      const sig = s.state + '|' + s.userCode + '|' + s.error + '|' + !!s.expired; if (sig === last) return; last = sig; st = s; if (s.expired) { finished = true; stop(); } render('dlg:0');
    }, 2000);
  };
  // generic QR window: cfg {title, url, lines[], status(): text, poll(): async -> true to close}
  ui.qrFlow = cfg => {
    let timer = null, dlg = null; const stop = () => { clearInterval(timer); timer = null; if (cfg.onClose) cfg.onClose(); };
    const build = () => h('div', { class: 'qrbox' }, qrCanvas(cfg.url, 380), h('div', { class: 'qrtext' }, ...cfg.lines.map(t => h('div', { text: t })), h('pre', { class: 'qrurl', text: cfg.url }), cfg.status ? h('div', { class: 'qrstate', text: cfg.status() }) : null));
    openDlg(); dlg = ui.dialog = { title: cfg.title, build, buttons: [{ label: 'Đóng', fn: stop }] }; render('dlg:0');
    if (cfg.poll) timer = setInterval(async () => { if (ui.dialog !== dlg) return stop(); let r; try { r = await cfg.poll(); } catch (e) { return; } if (ui.dialog !== dlg) return stop(); if (r === 'close') { stop(); ui.dialog = null; render(ui.prevKey); } else if (r === 'done') stop(); else if (r === 'redraw') render('dlg:0'); }, 2000);
  };
  ui.backupFlow = async () => {
    let b; try { c.toast('Đang tạo bản sao lưu…', 4000); b = await c.backupPrepare(); } catch (e) { return c.toast('Không tạo được bản sao lưu: ' + e.message, 9000); }
    ui.qrFlow({ title: 'Sao lưu dữ liệu', url: b.url, lines: ['1. Dùng điện thoại (cùng Wi-Fi với TV) quét mã QR.', '2. Điện thoại tải về tệp .json: danh sách phát, yêu thích, lịch sử nghe, loa đã lưu, cài đặt, danh sách nguồn.', '3. Tệp không chứa mật khẩu hay mã đăng nhập đám mây và không chứa chỉ mục thư viện (quét lại là có). Liên kết hết hạn sau 10 phút.'] });
  };
  ui.restoreFlow = async () => {
    let r, state = 'Đang chờ điện thoại gửi tệp…'; try { r = await c.restoreNew(self.G2P.i18n.lang); } catch (e) { return c.toast('Không tạo được mã QR: ' + e.message, 9000); }
    ui.qrFlow({ title: 'Khôi phục dữ liệu', url: r.url, lines: ['1. Dùng điện thoại (cùng Wi-Fi với TV) quét mã QR.', '2. Chọn tệp sao lưu .json đã tải trước đó rồi bấm Gửi lên TV.', '3. TV hiện thông tin tệp để bạn xác nhận trước khi thay dữ liệu.'], status: () => state,
      poll: async () => { let s; try { s = await c.restorePoll(r.token); } catch (e) { if (e.status === 410) { state = 'Phiên đã hết hạn. Đóng cửa sổ này và thử lại.'; return 'redraw'; } throw e; } if (s.state !== 'received') return; const v = c.restoreCheck(s.json);
        ui.dialog = null; if (!v.ok) { c.toast('Tệp không hợp lệ (' + v.error + ')', 8000); render(ui.prevKey); return 'done'; }
        const sm = v.summary; ui.confirm('Khôi phục dữ liệu?', sm.playlists + ' danh sách phát, ' + sm.favourites + ' bài yêu thích, ' + sm.sources + ' nguồn. Danh sách phát, yêu thích, lịch sử, loa và cài đặt hiện tại sẽ bị thay bằng nội dung tệp (nguồn đã có được giữ nguyên). Ứng dụng sẽ khởi động lại giao diện.', () => { const a = c.restoreApply(v.backup); if (a.ok) { c.toast('Đã khôi phục. Đang tải lại…', 3000); setTimeout(() => location.reload(), 1200); } else c.toast('Khôi phục lỗi: ' + a.error, 8000); }, 'Khôi phục'); return 'done'; } });
  };
  // ---- online cover search, started by the user from a track's menu / details. Only the text in the search box (and artist/album if the tags are known) is sent.
  const cleanName = n => String(n || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^\s*\d{1,3}\s*[-_.)]\s*/, '').replace(/_+/g, ' ').trim();
  ui.coverSearch = t => {
    if (!t) return; const tagged = !!(t.artist || t.album), seen = new Set();
    // album, artist and title are typed in for the user (duplicates dropped); an untagged file falls back to its cleaned file name. Left unchanged, a known album uses the precise artist + album search.
    const prefill = tagged ? [t.album, t.artist, t.title].filter(x => { const k = String(x || '').trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; }).join(' ') : cleanName(t.title);
    ui.kbDialog('Tìm ảnh bìa trực tuyến: chữ này sẽ được gửi tới MusicBrainz, Deezer, iTunes', prefill, text => { if (text) ui.coverRun(t, text, t.album && text === prefill ? { artist: t.artist, album: t.album } : {}); });
  };
  ui.coverRun = async (t, q, hints) => {
    let dead = false; openDlg(); const dlg = ui.dialog = { title: 'Tìm ảnh bìa', body: 'Đang tìm…', buttons: [{ label: 'Hủy', fn: () => { dead = true; } }] }; render('dlg:0'); let r;
    try { r = await c.artSearch(q, hints); } catch (e) { if (dead || ui.dialog !== dlg) return; ui.dialog = null; render(ui.prevKey); return c.toast('Không tìm được ảnh bìa: ' + e.message, 8000); }
    if (dead || ui.dialog !== dlg) return; const fails = Object.keys(r.errors || {});
    if (!r.candidates.length) { ui.dialog = { title: 'Tìm ảnh bìa', body: fails.length ? 'Không tìm thấy ảnh. Không kết nối được: ' + fails.join(', ') + '. Kiểm tra kết nối Internet của TV.' : 'Không tìm thấy ảnh nào cho "' + q + '". Thử bớt chữ hoặc gõ không dấu.', buttons: [{ label: 'Sửa từ khóa', fn: () => ui.coverSearch(t), keep: true }, { label: 'Đóng', fn: () => {} }] }; return render('dlg:0'); }
    const res = x => (x.px ? x.px + ' x ' + x.px + ' px' : '');   // nominal size of the picture that will be downloaded
    const build = () => h('div', {}, h('div', { class: 'dim', text: 'Chọn ảnh (độ phân giải = cỡ ảnh sẽ tải về). Ảnh thuộc về chủ sở hữu; app chỉ nhớ địa chỉ ảnh.' }),
      h('div', { class: 'covgrid' }, ...r.candidates.map((x, i) => h('div', { class: 'f tile covc', 'data-key': 'cov:' + i, onclick: () => ui.coverPick(t, x) }, h('div', { class: 'tcov small' }, h('img', { src: x.thumb, alt: '' })), h('div', { class: 'tsub', text: x.title }), h('div', { class: 'tsub dim', text: x.artist || '' }), h('div', { class: 'covres', text: res(x) }), h('div', { class: 'tsub dim', text: x.source })))));
    ui.dialog = { title: 'Chọn ảnh bìa', build, buttons: [{ label: 'Sửa từ khóa', fn: () => ui.coverSearch(t), keep: true }, { label: 'Đóng', fn: () => {} }] }; render('cov:0');
  };
  ui.coverPick = (t, x) => {
    const sc = c.covers.scopes(t), apply = scope => () => { try { const ok = c.setCover(scope, t, x.full); c.toast(ok === false ? 'Đã đặt ảnh bìa nhưng chưa lưu được (bộ nhớ đầy): ảnh sẽ mất khi mở lại app' : 'Đã đặt ảnh bìa', ok === false ? 8000 : undefined); } catch (e) { c.toast('Không đặt được ảnh bìa: ' + e.message, 6000); } };
    const build = () => h('div', { class: 'qrbox' }, h('div', { class: 'tcov', style: 'width:300px;height:300px' }, h('img', { src: x.thumb, alt: '' })), h('div', { class: 'qrtext' }, h('div', { text: x.title }), h('div', { class: 'dim', text: x.artist || '' }), x.px ? h('div', { class: 'covres', text: 'Độ phân giải: ' + x.px + ' x ' + x.px + ' px' }) : null, h('div', { class: 'dim', text: 'Nguồn: ' + x.source })));
    ui.dialog = { title: 'Dùng ảnh này cho…', build, buttons: [{ label: 'Chỉ bài này', fn: apply('track') }, ...(sc.album ? [{ label: 'Cả album của bài này', fn: apply('album') }] : []), ...(sc.dir ? [{ label: 'Cả thư mục của bài này', fn: apply('dir') }] : []), { label: 'Quay lại', fn: () => {} }] }; render('dlg:0');
  };
  ui.coverHide = t => { try { const ok = c.setCover('track', t, 'none'); c.toast(ok === false ? 'Đã ẩn ảnh bìa nhưng chưa lưu được (bộ nhớ đầy): sẽ hiện lại khi mở lại app' : 'Đã ẩn ảnh bìa của bài này', ok === false ? 8000 : undefined); } catch (e) { c.toast('Không thực hiện được: ' + e.message); } };
  ui.coverButtons = t => [{ label: 'Tìm ảnh bìa trực tuyến', fn: () => ui.coverSearch(t), keep: true }, ...(c.covers && c.covers.find(t) ? [{ label: 'Bỏ ảnh bìa đã chọn (dùng ảnh gốc)', fn: () => { const sc = c.clearCover(t); c.toast(sc === 'album' ? 'Đã bỏ ảnh bìa đã chọn cho cả album' : sc === 'dir' ? 'Đã bỏ ảnh bìa đã chọn cho cả thư mục' : 'Đã bỏ ảnh bìa đã chọn cho bài này'); } }] : [{ label: 'Ẩn ảnh bìa của bài này', fn: () => ui.coverHide(t) }])];
  ui.castMenu = list => {   // every Google Cast speaker found: pick one to open its menu (choose / favourite / default / rename / details / forget)
    openDlg(); const K = self.G2P.i18n.tr, kinds = { audio: 'Loa', group: 'Nhóm loa', video: 'Video', unknown: 'Khác' };
    ui.dialog = { title: 'Thiết bị Google Cast', body: 'Chọn một thiết bị để mở menu của nó. Nhạc từ USB, DLNA, WebDAV hoặc đám mây được gửi dưới dạng tệp gốc (không chuyển mã). Không phát được DSD; FLAC độ phân giải cao tùy thiết bị.',
      buttons: [...(list || []).map(d => ({ label: (d.udn === c.s.selectedUdn ? '● ' : '') + c.displayName(d) + '  ·  ' + [d.model, K(kinds[d.castKind] || kinds.unknown)].filter(Boolean).join(' · '), fn: () => ui.speakerMenu(d.udn), keep: true })), { label: 'Đóng', fn: () => {} }] }; render('dlg:0');
  };
  ui.speakerDetails = udn => { const d = c.reg.get(udn); if (!d) return; openDlg(); ui.dialog = { title: 'Chi tiết: ' + c.displayName(d), body: self.G2P.profiles.detailLines(d), pre: true, buttons: [{ label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  ui.addIpDialog = () => ui.kbDialog('Địa chỉ IP của loa (ví dụ 192.168.1.50)', '', ip => { c.addSpeakerByIp(ip); });
  ui.defaultSpeakerMenu = () => { openDlg(); const ls = c.speakers.concat(c.reg.list().filter(d => d.kind === 'cast' || d.kind === 'local')); ui.dialog = { title: 'Loa mặc định', body: ls.length ? 'Loa này được chọn sẵn mỗi lần mở ứng dụng.' : 'Chưa có loa nào. Quét loa ở mục Loa.', buttons: [...ls.map(d => ({ label: (c.reg.defaultUdn === d.udn ? '● ' : '') + c.displayName(d), fn: () => c.setDefaultSpeaker(d.udn) })), { label: 'Dùng loa dùng gần nhất', fn: () => c.setDefaultSpeaker(null) }, { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  ui.renameMenu = udn => { openDlg(); ui.dialog = { title: 'Đổi tên loa', body: 'Nhập tên mới bằng bàn phím trên màn hình (chưa gõ được dấu tiếng Việt), hoặc chọn tên có sẵn.', buttons: [{ label: 'Nhập tên mới…', fn: () => { const d = c.reg.get(udn); ui.kbDialog('Tên loa', d ? c.displayName(d) : '', n => { if (n) c.rename(udn, n); else c.toast('Tên trống: giữ nguyên'); }); }, keep: true }, ...PRESET_NAMES.map(n => ({ label: n, fn: () => c.rename(udn, n) })), { label: 'Dùng tên gốc', fn: () => c.rename(udn, '') }, { label: 'Hủy', fn: () => {} }] }; render('dlg:0'); };
  ui.testMenu = async udn => {
    const show = (btns) => { openDlg(); ui.dialog = { title: 'Kiểm tra thiết bị', body: (c.s.testLog || []).join('\n'), pre: true, buttons: btns }; render('dlg:0'); };
    c.s.testLog = []; show([{ label: 'Đang kiểm tra…', fn: () => {}, keep: true }]);
    const log = await c.testDevice(udn, false); log.push('', 'Gợi ý:', ...self.G2P.profiles.advice(c.reg.get(udn)).map(x => '• ' + x)); show([{ label: 'Phát thử bài mẫu (bạn sẽ nghe)', fn: () => ui.audioTest(udn), keep: true }, { label: 'Đóng', fn: () => {} }]);
  };
  ui.audioTest = async udn => {
    c.s.testLog = []; openDlg(); ui.dialog = { title: 'Phát thử', body: 'Đang chạy…', pre: true, buttons: [{ label: '…', fn: () => {}, keep: true }] }; render('dlg:0');
    await c.testDevice(udn, true);
    ui.dialog = { title: 'Bạn có nghe thấy nhạc từ loa không?', body: (c.s.testLog || []).join('\n'), pre: true, buttons: [
      { label: 'Có, tôi nghe thấy', fn: () => { c.confirmHeard(udn); c.stop(true); c.toast('Đã ghi nhận: loa phát được (bạn xác nhận)'); } }, { label: 'Không nghe thấy', fn: () => { c.stop(true); c.toast('Đã ghi nhận: chưa nghe thấy'); } }] }; render('dlg:0');
  };
  ui.refresh = k => render(k);
  const closeDlg = () => { ui.dialog = null; render(ui.prevKey); };
  ui.kbDialog = (title, initial, done, opt = {}) => { openDlg(); if (opt.symbols) LU.st.shift = false; /* URLs/logins start in lower case */ let text = initial || ''; const build = () => h('div', {}, h('pre', { text: '▌' + (opt.mask ? '•'.repeat(text.length) : text) + '▐' }), LU.keyboard(k => { if (k === '<') text = text.slice(0, -1); else if (k === '!') text = ''; else if (k === '^') LU.st.shift = !LU.st.shift; else text += (LU.st.shift && k !== ' ' ? k.toUpperCase() : k); render('kb:' + k); }, opt.symbols));
    ui.dialog = { title, build, buttons: [{ label: 'Xong', primary: true, fn: () => { done(opt.raw ? text : text.trim()); } }, { label: 'Hủy', fn: () => {} }] }; render('kb:a'); };
  ui.trackMenu = (t, list, extra) => { openDlg(); const fav = c.lib.isFav(t.id), pl = extra && extra.playlistId;
    ui.dialog = { title: t.title, body: [t.artist, t.album].filter(Boolean).join(' · '), buttons: [
      { label: 'Phát từ bài này', fn: async () => { c.setQueueSource(list); const r = await c.playTrack(t); r.need === 'speaker' ? ui.go('spk', true) : ui.go('np', true); } },
      { label: 'Phát tiếp theo', fn: () => c.playNext([t]) }, { label: 'Thêm vào hàng đợi', fn: () => c.enqueue([t]) },
      { label: fav ? 'Bỏ yêu thích' : 'Thêm vào yêu thích', fn: () => { c.lib.toggleFav(t.id); c.lib.saveUser(); } },
      { label: 'Thêm vào danh sách phát', fn: () => ui.addToPlaylist([t]), keep: true },
      ...(pl ? [{ label: 'Bỏ khỏi danh sách này', danger: true, fn: () => { c.pls.remove(pl, t.id); } }, { label: 'Di chuyển trong danh sách', fn: () => ui.startGrab('pl', t.id, pl) }] : []),
      ...ui.coverButtons(t), { label: 'Kiểm tra phổ tần', fn: () => ui.spectrum(t), keep: true }, { label: 'Ẩn bài này', fn: () => ui.hideTrackAsk(t), keep: true }, { label: 'Chi tiết', fn: () => ui.details(t), keep: true }, { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  // Reorder mode: after choosing "Di chuyển", Up/Down move the chosen row; OK or Back ends it.
  ui.grab = null;
  ui.startGrab = (kind, id, plId) => { ui.grab = { kind, id, plId }; c.toast('Dùng Lên/Xuống để di chuyển, OK để xong', 6000); render('row:' + id); };
  ui.endGrab = () => { if (!ui.grab) return false; const id = ui.grab.id; ui.grab = null; render('row:' + id); return true; };
  ui.grabMove = async dir => {
    const g = ui.grab; if (!g) return; let idx, n, o;
    if (g.kind === 'queue') { idx = c.q.posOf(g.id); n = c.q.length; o = LU.st.q; } else { const ids = c.pls._find(g.plId).ids; idx = ids.indexOf(g.id); n = ids.length; o = LU.st.p; }
    const to = idx + dir; if (idx < 0 || to < 0 || to >= n) return;
    if (g.kind === 'queue') { const ok = await c.queueMove(g.id, to); if (!ok) return; } else c.pls.moveTrack(g.plId, g.id, to);
    if (to < o.offset) o.offset = to; else if (to >= o.offset + 8) o.offset = to - 7; render('row:' + g.id);
  };
  // add one or many tracks to a playlist (choose one, or create a new one)
  ui.addToPlaylist = tracks => { const list = Array.isArray(tracks) ? tracks : [tracks], ls = c.pls.list(); ui.dialog = { title: 'Thêm ' + (list.length > 1 ? list.length + ' bài ' : '') + 'vào danh sách', body: ls.length ? '' : 'Chưa có danh sách nào.', buttons: [...ls.map(p => ({ label: p.name + ' (' + p.count + ')', fn: () => { const n = c.pls.addMany(p.id, list.map(t => t.id)); c.toast(n ? 'Đã thêm ' + n + ' bài vào ' + p.name : 'Đã có sẵn trong ' + p.name); } })), { label: '+ Danh sách mới', fn: () => ui.newPlaylist(list), keep: true }, { label: 'Hủy', fn: () => {} }] }; render('dlg:0'); };
  ui.newPlaylist = tracks => { const list = tracks ? (Array.isArray(tracks) ? tracks : [tracks]) : []; ui.kbDialog('Tên danh sách phát', '', name => { try { const id = c.pls.create(name); if (list.length) c.pls.addMany(id, list.map(t => t.id)); c.toast('Đã tạo danh sách: ' + name); } catch (e) { c.toast(e.message === 'playlist: name already used' ? 'Tên đã được dùng' : 'Tên không hợp lệ'); } }); };
  // smart lists (virtual, read-only): 'smart:<kind>'. The random one is drawn once per opening so scrolling does not reshuffle it.
  ui.smart = null;
  ui.openSmart = kind => { ui.smart = { kind, list: c.lib.smartList(kind) }; LU.openPlaylist(ui, 'smart:' + kind); };
  ui.playlistView = id => { if (String(id).indexOf('smart:') === 0) { const kind = id.slice(6), def = self.G2P.library.SMART.find(x => x.id === kind); if (!def) throw new Error('unknown smart list'); const l = ui.smart && ui.smart.kind === kind ? ui.smart.list : (ui.smart = { kind, list: c.lib.smartList(kind) }).list;
      return { title: def.title, headFn: l.length ? LU.actions(ui, l) : null, rows: l.map(t => ({ key: 'row:' + t.id, label: t.title, sub: [t.artist, t.album].filter(Boolean).join(' · '), right: '', ok: () => ui.trackMenu(t, l) })), empty: 'Chưa có bài nào thuộc danh sách này.' }; }
    const p = c.pls._find(id); const l = c.pls.tracks(id, c.lib); return { title: p.name, headFn: l.length ? LU.actions(ui, l) : null, rows: l.map(t => ({ key: 'row:' + t.id, label: t.title, sub: t.artist, right: '', grab: !!(ui.grab && ui.grab.kind === 'pl' && ui.grab.id === t.id), ok: () => (ui.grab ? ui.endGrab() : ui.trackMenu(t, l, { playlistId: id })) })), empty: 'Danh sách trống. Mở một bài trong Thư viện và chọn "Thêm vào danh sách phát".' }; };
  // Queue: actions on one row, and whole-queue actions
  ui.queueMenu = t => { openDlg(); const cur = c.q.current(), isCur = cur && cur.id === t.id;
    ui.dialog = { title: t.title, body: [t.artist, t.album].filter(Boolean).join(' · ') + (isCur ? '\n(đang phát)' : ''), buttons: [
      ...(isCur ? [] : [{ label: 'Phát từ bài này', fn: () => c.queueJump(t.id) }, { label: 'Phát tiếp theo', fn: () => { const p = c.q.posOf(cur ? cur.id : t.id); return c.queueMove(t.id, p + (c.q.posOf(t.id) > p ? 1 : 0)); } }]),
      { label: 'Di chuyển (Lên/Xuống)', fn: () => ui.startGrab('queue', t.id) },
      ...(isCur ? [] : [{ label: 'Xóa khỏi hàng đợi', danger: true, fn: () => c.queueRemove(t.id) }]),
      { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  ui.queueActions = () => h('div', { class: 'ctl' }, h('div', { class: 'f btn', 'data-key': 'qclear', 'data-first': '', onclick: () => ui.confirm('Xóa hàng đợi?', 'Chỉ giữ bài đang phát.', () => c.queueClear(), 'Xóa') }, 'Xóa hàng đợi'), h('div', { class: 'f btn', 'data-key': 'qsave', onclick: () => ui.saveQueueAsPlaylist() }, 'Lưu thành danh sách phát'));
  ui.saveQueueAsPlaylist = () => { const l = c.q.order.map(i => c.q.items[i]).filter(t => c.lib.get(t.id)); if (!l.length) return c.toast('Hàng đợi trống'); ui.newPlaylist(l); };
  ui.playlistMenu = id => { openDlg(); const p = c.pls._find(id); ui.dialog = { title: p.name, body: p.ids.length + ' bài', buttons: [
    { label: 'Mở', fn: () => LU.openPlaylist(ui, id) },
    { label: 'Phát tất cả', fn: () => ui.playList(c.pls.tracks(id, c.lib), false) }, { label: 'Xáo trộn', fn: () => ui.playList(c.pls.tracks(id, c.lib), true) },
    { label: 'Thêm vào hàng đợi', fn: () => c.enqueue(c.pls.tracks(id, c.lib)) },
    { label: 'Nhân bản', fn: () => { try { c.pls.duplicate(id); c.toast('Đã nhân bản'); } catch (e) { c.toast('Không nhân bản được'); } } },
    { label: 'Đổi tên', fn: () => ui.kbDialog('Đổi tên danh sách', p.name, n => { try { c.pls.rename(id, n); } catch (e) { c.toast('Tên không hợp lệ hoặc đã dùng'); } }), keep: true },
    { label: 'Xóa danh sách', danger: true, fn: () => ui.confirm('Xóa danh sách "' + p.name + '"?', 'Các bài vẫn ở trong thư viện.', () => c.pls.delete(id), 'Xóa'), keep: true }, { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  ui.sourceMenu = x => { openDlg(); ui.dialog = { title: LU.srcName(x), body: 'Quét sẽ đọc thẻ nhạc (chỉ phần đầu tệp) và thêm vào thư viện.', buttons: [
    { label: 'Quét thư viện', fn: () => { c.scanSource(x.label); } },
    { label: 'Xóa các bài của nguồn này khỏi thư viện', danger: true, fn: () => ui.confirm('Xóa các bài của nguồn này?', 'Các bài sẽ bị xóa khỏi thư viện (cùng yêu thích). Không đụng tới tệp trên ổ.', () => c.removeSourceTracks(x.src || x.label), 'Xóa'), keep: true }, { label: 'Đóng', fn: () => {} }] }; render('dlg:0'); };
  ui.offlineMenu = x => { openDlg(); const all = c.offlineSources(); ui.dialog = { title: 'Ổ USB đã rút · ' + x.name, body: x.tracks + ' bài của ổ này vẫn nằm trong thư viện nhưng không phát được khi ổ không được cắm. Ví dụ: ' + x.sample, buttons: [
    { label: 'Xóa ổ này khỏi thư viện (' + x.tracks + ' bài)', danger: true, fn: () => ui.confirm('Xóa ổ này khỏi thư viện?', x.tracks + ' bài (cùng yêu thích) sẽ bị xóa khỏi thư viện. Không đụng tới tệp trên ổ; cắm lại và quét là có lại.', () => c.removeSourceTracks(x.src), 'Xóa'), keep: true },
    ...(all.length > 1 ? [{ label: 'Xóa tất cả ổ đã rút (' + all.length + ' ổ)', danger: true, fn: () => ui.confirm('Xóa tất cả ổ đã rút?', all.reduce((a, y) => a + y.tracks, 0) + ' bài sẽ bị xóa khỏi thư viện.', () => all.forEach(y => c.removeSourceTracks(y.src)), 'Xóa'), keep: true }] : []), { label: 'Đóng', fn: () => {} }] }; render('dlg:' + (ui.dialog.buttons.length - 1)); };
  function openDlg() { if (!ui.dialog) ui.prevKey = Focus.key(); }
  // Dialog: the button area scrolls if the menu is taller than the screen (11-button track menu was 1138 px tall). A solid "primary" button is only drawn where the dialog says so (confirm / Done), never as a static
  // highlight in action menus: focus must always be the strongest mark on screen. The fade-in runs once per dialog (a re-render, e.g. every key of the on-screen keyboard, must not replay it).
  function dialogEl() { const d = ui.dialog, fresh = !d._shown; d._shown = true; if (fresh) d._focusPane = true;
    const cols = !d.row && !d.build && !d.pre && d.buttons.length > 6;   /* long action menus use two columns, so every button stays large and on screen */
    return h('div', { class: 'overlay' + (fresh ? ' in' : '') }, h('div', { class: 'dlg' + (d.pre ? ' wide' : '') + (d.kind === 'confirm' ? ' confirm' : '') + (cols ? ' menu' : '') + (fresh ? ' in' : '') }, h('h1', { text: d.title }), d.build ? d.build() : null, d.body ? (d.pre ? h('div', { class: 'dwrap' }, h('div', { class: 'f dscroll', 'data-key': 'dscroll' }, h('pre', { text: d.body })), h('div', { class: 'dsb' }, h('i'))) : h('div', { class: 'dim mt dbody', text: d.body })) : null,
      h('div', { class: 'dbtns' + (d.row ? ' inline' : '') + (cols ? ' cols' : '') }, d.buttons.map((b, i) => h('div', { class: 'f btn' + (b.primary && !b.danger ? ' primary' : '') + (b.danger ? ' danger' : ''), 'data-key': 'dlg:' + i, onclick: () => { const keep = b.keep; if (!keep) ui.dialog = null; b.fn(); if (!keep && !ui.dialog) render(ui.prevKey); } }, b.label))))); }
  // Long text in a dialog (speaker details, figures…): the pane takes focus only if it really overflows; Up/Down scroll it, and when it is at an end the key moves focus on (so the buttons stay reachable).
  const sbUpdate = el => { const wrap = el.parentElement, i = wrap && wrap.querySelector('.dsb i'); if (!i) return; const sh = el.scrollHeight || 1; i.style.height = Math.max(8, el.clientHeight / sh * 100) + '%'; i.style.top = el.scrollTop / sh * 100 + '%'; };
  const fitDialogScroll = () => { for (const el of document.querySelectorAll('.dscroll')) { const more = el.scrollHeight > el.clientHeight + 2, wrap = el.parentElement; el.classList.toggle('f', more); wrap.classList.toggle('more', more); if (more) sbUpdate(el); }
    const d = ui.dialog; if (d && d._focusPane) { d._focusPane = false; const el = document.querySelector('.dscroll.f'); if (el) Focus.set(el); } };
  const setKids = (el, kids) => { el.textContent = ''; for (const k of kids) if (k) el.append(k); };   // replaceChildren is not in Chromium 85
  function render(focusKey) {
    self.G2P.ui.coverReset();
    let key = focusKey || Focus.key(); const scr = ui.screen; document.body.classList.toggle('upnp-mode', scr === 'upnp'); const body = SC[SCREENS[scr]](c, ui), TY = self.G2P.skin.rich();
    if (TY) { const ek = scr + '|' + ui.npView; if (ui._ek !== ek) { ui._ek = ek; body.classList.add('enter'); } }   /* typography skin: fade the content in when the SCREEN changes (never on a plain re-render) */
    setKids(railEl, [h('div', { id: 'brand' }, h('img', { src: 'img/logo.png', alt: '' }), 'Kutit', h('span', { text: 'Play' })), ...(scr === 'np' ? [['np', T('nav.np')]] : []).concat(NAV).map(([k, t]) => h('div', { class: 'f nav' + (k === scr ? ' sel' : ''), 'data-key': 'nav:' + k, onclick: () => ui.go(k) }, ...(TY ? [self.G2P.nowplaying.ico(k === 'lib' ? 'note' : k), h('span', { class: 'nt', text: t })] : [t]))), SC.mini(c, ui)]);
    if (!c.s.toast) ui._toastSeen = ''; const newToast = !!c.s.toast && ui._toastSeen !== c.s.toast; if (c.s.toast) ui._toastSeen = c.s.toast;   /* fade in once per message, not on every re-render */
    setKids(mainEl, [body, c.s.toast ? h('div', { class: 'toast' + (c.s.toastWarn ? ' warn' : '') + (newToast ? ' in' : ''), text: c.s.toast }) : null, ui.dialog ? dialogEl() : null]);
    Focus.scope = ui.dialog ? mainEl.querySelector('.overlay') : null; if (key === '@row') { const r = mainEl.querySelector('.row.f'); key = r ? r.getAttribute('data-key') : null; } Focus.restore(key); requestAnimationFrame(() => { if (TY) self.G2P.nowplaying.fit(); self.G2P.ui.fitMarquee(document); fitDialogScroll(); });
  }
  document.addEventListener('keydown', e => {
    const k = e.keyCode; const dirs = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
    if ((k === 38 || k === 40) && ui.dialog && Focus.cur && Focus.cur.classList.contains('dscroll')) { const el = Focus.cur, max = el.scrollHeight - el.clientHeight, step = 116;
      if (k === 40 && el.scrollTop < max - 1) { el.scrollTop = Math.min(max, el.scrollTop + step); sbUpdate(el); e.preventDefault(); return; } if (k === 38 && el.scrollTop > 1) { el.scrollTop = Math.max(0, el.scrollTop - step); sbUpdate(el); e.preventDefault(); return; } }
    { const fk = Focus.cur && Focus.cur.getAttribute('data-key'), sp = !!(Focus.cur && Focus.cur.classList.contains('split'));
      if (ui.volEdit && !(fk === 'vol' && sp)) ui.volEdit = false;   // focus left the slider: it is locked again
      if (!ui.dialog && fk === 'vol') {
        if (!sp) { if (k === 37 || k === 39) { c.changeVolume(k === 39 ? 5 : -5); e.preventDefault(); return; } }   // Luxury volume slider in the left menu: left/right = quieter/louder, OK = mute
        else if (ui.volEdit) { if (k === 37 || k === 39) { c.changeVolume(k === 39 ? 5 : -5); e.preventDefault(); return; } if (k === 10009 || k === 27) { ui.volEdit = false; ui.refresh('vol'); e.preventDefault(); return; } if (k === 38 || k === 40) ui.volEdit = false; }   // Classic slider: unlocked by OK; OK (the click) or Back locks it
      } }
    if ((k === 37 || k === 39) && !ui.dialog && Focus.cur && Focus.cur.getAttribute('data-key') === 'seek') { c.seekRel(k === 39 ? c.settings.get('seekStep') : -c.settings.get('seekStep')); e.preventDefault(); return; }   // seek bar: left/right tua 10 s
    if (ui.screen === 'np' && ui.npView === 'lyrics' && !ui.dialog && (k === 38 || k === 40) && ui.lyr && ui.lyr.v && ui.lyr.v.found && !ui.lyr.v.synced) { ui.lyr.offset = Math.max(0, Math.min((ui.lyr.v.lines.length || 1) - 1, (ui.lyr.offset || 0) + (k === 40 ? 3 : -3))); ui.refresh('lyrback'); e.preventDefault(); return; }   // plain lyrics: scroll
    if (ui.grab && !ui.dialog) { if (k === 38 || k === 40) { ui.grabMove(k === 40 ? 1 : -1); e.preventDefault(); return; } if (k === 13 || k === 10009 || k === 27) { ui.endGrab(); e.preventDefault(); return; } }
    if ((k === 38 || k === 40) && !ui.dialog && LU.edge(ui, k === 40 ? 1 : -1)) { e.preventDefault(); return; }   // scroll the list/grid window at its edge
    if (dirs[k]) { const inRail = Focus.cur && railEl.contains(Focus.cur); const zone = ui.dialog ? mainEl.querySelector('.overlay') : (inRail ? railEl : mainEl); const moved = Focus.move(dirs[k], zone);
      if (!moved && (k === 40 || k === 38) && !ui.dialog && (ui.screen === 'lib' || ui.screen === 'lists' || (ui.screen === 'np' && ui.npView === 'queue')) && Focus.cur && Focus.cur.classList.contains('row')) LU.shift(ui, k === 40 ? 1 : -1);
      else if (!moved && dirs[k] === 'left' && !inRail && !ui.dialog) { remember(); Focus.restore('nav:' + ui.screen); }            // leftmost item -> rail (current screen)
      else if (dirs[k] === 'right' && inRail && !ui.dialog) enterMain(false);
      e.preventDefault(); }
    else if (k === 13) { Focus.activate(); e.preventDefault(); }
    else if (k === 10009 || k === 27) {                       // Back
      if (ui.dialog) { ui.dialog = null; render(ui.prevKey); } else if ((ui.screen === 'lib' || ui.screen === 'lists' || ui.screen === 'np' || ui.screen === 'set') && LU.back(ui)) { } else if (ui.screen !== 'np') ui.askExit(); else if (Focus.cur && mainEl.contains(Focus.cur)) { remember(); Focus.restore('nav:' + ui.screen); } else ui.go('home'); e.preventDefault(); }
    else if (k === 415 || k === 10252) c.togglePlay(); else if (k === 19) c.togglePlay(); else if (k === 413) c.stop(); else if (k === 417) c.seekRel(10); else if (k === 412) c.seekRel(-10);
  });
  const boot = () => { railEl = h('div', { id: 'rail' }); mainEl = h('div', { id: 'main' }); root.append(railEl, mainEl);
    try { tizen.tvinputdevice.registerKeyBatch(['MediaPlay', 'MediaPause', 'MediaStop', 'MediaPlayPause', 'MediaRewind', 'MediaFastForward']); } catch (e) {}
    self.G2P.oled.init({ getText: () => { const t = c.s.track; return t ? t.title + (t.artist ? ' — ' + t.artist : '') : ''; } });
    // The controller emits about once a second while playing (position tick). Rebuilding the whole screen that often churns the DOM under the pointer/focus (visible as
    // blinking on the TV), so re-render only when something other than the position changed; on Now Playing a position-only tick just moves the bar and the time.
    let lastSig = '';
    const sigOf = () => { try { const s = Object.assign({}, c.s, { position: 0 }); return JSON.stringify([ui.screen, ui.npView, !!ui.dialog, s, c.pb.state, c.scan, c.lib ? c.lib.size : 0, c.svc ? c.svc.port : 0, c.covers ? c.covers.rev : 0, c._cloudReg ? c._cloudReg.ids.size : 0, c.q.length, c.q.pos, c.speakers.map(d => [d.udn, d.available]), c.offline ? c.offline.size : 0, c.netSources ? c.netSources.list().map(x => x.lastScan) : 0]); } catch (e) { return null; } };
    c.on(() => {
      if (ui.screen === 'np' && ui.npView === 'lyrics' && ui.lyr && c.s.track && ui.lyr.id !== c.s.track.id) { ui.openLyrics(); return; }   // the track changed while the lyrics were open
      const sig = sigOf(); if (sig !== null && sig === lastSig) { if (ui.screen === 'home' && !ui.dialog && self.G2P.skin.rich()) self.G2P.homedash.patch(c); if (ui.screen === 'np' && !ui.dialog) { if (ui.npView === 'main') self.G2P.nowplaying.patch(c); else if (ui.npView === 'lyrics') self.G2P.nowplaying.patchLyrics(c, ui); } return; } lastSig = sig; render(); }); const first = c.init(); c.startHistory();
    // first screen: the user's choice (Settings → Chung); with the default and no speaker yet, start on the speaker list so the first run is obvious
    const sp = c.settings.get('startPage'); ui.screen = sp === 'last' ? c.settings.get('lastScreen') : sp === 'home' ? (c.selected ? 'home' : 'spk') : sp; if (ui.screen === 'np' && !c.s.track) ui.screen = 'home';
    window.addEventListener('error', e => { try { c.log.error('js', String(e.message || 'lỗi') + ' @ ' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || 0), 'uncaught'); } catch (z) {} });
    window.addEventListener('unhandledrejection', e => { try { c.log.error('js', 'Promise bị từ chối: ' + String(e.reason && e.reason.message || e.reason), 'unhandled'); } catch (z) {} });
    render(); first.then(() => render()); const done = () => { const sp = document.getElementById('splash'); if (sp) { sp.classList.add('out'); setTimeout(() => sp.remove(), 500); } }; first.then(done, done); setTimeout(done, 4000);
    /* startup timings for the performance recorder (ms since the page started navigating) */
    const t0 = (performance.timing && performance.timing.navigationStart) || 0, since = () => (t0 ? Date.now() - t0 : Math.round(performance.now())); const dcl = since(); requestAnimationFrame(() => { const fr = since(); first.then(() => { const idn = since(); c._diagStart(); setTimeout(() => c.reportStartup({ dclMs: dcl, firstRenderMs: fr, initDoneMs: idn }), 1500); }, () => c._diagStart()); }); };
  // open the big-index store (IndexedDB) first; if that is unavailable or slow the app starts on plain localStorage
  document.addEventListener('DOMContentLoaded', () => { const S = self.G2P.idbstore; (S ? S.open(localStorage) : Promise.resolve(null)).then(st => { if (st) c.store = st; }, () => {}).then(boot); });
  self.G2P.app = { c, ui };
})();
