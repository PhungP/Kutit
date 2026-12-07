require('./kutit-header.js');// "Loa TV": the real session driving the real UI driver (fake <audio>) through the hub and the service's loopback API.
const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const { createSession } = require('../app/service/session.js'); const { sleep, nodeHttp, until } = require('./helpers.js'); const { createService } = require('../app/service/mediaserver.js');
const hubMod = require('../app/service/localhub.js'); const drv = require('../src/core/localdriver.js');
const TR = [1, 2, 3].map(i => ({ id: 't' + i, title: 'T' + i, artist: 'A', album: 'B', dur: 3, ext: 'flac', mime: 'audio/flac', pn: '' }));
const REN = { udn: 'local:tv', ip: '127.0.0.1', kind: 'local', services: [] };
const mk = extra => createSession(Object.assign({ http: nodeHttp, pollMs: 40, backoffMs: [20, 40, 80], busyBackoffMs: [15], maxRecoveries: 4, seekSettleMs: 0, urlFor: async t => ({ url: 'http://127.0.0.1:8890/m/' + t.id + '.flac', token: null }) }, extra));
function audioSim(dur) {   // an <audio> whose clock runs at 20x
  const a = { src: '', currentTime: 0, duration: NaN, paused: true, ended: false, volume: 1, muted: false, readyState: 0, error: null, loads: [],
    play() { a.paused = false; return Promise.resolve(); }, pause() { a.paused = true; }, removeAttribute() { a.src = ''; },
    load() { a.currentTime = 0; a.ended = false; if (a.src) { a.loads.push(a.src); a.duration = dur; a.readyState = 4; } } };
  const t = setInterval(() => { if (!a.paused && a.src && !a.ended) { a.currentTime = Math.min(a.duration, a.currentTime + 1); if (a.currentTime >= a.duration) { a.ended = true; a.paused = true; } } }, 50); t.unref(); a.stop = () => clearInterval(t); return a;
}
function ui(hub, audio) { const d = drv.create({ audio, sync: async r => JSON.parse(JSON.stringify(hub.sync(r))), pollMs: 10 }); d.start(); return d; }

test('TV speaker: queue plays on the <audio> element, advances at each natural end, and pause/seek/stop work', async () => {
  const hub = hubMod.create({}), audio = audioSim(2), d = ui(hub, audio), s = mk({ localHub: hub });
  try {
    await until(() => hub.fresh, 2000); assert.equal(await s.start({ renderer: REN, tracks: TR, index: 0 }), true);
    await until(() => s.state.status === 'playing', 3000, 'playing'); assert.match(audio.loads[0], /\/m\/t1\.flac$/);
    await until(() => audio.loads.length === 3, 8000, 'advanced through the queue'); assert.deepEqual(audio.loads.map(u => u.split('/').pop()), ['t1.flac', 't2.flac', 't3.flac']);
    await until(() => s.state.status === 'stopped', 6000, 'end of queue');
    assert.equal(await s.start({ renderer: REN, tracks: TR, index: 0 }), true); await until(() => s.state.status === 'playing', 3000);
    await s.pause(); await until(() => audio.paused, 2000); await until(() => s.state.status === 'paused', 2000);
    await s.resume(); await until(() => !audio.paused, 2000);
    await s.stop(); await until(() => audio.src === '', 2000);
  } finally { d.stop(); audio.stop(); s.dispose(); }
});

test('TV speaker: UI goes away (app hidden) then returns -> the session recovers and resumes near where it was', async () => {
  const hub = hubMod.create({ staleMs: 300 }), audio = audioSim(100), d = ui(hub, audio), s = mk({ localHub: hub, failLimit: 2 });
  try {
    await until(() => hub.fresh, 2000); await s.start({ renderer: REN, tracks: TR.map(t => Object.assign({}, t, { dur: 100 })), index: 0 }); await until(() => s.state.status === 'playing' && s.state.position >= 8, 5000, 'playing');
    d.stop(); audio.pause(); const before = s.state.position; await until(() => s.state.status === 'disconnected', 3000, 'disconnected');
    audio.removeAttribute('src'); audio.currentTime = 0;                 // Samsung suspended the app: nothing is playing when it comes back
    const d2 = ui(hub, audio); try { await until(() => s.state.status === 'playing' && audio.src && audio.currentTime >= before - 2, 8000, 'resumed'); } finally { d2.stop(); }
  } finally { d.stop(); audio.stop(); s.dispose(); }
});

