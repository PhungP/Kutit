// Cast client over a real TLS socket against the fake device (test/helpers-cast.js).
const test = require('node:test'), assert = require('node:assert/strict'); const { fakeCast, available } = require('./helpers-cast.js'); const { create } = require('../app/service/castplayer.js'); const C = require('../src/core/castv2.js');
const sleep = ms => new Promise(r => setTimeout(r, ms)); const until = async (f, ms = 3000, what = 'condition') => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return; await sleep(15); } throw new Error('timeout: ' + what); };
const skip = available() ? false : 'openssl not available';
const mk = (D, extra) => create(Object.assign({ host: '127.0.0.1', port: D.port, timeoutMs: 1500, loadTimeoutMs: 3000, joinPollMs: 30, heartbeatMs: 80, deadMs: 600 }, extra || {}));
const META = { mime: 'audio/flac', title: 'Hotel', artist: 'Eagles', album: 'Hits' };
async function started(D, P, url) { assert.equal((await P.setUri(url || 'http://192.168.1.5:8890/m/t1.flac', '<didl/>', META)).ok, true); const r = await P.play(); assert.equal(r.ok, true, JSON.stringify(r)); return r; }

test('setUri + play: connect, join/launch the Default Media Receiver, LOAD the URL with its content type and metadata; the device ends up PLAYING', { skip }, async () => {
  const D = await fakeCast({ launchDelayMs: 60 }), P = mk(D);
  try { await started(D, P); const types = D.received.map(r => r.ns.split('.').pop() + ':' + r.type); assert.deepEqual(types.slice(0, 2), ['connection:CONNECT', 'receiver:GET_STATUS']); assert.ok(types.includes('receiver:LAUNCH')); assert.equal(D.launches, 1);
    assert.equal(D.received.filter(r => r.type === 'CONNECT')[0].dest, 'receiver-0'); assert.equal(D.received.filter(r => r.type === 'CONNECT')[1].dest, D.app.transportId, 'joined the app transport');
    assert.deepEqual(D.loads[0], { contentId: 'http://192.168.1.5:8890/m/t1.flac', contentType: 'audio/flac', streamType: 'BUFFERED', metadata: { metadataType: 3, title: 'Hotel', artist: 'Eagles', albumName: 'Hits' } });
    await until(async () => (await P.transportInfo()).state === 'PLAYING', 2000, 'PLAYING'); const pos = await P.positionInfo(); assert.equal(pos.ok, true); assert.equal(pos.duration, 60); assert.ok(pos.position >= 0 && pos.position <= 2);
  } finally { P.close(); await D.close(); }
});
test('pause / play / seek / stop reach the device with the right media session and the state names are the UPnP ones', { skip }, async () => {
  const D = await fakeCast({ dur: 100 }), P = mk(D);
  try { await started(D, P); await until(async () => (await P.transportInfo()).state === 'PLAYING'); assert.equal((await P.pause()).ok, true); let t = await P.transportInfo(); assert.equal(t.state, 'PAUSED_PLAYBACK'); const frozen = (await P.positionInfo()).position; await sleep(1100); assert.equal((await P.positionInfo()).position, frozen, 'no extrapolation while paused');
    assert.equal((await P.play()).ok, true); assert.equal((await P.transportInfo()).state, 'PLAYING'); assert.equal((await P.seek(70)).ok, true); await P.transportInfo(); const p2 = (await P.positionInfo()).position; assert.ok(p2 >= 70 && p2 <= 72, 'position after seek: ' + p2);
    assert.equal(D.last('SEEK').payload.currentTime, 70); assert.equal(D.last('SEEK').payload.mediaSessionId, D.media.id);
    assert.equal((await P.stop()).ok, true); t = await P.transportInfo(); assert.equal(t.state, 'STOPPED'); assert.equal((await P.stop()).ok, true, 'stopping twice is fine');
  } finally { P.close(); await D.close(); }
});
test('natural end of the track = STOPPED with the position at the duration (session.js treats that as "advance")', { skip }, async () => {
  const D = await fakeCast({ dur: 1, speed: 10 }), P = mk(D);
  try { await started(D, P); await until(async () => (await P.transportInfo()).state === 'STOPPED', 3000, 'finished'); const p = await P.positionInfo(); assert.equal(p.duration, 1); assert.equal(p.position, 1); } finally { P.close(); await D.close(); }
});
test('volume and mute go through the receiver namespace; level is 0..100 and clamped', { skip }, async () => {
  const D = await fakeCast({ volume: 0.25 }), P = mk(D);
  try { assert.deepEqual(await P.getVolume(), { ok: true, volume: 25 }); assert.equal((await P.setVolume(63)).ok, true); assert.equal(D.volume.level, 0.63); assert.equal((await P.setVolume(500)).ok, true); assert.equal(D.volume.level, 1); assert.equal((await P.setVolume(-5)).ok, true); assert.equal(D.volume.level, 0);
    assert.equal((await P.setMute(true)).ok, true); assert.equal(D.volume.muted, true); assert.deepEqual(await P.getMute(), { ok: true, mute: true }); assert.equal((await P.setMute(false)).ok, true); assert.equal((await P.getMute()).mute, false); assert.equal((await P.setVolume('abc')).ok, false); } finally { P.close(); await D.close(); }
});
test('formats the Default Media Receiver cannot play (DSD, unknown) are refused before touching the device; extension is used when no mime is given', { skip }, async () => {
  const D = await fakeCast(), P = mk(D);
  try { for (const mime of ['audio/x-dsf', 'audio/x-dff', 'application/octet-stream']) { const r = await P.setUri('http://h/x', '', { mime }); assert.equal(r.ok, false); assert.equal(r.kind, 'fault'); assert.equal(r.fault.code, 'FORMAT'); assert.match(r.fault.description, /định dạng/); }
    assert.equal((await P.setUri('http://h/x.dsf', '', {})).ok, false); assert.equal((await P.setUri('http://h/x.mp3?token=1', '', {})).ok, true); assert.equal(D.received.length, 0, 'the device was never contacted'); assert.equal(P.connected, false);
    for (const mime of ['audio/mpeg', 'audio/flac', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/opus']) assert.equal((await P.setUri('http://h/x', '', { mime })).ok, true, mime); } finally { P.close(); await D.close(); }
});
test('device refuses the LOAD (LOAD_FAILED) or reports an error right after it: a fault with a message, not a silent success; commands without a loaded track fault cleanly', { skip }, async () => {
  const D = await fakeCast(), P = mk(D);
  try { D.failLoad = true; await P.setUri('http://192.168.1.5/m/a.flac', '', META); const r = await P.play(); assert.equal(r.ok, false); assert.equal(r.kind, 'fault'); assert.equal(r.fault.code, 'LOAD'); assert.match(r.fault.description, /LOAD_FAILED #905/);
    assert.equal((await P.pause()).ok, false); assert.equal((await P.seek(5)).fault.code, 'NOMEDIA'); D.failLoad = false; await P.setUri('http://192.168.1.5/m/a.flac', '', META); assert.equal((await P.play()).ok, true, 'a later load works'); } finally { P.close(); await D.close(); }
  const D2 = await fakeCast(), P2 = mk(D2); try { D2.received.length = 0; await P2.setUri('ftp://nope', '', META); const r = await P2.play(); assert.equal(r.ok, false, JSON.stringify(r)); assert.match(r.fault.description, /INVALID_REQUEST/); } finally { P2.close(); await D2.close(); }
});
test('the client answers the device\'s PINGs and sends its own heartbeat; a device that goes silent is dropped (dead connection), requests then report a network error', { skip }, async () => {
  const D = await fakeCast(), P = mk(D);
  try { await started(D, P); await until(() => D.pings >= 2, 2000, 'our heartbeats'); D.conns.forEach(s => s.write(C.frame({ source: 'receiver-0', dest: 'sender-0', namespace: C.NS.heartbeat, payload: { type: 'PING' } }))); await sleep(60);   // (we cannot see our PONG here, but the connection must stay healthy)
    assert.equal(P.connected, true); D.silent = true; const t = await P.transportInfo(); assert.equal(t.ok, false); assert.equal(t.kind, 'network'); } finally { P.close(); await D.close(); }
});
test('connection drop: the next call reconnects, re-joins the app that is still running and keeps reporting the same media (no second LAUNCH, no second LOAD)', { skip }, async () => {
  const D = await fakeCast({ dur: 100 }), P = mk(D);
  try { await started(D, P); await until(async () => (await P.transportInfo()).state === 'PLAYING'); D.drop(); await until(() => !P.connected, 1000, 'socket closed'); const t = await P.transportInfo(); assert.equal(t.ok, true, JSON.stringify(t)); assert.equal(t.state, 'PLAYING'); assert.equal(D.launches, 1); assert.equal(D.loads.length, 1); assert.ok((await P.positionInfo()).duration === 100);
    assert.equal((await P.pause()).ok, true, 'commands work on the new connection'); } finally { P.close(); await D.close(); }
});
test('nothing is listening: connect failure is a network error within the timeout, never an exception', { skip }, async () => {
  const D = await fakeCast(); const port = D.port; await D.close(); const P = create({ host: '127.0.0.1', port, timeoutMs: 600 }); const t0 = Date.now();
  try { const r = await P.transportInfo(); assert.equal(r.ok, false); assert.equal(r.kind, 'network'); assert.ok(Date.now() - t0 < 2500); assert.equal((await P.setVolume(10)).kind, 'network'); await P.setUri('http://h/x.flac', '', META); assert.equal((await P.play()).kind, 'network'); } finally { P.close(); }
});
test('a hostile device (oversize frame, garbage) makes the client close the connection and report a network error; it never crashes or hangs', { skip }, async () => {
  const D = await fakeCast(), P = mk(D);
  try { await started(D, P); D.garbage(); await until(() => !P.connected, 1500, 'closed after the bad frame'); const t = await P.transportInfo(); assert.equal(t.ok, true, 'it simply reconnects afterwards'); } finally { P.close(); await D.close(); }
});
test('quit(): stops the receiver app on the device and closes the socket; close() only drops the socket', { skip }, async () => {
  const D = await fakeCast(), P = mk(D);
  try { await started(D, P); assert.ok(D.app); await P.quit(); await until(() => D.app === null, 1500, 'app stopped'); assert.equal(P.connected, false); } finally { await D.close(); }
  const D2 = await fakeCast(), P2 = mk(D2); try { await started(D2, P2); P2.close(); await sleep(80); assert.ok(D2.app, 'the device keeps playing after close()'); assert.ok(D2.media); assert.equal((await P2.transportInfo()).kind, 'network', 'a closed client stays closed'); } finally { await D2.close(); }
});
test('Node 12 safe source (no optional chaining / nullish coalescing / replaceAll / .at / AbortController) and no Internet contact', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app', 'service', 'castplayer.js'), 'utf8').replace(/^\s*\/\/.*$/gm, ''); assert.ok(!/\?\.[A-Za-z_\[(]|[^?]\?\?[^?.]|\.replaceAll\(|\.at\(-?\d|AbortController|structuredClone|#[a-z_]+\s*[=(;]/.test(src)); assert.ok(!/https?:\/\/[a-z0-9]/i.test(src.replace(/'http:\/\/h\/x'/g, '')), 'no URLs in the player');
});
test('real-speaker behaviour: the Default Media Receiver sometimes fails to start (LAUNCH_ERROR CANCELLED, seen on a JBL L75ms) -> the client launches again and the play succeeds; if every launch fails the fault says why', { skip }, async () => {
  const D = await fakeCast({ launchFailures: 1 }), P = mk(D, { launchBudgetMs: 6000 });
  try { await started(D, P); assert.equal(D.launches, 2, 'one failed launch, one retry'); assert.equal(D.loads.length, 1); } finally { P.close(); await D.close(); }
  const D2 = await fakeCast({ launchFailures: 99 }), P2 = mk(D2, { launchBudgetMs: 6000 });
  try { await P2.setUri('http://192.168.1.5/m/a.flac', '', META); const r = await P2.play(); assert.equal(r.ok, false); assert.equal(r.fault.code, 'LAUNCH'); assert.match(r.fault.description, /LAUNCH_ERROR \(CANCELLED\)/); assert.ok(D2.launches >= 2 && D2.launches <= 3, 'bounded retries: ' + D2.launches); assert.equal(D2.loads.length, 0); } finally { P2.close(); await D2.close(); }
});
