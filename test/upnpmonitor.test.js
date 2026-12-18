// UPnP Now Playing monitor: NODE TESTED against a MOCK renderer (real HTTP + SOAP on 127.0.0.1). Not a substitute for the real JBL L75ms (see docs/UPNP_MONITOR_TEST_PLAN.md).
const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const M = require('../src/core/upnpmonitor.js'), { createMonitorService } = require('../app/service/monitorsvc.js'), { nodeHttp, until, sleep } = require('./helpers.js');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const didl = (o = {}) => '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="1" parentID="0" restricted="1">' +
  (o.title === null ? '' : '<dc:title>' + esc(o.title === undefined ? 'Song A' : o.title) + '</dc:title>') + (o.artist === null ? '' : '<upnp:artist>' + esc(o.artist || 'Artist A') + '</upnp:artist>') + (o.album === null ? '' : '<upnp:album>' + esc(o.album || 'Album A') + '</upnp:album>') +
  (o.art === null ? '' : '<upnp:albumArtURI>' + esc(o.art || 'http://192.168.1.50:8200/art/1.jpg') + '</upnp:albumArtURI>') + '<upnp:class>object.item.audioItem.musicTrack</upnp:class>' +
  '<res protocolInfo="http-get:*:audio/flac:*" duration="0:03:20" sampleFrequency="96000" bitsPerSample="24" nrAudioChannels="2">http://192.168.1.50:8200/MediaItems/1.flac</res></item></DIDL-Lite>';
const hms = s => Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

// A renderer that somebody ELSE (mconnect) is controlling: the test changes its state directly. It records every state-changing call KutitPlay makes.
async function mock() {
  const R = { state: 'PLAYING', pos: 12, dur: 200, uri: 'http://192.168.1.50:8200/MediaItems/1.flac', meta: didl(), delay: 0, down: false, calls: [], actions: 'Play,Pause,Stop,Next,Previous,Seek', inflight: 0, maxInflight: 0, noActions: false, posMetaEmpty: false };
  const wrap = (a, inner) => '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:' + a + 'Response xmlns:u="urn:schemas-upnp-org:service:AVTransport:1">' + inner + '</u:' + a + 'Response></s:Body></s:Envelope>';
  const server = http.createServer((req, res) => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', async () => {
    if (R.down) return req.socket.destroy(); const a = /#(\w+)"/.exec(req.headers.soapaction || '')[1]; R.calls.push(a); R.inflight++; R.maxInflight = Math.max(R.maxInflight, R.inflight); if (R.delay) await sleep(R.delay); R.inflight--;
    let out = '';
    if (a === 'GetTransportInfo') out = '<CurrentTransportState>' + R.state + '</CurrentTransportState><CurrentTransportStatus>OK</CurrentTransportStatus><CurrentSpeed>1</CurrentSpeed>';
    else if (a === 'GetPositionInfo') out = '<Track>1</Track><TrackDuration>' + hms(R.dur) + '</TrackDuration><TrackMetaData>' + esc(R.posMetaEmpty ? '' : R.meta) + '</TrackMetaData><TrackURI>' + esc(R.uri) + '</TrackURI><RelTime>' + hms(R.pos) + '</RelTime><AbsTime>NOT_IMPLEMENTED</AbsTime>';
    else if (a === 'GetMediaInfo') out = '<NrTracks>1</NrTracks><MediaDuration>' + hms(R.dur) + '</MediaDuration><CurrentURI>' + esc(R.uri) + '</CurrentURI><CurrentURIMetaData>' + esc(R.meta) + '</CurrentURIMetaData><NextURI>' + esc(R.nextUri || '') + '</NextURI><NextURIMetaData>' + esc(R.nextMeta || '') + '</NextURIMetaData>';
    else if (a === 'GetCurrentTransportActions') { if (R.noActions) { res.writeHead(500); return res.end('<?xml version="1.0"?><s:Envelope xmlns:s="x"><s:Body><s:Fault><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="u"><errorCode>401</errorCode><errorDescription>Invalid Action</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>'); } out = '<Actions>' + R.actions + '</Actions>'; }
    else if (a === 'Pause') R.state = 'PAUSED_PLAYBACK'; else if (a === 'Play') R.state = 'PLAYING'; else if (a === 'Stop') R.state = 'STOPPED'; else if (a === 'Seek') R.pos = Number(/(\d+):(\d+):(\d+)/.exec(Buffer.concat(ch).toString()).slice(1).reduce((x, y) => x * 60 + Number(y), 0));
    res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end(wrap(a, out)); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); R.port = server.address().port;
  R.renderer = () => ({ udn: 'uuid:jbl', name: 'JBL L75ms', ip: '127.0.0.1', location: 'http://127.0.0.1:' + R.port + '/d.xml', services: [{ type: 'urn:schemas-upnp-org:service:AVTransport:1', controlUrl: 'http://127.0.0.1:' + R.port + '/av' }] });
  R.close = () => new Promise(r => server.close(r)); return R;
}
const mk = (extra) => M.createMonitor(Object.assign({ http: nodeHttp, playMs: 40, idleMs: 80, timeoutMs: 600, failLimit: 2, rediscoverMs: 50 }, extra || {}));
const changing = R => R.calls.filter(c => /^(SetAVTransportURI|SetNextAVTransportURI|Play|Pause|Stop|Seek|Next|Previous)$/.test(c));

