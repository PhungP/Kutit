require('./kutit-header.js');const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const C = require('../src/core/cloud.js'), { createCloud } = require('../app/service/cloudsvc.js'), { createService } = require('../app/service/mediaserver.js');
// A fake Microsoft/Google/Graph/Drive world behind one injectable net.request. Records every call so tests can assert on headers and secrets.
function world(opts) {
  opts = opts || {}; const calls = []; const st = { polls: 0, access: 0 };
  const files = { root: [{ id: 'F1', name: 'Music', folder: true }, { id: 'T1', name: 'a.flac', size: 100 }, { id: 'T2', name: 'a.flac', size: 50 }], F1: [{ id: 'T3', name: 'b.mp3', size: 20 }] };
  const bytes = i => Buffer.from(Array.from({ length: 200 }, (_, k) => (i.charCodeAt(1) + k) & 255));
  const net = { request: async function (r) {
    calls.push({ url: r.url, method: r.method, headers: Object.assign({}, r.headers), body: r.body }); const u = new URL(r.url), J = (s, o) => ({ status: s, headers: {}, body: Buffer.from(JSON.stringify(o)) });
    if (u.host === 'login.microsoftonline.com' && /devicecode$/.test(u.pathname)) return J(200, { device_code: 'DEV', user_code: 'ABCD-EFGH', verification_uri: 'https://microsoft.com/devicelogin', expires_in: 900, interval: 1 });
    if (u.host === 'login.microsoftonline.com' && /token$/.test(u.pathname)) { const b = new URLSearchParams(r.body); if (b.get('grant_type') === 'refresh_token') { st.access++; return opts.revoked ? J(400, { error: 'invalid_grant', error_description: 'expired' }) : J(200, { access_token: 'AT' + st.access, refresh_token: 'RT-ROTATED', expires_in: 3600 }); } return ++st.polls < 2 ? J(400, { error: 'authorization_pending' }) : J(200, { access_token: 'AT0', refresh_token: 'RT-OD-1', expires_in: 3600 }); }
    if (u.host === 'oauth2.googleapis.com') { const b = new URLSearchParams(r.body); if (b.get('grant_type') === 'authorization_code') return b.get('code') === 'GOODCODE' && b.get('code_verifier').length >= 43 && b.get('client_secret') === 'SECRET-123456' ? J(200, { access_token: 'GAT', refresh_token: 'RT-G-1xxxx', expires_in: 3600 }) : J(400, { error: 'invalid_grant' }); st.access++; return J(200, { access_token: 'GAT' + st.access, expires_in: 3600 }); }
    if (u.host === 'graph.microsoft.com') { if (r.headers.Authorization === undefined) return J(401, {}); if (/\/me\/drive\?/.test(r.url)) return J(200, { owner: { user: { displayName: 'Ann' } } });
      if (/\/children/.test(u.pathname)) { const id = /items\/([^/]+)\/children/.exec(u.pathname); const l = files[id ? decodeURIComponent(id[1]) : 'root'] || []; return J(200, { value: l.map(e => ({ id: e.id, name: e.name, size: e.size || 0, folder: e.folder ? {} : undefined, lastModifiedDateTime: '2024-01-02T03:04:05Z' })) }); }
      if (/\/content$/.test(u.pathname)) { const id = decodeURIComponent(/items\/([^/]+)\/content/.exec(u.pathname)[1]); return { status: 302, headers: { location: 'https://dl.example.net/file/' + id }, body: Buffer.alloc(0) }; } }
    if (u.host === 'dl.example.net') { if (r.headers.Authorization) throw new Error('LEAKED Authorization to download host'); const id = u.pathname.split('/').pop(); const m = /bytes=(\d+)-(\d+)/.exec(r.headers.Range || ''); const all = bytes(id); return { status: 206, headers: {}, body: all.subarray(+m[1], +m[2] + 1) }; }
    if (u.host === 'www.googleapis.com') { if (!/^Bearer GAT/.test(r.headers.Authorization || '')) return J(401, {}); if (/about/.test(u.pathname)) return J(200, { user: { emailAddress: 'g@example.com' } });
      if (/\/drive\/v3\/files$/.test(u.pathname)) { const q = u.searchParams.get('q'); const first = !u.searchParams.get('pageToken'); if (/'root'/.test(q)) return J(200, first ? { files: [{ id: 'GF', name: 'Albums', mimeType: 'application/vnd.google-apps.folder' }, { id: 'GD', name: 'doc', mimeType: 'application/vnd.google-apps.document' }], nextPageToken: 'P2' } : { files: [{ id: 'GT', name: 'x.m4a', mimeType: 'audio/mp4', size: '300', modifiedTime: '2023-05-05T00:00:00Z' }] }); return J(200, { files: [{ id: 'GT2', name: 'y.ogg', mimeType: 'audio/ogg', size: '10' }] }); }
      if (/\/files\/GT/.test(u.pathname)) { const m = /bytes=(\d+)-(\d+)/.exec(r.headers.Range || ''); return { status: 206, headers: {}, body: bytes('GT').subarray(+m[1], +m[2] + 1) }; } }
    return J(404, {}); } };
  return { net, calls, st };
}
const mk = (w, extra) => { const out = { json(res, code, o) { out.last = { code, o }; res.end && res.end(); }, readBody: null }; return createCloud(Object.assign({ net: w.net, json: (res, c, o) => res._send(c, o), readBody: (req, cb) => cb(null, req._body || {}) }, extra || {})); };
// minimal req/res doubles
const call = (cl, kind, method, url, body) => new Promise(res => { const req = { method, _body: body }, rs = { _send: (c, o) => res({ code: c, o }), writeHead() {}, end(b) { res({ code: 200, html: String(b || '') }); } }; cl[kind](req, rs, new URL(url, 'http://x')); });

