const test = require('node:test'), assert = require('node:assert/strict'); const Q = require('../src/core/qr.js');
test('QR capacities match the ISO 18004 byte-mode tables (v1-10, L and M)', () => {
  assert.deepEqual([1,2,3,4,5,6,7,8,9,10].map(v => Q.capacityBytes(v, 'L')), [17,32,53,78,106,134,154,192,230,271]);
  assert.deepEqual([1,2,3,4,5,6,7,8,9,10].map(v => Q.capacityBytes(v, 'M')), [14,26,42,62,84,106,122,152,180,213]);
});
test('QR encode: size = 17+4v, finder patterns present, too-long input rejected, UTF-8 ok', () => {
  const r = Q.encode('http://192.168.1.31:8890/setup/abc', 'M'); assert.equal(r.size, 17 + 4 * r.version); const m = r.modules;
  for (const [x, y] of [[0, 0], [r.size - 7, 0], [0, r.size - 7]]) { assert.ok(m[y][x] && m[y][x + 6] && m[y + 6][x] && m[y + 6][x + 6] && !m[y + 1][x + 1] && m[y + 3][x + 3]); }
  assert.throws(() => Q.encode('x'.repeat(272), 'L')); assert.ok(Q.encode('Tiếng Việt 中文', 'L').version >= 1);
});
