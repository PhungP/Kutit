const test = require('node:test'), assert = require('node:assert/strict'); const { Library, Playlists, norm, trackId } = require('../src/core/library.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m }; };
const T = (o) => ({ src: 'usb', path: '/m/' + o.title + '.flac', format: 'flac', durationSec: 200, ...o });
function fill(lib) { for (const t of [T({ title: 'Người Tình', artist: 'Thúy Hà', album: 'Vol.2', genre: 'Bolero', track: 1, year: 2020 }), T({ title: 'Đêm Buồn', artist: 'Thúy Hà', album: 'Vol.2', genre: 'Bolero', track: 2, year: 2020 }), T({ title: 'Yesterday', artist: 'The Beatles', album: 'Help!', genre: 'Rock', track: 13, year: 1965 }), T({ title: 'Help!', artist: 'The Beatles', album: 'Help!', genre: 'Rock', track: 1, year: 1965 }), T({ title: 'Mồ côi', artist: 'Khác', album: '', genre: '' })]) lib.upsert(t); return lib; }
test('norm strips Vietnamese diacritics and case', () => { assert.equal(norm('Đình Thúy Hà'), 'dinh thuy ha'); assert.equal(norm('  ĐÊM  '), 'dem'); });
test('trackId is stable and distinguishes sources/paths', () => { assert.equal(trackId('usb', '/a'), trackId('usb', '/a')); assert.notEqual(trackId('usb', '/a'), trackId('usb', '/b')); assert.notEqual(trackId('usb', '/a'), trackId('int', '/a')); });
test('artists/albums/genres are derived correctly, empty tags get a readable name', () => {
  const l = fill(new Library(mem())); assert.deepEqual(l.artists().map(a => [a.name, a.tracks, a.albums]), [['Khác', 1, 1], ['The Beatles', 2, 1], ['Thúy Hà', 2, 1]]);
  const unk = l.upsert(T({ title: 'NoArtist', artist: '', album: '' })); const ua = l.artists().find(a => a.name === 'Không rõ nghệ sĩ'); assert.equal(ua.raw, ''); assert.deepEqual(l.tracksOfArtist(ua.raw).map(t => t.id), [unk.id]); l.tracks.delete(unk.id);
  assert.deepEqual(l.albums().map(a => a.album), ['Help!', 'Không rõ album', 'Vol.2']); assert.deepEqual(l.genres().map(g => [g.name, g.tracks]), [['Bolero', 2], ['Không rõ thể loại', 1], ['Rock', 2]]);
  assert.deepEqual(l.albums('thuy ha').map(a => a.album), ['Vol.2']);
});
test('album tracks sort by disc/track; sort modes; bad mode throws', () => {
  const l = fill(new Library(mem())); const a = l.albums('The Beatles')[0]; assert.deepEqual(l.tracksOfAlbum(a.key).map(t => t.title), ['Help!', 'Yesterday']); assert.deepEqual(l.all('year').map(t => t.year).slice(0, 2), [2020, 2020]); assert.throws(() => l.all('nope'));
});
test('search: accent/case-insensitive, AND of tokens, across fields', () => {
  const l = fill(new Library(mem())); assert.deepEqual(l.search('nguoi tinh').map(t => t.title), ['Người Tình']); assert.deepEqual(l.search('DEM').map(t => t.title), ['Đêm Buồn']); assert.deepEqual(l.search('thuy bolero').length, 2); assert.equal(l.search('thuy rock').length, 0); assert.equal(l.search('   ').length, 0); assert.equal(l.search('beatles', 1).length, 1);
});
test('favorites and recents; unknown ids are ignored', () => {
  const l = fill(new Library(mem())); const [a, b] = l.all(); assert.equal(l.toggleFav(a.id), true); assert.equal(l.isFav(a.id), true); assert.equal(l.toggleFav(a.id), false); assert.equal(l.toggleFav('nope'), false);
  l.played(a.id); l.played(b.id); l.played(a.id); l.played('nope'); assert.deepEqual(l.recents().map(t => t.id), [a.id, b.id]);
  for (let i = 0; i < 60; i++) { const t = l.upsert(T({ title: 'x' + i })); l.played(t.id); } assert.equal(l.recent.length, 50);
});
test('persistence round-trip; corrupt/oversized/storage failures are reported, not thrown', () => {
  const s = mem(); const l = fill(new Library(s)); const f = l.all()[0]; l.toggleFav(f.id); assert.equal(l.save().ok, true); l.saveUser(); const l2 = new Library(s); assert.equal(l2.status, 'ok'); assert.equal(l2.size, 5); assert.equal(l2.isFav(f.id), true);
  const before = s.getItem('g2p.library.v1'); l2.toggleFav(f.id); l2.played(f.id); l2.saveUser(); assert.equal(s.getItem('g2p.library.v1'), before, 'toggling a favorite must not rewrite the index'); assert.deepEqual(new Library(s).recents().map(t => t.id), [f.id]);
  s.setItem('g2p.library.v1', '{oops'); assert.equal(new Library(s).status, 'corrupt-reset'); assert.equal(new Library({ getItem() { throw new Error('x'); }, setItem() {} }).status, 'storage-error');
  const big = new Library(mem()); for (let i = 0; i < 25000; i++) big.upsert(T({ title: 'Song number ' + i, artist: 'Artist ' + (i % 500), album: 'Album ' + (i % 2000), genre: 'g' })); const r = big.save(); console.log('   25000 tracks -> ' + (r.bytes || 0) + ' bytes, ok=' + r.ok + ' reason=' + (r.reason || '-')); assert.ok(r.ok === true || r.reason === 'too-large');
  assert.equal(new Library({ getItem: () => null, setItem() { throw new Error('quota'); } }).save().reason, 'storage');
});
test('removeMissing drops tracks that disappeared from that source only', () => {
  const l = fill(new Library(mem())); const other = l.upsert({ src: 'internal', path: '/z.mp3', title: 'Z' }); const keep = l.all().filter(t => t.src === 'usb').slice(0, 2).map(t => t.id); assert.equal(l.removeMissing('usb', keep), 3); assert.equal(l.size, 3); assert.ok(l.get(other.id));
});
test('playlists: create/rename/delete/add/remove/move, unique names, persistence, missing tracks skipped', () => {
  const s = mem(); const lib = fill(new Library(s)); const p = new Playlists(s); const id = p.create('  Yêu thích  '); assert.throws(() => p.create('yeu thich'), /already used/); assert.throws(() => p.create('  '), /empty/);
  const [a, b, c] = lib.all(); assert.equal(p.add(id, a.id), true); assert.equal(p.add(id, a.id), false); p.add(id, b.id); p.add(id, c.id); p.move(id, 2, 0); assert.deepEqual(p.tracks(id, lib).map(t => t.id), [c.id, a.id, b.id]); assert.throws(() => p.move(id, 0, 9), /bad index/);
  assert.equal(p.remove(id, a.id), true); assert.equal(p.remove(id, 'nope'), false); p.rename(id, 'Bolero'); const p2 = new Playlists(s); assert.deepEqual(p2.list(), [{ id, name: 'Bolero', count: 2 }]);
  lib.tracks.delete(b.id); assert.deepEqual(p2.tracks(id, lib).map(t => t.id), [c.id]); assert.equal(p2.lists[0].ids.length, 2); p2.delete(id); assert.equal(p2.list().length, 0); assert.throws(() => p2.rename('nope', 'x'));
  s.setItem('g2p.playlists.v1', 'bad'); assert.equal(new Playlists(s).status, 'corrupt-reset');
});
test('renameSource re-keys tracks and keeps favorites, recents and playlists pointing at the same songs', () => {
  const s = mem(); const l = fill(new Library(s)); const p = new Playlists(s); const [a0, b0] = l.all(); const a = { id: a0.id, title: a0.title }, b = { id: b0.id, title: b0.title }; l.toggleFav(a.id); l.played(b.id); const id = p.create('X'); p.add(id, a.id); p.add(id, b.id);
  const map = l.renameSource('usb', 'vol:ABC'); p.remapIds(map); assert.equal(l.size, 5); assert.ok(l.all().every(t => t.src === 'vol:ABC' && l.get(t.id) === t)); assert.equal(l.get(a.id), null);
  const a2 = l.all().find(t => t.title === a.title), b2 = l.all().find(t => t.title === b.title); assert.ok(l.isFav(a2.id)); assert.deepEqual(l.recents().map(t => t.id), [b2.id]); assert.deepEqual(p.tracks(id, l).map(t => t.title).sort(), [a.title, b.title].sort());
  assert.equal(l.removeMissing('vol:ABC', []), 5);
});

const U = (o) => ({ src: 'usb:A', format: 'flac', durationSec: 100, ...o });
function mk() { const lib = new Library(mem()); [U({ path: 'Rock/Band/One/a.flac', title: 'Alpha', artist: 'Band', album: 'One', mtime: 5, picture: { mime: 'image/jpeg', start: 10, length: 99 } }), U({ path: 'Rock/Band/One/b.flac', title: 'Beta', artist: 'Band', album: 'One', mtime: 9 }), U({ path: 'Rock/Band/Two/c.dsf', format: 'dsf', title: 'Gamma', artist: 'Band', album: 'Two', mtime: 1, year: 2001 }), U({ path: 'top.mp3', format: 'mp3', title: 'Top', artist: 'Solo', album: 'Single', mtime: 20, year: 1999 }), U({ src: 'usb:B', path: 'x/y.flac', title: 'Other', artist: 'Zed', album: 'Z', mtime: 2 })].forEach(t => lib.upsert(t)); return lib; }
test('search ranks title-start > word-start > contains > artist > album, and is accent-insensitive', () => {
  const lib = new Library(mem()); [U({ path: 'a', title: 'The Moon', artist: 'X', album: 'Y' }), U({ path: 'b', title: 'Moonlight', artist: 'X', album: 'Y' }), U({ path: 'c', title: 'Blue', artist: 'Moon Band', album: 'Y' }), U({ path: 'd', title: 'Gold', artist: 'X', album: 'Moon Album' }), U({ path: 'e', title: 'Honeymoon', artist: 'X', album: 'Y' }), U({ path: 'f', title: 'Đình', artist: 'X', album: 'Y' })].forEach(t => lib.upsert(t));
  assert.deepEqual(lib.search('moon').map(t => t.title), ['Moonlight', 'The Moon', 'Honeymoon', 'Blue', 'Gold']); assert.deepEqual(lib.search('dinh').map(t => t.title), ['Đình']); assert.deepEqual(lib.search('moon band').map(t => t.title), ['Blue']); assert.equal(lib.search('moon', 2).length, 2);
});
test('folderChildren: sources, then sub-folders with recursive counts and tracks directly inside; tracksUnder is recursive', () => {
  const lib = mk(); assert.deepEqual(lib.folderChildren().dirs.map(d => [d.name, d.tracks]), [['usb:A', 4], ['usb:B', 1]]);
  let r = lib.folderChildren('usb:A', ''); assert.deepEqual(r.dirs.map(d => [d.name, d.tracks, d.path]), [['Rock', 3, 'Rock']]); assert.deepEqual(r.tracks.map(t => t.title), ['Top']);
  r = lib.folderChildren('usb:A', 'Rock/Band'); assert.deepEqual(r.dirs.map(d => [d.name, d.tracks]), [['One', 2], ['Two', 1]]); assert.equal(r.tracks.length, 0);
  assert.deepEqual(lib.folderChildren('usb:A', 'Rock/Band/One').tracks.map(t => t.title), ['Alpha', 'Beta']); assert.equal(lib.tracksUnder('usb:A', 'Rock').length, 3); assert.equal(lib.folderChildren('usb:A', 'Rock/Ban').dirs.length, 0);   // prefix must match whole folder names
});
test('albums: predicate filter, cover track, newest-added; sortAlbums modes; formats merges DSF/DFF', () => {
  const lib = mk(); const all = lib.albums(); assert.equal(all.find(a => a.album === 'One').cover.title, 'Alpha'); assert.equal(all.find(a => a.album === 'Two').cover, null);
  assert.deepEqual(lib.albums(undefined, t => t.fmt === 'dsf').map(a => a.album), ['Two']);
  assert.deepEqual(lib.sortAlbums(all, 'added').map(a => a.album), ['Single', 'One', 'Z', 'Two']); assert.deepEqual(lib.sortAlbums(all, 'year').slice(0, 2).map(a => a.album), ['Two', 'Single']); assert.throws(() => lib.sortAlbums(all, 'x'));
  assert.deepEqual(lib.formats(), [{ name: 'DSD', tracks: 1 }, { name: 'FLAC', tracks: 3 }, { name: 'MP3', tracks: 1 }]); assert.deepEqual(lib.sort(lib.all(), 'added').map(t => t.title).slice(0, 2), ['Top', 'Beta']);
});

test('history: play count, last played, listening time; persists; cleared on request; follows renamed sources; top lists', () => {
  const st = mem(); const lib = new Library(st); let now = 1000; lib.now = () => now; const a = lib.upsert(T({ title: 'A', artist: 'AA', path: '/a' })), b = lib.upsert(T({ title: 'B', artist: 'BB', path: '/b' })), c = lib.upsert(T({ title: 'C', artist: 'AA', path: '/c' }));
  lib.played(a.id); now = 2000; lib.played(a.id); lib.played(b.id); lib.listened(a.id, 1500); lib.listened(a.id, 500); lib.listened('nope', 99); lib.listened(b.id, -5);
  assert.deepEqual(lib.playInfo(a.id), { n: 2, last: 2000, ms: 2000 }); assert.deepEqual(lib.playInfo(c.id), { n: 0, last: 0, ms: 0 }); assert.deepEqual(lib.top().map(t => t.title), ['A', 'B']); assert.deepEqual(lib.top(10, 2).map(t => t.title), ['A']); assert.equal(lib.listeningMs(), 2000);
  assert.deepEqual(lib.topArtists().map(x => [x.name, x.plays]), [['AA', 2], ['BB', 1]]); lib.save(); lib.saveUser(); const lib2 = new Library(st); assert.deepEqual(lib2.playInfo(a.id), { n: 2, last: 2000, ms: 2000 }); assert.deepEqual(lib2.recent, [b.id, a.id]);
  const aid = a.id, map = lib.renameSource('usb', 'usb2'); assert.equal(lib.playInfo(map[aid]).n, 2); assert.equal(lib.removeMissing('usb2', [map[aid]]), 2); assert.equal(Object.keys(lib.plays).length, 1);
  lib.clearHistory(); assert.deepEqual(lib.recent, []); assert.equal(lib.listeningMs(), 0);
  const old = new Library(mem()); old.s.setItem('g2p.library.user.v1', JSON.stringify({ version: 1, favs: ['x'], recent: ['y'] })); assert.deepEqual(new Library(old.s).plays, {});   // data written before history existed still loads
});
test('playlists: duplicate, addMany, moveTrack by id (works with tracks missing from the library)', () => {
  const pl = new Playlists(mem()); const id = pl.create('Mix'); assert.equal(pl.addMany(id, ['a', 'b', 'c', 'a']), 3); const d = pl.duplicate(id); assert.equal(pl.list().find(x => x.id === d).name, 'Mix (bản sao)'); assert.equal(pl.duplicate(id) !== d, true); assert.ok(pl.list().some(x => x.name === 'Mix (bản sao 2)'));
  pl.lists.find(x => x.id === d).ids; pl.add(d, 'z'); assert.equal(pl.moveTrack(d, 'z', 0), true); assert.deepEqual(pl._find(d).ids, ['z', 'a', 'b', 'c']); assert.equal(pl.moveTrack(d, 'z', 99), true); assert.deepEqual(pl._find(d).ids, ['a', 'b', 'c', 'z']); assert.equal(pl.moveTrack(d, 'nope', 0), false); assert.deepEqual(pl._find(id).ids, ['a', 'b', 'c']);
});

test('compact storage: round-trips every field (defaults, relative network URLs, art relative to url), old uncompacted data still loads, and the index is much smaller', () => {
  const st = mem(), lib = new Library(st); const ts = [];
  for (let i = 0; i < 50; i++) ts.push(lib.upsert({ src: 'dlna:x', path: 'Dir ' + (i % 5) + '/#0$folders$f' + i, name: 'n', size: 1000 + i, mtime: 1700000000000, format: 'flac', title: 'T' + i, artist: i % 2 ? 'A' : '', album: 'Al' + (i % 7), genre: '', track: i % 3, year: 0, durationSec: 100 + i, sampleRate: 44100, bits: 16, channels: 2, bitrateKbps: 0, url: 'http://192.168.1.17:9790/minimserver/*/music/Dir*20' + (i % 5) + '/' + i + '.flac', art: i % 4 ? 'http://192.168.1.17:9790/minimserver/*/music/Dir*20' + (i % 5) + '/' + i + '.flac/$!picture-' + i + '.jpg' : 'http://192.168.1.17:9790/art/' + i + '.jpg', mime: 'audio/x-flac' }));
  lib.upsert({ src: 'vol:ABC', path: 'a/b.mp3', name: 'b', size: 5, mtime: 7, format: 'mp3', title: 'Local', artist: 'L', album: 'M', durationSec: 60, picture: { mime: 'image/jpeg', start: 10, length: 99 } });
  const before = new Map([...lib.tracks].map(([k, v]) => [k, JSON.parse(JSON.stringify(v))])); const r = lib.save(); assert.equal(r.ok, true); const lib2 = new Library(st); assert.equal(lib2.size, 51);
  for (const [id, t] of before) assert.deepEqual(lib2.get(id), t, id);   // every field, including defaults, urls and art
  const naive = JSON.stringify({ version: 1, tracks: [...before.values()] }).length; assert.ok(r.bytes < naive * 0.7, 'compact ' + r.bytes + ' vs naive ' + naive);
  const old = mem(); old.setItem('g2p.library.v1', JSON.stringify({ version: 1, tracks: [...before.values()] })); const lib3 = new Library(old); for (const [id, t] of before) assert.deepEqual(lib3.get(id), t, 'legacy ' + id);
  assert.deepEqual(lib2.sort(lib2.all(), 'album').length, 51); assert.ok(lib2.get([...before.keys()][0]).disc === 0 && lib2.get([...before.keys()][0]).pic === null);   // defaults are back, so sorting arithmetic keeps working
});

test('smart lists: computed from the index and history; hi-res and DSD rules; never-played; random is seeded and bounded; unknown id throws', () => {
  const lib = new Library(mem()); let n = 0; lib.rng = () => ((n = (n * 7 + 3) % 11) / 11);
  const mk = (i, o) => lib.upsert(U({ path: 'p' + i, title: 'T' + i, artist: 'A' + (i % 3), album: 'Al' + (i % 2), mtime: i * 10, ...o }));
  const a = mk(1, { format: 'flac', bitsPerSample: 0, bits: 16, sampleRate: 44100 }), b = mk(2, { format: 'flac', bits: 24, sampleRate: 96000 }), c = mk(3, { format: 'mp3', bits: 0, sampleRate: 44100 }), d = mk(4, { format: 'dsf', bits: 1, sampleRate: 2822400 }), e = mk(5, { format: 'flac', bits: 24, sampleRate: 44100 });
  const ids = l => lib.smartList(l).map(t => t.title);
  assert.deepEqual(ids('added'), ['T5', 'T4', 'T3', 'T2', 'T1']); assert.deepEqual(ids('flac').sort(), ['T1', 'T2', 'T5']); assert.deepEqual(ids('hires').sort(), ['T2', 'T4', 'T5']); assert.deepEqual(ids('dsd'), ['T4']);
  assert.equal(ids('unplayed').length, 5); lib.played(b.id); lib.played(b.id); lib.played(a.id); assert.deepEqual(ids('top'), ['T2', 'T1']); assert.deepEqual(ids('unplayed').sort(), ['T3', 'T4', 'T5']);
  const r1 = ids('random'); assert.equal(r1.length, 5); assert.equal(new Set(r1).size, 5); for (let i = 0; i < 80; i++) mk(100 + i, {}); assert.equal(lib.smartList('random').length, 50); assert.throws(() => lib.smartList('nope'));
  assert.deepEqual(require('../src/core/library.js').SMART.map(x => x.id), ['added', 'top', 'unplayed', 'flac', 'hires', 'dsd', 'random']);
});
test('habits: listening time per local day (today, last 7 days, total), pruned to 90 days, persisted, cleared with the history; top albums', () => {
  const st = mem(), lib = new Library(st); const day = 86400000; let now = new Date(2026, 10, 29, 12, 0, 0).getTime(); lib.now = () => now;
  const a = lib.upsert(U({ path: 'a', title: 'A', artist: 'X', album: 'Al1' })), b = lib.upsert(U({ path: 'b', title: 'B', artist: 'Y', album: 'Al2' }));
  lib.played(a.id); lib.listened(a.id, 600000); now -= 2 * day; lib.played(b.id); lib.played(b.id); lib.listened(b.id, 300000); now -= 3 * day; lib.listened(a.id, 120000); now -= 10 * day; lib.listened(b.id, 60000); now = new Date(2026, 10, 29, 12, 0, 0).getTime();
  const h = lib.habits(); assert.equal(h.todayMs, 600000); assert.equal(h.weekMs, 600000 + 300000 + 120000); assert.equal(h.totalMs, 600000 + 300000 + 120000 + 60000); assert.equal(h.week.length, 7); assert.equal(h.week[6].d, '2026-11-29'); assert.equal(h.week[4].d, '2026-11-27'); assert.equal(h.week[4].ms, 300000);
  assert.deepEqual(lib.topAlbums().map(x => [x.album, x.plays]), [['Al2', 2], ['Al1', 1]]);
  lib.save(); lib.saveUser(); const lib2 = new Library(st); lib2.now = lib.now; assert.equal(lib2.habits().weekMs, 1020000);
  for (let i = 1; i <= 120; i++) { now = new Date(2026, 0, 1).getTime() + i * day; lib.listened(a.id, 1000); } assert.ok(Object.keys(lib.days).length <= 90);
  lib.clearHistory(); assert.deepEqual(lib.days, {}); assert.equal(lib.habits().weekMs, 0);
  const old = mem(); old.setItem('g2p.library.v1', JSON.stringify({ version: 1, tracks: [] })); old.setItem('g2p.library.user.v1', JSON.stringify({ version: 1, favs: [], recent: [], plays: {} })); assert.deepEqual(new Library(old).days, {});   // data written before habits existed still loads
});
test('hide tracks and folders: filtered from every view, survive save/load and a rescan, reversible, renameSource follows', () => {
  const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; }; const st = mem(); const L = new Library(st);
  const add = (src, path, title) => L.upsert({ src, path, name: path.split('/').pop(), title, artist: 'A', album: path.split('/')[0], format: 'flac', size: 1 });
  const a = add('cloud:x', 'Shared/Bad/1.flac', 'one'), b = add('cloud:x', 'Shared/Bad/Sub/2.flac', 'two'), c = add('cloud:x', 'Shared/Good/3.flac', 'three'), d = add('cloud:x', 'Mine/4.flac', 'four');
  assert.equal(L.all().length, 4); assert.equal(L.hideFolder('cloud:x', 'Shared/Bad/'), true); assert.equal(L.hideFolder('cloud:x', 'Shared/Bad'), false); assert.deepEqual(L.all().map(t => t.title).sort(), ['four', 'three']);
  assert.equal(L.hideTrack(c.id), true); assert.equal(L.hideTrack(c.id), false); assert.equal(L.hideTrack('nope'), false); assert.deepEqual(L.all().map(t => t.title), ['four']); assert.equal(L.search('one').length, 0); assert.equal(L.tracksUnder('cloud:x', 'Shared').length, 0);
  assert.equal(L.size, 4, 'index still holds everything'); const hi = L.hiddenItems(); assert.deepEqual([hi.tracks.map(t => t.title), hi.folders.map(f => [f.dir, f.tracks])], [['three'], [['Shared/Bad', 2]]]);
  L.save(); L.saveUser(); const L2 = new Library(st); L2.load(); assert.deepEqual(L2.all().map(t => t.title), ['four']);
  add('cloud:x', 'Shared/Bad/1.flac', 'one'); assert.deepEqual(L.all().map(t => t.title), ['four'], 'a rescan does not unhide');
  assert.equal(L.unhideTrack(c.id), true); assert.equal(L.unhideFolder('cloud:x', 'Shared/Bad'), true); assert.equal(L.all().length, 4); L.hideFolder('cloud:x', 'Mine'); L.hideTrack(a.id); assert.equal(L.unhideAll(), 2); assert.equal(L.all().length, 4);
  L.hideFolder('cloud:x', 'Mine'); L.renameSource('cloud:x', 'cloud:y'); assert.deepEqual(L.hideF, [['cloud:y', 'Mine']]); assert.equal(L.all().length, 3);
});

