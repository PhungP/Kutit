// Speaker compatibility profiles (DATA, matched by manufacturer/model) + the status model shown in the UI. Pure logic, no DOM.
// A profile only records what was actually tested; nothing is inferred from another model. Unknown speakers get no profile and are shown as untested.
(function () {
  const dep = n => (typeof require === 'function' ? require('./' + n) : self.G2P[n]);
  const LEVELS = ['discovery', 'description', 'avtransport', 'soap', 'mediaDelivery', 'playback'];
  const LEVEL_LABEL = { discovery: 'Đã thấy trên mạng', description: 'Đọc được mô tả thiết bị', avtransport: 'Có dịch vụ phát nhạc', soap: 'Điều khiển được (SOAP)', mediaDelivery: 'Loa tải được nhạc từ TV', playback: 'Đã nghe thử (bạn xác nhận)' };
  const PROFILES = [
    { id: 'jbl-l75ms', label: 'JBL L75ms', match: { manufacturer: /harman|jbl/i, model: /l75ms/i }, status: 'tested', testedOn: '11/2026',
      heard: ['MP3 128 kbps', 'FLAC 16-bit/44,1 kHz', 'FLAC 24-bit/44,1 kHz', 'FLAC 24-bit/192 kHz', 'DSD64 (DSF)', 'WAV 16-bit/44,1 kHz (âm thử 3 giây)'],
      notHeard: ['FLAC 24/48 (byte đã kiểm)', 'WAV nhạc thật', 'M4A/ALAC/AAC', 'DSD128 trở lên'],
      quirks: ['Cổng điều khiển UPnP đổi sau mỗi lần tắt/bật; ứng dụng tìm lại bằng SSDP theo UDN.', 'Bấm Home trên TV làm loa tự ngắt luồng vài giây; ứng dụng tự phát tiếp.', 'Sau khi luồng biến mất giữa chừng, loa có thể kẹt ở tạm dừng 0:00 và bỏ qua Stop; chỉ phát bài mới mới gỡ được.', 'Thời lượng loa báo cho FLAC 24/44,1 lệch với thẻ (chưa giải thích).', 'Chỉ trả lời SSDP unicast khi quét từ máy khác; TV tự quét thì thấy.'] },
    { id: 'yamaha-wxc50', label: 'Yamaha WXC-50', match: { manufacturer: /yamaha/i, model: /wxc-?50/i }, status: 'untested', testedOn: '', heard: [], notHeard: [], quirks: ['Chưa được thử: không có dữ liệu về dịch vụ, định dạng, tua hay âm lượng của loa này.'] },
  ];
  const match = d => { if (!d) return null; const mf = String(d.manufacturer || ''), md = String(d.model || '') + ' ' + String(d.friendlyName || ''); return PROFILES.find(p => p.match.manufacturer.test(mf) && p.match.model.test(md)) || null; };
  const levelsOf = d => LEVELS.map(l => { const v = d.verification && d.verification[l]; return { level: l, label: LEVEL_LABEL[l], ok: !!v, at: v ? v.at : null, source: v ? v.source || '' : '' }; });
  // One summary state for the card. Offline and Error win over the verification ladder.
  function statusOf(d) {
    if (!d.available) return { state: 'offline', text: 'Không thấy', tone: 'bad' };
    if (d.lastError && d.lastError.at >= (d.lastOk || 0)) return { state: 'error', text: 'Lỗi gần đây', tone: 'bad' };
    if (d.kind === 'local') return { state: 'local', text: 'Loa của TV', tone: 'ok' };
    if (d.kind === 'cast') return { state: 'cast', text: 'Google Cast', tone: 'ok' };
    const v = d.verification || {};
    if (v.playback) return { state: 'verified', text: 'Đã nghe thử', tone: 'ok' };
    if (v.mediaDelivery) return { state: 'media', text: 'Tải được nhạc', tone: 'ok' };
    if (v.soap) return { state: 'control', text: 'Điều khiển được', tone: 'ok' };
    if (v.avtransport) return { state: 'services', text: 'Có dịch vụ phát', tone: 'warn' };
    if (v.description) return { state: 'described', text: 'Đã đọc mô tả', tone: 'warn' };
    return { state: 'discovered', text: 'Đã thấy', tone: 'warn' };
  }
  const ago = (t, now) => { if (!t) return 'chưa lần nào'; const s = Math.max(0, Math.round((now - t) / 1000)); return s < 90 ? 'vừa xong' : s < 5400 ? Math.round(s / 60) + ' phút trước' : s < 129600 ? Math.round(s / 3600) + ' giờ trước' : Math.round(s / 86400) + ' ngày trước'; };
  const when = (t, now) => (t ? ago(t, now) : 'chưa');
  // Next steps for the user, depending on what is known about this speaker.
  function advice(d) {
    const st = statusOf(d), steps = [];
    if (st.state === 'offline') steps.push('Bật loa và kiểm tra loa cùng mạng với TV.', 'Bấm "Quét lại" ở màn Loa (có thể mất vài giây).', 'Nếu vẫn không thấy: dùng "Thêm loa theo IP" hoặc tắt/bật loa rồi quét lại.');
    else if (st.state === 'error') steps.push('Lỗi gần nhất: ' + d.lastError.msg, 'Chọn "Kết nối lại" rồi thử phát.', 'Nếu lặp lại: tắt/bật loa, hoặc "Quên loa này" và quét lại.');
    else if (d.kind === 'local') steps.push('Nhạc phát bằng chính loa của TV, do ứng dụng KutitPlay đang mở trên màn hình phát.', 'Nhạc dừng khi bạn thoát ứng dụng (Home); quay lại ứng dụng thì bài tự phát tiếp.', 'Âm lượng TV chỉnh bằng remote; nút âm lượng trong ứng dụng chỉ chỉnh mức của ứng dụng.');
    else if (d.kind === 'cast') steps.push('Loa Google Cast được điều khiển bằng giao thức Cast qua dịch vụ nền của ứng dụng; tệp gốc được gửi qua mạng, không chuyển mã.', 'Nếu phát lỗi: kiểm tra loa không đang bận với ứng dụng khác, rồi chọn lại loa.');
    else if (!(d.services || []).some(s => /AVTransport/.test(s.type))) steps.push('Loa không báo dịch vụ AVTransport nên không phát được từ ứng dụng này.');
    else if (!(d.verification || {}).soap) steps.push('Chưa thử điều khiển: chọn "Xử lý sự cố" để kiểm tra từng bước.');
    else if (!(d.verification || {}).playback) steps.push('Chưa nghe thử: chọn "Xử lý sự cố" → "Phát thử bài mẫu" và xác nhận bạn có nghe thấy.');
    else steps.push('Không phát hiện vấn đề.');
    return steps;
  }
  function castDetailLines(d, now) {
    const L = [], st = statusOf(d), add = (k, v) => { if (v !== '' && v !== undefined && v !== null) L.push(k + ': ' + v); }, kinds = { audio: 'loa', group: 'nhóm loa', video: 'thiết bị video (Chromecast/TV)', unknown: 'khác' };
    add('Trạng thái', st.text); add('Loại', 'Google Cast, ' + (kinds[d.castKind] || kinds.unknown)); add('Model', d.model); add('Tên thiết bị', d.friendlyName); add('Địa chỉ', d.ip + ':' + (d.castPort || 8009)); add('Thấy lần cuối', when(d.lastSeen, now)); add('Mã thiết bị', String(d.udn).slice(5));
    L.push('', 'Phát qua giao thức Cast (ứng dụng nhận nhạc mặc định của Cast): thiết bị tự tải TỆP GỐC từ TV qua mạng, ứng dụng không chuyển mã.', 'Định dạng: MP3, AAC/M4A, FLAC, WAV, OGG/Opus. Không phát được DSD. FLAC độ phân giải cao có thể bị thiết bị hạ mẫu hoặc từ chối tùy máy (chưa kiểm tra).', 'Không có chế độ bit-perfect; âm lượng là âm lượng của thiết bị Cast.');
    if (d.lastError) L.push('', (d.lastOk && d.lastOk >= d.lastError.at ? 'Lỗi cũ, đã phát lại bình thường sau đó' : 'Lỗi gần nhất') + ' (' + ago(d.lastError.at, now) + '): ' + d.lastError.msg);
    return L.join('\n');
  }
  function localDetailLines(d, now) {
    const L = [], st = statusOf(d); L.push('Trạng thái: ' + st.text, 'Loại: loa của chính TV này', 'Phát bằng: trình phát âm thanh của ứng dụng (không chuyển mã, không qua mạng ngoài TV)');
    L.push('', 'Định dạng: tùy TV (thường MP3, AAC/M4A, FLAC, WAV, OGG). Không phát được DSD.', 'Nhạc chỉ phát khi ứng dụng đang mở trên màn hình; bấm Home thì nhạc dừng, quay lại ứng dụng sẽ tự phát tiếp.', 'Âm lượng: nút âm lượng trong ứng dụng chỉ chỉnh mức của ứng dụng; âm lượng tổng của TV chỉnh bằng remote.');
    if (d.lastError) L.push('', (d.lastOk && d.lastOk >= d.lastError.at ? 'Lỗi cũ, đã phát lại bình thường sau đó' : 'Lỗi gần nhất') + ' (' + ago(d.lastError.at, now) + '): ' + d.lastError.msg);
    return L.join('\n');
  }
  function detailLines(d, now = Date.now()) {
    if (d.kind === 'local') return localDetailLines(d, now);
    if (d.kind === 'cast') return castDetailLines(d, now);
    const L = [], p = match(d), st = statusOf(d), add = (k, v) => { if (v !== '' && v !== undefined && v !== null) L.push(k + ': ' + v); };
    add('Trạng thái', st.text); add('Hãng', d.manufacturer); add('Model', d.model); add('Tên thiết bị', d.friendlyName); add('Địa chỉ IP', d.ip); add('Thấy lần cuối', when(d.lastSeen, now));
    add('Dịch vụ', (d.services || []).map(s => (s.type.match(/service:([^:]+):/) || [0, s.type])[1]).join(', ') || 'chưa đọc'); add('UDN', d.udn);
    if (d.sink) { const f = sinkFormats(d.sink.mimes); L.push('Loa tự khai báo hỗ trợ (' + ago(d.sink.at, now) + '): ' + (f.groups.concat(f.other).join(', ') || 'không có định dạng âm thanh nào') + ' — chỉ là khai báo của loa, chưa phải đã nghe thử.'); } else L.push('Loa tự khai báo định dạng: chưa đọc (chạy "Xử lý sự cố").');
    L.push('', 'Các mức xác minh:'); for (const l of levelsOf(d)) L.push((l.ok ? '✔ ' : '· ') + l.label + (l.ok ? ' — ' + when(l.at, now) : ''));
    if (d.lastError) L.push('', (d.lastOk && d.lastOk >= d.lastError.at ? 'Lỗi cũ, đã phát lại bình thường sau đó' : 'Lỗi gần nhất') + ' (' + ago(d.lastError.at, now) + '): ' + d.lastError.msg);
    L.push('', p ? 'Hồ sơ tương thích: ' + p.label + (p.status === 'tested' ? ' (đã thử ' + p.testedOn + ')' : ' — CHƯA THỬ') : 'Hồ sơ tương thích: chưa có (loa này chưa được thử)');
    if (p && p.heard.length) L.push('Đã nghe được: ' + p.heard.join('; ')); if (p && p.notHeard.length) L.push('Chưa nghe: ' + p.notHeard.join('; ')); if (p) for (const q of p.quirks) L.push('• ' + q);
    return L.join('\n');
  }
  // ---- what the speaker itself declares it can play (ConnectionManager.GetProtocolInfo, "Sink"): evidence of capability, NOT proof that it sounds right
  const SINK_GROUPS = [['FLAC', /^audio\/(x-)?flac$/], ['MP3', /^audio\/(mpeg|mp3|x-mp3|mpeg3)$/], ['WAV/PCM', /^audio\/(l16|l24|x-wav|wav|wave|vnd\.wave|x-pn-wav|lpcm)$/], ['AAC/M4A', /^audio\/(mp4|x-m4a|m4a|aac|aacp|x-aac|vnd\.dlna\.adts|3gpp|mp4a-latm)$/], ['ALAC', /^audio\/(x-)?alac$/], ['OGG/Opus', /^(audio\/(ogg|x-ogg|opus|x-opus|vorbis|x-vorbis)|application\/ogg)$/], ['DSD', /^audio\/(x-dsf|x-dff|dsd|x-dsd|dsf|dff)$/], ['AIFF', /^audio\/(x-)?aiff?$/], ['WMA', /^audio\/(x-ms-wma|wma)$/]];
  function parseSink(text) { const out = [], seen = new Set(); for (const e of String(text || '').split(',')) { const p = e.trim().split(':'); if (p.length < 3 || p[0].toLowerCase() !== 'http-get') continue; const mime = p[2].trim().toLowerCase(); if (!mime || seen.has(mime)) continue; seen.add(mime); out.push(mime); if (out.length >= 80) break; } return out; }
  // MIME parameters (";rate=44100;channels=2") are ignored when grouping. DSD is split into DSF / DFF because renderers often accept only one of them.
  function sinkFormats(mimes) { const groups = [], other = [], dsd = new Set(); for (const raw of mimes || []) { const m = String(raw).split(';')[0].trim(); const g = SINK_GROUPS.find(x => x[1].test(m)); if (g) { if (g[0] === 'DSD') dsd.add(/dff$/.test(m) ? 'DFF' : /dsf$/.test(m) ? 'DSF' : '?'); if (!groups.includes(g[0])) groups.push(g[0]); } else if (/^audio\//.test(m) && !other.includes(m)) other.push(m); }
    if (dsd.size) { const i = groups.indexOf('DSD'), names = [...dsd].filter(x => x !== '?'); if (names.length) groups[i] = 'DSD (' + names.sort().join(', ') + ')'; } return { groups, other }; }
  const P = { PROFILES, LEVELS, parseSink, sinkFormats, LEVEL_LABEL, match, levelsOf, statusOf, advice, detailLines, ago };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else (self.G2P = self.G2P || {}).profiles = P;
})();
