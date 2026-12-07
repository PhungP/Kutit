require('./kutit-header.js');// Cast scan over real UDP sockets (a fake responder on 127.0.0.1 stands in for the speakers) + the loopback API route.
const test = require('node:test'), assert = require('node:assert/strict'), dgram = require('node:dgram'), http = require('node:http');
const { scan } = require('../app/service/castscan.js'); const M = require('../src/core/mdns.js'); const { createService } = require('../app/service/mediaserver.js');
const enc = name => Buffer.concat([...name.split('.').map(l => Buffer.concat([Buffer.from([Buffer.byteLength(l)]), Buffer.from(l)])), Buffer.from([0])]);
const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const rec = (n, type, rd) => Buffer.concat([enc(n), u16(type), u16(1), u32(120), u16(rd.length), rd]);
const txt = kv => Buffer.concat(Object.entries(kv).map(([k, v]) => { const s = Buffer.from(k + '=' + v); return Buffer.concat([Buffer.from([s.length]), s]); }));
const SVC = '_googlecast._tcp.local';
function answer(inst, kv, host, ip) { const an = [rec(SVC, 12, enc(inst + '.' + SVC))], ar = [rec(inst + '.' + SVC, 33, Buffer.concat([u16(0), u16(0), u16(8009), enc(host)])), rec(inst + '.' + SVC, 16, txt(kv)), rec(host, 1, Buffer.from(ip.split('.').map(Number)))]; return Buffer.concat([Buffer.from([0, 0, 0x84, 0, 0, 0]), u16(an.length), Buffer.from([0, 0]), u16(ar.length), ...an, ...ar]); }
async function responder(onQuery) {
  const s = dgram.createSocket('udp4'); const seen = []; s.on('message', (msg, ri) => { const p = msg.length >= 12 ? msg.readUInt16BE(4) : 0; const n = M.readName(msg, 12); seen.push({ q: n && n.name, qd: p, qclass: n && msg.readUInt16BE(n.next + 2), from: ri.address }); onQuery(s, ri); });
  await new Promise(r => s.bind(0, '127.0.0.1', r)); return { s, port: s.address().port, seen, close: () => new Promise(r => s.close(r)) };
}
const send = (s, ri, buf) => s.send(buf, 0, buf.length, ri.port, ri.address);
const D1 = answer('Kitchen-0123456789abcdef0123456789abcdef', { id: 'a'.repeat(32), fn: 'Bếp', md: 'Google Home', ca: '199172' }, 'k.local', '192.168.1.80');
const D2 = answer('TV-fedcba9876543210fedcba9876543210', { id: 'b'.repeat(32), fn: 'TV phòng ngủ', md: 'Chromecast', ca: '201221' }, 'tv.local', '192.168.1.81');

