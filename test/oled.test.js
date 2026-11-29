const test = require('node:test'), assert = require('node:assert/strict'); const O = require('../app/oled.js');
test('stage thresholds', () => { assert.equal(O.stage(0), 'active'); assert.equal(O.stage(O.DEF.dimAfterMs - 1), 'active'); assert.equal(O.stage(O.DEF.dimAfterMs), 'dim'); assert.equal(O.stage(O.DEF.saverAfterMs), 'saver'); });
test('pixel shift stays within bounds, moves each period, repeats the orbit', () => {
  const seen = new Set(); for (let i = 0; i < 18; i++) { const s = O.shift(i * O.DEF.shiftEveryMs + 5); assert.ok(Math.abs(s.x) <= O.DEF.shiftMax && Math.abs(s.y) <= O.DEF.shiftMax); seen.add(s.x + ',' + s.y); }
  assert.equal(seen.size, 9); assert.deepEqual(O.shift(5), O.shift(9 * O.DEF.shiftEveryMs + 5)); assert.deepEqual(O.shift(5), O.shift(30000));
});
test('saver text stays on screen with margins and changes position over time', () => {
  const ps = new Set(); for (let i = 0; i < 200; i++) { const p = O.saverPos(i * O.DEF.moveEveryMs, 1920, 1080, 900, 120); assert.ok(p.x >= 80 && p.x + 900 <= 1920 - 80 && p.y >= 80 && p.y + 120 <= 1080 - 80); ps.add(p.x + ',' + p.y); }
  assert.ok(ps.size > 150);
});
