const test = require('node:test'), assert = require('node:assert/strict'); const { Playback } = require('../src/core/playback.js');
const ready = () => { const p = new Playback(); p.dispatch({ type: 'connect', renderer: 'jbl' }); p.dispatch({ type: 'connected' }); return p; };
test('local commands never produce Playing; only a renderer report does', () => {
  const p = ready(); assert.equal(p.state, 'Idle'); p.dispatch({ type: 'play-request' }); assert.equal(p.state, 'Preparing');
  p.dispatch({ type: 'report', transport: 'STOPPED' }); assert.equal(p.state, 'Preparing');          // renderer has not started yet
  p.dispatch({ type: 'report', transport: 'PLAYING' }); assert.equal(p.state, 'Playing');
});
test('pause/resume/seek/stop follow reports', () => {
  const p = ready(); p.dispatch({ type: 'play-request' }); p.dispatch({ type: 'report', transport: 'PLAYING' });
  p.dispatch({ type: 'report', transport: 'PAUSED_PLAYBACK' }); assert.equal(p.state, 'Paused');
  assert.equal(p.dispatch({ type: 'play-request' }).changed, false); assert.equal(p.state, 'Paused'); p.dispatch({ type: 'report', transport: 'PLAYING' }); assert.equal(p.state, 'Playing');
  p.dispatch({ type: 'seek-request' }); assert.equal(p.state, 'Seeking'); p.dispatch({ type: 'report', transport: 'TRANSITIONING' }); assert.equal(p.state, 'Seeking'); p.dispatch({ type: 'report', transport: 'PLAYING' }); assert.equal(p.state, 'Playing');
  p.dispatch({ type: 'report', transport: 'STOPPED' }); assert.equal(p.state, 'Stopped');
});
test('stale/invalid reports and illegal events are rejected without changing state', () => {
  const p = new Playback(); assert.equal(p.dispatch({ type: 'report', transport: 'PLAYING' }).ok, false); assert.equal(p.state, 'Idle');
  assert.equal(p.dispatch({ type: 'play-request' }).ok, false); assert.equal(p.dispatch({ type: 'seek-request' }).ok, false); assert.equal(p.dispatch({ type: 'connect' }).ok, false); assert.equal(p.dispatch({ type: 'wat' }).ok, false);
  const q = ready(); assert.equal(q.dispatch({ type: 'report', transport: 'PLAYING' }).ok, false); assert.equal(q.state, 'Idle'); assert.equal(q.dispatch({ type: 'report', transport: 'BOGUS' }).ok, false);
});
test('disconnect, error and recovery', () => {
  const p = ready(); p.dispatch({ type: 'play-request' }); p.dispatch({ type: 'report', transport: 'PLAYING' });
  p.dispatch({ type: 'disconnect' }); assert.equal(p.state, 'Disconnected'); assert.equal(p.dispatch({ type: 'report', transport: 'PLAYING' }).ok, false); assert.equal(p.dispatch({ type: 'play-request' }).ok, false);
  p.dispatch({ type: 'reconnected' }); assert.equal(p.state, 'Idle'); p.dispatch({ type: 'error', message: 'SOAP 701' }); assert.equal(p.state, 'Error'); assert.equal(p.snapshot().error, 'SOAP 701');
  p.dispatch({ type: 'reset' }); assert.deepEqual(p.snapshot(), { state: 'Idle', renderer: null, error: null });
});
test('discovery states and listeners', () => {
  const p = new Playback(); const seen = []; const off = p.on((s, from) => seen.push(from + '>' + s.state));
  p.dispatch({ type: 'discover-start' }); assert.equal(p.dispatch({ type: 'discover-start' }).ok, false); p.dispatch({ type: 'discover-end' }); off(); p.dispatch({ type: 'discover-start' });
  assert.deepEqual(seen, ['Idle>Discovering', 'Discovering>Idle']);
});
test('end-of-track detection uses renderer-reported position', () => {
  assert.equal(Playback.trackEnded({ state: 'Playing', duration: 332, position: 330 }, { transport: 'STOPPED' }), true);
  assert.equal(Playback.trackEnded({ state: 'Playing', duration: 332, position: 100 }, { transport: 'STOPPED' }), false);   // user pressed stop mid-track
  assert.equal(Playback.trackEnded({ state: 'Paused', duration: 332, position: 331 }, { transport: 'STOPPED' }), false); assert.equal(Playback.trackEnded(null, { transport: 'STOPPED' }), false);
});
