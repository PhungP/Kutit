// Google Cast v2 wire format: CastMessage protobuf, length framing, payload builders and status parsers. Device input is untrusted.
const test = require('node:test'), assert = require('node:assert/strict'); const C = require('../src/core/castv2.js');

test('encodeMessage: byte-exact CastMessage (protocol_version 0, source, destination, namespace, STRING payload) and round trip', () => {
  const m = { source: 'sender-0', dest: 'receiver-0', namespace: C.NS.connection, payload: { type: 'CONNECT' } }, b = C.encodeMessage(m);
  assert.equal(b.slice(0, 2).toString('hex'), '0800', 'field 1 varint 0'); assert.equal(b.slice(2, 12).toString('hex'), '1208' + Buffer.from('sender-0').toString('hex'), 'field 2 length-delimited');
  assert.equal(b[12], 0x1a); assert.equal(b[13], 10); assert.equal(b.slice(14, 24).toString(), 'receiver-0', 'field 3');
  const ns = Buffer.from(C.NS.connection); assert.equal(b[24], 0x22); assert.equal(b[25], ns.length); assert.equal(b.slice(26, 26 + ns.length).toString(), C.NS.connection, 'field 4'); const p = 26 + ns.length; assert.equal(b.slice(p, p + 2).toString('hex'), '2800', 'field 5 payload type STRING');
  assert.equal(b[p + 2], 0x32); const pl = Buffer.from(JSON.stringify({ type: 'CONNECT' })); assert.equal(b[p + 3], pl.length); assert.equal(b.slice(p + 4).toString(), JSON.stringify({ type: 'CONNECT' }), 'field 6');
  assert.deepEqual(C.decodeMessage(b), { source: 'sender-0', dest: 'receiver-0', namespace: C.NS.connection, payloadType: 0, payload: '{"type":"CONNECT"}', binary: null });
});
test('long payloads need multi-byte varint lengths (>127 bytes, >16383 bytes) and still round trip; UTF-8 is preserved', () => {
  for (const n of [127, 128, 300, 20000]) { const s = 'á'.repeat(n), d = C.decodeMessage(C.encodeMessage({ source: 'a', dest: 'b', namespace: 'c', payload: s })); assert.equal(d.payload, s, 'n=' + n); }
});
test('frame + Deframer: 4-byte big-endian length; frames split across chunks and several frames in one chunk are reassembled in order', () => {
  const a = C.frame(C.ping()), b = C.frame(C.pong()), c = C.frame(C.receiverStatus(7)); assert.equal(a.readUInt32BE(0), a.length - 4);
  const all = Buffer.concat([a, b, c]), d = new C.Deframer(); let out = []; for (let i = 0; i < all.length; i += 5) out = out.concat(d.feed(all.slice(i, i + 5)));   // 5-byte dribble
  assert.deepEqual(out.map(m => C.json(m).type), ['PING', 'PONG', 'GET_STATUS']); assert.equal(C.json(out[2]).requestId, 7); assert.equal(new C.Deframer().feed(all).length, 3);
});
test('Deframer refuses hostile input: zero or oversize frame length, malformed message, truncated tail; after failure it yields nothing more', () => {
  let d = new C.Deframer(); assert.deepEqual(d.feed(Buffer.from([0, 0, 0, 0])), []); assert.equal(d.failed, true);
  d = new C.Deframer(); const big = Buffer.alloc(4); big.writeUInt32BE(C.MAX_FRAME + 1, 0); assert.deepEqual(d.feed(Buffer.concat([big, Buffer.alloc(10)])), []); assert.equal(d.failed, true); assert.deepEqual(d.feed(C.frame(C.ping())), [], 'stays failed');
  d = new C.Deframer(); const junk = Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01]), h = Buffer.alloc(4); h.writeUInt32BE(junk.length, 0); assert.deepEqual(d.feed(Buffer.concat([h, junk])), []); assert.equal(d.failed, true);
  d = new C.Deframer(); const f = C.frame(C.ping()); assert.deepEqual(d.feed(f.slice(0, f.length - 3)), []); assert.equal(d.failed, false, 'a partial frame just waits');
  assert.equal(C.decodeMessage(Buffer.from([0x12, 0x7f, 0x41])), null, 'declared length beyond the buffer'); assert.equal(C.decodeMessage(Buffer.from([0x12, 0xff, 0xff, 0xff, 0x7f])), null, 'declared length over the string cap');
  assert.equal(C.decodeMessage(Buffer.from([0x0b])), null, 'unsupported wire type 3'); assert.ok(C.decodeMessage(Buffer.from([0x0d, 1, 2, 3, 4])), 'fixed32 fields are skipped'); assert.equal(C.decodeMessage(Buffer.from([0x0d, 1, 2])), null, 'truncated fixed32');
});
test('json(): only STRING payloads that are JSON objects; everything else is null', () => {
  const m = p => ({ payloadType: 0, payload: p }); assert.deepEqual(C.json(m('{"a":1}')), { a: 1 }); for (const bad of ['null', '[1]', '"x"', '12', 'nope', '']) assert.equal(C.json(m(bad)), null, bad); assert.equal(C.json({ payloadType: 1, payload: '{"a":1}' }), null); assert.equal(C.json(null), null);
});
test('builders: connection / heartbeat / receiver / media payloads carry the fields the device needs', () => {
  assert.deepEqual([C.connect('receiver-0').namespace, C.connect('receiver-0').dest, C.connect('x').source], [C.NS.connection, 'receiver-0', 'sender-0']); assert.equal(C.connect('t').payload.type, 'CONNECT'); assert.equal(C.close('t').payload.type, 'CLOSE');
  assert.equal(C.ping().namespace, C.NS.heartbeat); assert.equal(C.ping().payload.type, 'PING'); assert.equal(C.pong().payload.type, 'PONG');
  assert.deepEqual(C.launch(3).payload, { type: 'LAUNCH', appId: 'CC1AD845', requestId: 3 }); assert.deepEqual(C.stopApp(4, 'sid').payload, { type: 'STOP', sessionId: 'sid', requestId: 4 }); assert.deepEqual(C.volume(5, { level: 0.4 }).payload, { type: 'SET_VOLUME', volume: { level: 0.4 }, requestId: 5 });
  const l = C.load(9, 'transport-1', 'sess', { url: 'http://192.168.1.5:8890/m/abc.flac', mime: 'audio/flac', title: 'T', artist: 'A', album: 'B' }, 12.5);
  assert.equal(l.dest, 'transport-1'); assert.equal(l.namespace, C.NS.media); assert.deepEqual(l.payload, { type: 'LOAD', requestId: 9, sessionId: 'sess', autoplay: true, currentTime: 12.5, media: { contentId: 'http://192.168.1.5:8890/m/abc.flac', contentType: 'audio/flac', streamType: 'BUFFERED', metadata: { metadataType: 3, title: 'T', artist: 'A', albumName: 'B' } } });
  assert.equal(C.load(1, 't', 's', { url: 'u', mime: 'm' }, -5).payload.currentTime, 0, 'negative start clamps to 0'); assert.equal(C.load(1, 't', 's', { url: 'u', mime: 'm', title: 'x'.repeat(999) }).payload.media.metadata.title.length, 200);
  assert.deepEqual(C.seek(2, 't', 77, 30.2).payload, { type: 'SEEK', requestId: 2, mediaSessionId: 77, currentTime: 30.2, resumeState: 'PLAYBACK_START' }); assert.equal(C.seek(2, 't', 77, -3).payload.currentTime, 0);
  for (const [fn, type] of [[C.play, 'PLAY'], [C.pause, 'PAUSE'], [C.stop, 'STOP']]) assert.deepEqual(fn(1, 't', 5).payload, { type, requestId: 1, mediaSessionId: 5 });
});
test('parseReceiverStatus: app transport/session, volume level 0..100 and mute; tolerates missing or odd fields', () => {
  const p = C.parseReceiverStatus({ type: 'RECEIVER_STATUS', status: { applications: [{ appId: 'CC1AD845', transportId: 'web-9', sessionId: 'S1', displayName: 'Default Media Receiver' }], volume: { level: 0.37, muted: true } } });
  assert.deepEqual(p, { app: { appId: 'CC1AD845', transportId: 'web-9', sessionId: 'S1', name: 'Default Media Receiver' }, volume: { level: 37, muted: true } });
  assert.deepEqual(C.parseReceiverStatus({ status: { volume: { level: 9, muted: false } } }), { app: null, volume: { level: 100, muted: false } }); assert.deepEqual(C.parseReceiverStatus({ status: { applications: [{ appId: 'x' }] } }).app, null, 'no transportId = not joinable');
  assert.equal(C.parseReceiverStatus(null), null); assert.equal(C.parseReceiverStatus({ status: 5 }), null); assert.equal(C.parseReceiverStatus({ status: { volume: { level: 'loud' } } }).volume.level, null);
});
test('parseMediaStatus: player state, position, duration, idle reason; empty list = nothing loaded; junk is clamped', () => {
  assert.deepEqual(C.parseMediaStatus({ status: [{ mediaSessionId: 3, playerState: 'PLAYING', currentTime: 12.5, media: { duration: 240.2 } }] }), { mediaSessionId: 3, state: 'PLAYING', idleReason: '', position: 12.5, duration: 240.2 });
  assert.deepEqual(C.parseMediaStatus({ status: [{ mediaSessionId: 3, playerState: 'IDLE', idleReason: 'FINISHED', currentTime: 239 }] }), { mediaSessionId: 3, state: 'IDLE', idleReason: 'FINISHED', position: 239, duration: 0 });
  assert.equal(C.parseMediaStatus({ status: [] }), null); assert.equal(C.parseMediaStatus({}), null); assert.equal(C.parseMediaStatus({ status: ['x'] }), null);
  const j = C.parseMediaStatus({ status: [{ playerState: 'WEIRD', currentTime: -5, media: { duration: Infinity } }] }); assert.equal(j.state, 'IDLE'); assert.equal(j.position, 0); assert.equal(j.duration, 0); assert.equal(j.mediaSessionId, null);
});
test('errorOf: media-namespace failures become a short description; normal payloads are not errors', () => {
  assert.equal(C.errorOf({ type: 'LOAD_FAILED', detailedErrorCode: 905 }), 'LOAD_FAILED #905'); assert.equal(C.errorOf({ type: 'INVALID_REQUEST', reason: 'INVALID_COMMAND' }), 'INVALID_REQUEST (INVALID_COMMAND)'); assert.equal(C.errorOf({ type: 'MEDIA_STATUS' }), ''); assert.equal(C.errorOf(null), '');
  assert.equal(C.errorOf({ type: 'ERROR', reason: 'x'.repeat(300) }).length < 90, true);
});
test('Node 12 / Chromium 85 safe source and identical app/core copy', () => {
  const fs = require('node:fs'), path = require('node:path'), src = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'castv2.js'), 'utf8'); assert.ok(!/\?\.[A-Za-z_\[(]|[^?]\?\?[^?.]|\.replaceAll\(|\.at\(-?\d|BigInt|\d+n\b/.test(src.replace(/^\s*\/\/.*$/gm, '')));
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'app', 'core', 'castv2.js'), 'utf8'), src);
});