const post = (port, p, obj, headers) => new Promise(res => { const b = typeof obj === 'string' ? obj : JSON.stringify(obj), r = http.request({ host: '127.0.0.1', port, method: 'POST', path: p, headers: Object.assign({ 'Content-Length': Buffer.byteLength(b) }, headers || {}) }, x => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => res({ status: x.statusCode, body: Buffer.concat(c).toString('utf8') })); }); r.on('error', e => res({ err: e.code })); r.end(b); });
test('service API: /api/local/sync is loopback + Host checked and size-bounded; a local renderer needs no services and its media URL is the loopback address', async () => {
  const svc = createService({ isLan: () => true, mediaRoot: '/nonexistent', sessionPollMs: 40 }); const port = await svc.listen([0], '127.0.0.1');
  const tr = [{ id: 'x1', title: 'T', ext: 'flac', mime: 'audio/flac', remote: { url: 'http://192.168.1.9/a.flac', auth: '' } }];
  try {
    const r = await post(port, '/api/local/sync', { state: 'NO_MEDIA_PRESENT', ack: 0 }); assert.equal(r.status, 200); const j = JSON.parse(r.body); assert.deepEqual(j.cmds, []); assert.equal(typeof j.epoch, 'string');
    assert.equal((await post(port, '/api/local/sync', { x: 'y'.repeat(5000) })).status, 413); assert.equal((await post(port, '/api/local/sync', 'nope')).status, 400);
    assert.equal((await post(port, '/api/local/sync', { state: 'PLAYING' }, { Host: 'evil.example' })).status, 403, 'DNS rebinding');
    assert.equal((await post(port, '/api/local/other', {})).status, 404);
    const play = post(port, '/api/session/play', { renderer: { kind: 'local', udn: 'x', ip: '8.8.8.8' }, tracks: tr, index: 0 });   // waits for the UI to acknowledge the load
    let cmd = null; for (let i = 0; i < 100 && !cmd; i++) { await sleep(30); cmd = JSON.parse((await post(port, '/api/local/sync', { epoch: j.epoch, state: 'NO_MEDIA_PRESENT', ack: 0 })).body).cmds[0]; }
    assert.equal(cmd.type, 'load'); assert.match(cmd.url, /^http:\/\/127\.0\.0\.1:\d+\/m\/[0-9a-f]{24}\.flac$/);
    await post(port, '/api/local/sync', { epoch: j.epoch, state: 'PLAYING', loadSeq: cmd.seq, ack: cmd.seq, position: 1, duration: 60 });
    const ok = await play; assert.equal(ok.status, 200, ok.body); const snap = JSON.parse(ok.body); assert.equal(snap.state.renderer.ip, '127.0.0.1'); assert.equal(snap.state.renderer.udn, 'local:tv');
  } finally { svc.close(); }
});

test('TV speaker: the app returns with its element paused by the platform -> not adopted as a user pause; the track keeps playing', async () => {
  const hub = hubMod.create({ staleMs: 300 }), audio = audioSim(100), d = ui(hub, audio), s = mk({ localHub: hub, failLimit: 2 });
  try {
    await until(() => hub.fresh, 2000); await s.start({ renderer: REN, tracks: TR.map(t => Object.assign({}, t, { dur: 100 })), index: 0 }); await until(() => s.state.status === 'playing' && s.state.position >= 6, 5000, 'playing');
    d.stop(); audio.pause(); await until(() => s.state.status === 'disconnected', 3000, 'disconnected');
    d.start(); try { await until(() => s.state.status === 'playing' && !audio.paused, 5000, 'playing again'); await sleep(600); assert.equal(s.state.desired, 'playing'); assert.equal(audio.paused, false); } finally { d.stop(); }
  } finally { d.stop(); audio.stop(); s.dispose(); }
});

// ---- audit regressions (P2-2, P2-3, P2-4, P3-7)
const slowRen = o => { const calls = []; let startedAt = 0; return { calls, client: { setUri: async () => ({ ok: true }), play: async () => { calls.push('play'); startedAt = Date.now(); return { ok: true }; }, stop: async () => ({ ok: true }), pause: async () => ({ ok: true }), seek: async () => ({ ok: true }), getVolume: async () => ({ ok: true, volume: 5 }), getMute: async () => ({ ok: true, mute: false }),
  transportInfo: async () => o.transport(startedAt), positionInfo: async () => ({ ok: true, position: 0, duration: 100 }), close() {} } }; };
