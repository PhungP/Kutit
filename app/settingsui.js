// Settings screen: a list of groups, each group its own small page (Back returns). Also the error-log viewer and the update checker.
(function () {
  const { h } = self.G2P.ui; const LU = () => self.G2P.libui; const UP = () => self.G2P.updates;
  const S = { view: 'home', log: { offset: 0 }, logSev: 'warn', logSrc: 'app', svc: null, upd: { state: 'idle' } };
  const btn = (key, label, fn, o = {}) => h('div', { class: 'f btn' + (o.primary ? ' primary' : '') + (o.small ? ' small' : ''), 'data-key': key, ...(o.first ? { 'data-first': '' } : {}), onclick: fn }, label);
  const row = (a, b) => h('div', { class: 'row' }, h('span', { text: a }), h('span', { class: 'dim', text: b }));
  const GROUPS = [['general', 'Chung', 'Trang khởi động, bước tua'], ['library', 'Thư viện', 'Nguồn, lịch sử nghe'], ['playback', 'Phát nhạc', 'Loa mặc định, hàng đợi'], ['network', 'Mạng', 'Loa, máy chủ nhạc'], ['appearance', 'Giao diện', 'Chống lưu ảnh OLED'], ['updates', 'Cập nhật', 'Kiểm tra bản mới'], ['diag', 'Chẩn đoán', 'Nhật ký lỗi, kiểm tra mạng'], ['about', 'Giới thiệu', 'KutitPlay, phiên bản']];
  const TITLES = Object.fromEntries(GROUPS.map(g => [g[0], g[1]])); TITLES.log = 'Nhật ký lỗi'; TITLES.hidden = 'Bài và thư mục đã ẩn';
  const START_LABEL = { home: 'Trang chủ', lib: 'Thư viện', lists: 'Danh sách phát', np: 'Đang phát', spk: 'Loa', last: 'Màn hình lần trước' };
  const cyc = (arr, cur) => arr[(arr.indexOf(cur) + 1) % arr.length];
  const hms = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0'); };
  // Release notes are written in Vietnamese, then an invisible `<!--EN-->` marker, then English: show the part for the interface language (Vietnamese when there is no English part)
  const notesFor = n => { const p = String(n || '').split('<!--EN-->'), pick = self.G2P.i18n.lang === 'en' && p[1] && p[1].trim() ? p[1] : p[0]; return pick.trim(); };
  const fmtMs = ms => (ms >= 3600000 ? Math.floor(ms / 3600000) + ' giờ ' + Math.floor(ms / 60000) % 60 + ' phút' : Math.max(0, Math.round(ms / 60000)) + ' phút');
  const FIRST = { general: 'startpage', library: 'clrhist', playback: 'defspk', network: 'rescan', appearance: 'oled', updates: 'updrepo', diag: 'openlog', about: 'github' };   // first control of each page gets the focus
  const go = (ui, v, key) => { S.view = v; ui.refresh(key || 'setback'); };

  function render(c, ui) {
    if (S.view === 'home') return h('div', {}, h('h1', { text: 'Cài đặt' }), h('div', { class: 'list' }, GROUPS.map(([k, t, d], i) => h('div', { class: 'f row', 'data-key': 'grp:' + k, ...(i === 0 ? { 'data-first': '' } : {}), onclick: () => go(ui, k, FIRST[k]) }, h('span', { text: t }), h('span', { class: 'dim', style: 'font-size:22px', text: d })))));
    const body = { general, library, playback, network, appearance, updates, diag, about, log: logPage, hidden }[S.view](c, ui);
    return h('div', {}, h('h1', { text: TITLES[S.view] }), body, h('div', { class: 'mt' }, btn('setback', '← Cài đặt', () => back(ui))));
  }
  function back(ui) { if (S.view === 'home') return false; const from = S.view; S.view = from === 'log' ? 'diag' : from === 'hidden' ? 'library' : 'home'; ui.refresh(from === 'log' ? 'grp:diag' : from === 'hidden' ? 'hiddenbtn' : 'grp:' + from); return true; }

  function general(c, ui) {
    const st = c.settings; return h('div', {}, h('div', { class: 'row' }, h('span', { text: 'Màn hình khi mở ứng dụng' }), h('span', {}, btn('startpage', START_LABEL[st.get('startPage')], () => { st.set('startPage', cyc(self.G2P.settings.START, st.get('startPage'))); ui.refresh('startpage'); }, { small: true, first: true }))),
      h('div', { class: 'row' }, h('span', { text: 'Bước tua (◀ ▶ trên thanh tua)' }), h('span', {}, btn('seekstep', st.get('seekStep') + ' giây', () => { st.set('seekStep', cyc(self.G2P.settings.SEEK, st.get('seekStep'))); ui.refresh('seekstep'); }, { small: true }))),
      h('div', { class: 'row' }, h('span', { text: 'Sao lưu / khôi phục (qua điện thoại, mã QR)' }), h('span', {}, btn('bk', 'Sao lưu', () => ui.backupFlow(), { small: true }), btn('rs', 'Khôi phục', () => ui.restoreFlow(), { small: true }))),
      h('div', { class: 'row' }, h('span', { text: 'Ngôn ngữ giao diện' }), h('span', {}, btn('lang', self.G2P.i18n.LANGS.find(x => x[0] === self.G2P.i18n.lang)[1], () => { const L = self.G2P.i18n.LANGS.map(x => x[0]).filter(l => l === 'vi' || self.G2P.i18n.TABLE[l] && Object.keys(self.G2P.i18n.TABLE[l]).length > 20), I = self.G2P.i18n; I.setLang(cyc(L, I.lang)); ui.refresh('lang'); }, { small: true }))),
      h('div', { class: 'dim', text: 'Lưu ý: bàn phím trên màn hình chỉ gõ được chữ Latin và số. Nhật ký lỗi và một số thông báo kỹ thuật giữ nguyên ngôn ngữ gốc.' }));
  }
  function library(c, ui) {
    const hb = c.lib.habits(), n = c.netSourceList ? c.netSourceList().length : 0;
    return h('div', {}, row('Số bài trong thư viện', String(c.lib.size)), row('Nguồn mạng đã thêm', String(n)), row('Nghe hôm nay / 7 ngày / tổng', [hb.todayMs, hb.weekMs, hb.totalMs].map(ms => self.G2P.i18n.tr(fmtMs(ms))).join(' / '))   /* each figure is translated on its own: the joined string would match the wrong template */,
      c.lib.topArtists(3).length ? h('div', { class: 'dim', text: 'Nghệ sĩ nghe nhiều: ' + c.lib.topArtists(3).map(a => a.name + ' (' + a.plays + ')').join(', ') }) : null,
      h('div', { class: 'row' }, h('span', { text: 'Ẩn nhạc từ ổ USB đã rút khỏi thư viện' }), h('span', {}, btn('hideoff', c.settings.get('hideOffline') ? 'Bật' : 'Tắt', () => { c.settings.set('hideOffline', !c.settings.get('hideOffline')); c.applyHidden(); ui.refresh('hideoff'); }, { small: true }))),
      h('div', { class: 'mt' }, btn('hiddenbtn', 'Bài và thư mục đã ẩn — hiện lại (' + (c.lib.hideT.size + c.lib.hideF.length) + ')', () => go(ui, 'hidden', 'unhall'), { small: true })),
      h('div', { class: 'mt' }, btn('clrhist', 'Xóa lịch sử nghe', () => ui.confirm('Xóa lịch sử nghe?', 'Xóa danh sách gần đây, số lần nghe và thời gian nghe. Yêu thích và danh sách phát giữ nguyên.', () => { c.lib.clearHistory(); c.lib.saveUser(); c.toast('Đã xóa lịch sử nghe'); }, 'Xóa'), { first: true })),
      h('div', { class: 'dim mt', text: c.storeInfo().backend === 'indexeddb' ? 'Chỉ mục lưu trong IndexedDB của ứng dụng (≈64 MB: hàng chục nghìn bài, tới 40.000 bài mạng mỗi nguồn). Quản lý nguồn ở mục Nguồn.' : 'Chỉ mục lưu trong bộ nhớ ứng dụng (≈4,5 MB: khoảng 9.000 bài mạng hoặc 16.000 bài USB). Quản lý nguồn ở mục Nguồn.' }));
  }
  function playback(c, ui) {
    const d = c.reg.defaultUdn && c.reg.get(c.reg.defaultUdn);
    return h('div', {}, row('Loa đang dùng', c.selected ? c.displayName(c.selected) : 'chưa chọn'), row('Loa mặc định', d ? c.displayName(d) : 'loa dùng gần nhất'), h('div', { class: 'mt' }, btn('defspk', 'Chọn loa mặc định', () => ui.defaultSpeakerMenu(), { first: true })),
      row('Lặp lại', { off: 'tắt', all: 'tất cả', one: '1 bài' }[c.q.repeat]), row('Ngẫu nhiên', c.q.shuffle ? 'bật' : 'tắt'), row('Hàng đợi', c.q.length + ' bài'),
      h('div', { class: 'dim', text: 'Hàng đợi và vị trí phát được lưu và khôi phục khi mở lại (không tự phát). Khi loa mất kết nối, service nền tự thử nối lại có giới hạn.' }));
  }
  function network(c, ui) {
    return h('div', {}, row('Máy chủ nhạc trên TV', String(c.s.server).indexOf('service:') === 0 ? 'service nền ' + c.s.tvIp + ':' + String(c.s.server).slice(8) : c.s.server === 'listening' ? 'trong ứng dụng ' + c.s.tvIp : 'chưa chạy (mở khi phát nhạc)'), row('Loa đã lưu', String(c.speakers.length)), row('Quét gần nhất', c.s.scanNote || '—'),
      h('div', { class: 'mt' }, btn('rescan', 'Quét lại loa', () => c.discover(), { first: true }), btn('addip', 'Thêm loa theo IP', () => ui.addIpDialog())),
      h('div', { class: 'dim mt', text: 'Máy chủ nhạc chỉ nhận kết nối từ cùng mạng LAN (xem SECURITY.md). Loa và nguồn mạng quản lý ở mục Loa và Nguồn.' }));
  }
  function appearance(c, ui) {
    const o = self.G2P.oled, SK = self.G2P.skin;
    return h('div', {}, h('div', { class: 'row' }, h('span', { text: 'Chống lưu ảnh OLED' }), h('span', {}, btn('oled', o.enabled() ? 'Bật' : 'Tắt', () => { o.setEnabled(!o.enabled()); ui.refresh('oled'); }, { small: true, first: true }))),
      h('div', { class: 'dim', text: 'Dịch hình vài điểm ảnh mỗi phút; giảm sáng sau 5 phút và màn hình chờ sau 15 phút không bấm phím (chế độ bảo vệ màn hình của chính TV có thể bật trước).' }),
      h('div', { class: 'row' }, h('span', { text: 'Kiểu giao diện' }), h('span', {}, btn('skin', SK.names[SK.id], () => SK.set(SK.next(), () => ui.refresh('skin')), { small: true }))),
      h('div', { class: 'dim', text: 'Gốc: như bản 1.8.4. Luxury: chữ lớn, đen OLED, vàng champagne, viền mảnh, thêm chế độ Nghe thuần và Môi trường. Chỉ nạp kiểu đang chọn.' }));
  }
  function about(c, ui) {
    const I = self.G2P.i18n, D = I.DEV;
    return h('div', { class: 'about' }, h('img', { class: 'applogo', src: 'img/logo.png', alt: '' }), h('div', { class: 'title' }, 'Kutit', h('span', { text: 'Play' })), h('div', { class: 'dim', text: 'Phiên bản ' + c.version }),
      h('div', { class: 'mt', style: 'font-size:32px' }, 'Developed by ', h('b', { text: D.name })),
      h('div', { class: 'f row', 'data-key': 'github', 'data-first': '', style: 'margin-top:14px;max-width:760px', onclick: () => ui.openLink(D.github) }, h('span', { text: 'GitHub' }), h('span', { class: 'dim', text: D.github })),
      h('div', { class: 'dim', style: 'margin-top:22px', text: D.copyright }));
  }
  // ---- updates
  const fetchJson = async (url) => { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000); try { const r = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal }); let json = null; try { json = await r.json(); } catch (e) {} return { status: r.status, json }; } finally { clearTimeout(t); } };
  const fetchBytes = async (url) => { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000); try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return new Uint8Array(await r.arrayBuffer()); } finally { clearTimeout(t); } };
  function installText(rel, v) {
    const a = rel.asset, f = a ? a.name : 'KutitPlay-' + rel.version + '-unsigned.zip', zip = /\.zip$/i.test(f);
    return 'Cài bản ' + rel.version + ' (TV không cho app tự cài, nên làm trên máy tính cùng mạng với TV):\n1) Tải ' + f + (a ? '\n   ' + a.url : '\n   ' + (rel.pageUrl || 'trang phát hành trên GitHub')) + '\n2) Kiểm SHA-256: ' + (v && v.sha256 ? v.sha256 : rel.sha256 || '(xem tệp .sha256 cùng trang)')
      + (zip ? '\n3) Giải nén, ký gói bằng chứng chỉ Samsung của bạn (docs/INSTALL.md)' : '') + '\n' + (zip ? '4' : '3') + ') sdb connect <IP TV>\n   tizen install -n <tệp .wgt đã ký> -s <IP TV>:26101 -- <thư mục chứa tệp>\n' + (zip ? '5' : '4') + ') sdb -s <IP TV>:26101 shell 0 was_kill GrapePlay1.media\n\nDữ liệu (thư viện, danh sách phát, loa) được giữ vì mã gói không đổi. Gói phải được ký bằng chứng chỉ có DUID của TV.';
  }
  async function check(c, ui) {
    const repo = c.settings.get('updateRepo'); S.upd = { state: 'checking' }; ui.refresh('updcheck'); c.log.info('update', 'Kiểm tra bản mới ở ' + (repo || '(chưa cấu hình)'));
    const r = await UP().checkLatest({ repo, current: c.version, fetchJson }); S.upd = r.ok ? { state: 'done', r } : { state: 'error', error: r.error }; if (!r.ok) c.log.warn('update', r.error); else c.log.info('update', 'Bản mới nhất: ' + r.latest + (r.newer ? ' (mới hơn ' + c.version + ')' : ' (không mới hơn)')); if (S.view === 'updates') ui.refresh('updcheck');
  }
  async function download(c, ui) {
    const r = S.upd.r; S.upd = Object.assign({}, S.upd, { dl: { state: 'busy' } }); ui.refresh('upddl'); let expected = r.release.sha256;
    if (!expected && r.release.hashAsset) { try { const b = await fetchBytes(r.release.hashAsset.url); expected = (/[a-f0-9]{64}/i.exec(new TextDecoder().decode(b)) || [null])[0]; } catch (e) { /* no published hash */ } }
    const v = await UP().verifyDownload({ asset: r.release.asset, expected, fetchBytes }); S.upd.dl = v.ok ? { state: 'done', v } : { state: 'error', error: v.error }; c.log[v.ok && v.match !== false ? 'info' : 'warn']('update', v.ok ? 'Tải ' + v.size + ' byte, SHA-256 ' + (v.match === true ? 'KHỚP' : v.match === false ? 'KHÔNG KHỚP' : 'chưa có giá trị công bố') : v.error); if (S.view === 'updates') ui.refresh('upddl');
  }
  function updates(c, ui) {
    const repo = c.settings.get('updateRepo'), u = S.upd; const kids = [row('Phiên bản đang chạy', c.version), row('Kho cập nhật (GitHub)', repo || 'chưa cấu hình'),
      h('div', { class: 'row' }, h('span', { text: 'Tự báo khi có bản mới (kiểm tra tối đa 1 lần/ngày)' }), h('span', {}, btn('updauto', c.settings.get('updateCheck') ? 'Bật' : 'Tắt', () => { c.settings.set('updateCheck', !c.settings.get('updateCheck')); ui.refresh('updauto'); })))];
    kids.push(h('div', { class: 'mt' }, btn('updrepo', 'Đặt kho cập nhật', () => ui.kbDialog('Kho GitHub (dạng chủ-sở-hữu/tên-kho)', repo || 'PhungP/Kutit', v => { try { c.settings.set('updateRepo', v.trim()); S.upd = { state: 'idle' }; ui.refresh('updrepo'); } catch (e) { c.toast('Địa chỉ kho không hợp lệ'); } }, { symbols: true }), { first: true }), btn('updcheck', u.state === 'checking' ? 'Đang kiểm tra…' : 'Kiểm tra bản mới', () => { if (u.state !== 'checking') check(c, ui); })));
    if (u.state === 'error') kids.push(h('div', { class: 'row mt' }, h('span', { text: u.error })));
    if (u.state === 'done') { const r = u.r, rel = r.release; kids.push(row('Bản mới nhất', rel.version + (r.newer ? ' — MỚI HƠN' : ' — không mới hơn bản đang chạy')), (notesFor(rel.notes) ? h('div', { class: 'dim', style: 'white-space:pre-wrap;max-height:220px;overflow:hidden', text: notesFor(rel.notes).split('\n').slice(0, 8).join('\n') }) : null));
      if (r.newer) { kids.push(h('div', { class: 'mt' }, rel.asset ? btn('upddl', u.dl && u.dl.state === 'busy' ? 'Đang tải…' : 'Tải về TV và kiểm SHA-256', () => { if (!(u.dl && u.dl.state === 'busy')) download(c, ui); }) : h('span', { class: 'dim', text: 'Bản phát hành không có tệp .wgt.' }), rel.pageUrl ? btn('updqr', 'Mã QR trang tải', () => ui.qrFlow({ title: 'Tải bản ' + rel.version, url: rel.pageUrl, lines: ['Quét mã QR bằng điện thoại để mở trang tải về.', 'Rồi cài từ máy tính theo "Cách cài đặt".'] })) : null, btn('updhow', 'Cách cài đặt', () => ui.info('Cài bản ' + rel.version, installText(rel, u.dl && u.dl.state === 'done' ? u.dl.v : null))))); }
      if (u.dl && u.dl.state === 'done') kids.push(row('SHA-256 tải về', u.dl.v.match === true ? '✔ KHỚP giá trị công bố' : u.dl.v.match === false ? '✘ KHÔNG KHỚP — đừng cài' : 'chưa có giá trị công bố để so'), h('div', { class: 'dim', style: 'font-size:20px;word-break:break-all', text: u.dl.v.sha256 + ' (' + u.dl.v.size + ' byte)' }));
      if (u.dl && u.dl.state === 'error') kids.push(h('div', { class: 'row' }, h('span', { text: u.dl.error }))); }
    kids.push(h('div', { class: 'dim mt', text: 'Không có tự cập nhật: gói phải được cài từ máy tính (xem "Cách cài đặt"). App chỉ kết nối tới api.github.com (tối đa 1 lần/ngày khi bật tự báo) và địa chỉ tệp do GitHub trả về.' }));
    return h('div', {}, ...kids);
  }
  // ---- diagnostics + log viewer
  function diag(c, ui) {
    const k = c.log.counts();
    return h('div', {}, row('Nhật ký của ứng dụng', k.error + ' lỗi, ' + k.warn + ' cảnh báo, ' + k.info + ' thông tin'), row('Địa chỉ IP của TV', c.s.tvIp || 'chưa xác định'), row('Service nền', c.svc ? 'cổng ' + c.svc.port : c.svcError ? 'lỗi: ' + c.svcError : 'chưa chạy'), row('Mã gói', 'GrapePlay1 (giữ nguyên để cài đè không mất dữ liệu)'),
      h('div', { class: 'mt' }, btn('openlog', 'Xem nhật ký lỗi', () => { S.logOpen = true; S.log.offset = 0; go(ui, 'log', 'logsev'); if (S.logSrc === 'service') loadSvc(c, ui); }, { first: true }), btn('perf', 'Số đo hiệu năng', async () => { try { const L = await c.perfReport(); ui.info('Số đo hiệu năng', L.join('\n')); } catch (e) { c.toast('Không đọc được số đo: ' + e.message, 7000); } }), btn('netcheck', 'Kiểm tra mạng', async () => { c.toast('Đang kiểm tra mạng…', 15000); const lines = await c.runNetworkCheck(); ui.info('Kiểm tra mạng', lines.join('\n')); })),
      h('div', { class: 'mt' }, btn('clrdata', 'Xóa loa và cài đặt đã lưu', () => ui.confirm('Xóa toàn bộ loa và cài đặt đã lưu?', 'Không xóa thư viện, danh sách phát, yêu thích. Không thể hoàn tác.', () => c.resetData(), 'Xóa'))),
      h('h2', { class: 'mt', text: 'Giới hạn đã biết' }), h('div', { class: 'dim', text: 'Khi bấm Home, loa ngắt luồng vài giây rồi service nền tự phát tiếp đúng vị trí. Khi TV standby thật, mạng bị treo nên nhạc dừng và tự phát tiếp sau khi TV bật lại. Mỗi loa chỉ được coi là đã nghe thử khi bạn xác nhận (xem Chi tiết của loa). Máy chủ nhạc chỉ nhận kết nối từ cùng mạng LAN.' }));
  }
  async function loadSvc(c, ui) { S.svc = { state: 'loading' }; if (S.view === 'log') ui.refresh('logsrc'); const r = await c.serviceLog(); S.svc = { state: 'done', r }; if (S.view === 'log') ui.refresh('logsrc'); }
  const SEV_L = { error: 'LỖI', warn: 'Cảnh báo', info: 'Thông tin' };
  function logRows(c, ui) {
    if (S.logSrc === 'app') return c.log.list({ sev: S.logSev }).map((x, i) => ({ key: 'lg:' + i + ':' + x.t, label: hms(x.t) + '  [' + x.mod + '] ' + x.msg + (x.n > 1 ? '  ×' + x.n : ''), sub: SEV_L[x.sev] + (x.code ? ' · ' + x.code : ''), right: '', ok: () => ui.info(SEV_L[x.sev] + ' · ' + x.mod, new Date(x.t).toLocaleString() + (x.n > 1 ? ' (×' + x.n + ', lần cuối)' : '') + '\n\n' + x.msg + (x.code ? '\nMã: ' + x.code : '')) }));
    const sv = S.svc && S.svc.r; if (!sv) return []; const rank = { error: 0, warn: 1, info: 2 }, lim = { warn: 1, all: 2, error: 0 }[S.logSev === 'warn' ? 'warn' : S.logSev];
    return sv.items.slice().reverse().filter(x => rank[x.sev] <= lim).map((x, i) => ({ key: 'sv:' + i, label: (x.t ? hms(x.t) + '  ' : '') + '[' + x.src + '] ' + x.text, sub: SEV_L[x.sev], right: '', ok: () => ui.info(SEV_L[x.sev] + ' · ' + x.src, x.text) }));
  }
  function logView(c, ui) { return { rows: logRows(c, ui), empty: S.logSrc === 'service' ? (S.svc && S.svc.state === 'loading' ? 'Đang đọc nhật ký service…' : S.svc && S.svc.r && !S.svc.r.ok ? S.svc.r.error : 'Không có mục nào ở mức này.') : 'Không có mục nào ở mức này (chọn "Tất cả" để xem cả thông tin).' }; }
  // Tracks and folders the user hid from the library (poor quality, shared by others...). OK on a row brings it back.
  function hidden(c, ui) {
    const it = c.lib.hiddenItems(), srcName = x => (self.G2P.libui && self.G2P.libui.srcName ? self.G2P.libui.srcName(x) : x);
    const rows = [...it.folders.map(f => h('div', { class: 'f row', 'data-key': 'unhf:' + f.src + ':' + f.dir, onclick: () => { c.unhideFolderPath(f.src, f.dir); ui.refresh('unhall'); } }, h('span', { text: '▸ ' + f.dir + ' — ' + srcName(f.src) }), h('span', { class: 'dim', text: f.tracks + ' bài · Hiện lại' }))),
      ...it.tracks.map(t => h('div', { class: 'f row', 'data-key': 'unht:' + t.id, onclick: () => { c.unhideTrackItem(t.id); ui.refresh('unhall'); } }, h('span', { text: t.title + (t.artist ? ' — ' + t.artist : '') }), h('span', { class: 'dim', text: 'Hiện lại' })))];
    return h('div', {}, h('div', { class: 'mt' }, btn('unhall', 'Hiện lại tất cả', () => { c.unhideEverything(); ui.refresh('unhall'); }, { first: true })), rows.length ? h('div', { class: 'list mt' }, rows.slice(0, 60)) : h('div', { class: 'dim mt', text: 'Chưa ẩn bài hay thư mục nào.' }), rows.length > 60 ? h('div', { class: 'dim', text: 'Còn ' + (rows.length - 60) + ' mục nữa (bấm "Hiện lại tất cả" để hiện hết).' }) : null);
  }
  function logPage(c, ui) {
    const sevL = { warn: 'Lỗi + cảnh báo', all: 'Tất cả', error: 'Chỉ lỗi' };
    return h('div', {}, h('div', { class: 'ctl' }, btn('logsev', 'Mức: ' + sevL[S.logSev], () => { S.logSev = cyc(['warn', 'all', 'error'], S.logSev); S.log.offset = 0; ui.refresh('logsev'); }, { small: true, first: true }), btn('logsrc', 'Nguồn: ' + (S.logSrc === 'app' ? 'Ứng dụng' : 'Service nền'), () => { S.logSrc = S.logSrc === 'app' ? 'service' : 'app'; S.log.offset = 0; if (S.logSrc === 'service') loadSvc(c, ui); else ui.refresh('logsrc'); }, { small: true }),
      S.logSrc === 'service' ? btn('logref', 'Làm mới', () => loadSvc(c, ui), { small: true }) : btn('logclr', 'Xóa nhật ký', () => ui.confirm('Xóa nhật ký của ứng dụng?', 'Nhật ký của service nền không xóa được (tự quay vòng).', () => { c.log.clear(); S.log.offset = 0; }, 'Xóa'), { small: true })),
      LU().listBody(c, ui, logView(c, ui), S.log), h('div', { class: 'dim', style: 'font-size:20px', text: 'Mật khẩu, khóa và địa chỉ có chuỗi truy vấn được che trước khi ghi. Bấm một dòng để xem đầy đủ.' }));
  }
  const api = { S, render, back, logView, titles: TITLES };
  (self.G2P = self.G2P || {}).settingsui = api;
})();