test('PKCE + auth URL + redirect parsing (full URL, query only, bare code, wrong state, provider error)', () => {
  const k = C.pkce(require('node:crypto')); assert.ok(k.verifier.length >= 43 && /^[\w-]+$/.test(k.challenge) && k.state.length === 24);
  const url = new URL(C.gd.authUrl({ clientId: 'cid.apps.googleusercontent.com', challenge: k.challenge, state: k.state })); assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.readonly'); assert.equal(url.searchParams.get('code_challenge_method'), 'S256'); assert.equal(url.searchParams.get('redirect_uri'), C.REDIRECT);
  assert.deepEqual(C.gd.parseRedirect('http://127.0.0.1:1/?state=S&code=4%2F0Abc&scope=x', 'S'), { code: '4/0Abc' }); assert.deepEqual(C.gd.parseRedirect('code=XYZ123456&state=S', 'S'), { code: 'XYZ123456' }); assert.deepEqual(C.gd.parseRedirect('4/0AbcdefGHIJ', 'S'), { code: '4/0AbcdefGHIJ' });
  assert.equal(C.gd.parseRedirect('http://127.0.0.1:1/?code=A1234567890&state=OTHER', 'S').error, 'state mismatch'); assert.equal(C.gd.parseRedirect('http://127.0.0.1:1/?error=access_denied', 'S').error, 'access_denied'); assert.equal(C.gd.parseRedirect('', 'S').error, 'no code');
});
test('OneDrive pairing end to end: phone starts, TV polls device code, result delivered once, secrets never in public state or logs', async () => {
  const w = world(), logs = [], cl = mk(w, { log: m => logs.push(m) }); const tok = (await call(cl, 'api', 'POST', '/api/cloud/pair/new', { provider: 'onedrive', lang: 'en' })).o.token;
  let page = await call(cl, 'setup', 'GET', '/setup/' + tok + '?lang=en'); assert.match(page.html, /lang="en"/); assert.match(page.html, /Allow public client flows/);
  assert.equal((await call(cl, 'setup', 'POST', '/setup/' + tok + '/start', { clientId: 'bad id!' })).code, 400);
  const s = await call(cl, 'setup', 'POST', '/setup/' + tok + '/start', { clientId: '11111111-2222-3333-4444-555555555555' }); assert.equal(s.code, 200); assert.equal(s.o.userCode, 'ABCD-EFGH'); assert.equal(s.o.state, 'wait-device');
  for (let i = 0; i < 60; i++) { const g = await call(cl, 'api', 'GET', '/api/cloud/pair/' + tok); if (g.o.state === 'done') { assert.equal(g.o.result.refreshToken, 'RT-OD-1'); assert.equal(g.o.result.who, 'Ann'); assert.equal((await call(cl, 'api', 'GET', '/api/cloud/pair/' + tok)).code, 410, 'single read'); break; } assert.ok(i < 59, 'never finished'); await new Promise(r => setTimeout(r, 200)); }
  assert.ok(!logs.join('\n').match(/RT-OD|AT0|DEV/));
  for (const t of cl.pairs.keys()) clearTimeout(cl.pairs.get(t).timer);
});
test('Google pairing: wrong code is rejected, right pasted URL exchanges with PKCE verifier + secret, then the Drive listing works through fetchFor with a Bearer', async () => {
  const w = world(), cl = mk(w); const tok = (await call(cl, 'api', 'POST', '/api/cloud/pair/new', { provider: 'gdrive', lang: 'en' })).o.token;
  assert.equal((await call(cl, 'setup', 'POST', '/setup/' + tok + '/start', { clientId: 'x.apps.googleusercontent.com', clientSecret: 'short' })).code, 400);
  const s = await call(cl, 'setup', 'POST', '/setup/' + tok + '/start', { clientId: 'x.apps.googleusercontent.com', clientSecret: 'SECRET-123456' }); assert.equal(s.o.state, 'wait-paste'); const au = new URL(s.o.authUrl), state = au.searchParams.get('state'); assert.ok(!JSON.stringify(s.o).includes('SECRET-123456'));
  assert.equal((await call(cl, 'setup', 'POST', '/setup/' + tok + '/finish', { redirect: 'http://127.0.0.1:1/?code=BADCODE12&state=' + state })).code, 400);
  const f = await call(cl, 'setup', 'POST', '/setup/' + tok + '/finish', { redirect: 'http://127.0.0.1:1/?code=GOODCODE&state=' + state }); assert.equal(f.code, 200); assert.equal(f.o.state, 'done');
  const res = (await call(cl, 'api', 'GET', '/api/cloud/pair/' + tok)).o.result; assert.deepEqual([res.refreshToken, res.who, res.clientSecret], ['RT-G-1xxxx', 'g@example.com', 'SECRET-123456']);
  cl.register({ id: 'acc1', provider: 'gdrive', clientId: res.clientId, clientSecret: res.clientSecret, refreshToken: res.refreshToken });
  const io = { text: async r => { const x = await cl.fetchFor('acc1', r); return { status: x.status, body: x.body }; }, bytes: async r => { const x = await cl.fetchFor('acc1', Object.assign({ bytes: true }, r)); return { status: x.status, bytes: new Uint8Array(Buffer.from(x.b64, 'base64')) }; } };
  const fs = C.makeFs({ provider: 'gdrive', io, shared: false }); const root = await fs.list(''); assert.deepEqual(root.map(e => e.name + (e.isDir ? '/' : '')), ['Albums/', 'x.m4a'], 'native Google docs skipped, 2nd page followed'); assert.equal((await fs.list('Albums'))[0].name, 'y.ogg');
  const f1 = await fs.open('x.m4a'); const b = await f1.read(10, 5); assert.equal(b.length, 5); assert.equal(b[0], ('T'.charCodeAt(0) + 10) & 255, 'bytes are the requested range');
  await assert.rejects(() => cl.fetchFor('acc1', { url: 'https://evil.example.com/steal' }), /không được phép/); await assert.rejects(() => cl.fetchFor('nope', { url: 'https://www.googleapis.com/x' }), /chưa đăng ký/);
});
test('OneDrive fs: listing with duplicate names, ids as refs, ranged read follows the redirect WITHOUT leaking the token to the download host', async () => {
  const w = world(), cl = mk(w); cl.register({ id: 'od1', provider: 'onedrive', clientId: '11111111-2222-3333-4444-555555555555', refreshToken: 'RT-OD-1xxxx' });
  const io = { text: async r => { const x = await cl.fetchFor('od1', r); return { status: x.status, body: x.body }; }, bytes: async r => { const x = await cl.fetchFor('od1', Object.assign({ bytes: true }, r)); return { status: x.status, bytes: new Uint8Array(Buffer.from(x.b64, 'base64')) }; } };
  const fs = C.makeFs({ provider: 'onedrive', io, shared: false }); const root = await fs.list(''); assert.deepEqual(root.map(e => e.name), ['Music', 'a.flac', 'a (2).flac'.replace('a (2)', 'a (2)')]); assert.equal(root[1].ref, 'T1'); assert.equal(root[2].mtime, Math.floor(Date.parse('2024-01-02T03:04:05Z') / 1000));
  assert.equal((await fs.list('Music'))[0].name, 'b.mp3'); const f = await fs.open('a (2).flac'); assert.equal(f.size, 50); const b = await f.read(0, 8); assert.equal(b.length, 8);
  assert.ok(w.calls.some(c => c.url.startsWith('https://dl.example.net/')) && !w.calls.some(c => c.url.startsWith('https://dl.example.net/') && c.headers.Authorization));
  await assert.rejects(() => fs.list('No/Such'), /unknown folder/);
});
test('tokens: cached, refreshed once under concurrency, rotated refresh token kept, revoked sign-in surfaces a clear error', async () => {
  const w = world(), cl = mk(w); cl.register({ id: 'od1', provider: 'onedrive', clientId: '11111111-2222-3333-4444-555555555555', refreshToken: 'RT-OD-1xxxx' });
  const [a, b] = await Promise.all([cl.token('od1'), cl.token('od1')]); assert.equal(a, b); assert.equal(w.st.access, 1); await cl.token('od1'); assert.equal(w.st.access, 1, 'cached'); assert.equal(cl.latestRefresh('od1'), 'RT-ROTATED');
  const w2 = world({ revoked: true }), c2 = mk(w2); c2.register({ id: 'x1x', provider: 'onedrive', clientId: '11111111-2222-3333-4444-555555555555', refreshToken: 'RT-OD-1xxxx' }); await assert.rejects(() => c2.token('x1x'), /expired/); assert.match(c2.accounts.get('x1x').error, /expired/);
  assert.throws(() => cl.register({ id: 'a', provider: 'onedrive', clientId: 'x', refreshToken: 'y' }), /bad account/); assert.throws(() => cl.register({ id: 'abc', provider: 'dropbox', clientId: '11111111-2222', refreshToken: 'RT-OD-1xxxx' }), /bad account/);
});
test('pair sessions: LAN-only token path, 410 when unknown, status never exposes secrets, expiry sweeps', async () => {
  let t = 1000; const w = world(), cl = mk(w, { now: () => t }); const tok = (await call(cl, 'api', 'POST', '/api/cloud/pair/new', { provider: 'gdrive' })).o.token;
  assert.equal((await call(cl, 'setup', 'GET', '/setup/' + '0'.repeat(24) + '/status')).code, 410); assert.equal((await call(cl, 'setup', 'GET', '/setup/zzz')).code, 404);
  const st = (await call(cl, 'setup', 'GET', '/setup/' + tok + '/status')).o; assert.deepEqual(Object.keys(st).sort(), ['authUrl', 'error', 'lang', 'provider', 'state', 'ttl', 'userCode', 'verifyUrl']);
  t += 16 * 60 * 1000; assert.equal((await call(cl, 'setup', 'GET', '/setup/' + tok + '/status')).code, 410);
});
test('service proxy: a cloud track streams through the TV with a fresh Bearer, only to the provider host, 403 for others', async () => {
  const seen = []; const up = http.createServer((q, r) => { seen.push(q.headers.authorization); r.writeHead(206, { 'Content-Range': 'bytes 0-3/10', 'Content-Length': 4 }); r.end('abcd'); }); await new Promise(r => up.listen(0, '127.0.0.1', r)); const port = up.address().port;
  const w = world(); const svc = createService({ cloudNet: w.net, cloudHosts: (p, u) => u.startsWith('http://127.0.0.1:' + port + '/') && p === 'onedrive', isLan: () => true, isLoopback: () => true, mediaRoot: '/nonexistent' });
  await svc.listen([0], '127.0.0.1'); const sp = svc.server.address().port; const post = (path, b) => new Promise((res, rej) => { const r = http.request({ port: sp, path, method: 'POST', headers: { 'Content-Type': 'application/json' } }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res({ code: x.statusCode, o: JSON.parse(s || '{}') })); }); r.on('error', rej); r.end(JSON.stringify(b)); });
  assert.equal((await post('/api/cloud/register', { id: 'od1', provider: 'onedrive', clientId: '11111111-2222-3333-4444-555555555555', refreshToken: 'RT-OD-1xxxx' })).code, 200);
  // mint straight into the token map, exactly what session/mintRemote stores for a remote track
  const crypto = require('node:crypto'), token = crypto.randomBytes(12).toString('hex'); svc.tokens.set(token, { remote: { url: 'http://127.0.0.1:' + port + '/f', auth: 'cloud:od1' }, mime: 'audio/flac', pn: '', ext: 'flac', exp: Date.now() + 1e6 });
  const get = path => new Promise((res, rej) => http.get({ port: sp, path, headers: { Range: 'bytes=0-3' } }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res({ code: x.statusCode, body: s })); }).on('error', rej));
  const r = await get('/m/' + token + '.flac'); assert.equal(r.code, 206); assert.equal(r.body, 'abcd'); assert.match(seen[0], /^Bearer AT1$/);
  const tk2 = crypto.randomBytes(12).toString('hex'); svc.tokens.set(tk2, { remote: { url: 'http://127.0.0.1:' + port + '/f', auth: 'cloud:unknown1' }, mime: 'audio/flac', pn: '', ext: 'flac', exp: Date.now() + 1e6 }); assert.equal((await get('/m/' + tk2 + '.flac')).code, 403);
  const tk3 = crypto.randomBytes(12).toString('hex'); svc.tokens.set(tk3, { remote: { url: 'http://127.0.0.1:' + (port + 1) + '/f', auth: 'cloud:od1' }, mime: 'audio/flac', pn: '', ext: 'flac', exp: Date.now() + 1e6 }); assert.equal((await get('/m/' + tk3 + '.flac')).code, 403, 'other host never gets the token');
  svc.close(); up.close();
});