test('lazy cloud browsing: bare records show only in folder views, listing replaces vanished files', () => {
  const st = mem(), L = new Library(st);
  L.upsert({ src: 'usb:a', path: 'x/Real.flac', title: 'Real', album: 'Al', artist: 'Ar' });
  L.upsertLazy({ src: 'cloud:1', path: 'Music/one.flac', name: 'one.flac', title: 'one', format: 'flac', size: 5, ref: 'r1' });
  L.upsertLazy({ src: 'cloud:1', path: 'Music/two.flac', name: 'two.flac', title: 'two', format: 'flac', size: 6, ref: 'r2' });
  L.setLazyDirs('cloud:1', 'Music', ['Sub'], L.tracksUnder('cloud:1', 'Music').map(t => t.id));
  assert.equal(L.all().length, 1, 'songs/albums/artists ignore lazy records');
  assert.equal(L.albums().length, 1);
  const R = L.folderChildren('cloud:1', 'Music');
  assert.deepEqual(R.dirs.map(d => d.name), ['Sub']); assert.equal(R.tracks.length, 2);
  assert.deepEqual(L.folderChildren(undefined, '', undefined, ['cloud:1', 'cloud:2']).dirs.map(d => d.name).sort(), ['cloud:1', 'cloud:2', 'usb:a']);
  const keep = L.tracksUnder('cloud:1', 'Music')[0].id; L.setLazyDirs('cloud:1', 'Music', [], [keep]);
  assert.equal(L.tracksUnder('cloud:1', 'Music').length, 1, 'a file that vanished from the listing is dropped');
  L.upsert({ src: 'cloud:1', path: 'Music/one.flac', title: 'Tagged', album: 'Z', size: 5 }); const again = L.upsertLazy({ src: 'cloud:1', path: 'Music/one.flac', name: 'one.flac', title: 'one', size: 5 });
  assert.equal(again.title, 'Tagged', 'a scanned (tagged) record is not overwritten by a listing');
  L.save(); const L2 = new Library(st); assert.equal(L2.all().length, 2); assert.ok(L2.tracksUnder('cloud:1', 'Music').length === 1);
});