test('scan: sends the _googlecast._tcp PTR query from an ordinary port and returns every device that answers, sorted, deduplicated', async () => {
  const R = await responder((s, ri) => { send(s, ri, D1); send(s, ri, D2); send(s, ri, D1); });   // D1 twice, as when a speaker answers every repeat
  try { const r = await scan({ target: { host: '127.0.0.1', port: R.port }, interfaces: ['127.0.0.1'], timeoutMs: 900, repeat: [0, 150] });
    assert.deepEqual(r.devices.map(d => [d.name, d.kind, d.ip, d.port]), [['Bếp', 'audio', '192.168.1.80', 8009], ['TV phòng ngủ', 'video', '192.168.1.81', 8009]]); assert.equal(r.interfaces, 1); assert.ok(r.packets >= 3); assert.deepEqual(r.errors, []);
    assert.ok(R.seen.length >= 2, 'the query was repeated'); assert.equal(R.seen[0].q, SVC); assert.equal(R.seen[0].qd, 1); assert.equal(R.seen[0].qclass, 0x8001, 'QU bit set'); } finally { await R.close(); }
});
test('scan: garbage, truncated and hostile packets from the LAN are ignored; a valid answer in the same burst still counts', async () => {
  const R = await responder((s, ri) => { send(s, ri, Buffer.from('not dns at all')); send(s, ri, Buffer.alloc(3)); send(s, ri, Buffer.from([0, 0, 0x84, 0, 0, 0, 0xff, 0xff, 0, 0, 0, 0])); send(s, ri, D1.slice(0, 40)); send(s, ri, D2); });
  try { const r = await scan({ target: { host: '127.0.0.1', port: R.port }, interfaces: ['127.0.0.1'], timeoutMs: 700, repeat: [0] }); assert.deepEqual(r.devices.map(d => d.name), ['TV phòng ngủ']); } finally { await R.close(); }
});
test('scan: records split across several packets are pooled; the packet source address is the fallback when no A record arrives', async () => {
  const inst = 'Den-11111111111111111111111111111111', ptr = rec(SVC, 12, enc(inst + '.' + SVC)), srv = rec(inst + '.' + SVC, 33, Buffer.concat([u16(0), u16(0), u16(8009), enc('den.local')])), tx = rec(inst + '.' + SVC, 16, txt({ id: 'c'.repeat(32), fn: 'Phòng đọc sách', md: 'Nest Mini', ca: '199172' }));
  const pk = (an, ar) => Buffer.concat([Buffer.from([0, 0, 0x84, 0, 0, 0]), u16(an.length), Buffer.from([0, 0]), u16(ar.length), ...an, ...ar]);
  const R = await responder((s, ri) => { send(s, ri, pk([ptr], [])); send(s, ri, pk([], [srv, tx])); });
  try { const r = await scan({ target: { host: '127.0.0.1', port: R.port }, interfaces: ['127.0.0.1'], timeoutMs: 700, repeat: [0] }); assert.equal(r.devices.length, 1); assert.equal(r.devices[0].name, 'Phòng đọc sách'); assert.equal(r.devices[0].ip, '127.0.0.1', 'source address of the packets'); } finally { await R.close(); }
});
test('scan: nobody answers -> empty list at the timeout; an interface address that does not exist is an error code, never an exception; timeout is clamped', async () => {
  const R = await responder(() => {}); const t0 = Date.now();
  try { const r = await scan({ target: { host: '127.0.0.1', port: R.port }, interfaces: ['127.0.0.1'], timeoutMs: 600, repeat: [0] }); assert.deepEqual(r.devices, []); assert.ok(Date.now() - t0 >= 550 && Date.now() - t0 < 2500);
    const bad = await scan({ target: { host: '127.0.0.1', port: R.port }, interfaces: ['203.0.113.77'], timeoutMs: 500, repeat: [0] }); assert.deepEqual(bad.devices, []); assert.equal(bad.interfaces, 0); assert.ok(bad.errors.length >= 1 && bad.errors.every(e => typeof e === 'string' && e.length < 70), JSON.stringify(bad.errors));
    const t1 = Date.now(); await scan({ target: { host: '127.0.0.1', port: R.port }, interfaces: ['127.0.0.1'], timeoutMs: 1, repeat: [0] }); assert.ok(Date.now() - t1 >= 450, 'clamped up to 500 ms'); } finally { await R.close(); }
});
test('scan: the same speaker heard on two interfaces is listed once', async () => {
  const R = await responder((s, ri) => send(s, ri, D1)); try { const r = await scan({ target: { host: '127.0.0.1', port: R.port }, interfaces: ['127.0.0.1', '127.0.0.1'], timeoutMs: 700, repeat: [0] }); assert.equal(r.devices.length, 1); assert.equal(r.interfaces, 2); } finally { await R.close(); }
});

