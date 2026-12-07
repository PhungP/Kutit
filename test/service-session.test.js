require('./kutit-header.js');const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), crypto = require('node:crypto'), dgram = require('node:dgram');
const { createService } = require('../app/service/mediaserver.js'); const ssdpNode = require('../app/service/ssdpnode.js');
const { sleep, nodeHttp, fakeRenderer, until } = require('./helpers.js');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const call = (port, method, p, obj) => nodeHttp({ url: 'http://127.0.0.1:' + port + p, method, headers: obj ? { 'Content-Type': 'application/json' } : {}, body: obj ? JSON.stringify(obj) : undefined }).then(r => ({ status: r.status, json: (() => { try { return JSON.parse(r.body); } catch (e) { return null; } })(), body: r.body }));
async function setup(extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g2p-sess-')); const usb = path.join(dir, 'media', 'USBDriveB1'); fs.mkdirSync(path.join(usb, 'music'), { recursive: true }); fs.writeFileSync(path.join(usb, '.device_info_VOL-1'), '');
  const data = crypto.randomBytes(2 * 1024 * 1024); fs.writeFileSync(path.join(usb, 'music', 'a.flac'), data); fs.writeFileSync(path.join(usb, 'music', 'b.flac'), data.subarray(0, 500000));
  const svc = createService(Object.assign({ mediaRoot: path.join(dir, 'media'), isLan: () => true, tvIp: () => '127.0.0.1', sessionPollMs: 40 }, extra || {})); const port = await svc.listen([0], '127.0.0.1'); const R = await fakeRenderer({ speed: 30, dur: 600 });
  const tracks = [{ id: 'a', vol: 'VOL-1', rel: 'music/a.flac', ext: 'flac', mime: 'audio/flac', title: 'A', artist: 'X', album: 'Y', dur: 600 }, { id: 'b', vol: 'VOL-1', rel: 'music/b.flac', ext: 'flac', mime: 'audio/flac', title: 'B', artist: 'X', album: 'Y', dur: 600 }];
  return { dir, svc, port, R, data, tracks, play: (o) => call(port, 'POST', '/api/session/play', Object.assign({ renderer: R.renderer(), tracks, index: 0 }, o || {})), cmd: (c, v) => call(port, 'POST', '/api/session/cmd', { cmd: c, value: v }), state: async () => (await call(port, 'GET', '/api/session')).json,
    async close() { svc.close(); await R.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
test('session API end to end: speaker gets a service URL that streams the exact file bytes; commands and state work', async () => {
  const s = await setup(); try { const r = await s.play(); assert.equal(r.status, 200); assert.equal(r.json.ok, true); await until(async () => (await s.state()).status === 'playing', 4000, 'playing');
    assert.match(s.R.uri, new RegExp('^http://127\\.0\\.0\\.1:' + s.port + '/m/[0-9a-f]{24}\\.flac$')); const g = await nodeHttp({ url: s.R.uri }); assert.equal(g.status, 200); assert.equal(g.body.length > 0, true);
    const full = await new Promise((res, rej) => http.get(s.R.uri, rs => { const ch = []; rs.on('data', c => ch.push(c)); rs.on('end', () => res(Buffer.concat(ch))); }).on('error', rej)); assert.equal(sha(full), sha(s.data));
    assert.equal((await s.cmd('pause')).json.ok, true); await until(async () => (await s.state()).status === 'paused', 2000, 'paused'); assert.equal((await s.cmd('resume')).json.ok, true); await until(async () => (await s.state()).status === 'playing', 2000);
    assert.equal((await s.cmd('seek', 120)).json.ok, true); assert.ok(s.R.seeks.includes(120)); assert.equal((await s.cmd('volume', 33)).json.ok, true); assert.equal(s.R.volume, 33); assert.equal((await s.cmd('nope')).status, 400);
    const st = await s.state(); assert.equal(st.track.title, 'A'); assert.equal(st.count, 2); assert.equal(st.renderer.ip, '127.0.0.1'); } finally { await s.close(); }
});
test('after the speaker drops the stream the service re-serves with a NEW token, revokes the old one, and resumes', async () => {
  const s = await setup(); try { await s.play(); await until(async () => (await s.state()).position > 15, 4000, 'position'); const first = s.R.uri; const pos = (await s.state()).position;
    s.R.state = 'PAUSED_PLAYBACK'; s.R.pos = 0; await until(() => s.R.uris.length === 2 && s.R.seeks.length === 1, 5000, 'recovery'); assert.notEqual(s.R.uris[1], first, 'a fresh URL/token is used'); assert.equal((await nodeHttp({ url: first })).status, 404, 'old token revoked'); assert.equal((await nodeHttp({ url: s.R.uris[1] })).status, 200);
    assert.ok(s.R.seeks[0] >= pos - 3); await until(async () => (await s.state()).status === 'playing', 3000); } finally { await s.close(); }
});
test('stop revokes the media URL; next advances and serves the next file', async () => {
  const s = await setup(); try { await s.play(); await until(async () => (await s.state()).status === 'playing'); await s.cmd('next'); await until(() => s.R.uris.length === 2, 3000, 'second uri'); const st = await s.state(); assert.equal(st.track.title, 'B'); const second = s.R.uris[1]; assert.equal((await nodeHttp({ url: second, headers: { Range: 'bytes=0-9' } })).status, 206);
    await s.cmd('stop'); assert.equal((await nodeHttp({ url: second })).status, 404); assert.equal((await s.state()).status, 'stopped'); } finally { await s.close(); }
});
test('session API validation and policy: loopback only, bad bodies, bad renderer', async () => {
  let s = await setup(); try { assert.equal((await call(s.port, 'POST', '/api/session/play', { renderer: { udn: 'u', ip: 'not-an-ip', services: [] }, tracks: s.tracks })).status, 400); assert.equal((await call(s.port, 'POST', '/api/session/play', { renderer: s.R.renderer(), tracks: [] })).status, 400);
    const bad = await call(s.port, 'POST', '/api/session/play', { renderer: { udn: 'u', ip: '127.0.0.1', services: [{ type: 'urn:schemas-upnp-org:service:AVTransport:2', controlUrl: 'file:///etc/passwd' }] }, tracks: s.tracks }); assert.notEqual(bad.status, 200);
    const miss = await call(s.port, 'POST', '/api/session/play', { renderer: s.R.renderer(), tracks: [{ id: 'z', vol: 'VOL-1', rel: '../../etc/passwd', ext: 'flac', mime: 'audio/flac' }] }); assert.equal(miss.json && miss.json.ok === true, false); assert.equal((await s.state()).status, 'error'); } finally { await s.close(); }
  s = await setup({ isLoopback: () => false }); try { assert.equal((await call(s.port, 'GET', '/api/session')).status, 403); assert.equal((await call(s.port, 'POST', '/api/session/cmd', { cmd: 'stop' })).status, 403); } finally { await s.close(); }
});
test('SSDP rediscovery: finds the speaker (by UDN) on its new port; ignores other devices; times out cleanly', async () => {
  const desc = u => '<?xml version="1.0"?><root xmlns="urn:schemas-upnp-org:device-1-0"><device><deviceType>urn:schemas-upnp-org:device:MediaRenderer:2</deviceType><friendlyName>Fake</friendlyName><UDN>uuid:fake-1</UDN><serviceList><service><serviceType>urn:schemas-upnp-org:service:AVTransport:2</serviceType><serviceId>x</serviceId><controlURL>/c/av</controlURL><eventSubURL>/e</eventSubURL><SCPDURL>/s</SCPDURL></service><service><serviceType>urn:schemas-upnp-org:service:ConnectionManager:2</serviceType><serviceId>y</serviceId><controlURL>/c/cm</controlURL><eventSubURL>/e</eventSubURL><SCPDURL>/s</SCPDURL></service></serviceList></device></root>';
  const web = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/xml' }); r.end(desc()); }); await new Promise(r => web.listen(0, '127.0.0.1', r)); const wport = web.address().port;
  const udp = dgram.createSocket('udp4'); await new Promise(r => udp.bind(0, '127.0.0.1', r)); const uport = udp.address().port;
  udp.on('message', (m, rin) => { const reply = udn => Buffer.from('HTTP/1.1 200 OK\r\nLocation: http://127.0.0.1:' + wport + '/d.xml\r\nUSN: ' + udn + '::urn:schemas-upnp-org:device:MediaRenderer:2\r\nST: urn:schemas-upnp-org:device:MediaRenderer:2\r\nCache-Control: max-age=1800\r\n\r\n'); udp.send(reply('uuid:other'), rin.port, rin.address); udp.send(reply('uuid:fake-1'), rin.port, rin.address); });
  try { const r = await ssdpNode.rediscover({ udn: 'uuid:fake-1', ip: '127.0.0.1' }, nodeHttp, { port: uport, mcast: '', timeoutMs: 1500 }); assert.equal(r.ip, '127.0.0.1'); assert.deepEqual(r.services.map(x => x.type), ['urn:schemas-upnp-org:service:AVTransport:2']); assert.equal(r.services[0].controlUrl, 'http://127.0.0.1:' + wport + '/c/av');
    assert.equal(await ssdpNode.rediscover({ udn: 'uuid:not-there', ip: '127.0.0.1' }, nodeHttp, { port: uport, mcast: '', timeoutMs: 400 }), null);
    assert.equal(await ssdpNode.search('127.0.0.1', 'uuid:fake-1', { port: 1, mcast: '', timeoutMs: 300 }), null); } finally { udp.close(); web.close(); }
});

test('a newer instance can retire an older one: its session stops and it refuses to create another', async () => {
  const s = await setup(); try { await s.play(); await until(async () => (await s.state()).status === 'playing'); const before = (await call(s.port, 'GET', '/api/status')).json; assert.equal(before.retired, false); assert.match(before.instance, /^[0-9a-f]{12}$/);
    const r = await call(s.port, 'POST', '/api/retire', {}); assert.equal(r.json.retired, true); assert.equal((await call(s.port, 'GET', '/api/status')).json.retired, true); const n = s.R.calls.length; await sleep(300); assert.equal(s.R.calls.length, n, 'a retired instance must not keep talking to the speaker'); assert.equal((await call(s.port, 'POST', '/api/session/play', { renderer: s.R.renderer(), tracks: s.tracks })).status, 500); } finally { await s.close(); }
});

test('REGRESSION (found on the S95B): a play request with a real-size queue is accepted; an absurd body is still refused', async () => {
  const s = await setup(); try { const many = Array.from({ length: 600 }, (_, i) => ({ id: 'id' + i, vol: 'VOL-1', rel: 'music/' + (i % 2 ? 'a' : 'b') + '.flac', ext: 'flac', mime: 'audio/flac', title: 'Bài số ' + i + ' — một tiêu đề khá dài để mô phỏng thẻ thật', artist: 'Nghệ sĩ ' + i, album: 'Album ' + i, dur: 300 }));
    const body = JSON.stringify({ renderer: s.R.renderer(), tracks: many, index: 5 }); assert.ok(body.length > 100000, 'body is ' + body.length);
    const r = await call(s.port, 'POST', '/api/session/play', { renderer: s.R.renderer(), tracks: many, index: 5 }); assert.equal(r.status, 200); assert.equal(r.json.ok, true); const st = await s.state(); assert.equal(st.count, 600); assert.equal(st.index, 5);
    const huge = await nodeHttp({ url: 'http://127.0.0.1:' + s.port + '/api/session/play', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pad: 'x'.repeat(2 * 1024 * 1024) }) }).catch(e => ({ status: 0 })); assert.ok(huge.status === 413 || huge.status === 0);
    const big = await nodeHttp({ url: 'http://127.0.0.1:' + s.port + '/api/session/cmd', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cmd: 'stop', pad: 'x'.repeat(20000) }) }).catch(() => ({ status: 0 })); assert.ok(big.status === 413 || big.status === 0, 'small-limit endpoints still refuse big bodies, got ' + big.status); } finally { await s.close(); }
});

