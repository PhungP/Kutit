const test = require('node:test'), assert = require('node:assert/strict'); const LB = require('../src/core/library.js');
const mk = () => { const m = new Map(); const lib = new LB.Library({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }); return lib; };
test('album cover comes from a DLNA art URL too (not only embedded pictures); albums without any art have none', () => {
  const lib = mk(); lib.upsert({ src: 'dlna:a', path: 'X/1', name: 'one', album: 'AL1', artist: 'A', url: 'http://h/1.flac', art: 'http://h/art1.jpg', mime: 'audio/flac', format: 'flac' }); lib.upsert({ src: 'dlna:a', path: 'X/2', name: 'two', album: 'AL2', artist: 'A', url: 'http://h/2.flac', art: '', mime: 'audio/flac', format: 'flac' });
  lib.upsert({ src: 'vol:u', path: 'M/3.flac', name: 'three', album: 'AL3', artist: 'B', format: 'flac', picture: { start: 10, length: 99 } });
  const al = Object.fromEntries(lib.albums().map(a => [a.album, a])); assert.equal(al.AL1.cover.art, 'http://h/art1.jpg'); assert.equal(al.AL2.cover, null); assert.ok(al.AL3.cover.pic && al.AL3.pic);
});
test('folder covers: each sub-folder and each source gets the first track that has a picture or art URL', () => {
  const lib = mk(); lib.upsert({ src: 'dlna:a', path: 'Rock/Band/1', name: 'one', url: 'http://h/1.flac', art: 'http://h/a.jpg', format: 'flac' }); lib.upsert({ src: 'dlna:a', path: 'Rock/Band/2', name: 'two', url: 'http://h/2.flac', format: 'flac' }); lib.upsert({ src: 'dlna:a', path: 'Jazz/9', name: 'nine', url: 'http://h/9.flac', format: 'flac' });
  const top = lib.folderChildren(); assert.equal(top.dirs[0].cover.art, 'http://h/a.jpg'); const d = Object.fromEntries(lib.folderChildren('dlna:a', '').dirs.map(x => [x.name, x])); assert.equal(d.Rock.cover.art, 'http://h/a.jpg'); assert.equal(d.Jazz.cover, null); assert.equal(lib.folderChildren('dlna:a', 'Rock').dirs[0].cover.art, 'http://h/a.jpg');
});