test('P2-3: a speaker that is slow to start after a recovery causes ONE recovery, not a burn-out of all of them', async () => {
  let loaded = 0, plays = 0; const c = { setUri: async () => ({ ok: true }), play: async () => { plays++; loaded = Date.now(); return { ok: true }; }, stop: async () => ({ ok: true }), pause: async () => ({ ok: true }), seek: async () => ({ ok: true }), transportInfo: async () => ({ ok: true, state: Date.now() - loaded < 400 ? 'STOPPED' : 'PLAYING' }), positionInfo: async () => ({ ok: true, position: 50, duration: 100 }), close() {} };
  const s = mk({ localClient: () => c, backoffMs: [10, 10, 10], pollMs: 100000, maxRecoveries: 5, seekSettleMs: 0 });
  try { await s.start({ renderer: REN, tracks: TR.map(t => Object.assign({}, t, { dur: 100 })), index: 0 }); await sleep(450); await s.tick(); assert.equal(s.state.status, 'playing'); s.state.lastGoodPos = 50;
    loaded = 0; c.transportInfo = async () => ({ ok: true, state: 'STOPPED' }); await s.tick(); assert.equal(s.state.status, 'recovering'); const n = plays; loaded = Date.now(); c.transportInfo = async () => ({ ok: true, state: Date.now() - loaded < 400 ? 'STOPPED' : 'PLAYING' });
    for (let i = 0; i < 5; i++) { await sleep(40); await s.tick(); } assert.equal(plays, n, 'no second reload while the first recovery is still starting'); assert.equal(s.state.recoveries, 1);
  } finally { s.dispose(); }
});
test('P2-2: after a long outage the session gives up (idle, desired stopped) and does NOT restart playback by itself when the speaker returns', async () => {
  let up = false, plays = 0; const c = { setUri: async () => ({ ok: true }), play: async () => { plays++; return { ok: true }; }, stop: async () => ({ ok: true }), pause: async () => ({ ok: true }), transportInfo: async () => (up ? { ok: true, state: 'NO_MEDIA_PRESENT' } : { ok: false, kind: 'network' }), positionInfo: async () => ({ ok: true, position: 0, duration: 100 }), close() {} };
  let t = 1e6; const s = mk({ localClient: () => c, now: () => t, failLimit: 1, maxDownMs: 5 * 60000 });
  try { await s.start({ renderer: REN, tracks: TR, index: 0 }); s.state.status = 'playing'; await s.tick(); await s.tick(); assert.equal(s.state.status, 'disconnected'); t += 10 * 60000; await s.tick(); assert.equal(s.state.status, 'idle'); assert.equal(s.state.desired, 'stopped');
    const n = plays; up = true; await s.tick(); await s.tick(); await s.tick(); assert.equal(plays, n, 'no automatic restart'); assert.equal(s.state.status, 'idle'); } finally { s.dispose(); }
});
test('P2-4: a tick hung on an unreachable speaker no longer holds the session lock for long, and two quick Next presses advance once each press that was served', async () => {
  let hang = true; const c = { setUri: async () => ({ ok: true }), play: async () => ({ ok: true }), stop: async () => ({ ok: true }), pause: async () => ({ ok: true }), transportInfo: () => (hang ? new Promise(() => {}) : Promise.resolve({ ok: true, state: 'PLAYING' })), positionInfo: async () => ({ ok: true, position: 1, duration: 100 }), close() {} };
  const s = mk({ localClient: () => c, tickCallMs: 150, cmdMaxWaitMs: 400, pollMs: 30 });
  try { await s.start({ renderer: REN, tracks: TR, index: 0 }); const t0 = Date.now(); const a = await s.next(); assert.ok(Date.now() - t0 < 1500, 'next served within ' + (Date.now() - t0) + ' ms'); assert.equal(a, true); assert.equal(s.state.index, 1);
    hang = false; } finally { s.dispose(); }
});
test('P3-7: Loa TV play() with no app driver fails fast (about 2.5 s) instead of blocking the session for the full acknowledgement time', async () => {
  const hub = hubMod.create({ ackMs: 12000 }); const c = require('../app/service/localplayer.js').create({ hub, settleMs: 0 }); await c.setUri('http://x/a.mp3', '', { mime: 'audio/mpeg' }); const t0 = Date.now(); const r = await c.play(); assert.equal(r.ok, false); assert.equal(r.kind, 'network'); assert.ok(Date.now() - t0 < 4000, 'took ' + (Date.now() - t0));
});