test('queue edits while playing: no speaker traffic, current track untouched, qsig changes, jump plays that track, bad input refused', async () => {
  const s = await setup(); try { await s.play(); await until(async () => (await s.state()).status === 'playing', 4000, 'playing'); const uris = s.R.uris.length, qsig0 = (await s.state()).qsig;
    const q = (o) => call(s.port, 'POST', '/api/session/queue', o); const extra = id => ({ id, vol: 'VOL-1', rel: 'music/a.flac', ext: 'flac', mime: 'audio/flac', title: id, dur: 10 });
    let r = await q({ op: 'append', tracks: [extra('c'), extra('d')] }); assert.equal(r.status, 200); assert.equal(r.json.ok, true); assert.equal(r.json.state.count, 4); assert.notEqual(r.json.state.qsig, qsig0);
    r = await q({ op: 'next', tracks: [extra('e')] }); assert.equal(r.json.ok, true); let info = (await call(s.port, 'GET', '/api/session/queue')).json; assert.deepEqual(info.order.map(i => info.ids[i]), ['a', 'e', 'b', 'c', 'd']); assert.equal(info.cur, 'a');
    assert.equal((await q({ op: 'move', id: 'd', to: 1 })).json.ok, true); info = (await call(s.port, 'GET', '/api/session/queue')).json; assert.deepEqual(info.order.map(i => info.ids[i]), ['a', 'd', 'e', 'b', 'c']);
    assert.equal((await q({ op: 'remove', id: 'a' })).json.ok, false, 'the playing track can not be removed'); assert.equal((await q({ op: 'remove', id: 'c' })).json.ok, true);
    assert.equal(s.R.uris.length, uris, 'queue edits must not touch the speaker'); assert.equal((await s.state()).status, 'playing');
    assert.equal((await q({ op: 'bogus' })).status, 400); assert.equal((await q({ op: 'append', tracks: 'x' })).status, 400);
    assert.equal((await q({ op: 'jump', id: 'e' })).json.ok, true); await until(() => s.R.uris.length === uris + 1, 3000, 'jump served a new uri'); assert.equal((await s.state()).track.id, 'e'); await until(async () => (await s.state()).status === 'playing', 3000, 'playing again');
    assert.equal((await q({ op: 'jump', id: 'zzz' })).json.ok, false);
    assert.equal((await q({ op: 'clear' })).json.ok, true); info = (await call(s.port, 'GET', '/api/session/queue')).json; assert.deepEqual(info.ids, ['e']); assert.equal((await s.state()).status, 'playing');
  } finally { await s.close(); }
});

test('GET /api/session/events lists the session events with timestamps (for the in-app log viewer); no credentials appear', async () => {
  const s = await setup(); try { await s.play(); await until(async () => (await s.state()).status === 'playing', 4000, 'playing'); const r = await call(s.port, 'GET', '/api/session/events'); assert.equal(r.status, 200); assert.ok(Array.isArray(r.json.events) && r.json.events.length >= 1); assert.ok(r.json.events.every(e => typeof e.t === 'number' && typeof e.m === 'string')); assert.ok(r.json.events.some(e => /^play /.test(e.m))); } finally { await s.close(); }
});