const call = (port, p, headers) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, method: 'GET', path: p, headers: headers || {} }, x => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => res({ status: x.statusCode, body: Buffer.concat(c).toString('utf8') })); }); r.on('error', e => res({ err: e.code })); r.end(); });
test('GET /api/cast/scan: loopback only, Host-checked, GET only, clamps ms, shares one scan between simultaneous callers, hides failures', async () => {
  let calls = 0, last = null; const fake = o => new Promise(r => { calls++; last = o; setTimeout(() => r({ devices: [{ id: 'x', name: 'Loa', model: 'm', kind: 'audio', ip: '192.168.1.9', port: 8009, version: '', instance: 'i' }], interfaces: 1, packets: 2, errors: [] }), 150); });
  const svc = createService({ isLan: () => true, mediaRoot: '/nonexistent', castScan: fake }); const port = await svc.listen([0], '127.0.0.1');
  try { const [a, b] = await Promise.all([call(port, '/api/cast/scan?ms=999999'), call(port, '/api/cast/scan?ms=10')]); assert.equal(a.status, 200); assert.equal(b.status, 200); assert.equal(calls, 1, 'one scan serves both callers'); assert.equal(last.timeoutMs, 8000, 'ms clamped to 8000 for the first caller'); assert.equal(JSON.parse(a.body).devices[0].name, 'Loa');
    await call(port, '/api/cast/scan?ms=1'); assert.equal(last.timeoutMs, 500, 'clamped up to 500'); assert.equal((await call(port, '/api/cast/scan', { Host: 'evil.example' })).status, 403);
    const post = await new Promise(res => { const r = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/cast/scan' }, x => { x.resume(); res(x.statusCode); }); r.end(); }); assert.equal(post, 405);
  } finally { svc.close(); }
  const bad = createService({ isLan: () => true, mediaRoot: '/nonexistent', castScan: async () => { throw new Error('secret detail 10.1.2.3'); } }); const p2 = await bad.listen([0], '127.0.0.1');
  try { const r = await call(p2, '/api/cast/scan'); assert.equal(r.status, 500); assert.ok(!/secret|10\.1\.2\.3/.test(r.body)); assert.equal((await call(p2, '/api/cast/scan')).status, 500, 'a failed scan does not wedge the next one'); } finally { bad.close(); }
  const lan = createService({ isLan: () => true, isLoopback: () => false, mediaRoot: '/nonexistent', castScan: fake }); const p3 = await lan.listen([0], '127.0.0.1'); try { assert.equal((await call(p3, '/api/cast/scan')).status, 403, 'non-loopback peers are refused'); } finally { lan.close(); }
});

test('UI wiring: Controller.castScan calls /api/cast/scan (service v8), stores the devices in the registry and survives failure; the Loa screen has a compact Google Cast section whose rows open the speaker menu; "Quét lại" scans both', () => {
  const fs = require('node:fs'), path = require('node:path'), rd = f => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8'), sp = rd('speakerops.js'), sc = rd('screens.js'), mn = rd('main.js');
  assert.match(sp, /async castScan\(\)/); assert.match(sp, /_cloudCall\('\/api\/cast\/scan\?ms=4000', undefined, 8\)/); assert.match(sp, /this\.reg\.upsertCast\(d\)/); assert.match(sp, /this\.reg\.recordCastScan\(/); assert.match(sp, /catch \(e\) \{ st\.note = 'Quét Google Cast lỗi: '/); assert.match(sp, /if \(st\.scanning\) return;/);
  assert.match(sc, /function castSection\(c, ui, upnp\)/); assert.match(sc, /rows = upnp\.length <= 1 \? 3 : upnp\.length === 2 \? 1 : 0/); assert.match(sc, /btn\('scan', 'Quét lại', \(\) => \{ c\.discover\(\); c\.castScan\(\); \}/); assert.match(sc, /castSection\(c, ui, list\)/); assert.match(sc, /onclick: \(\) => ui\.speakerMenu\(d\.udn\)/);
  assert.match(mn, /ui\.castMenu = list =>/); assert.ok(!/castInfo/.test(sp + sc + mn)); assert.match(mn, /\.\.\.\(d\.kind === 'cast' \|\| d\.kind === 'local' \? \[\] : \[\{ label: 'Kết nối lại'/);
});
test('service source for Cast discovery is Node 12 safe (acorn-level check of syntax families) and only listens/sends on the mDNS group or the requested target', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app', 'service', 'castscan.js'), 'utf8'); assert.ok(!/\?\.[A-Za-z_\[(]|[^?]\?\?[^?.]|\.replaceAll\(|\.at\(-?\d|AbortController|structuredClone|Object\.hasOwn\(|#[a-z_]+\s*[=(;]/.test(src.replace(/^\/\/.*$/gm, '')));
  assert.ok(!/https?:\/\//.test(src.replace(/^\/\/.*$/gm, '')), 'no HTTP/Internet contact: multicast DNS on the local network only'); assert.match(src, /224\.0\.0\.251/);
});
