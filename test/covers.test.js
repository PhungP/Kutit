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
test('a cover the user picked shows on library tiles (folder, source, album) even when no file carries a picture; the Library tab cache and stacked folder views notice cover changes', () => {
  const CV = require('../src/core/covers.js'), lib = mk(), m = new Map(), cv = new CV.Covers({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) });
  for (const [p, al] of [['Music/Rock/1.flac', 'AL1'], ['Music/Rock/2.flac', 'AL1'], ['Music/Jazz/3.flac', 'AL2']]) lib.upsert({ src: 'vol:u', path: p, name: p, album: al, artist: 'A', format: 'flac' });
  const has = t => { const o = cv.get(t); return !!o && o !== 'none'; };
  assert.equal(lib.folderChildren('vol:u', 'Music', has).dirs.find(d => d.name === 'Rock').cover, null, 'no cover picked yet');
  const t1 = lib.get([...lib.tracks.keys()][0]); cv.set('dir', t1, 'https://is1-ssl.mzstatic.com/x/600x600bb.jpg');   // "whole folder of this song" -> d:vol:u:Music/Rock
  const dirs = Object.fromEntries(lib.folderChildren('vol:u', 'Music', has).dirs.map(d => [d.name, d])); assert.ok(dirs.Rock.cover && cv.get(dirs.Rock.cover)); assert.equal(dirs.Jazz.cover, null, 'other folders are untouched');
  assert.ok(lib.folderChildren(undefined, '', has).dirs[0].cover, 'the source tile can use it too');
  cv.set('album', lib.get([...lib.tracks.keys()][2]), 'https://is1-ssl.mzstatic.com/y/600x600bb.jpg'); const al = Object.fromEntries(lib.albums(undefined, undefined, has).map(a => [a.album, a])); assert.ok(al.AL2.cover && cv.get(al.AL2.cover)); assert.ok(al.AL1.cover, 'AL1 tracks sit in the picked folder');
  assert.equal(lib.albums().find(a => a.album === 'AL2').cover, null, 'without has() nothing changes (old behaviour)');
  const fs = require('node:fs'), path = require('node:path'), u = fs.readFileSync(path.join(__dirname, '..', 'app', 'libui.js'), 'utf8');
  assert.match(u, /\(c\.covers \? c\.covers\.rev : 0\);/); assert.match(u, /v\._cr !== \(c\.covers \? c\.covers\.rev : 0\)/); assert.match(u, /folderChildren\(src, dir, t => c\.hasCover\(t\)\)/); assert.match(u, /L\.albums\(undefined, pred, t => c\.hasCover\(t\)\)/);
});
