require('./kutit-header.js');// The session (queue, recovery, speaker switching) driving a Google Cast device through the real Cast player and the fake device.
const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const { createSession } = require('../app/service/session.js'); const { sleep, nodeHttp, fakeRenderer, until } = require('./helpers.js'); const { fakeCast, available } = require('./helpers-cast.js'); const { createService } = require('../app/service/mediaserver.js');
const skip = available() ? false : 'openssl not available';
const TR = [1, 2, 3].map(i => ({ id: 't' + i, title: 'T' + i, artist: 'A', album: 'B', dur: 60, ext: 'flac', mime: 'audio/flac', pn: '' }));
const mk = extra => createSession(Object.assign({ http: nodeHttp, pollMs: 40, backoffMs: [20, 40, 80], busyBackoffMs: [15], maxRecoveries: 4, seekSettleMs: 0, urlFor: async t => ({ url: 'http://192.168.1.5:8890/m/' + t.id + '.flac', token: null }) }, extra));
const castRen = D => ({ udn: 'cast:abc', ip: '127.0.0.1', port: D.port, kind: 'cast', services: [] });
const fast = D => ({ castClient: o => require('../app/service/castplayer.js').create(Object.assign({}, o, { timeoutMs: 1500, loadTimeoutMs: 3000, joinPollMs: 30, heartbeatMs: 100, deadMs: 800 })) });

test('Cast speaker: the session loads track 1, reaches playing, shows the device position, and auto-advances through the queue at each natural end', { skip }, async () => {
  const D = await fakeCast({ dur: 2, speed: 3 }), s = mk(fast(D));
  try { assert.equal(await s.start({ renderer: castRen(D), tracks: TR, index: 0 }), true); assert.match(D.loads[0].contentId, /\/m\/t1\.flac$/); assert.deepEqual([D.loads[0].contentType, D.loads[0].metadata.title], ['audio/flac', 'T1']);
    await until(() => s.snapshot().status === 'playing', 3000, 'playing'); await until(() => D.loads.length >= 2, 6000, 'track 2 loaded'); assert.match(D.loads[1].contentId, /t2\.flac$/); await until(() => D.loads.length >= 3, 6000, 'track 3'); assert.equal(s.snapshot().index, 2);
    await until(() => s.snapshot().status === 'stopped', 8000, 'end of queue'); assert.equal(s.snapshot().error, ''); } finally { s.dispose(); await D.close(); }
});
test('Cast speaker: pause, resume, seek, stop and volume/mute through the session API', { skip }, async () => {
  const D = await fakeCast({ dur: 100 }), s = mk(fast(D));
  try { await s.start({ renderer: castRen(D), tracks: TR, index: 0 }); await until(() => s.snapshot().status === 'playing'); assert.equal(await s.pause(), true); await until(() => s.snapshot().status === 'paused', 3000, 'paused'); assert.equal(D.media.state, 'PAUSED');
    assert.equal(await s.resume(), true); await until(() => s.snapshot().status === 'playing', 3000, 'resumed'); assert.equal(await s.seekTo(40), true); await until(() => s.snapshot().position >= 40, 3000, 'position 40'); assert.ok(D.position() >= 40);
    assert.equal(await s.setVolume(30), true); assert.equal(D.volume.level, 0.3); assert.equal(s.snapshot().volume, 30); assert.equal(await s.setMute(true), true); assert.equal(D.volume.muted, true); assert.equal(s.snapshot().mute, true);
    await s.refreshAudio(); assert.equal(s.snapshot().volume, 30); assert.equal(await s.stop(), true); assert.equal(s.snapshot().status, 'stopped'); await sleep(300); assert.equal(s.snapshot().status, 'stopped', 'stays stopped (not "adopted" as playing)'); assert.equal(D.media.state, 'IDLE'); } finally { s.dispose(); await D.close(); }
});
test('Cast speaker: Next / Previous jump between tracks (a new LOAD each time)', { skip }, async () => {
  const D = await fakeCast({ dur: 100 }), s = mk(fast(D));
  try { await s.start({ renderer: castRen(D), tracks: TR, index: 0 }); await until(() => s.snapshot().status === 'playing'); await s.next(); await until(() => D.loads.length === 2, 3000, 'load 2'); assert.match(D.loads[1].contentId, /t2/); await s.next(); await until(() => D.loads.length === 3); await s.prev(); await until(() => D.loads.length === 4, 3000, 'load 4'); assert.match(D.loads[3].contentId, /t2/); } finally { s.dispose(); await D.close(); }
});
test('Cast speaker: a DSD track is refused with a clear message and the error status stays visible (the queue does not silently die)', { skip }, async () => {
  const D = await fakeCast(), s = mk(fast(D)); const dsd = [{ id: 'd1', title: 'DSD', dur: 60, ext: 'dsf', mime: 'audio/x-dsf', pn: '' }];
  try { assert.equal(await s.start({ renderer: castRen(D), tracks: dsd, index: 0 }), false); const sn = s.snapshot(); assert.equal(sn.status, 'error'); assert.match(sn.error, /FORMAT.*định dạng/); await sleep(300); assert.equal(s.snapshot().status, 'error'); assert.equal(D.loads.length, 0, 'never sent to the device'); } finally { s.dispose(); await D.close(); }
});
test('Cast speaker: the network drops for a moment mid-track -> the session reconnects and keeps playing the same track (no restart)', { skip }, async () => {
  const D = await fakeCast({ dur: 200 }), s = mk(fast(D));
  try { await s.start({ renderer: castRen(D), tracks: TR, index: 0 }); await until(() => s.snapshot().position >= 1, 3000, 'pos>=1'); D.drop(); await sleep(400); assert.equal(D.loads.length, 1, 'no new LOAD'); assert.equal(D.launches, 1); await until(() => s.snapshot().status === 'playing', 3000, 'still playing'); assert.ok(s.snapshot().position >= 1); } finally { s.dispose(); await D.close(); }
});
test('Cast speaker: the device stops the track early (player IDLE/ERROR) -> the session recovers by loading the track again at the last position', { skip }, async () => {
  const D = await fakeCast({ dur: 300, speed: 6 }), s = mk(fast(D));
  try { await s.start({ renderer: castRen(D), tracks: TR, index: 0 }); await until(() => s.snapshot().position >= 8, 5000, 'pos>=8'); D.errorOut(); await until(() => D.loads.length >= 2, 6000, 'reloaded'); assert.match(D.loads[1].contentId, /t1/); await until(() => s.snapshot().status === 'playing' && D.position() > 6, 6000, 'resumed near where it stopped'); } finally { s.dispose(); await D.close(); }
});
test('switching speakers: UPnP -> Cast stops the UPnP speaker; Cast -> UPnP stops the Cast app (the device is released)', { skip }, async () => {
  const D = await fakeCast({ dur: 100 }), U = await fakeRenderer({ speed: 30, dur: 600 }), s = mk(fast(D));
  try { await s.start({ renderer: U.renderer(), tracks: TR, index: 0 }); await until(() => U.state === 'PLAYING', 4000, 'UPnP playing');
    await s.start({ renderer: castRen(D), tracks: TR, index: 1 }); await until(() => D.media && D.media.state === 'PLAYING', 4000, 'Cast playing'); assert.equal(U.stops, 1, 'UPnP speaker stopped'); assert.equal(U.state, 'STOPPED');
    await s.start({ renderer: Object.assign(U.renderer(), { udn: 'uuid:other' }), tracks: TR, index: 0 }); await until(() => U.state === 'PLAYING', 4000, 'UPnP again'); await until(() => D.app === null, 3000, 'Cast app stopped'); } finally { s.dispose(); await D.close(); await U.close(); }
});
test('same Cast speaker, new play request: no Stop is sent to it and no second LAUNCH is needed', { skip }, async () => {
  const D = await fakeCast({ dur: 100 }), s = mk(fast(D));
  try { await s.start({ renderer: castRen(D), tracks: TR, index: 0 }); await until(() => s.snapshot().status === 'playing'); await s.start({ renderer: castRen(D), tracks: TR, index: 2 }); await until(() => D.loads.length === 2, 4000, 'second load'); assert.equal(D.launches, 1); assert.equal(D.received.filter(r => r.type === 'STOP' && r.ns.endsWith('receiver')).length, 0); assert.match(D.loads[1].contentId, /t3/); } finally { s.dispose(); await D.close(); }
});