test('lazy folders: a picture file in a sub-folder gives its tile a cover; the file\'s own picture wins; the user can hide it', () => {
  const L = new Library(mem());
  L.upsertLazy({ src: 'cloud:1', path: 'M/A/x.flac', name: 'x.flac', title: 'x', size: 1, ref: 'r' });
  L.setLazyDirs('cloud:1', 'M', ['A', 'B'], []); L.setLazyDirs('cloud:1', 'M/A', [], [L.tracksUnder('cloud:1', 'M/A')[0].id], { ref: 'img1', size: 500 });
  const d = L.folderChildren('cloud:1', 'M').dirs, a = d.find(x => x.name === 'A'), b = d.find(x => x.name === 'B');
  assert.ok(a.cover && (a.cover.fart || a.cover.lz)); assert.equal(b.cover, null);
  assert.equal(L.folderChildren('cloud:1', 'M', () => false).dirs.find(x => x.name === 'A').cover, null, 'user chose "no cover"');
  assert.deepEqual(L.lazyArtOf('cloud:1', 'M/A'), { ref: 'img1', size: 500 });
  L.upsert({ src: 'cloud:1', path: 'M/B/y.flac', title: 'y', picture: { mime: 'image/jpeg', start: 1, length: 99 }, size: 2 }); L.setLazyDirs('cloud:1', 'M', ['A', 'B'], []);
  assert.ok(L.folderChildren('cloud:1', 'M').dirs.find(x => x.name === 'B').cover.pic, 'embedded picture is used for the tile');
});