test('OneDrive-style playback through the TV: Graph answers 302 to another host; HEAD works even though the download host refuses HEAD; no Authorization reaches the download host', async () => {
  const seen = { dl: [] }; const dl = http.createServer((q, r) => { seen.dl.push({ m: q.method, auth: q.headers.authorization || null, range: q.headers.range || null }); if (q.method === 'HEAD') { r.writeHead(405); return r.end(); } r.writeHead(206, { 'Content-Range': 'bytes 0-3/1000', 'Content-Length': 4 }); r.end('abcd'); }); await new Promise(r => dl.listen(0, '127.0.0.1', r));
  const graph = http.createServer((q, r) => { seen.graphAuth = q.headers.authorization; r.writeHead(302, { Location: 'http://127.0.0.1:' + dl.address().port + '/file?tempauth=x' }); r.end(); }); await new Promise(r => graph.listen(0, '127.0.0.1', r)); const gp = graph.address().port;
  const w = world(); const svc = createService({ cloudNet: w.net, cloudHosts: (p, u) => u.startsWith('http://127.0.0.1:' + gp + '/'), isLan: () => true, isLoopback: () => true, mediaRoot: '/nonexistent', redirectGuard: () => '' }); await svc.listen([0], '127.0.0.1'); const sp = svc.server.address().port;
  await new Promise((res, rej) => { const r = http.request({ port: sp, path: '/api/cloud/register', method: 'POST', headers: { 'Content-Type': 'application/json' } }, x => { x.resume(); x.on('end', res); }); r.on('error', rej); r.end(JSON.stringify({ id: 'od1', provider: 'onedrive', clientId: '11111111-2222-3333-4444-555555555555', refreshToken: 'RT-OD-1xxxx' })); });
  const token = require('node:crypto').randomBytes(12).toString('hex'); svc.tokens.set(token, { remote: { url: 'http://127.0.0.1:' + gp + '/items/X/content', auth: 'cloud:od1' }, mime: 'audio/flac', pn: '', ext: 'flac', exp: Date.now() + 1e6 });
  const rq = (method, headers) => new Promise((res, rej) => { const r = http.request({ port: sp, path: '/m/' + token + '.flac', method, headers }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res({ code: x.statusCode, h: x.headers, body: s })); }); r.on('error', rej); r.end(); });
  const g = await rq('GET', { Range: 'bytes=0-3' }); assert.equal(g.code, 206); assert.equal(g.body, 'abcd'); assert.match(seen.graphAuth, /^Bearer AT/); assert.ok(seen.dl.every(c => c.auth === null), 'download host never sees the token');
  const h = await rq('HEAD'); assert.equal(h.code, 200); assert.equal(h.h['content-length'], '1000'); assert.equal(h.h['accept-ranges'], 'bytes'); assert.ok(seen.dl.some(c => c.m === 'GET' && c.range === 'bytes=0-0'), 'HEAD was turned into a 1-byte ranged GET');
  svc.close(); dl.close(); graph.close();
});
test('regression: every remote source kind is playable through the service (cloud: was missing from _svcCap, so OneDrive/Google tracks never played)', () => {
  const fs = require('node:fs'), path = require('node:path'); const ctl = fs.readFileSync(path.join(__dirname, '..', 'app', 'controller.js'), 'utf8'); const line = ctl.split('\n').find(l => /_svcCap\(t\) \{/.test(l)); const m = /\/\^\(([a-z|]+)\):\//.exec(line); assert.ok(m, 'svcCap regex found'); const caps = m[1].split('|');
  const SRC = require('../src/core/sources.js'); for (const k of ['dlna', 'dav', 'cloud']) { assert.ok(SRC.isRemoteSrc(k + ':x'), k + ' is a remote source'); assert.ok(caps.includes(k), '_svcCap must accept ' + k + ':'); }
});

test('cloud cover: the embedded picture range of a cloud file is served to the UI through the account; junk/unknown account/bad ref are refused', async () => {
  const file = Buffer.alloc(400, 7); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(file, 100); const base = world().net;
  const net = { calls: base.calls, request: async r => { const u = new URL(r.url); if (u.host === 'dl.example.net' && u.pathname.endsWith('/IMG123')) { const m = /bytes=(\d+)-(\d+)/.exec(r.headers.Range || ''); return { status: 206, headers: {}, body: file.slice(+m[1], +m[2] + 1) }; } return base.request(r); } };
  const svc = createService({ cloudNet: net, isLan: () => true, isLoopback: () => true, mediaRoot: '/nonexistent' }); await svc.listen([0], '127.0.0.1'); const sp = svc.server.address().port;
  const rq = (method, path, body) => new Promise((res, rej) => { const r = http.request({ port: sp, path, method, headers: { 'Content-Type': 'application/json' } }, x => { const ch = []; x.on('data', c => ch.push(c)); x.on('end', () => res({ code: x.statusCode, h: x.headers, body: Buffer.concat(ch) })); }); r.on('error', rej); r.end(body ? JSON.stringify(body) : undefined); });
  await rq('POST', '/api/cloud/register', { id: 'od1', provider: 'onedrive', clientId: '11111111-2222-3333-4444-555555555555', refreshToken: 'RT-OD-1xxxx' });
  const ok = await rq('GET', '/api/cover?cloud=od1&ref=IMG123&start=100&len=64'); assert.equal(ok.code, 200); assert.equal(ok.h['content-type'], 'image/png'); assert.equal(ok.body.length, 64); assert.equal(ok.body[1], 0x50);
  assert.equal((await rq('GET', '/api/cover?cloud=od1&ref=IMG123&start=200&len=64')).code, 404, 'not an image'); assert.equal((await rq('GET', '/api/cover?cloud=nope&ref=IMG123&start=100&len=64')).code, 404); assert.equal((await rq('GET', '/api/cover?cloud=od1&ref=../x&start=100&len=64')).code, 404); assert.equal((await rq('GET', '/api/cover?cloud=od1&ref=IMG123&start=100&len=999999999')).code, 400);
  svc.close();
});

test('shared with me: Drive (sharedWithMe, folder shortcuts, all-drives flags) and OneDrive (sharedWithMe + remoteItem, driveId~~itemId refs and URLs)', async () => {
  const urls = []; const gio = { text: async r => { urls.push(r.url); const u = decodeURIComponent(r.url);
    if (u.includes('sharedWithMe=true')) return { status: 200, body: JSON.stringify({ files: [{ id: 'SHAREDFOLDER1', name: 'Nhạc bạn bè', mimeType: 'application/vnd.google-apps.folder' }, { id: 'SHAREDFILE1', name: 'solo.flac', mimeType: 'audio/flac', size: '100' }, { id: 'SCUT123', name: 'Link', mimeType: 'application/vnd.google-apps.shortcut', shortcutDetails: { targetId: 'TARGETFOLDER', targetMimeType: 'application/vnd.google-apps.folder' } }] }) };
    if (u.includes("'SHAREDFOLDER1' in parents")) return { status: 200, body: JSON.stringify({ files: [{ id: 'INNER123', name: 'in.mp3', mimeType: 'audio/mpeg', size: '5' }] }) };
    return { status: 200, body: JSON.stringify({ files: [] }) }; }, bytes: async () => ({ status: 206, bytes: new Uint8Array(1) }) };
  const g = C.makeFs({ provider: 'gdrive', io: gio }); const root = await g.list(''); assert.deepEqual(root.map(e => e.name), ['Được chia sẻ với tôi']);
  const sh = await g.list('Được chia sẻ với tôi'); assert.deepEqual(sh.map(e => e.name + (e.isDir ? '/' : '')), ['Nhạc bạn bè/', 'solo.flac', 'Link/']); assert.equal(sh[1].ref, 'SHAREDFILE1');
  assert.equal((await g.list('Được chia sẻ với tôi/Nhạc bạn bè'))[0].ref, 'INNER123'); assert.ok(urls.every(u => /supportsAllDrives=true/.test(u) && /includeItemsFromAllDrives=true/.test(u)));
  assert.equal((await C.makeFs({ provider: 'gdrive', io: gio, shared: false }).list('')).length, 0);
  const odio = { text: async r => { const u = r.url; if (u.endsWith('/me/drive/root/children?$top=200&$select=id,name,size,folder,file,lastModifiedDateTime,remoteItem')) return { status: 200, body: JSON.stringify({ value: [{ id: 'A1', name: 'Own', folder: {} }, { id: 'SC1', name: 'Shortcut', remoteItem: { id: 'RID1', folder: {}, parentReference: { driveId: 'DRV9' } } }] }) };
    if (u.includes('/me/drive/sharedWithMe')) return { status: 200, body: JSON.stringify({ value: [{ id: 'X', name: 'Album chung', remoteItem: { id: 'RF1', folder: {}, parentReference: { driveId: 'b!Drv-1' } } }, { id: 'Y', name: 'one.mp3', remoteItem: { id: 'RF2', file: {}, size: 7, parentReference: { driveId: 'b!Drv-1' } } }] }) };
    if (u.includes('/drives/b!Drv-1/items/RF1/children')) return { status: 200, body: JSON.stringify({ value: [{ id: 'C1', name: 'c.flac', file: {}, size: 9 }] }) };
    if (u.includes('/drives/DRV9/items/RID1/children')) return { status: 200, body: JSON.stringify({ value: [] }) };
    return { status: 404, body: '{}' }; } };
  const o = C.makeFs({ provider: 'onedrive', io: odio }); assert.deepEqual((await o.list('')).map(e => e.name), ['Own', 'Shortcut', 'Được chia sẻ với tôi']);
  assert.deepEqual(await o.list('Shortcut'), []); const osh = await o.list('Được chia sẻ với tôi'); assert.deepEqual(osh.map(e => e.name), ['Album chung', 'one.mp3']); assert.equal(osh[1].ref, 'b!Drv-1~~RF2');
  const inner = await o.list('Được chia sẻ với tôi/Album chung'); assert.equal(inner[0].ref, 'b!Drv-1~~C1');
  assert.equal(C.fileUrl('onedrive', 'b!Drv-1~~C1'), 'https://graph.microsoft.com/v1.0/drives/b!Drv-1/items/C1/content'); assert.equal(C.fileUrl('onedrive', 'T1'), 'https://graph.microsoft.com/v1.0/me/drive/items/T1/content'); assert.ok(C.hostAllowed('onedrive', C.fileUrl('onedrive', 'd~~i')));
  const denied = C.makeFs({ provider: 'onedrive', io: { text: async r => (r.url.includes('sharedWithMe') ? { status: 403, body: '{}' } : odio.text(r)) } }); await denied.list(''); await assert.rejects(() => denied.list('Được chia sẻ với tôi'), /Files\.Read\.All/);
});
