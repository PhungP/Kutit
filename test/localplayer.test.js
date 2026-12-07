'use strict';
const test = require('node:test');
const assert = require('node:assert');
const hubMod = require('../app/service/localhub.js');
const lp = require('../app/service/localplayer.js');
const drv = require('../src/core/localdriver.js');

// a fake <audio>: plays when asked, advances when tick() is called
function fakeAudio(o) {
  const a = { src: '', currentTime: 0, duration: NaN, paused: true, ended: false, volume: 1, muted: false, readyState: 0, error: null, playCalls: 0,
    play() { a.playCalls++; if (a.rejectPlay) return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); a.paused = false; return Promise.resolve(); },
    pause() { a.paused = true; }, load() { a.currentTime = 0; a.ended = false; a.readyState = 0; a.error = null; if (a.src && !a.badFormat) { a.duration = 200; a.readyState = 4; } else if (a.src && a.badFormat) a.error = { code: 4, message: 'bad' }; },
    removeAttribute() { a.src = ''; }, tick(s) { if (!a.paused && a.src && !a.ended) { a.currentTime = Math.min(a.duration, a.currentTime + s); if (a.currentTime >= a.duration) { a.ended = true; a.paused = true; } } } };
  return Object.assign(a, o || {});
}
// UI side wired straight to a hub (what POST /api/local/sync does)
function rig(o) {
  const audio = fakeAudio(o), hub = hubMod.create({ staleMs: 4000, ackMs: 3000 });
  const d = drv.create({ audio, sync: async r => hub.sync(r), pollMs: 5 });
  return { audio, hub, d };
}
const pump = async (d, n) => { for (let i = 0; i < (n || 3); i++) { await d.once(); await new Promise(r => setTimeout(r, 2)); } };

test('hub: command is acknowledged by the UI and the track starts', async () => {
  const { audio, hub, d } = rig(); await d.once();
  const c = lp.create({ hub, settleMs: 200, pollMs: 5 });
  assert.deepStrictEqual(await c.setUri('http://127.0.0.1:1/m/a.flac', '', { mime: 'audio/flac' }), { ok: true });
  const pl = c.play(); await pump(d, 4); assert.strictEqual((await pl).ok, true);
  assert.strictEqual(audio.src, 'http://127.0.0.1:1/m/a.flac'); assert.strictEqual(audio.paused, false);
  await d.once(); const t = await c.transportInfo(); assert.strictEqual(t.state, 'PLAYING');
  audio.tick(30); await d.once(); assert.strictEqual((await c.positionInfo()).position, 30);
});

test('pause / resume / seek / volume / mute / stop reach the audio element', async () => {
  const { audio, hub, d } = rig(); await d.once(); const c = lp.create({ hub, settleMs: 100, pollMs: 5 });
  await c.setUri('http://x/a.mp3', '', { mime: 'audio/mpeg' }); const pl = c.play(); await pump(d, 3); await pl;
  let p = c.pause(); await pump(d, 3); assert.strictEqual((await p).ok, true); assert.strictEqual(audio.paused, true); await d.once(); assert.strictEqual((await c.transportInfo()).state, 'PAUSED_PLAYBACK');
  p = c.play(); await pump(d, 3); assert.strictEqual((await p).ok, true); assert.strictEqual(audio.paused, false);
  p = c.seek(77); await pump(d, 3); await p; assert.strictEqual(audio.currentTime, 77);
  p = c.setVolume(40); await pump(d, 3); await p; assert.strictEqual(audio.volume, 0.4); await d.once(); assert.strictEqual((await c.getVolume()).volume, 40);
  p = c.setMute(true); await pump(d, 3); await p; assert.strictEqual(audio.muted, true); await d.once(); assert.strictEqual((await c.getMute()).mute, true);
  p = c.stop(); await pump(d, 3); await p; assert.strictEqual(audio.src, ''); await d.once(); assert.strictEqual((await c.transportInfo()).state, 'NO_MEDIA_PRESENT');
});

test('end of track reports STOPPED at the end', async () => {
  const { audio, hub, d } = rig(); await d.once(); const c = lp.create({ hub, settleMs: 100, pollMs: 5 });
  await c.setUri('http://x/a.mp3', '', { mime: 'audio/mpeg' }); const pl = c.play(); await pump(d, 3); await pl; audio.tick(500); await d.once();
  const t = await c.transportInfo(), p = await c.positionInfo(); assert.strictEqual(t.state, 'STOPPED'); assert.strictEqual(p.position, 200); assert.strictEqual(p.duration, 200);
});

test('unsupported format: refused up front (DSD) and reported from the element (decode error)', async () => {
  const { hub, d } = rig({ badFormat: true }); await d.once(); const c = lp.create({ hub, settleMs: 500, pollMs: 5 });
  const r0 = await c.setUri('http://x/a.dsf', '', { mime: 'audio/x-dsf' }); assert.strictEqual(r0.ok, false); assert.strictEqual(r0.fault.code, 'FORMAT');
  await c.setUri('http://x/a.wma', '', { mime: 'audio/mpeg' }); const pl = c.play(); await pump(d, 6); const r = await pl;
  assert.strictEqual(r.ok, false); assert.strictEqual(r.kind, 'fault'); assert.strictEqual(r.fault.code, 'MEDIA_ERR_SRC_NOT_SUPPORTED');
});

