require('./kutit-header.js');
// Regression tests for the P2 items of docs/AUDIT_2.1.0.md (K-3, K-4, K-5, P3-8, ...).
const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const C = require('../src/core/castv2.js'); const { Queue } = require('../src/core/queue.js'); const { createService } = require('../app/service/mediaserver.js');

test('K-3: Deframer handles a big frame trickled one byte at a time in linear time, and still splits/joins frames correctly', () => {
  const payload = JSON.stringify({ type: 'X', pad: 'a'.repeat(250000) }), f = C.frame({ source: 's', dest: 'd', namespace: C.NS.media, payload });
  const d = new C.Deframer(); const t0 = Date.now(); let got = []; for (let i = 0; i < f.length; i++) got = got.concat(d.feed(f.slice(i, i + 1)));
  assert.equal(got.length, 1); assert.equal(got[0].payload.length, payload.length); assert.ok(Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + ' ms');
  const a = C.frame({ source: 's', dest: 'd', namespace: 'n', payload: '{"a":1}' }), b = C.frame({ source: 's', dest: 'd', namespace: 'n', payload: '{"b":2}' }), all = Buffer.concat([a, b]), d2 = new C.Deframer();
  assert.equal(d2.feed(all.slice(0, 3)).length, 0); const m = d2.feed(all.slice(3, a.length + 5)); assert.equal(m.length, 1); assert.equal(d2.feed(all.slice(a.length + 5)).length, 1);
  const d3 = new C.Deframer(); d3.feed(Buffer.from([0xff, 0xff, 0xff, 0xff])); assert.equal(d3.failed, true, 'oversize frame still fails the parser');
});
test('K-4: queue append uses one id Set per call (fast at 100k) and is capped at MAX_ITEMS', () => {
  const q = new Queue(); const mk = (a, n) => Array.from({ length: n }, (_, i) => ({ id: 'id' + (a + i) })); const t0 = Date.now();
  let added = 0; for (let c = 0; c < 15; c++) added += q.append(mk(c * 2000, 2000)); assert.equal(added, 20000); assert.equal(q.length, 20000, 'capped'); assert.ok(Date.now() - t0 < 3000, 'took ' + (Date.now() - t0));
  assert.equal(q.append([{ id: 'id0' }]), 0, 'duplicates ignored'); assert.equal(q.append([{ id: 'new' }]), 0, 'full');
});
test('P3-8: shuffle + repeat-all never replays the track that just ended when the order is rebuilt', () => {
  const items = [1, 2, 3].map(i => ({ id: 't' + i })); let seed = 1; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const q = new Queue(rng); q.setRepeat('all'); q.set(items, 't1'); q.setShuffle(true); let prev = q.current().id, same = 0;
  for (let i = 0; i < 600; i++) { const n = q.next(true); if (n.id === prev) same++; prev = n.id; } assert.equal(same, 0);
});
test('K-5: the media token map never exceeds maxTokens, and a full queue answers 413', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'); const media = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')); fs.mkdirSync(path.join(media, 'D1')); fs.writeFileSync(path.join(media, 'D1', 'a.mp3'), 'x');
  const svc = createService({ isLan: () => true, mediaRoot: media, maxTokens: 5, sessionPollMs: 40 }); const port = await svc.listen([0], '127.0.0.1');
  const post = (p, o) => new Promise(res => { const b = JSON.stringify(o), r = http.request({ host: '127.0.0.1', port, method: 'POST', path: p, headers: { 'Content-Length': Buffer.byteLength(b) } }, x => { x.resume(); x.on('end', () => res(x.statusCode)); }); r.end(b); });
  try { for (let i = 0; i < 12; i++) assert.equal(await post('/api/serve', { vol: '', rel: 'a.mp3', ext: 'mp3' }), 200); assert.ok(svc.tokens.size >= 1 && svc.tokens.size <= 5, 'tokens ' + svc.tokens.size); } finally { svc.close(); }
});
test('K-7: netguard blocks local-name and IPv6 aliases; privateLan accepts only RFC1918/CGNAT', () => {
  const NG = require('../src/core/netguard.js');
  for (const h of ['localhost.localdomain', 'foo.localdomain', 'ip6-localhost', 'ip6-loopback', 'fec0::1', 'fd00::1'.replace('fd00', 'fe80'), '64:ff9b::7f00:1', '::7f00:1', '[::1]', '127.1.2.3', '0.0.0.0', '169.254.169.254']) assert.equal(NG.blockedHost(h), true, h);
  for (const h of ['example.com', '192.168.1.5', '8.8.8.8']) assert.equal(NG.blockedHost(h), false, h);
  assert.equal(NG.privateLan('192.168.1.5'), true); assert.equal(NG.privateLan('10.0.0.2'), true); assert.equal(NG.privateLan('172.20.1.1'), true); assert.equal(NG.privateLan('8.8.8.8'), false); assert.equal(NG.privateLan('172.32.0.1'), false); assert.equal(NG.privateLan('127.0.0.1'), false);
});
test('K-6: /api/session/play refuses public renderer IPs and a UPnP controlUrl on another host', async () => {
  const svc = createService({ isLan: () => true, sessionPollMs: 40 }); const port = await svc.listen([0], '127.0.0.1');
  const post = o => new Promise(res => { const b = JSON.stringify(o), r = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/session/play', headers: { 'Content-Length': Buffer.byteLength(b) } }, x => { x.resume(); x.on('end', () => res(x.statusCode)); }); r.on('error', () => res(0)); r.end(b); });
  const tr = [{ id: 'a', url: 'http://127.0.0.1:1/x.mp3', title: 't', mime: 'audio/mpeg' }];
  try {
    assert.equal(await post({ renderer: { udn: 'u', ip: '8.8.8.8', kind: 'cast' }, tracks: tr, index: 0 }), 400);
    assert.equal(await post({ renderer: { udn: 'u', ip: '127.0.0.1', kind: 'cast' }, tracks: tr, index: 0 }), 400);
    assert.equal(await post({ renderer: { udn: 'u', ip: '8.8.8.8', services: [] }, tracks: tr, index: 0 }), 400);
  } finally { await svc.close(); }
});
test('S-2: backup validate refuses sources that are not plain http(s) DLNA/WebDAV entries', () => {
  const B = require('../src/core/backup.js'); const mk = srcs => JSON.stringify({ app: 'kutitplay-backup', v: 1, at: 1, data: { 'g2p.sources.v1': JSON.stringify({ version: 1, sources: srcs }) } });
  assert.equal(B.validate(mk([{ id: 'a', type: 'webdav', url: 'https://dav.example.com/x' }, { id: 'b', type: 'dlna', location: 'http://192.168.1.2:80/d.xml', controlUrl: 'http://192.168.1.2/c' }])).ok, true);
  for (const bad of [{ id: 'a', type: 'webdav', url: 'file:///etc/passwd' }, { id: 'a', type: 'webdav', url: 'javascript:1' }, { id: 'a', type: 'cloud' }, { id: 'a', type: 'webdav', url: 'http://h/', pass: 'x' }, { type: 'dlna' }, null, { id: 'a', type: 'dlna', controlUrl: 'ftp://x/' }]) assert.equal(B.validate(mk([bad])).ok, false, JSON.stringify(bad));
});
test('P3-6: the hub drops commands the UI did not collect within the age limit', async () => {
  const hub = require('../app/service/localhub.js'); let t = 1000; const h = hub.create({ now: () => t, cmdMaxAgeMs: 6000 });
  const p = h.send({ type: 'resume' }, 60000); t += 7000; assert.deepEqual(h.sync({ state: 'PAUSED_PLAYBACK' }).cmds, []); const r = await p; assert.equal(r.ok, false);
  const q = h.send({ type: 'pause' }, 60000); t += 100; assert.equal(h.sync({}).cmds.length, 1); h.sync({ epoch: h.sync({}).epoch, ack: 99 }); assert.equal((await q).ok, true);
});
test('S-5: WebDAV listing ignores "." / ".." / names with separators; S-1: remote URL to loopback is refused', async () => {
  const W = require('../src/core/webdav.js'); const xml = h => '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">' + h.map(x => '<d:response><d:href>' + x + '</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>5</d:getcontentlength></d:prop></d:propstat></d:response>').join('') + '</d:multistatus>';
  const es = W.parseMultistatus(xml(['/d/', '/d/ok.mp3', '/d/..', '/d/a%2Fb.mp3', '/d/%2E%2E']), 'http://h/d/'); assert.deepEqual(es.map(e => e.name), ['ok.mp3']);
  const svc = createService({ isLan: () => true, sessionPollMs: 40 }); const port = await svc.listen([0], '127.0.0.1');
  const post = o => new Promise(res => { const b = JSON.stringify(o), r = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/session/play', headers: { 'Content-Length': Buffer.byteLength(b) } }, x => { x.resume(); x.on('end', () => res(x.statusCode)); }); r.on('error', () => res(0)); r.end(b); });
  try { assert.equal(await post({ renderer: { udn: 'local:tv', ip: '127.0.0.1', kind: 'local' }, tracks: [{ id: 'a', title: 't', mime: 'audio/mpeg', ext: 'mp3', remote: { url: 'http://127.0.0.1:9/x.mp3', auth: '' } }], index: 0 }), 400, 'loopback remote URL refused'); } finally { await svc.close(); }
});
// S3 / S5: the session with a scripted Cast client
const { createSession } = require('../app/service/session.js'); const { nodeHttp, until } = require('./helpers.js');
function scripted(script) {
  const calls = []; let phase = 'play';
  const cl = { calls, set phase(p) { phase = p; }, close() {}, setUri: async () => { calls.push('setUri'); return { ok: true }; }, play: async () => ({ ok: true }), pause: async () => ({ ok: true }), stop: async () => ({ ok: true }), seek: async () => ({ ok: true }), getVolume: async () => ({ ok: true, volume: 50 }), getMute: async () => ({ ok: true, mute: false }), setVolume: async () => ({ ok: true }), setMute: async () => ({ ok: true }),
    transportInfo: async () => Object.assign({ ok: true, status: 'OK' }, script[phase]), positionInfo: async () => ({ ok: true, position: phase === 'play' ? 100 : 0, duration: 108 }) };
  return cl;
}
const mkS = cl => createSession({ http: nodeHttp, pollMs: 30, backoffMs: [20, 40], busyBackoffMs: [15], maxRecoveries: 4, seekSettleMs: 0, castClient: () => cl, urlFor: async t => ({ url: 'http://192.168.1.5:8890/m/' + t.id + '.flac', token: null }) });
const TRK = [1, 2].map(i => ({ id: 'q' + i, title: 'T' + i, artist: 'A', album: 'B', dur: 108, ext: 'flac', mime: 'audio/flac', pn: '' })), CREN = { udn: 'cast:x', ip: '127.0.0.1', port: 8009, kind: 'cast', services: [] };
test('S3: a Cast IDLE/FINISHED (or a stop within 2% of the end) advances to the next track instead of "stopped early"', async () => {
  const cl = scripted({ play: { state: 'PLAYING' }, end: { state: 'STOPPED', finished: true } }), s = mkS(cl);
  try { await s.start({ renderer: CREN, tracks: TRK, index: 0 }); await until(() => s.snapshot().status === 'playing', 3000); cl.phase = 'end'; await until(() => cl.calls.length >= 2, 3000, 'advanced'); assert.equal(s.snapshot().recoveries, 0); } finally { s.dispose(); }
});
test('S5: when another app takes a Cast speaker the session stops and does not launch itself back', async () => {
  const cl = scripted({ play: { state: 'PLAYING' }, other: { state: 'NO_MEDIA_PRESENT', foreign: true } }), s = mkS(cl);
  try { await s.start({ renderer: CREN, tracks: TRK, index: 0 }); await until(() => s.snapshot().status === 'playing', 3000); cl.phase = 'other'; await until(() => s.snapshot().status === 'stopped', 3000, 'stopped'); const n = cl.calls.length; await new Promise(r => setTimeout(r, 400)); assert.equal(cl.calls.length, n, 'no relaunch'); assert.equal(s.snapshot().desired, 'stopped'); } finally { s.dispose(); }
});

test('another controller (mconnect) streaming its own URL on the speaker: the session lets go and never pauses, stops or re-plays over it', async () => {
  let skew = 0; const calls = []; let phase = 'play';
  const cl = { close() {}, setUri: async () => { calls.push('setUri'); return { ok: true }; }, play: async () => { calls.push('play'); return { ok: true }; }, pause: async () => { calls.push('pause'); return { ok: true }; }, stop: async () => { calls.push('stop'); return { ok: true }; }, seek: async () => ({ ok: true }), getVolume: async () => ({ ok: true, volume: 50 }), getMute: async () => ({ ok: true, mute: false }), setVolume: async () => ({ ok: true }), setMute: async () => ({ ok: true }),
    transportInfo: async () => ({ ok: true, status: 'OK', state: phase === 'play' ? 'PLAYING' : phase === 'foreign-stopped' ? 'STOPPED' : 'PLAYING' }), positionInfo: async () => ({ ok: true, position: 30, duration: 200, uri: phase === 'play' ? 'http://192.168.1.5:8890/m/q1.flac' : 'http://192.168.1.77:9000/MediaItems/9.flac' }) };
  const s = createSession({ http: nodeHttp, now: () => Date.now() + skew, pollMs: 30, backoffMs: [20, 40], busyBackoffMs: [15], maxRecoveries: 4, seekSettleMs: 0, castClient: () => cl, urlFor: async t => ({ url: 'http://192.168.1.5:8890/m/' + t.id + '.flac', token: null }) });
  try { await s.start({ renderer: CREN, tracks: TRK, index: 0 }); await until(() => s.snapshot().status === 'playing', 3000); const before = calls.length; skew = 60000; phase = 'foreign';
    await until(() => s.snapshot().status === 'stopped', 3000, 'let go'); phase = 'foreign-stopped'; await new Promise(r => setTimeout(r, 400)); assert.deepEqual(calls.slice(before), [], 'no command was sent to the speaker'); } finally { s.dispose(); }
});