const post = (port, p, obj) => new Promise(res => { const b = JSON.stringify(obj), r = http.request({ host: '127.0.0.1', port, method: 'POST', path: p, headers: { 'Content-Length': Buffer.byteLength(b) } }, x => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => res({ status: x.statusCode, body: Buffer.concat(c).toString('utf8') })); }); r.on('error', e => res({ err: e.code })); r.end(b); });
test('POST /api/session/play with a Cast renderer: accepted without UPnP services, validated (LAN IPv4, port range, never loopback/link-local), handed to the Cast client', async () => {
  const made = []; const fake = o => { made.push(o); return { cast: true, setUri: async () => ({ ok: true }), play: async () => ({ ok: true }), transportInfo: async () => ({ ok: true, state: 'PLAYING' }), positionInfo: async () => ({ ok: true, position: 0, duration: 60 }), stop: async () => ({ ok: true }), pause: async () => ({ ok: true }), close() {} }; };
  const svc = createService({ isLan: () => true, mediaRoot: '/nonexistent', castClient: fake, sessionPollMs: 40 }); const port = await svc.listen([0], '127.0.0.1'); const tr = [{ id: 'x1', title: 'T', ext: 'flac', mime: 'audio/flac', remote: { url: 'http://192.168.1.9/a.flac', auth: '' } }];
  try { const ok = await post(port, '/api/session/play', { renderer: { udn: 'cast:abc', ip: '192.168.1.60', kind: 'cast', port: 8009 }, tracks: tr, index: 0 }); assert.equal(ok.status, 200, ok.body); assert.equal(JSON.parse(ok.body).ok, true); assert.deepEqual([made[0].host, made[0].port], ['192.168.1.60', 8009]);
    for (const [ren, why] of [[{ udn: 'cast:a', ip: '127.0.0.1', kind: 'cast' }, 'loopback'], [{ udn: 'cast:a', ip: '169.254.169.254', kind: 'cast' }, 'link-local'], [{ udn: 'cast:a', ip: '192.168.1.60', kind: 'cast', port: 70000 }, 'port'], [{ udn: 'cast:a', ip: 'not-an-ip', kind: 'cast' }, 'ip'], [{ udn: 'cast:a', ip: '192.168.1.60' }, 'no services and not cast']]) assert.equal((await post(port, '/api/session/play', { renderer: ren, tracks: tr, index: 0 })).status, 400, why);
    assert.equal(made.length, 1, 'rejected requests never created a client');
  } finally { svc.close(); }
});
