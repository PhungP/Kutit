const test = require('node:test'), assert = require('node:assert/strict'); const P = require('../src/core/profiles.js'); const { Registry } = require('../src/core/registry.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
const dev = (o) => Object.assign({ udn: 'u1', friendlyName: 'Speaker', manufacturer: '', model: '', ip: '10.0.0.5', services: [], verification: {}, available: true, lastSeen: 0 }, o);
test('profiles are matched by data; unknown or similar-looking models get none (nothing inferred from JBL)', () => {
  assert.equal(P.match(dev({ manufacturer: 'Harman Luxury Audio', model: 'JBL L75ms' })).id, 'jbl-l75ms'); assert.equal(P.match(dev({ manufacturer: 'Harman', model: 'JBL L100' })), null); assert.equal(P.match(dev({ manufacturer: 'Sony', model: 'HT-A9' })), null);
  const y = P.match(dev({ manufacturer: 'Yamaha Corporation', model: 'WXC-50' })); assert.equal(y.status, 'untested'); assert.deepEqual(y.heard, []); assert.equal(P.match(null), null);
});
test('status: offline and error win over the ladder; the ladder reports the highest evidenced level', () => {
  const v = (...ls) => Object.fromEntries(ls.map(l => [l, { at: 1 }]));
  assert.equal(P.statusOf(dev({ available: false })).state, 'offline'); assert.equal(P.statusOf(dev({})).state, 'discovered'); assert.equal(P.statusOf(dev({ verification: v('discovery', 'description') })).state, 'described');
  assert.equal(P.statusOf(dev({ verification: v('discovery', 'description', 'avtransport') })).state, 'services'); assert.equal(P.statusOf(dev({ verification: v('soap') })).state, 'control'); assert.equal(P.statusOf(dev({ verification: v('mediaDelivery') })).state, 'media');
  assert.equal(P.statusOf(dev({ verification: v('playback') })).state, 'verified'); assert.equal(P.statusOf(dev({ verification: v('playback'), lastError: { at: 10, msg: 'x' }, lastOk: 5 })).state, 'error'); assert.equal(P.statusOf(dev({ verification: v('playback'), lastError: { at: 10, msg: 'x' }, lastOk: 20 })).state, 'verified');
  assert.equal(P.statusOf(dev({ available: false, lastError: { at: 1, msg: 'x' } })).state, 'offline');
});
test('levelsOf lists all six levels in order; advice depends on what is known; details contain evidence only', () => {
  assert.deepEqual(P.levelsOf(dev({ verification: { soap: { at: 1, source: 'soap' } } })).map(l => [l.level, l.ok]), [['discovery', false], ['description', false], ['avtransport', false], ['soap', true], ['mediaDelivery', false], ['playback', false]]);
  assert.match(P.advice(dev({ available: false })).join(' '), /Quét lại/); assert.match(P.advice(dev({ lastError: { at: 2, msg: 'HTTP 500' } })).join(' '), /HTTP 500/); assert.match(P.advice(dev({ services: [] })).join(' '), /AVTransport/);
  const now = 1e6, out = P.detailLines(dev({ manufacturer: 'Harman', model: 'JBL L75ms', services: [{ type: 'urn:schemas-upnp-org:service:AVTransport:2', controlUrl: 'x' }], verification: { playback: { at: now - 3600e3 } }, lastSeen: now - 30e3 }), now);
  assert.match(out, /Thấy lần cuối: vừa xong/); assert.match(out, /Dịch vụ: AVTransport/); assert.match(out, /✔ Đã nghe thử \(bạn xác nhận\) — 60 phút trước/); assert.match(out, /· Loa tải được nhạc/); assert.match(out, /Hồ sơ tương thích: JBL L75ms \(đã thử 11\/2026\)/); assert.doesNotMatch(out, /bit-perfect/i);
  assert.match(P.detailLines(dev({ manufacturer: 'Acme', model: 'X1' })), /chưa có/);
});
test('registry: favorite, default speaker (persisted, cleared on forget), error notes', () => {
  const st = mem(); const r = new Registry(st, () => 1000); for (const u of ['a', 'b']) r.updateFromDescription({ udn: u, friendlyName: u, manufacturer: 'M', model: 'X', deviceType: 'urn:MediaRenderer', services: [], locationUrl: 'http://10.0.0.' + (u === 'a' ? 1 : 2) + ':80/d.xml' });
  assert.equal(r.isFavorite('a'), false); r.setFavorite('a', true); assert.equal(r.isFavorite('a'), true); r.setDefault('b'); const r2 = new Registry(st); assert.equal(r2.defaultUdn, 'b'); assert.equal(r2.isFavorite('a'), true);
  assert.throws(() => r.setDefault('nope')); r.forget('b'); assert.equal(r.defaultUdn, null); assert.equal(new Registry(st).defaultUdn, null); r.setFavorite('a', false); assert.equal(r.isFavorite('a'), false);
  assert.equal(r.noteError('a', 'HTTP 500'), true); assert.equal(r.noteError('a', 'HTTP 500'), false); assert.deepEqual(r.get('a').lastError, { at: 1000, msg: 'HTTP 500' }); assert.equal(r.noteOk('a'), true); assert.equal(r.noteError('zz', 'x'), false);
  const old = mem(); old.setItem('g2p.registry.v1', JSON.stringify({ version: 1, devices: { a: { udn: 'a', verification: {}, prefs: {} } } })); assert.equal(new Registry(old).defaultUdn, null);   // data written before these fields still loads
});
test('speaker-declared formats (GetProtocolInfo Sink): parsed from http-get entries, grouped, unknown audio kept raw, never presented as "verified"', () => {
  const sink = 'http-get:*:audio/mpeg:DLNA.ORG_PN=MP3,http-get:*:audio/x-flac:*,http-get:*:audio/flac:*,http-get:*:audio/L16;rate=44100;channels=2:DLNA.ORG_PN=LPCM,http-get:*:audio/x-dsf:*,rtsp-rtp-udp:*:audio/mpeg:*,http-get:*:audio/x-weird:*,http-get:*:video/mp4:*,junk,http-get:*:audio/mp4:*';
  const m = P.parseSink(sink); assert.deepEqual(m, ['audio/mpeg', 'audio/x-flac', 'audio/flac', 'audio/l16;rate=44100;channels=2', 'audio/x-dsf', 'audio/x-weird', 'video/mp4', 'audio/mp4']);
  const f = P.sinkFormats(['audio/mpeg', 'audio/x-flac', 'audio/flac', 'audio/l16', 'audio/x-dsf', 'audio/x-weird', 'video/mp4', 'audio/mp4', 'audio/opus']); assert.deepEqual(f.groups, ['MP3', 'FLAC', 'WAV/PCM', 'DSD (DSF)', 'AAC/M4A', 'OGG/Opus']); assert.deepEqual(f.other, ['audio/x-weird']);
  // as printed by a real JBL L75ms (user's TV, 29/11/2026): MIME parameters and audio/vorbis must not leak into "other"
  const jbl = P.sinkFormats(['audio/mp4', 'audio/x-ms-wma', 'audio/mpeg', 'audio/x-dsf', 'audio/x-aiff', 'audio/ogg', 'audio/x-flac', 'audio/x-wav', 'audio/l16;rate=48000;channels=1', 'audio/l16;rate=48000;channels=2', 'audio/l16;rate=44100;channels=1', 'audio/l16;rate=44100;channels=2', 'audio/vorbis']); assert.deepEqual(jbl.other, []); assert.deepEqual(jbl.groups, ['AAC/M4A', 'WMA', 'MP3', 'DSD (DSF)', 'AIFF', 'OGG/Opus', 'FLAC', 'WAV/PCM']);
  assert.deepEqual(P.sinkFormats(['audio/x-dsf', 'audio/x-dff']).groups, ['DSD (DFF, DSF)']);
  assert.deepEqual(P.parseSink(''), []); assert.deepEqual(P.parseSink(null), []);
  const d = dev({ manufacturer: 'Acme', model: 'X', sink: { at: 1e6 - 3600e3, mimes: ['audio/flac', 'audio/mpeg'] } }); const out = P.detailLines(d, 1e6); assert.match(out, /Loa tự khai báo hỗ trợ \(60 phút trước\): FLAC, MP3 — chỉ là khai báo của loa, chưa phải đã nghe thử/); assert.match(P.detailLines(dev({}), 1e6), /chưa đọc/);
  const { Registry } = require('../src/core/registry.js'); const r = new Registry(mem(), () => 5); r.updateFromDescription({ udn: 'a', friendlyName: 'a', manufacturer: '', model: '', deviceType: 'urn:MediaRenderer', services: [], locationUrl: 'http://1.2.3.4/d.xml' }); assert.equal(r.setSink('a', ['audio/flac']), true); assert.deepEqual(r.get('a').sink, { at: 5, mimes: ['audio/flac'] }); assert.equal(r.setSink('zz', []), false);
});

test('old speaker errors are labelled as old once playback worked again', () => {
  const out = P.detailLines(dev({ lastError: { at: 100, msg: 'cannot serve file: volume not found' }, lastOk: 500 }), 1000), cur = P.detailLines(dev({ lastError: { at: 600, msg: 'x' }, lastOk: 500 }), 1000);
  assert.match(out, /Lỗi cũ, đã phát lại bình thường sau đó/); assert.match(cur, /Lỗi gần nhất/); assert.doesNotMatch(cur, /Lỗi cũ/);
});
