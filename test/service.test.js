require('./kutit-header.js');const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), crypto = require('node:crypto'), net = require('node:net');
const { createService } = require('../app/service/mediaserver.js');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function req(port, method, p, { headers = {}, body } = {}) { return new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: Object.assign({}, headers, body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}), agent: false }, rs => { const ch = []; rs.on('data', c => ch.push(c)); rs.on('end', () => res({ status: rs.statusCode, headers: rs.headers, body: Buffer.concat(ch) })); }); r.on('error', rej); if (body) r.write(body); r.end(); }); }
const post = (port, p, obj) => req(port, 'POST', p, { body: JSON.stringify(obj) });
async function setup(extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g2p-svc-')); const media = path.join(dir, 'media'); const usb = path.join(media, 'USBDriveB1'); fs.mkdirSync(path.join(usb, 'music', 'sub'), { recursive: true });
  fs.writeFileSync(path.join(usb, '.device_info_VOL-123'), ''); const data = crypto.randomBytes(3 * 1024 * 1024 + 17); fs.writeFileSync(path.join(usb, 'music', 'a.flac'), data); fs.writeFileSync(path.join(usb, 'music', 'sub', 'Người Tình ç.flac'), data.subarray(0, 100000)); fs.writeFileSync(path.join(usb, 'music', 'empty.flac'), '');
  fs.writeFileSync(path.join(dir, 'secret.txt'), 'TOP SECRET'); try { fs.symlinkSync(dir, path.join(usb, 'escape')); } catch (e) {}
  const svc = createService(Object.assign({ mountsTtlMs: 0, remoteGuard: () => '', mediaRoot: media, devSha: true, isLan: () => true }, extra || {})); const port = await svc.listen([0], '127.0.0.1');
  return { dir, media, usb, data, svc, port, close() { svc.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
async function serve(s, rel, vol = 'VOL-123', ext = 'flac') { const r = await post(s.port, '/api/serve', { vol, rel, mime: 'audio/flac', ext }); return Object.assign({ r }, r.status === 200 ? JSON.parse(r.body) : {}); }

test('volume identity comes from .device_info_<uuid>, not from the mount name', async () => {
  const s = await setup(); try { assert.deepEqual(s.svc.mounts().map(m => [m.name, m.volId]), [['USBDriveB1', 'VOL-123']]);
    const a = await serve(s, 'music/a.flac'); assert.equal(a.r.status, 200); fs.renameSync(s.usb, path.join(s.media, 'USBDriveA1'));           // the TV remounted under another name
    const g = await req(s.port, 'HEAD', a.path); assert.equal(g.status, 200); assert.equal(g.headers['content-length'], String(s.data.length)); } finally { s.close(); }
});
test('full GET is byte-identical to the file (SHA-256) with correct headers; HEAD matches', async () => {
  const s = await setup(); try { const a = await serve(s, 'music/a.flac'); assert.equal(a.size, s.data.length);
    const g = await req(s.port, 'GET', a.path); assert.equal(g.status, 200); assert.equal(sha(g.body), sha(s.data)); assert.equal(g.headers['content-type'], 'audio/flac'); assert.equal(g.headers['accept-ranges'], 'bytes'); assert.match(g.headers['contentfeatures.dlna.org'], /DLNA\.ORG_OP=01/);
    const h = await req(s.port, 'HEAD', a.path); assert.equal(h.status, 200); assert.equal(h.body.length, 0); assert.equal(h.headers['content-length'], String(s.data.length));
    const sh = await req(s.port, 'GET', a.path + '?sha=1'); assert.equal(JSON.parse(sh.body).sha256, sha(s.data)); } finally { s.close(); }
});
test('Range: slices, suffix, open-ended, cross-chunk stitching and invalid ranges', async () => {
  const s = await setup(); try { const a = await serve(s, 'music/a.flac'); const N = s.data.length; const get = (r) => req(s.port, 'GET', a.path, { headers: { Range: r } });
    let g = await get('bytes=1000-2999'); assert.equal(g.status, 206); assert.equal(g.headers['content-range'], `bytes 1000-2999/${N}`); assert.deepEqual(g.body, s.data.subarray(1000, 3000));
    g = await get('bytes=-500'); assert.deepEqual(g.body, s.data.subarray(N - 500)); g = await get(`bytes=${N - 100000}-`); assert.deepEqual(g.body, s.data.subarray(N - 100000)); g = await get('bytes=0-99999999'); assert.equal(g.status, 206); assert.equal(g.body.length, N);
    const parts = []; for (const st of [0, 65535, 131071, 1000000, 3000000]) parts.push((await get(`bytes=${st}-${st + 70000}`)).body); assert.deepEqual(Buffer.concat(parts), Buffer.concat([0, 65535, 131071, 1000000, 3000000].map(st => s.data.subarray(st, Math.min(N, st + 70001)))));
    for (const bad of [`bytes=${N + 5}-${N + 9}`, 'bytes=-', 'bytes=5-2', 'items=0-1']) { g = await get(bad); assert.equal(g.status, 416, bad); assert.equal(g.headers['content-range'], `bytes */${N}`); }
    g = await get('bytes=0-1,5-6'); assert.equal(g.status, 200); assert.equal(g.body.length, N); } finally { s.close(); }
});
test('unicode names and empty files', async () => {
  const s = await setup(); try { const a = await serve(s, 'music/sub/Người Tình ç.flac'); assert.equal(a.r.status, 200); const g = await req(s.port, 'GET', a.path); assert.deepEqual(g.body, s.data.subarray(0, 100000));
    const e = await serve(s, 'music/empty.flac'); const eg = await req(s.port, 'GET', e.path); assert.equal(eg.status, 200); assert.equal(eg.body.length, 0); } finally { s.close(); }
});
test('tokens: required, extension-bound, expiring, revocable, random', async () => {
  let t = 1000; const s = await setup({ now: () => t, tokenTtlMs: 5000 }); try { const a = await serve(s, 'music/a.flac'); assert.match(a.token, /^[0-9a-f]{24}$/); const b = await serve(s, 'music/a.flac'); assert.notEqual(a.token, b.token);
    assert.equal((await req(s.port, 'GET', '/m/000000000000000000000000.flac')).status, 404); assert.equal((await req(s.port, 'GET', `/m/${a.token}.mp3`)).status, 404);
    assert.equal((await req(s.port, 'GET', a.path)).status, 200); const rv = await post(s.port, '/api/revoke', { token: a.token }); assert.equal(JSON.parse(rv.body).revoked, true); assert.equal((await req(s.port, 'GET', a.path)).status, 404);
    t += 6000; assert.equal((await req(s.port, 'GET', b.path)).status, 410); assert.equal((await req(s.port, 'GET', b.path)).status, 404); } finally { s.close(); }
});
test('path traversal, absolute paths, NUL, symlink escape and wrong volume are all refused', async () => {
  const s = await setup(); try { for (const rel of ['../../secret.txt', '../secret.txt', 'music/../../../secret.txt', '/etc/passwd', 'escape/secret.txt', 'music/a.flac\0.txt', '', 'music']) { const a = await serve(s, rel); assert.notEqual(a.r.status, 200, JSON.stringify(rel)); }
    assert.equal((await serve(s, 'music/a.flac', 'OTHER-VOL')).r.status, 404); assert.equal((await serve(s, 'music/a.flac', '')).r.status, 200, 'single drive with marker but empty vol is refused only when ambiguous'); } finally { s.close(); }
});
test('unmarked drives: single one is usable, several are ambiguous', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g2p-svc2-')); const media = path.join(dir, 'media'); fs.mkdirSync(path.join(media, 'D1'), { recursive: true }); fs.writeFileSync(path.join(media, 'D1', 'x.mp3'), 'abc');
  const svc = createService({ mountsTtlMs: 0, remoteGuard: () => '', mediaRoot: media, isLan: () => true }); const port = await svc.listen([0], '127.0.0.1'); try { assert.equal((await post(port, '/api/serve', { vol: '', rel: 'x.mp3', ext: 'mp3' })).status, 200);
    fs.mkdirSync(path.join(media, 'D2')); fs.writeFileSync(path.join(media, 'D2', 'x.mp3'), 'def'); assert.equal((await post(port, '/api/serve', { vol: '', rel: 'x.mp3', ext: 'mp3' })).status, 404); } finally { svc.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
test('network policy: control API is loopback-only, media is LAN-only; limits on bodies', async () => {
  let s = await setup({ isLoopback: () => false }); try { assert.equal((await req(s.port, 'GET', '/api/status')).status, 403); assert.equal((await req(s.port, 'GET', '/m/../api/status')).status, 403, 'dot-segment tricks must not reach the control API'); assert.equal((await post(s.port, '/api/serve', { vol: 'VOL-123', rel: 'music/a.flac' })).status, 403); } finally { s.close(); }
  s = await setup({ isLan: () => false, isLoopback: (ip) => false }); try { assert.equal((await req(s.port, 'GET', '/m/000000000000000000000000.flac')).status, 403); } finally { s.close(); }
  s = await setup(); try { assert.equal((await req(s.port, 'POST', '/api/serve', { body: 'x'.repeat(20000) })).status, 413); assert.equal((await req(s.port, 'POST', '/api/serve', { body: '{bad' })).status, 400); assert.equal((await req(s.port, 'DELETE', '/m/' + '0'.repeat(24) + '.flac')).status, 405);
    assert.equal((await req(s.port, 'GET', '/etc/passwd')).status, 404); const st = JSON.parse((await req(s.port, 'GET', '/api/status')).body); assert.equal(st.app, 'grape2play-media'); assert.equal(st.mounts[0].volId, 'VOL-123'); } finally { s.close(); }
});
test('deleted or shrunk file after serve: fresh stat on every request', async () => {
  const s = await setup(); try { const a = await serve(s, 'music/a.flac'); fs.writeFileSync(path.join(s.usb, 'music', 'a.flac'), Buffer.alloc(1000, 7)); let g = await req(s.port, 'GET', a.path); assert.equal(g.body.length, 1000); fs.unlinkSync(path.join(s.usb, 'music', 'a.flac')); g = await req(s.port, 'GET', a.path); assert.equal(g.status, 404); } finally { s.close(); }
});
test('20 concurrent full downloads all match the file', async () => {
  const s = await setup(); try { const a = await serve(s, 'music/a.flac'); const rs = await Promise.all(Array.from({ length: 20 }, () => req(s.port, 'GET', a.path))); assert.ok(rs.every(r => r.status === 200 && sha(r.body) === sha(s.data))); } finally { s.close(); }
});
test('slow reader: memory stays flat (no whole-file buffering) and an aborted client is cleaned up', async () => {
  const s = await setup(); try { const big = path.join(s.usb, 'music', 'big.flac'); const fd = fs.openSync(big, 'w'); fs.ftruncateSync(fd, 300 * 1024 * 1024); fs.closeSync(fd); const a = await serve(s, 'music/big.flac'); global.gc && global.gc(); const rss0 = process.memoryUsage().rss;
    await new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port: s.port, path: a.path, agent: false }, rs => { let got = 0; rs.on('data', c => { got += c.length; if (got > 1 << 20) rs.pause(); }); setTimeout(() => { const grown = process.memoryUsage().rss - rss0; try { assert.ok(grown < 80 * 1024 * 1024, 'rss grew ' + Math.round(grown / 1048576) + ' MB while the client was paused'); assert.ok(got < 64 * 1024 * 1024, 'received ' + got + ' while paused'); } catch (e) { rej(e); return; } r.destroy(); res(); }, 1500); }); r.on('error', () => {}); r.end(); });
    await new Promise(r => setTimeout(r, 300)); const st = JSON.parse((await req(s.port, 'GET', '/api/status')).body); assert.equal(st.active, 0, 'stream must be closed after the client aborted'); } finally { s.close(); }
});
test('port fallback: a busy port is skipped', async () => {
  const blocker = net.createServer().listen(0, '127.0.0.1'); await new Promise(r => blocker.on('listening', r)); const busy = blocker.address().port; const svc = createService({ mountsTtlMs: 0, remoteGuard: () => '', mediaRoot: os.tmpdir() }); try { const p = await svc.listen([busy, 0], '127.0.0.1'); assert.notEqual(p, busy); } finally { svc.close(); blocker.close(); }
});
test('Node 12 guard: service and core files use no optional chaining / nullish coalescing', () => {
  for (const f of [...fs.readdirSync(__dirname + '/../src/core').map(x => 'src/core/' + x), 'app/service/mediaserver.js', 'app/service/service.js']) { const src = fs.readFileSync(__dirname + '/../' + f, 'utf8').replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|\/(?![*/])(?:[^/\\\n]|\\.)+\/[gimsuy]*/g, '""'); assert.ok(!/\?\.[^0-9]|\?\?/.test(src), f + ' uses ?. or ??'); }
});

