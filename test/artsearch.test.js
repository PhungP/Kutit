require('./kutit-header.js');const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const A = require('../src/core/artsearch.js'), CV = require('../src/core/covers.js'), LB = require('../src/core/library.js'), { createArt } = require('../app/service/artsvc.js'), { createService } = require('../app/service/mediaserver.js');
const MBID = '11111111-2222-3333-4444-555555555555', MBID2 = '99999999-2222-3333-4444-555555555555';
test('request builders: fielded search when tags are known, escaped free text otherwise, only the typed text is sent', () => {
  const u = new URL(A.mbUrl('x', { artist: 'AC/DC', album: 'Back "in" Black' })); assert.equal(u.searchParams.get('query'), 'releasegroup:"Back \\"in\\" Black" AND artist:"AC\\/DC"'); assert.equal(new URL(A.mbUrl('foo:bar (live)', {})).searchParams.get('query'), 'foo\\:bar \\(live\\)');
  assert.equal(new URL(A.dzUrl('', { artist: 'A', album: 'B' })).searchParams.get('q'), 'artist:"A" album:"B"'); assert.equal(new URL(A.itUrl('hello world', {})).searchParams.get('term'), 'hello world');
});
test('parsers keep only allow-listed https images; hostile JSON cannot point the UI elsewhere', () => {
  const mb = A.parseMb({ 'release-groups': [{ id: MBID, title: 'T', 'artist-credit': [{ name: 'Ar' }] }, { id: '../../evil', title: 'x' }] }); assert.equal(mb.length, 1); assert.equal(mb[0].full, 'https://coverartarchive.org/release-group/' + MBID + '/front-500');
  const dz = A.parseDz({ data: [{ title: 'D', artist: { name: 'Q' }, cover_xl: 'https://cdn-images.dzcdn.net/a/1000.jpg', cover_medium: 'https://cdn-images.dzcdn.net/a/250.jpg' }, { title: 'E', cover_xl: 'http://evil.example/x.jpg', cover_medium: 'https://evil.example/y.jpg' }, { title: 'F', album: { title: 'FA', cover_xl: 'https://e-cdns-images.dzcdn.net/b/1000.jpg', cover_medium: 'https://e-cdns-images.dzcdn.net/b/250.jpg' }, artist: { name: 'Z' } }] }); assert.deepEqual(dz.map(x => x.title), ['D', 'FA']);
  const it = A.parseIt({ results: [{ collectionName: 'I', artistName: 'R', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/x/abc.png/100x100bb.jpg' }, { collectionName: 'bad', artworkUrl100: 'https://evil.example/100x100bb.jpg' }] }); assert.equal(it.length, 1); assert.match(it[0].full, /\/600x600bb\.jpg$/); assert.match(it[0].thumb, /\/200x200bb\.jpg$/);
  assert.equal(A.imageUrlOk('https://user:pw@coverartarchive.org/x'), false); assert.equal(A.imageUrlOk('javascript:alert(1)'), false); assert.equal(A.imageUrlOk('https://archive.org.evil.com/x'), false);
  const m = A.merge([[{ full: 'a' }, { full: 'b' }], [{ full: 'a' }, { full: 'c' }], []], 3); assert.deepEqual(m.map(x => x.full), ['a', 'b', 'c']);
});
const mkLib = () => { const m = new Map(); return new LB.Library({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }); };
test('covers store: track > album > folder precedence, none hides, bad URLs refused, persisted, clear removes the effective one', () => {
  const lib = mkLib(); const t1 = lib.upsert({ src: 'dlna:a', path: '24bit New/#0$f1', name: 'x', format: 'flac' }), t2 = lib.upsert({ src: 'dlna:a', path: '24bit New/#0$f2', name: 'y', format: 'flac' }), t3 = lib.upsert({ src: 'dlna:a', path: 'Rock/1', name: 'z', album: 'AL', artist: 'AR', format: 'flac' }), t4 = lib.upsert({ src: 'dlna:a', path: 'Rock/2', name: 'w', album: 'AL', artist: 'AR', format: 'flac' });
  const m = new Map(), cv = new CV.Covers({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }); const U = 'https://coverartarchive.org/release-group/' + MBID + '/front-500', U2 = 'https://cdn-images.dzcdn.net/b/1000.jpg';
  assert.deepEqual(cv.scopes(t1), { track: true, album: false, dir: true }); assert.deepEqual(cv.scopes(t3), { track: true, album: true, dir: true }); assert.throws(() => cv.set('album', t1, U), /scope/); assert.throws(() => cv.set('track', t1, 'http://evil.example/x.jpg'), /not allowed/);
  cv.set('dir', t1, U); assert.equal(cv.get(t1), U); assert.equal(cv.get(t2), U); cv.set('track', t2, 'none'); assert.equal(cv.get(t2), 'none'); assert.equal(cv.get(t1), U); cv.set('album', t3, U2); assert.equal(cv.get(t4), U2); assert.equal(cv.find(t4).scope, 'album');
  const cv2 = new CV.Covers({ getItem: k => m.get(k) || null, setItem() {} }); assert.equal(cv2.get(t3), U2, 'reloaded'); assert.equal(cv.clear(t2), 'track'); assert.equal(cv.get(t2), U); assert.equal(cv.clear(lib.upsert({ src: 'x:y', path: 'q', name: 'q' })), null);
});
// fake net: records calls, answers MusicBrainz/CAA/Deezer/iTunes
function fakeNet(opts) {
  opts = opts || {}; const calls = [], J = (s, o) => ({ status: s, headers: {}, body: Buffer.from(JSON.stringify(o)) });
  return { calls, request: async r => { calls.push({ url: r.url, method: r.method, ua: r.headers['User-Agent'] }); const u = new URL(r.url);
    if (u.host === 'musicbrainz.org') return opts.mbDown ? Promise.reject(new Error('timeout')) : J(200, { 'release-groups': [{ id: MBID, title: 'Has Art', 'artist-credit': [{ name: 'Ar' }] }, { id: MBID2, title: 'No Art', 'artist-credit': [{ name: 'Ar' }] }] });
    if (u.host === 'coverartarchive.org') return { status: r.url.includes(MBID2) ? 404 : 307, headers: {}, body: Buffer.alloc(0) };
    if (u.host === 'api.deezer.com') return J(200, { data: /track/.test(u.pathname) ? [] : [{ title: 'Dz', artist: { name: 'D' }, cover_xl: 'https://cdn-images.dzcdn.net/a/1000.jpg', cover_medium: 'https://cdn-images.dzcdn.net/a/250.jpg' }] });
    if (u.host === 'itunes.apple.com') return J(200, { results: [{ collectionName: 'It', artistName: 'I', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/M/z/c.png/100x100bb.jpg' }] }); return J(404, {}); } };
}
test('service search: merges the three sources, drops cover-less MusicBrainz hits (HEAD check), spaces MusicBrainz calls, identifies itself, caches, survives one source failing', async () => {
  let t = 0; const sleeps = []; const net = fakeNet(), art = createArt({ net, now: () => t, sleep: ms => { sleeps.push(ms); t += ms; return Promise.resolve(); }, appVersion: '9.9' });
  const r = await art.search({ q: 'ar has art', artist: 'Ar', album: 'Has Art' }); assert.deepEqual(r.candidates.map(c => c.source), ['MusicBrainz', 'Deezer', 'iTunes']); assert.deepEqual(r.errors, {});
  assert.ok(net.calls.every(c => /^KutitPlay\/9\.9 \( https:\/\/github\.com\/PhungP\/Kutit \)$/.test(c.ua))); assert.ok(net.calls.some(c => c.method === 'HEAD' && c.url.includes(MBID2)));
  const n = net.calls.length; await art.search({ q: 'ar has art', artist: 'Ar', album: 'Has Art' }); assert.equal(net.calls.length, n, 'cached');
  await art.search({ q: 'second query' }); assert.ok(sleeps.some(ms => ms >= 1000), 'second MusicBrainz request waited ~1 s: ' + sleeps);
  const art2 = createArt({ net: fakeNet({ mbDown: true }), sleep: () => Promise.resolve() }); const r2 = await art2.search({ q: 'x y' }); assert.deepEqual(r2.candidates.map(c => c.source), ['Deezer', 'iTunes']); assert.ok(r2.errors.MusicBrainz);
  await assert.rejects(() => art.search({ q: '' }), /empty/);
});
test('service route: loopback POST /api/art/search returns candidates', async () => {
  const svc = createService({ artNet: fakeNet(), artSleep: () => Promise.resolve(), isLan: () => true, isLoopback: () => true, mediaRoot: '/nonexistent' }); await svc.listen([0], '127.0.0.1'); const port = svc.server.address().port;
  const res = await new Promise((ok, no) => { const r = http.request({ port, path: '/api/art/search', method: 'POST', headers: { 'Content-Type': 'application/json' } }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => ok({ code: x.statusCode, o: JSON.parse(s) })); }); r.on('error', no); r.end(JSON.stringify({ q: 'abc def' })); });
  assert.equal(res.code, 200); assert.ok(res.o.candidates.length >= 2); svc.close();
});

test('MusicBrainz 503 (rate limit) is retried once after a pause', async () => {
  let mbCalls = 0; const base = fakeNet(), net = { calls: base.calls, request: async r => { if (new URL(r.url).host === 'musicbrainz.org' && ++mbCalls === 1) return { status: 503, headers: {}, body: Buffer.alloc(0) }; return base.request(r); } };
  const art = createArt({ net, sleep: () => Promise.resolve() }); const r = await art.search({ q: 'a b' }); assert.equal(mbCalls, 2); assert.ok(r.candidates.some(c => c.source === 'MusicBrainz')); assert.deepEqual(r.errors, {});
});
test('candidates carry the nominal picture size (px) so the picker can show the resolution; the Cover picker pre-fills album, artist and title', () => {
  const A = require('../src/core/artsearch.js'), id = '0123456789abcdef0123456789abcdef0123'.slice(0, 36).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
  assert.equal(A.parseMb({ 'release-groups': [{ id, title: 'T' }] })[0].px, 500);
  assert.equal(A.parseDz({ data: [{ album: { title: 'a', cover_xl: 'https://cdn-images.dzcdn.net/x/1000x1000.jpg', cover_medium: 'https://cdn-images.dzcdn.net/x/250x250.jpg' } }] })[0].px, 1000);
  assert.equal(A.parseDz({ data: [{ album: { title: 'a', cover_big: 'https://cdn-images.dzcdn.net/x/500x500.jpg', cover_small: 'https://cdn-images.dzcdn.net/x/56x56.jpg' } }] })[0].px, 500);
  assert.equal(A.parseIt({ results: [{ collectionName: 'c', artistName: 'a', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg' }] })[0].px, 600);
  const fs = require('node:fs'), path = require('node:path'), m = fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8');
  assert.match(m, /\[t\.album, t\.artist, t\.title\]\.filter/); assert.match(m, /t\.album && text === prefill \? \{ artist: t\.artist, album: t\.album \} : \{\}/); assert.match(m, /class: 'covres', text: res\(x\)/); assert.match(m, /'Nguồn: ' \+ x\.source/);
});
