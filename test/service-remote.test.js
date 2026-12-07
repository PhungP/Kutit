require('./kutit-header.js');const test = require('node:test'), assert = require('node:assert/strict'); const http = require('node:http'), crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createService } = require('../app/service/mediaserver.js'); const { fakeRenderer, nodeHttp, until } = require('./helpers.js');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const call = (port, method, p, obj) => nodeHttp({ url: 'http://127.0.0.1:' + port + p, method, headers: obj ? { 'Content-Type': 'application/json' } : {}, body: obj ? JSON.stringify(obj) : undefined }).then(r => ({ status: r.status, headers: r.headers, body: r.body, json: (() => { try { return JSON.parse(r.body.toString()); } catch (e) { return null; } })() }));
const raw = (url, headers, method) => new Promise((res, rej) => { const u = new URL(url); const r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: method || 'GET', headers }, rs => { const ch = []; rs.on('data', c => ch.push(c)); rs.on('end', () => res({ status: rs.statusCode, headers: rs.headers, body: Buffer.concat(ch) })); }); r.on('error', rej); r.end(); });
const AUTH = 'Basic ' + Buffer.from('user:secret').toString('base64');
// upstream "NAS": serves /dav/<name>; requires Authorization; honours Range; /redir sends the client to another host
async function nas(files) {
  const log = []; const other = http.createServer((q, s) => { log.push({ host: 'other', auth: q.headers.authorization || null }); s.end('x'); }); await new Promise(r => other.listen(0, '127.0.0.1', r));
  const srv = http.createServer((q, s) => { log.push({ method: q.method, url: q.url, auth: q.headers.authorization || null, range: q.headers.range || null });
    if (q.url === '/redir') { s.writeHead(302, { Location: 'http://127.0.0.1:' + other.address().port + '/x' }); return s.end(); }
    if (q.headers.authorization !== AUTH) { s.writeHead(401); return s.end(); } const f = files[decodeURIComponent(q.url.replace('/dav/', ''))]; if (!f) { s.writeHead(404); return s.end(); }
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); const h = { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    if (m) { const a = +m[1], b = m[2] ? +m[2] : f.length - 1; h['Content-Range'] = 'bytes ' + a + '-' + b + '/' + f.length; h['Content-Length'] = b - a + 1; s.writeHead(206, h); return q.method === 'HEAD' ? s.end() : s.end(f.subarray(a, b + 1)); }
    h['Content-Length'] = f.length; s.writeHead(200, h); q.method === 'HEAD' ? s.end() : s.end(f); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { port: srv.address().port, log, files, close() { srv.close(); other.close(); } };
}
async function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g2p-rem-')); const data = crypto.randomBytes(300000); const n = await nas({ 'a b.flac': data }); const logs = [];
  const svc = createService({ mountsTtlMs: 0, remoteGuard: () => '', mediaRoot: path.join(dir, 'media'), isLan: () => true, tvIp: () => '127.0.0.1', sessionPollMs: 40, redirectGuard: () => '' }); fs.mkdirSync(path.join(dir, 'media'), { recursive: true }); const port = await svc.listen([0], '127.0.0.1'); const R = await fakeRenderer();
  const play = tracks => call(port, 'POST', '/api/session/play', { renderer: R.renderer(), tracks, index: 0 });
  return { dir, data, n, svc, port, R, play, state: () => call(port, 'GET', '/api/session').then(r => r.json), async close() { svc.close(); await R.close(); n.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
const rem = (url, auth) => ({ id: 'w1', ext: 'flac', mime: 'audio/flac', title: 'W', artist: 'A', album: 'B', dur: 100, remote: { url, auth } });
test('remote (WebDAV) track: the speaker gets a TV URL; bytes, Range and HEAD are relayed from the authenticated upstream; credentials never reach the speaker', async () => {
  const s = await setup(); try { const up = 'http://127.0.0.1:' + s.n.port + '/dav/a%20b.flac'; const r = await s.play([rem(up, AUTH)]); assert.equal(r.status, 200); assert.equal(r.json.ok, true); await until(async () => (await s.state()).status === 'playing', 4000, 'playing');
    assert.match(s.R.uri, new RegExp('^http://127\\.0\\.0\\.1:' + s.port + '/m/[0-9a-f]{24}\\.flac$')); assert.doesNotMatch(s.R.uri + JSON.stringify(s.R.uris), /secret|user|dav/);
    const full = await raw(s.R.uri); assert.equal(full.status, 200); assert.equal(sha(full.body), sha(s.data)); assert.equal(full.headers['content-type'], 'audio/flac'); assert.match(full.headers['contentfeatures.dlna.org'], /DLNA\.ORG_OP=01/);
    const part = await raw(s.R.uri, { Range: 'bytes=1000-1999' }); assert.equal(part.status, 206); assert.deepEqual(part.body, s.data.subarray(1000, 2000)); assert.equal(part.headers['content-range'], 'bytes 1000-1999/300000');
    const head = await raw(s.R.uri, {}, 'HEAD'); assert.equal(head.status, 200); assert.equal(head.body.length, 0); assert.equal(head.headers['content-length'], '300000');
    assert.ok(s.n.log.every(l => l.auth === AUTH || l.host), 'every upstream request carried the credentials'); assert.ok(s.n.log.some(l => l.range === 'bytes=1000-1999'), 'Range was forwarded');
    const logs = JSON.stringify((await call(s.port, 'GET', '/api/log')).json); assert.doesNotMatch(logs, /secret|dGVzdA|user:|a%20b/, 'credentials/URLs are not logged');
  } finally { await s.close(); }
});
test('remote track errors: wrong credentials -> 403 to the speaker, missing file -> 404, upstream down -> 502; redirects to another host drop the credentials', async () => {
  const s = await setup(); try { const base = 'http://127.0.0.1:' + s.n.port; await s.play([rem(base + '/dav/a%20b.flac', 'Basic d3Jvbmc6d3Jvbmc=')]); await until(() => s.R.uris.length === 1, 3000, 'uri'); assert.equal((await raw(s.R.uri)).status, 403);
    await s.play([rem(base + '/dav/nope.flac', AUTH)]); await until(() => s.R.uris.length === 2, 3000, 'uri2'); assert.equal((await raw(s.R.uri)).status, 404);
    await s.play([rem(base + '/redir', AUTH)]); await until(() => s.R.uris.length === 3, 3000, 'uri3'); await raw(s.R.uri); const hop = s.n.log.find(l => l.host === 'other'); assert.ok(hop, 'redirect followed'); assert.equal(hop.auth, null, 'credentials are not sent to a different host');
    await s.play([rem('http://127.0.0.1:1/x.flac', AUTH)]); await until(() => s.R.uris.length === 4, 3000, 'uri4'); assert.equal((await raw(s.R.uri)).status, 502);
  } finally { await s.close(); }
});
test('direct (DLNA) track: the speaker is given the server URL as is; no token, no proxy; bad URLs are refused', async () => {
  const s = await setup(); try { const url = 'http://10.0.0.9:8200/MediaItems/42.flac'; const r = await s.play([{ id: 'd1', ext: 'flac', mime: 'audio/flac', title: 'D', dur: 50, direct: url }]); assert.equal(r.json.ok, true); await until(() => s.R.uris.length === 1, 3000, 'uri'); assert.equal(s.R.uri, url);
    for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'http://user:pw@h/x', 'http:///x', 'ftp://h/x']) { const q = await s.play([{ id: 'x', ext: 'flac', mime: 'audio/flac', title: 'X', direct: bad }]); assert.ok(q.status >= 400, bad); }
    const q2 = await s.play([{ id: 'y', ext: 'flac', mime: 'audio/flac', title: 'Y', remote: { url: 'gopher://h/x', auth: '' } }]); assert.ok(q2.status >= 400);
  } finally { await s.close(); }
});
test('regression ("too large"): the service accepts a 900-track play request and a 300-track queue append (previously the queue endpoint allowed only 8 KB)', async () => {
  const s = await setup(); try { const mk = (p, n) => Array.from({ length: n }, (_, i) => ({ id: p + i, ext: 'flac', mime: 'audio/flac', title: 'Bài hát ' + i, artist: 'Nghệ sĩ', album: 'Album', dur: 200, direct: 'http://192.168.1.17:9790/minimserver/*/music/Thư*20mục*20dài/' + 'x'.repeat(60) + i + '.flac' }));
    const r = await s.play(mk('p', 900)); assert.equal(r.status, 200); assert.equal(r.json.ok, true); assert.equal(r.json.state.count, 900);
    const a = await call(s.port, 'POST', '/api/session/queue', { op: 'append', tracks: mk('q', 300) }); assert.equal(a.status, 200); assert.equal(a.json.ok, true); assert.equal(a.json.state.count, 1200);
  } finally { await s.close(); }
});
