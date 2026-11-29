const test = require('node:test'), assert = require('node:assert/strict'); const LB = require('../src/core/library.js');
const mem = () => { const m = new Map(); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
test('hidden sources (unplugged drives) disappear from every browse view but stay in the saved index; removeMissing deletes them for good', () => {
  const st = mem(), lib = new LB.Library(st); lib.upsert({ src: 'vol:old', path: 'A/1.flac', name: '1', title: 'Old', artist: 'X', album: 'AO', genre: 'G1', format: 'flac' }); lib.upsert({ src: 'vol:new', path: 'B/2.flac', name: '2', title: 'New', artist: 'Y', album: 'AN', genre: 'G2', format: 'flac' });
  assert.equal(lib.all().length, 2); lib.hidden = new Set(['vol:old']);
  assert.deepEqual(lib.all().map(t => t.title), ['New']); assert.deepEqual(lib.albums().map(a => a.album), ['AN']); assert.deepEqual(lib.artists().map(a => a.name), ['Y']); assert.deepEqual(lib.genres().map(g => g.name), ['G2']); assert.deepEqual(lib.folderChildren().dirs.map(d => d.src), ['vol:new']); assert.deepEqual(lib.search('old', 10), []);
  assert.equal(lib.size, 2, 'size and lookups still see everything'); assert.ok(lib.get(LB.trackId('vol:old', 'A/1.flac'))); lib.save(); assert.equal(new LB.Library(st).size, 2, 'saving keeps hidden tracks (a replug must not lose them)');
  assert.equal(lib.removeMissing('vol:old', []), 1); assert.equal(lib.size, 1); lib.hidden = new Set(); assert.deepEqual(lib.all().map(t => t.title), ['New']);
});
test('hideOffline setting: boolean, default on, validated', () => {
  const S = require('../src/core/settings.js'), st = new S.Settings(mem()); assert.equal(st.get('hideOffline'), true); st.set('hideOffline', false); assert.equal(st.get('hideOffline'), false); assert.throws(() => st.set('hideOffline', 'yes'), /invalid/);
});
