const test = require('node:test'), assert = require('node:assert/strict'); const http = require('node:http');
const { createSession } = require('../app/service/session.js');
const { sleep, nodeHttp, fakeRenderer, until } = require('./helpers.js');
const TRACKS = [1, 2, 3].map(i => ({ id: 't' + i, title: 'Track ' + i, artist: 'A', album: 'B', dur: 60, ext: 'flac', mime: 'audio/flac', pn: '' }));
async function mk(R, extra) { const urls = []; const s = createSession(Object.assign({ http: nodeHttp, pollMs: 40, backoffMs: [20, 40, 80], busyBackoffMs: [15, 30, 45], maxRecoveries: 4, seekSettleMs: 0, rediscoverEveryMs: 60, downAfterMs: 0, urlFor: async t => { urls.push(t.id); return { url: 'http://tv/m/' + t.id + '.flac' }; }, release: () => {} }, extra || {})); s.urls = urls; return s; }

test('play: status becomes playing only after the speaker reports PLAYING; the right URL and DIDL go to the speaker', async () => {
  const R = await fakeRenderer(); const s = await mk(R); try { assert.equal(await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 1 }), true); assert.equal(s.snapshot().status, 'preparing');
    await until(() => s.snapshot().status === 'playing', 3000, 'playing'); assert.equal(R.uri, 'http://tv/m/t2.flac'); assert.equal(s.snapshot().track.title, 'Track 2'); assert.equal(s.snapshot().index, 1); assert.equal(s.snapshot().speaker, 'PLAYING'); } finally { s.dispose(); await R.close(); }
});
test('pause, resume, seek, volume, mute reach the speaker and are reflected', async () => {
  const R = await fakeRenderer(); const s = await mk(R); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().status === 'playing');
    await s.pause(); await until(() => s.snapshot().status === 'paused', 2000, 'paused'); assert.equal(R.state, 'PAUSED_PLAYBACK'); await sleep(200); assert.ok(R.plays === 1, 'a user pause must not trigger recovery');
    await s.resume(); await until(() => s.snapshot().status === 'playing', 2000, 'resumed'); assert.equal(R.uris.length, 1, 'resume of a healthy pause just sends Play');
    await s.seekTo(30); assert.ok(R.seeks.includes(30)); await s.setVolume(42); await s.setMute(true); await s.refreshAudio(); assert.deepEqual([s.snapshot().volume, s.snapshot().mute, R.volume, R.mute], [42, true, 42, true]); } finally { s.dispose(); await R.close(); }
});
test('end of track advances to the next; end of queue stops; repeat-one replays', async () => {
  const R = await fakeRenderer({ speed: 40, dur: 3 }); const s = await mk(R); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 });
    await until(() => R.uris.length === 3 && s.snapshot().index === 2, 8000, 'advance twice'); await until(() => s.snapshot().status === 'stopped', 8000, 'end of queue'); assert.equal(s.snapshot().desired, 'stopped'); assert.deepEqual(R.uris, ['http://tv/m/t1.flac', 'http://tv/m/t2.flac', 'http://tv/m/t3.flac']); assert.ok(s.snapshot().events.some(e => /end of queue/.test(e))); s.dispose();
    const R2 = await fakeRenderer({ speed: 40, dur: 3 }); const s2 = await mk(R2); await s2.start({ renderer: R2.renderer(), tracks: TRACKS, index: 0, repeat: 'one' }); await until(() => R2.uris.length >= 3, 8000, 'repeat one'); assert.ok(R2.uris.every(u => u === 'http://tv/m/t1.flac')); s2.dispose(); await R2.close(); } finally { s.dispose(); await R.close(); }
});
test('RECOVERY: the speaker drops the stream and sits PAUSED at 0 (the JBL signature) -> resend URI+Play and seek back to the last good position', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); const s = await mk(R); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 20, 4000, 'position > 20s'); const before = R.pos;
    R.state = 'PAUSED_PLAYBACK'; R.pos = 0;                                         // the drop
    await until(() => R.uris.length === 2 && R.seeks.length === 1, 4000, 'recovery'); assert.ok(R.seeks[0] >= 20 && R.seeks[0] <= before + 5, 'seek target ' + R.seeks[0] + ' vs ' + before); await until(() => s.snapshot().status === 'playing', 3000, 'playing again');
    assert.ok(s.snapshot().events.some(e => /recovering #1/.test(e))); assert.ok(s.snapshot().events.some(e => /resumed at/.test(e))); assert.equal(R.uris[1], R.uris[0], 'same track is replayed'); } finally { s.dispose(); await R.close(); }
});
test('a stop or pause the USER asked for, or a pause done on the speaker itself, is never "recovered"', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); const s = await mk(R); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 10);
    await s.stop(); await sleep(250); assert.equal(R.uris.length, 1); assert.equal(s.snapshot().status, 'stopped'); assert.equal(R.state, 'STOPPED');
    await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 10); R.state = 'PAUSED_PLAYBACK';       // someone pressed pause on the speaker (position kept)
    await until(() => s.snapshot().status === 'paused', 2000, 'adopt external pause'); await sleep(200); assert.equal(R.uris.length, 2, 'no recovery for an external pause with a kept position'); } finally { s.dispose(); await R.close(); }
});
test('network outage: becomes disconnected, then reconnects and recovers at the same position', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); const s = await mk(R); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 20); const lastPos = s.snapshot().position;
    R.down = true; R.state = 'STOPPED'; R.pos = 0; await until(() => s.snapshot().status === 'disconnected', 4000, 'disconnected'); const n = R.calls.length; await sleep(150); R.down = false;
    await until(() => R.uris.length >= 2 && R.seeks.length >= 1, 5000, 'recovery after outage'); assert.ok(R.seeks[0] >= lastPos - 3); await until(() => s.snapshot().status === 'playing', 3000); } finally { s.dispose(); await R.close(); }
});
test('the speaker comes back on a NEW control port: rediscovery rebuilds the client and playback resumes', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); let found = 0; const s = await mk(R, { rediscover: async () => { found++; return R.renderer(); } }); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 20);
    const old = R.port(); await R.restartOnNewPort(); R.state = 'STOPPED'; R.pos = 0; assert.notEqual(R.port(), old); await until(() => s.snapshot().status === 'disconnected', 4000, 'disconnected'); await until(() => R.uris.length >= 2 && R.seeks.length >= 1, 6000, 'resumed on new port'); assert.ok(found >= 1); } finally { s.dispose(); await R.close(); }
});
test('bounded recovery: a speaker that drops every time ends in an error, not an infinite loop', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); const s = await mk(R, { maxRecoveries: 3 }); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 6); R.dropAfterPlay = true; R.state = 'PAUSED_PLAYBACK'; R.pos = 0;
    await until(() => s.snapshot().status === 'error', 8000, 'error state'); const n = R.uris.length; await sleep(400); assert.equal(R.uris.length, n, 'no more attempts after giving up'); assert.equal(s.snapshot().desired, 'stopped'); assert.match(s.snapshot().error, /keeps dropping/); } finally { s.dispose(); await R.close(); }
});
test('first play that the speaker refuses is reported as an error immediately', async () => {
  const R = await fakeRenderer(); R.failPlay = true; const s = await mk(R); try { const ok = await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); assert.equal(ok, false); assert.equal(s.snapshot().status, 'error'); assert.match(s.snapshot().error, /Play failed/); await sleep(150); assert.equal(R.uris.length, 1); } finally { s.dispose(); await R.close(); }
});
test('next/prev: user-driven and restart-after-3s behaviour', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); const s = await mk(R); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 5); await s.next(); assert.equal(R.uri, 'http://tv/m/t2.flac'); await until(() => s.snapshot().status === 'playing' && s.snapshot().index === 1);
    await until(() => s.snapshot().position > 5); R.seeks.length = 0; await s.prev(); assert.ok(R.seeks.includes(0), 'prev after 3 s restarts the same track'); assert.equal(R.uri, 'http://tv/m/t2.flac'); } finally { s.dispose(); await R.close(); }
});
test('Node 12 syntax guard covers the session module', () => { const src = require('node:fs').readFileSync(__dirname + '/../app/service/session.js', 'utf8').replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, '""'); assert.ok(!/\?\.[^0-9]|\?\?/.test(src)); });

