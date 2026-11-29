const test = require('node:test'), assert = require('node:assert/strict'); const { Queue } = require('../src/core/queue.js');
// Load queueops.js against a stand-in Controller: it only needs the members it touches.
function load(httpImpl) { global.self = global; class Controller {} self.G2P = { controller: { Controller, http: httpImpl || (async () => ({ status: 500, body: '' })) } }; delete require.cache[require.resolve('../app/queueops.js')]; require('../app/queueops.js'); return Controller; }
const trk = id => ({ id, src: 'usb:V', path: id + '.flac', fmt: 'flac', title: id, artist: 'A', album: 'B', dur: 10 });
function mk(Controller, o = {}) { const c = new Controller(); const lib = new Map(['a', 'b', 'c', 'd'].map(i => [i, trk(i)])); Object.assign(c, { q: new Queue(), lib: { get: id => lib.get(id) }, pb: { state: 'Idle' }, toasts: [], toast(m) { this.toasts.push(m); }, _emit() {}, _sessTrack: t => ({ id: t.id, rel: t.path }), _sessionApply() {}, mode: null, svc: null, posts: [] }, o); return c; }

test('local mode: edits apply to the local queue and keep queueSource in sync; the playing track is protected', async () => {
  const C = load(); const c = mk(C); c.q.set([trk('a'), trk('b')], 'a'); c.pb.state = 'Playing';
  assert.equal(await c.enqueue([trk('c')]), true); assert.deepEqual(c.queueSource.map(t => t.id), ['a', 'b', 'c']); assert.equal(await c.playNext([trk('d')]), true); assert.deepEqual(c.q.order.map(i => c.q.items[i].id), ['a', 'd', 'b', 'c']);
  assert.equal(await c.queueRemove('a'), false); assert.match(c.toasts.at(-1), /đang phát/); assert.equal(await c.queueRemove('c'), true); assert.equal(await c.queueMove('b', 1), true); assert.deepEqual(c.q.order.map(i => c.q.items[i].id), ['a', 'b', 'd']);
  c.pb.state = 'Idle'; assert.equal(await c.queueClear(), true); assert.deepEqual(c.queueSource.map(t => t.id), ['a']);
});
test('session mode: the edit goes to the service with service-shaped tracks, then the queue is re-mirrored from the service order (shuffle-aware)', async () => {
  const served = { ids: ['a', 'b', 'c', 'd'], order: [0, 3, 1, 2], cur: 'a', repeat: 'all', shuffle: true };
  const C = load(async ({ url }) => ({ status: 200, body: JSON.stringify(served) })); const c = mk(C, { mode: 'session', svc: { port: 8890 }, sessList: [trk('a'), trk('b')] });
  c._svcPost = async (p, body) => { c.posts.push([p, body]); return { ok: true, state: { qsig: 'x' } }; };
  assert.equal(await c.queueOp('next', { tracks: [trk('d')] }), true); assert.equal(c.posts[0][0], '/api/session/queue'); assert.deepEqual(c.posts[0][1], { op: 'next', id: undefined, to: undefined, tracks: [{ id: 'd', rel: 'd.flac' }] });
  assert.deepEqual(c.q.order.map(i => c.q.items[i].id), ['a', 'd', 'b', 'c']); assert.equal(c.q.current().id, 'a'); assert.equal(c.q.repeat, 'all'); assert.equal(c.q.shuffle, true); assert.deepEqual(c.queueSource.map(t => t.id), ['a', 'b', 'c', 'd']);
});
test('session mode: a refused edit changes nothing and says why; service errors are reported, not thrown', async () => {
  const C = load(); const c = mk(C, { mode: 'session', svc: { port: 1 } }); c.q.set([trk('a'), trk('b')], 'a');
  c._svcPost = async () => ({ ok: false }); assert.equal(await c.queueRemove('a'), false); assert.match(c.toasts.at(-1), /đang phát/); assert.deepEqual(c.q.items.map(t => t.id), ['a', 'b']);
  c._svcPost = async () => { throw new Error('service not available'); }; assert.equal(await c.enqueue([trk('c')]), false); assert.match(c.toasts.at(-1), /service not available/);
  c._svcPost = async () => ({ ok: true, state: {} }); assert.equal(await c.queueJump('b'), true);   // jump: the poll brings the new state; no mirror needed
});
test('regression ("too large" when playing one DLNA song from a 6000-track list): the session request is a window of at most 1000 tracks that starts at the chosen track', () => {
  const C = load(); const all = Array.from({ length: 6453 }, (_, i) => trk('t' + i)); const w = C.windowAround(all, 't100', 1000); assert.equal(w.list.length, 1000); assert.equal(w.list[w.index].id, 't100'); assert.equal(w.index, 0); assert.equal(w.trimmed, true);
  const end = C.windowAround(all, 't6450', 1000); assert.equal(end.list.length, 1000); assert.equal(end.list[end.index].id, 't6450'); assert.equal(end.list.at(-1).id, 't6452');   // near the end: fill from before so the track is still inside
  const small = C.windowAround(all.slice(0, 10), 't3', 1000); assert.equal(small.list.length, 10); assert.equal(small.trimmed, false); assert.equal(C.windowAround(all, 'nope', 50).list.length, 50);
  const c = mk(C); c._sessTrack = t => ({ id: t.id, rel: t.path, direct: 'http://192.168.1.17:9790/minimserver/*/music/' + 'x'.repeat(100) + t.id + '.flac', title: 'Bài hát số ' + t.id, artist: 'A', album: 'B' });
  const fit = c._fitQueue(all, all[5000]); assert.ok(fit.length <= 1000 && fit.some(t => t.id === 't5000')); assert.equal(fit[0].id, 't5000'); assert.ok(JSON.stringify(fit.map(c._sessTrack)).length < 1.4e6); assert.match(c.toasts.at(-1), /6453 bài quá lớn/);
  c.toasts.length = 0; assert.equal(c._fitQueue(all.slice(0, 20), all[0]).length, 20); assert.equal(c.toasts.length, 0, 'small lists are untouched and silent');
});
