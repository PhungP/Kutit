const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'); const { scan } = require('../src/core/scanner.js'); const { Library } = require('../src/core/library.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
const REAL_FLAC = __dirname + '/../server/track.flac', REAL_MP3 = __dirname + '/../playtest/track.mp3';
// fake file system: tree = { name: Buffer | tree | Error }
function fakeFs(tree, log = []) {
  const walk = p => { let n = tree; for (const s of p.split('/').filter(Boolean)) { n = n[s]; if (n === undefined) throw new Error('ENOENT ' + p); } return n; };
  return { log, async list(p) { const n = walk(p); if (n instanceof Error) throw n; return Object.entries(n).map(([name, v]) => ({ name, isDir: !(v instanceof Buffer) && !(v instanceof Error && false), size: v instanceof Buffer ? v.length : 0, mtime: 1000 })).map(e => (tree && walk(p)[e.name] instanceof Error ? { ...e, isDir: true } : e)); },
    async open(p) { log.push(p); const b = walk(p); if (!(b instanceof Buffer)) throw new Error('not a file'); return { size: b.length, read: async (o, n) => new Uint8Array(b.subarray(o, o + n)), close() { log.push('close:' + p); } }; } };
}
const flac = (title, artist, album, n) => { const t = [`TITLE=${title}`, `ARTIST=${artist}`, `ALBUM=${album}`, `TRACKNUMBER=${n}`]; const si = Buffer.alloc(34); const v = (44100n << 44n) | (1n << 41n) | (15n << 36n) | 441000n; si.writeUInt32BE(Number((v >> 32n) & 0xffffffffn), 10); si.writeUInt32BE(Number(v & 0xffffffffn), 14);
  const vendor = Buffer.from('t'); const cs = t.map(x => Buffer.from(x)); const vc = Buffer.concat([Buffer.from([1, 0, 0, 0]), vendor, Buffer.from([cs.length, 0, 0, 0]), ...cs.map(c => Buffer.concat([Buffer.from([c.length, 0, 0, 0]), c]))]);
  const h = (ty, b, last) => Buffer.concat([Buffer.from([(last ? 0x80 : 0) | ty, 0, b.length >> 8, b.length & 255]), b]); return Buffer.concat([Buffer.from('fLaC'), h(0, si, false), h(4, vc, true), Buffer.alloc(3000, 1)]); };
test('scans nested folders, reads tags, ignores non-audio/hidden/system entries, one bad folder does not abort', async () => {
  const bad = new Error('EACCES'); const tree = { Thuy: { 'a.flac': flac('Người Tình', 'Thúy Hà', 'Vol.2', 1), 'b.FLAC': flac('Đêm Buồn', 'Thúy Hà', 'Vol.2', 2), 'cover.jpg': Buffer.alloc(10), '._junk.mp3': Buffer.alloc(10) }, Rock: { 'c.flac': flac('Help!', 'The Beatles', 'Help!', 1) }, '$RECYCLE.BIN': { 'x.flac': flac('no', 'no', 'no', 1) }, '.hidden': { 'y.flac': flac('no', 'no', 'no', 1) }, Locked: bad, 'notes.txt': Buffer.from('x') };
  const lib = new Library(mem()); const f = fakeFs(tree); const s = await scan({ fs: f, src: 'usb', library: lib });
  assert.equal(lib.size, 3); assert.equal(s.added, 3); assert.equal(s.errors.length, 1); assert.match(s.errors[0], /Locked.*EACCES/); assert.deepEqual(lib.artists().map(a => a.name), ['The Beatles', 'Thúy Hà']);
  assert.equal(f.log.filter(x => x.startsWith('close:')).length, 3, 'every opened file is closed');
});
test('rescan: unchanged files are not re-read; removed files disappear; changed files update', async () => {
  const tree = { 'a.flac': flac('A', 'X', 'Y', 1), 'b.flac': flac('B', 'X', 'Y', 2) }; const lib = new Library(mem()); await scan({ fs: fakeFs(tree), src: 'usb', library: lib }); const f2 = fakeFs(tree); const s2 = await scan({ fs: f2, src: 'usb', library: lib });
  assert.deepEqual([s2.skipped, s2.added, f2.log.length], [2, 0, 0]); delete tree['b.flac']; const s3 = await scan({ fs: fakeFs(tree), src: 'usb', library: lib }); assert.equal(s3.removed, 1); assert.equal(lib.size, 1);
});
test('cancel stops early and keeps what was found; an incomplete scan never deletes tracks', async () => {
  const tree = {}; for (let i = 0; i < 30; i++) tree['t' + String(i).padStart(2, '0') + '.flac'] = flac('T' + i, 'A', 'B', i); const lib = new Library(mem()); await scan({ fs: fakeFs(tree), src: 'usb', library: lib }); assert.equal(lib.size, 30);
  let n = 0; const s = await scan({ fs: fakeFs({ ...tree, 'extra.flac': flac('E', 'A', 'B', 99) }), src: 'usb', library: new Library(mem()), shouldCancel: () => ++n > 5 }); assert.equal(s.cancelled, true); assert.ok(s.tracks < 31);
  const s2 = await scan({ fs: fakeFs({ 't00.flac': tree['t00.flac'] }), src: 'usb', library: lib, limits: { maxFiles: 0 } }); assert.equal(s2.limited, 'files'); assert.equal(lib.size, 30, 'limited scan must not remove tracks');
});
test('depth and file limits are enforced', async () => {
  let t = { 'deep.flac': flac('D', 'A', 'B', 1) }; for (let i = 0; i < 20; i++) t = { d: t }; const lib = new Library(mem()); const s = await scan({ fs: fakeFs(t), src: 's', library: lib, limits: { maxDepth: 3 } }); assert.equal(lib.size, 0); assert.equal(s.limited, '');
});
test('unreadable/corrupt audio does not abort: falls back to the file name', async () => {
  const lib = new Library(mem()); const s = await scan({ fs: fakeFs({ 'Bài lạ.flac': Buffer.from('garbage'), 'ok.flac': flac('OK', 'A', 'B', 1) }), src: 's', library: lib }); assert.equal(lib.size, 2); assert.ok(lib.all().some(t => t.title === 'Bài lạ'));
});
test('real files from disk: MP3 + FLAC scanned with correct stream info', { skip: !(fs.existsSync(REAL_FLAC) && fs.existsSync(REAL_MP3)) }, async () => {
  const tree = { 'x.flac': fs.readFileSync(REAL_FLAC), 'y.mp3': fs.readFileSync(REAL_MP3) }; const lib = new Library(mem()); await scan({ fs: fakeFs(tree), src: 'real', library: lib }); const t = lib.all();
  assert.equal(t.length, 2); const fl = t.find(x => x.fmt === 'flac'), m = t.find(x => x.fmt === 'mp3'); assert.deepEqual([fl.sr, fl.bits, fl.dur], [44100, 16, 332]); assert.deepEqual([m.sr, m.dur], [44100, 177]); assert.equal(fl.title, 'Người Tình');
});

