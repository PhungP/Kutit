const test = require('node:test'), assert = require('node:assert/strict');
global.self = global; self.G2P = { ui: { h() { return {}; } } }; require('../app/nowplaying.js'); const N = self.G2P.nowplaying;
const ctl = (server, name) => ({ s: { server }, selected: name ? { n: name } : null, displayName: d => d.n });
test('details list only facts that exist: no invented bit depth/rate, empty fields omitted', () => {
  const out = N.detailLines(ctl('idle'), { title: 'X', artist: '', album: '', fmt: 'mp3', sr: 44100, bits: 0, ch: 2, kbps: 128, dur: 125, size: 3145728, src: 'usb:DRV', path: 'a/b.mp3' });
  assert.match(out, /Định dạng: MP3/); assert.match(out, /Tần số lấy mẫu: 44,1 kHz/); assert.match(out, /Bitrate: 128 kbps/); assert.match(out, /Thời lượng: 2:05/); assert.match(out, /Kích thước: 3,0 MB/); assert.match(out, /Nguồn: USB · DRV/);
  assert.doesNotMatch(out, /Độ sâu bit/); assert.doesNotMatch(out, /Nghệ sĩ/); assert.doesNotMatch(out, /Album/);
});
test('DSD shows its DSD rate in MHz; transmission line only claims the path when a server is running', () => {
  const t = { title: 'D', fmt: 'dsf', sr: 2822400, bits: 1, ch: 2, src: 'usb:A', path: 'd.dsf' };
  assert.match(N.detailLines(ctl('idle'), t), /Tần số DSD: DSD64 · 2,8224 MHz/); assert.match(N.detailLines(ctl('idle'), t), /Đường truyền: chưa phát/);
  assert.match(N.detailLines(ctl('service:8890', 'JBL'), t), /Đường truyền: Nguồn → tệp gốc \(không chuyển mã\) → HTTP trên LAN → JBL/);
  assert.doesNotMatch(N.detailLines(ctl('idle'), t), /bit-perfect/i);
});
test('seek step is 10 s (matches the previous +/-10 s controls)', () => assert.equal(N.SEEK_STEP, 10));
test('Details: codec shown when known; DSD level names are exact multiples only', () => {
  assert.match(N.detailLines(ctl('idle'), { title: 'A', fmt: 'm4a', codec: 'ALAC', sr: 96000, bits: 24, ch: 2, src: 'vol:X', path: 'a.m4a' }), /Codec: ALAC/); assert.doesNotMatch(N.detailLines(ctl('idle'), { title: 'A', fmt: 'mp3', src: 'vol:X', path: 'a.mp3' }), /Codec/);
  assert.equal(N.dsdName(2822400), 'DSD64'); assert.equal(N.dsdName(5644800), 'DSD128'); assert.equal(N.dsdName(11289600), 'DSD256'); assert.equal(N.dsdName(22579200), 'DSD512'); assert.equal(N.dsdName(3000000), 'DSD (3000000 Hz)');
});
