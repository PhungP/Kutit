require('./kutit-header.js');// Release-audit hardening (1.9.0 audit): redirect guard, Host check on the loopback API, non-object JSON bodies, cover URL ports. Each case reproduces an audit PoC.
const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), crypto = require('node:crypto');
const NG = require('../src/core/netguard.js'), AS = require('../src/core/artsearch.js'), { createService } = require('../app/service/mediaserver.js');
const call = (port, method, p, { body, headers } = {}) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: Object.assign({}, headers || {}, body !== undefined ? { 'Content-Length': Buffer.byteLength(body) } : {}) }, x => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => res({ status: x.statusCode, headers: x.headers, body: Buffer.concat(c).toString('utf8') })); }); r.on('error', e => res({ err: e.code || e.message })); r.setTimeout(3000, () => { r.destroy(); res({ err: 'timeout' }); }); if (body !== undefined) r.write(body); r.end(); });

test('netguard: redirects may not reach loopback / link-local / unspecified (any spelling), non-http schemes, or downgrade https -> http; LAN and public hosts stay allowed', () => {
  const bad = ['http://127.0.0.1:8890/api/log', 'http://localhost/x', 'http://LOCALHOST./x', 'http://a.localhost/x', 'http://127.1/x', 'http://2130706433/x', 'http://0.0.0.0/x', 'http://[::1]/x', 'http://[::]/x', 'http://[::ffff:127.0.0.1]/x', 'http://[::ffff:7f00:1]/x', 'http://169.254.169.254/latest/meta-data', 'http://[fe80::1]/x', 'file:///etc/passwd', 'ftp://h/x', 'javascript:alert(1)'];
  for (const u of bad) assert.notEqual(NG.redirectBlocked('http://nas.lan/a', u), '', u + ' must be refused');
  for (const u of ['http://192.168.1.50:5005/music/a.flac', 'http://10.0.0.7/x', 'https://dl.example.net/file/1', 'http://nas.local:5005/x', 'http://[fd00::5]/x']) assert.equal(NG.redirectBlocked('http://nas.lan/a', u), '', u + ' must be allowed');
  assert.equal(NG.redirectBlocked('https://a.example/x', 'http://a.example/x'), 'downgrade'); assert.equal(NG.redirectBlocked('https://a.example/x', 'https://b.example/x'), ''); assert.equal(NG.redirectBlocked('http://a.example/x', 'https://a.example/x'), '');
});
test('service proxy: an upstream that answers 302 to the loopback control API is refused (502) and nothing is leaked; auth is kept only for the same origin', async () => {
  const svc = createService({ isLan: () => true, mediaRoot: '/nonexistent' }); const port = await svc.listen([0], '127.0.0.1'); const seen = {};
  const up = http.createServer((q, s) => { seen[q.url] = q.headers.authorization || null; if (q.url === '/tok') { s.writeHead(302, { Location: 'http://127.0.0.1:' + port + '/api/cloud/tokens' }); return s.end(); } if (q.url === '/log') { s.writeHead(302, { Location: 'http://localhost:' + port + '/api/log' }); return s.end(); } if (q.url === '/meta') { s.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data' }); return s.end(); } s.writeHead(404); s.end(); });
  await new Promise(r => up.listen(0, '127.0.0.1', r)); const upPort = up.address().port;
  try {
    for (const p of ['/tok', '/log', '/meta']) { const token = crypto.randomBytes(12).toString('hex'); svc.tokens.set(token, { remote: { url: 'http://127.0.0.1:' + upPort + p, auth: 'Basic Ym9iOnNlY3JldA==' }, mime: 'audio/mpeg', pn: '', ext: 'mp3', exp: Date.now() + 1e6 });
      const r = await call(port, 'GET', '/m/' + token + '.mp3'); assert.equal(r.status, 502, p + ' -> ' + r.status); assert.ok(!/tokens|refreshToken|\"log\"/.test(r.body), 'no control-API data is relayed'); }
    assert.ok(!('/api/cloud/tokens' in seen), 'the upstream never saw a follow-up request');
  } finally { up.close(); svc.close(); }
});
test('control API: a Host header other than 127.0.0.1 / localhost / [::1] is refused (DNS rebinding); the real UI hosts still work', async () => {
  const svc = createService({ isLan: () => true, mediaRoot: '/nonexistent' }); const port = await svc.listen([0], '127.0.0.1');
  try {
    for (const h of ['attacker.example', 'attacker.example:' + port, '192.168.1.50:' + port, '127.0.0.1.evil.test', 'localhost.evil.test']) { const r = await call(port, 'GET', '/api/log', { headers: { Host: h } }); assert.equal(r.status, 403, h); assert.match(r.body, /bad host/); }
    for (const h of ['127.0.0.1:' + port, 'localhost:' + port, 'LOCALHOST:' + port, '[::1]:' + port, '127.0.0.1']) { const r = await call(port, 'GET', '/api/log', { headers: { Host: h } }); assert.equal(r.status, 200, h); }
    assert.equal((await call(port, 'GET', '/api/log')).status, 200, 'default Host (127.0.0.1:port) is fine');
  } finally { svc.close(); }
});
test('POST bodies that are valid JSON but not objects (null, [], "x", 123) never hang or crash a route: 4xx/2xx answer, process alive', async () => {
  const svc = createService({ isLan: () => true, mediaRoot: '/nonexistent' }); const port = await svc.listen([0], '127.0.0.1'); let unhandled = 0; const onU = () => { unhandled++; }; process.on('unhandledRejection', onU);
  try {
    const np = JSON.parse((await call(port, 'POST', '/api/cloud/pair/new', { body: JSON.stringify({ provider: 'gdrive' }) })).body);
    for (const body of ['null', '[]', '"x"', '123', 'true']) {
      for (const step of ['start', 'finish']) { const r = await call(port, 'POST', np.path + '/' + step, { body }); assert.ok(r.status && r.status < 500, 'setup/' + step + ' ' + body + ' -> ' + (r.status || r.err)); }
      for (const p of ['/api/session/cmd', '/api/session/play', '/api/cloud/pair/new', '/api/cloud/register', '/api/serve', '/api/art/search']) { const r = await call(port, 'POST', p, { body }); assert.ok(r.status && r.status < 500, p + ' ' + body + ' -> ' + (r.status || r.err) + ' ' + (r.body || '').slice(0, 60)); }
    }
    await new Promise(r => setTimeout(r, 100)); assert.equal(unhandled, 0, 'no unhandled rejection'); assert.equal((await call(port, 'GET', '/api/log')).status, 200, 'service still answers');
  } finally { process.removeListener('unhandledRejection', onU); svc.close(); }
});
test('cover-art allowlist: an allowed host on a non-default port is refused', () => {
  for (const u of ['https://x.dzcdn.net:22/a.jpg', 'https://x.dzcdn.net:8443/a.jpg', 'https://coverartarchive.org:444/release-group/x/front-500', 'https://is1-ssl.mzstatic.com:80/a.jpg']) assert.equal(AS.imageUrlOk(u), false, u);
  for (const u of ['https://x.dzcdn.net/a.jpg', 'https://coverartarchive.org/release-group/x/front-500', 'https://is1-ssl.mzstatic.com/a.jpg', 'https://x.dzcdn.net:443/a.jpg']) assert.equal(AS.imageUrlOk(u), true, u);
});

test('K-1: a cross-origin "simple" POST (no X-Kutit header) cannot change state: retire, session, local sync, cloud, backup, serve, diag are all refused; with the header it works', async () => {
  const { createService } = require('../app/service/mediaserver.js'); const http = require('node:http');
  const svc = createService({ isLan: () => true, mediaRoot: '/nonexistent', sessionPollMs: 40 }); const port = await svc.listen([0], '127.0.0.1');
  const post = (p, hdr, body) => new Promise(res => { const b = body || '{}', r = http.request({ host: '127.0.0.1', port, method: 'POST', path: p, headers: Object.assign({ 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(b), Origin: 'http://evil.example' }, hdr) }, x => { x.resume(); x.on('end', () => res(x.statusCode)); }); r.on('error', () => res(0)); r.end(b); });
  try {
    for (const p of ['/api/retire', '/api/session/cmd', '/api/session/play', '/api/local/sync', '/api/cloud/pair/new', '/api/backup/prepare', '/api/serve', '/api/revoke', '/api/diag/ui', '/api/art/search']) { assert.equal(await post(p, { 'X-Kutit-Raw': '1' }), 403, p + ' without header'); assert.equal(await post(p, { 'X-Kutit': '0' }), 403, p + ' wrong value'); }
    assert.equal(await post('/api/local/sync', { 'X-Kutit': '1' }, '{"state":"NO_MEDIA_PRESENT"}'), 200); assert.equal((await new Promise(r => http.get({ host: '127.0.0.1', port, path: '/api/status' }, x => { x.resume(); r(x.statusCode); }))), 200, 'GET unaffected');
    assert.equal(await post('/api/retire', { 'X-Kutit': '1' }), 200);
  } finally { svc.close(); }
});
