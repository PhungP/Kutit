const test = require('node:test'), assert = require('node:assert/strict'); const { Queue } = require('../src/core/queue.js');
const T = n => Array.from({ length: n }, (_, i) => ({ id: 't' + i, title: 'T' + i }));
const ids = q => { const r = []; let c = q.current(); const guard = 50; for (let i = 0; c && i < guard; i++) { r.push(c.id); c = q.next(false); } return r; };
test('sequential play, end of queue returns null', () => { const q = new Queue(); q.set(T(3)); assert.equal(q.current().id, 't0'); assert.deepEqual(ids(q), ['t0', 't1', 't2']); assert.equal(q.next(false), null); });
test('start at a given track', () => { const q = new Queue(); q.set(T(4), 't2'); assert.equal(q.current().id, 't2'); assert.equal(q.next(false).id, 't3'); });
test('repeat all wraps; repeat one replays only on auto-advance', () => {
  const q = new Queue(); q.set(T(2)); q.setRepeat('all'); q.next(false); assert.equal(q.next(false).id, 't0');
  q.setRepeat('one'); assert.equal(q.next(true).id, 't0'); assert.equal(q.next(false).id, 't1');   // user Next still advances
  assert.throws(() => q.setRepeat('x')); assert.equal(q.cycleRepeat(), 'off'); assert.equal(q.cycleRepeat(), 'all');
});
test('prev: restarts after 3s, goes back before, first track restarts', () => {
  const q = new Queue(); q.set(T(3)); q.next(false); q.next(false);
  assert.deepEqual(q.prev(10), { restart: true, track: q.current() }); assert.equal(q.current().id, 't2');
  assert.equal(q.prev(1).track.id, 't1'); assert.equal(q.prev(1).track.id, 't0'); assert.equal(q.prev(1).restart, true);
  q.setRepeat('all'); assert.equal(q.prev(1).track.id, 't2');
});
test('shuffle plays every track exactly once and keeps the current one first', () => {
  let s = 7; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647; const q = new Queue(rng); q.set(T(8), 't3'); q.setShuffle(true);
  assert.equal(q.current().id, 't3'); const seq = ids(q); assert.equal(seq.length, 8); assert.equal(new Set(seq).size, 8); assert.equal(seq[0], 't3');
  const q2 = new Queue(rng); q2.set(T(8)); q2.setShuffle(true); q2.next(false); const cur = q2.current().id; q2.setShuffle(false); assert.equal(q2.current().id, cur);
});
test('shuffle + repeat all reshuffles at the end; empty queue is safe', () => {
  const q = new Queue(); assert.equal(q.next(true), null); assert.equal(q.current(), null); assert.equal(q.prev(0), null); q.setShuffle(true); q.set(T(3)); q.setRepeat('all'); for (let i = 0; i < 10; i++) assert.ok(q.next(true));
});
test('add (no duplicates) and remove keep the pointer on the same track', () => {
  const q = new Queue(); q.set(T(4), 't2'); assert.equal(q.add({ id: 't2' }), false); assert.equal(q.add({ id: 'x' }), true); assert.equal(q.length, 5);
  assert.equal(q.remove('t0'), true); assert.equal(q.current().id, 't2'); assert.equal(q.remove('nope'), false);
  assert.equal(q.remove('t2'), true); assert.ok(q.current()); const all = T(1); const e = new Queue(); e.set(all); e.remove('t0'); assert.equal(e.current(), null);
});
test('duplicate ids in set() are dropped', () => { const q = new Queue(); q.set([{ id: 'a' }, { id: 'a' }, { id: 'b' }]); assert.equal(q.length, 2); });
test('snapshot/restore: keeps order, position and modes; drops tracks that no longer exist; rejects junk', () => {
  const q = new Queue(() => 0.3); q.set(T(5), 't1'); q.setShuffle(true); q.setRepeat('all'); q.next(false); const sn = JSON.parse(JSON.stringify(q.snapshot())); const cur = q.current().id;
  const r = new Queue(); assert.equal(r.restore(sn, id => ({ id, title: id })), true); assert.equal(r.current().id, cur); assert.equal(r.repeat, 'all'); assert.equal(r.shuffle, true); assert.deepEqual(r.order, q.order);
  const g = new Queue(); assert.equal(g.restore(sn, id => (id === 't3' ? null : { id })), true); assert.equal(g.length, 4); assert.equal(new Set(g.order).size, 4); assert.ok(g.current());
  assert.equal(new Queue().restore(sn, () => null), false); assert.equal(new Queue().restore({ v: 9 }, id => ({ id })), false); assert.equal(new Queue().restore(null, id => ({ id })), false);
});
const ordIds = q => q.order.map(i => q.items[i].id);
test('insertNext puts tracks right after the current one, moves already-queued ones, never duplicates or disturbs the current track', () => {
  const q = new Queue(); q.set(T(5), 't1'); assert.equal(q.insertNext([{ id: 'x' }, { id: 'y' }]), 2); assert.deepEqual(ordIds(q), ['t0', 't1', 'x', 'y', 't2', 't3', 't4']); assert.equal(q.current().id, 't1');
  assert.equal(q.insertNext([{ id: 't4' }, { id: 't0' }]), 2); assert.deepEqual(ordIds(q), ['t1', 't4', 't0', 'x', 'y', 't2', 't3']); assert.equal(q.current().id, 't1'); assert.equal(q.order[q.pos], q.items.findIndex(t => t.id === 't1'));
  assert.equal(q.insertNext([{ id: 't1' }]), 0); assert.equal(new Set(ordIds(q)).size, q.length);
  const e = new Queue(); assert.equal(e.insertNext([{ id: 'a' }, { id: 'b' }]), 2); assert.equal(e.current().id, 'a');
});
test('insertNext order: moved tracks land immediately after current, in the given order', () => {
  const q = new Queue(); q.set(T(5), 't0'); q.insertNext([{ id: 't4' }, { id: 't3' }]); assert.deepEqual(ordIds(q), ['t0', 't4', 't3', 't1', 't2']);
  const r = new Queue(); r.set(T(5), 't3'); r.insertNext([{ id: 't0' }]); assert.deepEqual(ordIds(r), ['t1', 't2', 't3', 't0', 't4']); assert.equal(r.current().id, 't3');
});
test('append, move, clearOthers, jumpTo, posOf', () => {
  const q = new Queue(); q.set(T(4), 't1'); assert.equal(q.append([{ id: 'n1' }, { id: 't2' }, { id: 'n2' }]), 2); assert.deepEqual(ordIds(q), ['t0', 't1', 't2', 't3', 'n1', 'n2']);
  assert.equal(q.move('n2', 0), true); assert.deepEqual(ordIds(q), ['n2', 't0', 't1', 't2', 't3', 'n1']); assert.equal(q.current().id, 't1'); assert.equal(q.pos, 2);
  q.move('t0', 99); assert.equal(ordIds(q).at(-1), 't0'); assert.equal(q.current().id, 't1'); assert.equal(q.move('nope', 1), false);
  assert.equal(q.jumpTo('t3').id, 't3'); assert.equal(q.posOf('t3'), q.pos); assert.equal(q.jumpTo('nope'), null); assert.equal(q.current().id, 't3');
  assert.equal(q.clearOthers(), 1); assert.deepEqual(ordIds(q), ['t3']); assert.equal(q.next(false), null);
});
test('edits keep shuffle order consistent (order is a permutation of items; current unchanged)', () => {
  const q = new Queue(() => 0.37); q.set(T(8), 't2'); q.setShuffle(true); const cur = q.current().id; q.insertNext([{ id: 'a' }, { id: 't7' }]); q.append([{ id: 'z' }]); q.move('t5', 1); q.remove('t6');
  assert.equal(q.current().id, cur); assert.deepEqual([...q.order].sort((a, b) => a - b), q.items.map((_, i) => i)); assert.equal(ordIds(q)[q.pos], cur);
});
