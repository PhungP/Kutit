const test = require('node:test'), assert = require('node:assert/strict'); const { parseRange: p } = require('../src/core/range.js');
const S = 3079866;   // size of the MP3 used in the on-TV tests
test('cases verified on the TV (curl against the real server)', () => {
  assert.deepEqual(p('bytes=1000-2999', S), { type: 'range', start: 1000, end: 2999 }); assert.deepEqual(p('bytes=-500', S), { type: 'range', start: S - 500, end: S - 1 });
  assert.deepEqual(p('bytes=2979866-', S), { type: 'range', start: 2979866, end: S - 1 }); assert.deepEqual(p('bytes=0-70000', S), { type: 'range', start: 0, end: 70000 });
  assert.deepEqual(p(`bytes=${S + 10}-${S + 20}`, S), { type: 'invalid' });
});
test('edges', () => {
  assert.deepEqual(p(undefined, S), { type: 'none' }); assert.deepEqual(p('', S), { type: 'none' });
  assert.deepEqual(p('bytes=0-99999999999', S), { type: 'range', start: 0, end: S - 1 }); assert.deepEqual(p(`bytes=${S - 1}-${S - 1}`, S), { type: 'range', start: S - 1, end: S - 1 });
  assert.deepEqual(p(`bytes=-${S * 2}`, S), { type: 'range', start: 0, end: S - 1 });
  for (const bad of ['bytes=-', 'bytes=-0', 'bytes=5-2', 'items=0-1', 'bytes=a-b', 'bytes=0-1-2', 'bytes=99999999999999999999-']) assert.deepEqual(p(bad, S), { type: 'invalid' }, bad);
  assert.deepEqual(p('bytes=0-1,5-6', S), { type: 'none' }); assert.deepEqual(p('bytes=0-1', 0), { type: 'invalid' });
});
