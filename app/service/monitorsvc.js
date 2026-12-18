'use strict';
// UPnP Now Playing monitor inside the TV service (Node 12): owns ONE monitor (core/upnpmonitor.js), the album-art fetch/cache and the optional GENA subscription.
// Loopback API (called by the UI): POST /api/monitor/start {renderer}, POST /api/monitor/stop, GET /api/monitor, POST /api/monitor/cmd {name, arg}, GET /api/monitor/art?k=<key>.
// LAN callback: NOTIFY /gena/<token> (the renderer's own address only). Nothing here sets a media URI or starts playback on its own.
const http = require('http'), https = require('https'), crypto = require('crypto');
const M = require('../core/upnpmonitor.js'), NG = require('../core/netguard.js'), upnp = require('../core/upnp.js');

const ART_MAX = 2 * 1024 * 1024;
function sniff(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (b.length > 3 && b.slice(0, 3).toString('latin1') === 'GIF') return 'image/gif';
  return null;
}
// GET one image: LAN address only (checked by the cache), no redirects, size cap, short timeout. Never logs the address.
function fetchImage(url) {
  return new Promise(function (resolve, reject) {
    let u; try { u = new URL(url); } catch (e) { return reject(e); }
    const lib = u.protocol === 'https:' ? https : http; const ch = []; let n = 0, done = false;
    const fin = function (f, v) { if (done) return; done = true; f(v); };
    const req = lib.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: 'GET', headers: { 'User-Agent': 'KutitPlay', Accept: 'image/*' }, agent: false, timeout: 6000, rejectUnauthorized: false }, function (rs) {
      if (rs.statusCode !== 200) { rs.resume(); return fin(reject, new Error('HTTP ' + rs.statusCode)); }
      rs.on('data', function (c) { n += c.length; if (n > ART_MAX) { req.destroy(); return fin(reject, new Error('too large')); } ch.push(c); });
      rs.on('end', function () { const b = Buffer.concat(ch); const t = sniff(b); if (!t) return fin(reject, new Error('not an image')); fin(resolve, { type: t, bytes: b }); });
      rs.on('error', function (e) { fin(reject, e); });
    });
    req.on('timeout', function () { req.destroy(new Error('timeout')); }); req.on('error', function (e) { fin(reject, e); }); req.end();
  });
}
// SUBSCRIBE / UNSUBSCRIBE (methods node's http client allows). -> {status, headers}
function rawRequest(r) {
  return new Promise(function (resolve, reject) {
    let u; try { u = new URL(r.url); } catch (e) { return reject(e); }
    const req = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: r.method, headers: r.headers || {}, agent: false, timeout: r.timeoutMs || 6000 }, function (rs) { rs.resume(); rs.on('end', function () { resolve({ status: rs.statusCode, headers: rs.headers }); }); });
    req.on('timeout', function () { req.destroy(new Error('timeout')); }); req.on('error', reject); req.end();
  });
}