test('1-3 metadata: valid DIDL, namespaces, missing fields keep what exists', () => {
  const m = M.parseMetadata(didl(), 'http://192.168.1.50:8200/x'); assert.equal(m.ok, true); assert.deepEqual([m.title, m.artist, m.album], ['Song A', 'Artist A', 'Album A']); assert.equal(m.upnpClass, 'object.item.audioItem.musicTrack'); assert.equal(m.duration, 200); assert.deepEqual(m.tech, { sampleRate: 96000, bitDepth: 24, channels: 2, mime: 'audio/flac', format: 'FLAC', lossless: true });
  const p = M.parseMetadata('<d:DIDL-Lite xmlns:d="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:x="http://purl.org/dc/elements/1.1/"><d:item><x:title>Só &amp; Lô</x:title></d:item></d:DIDL-Lite>'); assert.equal(p.title, 'Só & Lô');
  const part = M.parseMetadata(didl({ artist: null, album: null, art: null })); assert.equal(part.ok, true); assert.equal(part.title, 'Song A'); assert.equal(part.artist, ''); assert.equal(part.albumArtUri, ''); assert.equal(M.parseMetadata(didl({ title: null })).title, '');
  assert.equal(M.parseMetadata('NOT_IMPLEMENTED').ok, false); assert.equal(M.parseMetadata('').ok, false); assert.equal(M.parseMetadata(undefined).ok, false);
  const dbl = M.parseMetadata(esc(didl())); assert.equal(dbl.title, 'Song A', 'double-escaped DIDL (some renderers) is understood');
});
test('4 invalid XML never throws', () => { for (const bad of ['<DIDL-Lite><item>', '<<<>>>', 'plain text', '<a><b></a>']) { const m = M.parseMetadata(bad); assert.equal(m.ok, false); } });
test('5 relative artwork URLs resolve against the media server; only http(s) survives', () => {
  assert.equal(M.parseMetadata(didl({ art: '/art/2.jpg?id=a%20b&x=1' }), 'http://192.168.1.50:8200/MediaItems/1.flac').albumArtUri, 'http://192.168.1.50:8200/art/2.jpg?id=a%20b&x=1');
  assert.equal(M.parseMetadata(didl({ art: 'file:///etc/passwd' })).albumArtUri, ''); assert.equal(M.parseMetadata(didl({ art: 'art.jpg' })).albumArtUri, '', 'no base -> cannot resolve');
  assert.equal(M.artUrlOk('http://192.168.1.50/a.jpg'), true); for (const u of ['http://127.0.0.1/a.jpg', 'http://localhost/a.jpg', 'http://169.254.169.254/', 'http://example.com/a.jpg', 'http://8.8.8.8/a.jpg', 'ftp://192.168.1.5/a', 'http://user:pw@192.168.1.5/a']) assert.equal(M.artUrlOk(u), false, u);
});
test('6 artwork: HTTP error / bad image are reported, remembered briefly, cached when good, never fetched twice at once', async () => {
  let n = 0, mode = 'ok'; let t = 1000; const c = M.createArtCache({ now: () => t, fetchImage: async () => { n++; await sleep(20); if (mode === 'err') throw new Error('HTTP 404'); return { type: 'image/png', bytes: Buffer.from([1, 2, 3]) }; } });
  const u = 'http://192.168.1.50/a.png'; mode = 'err'; assert.equal((await c.get(u)).ok, false); assert.equal((await c.get(u)).ok, false); assert.equal(n, 1, 'failure remembered, not re-requested every second');
  t += 31000; mode = 'ok'; const [a, b] = await Promise.all([c.get(u), c.get(u)]); assert.equal(a.ok && b.ok, true); assert.equal(n, 2, 'two simultaneous requests share one download'); await c.get(u); assert.equal(n, 2, 'cached');
  assert.equal((await c.get('http://127.0.0.1/a.png')).reason, 'blocked'); assert.equal(n, 2);
});
test('7-9,11 states and position read from the renderer', async () => {
  const R = await mock(), m = mk(); m.start(R.renderer()); await until(() => m.snapshot().status === 'ok' && m.snapshot().track);
  let s = m.snapshot(); assert.equal(s.transport, 'playing'); assert.equal(s.position, 12); assert.equal(s.duration, 200); assert.equal(s.track.title, 'Song A');
  R.state = 'PAUSED_PLAYBACK'; R.pos = 30; await until(() => m.snapshot().transport === 'paused' && m.snapshot().position === 30, 3000, 'paused'); R.state = 'STOPPED'; await until(() => m.snapshot().transport === 'stopped', 3000, 'stopped'); m.stop(); await R.close();
});
test('10,19 external track change is shown without any KutitPlay queue; opening/monitoring sends no state-changing call', async () => {
  const R = await mock(), m = mk(); m.start(R.renderer()); await until(() => m.snapshot().track); const k0 = m.snapshot().track.title;
  R.uri = 'http://192.168.1.50:8200/MediaItems/2.flac'; R.meta = didl({ title: 'Song B', artist: 'Artist B', album: 'Album B', art: 'http://192.168.1.50:8200/art/2.jpg' }); R.pos = 1;
  await until(() => m.snapshot().track && m.snapshot().track.title === 'Song B', 3000, 'track change'); const s = m.snapshot(); assert.notEqual(k0, 'Song B'); assert.equal(s.track.album, 'Album B'); assert.ok(s.artKey);
  await sleep(150); assert.deepEqual(changing(R), [], 'monitoring never changes the renderer'); m.stop(); await R.close();
});
test('next track (NextURIMetaData) is shown when the renderer reports it; lossless/format come from what the renderer states', async () => {
  const R = await mock(); R.nextUri = 'http://192.168.1.50:8200/MediaItems/9.flac'; R.nextMeta = didl({ title: 'Song Next', artist: 'Artist N' }); const m = mk(); m.start(R.renderer()); await until(() => m.snapshot().next, 3000, 'next'); assert.equal(m.snapshot().next.title, 'Song Next'); assert.equal(m.snapshot().tech.lossless, true);
  m.stop(); await R.close();
  assert.deepEqual(['audio/mpeg', 'audio/flac', 'application/octet-stream'].map(x => { const t = M.parseMetadata(didl().replace('audio/flac', x)).tech; return t && [t.format, t.lossless]; }), [['MP3', false], ['FLAC', true], ['FLAC', true]], 'unknown MIME falls back to the file extension');
});
test('metadata only in GetMediaInfo (renderer leaves TrackMetaData empty) is still found', async () => {
  const R = await mock(); R.posMetaEmpty = true; const m = mk(); m.start(R.renderer()); await until(() => m.snapshot().track); assert.equal(m.snapshot().track.title, 'Song A'); assert.ok(R.calls.includes('GetMediaInfo')); m.stop(); await R.close();
});
test('metadata unavailable: transport and position still shown, track flagged without metadata', async () => {
  const R = await mock(); R.meta = 'NOT_IMPLEMENTED'; R.uri = ''; const m = mk(); m.start(R.renderer()); await until(() => m.snapshot().status === 'ok'); await sleep(100); const s = m.snapshot(); assert.equal(s.transport, 'playing'); assert.equal(s.track, null); assert.equal(s.position, 12); m.stop(); await R.close();
});
test('12,16 unavailable renderer -> "unavailable" (not before failLimit); recovers; a moved control URL is re-discovered', async () => {
  const R = await mock(), R2 = await mock(); let moved = null; const m = mk({ rediscover: async () => moved });
  m.start(R.renderer()); await until(() => m.snapshot().status === 'ok'); R.down = true; await until(() => m.snapshot().status === 'unavailable', 4000, 'unavailable'); R.down = false; await until(() => m.snapshot().status === 'ok', 4000, 'recover');
  R.down = true; moved = { ip: '127.0.0.1', services: R2.renderer().services }; await until(() => m.snapshot().status === 'ok' && R2.calls.length > 0, 5000, 'rediscovered on the new port'); m.stop(); await R.close(); await R2.close();
});
test('13,14 slow first answer (JBL idle ~8 s, scaled down) is not "offline"; timeouts are bounded and retried', async () => {
  const R = await mock(); R.delay = 250; const m = mk({ timeoutMs: 1500, failLimit: 2 }); m.start(R.renderer()); assert.equal(m.snapshot().status, 'connecting'); await until(() => m.snapshot().status === 'ok', 5000, 'slow ok'); assert.notEqual(m.snapshot().status, 'unavailable'); m.stop();
  R.delay = 700; const m2 = mk({ timeoutMs: 100, failLimit: 1 }); m2.start(R.renderer()); const t0 = Date.now(); await until(() => m2.snapshot().status === 'unavailable', 4000, 'timeout -> unavailable'); assert.ok(Date.now() - t0 < 3000); m2.stop(); await R.close();
});
test('15 polling never overlaps, even when answers are slower than the interval', async () => {
  const R = await mock(); R.delay = 120; const m = mk({ playMs: 5 }); m.start(R.renderer()); await sleep(900); assert.equal(R.maxInflight, 1); m.stop(); await R.close();
});
test('polling slows down when paused/stopped and stops after stop() (timers cleaned)', async () => {
  const R = await mock(), m = mk({ playMs: 30, idleMs: 400 }); m.start(R.renderer()); await sleep(400); const playing = R.calls.filter(c => c === 'GetTransportInfo').length; R.state = 'STOPPED'; await until(() => m.snapshot().transport === 'stopped'); const n0 = R.calls.length; await sleep(600); const idle = R.calls.length - n0;
  assert.ok(playing >= 6 && idle <= 6, 'playing ' + playing + ' idle ' + idle); m.stop(); const n1 = R.calls.length; await sleep(200); assert.equal(R.calls.length, n1, 'no requests after stop'); assert.equal(m.isRunning(), false); await R.close();
});
test('same renderer started twice = one session; another renderer replaces it', async () => {
  const R = await mock(), R2 = await mock(), m = mk(); assert.equal(m.start(R.renderer()).ok, true); assert.equal(m.start(R.renderer()).already, true); await until(() => m.snapshot().status === 'ok'); m.start(Object.assign(R2.renderer(), { udn: 'uuid:other' })); await sleep(100); const n = R.calls.length; await sleep(200); assert.equal(R.calls.length, n, 'old renderer no longer polled'); m.stop(); await R.close(); await R2.close();
});
test('commands: reflect the renderer afterwards; unsupported ones are refused; seek bounds; nothing runs without a call', async () => {
  const R = await mock(), m = mk(); m.start(R.renderer()); await until(() => m.snapshot().actions);
  assert.equal((await m.command('pause')).ok, true); assert.equal(m.snapshot().transport, 'paused'); assert.equal((await m.command('play')).ok, true); assert.equal(m.snapshot().transport, 'playing');
  assert.equal((await m.command('seek', 90)).ok, true); assert.ok(m.snapshot().position >= 90); assert.equal((await m.command('seek', 9999)).ok, false); assert.equal((await m.command('bogus')).ok, false);
  R.actions = 'Play,Pause,Stop'; R.uri += 'x'; R.meta = didl({ title: 'Other' }); await until(() => m.snapshot().actions && !m.snapshot().actions.next, 3000, 'actions updated'); assert.equal((await m.command('next')).error, 'unsupported'); assert.equal((await m.command('seek', 5)).error, 'unsupported'); assert.equal(R.calls.includes('Next'), false);
  m.stop(); await R.close();
});
test('actions unknown (renderer faults GetCurrentTransportActions): play/pause/stop only, next/prev/seek refused', async () => {
  const R = await mock(); R.noActions = true; const m = mk(); m.start(R.renderer()); await until(() => m.snapshot().status === 'ok'); await sleep(80); assert.equal((await m.command('next')).error, 'unsupported'); assert.equal((await m.command('seek', 3)).ok, false); assert.equal((await m.command('pause')).ok, true); m.stop(); await R.close();
});
test('17 GENA: LastChange parsing, and an event triggers an immediate re-read of the real state', async () => {
  const body = '<e:propertyset xmlns:e="urn:schemas-upnp-org:event-1-0"><e:property><LastChange>' + esc('<Event xmlns="urn:schemas-upnp-org:metadata-1-0/AVT/"><InstanceID val="0"><TransportState val="PAUSED_PLAYBACK"/><CurrentTrackDuration val="0:03:20"/></InstanceID></Event>') + '</LastChange></e:property></e:propertyset>';
  assert.deepEqual(M.parseLastChange(body), { state: 'PAUSED_PLAYBACK', duration: 200 }); assert.deepEqual(M.parseLastChange('<<bad'), {});
  const R = await mock(), m = mk({ playMs: 5000, idleMs: 5000, eventMs: 5000 }); m.start(R.renderer()); await until(() => m.snapshot().status === 'ok'); R.state = 'PAUSED_PLAYBACK'; const before = R.calls.length; m.onEvent(body); await until(() => R.calls.length > before && m.snapshot().transport === 'paused', 2000, 'event refresh'); assert.equal(m.snapshot().events, true); m.stop(); await R.close();
});