test('data safety: an unreadable folder, an unreadable file or an empty result never deletes existing tracks', async () => {
  const tree = { A: { 'a.flac': flac('A', 'X', 'Y', 1) }, B: { 'b.flac': flac('B', 'X', 'Y', 2) } }; const lib = new Library(mem()); await scan({ fs: fakeFs(tree), src: 'usb', library: lib }); assert.equal(lib.size, 2);
  const s1 = await scan({ fs: fakeFs({ A: tree.A, B: new Error('EIO') }), src: 'usb', library: lib }); assert.equal(s1.unreadable, 1); assert.equal(lib.size, 2, 'folder B could not be listed: its tracks are kept'); assert.match(s1.kept, /could not be read/); assert.equal(s1.removed, undefined);
  const s2 = await scan({ fs: fakeFs({}), src: 'usb', library: lib }); assert.equal(lib.size, 2, 'nothing found for a source that had tracks: kept'); assert.match(s2.kept, /found nothing/);
  const s3 = await scan({ fs: fakeFs({ A: tree.A }), src: 'usb', library: lib }); assert.equal(s3.removed, 1); assert.equal(lib.size, 1, 'a clean scan still removes what really vanished');
  const bad = Buffer.from('not audio at all'); const t2 = { 'a.flac': tree.A['a.flac'], 'c.flac': bad }; const lib2 = new Library(mem()); await scan({ fs: fakeFs(t2), src: 'u2', library: lib2 }); assert.equal(lib2.size, 2);
  const f = fakeFs(t2); const origOpen = f.open; f.open = async p => { if (p === 'a.flac') throw new Error('EIO'); return origOpen(p); }; lib2.get(lib2.all()[0].id); await scan({ fs: f, src: 'u2', library: lib2 }); assert.equal(lib2.size, 2, 'a file that fails to open keeps its old entry');
});

test('regression ("USB tracks show no Codec after updating"): files indexed by an older reader are re-read once, then skipped again', async () => {
  const tree = { 'a.flac': flac('A', 'X', 'Y', 1), 'b.flac': flac('B', 'X', 'Y', 2) }; const lib = new Library(mem()); await scan({ fs: fakeFs(tree), src: 'usb', library: lib });
  assert.ok(lib.all().every(t => t.codec === 'FLAC' && t.mv === require('../src/core/scanner.js').META_VER), 'a fresh scan records codec and the reader version');
  for (const t of lib.all()) { t.codec = ''; t.mv = 0; }   // what an index written by 1.2.0 or earlier looks like
  const f = fakeFs(tree); const s2 = await scan({ fs: f, src: 'usb', library: lib }); assert.equal(s2.updated, 2); assert.equal(f.log.filter(x => !x.startsWith('close:')).length, 2, 'both files re-read'); assert.ok(lib.all().every(t => t.codec === 'FLAC'));
  const f3 = fakeFs(tree); const s3 = await scan({ fs: f3, src: 'usb', library: lib }); assert.deepEqual([s3.skipped, s3.updated, f3.log.length], [2, 0, 0]);
});