test('autoplay blocked is reported as a fault, not silence', async () => {
  const { hub, d } = rig({ rejectPlay: true }); await d.once(); const c = lp.create({ hub, settleMs: 500, pollMs: 5 });
  await c.setUri('http://x/a.mp3', '', { mime: 'audio/mpeg' }); const pl = c.play(); await pump(d, 6); const r = await pl; assert.strictEqual(r.ok, false); assert.strictEqual(r.fault.code, 'NOT_ALLOWED');
});

test('UI away: network error once the report is stale, and a command times out', async () => {
  let t = 1000; const hub = hubMod.create({ staleMs: 4000, ackMs: 50, now: () => t }); const c = lp.create({ hub, now: () => t, settleMs: 0 });
  assert.strictEqual((await c.transportInfo()).kind, 'network');            // never heard from the UI
  hub.sync({ state: 'PLAYING', position: 5, duration: 100 }); assert.strictEqual((await c.transportInfo()).state, 'PLAYING');
  t += 5000; assert.strictEqual((await c.transportInfo()).kind, 'network');
  hub.sync({ state: 'PLAYING' }); const r = await c.pause(); assert.strictEqual(r.kind, 'network');   // nobody acknowledges
  assert.strictEqual(hub.pending(), 0);
});

test('a load or stop supersedes commands still waiting; a service restart resets numbering safely', async () => {
  const hub = hubMod.create({ ackMs: 1000 }); const a = hub.send({ type: 'pause' }); const b = hub.send({ type: 'load', url: 'http://x/y.mp3' });
  assert.strictEqual((await a).error, 'superseded'); assert.strictEqual(hub.pending(), 1);
  const r1 = hub.sync({ ack: 0 }); assert.strictEqual(r1.cmds.length, 1);
  hub.sync({ ack: r1.cmds[0].seq, epoch: 'stale-epoch' }); assert.strictEqual(hub.pending(), 1);   // an ack from another epoch is ignored
  hub.sync({ ack: r1.cmds[0].seq, epoch: r1.epoch }); assert.strictEqual((await b).ok, true);
  // driver forgets what it applied when the epoch changes
  const audio = fakeAudio(); let epoch = 'e1'; const cmds = [{ seq: 5, type: 'volume', value: 30 }];
  const d = drv.create({ audio, sync: async () => ({ epoch, cmds: cmds.slice() }) }); await d.once(); assert.strictEqual(audio.volume, 0.3); assert.strictEqual(d.applied, 5);
  epoch = 'e2'; cmds[0] = { seq: 1, type: 'volume', value: 90 }; await d.once(); assert.strictEqual(audio.volume, 0.9);
});

test('driver ignores repeated and malformed commands and survives sync failures', async () => {
  const audio = fakeAudio(); const sent = []; let fail = false; const cmds = [{ seq: 1, type: 'volume', value: 20 }, { seq: 1, type: 'volume', value: 99 }, { seq: 'x', type: 'stop' }, null, { seq: 2, type: 'nope' }];
  const d = drv.create({ audio, sync: async r => { sent.push(r); if (fail) throw new Error('down'); return { epoch: 'e', cmds }; } });
  await d.once(); assert.strictEqual(audio.volume, 0.2); const n = sent.length; await d.once(); assert.strictEqual(audio.volume, 0.2);
  fail = true; assert.strictEqual(await d.once(), false); fail = false; assert.strictEqual(await d.once(), true); assert.ok(sent.length > n);
});

test('quit stops playback but close leaves the hub alone', async () => {
  const { audio, hub, d } = rig(); await d.once(); const c = lp.create({ hub, settleMs: 50, pollMs: 5 });
  await c.setUri('http://x/a.mp3', '', { mime: 'audio/mpeg' }); const pl = c.play(); await pump(d, 3); await pl;
  const q = c.quit(); await pump(d, 3); await q; assert.strictEqual(audio.src, ''); c.close(); assert.strictEqual(hub.fresh, true);
});

test('the platform pauses the element behind our back (Home, then back): the driver resumes it while the service still wants playback, but not after a pause command', async () => {
  let t = 1000; const audio = fakeAudio(), hub = hubMod.create({}), d = drv.create({ audio, sync: async r => hub.sync(r), now: () => t }); await d.once();
  const c = lp.create({ hub, settleMs: 50, pollMs: 5 }); await c.setUri('http://x/a.mp3', '', { mime: 'audio/mpeg' }); const pl = c.play(); await pump(d, 3); await pl;
  audio.paused = true; t += 2000; await d.once(); assert.strictEqual(audio.paused, false, 'resumed');
  const p = c.pause(); await pump(d, 3); await p; t += 2000; await d.once(); assert.strictEqual(audio.paused, true, 'a real pause stays paused');
});

test('P2-5: a sync still in flight when the driver is stopped (speaker deselected) must not start the element afterwards', async () => {
  const audio = fakeAudio(); let release; const gate = new Promise(r => { release = r; });
  const d = drv.create({ audio, sync: async () => { await gate; return { epoch: 'e', cmds: [{ seq: 1, type: 'load', url: 'http://x/a.mp3' }] }; }, pollMs: 5 });
  const p = d.once(); d.start(); d.stop(); release(); await p; await new Promise(r => setTimeout(r, 20)); assert.strictEqual(audio.src, ''); assert.strictEqual(audio.paused, true);
});
