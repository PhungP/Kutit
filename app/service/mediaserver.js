'use strict';
// KutitPlay media service (Tizen TV background service, Node 12). Streams ORIGINAL file bytes from the TV's USB via fs.createReadStream
// (no transcoding, no whole-file buffering) with GET/HEAD/Range. Control API is loopback-only; media URLs need an unguessable token and a LAN peer.
// Written without syntax newer than Node 12 (no ?. / ??).
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const { parseRange } = require('../core/range.js');
const NG = require('../core/netguard.js');
const { createSession } = require('./session.js');
const ssdpNode = require('./ssdpnode.js');
const { createCloud } = require('./cloudsvc.js');
const { createBackup } = require('./backupsvc.js');
const { createArt } = require('./artsvc.js');
const castscan = require('./castscan.js'); const { createMonitorService } = require('./monitorsvc.js');
const localhub = require('./localhub.js'); const safelookup = require('./safelookup.js');
const Q = require('../core/queue.js');

const VERSION = 10;
const REASONS = { 200: 'OK', 206: 'Partial Content', 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 410: 'Gone', 413: 'Payload Too Large', 416: 'Range Not Satisfiable', 500: 'Internal Server Error' };

function ipv4Of(ip) { const m = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/.exec(ip || ''); return m ? m[1] : ''; }
function defaultIsLoopback(ip) { return ip === '::1' || ipv4Of(ip).indexOf('127.') === 0; }
function defaultIsLan(ip) {                      // same /24 as one of the TV's own non-internal IPv4 addresses
  const a = ipv4Of(ip); if (!a) return false; const p = a.split('.').slice(0, 3).join('.'); const ifs = os.networkInterfaces();
  return Object.keys(ifs).some(function (n) { return ifs[n].some(function (i) { return i.family === 'IPv4' && !i.internal && i.address.split('.').slice(0, 3).join('.') === p; }); });
}

function httpCall(r) {                           // Node client for SOAP/description calls: {url,method,headers,body,timeoutMs} -> {status, body}
  return new Promise(function (resolve, reject) { let u; try { u = new URL(r.url); } catch (e) { return reject(e); }
    const req = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: r.method || 'GET', headers: Object.assign({}, r.headers || {}, r.body ? { 'Content-Length': Buffer.byteLength(r.body) } : {}), agent: false, timeout: r.timeoutMs || 6000 }, function (rs) { const ch = []; rs.on('data', function (c) { ch.push(c); }); rs.on('end', function () { resolve({ status: rs.statusCode, body: Buffer.concat(ch).toString('utf8') }); }); });
    req.on('timeout', function () { req.destroy(new Error('timeout')); }); req.on('error', reject); if (r.body) req.write(r.body); req.end(); });
}
function lanIpFor(peerIp) {                         // the TV address the speaker can reach: same /24 as the speaker
  const p = String(peerIp || '').split('.').slice(0, 3).join('.'); const ifs = os.networkInterfaces(); let first = '';
  const names = Object.keys(ifs); for (let k = 0; k < names.length; k++) { const l = ifs[names[k]]; for (let j = 0; j < l.length; j++) { const i = l[j]; if (i.family !== 'IPv4' || i.internal) continue; if (i.address.split('.').slice(0, 3).join('.') === p) return i.address; if (!first) first = i.address; } }
  return String(peerIp).indexOf('127.') === 0 ? '127.0.0.1' : first;
}

const COVER_MAX = 4 * 1024 * 1024;
function sniffImage(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (b.slice(0, 3).toString('latin1') === 'GIF') return 'image/gif';
  return null;
}