function createMonitorService(o) {
  const now = o.now || Date.now; const log = o.log || function () {};
  const artCache = M.createArtCache({ fetchImage: o.fetchImage || fetchImage, now: now });
  const request = o.rawRequest || rawRequest;
  let sub = null, renewT = null, token = '', client = '';   // client: the renderer address a NOTIFY must come from
  const mon = M.createMonitor({ http: o.http, now: now, setTimer: o.setTimer, clearTimer: o.clearTimer, playMs: o.playMs, idleMs: o.idleMs, eventMs: o.eventMs, timeoutMs: o.timeoutMs, failLimit: o.failLimit, rediscoverMs: o.rediscoverMs, log: log,
    rediscover: function (r) { return Promise.resolve(o.rediscover ? o.rediscover(r) : null).then(function (nr) { if (!nr) return nr; const old = r.services || []; nr.services = (nr.services || []).map(function (s) { const p = old.filter(function (x) { return x.type === s.type; })[0]; return p && p.eventSubUrl && !s.eventSubUrl ? Object.assign({}, s, { eventSubUrl: p.eventSubUrl }) : s; }); return nr; }); },
    onRenderer: function (r) { client = r.ip || client; resubscribe(); } });

  const lanHost = o.lanHost || function (h) { return NG.privateLan(h) && !NG.blockedHost(h); };
  function clean(r) {   // the UI names the renderer; every address must be a LAN device (this API must not become a way to poke 127.0.0.1 or the internet)
    if (!r || typeof r !== 'object' || typeof r.udn !== 'string' || !Array.isArray(r.services)) throw new Error('bad renderer');
    const services = r.services.slice(0, 8).map(function (s) { const c = { type: String(s.type || ''), controlUrl: String(s.controlUrl || '') }; if (s.eventSubUrl) c.eventSubUrl = String(s.eventSubUrl); return c; });
    for (let i = 0; i < services.length; i++) { const s = services[i]; for (const k of ['controlUrl', 'eventSubUrl']) { if (!s[k]) continue; let u; try { u = new URL(s[k]); } catch (e) { throw new Error('bad address'); } if (u.protocol !== 'http:' || !lanHost(u.hostname)) throw new Error('address not on the LAN'); } }
    const ip = String(r.ip || ''); if (ip && !lanHost(ip)) throw new Error('address not on the LAN');
    return { udn: r.udn.slice(0, 200), name: String(r.name || '').slice(0, 80), ip: ip, location: r.location && /^http:\/\//i.test(r.location) ? String(r.location) : '', services: services };
  }
  function unsubscribe() { if (renewT) { (o.clearTimer || clearTimeout)(renewT); renewT = null; } const s = sub; sub = null; if (s) request({ url: s.url, method: 'UNSUBSCRIBE', headers: { SID: s.sid }, timeoutMs: 3000 }).catch(function () {}); }
  async function subscribe() {
    const r = mon.current(); if (!r || !o.callbackBase) return; const av = upnp.findService({ services: r.services }, 'AVTransport'); if (!av || !av.eventSubUrl) return;
    const base = o.callbackBase(r.ip); if (!base) return; if (!token) token = crypto.randomBytes(10).toString('hex'); client = r.ip || '';
    try { const rs = await request({ url: av.eventSubUrl, method: 'SUBSCRIBE', headers: { CALLBACK: '<' + base + '/gena/' + token + '>', NT: 'upnp:event', TIMEOUT: 'Second-300' }, timeoutMs: 6000 });
      if (rs.status !== 200 || !rs.headers.sid) { log('monitor: renderer refused event subscription (HTTP ' + rs.status + '); polling only'); return; }
      const m = /Second-(\d+)/i.exec(String(rs.headers.timeout || '')), secs = m ? Math.max(30, Number(m[1])) : 300; sub = { sid: String(rs.headers.sid), url: av.eventSubUrl };
      renewT = (o.setTimer || setTimeout)(function () { renewT = null; const s = sub; sub = null; if (!s) return; request({ url: s.url, method: 'UNSUBSCRIBE', headers: { SID: s.sid }, timeoutMs: 3000 }).catch(function () {}).then(function () { if (mon.isRunning()) return subscribe(); }); }, Math.floor(secs * 0.6 * 1000)); if (renewT.unref) renewT.unref();
      log('monitor: event subscription active');
    } catch (e) { log('monitor: no event subscription (' + (e && e.message) + '); polling only'); }
  }
  function resubscribe() { unsubscribe(); subscribe(); }
  function stopAll() { unsubscribe(); mon.stop(); token = ''; client = ''; }

  function artFor(key) { const u = mon.artUri(); if (!u || !key || hashOf(u) !== key) return Promise.resolve({ ok: false, reason: 'unknown' }); return artCache.get(u); }
  const hashOf = function (u) { let h = 5381; for (let i = 0; i < u.length; i++) h = ((h << 5) + h + u.charCodeAt(i)) >>> 0; return h.toString(36); };

  function api(req, res, u) {
    const send = o.json, p = u.pathname;
    if (p === '/api/monitor' && req.method === 'GET') return send(res, 200, mon.snapshot());
    if (p === '/api/monitor/art' && req.method === 'GET') return artFor(u.searchParams.get('k') || '').then(function (a) { if (!a.ok) return send(res, 404, { error: a.reason }); res.writeHead(200, { 'Content-Type': a.type, 'Content-Length': a.bytes.length, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); res.end(a.bytes); });
    if (req.method !== 'POST') return send(res, 404, { error: 'unknown api' });
    return o.readBody(req, function (err, b) {
      if (err) return send(res, err.message === 'too large' ? 413 : 400, { error: err.message });
      if (p === '/api/monitor/start') { let r; try { r = clean(b.renderer); } catch (e) { return send(res, 400, { error: e.message }); } const was = mon.current(); const out = mon.start(r); if (!out.ok) return send(res, 400, { error: out.error }); if (!out.already || !was) resubscribe(); return send(res, 200, mon.snapshot()); }
      if (p === '/api/monitor/stop') { stopAll(); return send(res, 200, mon.snapshot()); }
      if (p === '/api/monitor/cmd') { return mon.command(String(b.name || ''), b.arg).then(function (r) { send(res, 200, Object.assign({ result: r }, { snapshot: mon.snapshot() })); }, function () { send(res, 500, { error: 'command failed' }); }); }
      return send(res, 404, { error: 'unknown api' });
    }, 1024);
  }
  // LAN side: a renderer's event. Accepted only from the monitored renderer's own address with our token in the path and the SID it was given.
  function notify(req, res, u, ip) {
    const peer = String(ip || '').replace(/^::ffff:/, ''); const reply = function (c) { res.writeHead(c, { 'Content-Length': 0 }); res.end(); };
    if (req.method !== 'NOTIFY' || !token || u.pathname !== '/gena/' + token || !sub || !client || peer !== client || String(req.headers.sid || '') !== sub.sid) return reply(412);
    const ch = []; let n = 0; req.on('data', function (c) { n += c.length; if (n > 256 * 1024) { req.destroy(); } else ch.push(c); });
    req.on('end', function () { reply(200); try { mon.onEvent(Buffer.concat(ch).toString('utf8')); } catch (e) {} });
  }
  return { api: api, notify: notify, monitor: mon, artCache: artCache, stop: stopAll, hashOf: hashOf, _sub: function () { return sub; } };
}
module.exports = { createMonitorService: createMonitorService, fetchImage: fetchImage, sniff: sniff };
