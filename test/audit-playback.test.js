// Release-audit regression tests (1.9.0 audit). Each case reproduces a defect proven with the fake renderer; see docs/RELEASE_AUDIT_1.9.0.md.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSession } = require('../app/service/session.js'); const { sleep, nodeHttp, fakeRenderer, until } = require('./helpers.js');
const TR = [1, 2, 3].map(i => ({ id: 't' + i, title: 'T' + i, dur: 60, ext: 'flac', mime: 'audio/flac', pn: '' }));
const mk = extra => createSession(Object.assign({ http: nodeHttp, pollMs: 40, backoffMs: [20, 40, 80], busyBackoffMs: [15], maxRecoveries: 4, seekSettleMs: 0, rediscoverEveryMs: 60, urlFor: async t => ({ url: 'http://tv/m/' + t.id + '.flac', token: null }) }, extra));
const fault701 = '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="urn:schemas-upnp-org:control-1-0"><errorCode>701</errorCode><errorDescription>Transition not available</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>';

test('F2: a track that cannot be served leaves the session in "error" with its message (the next tick used to overwrite it with "stopped")', async () => {
  const R = await fakeRenderer({ speed: 40, dur: 2 }); const s = mk({ urlFor: async t => { if (t.id === 't2') throw new Error('not found'); return { url: 'http://tv/m/' + t.id, token: null }; } });
  try { await s.start({ renderer: R.renderer(), tracks: TR, index: 0 }); await until(() => s.snapshot().status === 'error', 6000, 'error status'); await sleep(400);   // several ticks later
    const sn = s.snapshot(); assert.equal(sn.status, 'error'); assert.match(sn.error, /cannot serve file/); assert.equal(sn.desired, 'stopped');
    await s.stop(); assert.equal(s.snapshot().status, 'stopped', 'an explicit Stop still ends in stopped'); } finally { s.dispose(); await R.close(); }
});
test('F1: starting on a different speaker stops the previous one; the same speaker is not stopped', async () => {
  const A = await fakeRenderer({ speed: 30, dur: 600 }), B = await fakeRenderer({ speed: 30, dur: 600 }); const s = mk({});
  try { await s.start({ renderer: A.renderer(), tracks: TR, index: 0 }); await until(() => A.state === 'PLAYING', 4000, 'A playing');
    await s.start({ renderer: A.renderer(), tracks: TR, index: 1 }); await sleep(200); assert.equal(A.stops || 0, 0, 'same udn: no Stop sent');
    await s.start({ renderer: Object.assign(B.renderer(), { udn: 'uuid:b' }), tracks: TR, index: 1 }); await until(() => B.state === 'PLAYING', 4000, 'B playing'); assert.equal(A.stops, 1, 'old speaker got exactly one Stop'); assert.equal(A.state, 'STOPPED'); } finally { s.dispose(); await A.close(); await B.close(); }
});
test('F3: a speaker that sits in PAUSED_PLAYBACK after the first Play is recovered after 15 s (was: "preparing" forever)', async () => {
  let clock = 1e6; const R = await fakeRenderer({ speed: 30, dur: 600 }); R.dropAfterPlay = true; const s = mk({ now: () => clock, pollMs: 300 });   // slow polling: no PLAYING tick is ever seen (as on the TV)
  try { await s.start({ renderer: R.renderer(), tracks: TR, index: 0 }); await sleep(900); assert.equal(s.snapshot().status, 'preparing', 'within 15 s it is still preparing'); assert.equal(s.snapshot().speaker, 'PAUSED_PLAYBACK');
    clock += 16000; await until(() => /recovering|error/.test(s.snapshot().status) && R.uris.length >= 2, 4000, 'recovery started'); assert.ok(R.uris.length >= 2, 'the track was handed to the speaker again');
    assert.ok(s.snapshot().events.some(e => /stayed paused after Play/.test(e.m || e)), 'event explains why'); } finally { s.dispose(); await R.close(); }
});
test('F5: a resume Seek refused once (UPnP 701) is retried and the position is restored (was: restart from 0)', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); let failed = 0;
  const http = async r => { if (/#Seek"/.test(r.headers.SOAPAction) && !failed) { failed++; return { status: 500, body: fault701 }; } return nodeHttp(r); };
  const s = mk({ http }); try { await s.start({ renderer: R.renderer(), tracks: TR, index: 0 }); await until(() => s.snapshot().position > 20, 5000, 'pos>20'); const before = R.pos;
    R.state = 'PAUSED_PLAYBACK'; R.pos = 0; await until(() => R.uris.length === 2, 5000, 'second Play'); await until(() => s.snapshot().events.some(e => /resumed at/.test(e.m || e)), 5000, 'resumed');
    assert.equal(failed, 1); assert.ok(R.seeks.length >= 1, 'the refused Seek was sent again and reached the speaker'); assert.ok(R.pos >= before - 2, 'position restored (' + R.pos.toFixed(1) + ' vs ' + before.toFixed(1) + ')'); } finally { s.dispose(); await R.close(); }
});
test('F6: a user seek made after a recovery Play is not undone by the stale resume seek', async () => {
  const R = await fakeRenderer({ speed: 30, dur: 600 }); const s = mk({});
  try { await s.start({ renderer: R.renderer(), tracks: Object.assign([], TR.map(t => Object.assign({}, t, { dur: 600 }))), index: 0 }); await until(() => s.snapshot().position > 30, 6000, 'pos>30');
    R.state = 'PAUSED_PLAYBACK'; R.pos = 0; await until(() => R.uris.length === 2, 5000, 'second Play'); await s.seekTo(500); await sleep(500);
    assert.equal(Math.round(R.seeks[R.seeks.length - 1]), 500, 'the last Seek the speaker received is the user\'s'); } finally { s.dispose(); await R.close(); }
});
test('F4: when the restarted service reports "idle" the UI leaves Playing (it kept showing Playing)', () => {
  const P = require('node:path').join(__dirname, '..'); const saved = { self: global.self, ls: global.localStorage, doc: global.document };
  try { global.self = { G2P: {} }; const G = global.self.G2P; for (const m of ['xml', 'upnp', 'avtransport', 'playback', 'queue']) G[m] = require(P + '/src/core/' + m + '.js');
    global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; global.document = { addEventListener() {} };
    delete require.cache[require.resolve(P + '/app/controller.js')]; require(P + '/app/controller.js'); const c = new G.controller.Controller();
    c.s.selectedUdn = 'u'; c.reg = { get: () => ({ lastError: '' }), save() {} }; c.lib = { get: () => null }; c.pb.dispatch({ type: 'reset' }); c.pb.dispatch({ type: 'connect', renderer: 'u' }); c.pb.dispatch({ type: 'connected' });
    c._syncPb({ status: 'playing' }); assert.equal(c.pb.state, 'Playing'); c._syncPb({ status: 'idle' }); assert.equal(c.pb.state, 'Stopped'); c._syncPb({ status: 'playing' }); assert.equal(c.pb.state, 'Playing', 'a later real session still works');
  } finally { global.self = saved.self; global.localStorage = saved.ls; global.document = saved.doc; }
});