test('cover endpoint: serves only a sniffed image byte range inside the file, loopback API, size-capped', async () => {
  const s = await setup(); try {
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(2000)]); const f = path.join(s.usb, 'music', 'cov.flac');
    fs.writeFileSync(f, Buffer.concat([Buffer.alloc(100, 1), jpg, Buffer.alloc(50, 2)]));
    const q = (o) => '/api/cover?' + new URLSearchParams(Object.assign({ vol: 'VOL-123', rel: 'music/cov.flac', start: '100', len: String(jpg.length) }, o)).toString();
    let g = await req(s.port, 'GET', q({})); assert.equal(g.status, 200); assert.equal(g.headers['content-type'], 'image/jpeg'); assert.deepEqual(g.body, jpg); assert.match(g.headers['cache-control'], /max-age/);
    assert.equal((await req(s.port, 'GET', q({ start: '0' }))).status, 404);                      // not an image at that offset
    assert.equal((await req(s.port, 'GET', q({ len: '999999' }))).status, 404);                   // runs past the end of the file
    assert.equal((await req(s.port, 'GET', q({ len: '99999999' }))).status, 400);                 // over the size cap
    assert.equal((await req(s.port, 'GET', q({ start: '-1' }))).status, 400);
    assert.equal((await req(s.port, 'GET', q({ rel: '../secret.txt' }))).status, 404);            // no path escape
    assert.equal((await req(s.port, 'GET', q({ rel: 'escape/secret.txt', start: '0', len: '16' }))).status, 404);
  } finally { s.close(); }
});