test('REGRESSION (found on the S95B): the speaker keeps reporting PLAYING for a moment after Stop; the session must stay stopped, not "adopt" it and then restart the track', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); R.stopDelayMs = 700; const s = await mk(R, { stopGraceMs: 3000 }); try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 10);
    await s.stop(); await sleep(1500); assert.equal(s.snapshot().desired, 'stopped'); assert.equal(R.state, 'STOPPED'); assert.equal(R.uris.length, 1, 'must not restart the track'); assert.equal(s.snapshot().status, 'stopped'); assert.ok(R.stops >= 1);
    await sleep(600); assert.equal(R.uris.length, 1);
    R.state = 'PLAYING'; R.pos = 5; await sleep(3600); await until(() => s.snapshot().desired === 'playing', 2000, 'adopting playback started elsewhere after the grace period'); } finally { s.dispose(); await R.close(); }
});

test('regression (UPnP 701 after the app was reinstalled): a busy speaker is retried with back-off and then plays; the user sees no error', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); R.busySet = 2; R.busyPlay = 1; const s = await mk(R); try { const ok = await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); assert.equal(ok, true); await until(() => s.snapshot().status === 'playing', 3000, 'playing'); assert.equal(R.busyHits, 3); assert.equal(R.uris.length, 1, 'the URI was set once it was accepted'); assert.equal(s.snapshot().error, '');
    const ev = s.events().map(e => e.m); assert.ok(ev.some(m => /SetAVTransportURI: speaker busy \(UPnP 701\), retry 1\/3/.test(m)) && ev.some(m => /Play: speaker busy/.test(m)), ev.join('|')); } finally { s.dispose(); await R.close(); }
});
test('a speaker that stays busy is retried a bounded number of times, then reported; other UPnP faults are not retried', async () => {
  const R = await fakeRenderer(); R.busySet = 99; const s = await mk(R); try { const ok = await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); assert.equal(ok, false); assert.equal(s.snapshot().status, 'error'); assert.match(s.snapshot().error, /SetAVTransportURI failed/); assert.equal(R.busyHits, 4, 'first try + 3 retries, no more'); } finally { s.dispose(); await R.close(); }
  const R2 = await fakeRenderer(); R2.failPlay = true; const s2 = await mk(R2, { busyBackoffMs: [] }); try { assert.equal(await s2.start({ renderer: R2.renderer(), tracks: TRACKS, index: 0 }), false); } finally { s2.dispose(); await R2.close(); }
});
test('JBL: the control port changed before the first Play -> SetAVTransportURI fails, the speaker is looked up again once and the Play is retried', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); let found = 0; const s = await mk(R, { rediscover: async () => { found++; return R.renderer(); } });
  try { const stale = Object.assign({}, R.renderer(), { services: R.renderer().services.map(x => Object.assign({}, x, { controlUrl: x.controlUrl.replace(/:\d+\//, ':9/') })) });
    assert.equal(await s.start({ renderer: stale, tracks: TRACKS, index: 0 }), true); assert.ok(found >= 1); assert.ok(R.uris.length >= 1); assert.ok(s.snapshot().events.some(e => /found again.*after SetAVTransportURI failed/.test(e))); await until(() => s.snapshot().status === 'playing', 3000);
  } finally { s.dispose(); await R.close(); }
});
test('JBL: a few slow/failed answers do not make the speaker "disconnected" before downAfterMs has passed; a real outage still does', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); const s = await mk(R, { downAfterMs: 900 });
  try { await s.start({ renderer: R.renderer(), tracks: TRACKS, index: 0 }); await until(() => s.snapshot().position > 5); await R.restartOnNewPort();
    await sleep(450); assert.notEqual(s.snapshot().status, 'disconnected', 'too early: only a few failed answers'); await until(() => s.snapshot().status === 'disconnected', 5000, 'disconnected after the outage lasted');
  } finally { s.dispose(); await R.close(); }
});
