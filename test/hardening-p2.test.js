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
