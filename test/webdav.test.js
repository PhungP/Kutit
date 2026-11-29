const test = require('node:test'), assert = require('node:assert/strict'); const W = require('../src/core/webdav.js'); const SC = require('../src/core/scanner.js'); const { Library } = require('../src/core/library.js'); const TG = require('../src/core/tags.js');
const ms = (base, entries) => `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">${entries.map(e => `<D:response><D:href>${e.href}</D:href><D:propstat><D:prop>${e.dir ? '<D:resourcetype><D:collection/></D:resourcetype>' : '<D:resourcetype/>'}${e.size !== undefined ? '<D:getcontentlength>' + e.size + '</D:getcontentlength>' : ''}${e.mod ? '<D:getlastmodified>' + e.mod + '</D:getlastmodified>' : ''}</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`).join('')}</D:multistatus>`;
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
// a tiny WebDAV "server": files by path, basic auth required
function server(files, { user = 'u', pass = 'p', noRange = false } = {}) {
  const log = []; const okAuth = h => h && h.Authorization === 'Basic ' + Buffer.from(user + ':' + pass).toString('base64');
  const dirsOf = () => { const d = new Set(['']); for (const f of Object.keys(files)) { const parts = f.split('/'); for (let i = 1; i < parts.length; i++) d.add(parts.slice(0, i).join('/')); } return d; };
  const io = { async text({ url, method, headers }) { log.push([method, url, headers.Depth]); if (!okAuth(headers)) return { status: 401, body: '' }; const u = decodeURIComponent(url.replace(/^https?:\/\/[^/]+\/dav/, '')).replace(/^\/|\/$/g, ''); const dirs = dirsOf();
      if (headers.Depth === '0') { return files[u] ? { status: 207, body: ms('', [{ href: url, size: files[u].length }]) } : { status: 404, body: '' }; }
      if (!dirs.has(u)) return { status: 404, body: '' }; const kids = new Map(); for (const f of Object.keys(files)) { if (u && !f.startsWith(u + '/')) continue; const rest = u ? f.slice(u.length + 1) : f; const i = rest.indexOf('/'); if (i < 0) kids.set(rest, { size: files[f].length }); else kids.set(rest.slice(0, i), { dir: true }); }
      return { status: 207, body: ms('', [{ href: '/dav/' + W.encPath(u) + '/', dir: true }, ...[...kids].map(([n, v]) => ({ href: '/dav/' + W.encPath((u ? u + '/' : '') + n) + (v.dir ? '/' : ''), dir: v.dir, size: v.size, mod: 'Sat, 07 Nov 2026 10:00:00 GMT' }))]) }; },
    async bytes({ url, headers }) { log.push(['GET', url, headers.Range]); if (!okAuth(headers)) return { status: 401, headers: {}, bytes: new Uint8Array(0) }; const u = decodeURIComponent(url.replace(/^https?:\/\/[^/]+\/dav\//, '')); const f = files[u]; if (!f) return { status: 404, headers: {}, bytes: new Uint8Array(0) };
      const m = /bytes=(\d+)-(\d+)/.exec(headers.Range || ''); if (!m || noRange) return { status: 200, headers: {}, bytes: f }; return { status: 206, headers: {}, bytes: f.subarray(+m[1], +m[2] + 1) }; } };
  return { io, log };
}
test('url/path helpers: segments are percent-encoded individually; basic auth header; non-http base refused', () => {
  assert.equal(W.joinUrl('http://nas/dav/', 'Nhạc/Bài #1.flac'), 'http://nas/dav/Nh%E1%BA%A1c/B%C3%A0i%20%231.flac'); assert.equal(W.joinUrl('http://nas/dav', ''), 'http://nas/dav/'); assert.equal(W.basicAuth('u', 'p'), 'Basic dTpw'); assert.equal(W.basicAuth('', ''), '');
  assert.throws(() => W.makeFs({ baseUrl: 'ftp://x/y', io: {} })); assert.throws(() => W.makeFs({ baseUrl: 'javascript:alert(1)', io: {} }));
});
test('parseMultistatus: files and folders, decoded names, size/mtime, skips the collection itself', () => {
  const x = ms('', [{ href: '/dav/Music/', dir: true }, { href: '/dav/Music/Nh%E1%BA%A1c/', dir: true }, { href: '/dav/Music/a%20b.flac', size: 12, mod: 'Sat, 07 Nov 2026 10:00:00 GMT' }]);
  const r = W.parseMultistatus(x, 'http://nas/dav/Music/'); assert.deepEqual(r.map(e => [e.name, e.isDir, e.size]), [['Nhạc', true, 0], ['a b.flac', false, 12]]); assert.equal(r[1].mtime, Math.floor(Date.UTC(2026, 10, 7, 10) / 1000));
});
test('fs adapter: list + ranged read send auth; wrong password is a clear error; no-Range servers are handled only when small', async () => {
  const files = { 'Rock/a.flac': Buffer.from('0123456789'.repeat(50)), 'Rock/b.mp3': Buffer.from('xyz'), 'top.wav': Buffer.from('w') };
  const s = server(files); const fsx = W.makeFs({ baseUrl: 'http://nas/dav', user: 'u', pass: 'p', io: s.io });
  assert.deepEqual((await fsx.list('')).map(e => [e.name, e.isDir]).sort(), [['Rock', true], ['top.wav', false]]); const rock = await fsx.list('Rock'); assert.deepEqual(rock.map(e => e.name).sort(), ['a.flac', 'b.mp3']);
  const f = await fsx.open('Rock/a.flac'); assert.equal(f.size, 500); assert.equal(Buffer.from(await f.read(10, 5)).toString(), '01234'); assert.equal((await f.read(498, 100)).length, 2); assert.equal((await f.read(600, 5)).length, 0); assert.equal(s.log.at(-2)[2], 'bytes=10-14');
  assert.equal((await fsx.open('top.wav')).size, 1);   // size known from the earlier listing: no extra request
  const bad = W.makeFs({ baseUrl: 'http://nas/dav', user: 'u', pass: 'wrong', io: server(files).io }); await assert.rejects(() => bad.list(''), /đăng nhập bị từ chối/);
  const nr = W.makeFs({ baseUrl: 'http://nas/dav', user: 'u', pass: 'p', io: server(files, { noRange: true }).io }); await nr.list('Rock'); const g = await nr.open('Rock/a.flac'); assert.equal(Buffer.from(await g.read(2, 3)).toString(), '234');
  await assert.rejects(() => W.makeFs({ baseUrl: 'http://nas/dav', user: 'u', pass: 'p', io: server({}).io }).open('missing.flac'), /PROPFIND HTTP 404/);
});
test('scanner works unchanged on a WebDAV share: tags read through ranged GETs, incremental rescan skips unchanged files', async () => {
  const id3 = (title) => { const t = Buffer.from('TIT2'); const body = Buffer.concat([Buffer.from([3]), Buffer.from(title)]); const frame = Buffer.concat([t, Buffer.from([0, 0, 0, body.length, 0, 0]), body]); const hdr = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, frame.length]); return Buffer.concat([hdr, frame, Buffer.alloc(4096, 0)]); };
  const files = { 'A/one.mp3': id3('Một'), 'B/two.mp3': id3('Hai') }; const s = server(files); const fsx = W.makeFs({ baseUrl: 'http://nas/dav', user: 'u', pass: 'p', io: s.io }); const lib = new Library(mem());
  const r1 = await SC.scan({ fs: fsx, src: 'dav:1', library: lib, shouldCancel: () => false, onProgress() {} }); assert.equal(r1.tracks, 2); assert.deepEqual(lib.all().map(t => t.title).sort(), ['Hai', 'Một']); assert.ok(lib.all().every(t => t.src === 'dav:1'));
  const gets = s.log.filter(l => l[0] === 'GET').length; const r2 = await SC.scan({ fs: fsx, src: 'dav:1', library: lib, shouldCancel: () => false, onProgress() {} }); assert.equal(r2.skipped, 2); assert.equal(s.log.filter(l => l[0] === 'GET').length, gets, 'unchanged files are not re-read');
});