// ---- service level: API, art route, GENA subscription/notify, security
function fakeRes() { const r = { code: 0, headers: {}, body: null, ended: false, writeHead(c, h) { r.code = c; r.headers = h || {}; }, end(b) { r.body = b; r.ended = true; } }; return r; }
const jsonSend = (res, code, obj) => { res.writeHead(code, {}); res.end(Buffer.from(JSON.stringify(obj))); };
const readBody = (req, cb) => cb(null, req.body || {});
const call = (svc, method, path, body) => new Promise(resolve => { const res = fakeRes(); const orig = res.end; res.end = b => { orig(b); resolve(res); }; svc.api({ method, body }, res, new URL(path, 'http://x')); });
const J = r => JSON.parse(r.body.toString());
function svcFor(extra) { return createMonitorService(Object.assign({ json: jsonSend, readBody, http: nodeHttp, lanHost: () => true, playMs: 40, idleMs: 80, timeoutMs: 600, fetchImage: async () => ({ type: 'image/jpeg', bytes: Buffer.from([0xff, 0xd8, 0xff, 1]) }) }, extra || {})); }

test('20 service API: start/snapshot/art/cmd/stop; the UI receives art by key, never the art address', async () => {
  const R = await mock(), svc = svcFor(); let r = await call(svc, 'POST', '/api/monitor/start', { renderer: R.renderer() }); assert.equal(r.code, 200);
  await until(async () => J(await call(svc, 'GET', '/api/monitor')).track, 3000, 'snapshot'); const s = J(await call(svc, 'GET', '/api/monitor')); assert.equal(s.track.title, 'Song A'); assert.ok(s.artKey); assert.equal(JSON.stringify(s).includes('192.168.1.50'), false, 'no addresses in the snapshot');
  const art = await call(svc, 'GET', '/api/monitor/art?k=' + s.artKey); assert.equal(art.code, 200); assert.equal(art.headers['Content-Type'], 'image/jpeg'); assert.equal((await call(svc, 'GET', '/api/monitor/art?k=bogus')).code, 404);
  const c = await call(svc, 'POST', '/api/monitor/cmd', { name: 'pause' }); assert.equal(J(c).result.ok, true); assert.equal(J(c).snapshot.transport, 'paused');
  r = await call(svc, 'POST', '/api/monitor/stop', {}); assert.equal(J(r).status, 'idle'); const n = R.calls.length; await sleep(200); assert.equal(R.calls.length, n); svc.stop(); await R.close();
});
test('service refuses renderers/addresses that are not on the LAN (no loopback / internet through this API)', async () => {
  const svc = createMonitorService({ json: jsonSend, readBody, http: async () => { throw new Error('offline'); } }); const base = { udn: 'u', name: 'x', services: [{ type: 'urn:schemas-upnp-org:service:AVTransport:1', controlUrl: 'http://127.0.0.1:8890/api/retire' }] };
  assert.equal((await call(svc, 'POST', '/api/monitor/start', { renderer: base })).code, 400); assert.equal((await call(svc, 'POST', '/api/monitor/start', { renderer: Object.assign({}, base, { services: [{ type: base.services[0].type, controlUrl: 'http://example.com/av' }] }) })).code, 400);
  assert.equal((await call(svc, 'POST', '/api/monitor/start', { renderer: { udn: 'u', services: [] } })).code, 400); assert.equal((await call(svc, 'POST', '/api/monitor/start', {})).code, 400);
  assert.equal((await call(svc, 'POST', '/api/monitor/start', { renderer: Object.assign({}, base, { services: [{ type: base.services[0].type, controlUrl: 'http://192.168.1.60:49152/av' }] }) })).code, 200); svc.stop();
});
test('GENA: subscribes with a callback, renews, unsubscribes on stop; NOTIFY accepted only from the renderer with token+SID', async () => {
  const R = await mock(), reqs = []; const svc = svcFor({ callbackBase: () => 'http://192.168.1.2:8890', rawRequest: async r => { reqs.push(r); return r.method === 'SUBSCRIBE' ? { status: 200, headers: { sid: 'uuid:sub-1', timeout: 'Second-300' } } : { status: 200, headers: {} }; } });
  const ren = R.renderer(); ren.services[0].eventSubUrl = 'http://127.0.0.1:' + R.port + '/ev'; await call(svc, 'POST', '/api/monitor/start', { renderer: ren }); await until(() => svc._sub(), 2000, 'subscribed');
  const sub = reqs.find(r => r.method === 'SUBSCRIBE'); const m = /<http:\/\/192\.168\.1\.2:8890(\/gena\/[0-9a-f]+)>/.exec(sub.headers.CALLBACK); assert.ok(m); assert.equal(sub.headers.NT, 'upnp:event');
  const nt = async (peer, path, sid, method) => { const res = fakeRes(), req = { method: method || 'NOTIFY', headers: { sid }, on(ev, f) { if (ev === 'end') setImmediate(f); } }; svc.notify(req, res, new URL(path, 'http://x'), peer); await sleep(5); return res.code; };
  assert.equal(await nt('127.0.0.1', m[1], 'uuid:sub-1'), 200); assert.equal(await nt('127.0.0.1', m[1], 'uuid:other'), 412, 'wrong SID'); assert.equal(await nt('127.0.0.1', '/gena/deadbeef', 'uuid:sub-1'), 412, 'wrong token'); assert.equal(await nt('192.168.1.99', m[1], 'uuid:sub-1'), 412, 'not the renderer'); assert.equal(await nt('127.0.0.1', m[1], 'uuid:sub-1', 'GET'), 412);
  await call(svc, 'POST', '/api/monitor/stop', {}); assert.ok(reqs.some(r => r.method === 'UNSUBSCRIBE' && r.headers.SID === 'uuid:sub-1')); assert.equal(svc._sub(), null); await R.close();
});
test('renderer refusing GENA -> polling only, no error', async () => {
  const R = await mock(), svc = svcFor({ callbackBase: () => 'http://192.168.1.2:8890', rawRequest: async () => ({ status: 412, headers: {} }) }); const ren = R.renderer(); ren.services[0].eventSubUrl = 'http://127.0.0.1:' + R.port + '/ev'; await call(svc, 'POST', '/api/monitor/start', { renderer: ren });
  await until(async () => J(await call(svc, 'GET', '/api/monitor')).status === 'ok', 3000); assert.equal(svc._sub(), null); svc.stop(); await R.close();
});
test('real service wiring: /api/monitor is loopback-only, POST needs the X-Kutit header, version >= 10', async () => {
  const ms = require('../app/service/mediaserver.js'); assert.ok(ms.VERSION >= 10); const svc = ms.createService({ mediaRoot: '/nonexistent' }); const port = await svc.listen([0]); 
  const get = (path, method, headers) => new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port, path, method: method || 'GET', headers: headers || {} }, rs => { const ch = []; rs.on('data', c => ch.push(c)); rs.on('end', () => res({ code: rs.statusCode, body: Buffer.concat(ch).toString() })); }); r.on('error', rej); r.end(); });
  assert.equal((await get('/api/monitor')).code, 200); assert.equal(JSON.parse((await get('/api/monitor')).body).status, 'idle'); assert.equal((await get('/api/monitor/stop', 'POST')).code, 403); assert.equal((await get('/api/monitor/stop', 'POST', { 'X-Kutit': '1' })).code, 200);
  assert.equal((await get('/gena/abc', 'NOTIFY')).code, 412); svc.close();
});

test('log: stream info as stated by the metadata is logged once per track, with the file extension and never the address', async () => {
  const R = await mock(); const lines = []; const m = mk({ log: x => lines.push(x) }); m.start(R.renderer());
  await until(() => m.snapshot().track, 3000, 'track'); await sleep(200);
  const l = lines.filter(x => /stream info/.test(x)); assert.equal(l.length, 1, 'logged once, not on every poll');
  assert.match(l[0], /protocolInfo=http-get:\*:audio\/flac:/); assert.match(l[0], /sampleFrequency=96000/); assert.match(l[0], /bitsPerSample=24/); assert.match(l[0], /fileExt=/); assert.ok(!/https?:\/\//.test(l[0]), 'no address in the log');
  m.stop(); await R.close();
});
