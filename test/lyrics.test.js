const test = require('node:test'), assert = require('node:assert/strict'); const Ly = require('../src/core/lyrics.js');
test('LRC: timestamps, several stamps per line, offset tag, metadata, word marks, ordering; decimals normalised', () => {
  const r = Ly.parse('[ti:Đêm Buồn]\n[ar:Thúy Hà]\n[offset:500]\n[00:12.50]Dòng hai\n[00:05.00]Dòng một\n[00:30.00][01:00.5]Điệp khúc\n[01:10]<01:10.00>Từ <01:11.00>khóa\n');
  assert.equal(r.synced, true); assert.equal(r.meta.ti, 'Đêm Buồn'); assert.equal(r.meta.ar, 'Thúy Hà'); assert.deepEqual(r.lines.map(l => [Math.round(l.t * 1000) / 1000, l.text]), [[4.5, 'Dòng một'], [12, 'Dòng hai'], [29.5, 'Điệp khúc'], [60, 'Điệp khúc'], [69.5, 'Từ khóa']]);
});
test('LRC offsets and ranges exactly', () => {
  const r = Ly.parse('[offset:500]\n[00:05.00]A\n[01:00.5]B\n[00:30]C'); assert.deepEqual(r.lines.map(l => [Math.round(l.t * 1000) / 1000, l.text]), [[4.5, 'A'], [29.5, 'C'], [60, 'B']]);
  assert.deepEqual(Ly.parse('[00:01.1]x').lines[0].t, 1.1); assert.equal(Ly.parse('[00:01.12]x').lines[0].t, 1.12); assert.equal(Ly.parse('[00:01.123]x').lines[0].t, 1.123);
});
test('plain text (no timestamps) stays unsynchronised, keeps blank lines between verses, trims edges; empty/garbage is safe', () => {
  const r = Ly.parse('\n\nVerse one\nline two\n\nVerse two\n\n'); assert.equal(r.synced, false); assert.deepEqual(r.lines.map(l => l.text), ['Verse one', 'line two', '', 'Verse two']); assert.equal(r.lines[0].t, null);
  assert.deepEqual(Ly.parse('').lines, []); assert.deepEqual(Ly.parse(null).lines, []); assert.equal(Ly.parse('[ti:only meta]').lines.length, 0); assert.equal(Ly.parse('a'.repeat(300000)).lines[0].text.length <= Ly.MAX_CHARS, true);
});
test('indexAt / windowAt: current line by time, window stays inside the list', () => {
  const lines = [0, 10, 20, 30, 40, 50, 60].map(t => ({ t, text: 'l' + t })); assert.equal(Ly.indexAt(lines, -1), -1); assert.equal(Ly.indexAt(lines, 0), 0); assert.equal(Ly.indexAt(lines, 19.99), 1); assert.equal(Ly.indexAt(lines, 999), 6); assert.equal(Ly.indexAt([], 5), -1);
  assert.deepEqual(Ly.windowAt(lines, 30, 3), { from: 2, to: 5, current: 3 }); assert.deepEqual(Ly.windowAt(lines, 0, 5), { from: 0, to: 5, current: 0 }); assert.deepEqual(Ly.windowAt(lines, 60, 5), { from: 2, to: 7, current: 6 }); assert.deepEqual(Ly.windowAt(lines.slice(0, 2), 5, 9), { from: 0, to: 2, current: 0 });
});
test('decode: UTF-8 (with/without BOM), UTF-16 BOMs, Windows-1252 fallback; sidecar names', () => {
  assert.equal(Ly.decode(Buffer.from('Người Tình')), 'Người Tình'); assert.equal(Ly.decode(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('Đêm')])), 'Đêm');
  assert.equal(Ly.decode(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Đêm', 'utf16le')])), 'Đêm'); const be = Buffer.from('Đêm', 'utf16le').swap16(); assert.equal(Ly.decode(Buffer.concat([Buffer.from([0xfe, 0xff]), be])), 'Đêm');
  assert.equal(Ly.decode(Buffer.from([0x63, 0x61, 0x66, 0xe9])), 'café'); assert.equal(Ly.decode(new Uint8Array(0)), ''); assert.equal(Ly.decode(null), '');
  assert.deepEqual(Ly.sidecarPaths('Nhạc/A B/01. Song.flac'), ['Nhạc/A B/01. Song.lrc', 'Nhạc/A B/01. Song.LRC', 'Nhạc/A B/01. Song.txt', 'Nhạc/A B/01. Song.TXT']); assert.equal(Ly.sidecarPaths('noext')[0], 'noext.lrc');
});