function createService(opts) {
  const o = Object.assign({ mediaRoot: '/media', devSha: false, now: Date.now, tokenTtlMs: 6 * 3600 * 1000, maxTokens: 64, isLan: defaultIsLan, isLoopback: defaultIsLoopback, idleMs: 10 * 60 * 1000 }, opts || {});
  const tokens = new Map(); const logbuf = []; let served = 0, active = 0; let beat = o.now();
  const L = function (m) { logbuf.push(new Date(o.now()).toISOString().slice(11, 23) + ' ' + m); if (logbuf.length > 300) logbuf.shift(); };

  // volumes: every directory under mediaRoot; identity = the '.device_info_<uuid>' marker at the volume root (the mount NAME is not stable: USBDriveA1 -> USBDriveB1)
  let mountsAt = -1e9, mountsVal = [];
  function mounts() {   // cached for 1 s: every /m request used to list the whole media root twice (audit S-4)
    const n = o.now(); if (n - mountsAt < (o.mountsTtlMs === undefined ? 1000 : o.mountsTtlMs) && n >= mountsAt) return mountsVal; mountsAt = n; mountsVal = mountsScan(); return mountsVal;
  }
  function mountsScan() {
    let names = []; try { names = fs.readdirSync(o.mediaRoot); } catch (e) { return []; }
    return names.filter(function (n) { return n.charAt(0) !== '.'; }).map(function (n) {
      const dir = path.join(o.mediaRoot, n); let entries = []; try { if (!fs.statSync(dir).isDirectory()) return null; entries = fs.readdirSync(dir); } catch (e) { return null; }
      const mk = entries.filter(function (x) { return x.indexOf('.device_info_') === 0; })[0]; return { name: n, dir: dir, volId: mk ? mk.slice('.device_info_'.length) : '' };
    }).filter(Boolean);
  }
  function resolveFile(vol, rel) {
    if (typeof rel !== 'string' || !rel || rel.indexOf('\0') >= 0 || path.isAbsolute(rel)) return { err: 'bad path' };
    const ms = mounts(); let m = ms.filter(function (x) { return x.volId && x.volId === vol; })[0];
    if (!m && !vol && ms.length === 1) m = ms[0];                                     // unmarked single drive
    if (!m) return { err: 'volume not found' };
    const full = path.resolve(m.dir, rel); let real; try { real = fs.realpathSync(full); } catch (e) { return { err: 'not found' }; }
    let root; try { root = fs.realpathSync(m.dir); } catch (e) { return { err: 'volume not found' }; }
    if (real !== root && real.indexOf(root + path.sep) !== 0) return { err: 'path escapes volume' };       // ../ and symlinks
    let st; try { st = fs.statSync(real); } catch (e) { return { err: 'not found' }; } if (!st.isFile()) return { err: 'not a file' };
    return { file: real, size: st.size };
  }
  function json(res, code, obj) { const b = Buffer.from(JSON.stringify(obj)); res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length, 'Cache-Control': 'no-store' }); res.end(b); }
  function readBody(req, cb, max) { const limit = max || 8192; let n = 0; const ch = []; req.on('data', function (c) { n += c.length; if (n > limit) { cb(new Error('too large')); req.destroy(); } else ch.push(c); }); req.on('end', function () { let v; try { v = JSON.parse(Buffer.concat(ch).toString('utf8') || '{}'); } catch (e) { return cb(new Error('bad json')); } cb(null, v !== null && typeof v === 'object' && !Array.isArray(v) ? v : {}); }); }
  const hb = setInterval(function () { const n = o.now(), gap = n - beat; beat = n; if (gap > diag.lagMax) diag.lagMax = gap; if (gap > 2000) L('HEARTBEAT GAP ' + gap + ' ms (event loop was not running)'); }, 500); if (hb.unref) hb.unref();
  const hub = o.localHub || localhub.create({ now: o.now });
  const art = createArt({ json: json, readBody: readBody, now: o.now, log: L, net: o.artNet, sleep: o.artSleep, appVersion: o.appVersion });
  // ---- performance recorder (read through GET /api/diag, loopback only): the service samples itself every 30 s (about 3 h kept); the UI posts its JS heap / DOM size
  const diag = { ring: [], ui: [], startup: null, lagMax: 0 }; const MB = function (n) { return Math.round(n / 1048576 * 10) / 10; };
  // Diagnostics must NEVER be able to stop the service: on the TV some of these calls (they read /proc) can throw, and an exception here at start-up or inside the timer would kill the whole process (1.7.3 did exactly that).
  const safe = function (f, d) { try { const v = f(); return v === undefined ? d : v; } catch (e) { return d; } };
  // Memory: process.memoryUsage() is blocked on the TV (it reads /proc). Order of preference: real RSS from /proc/self/statm, then process.memoryUsage(), then V8's own heap statistics (an approximation, flagged as such).
  function memNow() { const mu = safe(function () { return process.memoryUsage(); }, null); let rss = 0, heap = 0, ext = 0, src = 'none';
    if (mu) { rss = mu.rss; heap = mu.heapUsed; ext = mu.external; src = 'memoryUsage'; }
    else { const hs = safe(function () { return require('v8').getHeapStatistics(); }, null); if (hs) { heap = hs.used_heap_size; ext = hs.malloced_memory || 0; rss = hs.total_heap_size + (hs.malloced_memory || 0); src = 'v8-approx'; } }
    const st = safe(function () { return fs.readFileSync('/proc/self/statm', 'utf8'); }, null); if (st) { const pages = parseInt(String(st).split(' ')[1], 10); if (pages > 0) { rss = pages * 4096; src = 'statm'; } }
    return { rss: rss, heapUsed: heap, external: ext, src: src }; }
  function diagSample() { try { const m = memNow(), c = safe(function () { return process.cpuUsage(); }, { user: 0, system: 0 });
    diag.ring.push({ t: o.now(), memSrc: m.src, rssMB: MB(m.rss), heapMB: MB(m.heapUsed), extMB: MB(m.external), cpuUserMs: Math.round(c.user / 1000), cpuSysMs: Math.round(c.system / 1000), load1: safe(function () { return Math.round(os.loadavg()[0] * 100) / 100; }, 0), freeMB: safe(function () { return MB(os.freemem()); }, 0) }); if (diag.ring.length > 360) diag.ring.shift(); } catch (e) {} }
  diagSample(); const dg = setInterval(diagSample, o.diagMs || 30000); if (dg.unref) dg.unref();
  function diagApi(req, res, u) {
    if (u.pathname === '/api/diag' && req.method === 'GET') return json(res, 200, { version: VERSION, node: process.version, now: o.now(), started: STARTED, totalMB: safe(function () { return MB(os.totalmem()); }, 0), cpus: safe(function () { return os.cpus().length; }, 0), lagMaxMs: diag.lagMax, tokens: tokens.size, served: served, active: active, samples: diag.ring, ui: diag.ui, startup: diag.startup });
    if (u.pathname === '/api/diag/ui' && req.method === 'POST') return readBody(req, function (err, b) { if (err) return json(res, 400, { error: err.message }); const n = function (x) { return Number.isFinite(Number(x)) ? Math.max(0, Math.round(Number(x))) : 0; };
      if (b && b.startup && typeof b.startup === 'object') diag.startup = { dclMs: n(b.startup.dclMs), firstRenderMs: n(b.startup.firstRenderMs), initDoneMs: n(b.startup.initDoneMs), at: o.now() };
      else { diag.ui.push({ t: o.now(), heapMB: MB(n(b.heapUsed)), heapTotalMB: MB(n(b.heapTotal)), heapLimitMB: MB(n(b.heapLimit)), nodes: n(b.nodes), tracks: n(b.tracks) }); if (diag.ui.length > 360) diag.ui.shift(); }
      return json(res, 200, { ok: true }); }, 2048);
    return json(res, 404, { error: 'unknown api' });
  }
  const monsvc = createMonitorService({ json: json, readBody: readBody, now: o.now, log: L, http: o.httpCall || httpCall, fetchImage: o.artFetch, rawRequest: o.rawRequest, playMs: o.monitorPlayMs, idleMs: o.monitorIdleMs, timeoutMs: o.monitorTimeoutMs,
    rediscover: function (r) { return (o.rediscover || ssdpNode.rediscover)(r, o.httpCall || httpCall); }, callbackBase: function (ip) { if (!boundPort) return ''; return 'http://' + (o.tvIp ? o.tvIp(ip) : lanIpFor(ip)) + ':' + boundPort; } });
  const backup = createBackup({ json: json, readBody: readBody, now: o.now });
  const cloud = createCloud({ json: json, readBody: readBody, log: L, now: o.now, net: o.cloudNet, hostAllowed: o.cloudHosts, redirectGuard: o.redirectGuard });
  function sweep() { const t = o.now(); for (const e of Array.from(tokens.entries())) if (e[1].exp < t) tokens.delete(e[0]); while (tokens.size >= o.maxTokens) tokens.delete(tokens.keys().next().value); }   // >= : sweep runs before the new token is added, so the map never exceeds maxTokens (audit K-5)

  function modInfo() { const m = {}; ['dgram', 'os', 'crypto', 'net'].forEach(function (n) { try { m[n] = typeof require(n); } catch (e) { m[n] = 'ERR ' + e.message; } }); try { const ifs = os.networkInterfaces(); m.ifaces = Object.keys(ifs).map(function (n) { return n + ':' + ifs[n].filter(function (i) { return i.family === 'IPv4'; }).map(function (i) { return i.address; }).join(','); }); } catch (e) { m.ifaces = 'ERR ' + e.message; } m.node = process.version; return m; }
  let sess = null, boundPort = 0; const STARTED = o.now(), INSTANCE = crypto.randomBytes(6).toString('hex'); let retired = false;
  function mintToken(t) {                          // the session asks for a fresh URL whenever it (re)starts a track
    if (t.remote) return mintRemote(t);
    const r = resolveFile(String(t.vol || ''), t.rel); if (r.err) throw new Error(r.err);
    sweep(); const token = crypto.randomBytes(12).toString('hex'); const ext = String(t.ext || '').replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase() || 'bin';
    tokens.set(token, { vol: String(t.vol || ''), rel: t.rel, mime: String(t.mime || 'application/octet-stream').slice(0, 64), pn: String(t.pn || '').replace(/[^A-Z0-9_]/g, '').slice(0, 24), ext: ext, exp: o.now() + o.tokenTtlMs });
    return { token: token, path: '/m/' + token + '.' + ext };
  }
  function session() {
    if (retired) throw new Error('retired');
    if (!sess) sess = createSession({ castClient: o.castClient, localHub: hub, localClient: o.localClient, http: o.httpCall || httpCall, now: o.now, pollMs: o.sessionPollMs || 1500,
      urlFor: function (t, renderer) { if (t.direct) return Promise.resolve({ url: t.direct, token: null }); const m = mintToken(t); const host = renderer.kind === 'local' ? '127.0.0.1' : o.tvIp ? o.tvIp(renderer.ip) : lanIpFor(renderer.ip);   /* TV speaker: the UI's own <audio> fetches from this very process */ return Promise.resolve({ url: 'http://' + host + ':' + (o.publicPort || boundPort) + m.path, token: m.token }); },
      release: function (ref) { if (ref && ref.token) tokens.delete(ref.token); },
      rediscover: function (r) { return (o.rediscover || ssdpNode.rediscover)(r, o.httpCall || httpCall); } });
    return sess;
  }
  // ---- network sources. `direct`: the speaker pulls the URL itself (DLNA server). `remote`: we fetch from an authenticated server (WebDAV) and stream it on, because the speaker cannot log in.
  const isHttpUrl = function (u) { return /^https?:\/\/[^\s\/@]+(:\d+)?(\/[^\s]*)?$/i.test(String(u || '')); };
  const remoteBlocked = function (u) { try { return NG.blockedHost(new URL(u).hostname); } catch (e) { return true; } };   // a stored WebDAV/cloud URL may not point at this machine (audit S-1)
  function mintRemote(t) {
    if (!isHttpUrl(t.remote.url) || (o.remoteGuard || remoteBlocked)(t.remote.url)) throw new Error('bad remote url'); sweep(); const token = crypto.randomBytes(12).toString('hex'); const ext = String(t.ext || '').replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase() || 'bin';
    tokens.set(token, { remote: { url: t.remote.url, auth: String(t.remote.auth || '') }, mime: String(t.mime || 'application/octet-stream').slice(0, 64), pn: '', ext: ext, exp: o.now() + o.tokenTtlMs }); return { token: token, path: '/m/' + token + '.' + ext };
  }
  function cleanTrack(t) { const c = cleanLocal(t); if (typeof t.direct === 'string' && t.direct) { if (!isHttpUrl(t.direct)) throw new Error('bad direct url'); c.direct = t.direct; } else if (t.remote && typeof t.remote === 'object') { if (!isHttpUrl(t.remote.url) || (o.remoteGuard || remoteBlocked)(t.remote.url)) throw new Error('bad remote url'); c.remote = { url: String(t.remote.url), auth: String(t.remote.auth || '').slice(0, 600) }; } return c; }
  function cleanLocal(t) { return { id: String(t.id), vol: String(t.vol || ''), rel: String(t.rel || ''), ext: String(t.ext || ''), mime: String(t.mime || ''), pn: String(t.pn || ''), title: String(t.title || ''), artist: String(t.artist || ''), album: String(t.album || ''), dur: Number(t.dur) || 0 }; }
  function sessionApi(req, res, u) {
    if (u.pathname === '/api/session' && req.method === 'GET') return json(res, 200, session().snapshot());
    if (u.pathname === '/api/session/queue' && req.method === 'GET') return json(res, 200, session().queueInfo());
    if (u.pathname === '/api/session/events' && req.method === 'GET') return json(res, 200, { events: session().events() });
    if (req.method !== 'POST') return json(res, 404, { error: 'unknown api' });
    return readBody(req, async function (err, b) {
      if (err) return json(res, err.message === 'too large' ? 413 : 400, { error: err.message });
      try {
        const s = session();
        if (u.pathname === '/api/session/play') {
          const ren = b.renderer || {}, isCast = ren.kind === 'cast', isLocal = ren.kind === 'local'; if (isLocal) { ren.udn = 'local:tv'; ren.ip = '127.0.0.1'; ren.services = []; }
          if (!ren.udn || !ren.ip || (!isCast && !isLocal && !Array.isArray(ren.services)) || !Array.isArray(b.tracks) || !b.tracks.length || b.tracks.length > 2000) return json(res, 400, { error: 'bad session request' });
          if (!/^\d+\.\d+\.\d+\.\d+$/.test(String(ren.ip))) return json(res, 400, { error: 'bad renderer ip' });
          if (isCast && (NG.blockedHost(String(ren.ip)) || !NG.privateLan(String(ren.ip)))) return json(res, 400, { error: 'bad renderer ip' });   // a Cast speaker is a LAN device: private address only, never loopback / link-local / public (audit K-6)
          if (!isCast && !isLocal && (!(NG.privateLan(String(ren.ip)) || NG.blockedHost(String(ren.ip)) && String(ren.ip).indexOf('127.') === 0))) return json(res, 400, { error: 'bad renderer ip' });   // a UPnP speaker: LAN (loopback only for the test speakers; never a public address)
          const castPort = isCast ? Math.floor(Number(ren.port) || 8009) : 0; if (isCast && !(castPort >= 1 && castPort <= 65535)) return json(res, 400, { error: 'bad renderer port' });
          const tracks = b.tracks.map(cleanTrack); const idx = Math.max(0, Math.min(tracks.length - 1, Number(b.index) || 0));
          const services = (Array.isArray(ren.services) ? ren.services : []).filter(function (x) { return x && /^urn:schemas-upnp-org:service:(AVTransport|RenderingControl):\d+$/.test(String(x.type)) && /^http:\/\/\d+\.\d+\.\d+\.\d+(:\d+)?\//.test(String(x.controlUrl)) && String(x.controlUrl).split('/')[2].split(':')[0] === String(ren.ip); /* control URL must be on the speaker itself (audit K-6) */ }).map(function (x) { return { type: String(x.type), controlUrl: String(x.controlUrl) }; });
          const ok = await s.start({ renderer: isLocal ? { udn: 'local:tv', ip: '127.0.0.1', kind: 'local', services: [] } : isCast ? { udn: String(ren.udn).slice(0, 100), ip: String(ren.ip), kind: 'cast', port: castPort, services: [] } : { udn: String(ren.udn), ip: String(ren.ip), services: services }, tracks: tracks, index: idx, startPos: Number(b.startPos) || 0, repeat: ['off', 'all', 'one'].indexOf(b.repeat) >= 0 ? b.repeat : 'off', shuffle: !!b.shuffle });
          L('session start (' + tracks.length + ' tracks) ok=' + ok); return json(res, 200, { ok: ok, state: s.snapshot() });
        }
        if (u.pathname === '/api/session/queue') {
          const op = String(b.op || ''); if (['append', 'next', 'remove', 'move', 'clear', 'jump'].indexOf(op) < 0) return json(res, 400, { error: 'unknown queue op' });
          if ((op === 'append' || op === 'next') && (!Array.isArray(b.tracks) || b.tracks.length > 2000)) return json(res, 400, { error: 'bad tracks' });
          if ((op === 'append' || op === 'next') && s.queue.length >= Q.MAX_ITEMS) return json(res, 413, { error: 'queue full' });
          const ok = await s.queueOp({ op: op, id: String(b.id || ''), to: Number(b.to) || 0, tracks: Array.isArray(b.tracks) ? b.tracks.map(cleanTrack) : [] });
          return json(res, 200, { ok: !!ok, state: s.snapshot() });
        }
        if (u.pathname === '/api/session/cmd') {
          const c = String(b.cmd || ''); let r = false;
          if (c === 'pause') r = await s.pause(); else if (c === 'resume') r = await s.resume(); else if (c === 'stop') r = await s.stop(); else if (c === 'next') r = await s.next(); else if (c === 'prev') r = await s.prev();
          else if (c === 'seek') r = await s.seekTo(Number(b.value) || 0); else if (c === 'volume') r = await s.setVolume(Number(b.value)); else if (c === 'mute') r = await s.setMute(!!b.value); else if (c === 'refreshAudio') { await s.refreshAudio(); r = true; }
          else if (c === 'repeat') r = s.setRepeat(String(b.value)); else if (c === 'shuffle') r = s.setShuffle(!!b.value); else return json(res, 400, { error: 'unknown command' });
          return json(res, 200, { ok: !!r, state: s.snapshot() });
        }
      } catch (e) { L('session api error: ' + e.message); return json(res, /^bad /.test(String(e.message)) ? 400 : 500, { error: String(e.message) }); }
      return json(res, 404, { error: 'unknown api' });
    }, (u.pathname === '/api/session/play' || u.pathname === '/api/session/queue') ? 1536 * 1024 : 8192);   // play and queue-edit requests carry track lists (up to 2000 tracks)
  }

  // Google Cast discovery (service v8): GET /api/cast/scan?ms=4000 -> { devices:[{id,name,model,kind,ip,port,version,instance}], interfaces, packets, errors }. Scan only; one scan at a time (callers share it).
  let castRun = null;
  function castApi(req, res, u) {
    if (req.method !== 'GET') return json(res, 405, { error: 'method' });
    if (!castRun) { const ms = Math.max(500, Math.min(8000, Number(u.searchParams.get('ms')) || 4000)); castRun = Promise.resolve().then(function () { return (o.castScan || castscan.scan)({ timeoutMs: ms }); }).then(function (r) { L('cast scan: ' + ((r && r.devices && r.devices.length) || 0) + ' device(s), ' + ((r && r.packets) || 0) + ' packet(s)'); castRun = null; return r; }, function (e) { castRun = null; throw e; }); }
    return castRun.then(function (r) { json(res, 200, { devices: (r && r.devices) || [], interfaces: (r && r.interfaces) || 0, packets: (r && r.packets) || 0, errors: (r && r.errors) || [] }); }, function (e) { L('cast scan failed'); json(res, 500, { error: 'scan failed' }); });
  }
  // TV speaker ("Loa TV", service v9): the UI's <audio> element polls POST /api/local/sync { boot, epoch, ack, loadSeq, state, position, duration, volume, muted, error } -> { epoch, cmds:[...] }
  function localApi(req, res, u) {
    if (u.pathname !== '/api/local/sync' || req.method !== 'POST') return json(res, 404, { error: 'not found' });
    return readBody(req, function (err, b) { if (err) return json(res, err.message === 'too large' ? 413 : 400, { error: err.message }); json(res, 200, hub.sync(b)); }, 2048);
  }
  function api(req, res, u, ip) {
    if (!o.isLoopback(ip)) { L('api denied for non-loopback peer'); return json(res, 403, { error: 'loopback only' }); }
    if (req.headers.host && !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(req.headers.host)) { L('api denied: unexpected Host header'); return json(res, 403, { error: 'bad host' }); }   // DNS rebinding: a web page reaching 127.0.0.1 under another name
    // CSRF/cross-origin writes (audit K-1): a web page open on the TV can fire a "simple" POST at 127.0.0.1 without any preflight. A custom header forces a preflight, which this service never answers, so only our own app (which sets it) can change state.
    if (req.method === 'POST' && req.headers['x-kutit'] !== '1') { L('api POST denied: missing X-Kutit header'); return json(res, 403, { error: 'missing header' }); }
    if (u.pathname.indexOf('/api/monitor') === 0) return monsvc.api(req, res, u);
    if (u.pathname.indexOf('/api/session') === 0) return sessionApi(req, res, u);
    if (u.pathname.indexOf('/api/cloud/') === 0) return cloud.api(req, res, u);
    if (u.pathname.indexOf('/api/backup/') === 0) return backup.api(req, res, u);
    if (u.pathname.indexOf('/api/art/') === 0) return art.api(req, res, u);
    if (u.pathname === '/api/cast/scan') return castApi(req, res, u);
    if (u.pathname.indexOf('/api/local/') === 0) return localApi(req, res, u);
    if (u.pathname.indexOf('/api/diag') === 0) return diagApi(req, res, u);
    // A newer instance retires older ones: after an update the previous service process can survive for minutes and would otherwise keep controlling the speaker.
    if (u.pathname === '/api/retire' && req.method === 'POST') { retired = true; monsvc.stop(); if (sess) { sess.dispose(); sess = null; } L('retired by a newer instance'); return json(res, 200, { retired: true, instance: INSTANCE }); }
    if (u.pathname === '/api/status' && req.method === 'GET') return json(res, 200, { app: 'grape2play-media', version: VERSION, instance: INSTANCE, started: STARTED, retired: retired, modules: modInfo(), mounts: mounts().map(function (m) { return { name: m.name, volId: m.volId }; }), tokens: tokens.size, served: served, active: active });
    if (u.pathname === '/api/log' && req.method === 'GET') return json(res, 200, { log: logbuf });
    if (u.pathname === '/api/serve' && req.method === 'POST') return readBody(req, function (err, b) {
      if (err) return json(res, err.message === 'too large' ? 413 : 400, { error: err.message });
      const r = resolveFile(String(b.vol || ''), b.rel); if (r.err) { L('serve refused: ' + r.err); return json(res, 404, { error: r.err }); }
      sweep(); const token = crypto.randomBytes(12).toString('hex'); const ext = String(b.ext || '').replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase() || 'bin';
      tokens.set(token, { vol: String(b.vol || ''), rel: b.rel, mime: String(b.mime || 'application/octet-stream').slice(0, 64), pn: String(b.pn || '').replace(/[^A-Z0-9_]/g, '').slice(0, 24), ext: ext, exp: o.now() + o.tokenTtlMs });
      L('serve ok (' + ext + ', ' + r.size + ' bytes)'); return json(res, 200, { token: token, size: r.size, path: '/m/' + token + '.' + ext });
    });
    // Embedded cover art: the library keeps {mime,start,length} of the picture inside the audio file; this serves exactly that byte range (loopback only, size-capped, magic-checked).
    if (u.pathname === '/api/cover' && req.method === 'GET') {
      const q = u.searchParams, start = Number(q.get('start')), len = Number(q.get('len'));
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(len) || start < 0 || len < 16 || len > COVER_MAX) return json(res, 400, { error: 'bad range' });
      if (q.get('cloud')) {                                                           /* cloud track: read the picture range through the signed-in account */
        return cloud.coverBytes(String(q.get('cloud')), q.get('ref'), start, len).then(function (b) { const type = sniffImage(b); if (!type) return json(res, 404, { error: 'not an image' }); res.writeHead(200, { 'Content-Type': type, 'Content-Length': b.length, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }); res.end(b); }, function (e) { L('cloud cover failed: ' + String(e && e.message || e).slice(0, 60)); json(res, 404, { error: 'cloud cover' }); });
      }
      const r = resolveFile(String(q.get('vol') || ''), q.get('rel')); if (r.err) return json(res, 404, { error: r.err });
      if (start + len > r.size) return json(res, 404, { error: 'range outside file' });
      let fd, buf; try { fd = fs.openSync(r.file, 'r'); buf = Buffer.alloc(len); const n = fs.readSync(fd, buf, 0, len, start); if (n !== len) return json(res, 404, { error: 'short read' }); } catch (e) { return json(res, 404, { error: 'read' }); } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (e) {} }
      const type = sniffImage(buf); if (!type) return json(res, 404, { error: 'not an image' });
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': len, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }); return res.end(buf);
    }
    if (u.pathname === '/api/revoke' && req.method === 'POST') return readBody(req, function (err, b) { if (err) return json(res, 400, { error: err.message }); return json(res, 200, { revoked: tokens.delete(String(b.token || '')) }); });
    return json(res, 404, { error: 'unknown api' });
  }

  function media(req, res, u, ip) {
    if (!o.isLan(ip) && !o.isLoopback(ip)) { L('media denied for non-LAN peer'); return json(res, 403, { error: 'LAN only' }); }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Length': 0 }); return res.end(); }
    const m = /^\/m\/([0-9a-f]{24})\.([a-z0-9]{1,8})$/.exec(u.pathname); const t = m ? tokens.get(m[1]) : null;
    if (!t || t.ext !== m[2]) return json(res, 404, { error: 'not found' });
    if (t.exp < o.now()) { tokens.delete(m[1]); return json(res, 410, { error: 'expired' }); }
    if (t.remote) return proxyRemote(req, res, t);
    const r = resolveFile(t.vol, t.rel); if (r.err) { L('media: ' + r.err); return json(res, 404, { error: r.err }); }
    if (o.devSha && u.searchParams.get('sha') === '1') { const h = crypto.createHash('sha256'); const s = fs.createReadStream(r.file); s.on('data', function (c) { h.update(c); }); s.on('end', function () { json(res, 200, { sha256: h.digest('hex'), size: r.size }); }); s.on('error', function () { json(res, 500, { error: 'read' }); }); return; }
    const rg = parseRange(req.headers.range, r.size); let code = 200, start = 0, end = r.size - 1;
    if (rg.type === 'invalid') { res.writeHead(416, { 'Content-Range': 'bytes */' + r.size, 'Content-Length': 0 }); return res.end(); }
    if (rg.type === 'range') { code = 206; start = rg.start; end = rg.end; }
    const len = r.size === 0 ? 0 : end - start + 1;
    const h = { 'Content-Type': t.mime, 'Accept-Ranges': 'bytes', 'Content-Length': len, 'transferMode.dlna.org': 'Streaming', 'contentFeatures.dlna.org': (t.pn ? 'DLNA.ORG_PN=' + t.pn + ';' : '') + 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000' };
    if (code === 206) h['Content-Range'] = 'bytes ' + start + '-' + end + '/' + r.size;
    res.writeHead(code, h); L(req.method + ' ' + t.ext + ' range=' + (req.headers.range || '-') + ' -> ' + code); if (req.method === 'HEAD' || len === 0) return res.end();
    const sock = req.socket; const why = []; sock.once('end', function () { why.push('peer sent FIN (end)'); }); sock.once('error', function (e) { why.push('socket error ' + e.code); }); sock.once('timeout', function () { why.push('socket idle timeout'); });
    active++; let sent = 0; const t0 = o.now(); const rs = fs.createReadStream(r.file, { start: start, end: end, highWaterMark: 65536 });
    let lastData = o.now(); rs.on('data', function (c) { sent += c.length; lastData = o.now(); }); rs.on('error', function (e) { L('read error: ' + e.code); res.destroy(); });
    res.on('close', function () { active--; served++; rs.destroy(); L('closed after ' + sent + '/' + len + ' bytes in ' + (o.now() - t0) + ' ms' + (sent < len ? ' EARLY; last data chunk ' + (o.now() - lastData) + ' ms before close; reasons=[' + why.join(', ') + '] destroyed=' + sock.destroyed + ' remote=' + sock.remoteAddress : '')); });
    rs.pipe(res);
  }

  // Stream a remote (WebDAV) file to the speaker: forward Range/HEAD upstream with the stored credentials, relay status and headers, never log URLs or credentials.
  function proxyRemote(req, res, t, hops) {
    hops = hops || 0; let up; try { up = new URL(t.remote.url); } catch (e) { return json(res, 502, { error: 'bad upstream' }); }
    if (cloud.isAccountAuth(t.remote.auth)) {                      // cloud file: mint a fresh Bearer token for the one allowed provider host, then stream as usual
      if (!cloud.hostAllowed(String(t.remote.auth).slice(6) && (cloud.accounts.get(String(t.remote.auth).slice(6)) || {}).provider, t.remote.url)) { L('cloud proxy: host not allowed'); return json(res, 403, { error: 'host not allowed' }); }
      return cloud.authFor(t.remote.auth).then(function (a) { proxyRemote(req, res, { remote: { url: t.remote.url, auth: a }, mime: t.mime, pn: t.pn, ext: t.ext, hvr: true }, hops); }, function (e) { L('cloud proxy: sign-in failed'); json(res, 403, { error: 'cloud sign-in failed' }); }).catch(function () { if (!res.headersSent) json(res, 502, { error: 'upstream' }); else res.destroy(); });   // never an unhandled rejection (audit S-3)
    }
    const h = { 'User-Agent': 'KutitPlay' }; if (t.remote.auth && !t._noAuth) h.Authorization = t.remote.auth; if (req.headers.range && req.method === 'GET') h.Range = req.headers.range; else if (t.hvr && req.method === 'HEAD') h.Range = 'bytes=0-0';   /* cloud download links often refuse HEAD: ask for one byte and read the size from Content-Range */
    const lib = up.protocol === 'https:' ? https : http; let done = false;
    const ur = lib.request({ lookup: o.lookup || safelookup.lookup, protocol: up.protocol, hostname: up.hostname, port: up.port, path: up.pathname + up.search, method: (t.hvr && req.method === 'HEAD') ? 'GET' : req.method, headers: h, timeout: 20000, rejectUnauthorized: !o.insecureTls }, function (u) {
      if ([301, 302, 303, 307, 308].indexOf(u.statusCode) >= 0 && u.headers.location && hops < 3) { u.resume(); try { const nu = new URL(u.headers.location, up); const bad = (o.redirectGuard || NG.redirectBlocked)(up.toString(), nu.toString()); if (bad) { L('proxy: redirect refused (' + bad + ')'); return json(res, 502, { error: 'redirect refused' }); } const same = nu.origin === up.origin; return proxyRemote(req, res, { remote: { url: nu.toString(), auth: same ? t.remote.auth : '' }, mime: t.mime, pn: t.pn, ext: t.ext, hvr: t.hvr }, hops + 1); } catch (e) { return json(res, 502, { error: 'bad redirect' }); } }
      const code = u.statusCode === 200 || u.statusCode === 206 || u.statusCode === 416 ? u.statusCode : u.statusCode === 404 ? 404 : u.statusCode === 401 || u.statusCode === 403 ? 403 : 502;
      if (code !== 200 && code !== 206) { u.resume(); L('proxy upstream HTTP ' + u.statusCode); res.writeHead(code, { 'Content-Length': 0 }); return res.end(); }
      if (t.hvr && req.method === 'HEAD') { const cr = /\/(\d+)\s*$/.exec(String(u.headers['content-range'] || '')), total = cr ? cr[1] : u.headers['content-length']; u.resume(); const hh = { 'Content-Type': t.mime, 'Accept-Ranges': 'bytes', 'transferMode.dlna.org': 'Streaming', 'contentFeatures.dlna.org': (t.pn ? 'DLNA.ORG_PN=' + t.pn + ';' : '') + 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000' }; if (total) hh['Content-Length'] = total; res.writeHead(200, hh); L('proxy HEAD (via range) size=' + (total || '?') + ' -> 200'); return res.end(); }
      const hd = { 'Content-Type': t.mime, 'Accept-Ranges': 'bytes', 'transferMode.dlna.org': 'Streaming', 'contentFeatures.dlna.org': (t.pn ? 'DLNA.ORG_PN=' + t.pn + ';' : '') + 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000' };
      if (u.headers['content-length']) hd['Content-Length'] = u.headers['content-length']; if (u.headers['content-range']) hd['Content-Range'] = u.headers['content-range'];
      res.writeHead(code, hd); L('proxy ' + req.method + ' range=' + (req.headers.range || '-') + ' -> ' + code); if (req.method === 'HEAD') { u.resume(); return res.end(); }
      active++; u.pipe(res); res.on('close', function () { if (done) return; done = true; active--; served++; u.destroy(); });
    });
    ur.on('timeout', function () { ur.destroy(new Error('upstream timeout')); }); ur.on('error', function (e) { L('proxy error: ' + (e && e.code || 'upstream')); if (!res.headersSent) json(res, 502, { error: 'upstream' }); else res.destroy(); });
    req.on('close', function () { ur.destroy(); }); ur.end();
  }

  function handler(req, res) { try { return handle(req, res); } catch (e) { L('handler error: ' + (e && e.message)); try { if (!res.headersSent) json(res, 500, { error: String(e && e.message) }); else res.destroy(); } catch (z) {} } }   // a request must never take the service down
  function handle(req, res) {
    const ip = (req.socket && req.socket.remoteAddress) || ''; let u; try { u = new URL(req.url, 'http://x'); } catch (e) { return json(res, 400, { error: 'bad url' }); }
    if (u.pathname.indexOf('/api/') === 0) return api(req, res, u, ip);
    if (u.pathname.indexOf('/m/') === 0) return media(req, res, u, ip);
    if (u.pathname.indexOf('/gena/') === 0) { if (!o.isLan(ip) && !o.isLoopback(ip)) return json(res, 403, { error: 'LAN only' }); return monsvc.notify(req, res, u, ip); }
    if (u.pathname.indexOf('/backup/') === 0 || u.pathname.indexOf('/restore/') === 0) { if (!o.isLan(ip) && !o.isLoopback(ip)) return json(res, 403, { error: 'LAN only' }); return backup.lan(req, res, u); }
    if (u.pathname.indexOf('/setup/') === 0) { if (!o.isLan(ip) && !o.isLoopback(ip)) return json(res, 403, { error: 'LAN only' }); return cloud.setup(req, res, u); }
    return json(res, 404, { error: 'not found' });
  }
  const server = http.createServer(handler); server.on('connection', function (s) { s.setTimeout(o.idleMs, function () { s.destroy(); }); }); server.maxConnections = o.maxConnections || 256; server.keepAliveTimeout = 5000; server.headersTimeout = 10000;
  function listen(ports, host) { return new Promise(function (resolve, reject) { let i = 0; const next = function () { if (i >= ports.length) return reject(new Error('no free port')); const p = ports[i++]; const onErr = function (e) { server.removeListener('listening', onOk); if (e.code === 'EADDRINUSE' || e.code === 'EACCES') next(); else reject(e); }; const onOk = function () { server.removeListener('error', onErr); boundPort = server.address().port; resolve(boundPort); }; server.once('error', onErr); server.once('listening', onOk); server.listen(p, host || '0.0.0.0'); }; next(); }); }
  return { instance: INSTANCE, isRetired: function () { return retired; }, server: server, handler: handler, listen: listen, close: function () { clearInterval(hb); monsvc.stop(); if (sess) sess.dispose(); try { server.close(); } catch (e) {} }, tokens: tokens, mounts: mounts, resolveFile: resolveFile, log: logbuf, VERSION: VERSION };
}
module.exports = { createService: createService, VERSION: VERSION, lanIpFor: lanIpFor };
