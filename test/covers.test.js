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
  const has = t => { const o = cv.get(t); return o === null || o === undefined ? undefined : o !== 'none'; };   // tri-state, as Controller.coverState
  assert.equal(lib.folderChildren('vol:u', 'Music', has).dirs.find(d => d.name === 'Rock').cover, null, 'no cover picked yet');
  const t1 = lib.get([...lib.tracks.keys()][0]); cv.set('dir', t1, 'https://is1-ssl.mzstatic.com/x/600x600bb.jpg');   // "whole folder of this song" -> d:vol:u:Music/Rock
  const dirs = Object.fromEntries(lib.folderChildren('vol:u', 'Music', has).dirs.map(d => [d.name, d])); assert.ok(dirs.Rock.cover && cv.get(dirs.Rock.cover)); assert.equal(dirs.Jazz.cover, null, 'other folders are untouched');
  assert.ok(lib.folderChildren(undefined, '', has).dirs[0].cover, 'the source tile can use it too');
  cv.set('album', lib.get([...lib.tracks.keys()][2]), 'https://is1-ssl.mzstatic.com/y/600x600bb.jpg'); const al = Object.fromEntries(lib.albums(undefined, undefined, has).map(a => [a.album, a])); assert.ok(al.AL2.cover && cv.get(al.AL2.cover)); assert.ok(al.AL1.cover, 'AL1 tracks sit in the picked folder');
  assert.equal(lib.albums().find(a => a.album === 'AL2').cover, null, 'without has() nothing changes (old behaviour)');
  const fs = require('node:fs'), path = require('node:path'), u = fs.readFileSync(path.join(__dirname, '..', 'app', 'libui.js'), 'utf8');
  assert.match(u, /\(c\.covers \? c\.covers\.rev : 0\);/); assert.match(u, /v\._cr !== \(c\.covers \? c\.covers\.rev : 0\)/); assert.match(u, /folderChildren\(src, dir, t => c\.coverState\(t\)\)/); assert.match(u, /L\.albums\(undefined, pred, t => c\.coverState\(t\)\)/); assert.ok(!/hasCover/.test(u));
});

test('AUDIT C1: a track whose cover the user hid ("none") is skipped when an album/folder tile picks its cover track; all hidden -> no cover (blank placeholder is the honest result)', () => {
  const CV = require('../src/core/covers.js'), lib = mk(), m = new Map(), cv = new CV.Covers({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) });
  for (const p of ['A/p1.flac', 'A/p2.flac']) lib.upsert({ src: 'vol:u', path: p, name: p, album: 'AL', artist: 'X', format: 'flac', picture: { start: 1, length: 9 } });
  const tr = [...lib.tracks.values()].sort((a, b) => (a.path < b.path ? -1 : 1)), st = t => { const o = cv.get(t); return o === null || o === undefined ? undefined : o !== 'none'; };
  cv.set('track', tr[0], 'none');
  assert.equal(lib.albums(undefined, undefined, st)[0].cover.path, 'A/p2.flac', 'album tile skips the hidden first track'); assert.equal(lib.folderChildren('vol:u', '', st).dirs[0].cover.path, 'A/p2.flac', 'folder tile too'); assert.equal(lib.folderChildren(undefined, '', st).dirs[0].cover.path, 'A/p2.flac', 'source tile too');
  assert.equal(lib.albums()[0].cover.path, 'A/p1.flac', 'without the predicate nothing changes (old behaviour)');
  cv.set('track', tr[1], 'none'); assert.equal(lib.albums(undefined, undefined, st)[0].cover, null); assert.equal(lib.folderChildren('vol:u', '', st).dirs[0].cover, null);
  cv.clear(tr[0]); assert.equal(lib.albums(undefined, undefined, st)[0].cover.path, 'A/p1.flac', 'clearing the hide brings the first track back');
});
test('AUDIT C2/C3: a failed save is reported to the user (set() returns false) and "remove cover" names the scope it removed', () => {
  const CV = require('../src/core/covers.js'), lib = mk(), bad = new CV.Covers({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  lib.upsert({ src: 'vol:u', path: 'A/p1.flac', name: 'p1', album: 'AL', artist: 'X', format: 'flac' }); const t = [...lib.tracks.values()][0];
  assert.equal(bad.set('track', t, 'https://is1-ssl.mzstatic.com/x/600x600bb.jpg'), false);
  const fs = require('node:fs'), path = require('node:path'), m = fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8');
  assert.match(m, /const ok = c\.setCover\(scope, t, x\.full\); c\.toast\(ok === false \? 'Đã đặt ảnh bìa nhưng chưa lưu được/); assert.match(m, /const ok = c\.setCover\('track', t, 'none'\); c\.toast\(ok === false/);
  assert.match(m, /const sc = c\.clearCover\(t\); c\.toast\(sc === 'album' \? 'Đã bỏ ảnh bìa đã chọn cho cả album' : sc === 'dir' \? 'Đã bỏ ảnh bìa đã chọn cho cả thư mục'/);
  const lib2 = mk(), m2 = new Map(), cv = new CV.Covers({ getItem: k => (m2.get(k) || null), setItem: (k, v) => m2.set(k, v) }); lib2.upsert({ src: 'vol:u', path: 'A/p1.flac', name: 'p1', album: 'AL', artist: 'X', format: 'flac' }); const t2 = [...lib2.tracks.values()][0];
  cv.set('album', t2, 'https://is1-ssl.mzstatic.com/a/600x600bb.jpg'); assert.equal(cv.clear(t2), 'album', 'clear() reports which scope it removed');
});
