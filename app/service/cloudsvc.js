'use strict';
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";   // phone pages (audit SEC-6): inline code only, nothing external, no framing
// Cloud accounts for the TV service (Node 12; no ?. / ??): token refresh, authenticated fetch for the UI's scanner, and the phone pairing page.
// Secrets (client secret, refresh/access tokens) live only in memory here and are never logged or returned by the status calls.
const https = require('https'), http = require('http'), crypto = require('crypto'), os = require('os');
const C = require('../core/cloud.js');
const NG = require('../core/netguard.js');
const PAGE = require('./cloudpage.js');

const PAIR_TTL = 15 * 60 * 1000, MAX_PAIRS = 4, MAX_TEXT = 4 * 1024 * 1024, MAX_BYTES = 8 * 1024 * 1024;

function defaultNet() {
  // request({url, method, headers, body, timeoutMs, maxBytes}) -> {status, headers, body:Buffer}
  return { request: function (r) { return new Promise(function (resolve, reject) {
    let u; try { u = new URL(r.url); } catch (e) { return reject(new Error('bad url')); } const lib = u.protocol === 'https:' ? https : http; let n = 0; const ch = []; let fin = false;
    const req = lib.request({ protocol: u.protocol, hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: r.method || 'GET', headers: Object.assign({ 'User-Agent': 'KutitPlay' }, r.headers || {}, r.body ? { 'Content-Length': Buffer.byteLength(r.body) } : {}), timeout: r.timeoutMs || 20000, agent: false }, function (res) {
      res.on('data', function (c) { n += c.length; if (n > (r.maxBytes || MAX_TEXT)) { if (!fin) { fin = true; reject(new Error('response too large')); } req.destroy(); } else ch.push(c); });
      res.on('end', function () { if (!fin) { fin = true; resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(ch) }); } });
      res.on('error', function (e) { if (!fin) { fin = true; reject(e); } }); });
    req.on('timeout', function () { req.destroy(new Error('timeout')); }); req.on('error', function (e) { if (!fin) { fin = true; reject(e); } }); if (r.body) req.write(r.body); req.end(); }); } };
}

function createCloud(o) {
  const net = o.net || defaultNet(), now = o.now || Date.now, L = o.log || function () {}, json = o.json, readBody = o.readBody, hostAllowed = o.hostAllowed || C.hostAllowed;
  const accounts = new Map(), pairs = new Map(); let seq = 0;
  const post = function (url, formObj) { return net.request({ url: url, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: C.form(formObj), timeoutMs: 15000, maxBytes: 256 * 1024 }).then(function (r) { let j = null; try { j = JSON.parse(r.body.toString('utf8')); } catch (e) {} return { status: r.status, json: j }; }); };
  const sweep = function () { const t = now(); pairs.forEach(function (p, k) { if (p.exp < t) { if (p.timer) clearTimeout(p.timer); pairs.delete(k); } }); };
  const idOkAcc = function (s) { return /^[\w\-]{3,64}$/.test(String(s || '')); };

  // ---- accounts and tokens
  function register(a) {
    if (!a || !idOkAcc(a.id) || !C.isProvider(a.provider) || !C.idOk(a.clientId) || typeof a.refreshToken !== 'string' || a.refreshToken.length < 8) throw new Error('bad account');
    if (a.provider === 'onedrive' && a.tenant && !C.tenantOk(a.tenant)) throw new Error('bad tenant');
    const old = accounts.get(a.id), same = old && old.refreshToken === a.refreshToken && old.clientId === a.clientId;
    accounts.set(a.id, { id: a.id, provider: a.provider, clientId: a.clientId, clientSecret: String(a.clientSecret || '').slice(0, 256), tenant: String(a.tenant || 'common'), refreshToken: a.refreshToken, access: same ? old.access : '', exp: same ? old.exp : 0, error: '', busy: null });
  }
  function token(id) {
    const a = accounts.get(id); if (!a) return Promise.reject(new Error('cloud: tài khoản chưa đăng ký'));
    if (a.access && a.exp - 60000 > now()) return Promise.resolve(a.access); if (a.busy) return a.busy;
    a.busy = C.refresh(a.provider, post, a).then(function (t) { a.access = t.accessToken; a.exp = now() + t.expiresIn * 1000; if (t.refreshToken) a.refreshToken = t.refreshToken; a.error = ''; a.busy = null; return a.access; }, function (e) { a.busy = null; a.error = String(e && e.message || e).replace(/^cloud: /, ''); L('cloud token refresh failed for ' + a.provider + (e && e.fatal ? ' (sign-in no longer valid)' : '')); throw e; });
    return a.busy;
  }
  function latestRefresh(id) { const a = accounts.get(id); return a ? a.refreshToken : ''; }
  // authenticated one-shot request for the scanner; follows <=3 redirects and drops the Bearer on a host change
  async function fetchFor(id, r) {
    const a = accounts.get(id); if (!a) throw new Error('cloud: tài khoản chưa đăng ký'); let url = String(r.url || ''); if (!hostAllowed(a.provider, url)) throw new Error('cloud: địa chỉ không được phép');
    const wantBytes = !!r.bytes; let tok = await token(id), withAuth = true, first = new URL(url).origin;
    for (let hop = 0; hop < 4; hop++) {
      const h = {}; if (r.headers && r.headers.Range) h.Range = String(r.headers.Range).slice(0, 64); if (withAuth) h.Authorization = 'Bearer ' + tok;
      let res = await net.request({ url: url, method: r.method === 'HEAD' ? 'HEAD' : 'GET', headers: h, timeoutMs: Math.min(30000, Number(r.timeoutMs) || 20000), maxBytes: wantBytes ? MAX_BYTES : MAX_TEXT });
      if (res.status === 401 && withAuth && hop === 0) { a.access = ''; tok = await token(id); res = await net.request({ url: url, method: 'GET', headers: Object.assign({}, h, { Authorization: 'Bearer ' + tok }), timeoutMs: 20000, maxBytes: wantBytes ? MAX_BYTES : MAX_TEXT }); }
      if ([301, 302, 303, 307, 308].indexOf(res.status) >= 0 && res.headers.location) { const nu = new URL(res.headers.location, url); if (nu.protocol !== 'https:' && nu.protocol !== 'http:') throw new Error('cloud: chuyển hướng không hợp lệ'); if ((o.redirectGuard || NG.redirectBlocked)(url, nu.toString())) throw new Error('cloud: chuyển hướng bị từ chối'); if (nu.origin !== first) withAuth = false; url = nu.toString(); continue; }
      return wantBytes ? { status: res.status, b64: res.body.toString('base64') } : { status: res.status, body: res.body.toString('utf8') };
    }
    throw new Error('cloud: quá nhiều chuyển hướng');
  }
  // embedded picture of a cloud file: only the picture's byte range is fetched. ref = provider file id.
  async function coverBytes(id, ref, start, len) {
    const a = accounts.get(id); if (!a) throw new Error('unknown account'); if (!/^[\w!.~\-]{3,200}$/.test(String(ref || ''))) throw new Error('bad ref'); if (!Number.isSafeInteger(start) || !Number.isSafeInteger(len) || start < 0 || len < 16 || len > 4 * 1024 * 1024) throw new Error('bad range');
    const r = await fetchFor(id, { url: C.fileUrl(a.provider, ref), headers: { Range: 'bytes=' + start + '-' + (start + len - 1) }, bytes: true, timeoutMs: 25000 }); if (r.status !== 206 && r.status !== 200) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(r.b64, 'base64'); return r.status === 200 ? buf.slice(start, start + len) : buf;
  }
  // proxy helper: the Authorization header for a track whose auth is "cloud:<account id>"
  function authFor(ref) { const id = String(ref || '').replace(/^cloud:/, ''); return token(id).then(function (t) { return 'Bearer ' + t; }); }

  // ---- pairing from a phone
  function newPair(b) {
    sweep(); if (!C.isProvider(b.provider)) throw new Error('bad provider'); if (pairs.size >= MAX_PAIRS) { const k = pairs.keys().next().value; const p = pairs.get(k); if (p && p.timer) clearTimeout(p.timer); pairs.delete(k); }
    const tok = crypto.randomBytes(12).toString('hex'); pairs.set(tok, { provider: b.provider, lang: PAGE.langOf(b.lang), state: 'idle', exp: now() + PAIR_TTL, tries: 0, error: '' }); return tok;
  }
  const publicState = function (p) { return { provider: p.provider, lang: p.lang, state: p.state, userCode: p.userCode || '', verifyUrl: p.verifyUrl || '', authUrl: p.authUrl || '', error: p.error || '', ttl: Math.max(0, Math.round((p.exp - now()) / 1000)) }; };
  function pairOf(tok) { sweep(); const p = pairs.get(tok); return p || null; }
  function schedulePoll(tok, p, delayMs) {
    p.timer = setTimeout(async function () {
      p.timer = null; if (!pairs.has(tok) || p.state !== 'wait-device') return; if (now() > p.deviceExp) { p.state = 'error'; p.error = 'expired'; return; }
      let r; try { r = await C.od.devicePoll(post, { clientId: p.clientId, tenant: p.tenant, deviceCode: p.deviceCode }); } catch (e) { r = { status: 'pending' }; }       // a network blip must not kill the sign-in
      if (!pairs.has(tok) || p.state !== 'wait-device') return;
      if (r.status === 'ok') return finish(tok, p, { provider: 'onedrive', clientId: p.clientId, clientSecret: '', tenant: p.tenant, refreshToken: r.tokens.refreshToken, accessToken: r.tokens.accessToken, expiresIn: r.tokens.expiresIn });
      if (r.status === 'error') { p.state = 'error'; p.error = r.error; L('onedrive device sign-in failed: ' + r.error); return; }
      p.interval = r.status === 'slow' ? p.interval + 5 : p.interval; schedulePoll(tok, p, p.interval * 1000);
    }, delayMs); if (p.timer.unref) p.timer.unref();
  }
  async function finish(tok, p, acc) {
    const probe = { text: function (q) { return net.request({ url: q.url, method: 'GET', headers: { Authorization: 'Bearer ' + acc.accessToken }, timeoutMs: 10000, maxBytes: 256 * 1024 }).then(function (r) { return { status: r.status, body: r.body.toString('utf8') }; }); } };
    let who = ''; try { who = await C.whoAmI(acc.provider, probe); } catch (e) {}
    if (!acc.refreshToken) { p.state = 'error'; p.error = 'no refresh token'; return; }
    p.result = { provider: acc.provider, clientId: acc.clientId, clientSecret: acc.clientSecret, tenant: acc.tenant, refreshToken: acc.refreshToken, who: who }; p.state = 'done'; p.exp = now() + 5 * 60 * 1000; L(acc.provider + ' sign-in completed');
  }
  async function pairStart(tok, b) {
    const p = pairOf(tok); if (!p) return { code: 410, error: 'expired' }; if (p.state !== 'idle' && p.state !== 'error') return { code: 409, error: 'already started' }; p.error = ''; const clientId = String(b.clientId || '').trim();
    if (!C.idOk(clientId)) return { code: 400, error: 'client id' };
    try {
      if (p.provider === 'onedrive') { const tenant = String(b.tenant || 'common').trim() || 'common'; if (!C.tenantOk(tenant)) return { code: 400, error: 'tenant' };
        const d = await C.od.deviceStart(post, { clientId: clientId, tenant: tenant }); if (!/^https:\/\//.test(d.verifyUrl)) d.verifyUrl = 'https://microsoft.com/devicelogin'; Object.assign(p, { clientId: clientId, tenant: tenant, deviceCode: d.deviceCode, userCode: d.userCode, verifyUrl: d.verifyUrl, interval: d.interval, deviceExp: now() + d.expiresIn * 1000, state: 'wait-device' }); schedulePoll(tok, p, d.interval * 1000); }
      else { const secret = String(b.clientSecret || '').trim(); if (secret.length < 8 || secret.length > 256) return { code: 400, error: 'client secret' }; const k = C.pkce(crypto); Object.assign(p, { clientId: clientId, clientSecret: secret, verifier: k.verifier, gstate: k.state, authUrl: C.gd.authUrl({ clientId: clientId, challenge: k.challenge, state: k.state }), state: 'wait-paste' }); }
    } catch (e) { p.state = 'error'; p.error = String(e.message).replace(/^cloud: /, ''); return { code: 400, error: p.error }; }
    return { code: 200, state: publicState(p) };
  }
  async function pairFinish(tok, b) {
    const p = pairOf(tok); if (!p) return { code: 410, error: 'expired' }; if (p.provider !== 'gdrive' || p.state !== 'wait-paste') return { code: 409, error: 'not waiting' }; if (++p.tries > 6) { p.state = 'error'; p.error = 'too many tries'; return { code: 429, error: p.error }; }
    const r = C.gd.parseRedirect(String(b.redirect || '').slice(0, 2000), p.gstate); if (r.error) return { code: 400, error: r.error };
    try { const t = await C.gd.exchange(post, { code: r.code, clientId: p.clientId, clientSecret: p.clientSecret, verifier: p.verifier }); await finish(tok, p, { provider: 'gdrive', clientId: p.clientId, clientSecret: p.clientSecret, tenant: '', refreshToken: t.refreshToken, accessToken: t.accessToken }); }
    catch (e) { return { code: 400, error: String(e.message).replace(/^cloud: /, '') }; }
    return { code: 200, state: publicState(p) };
  }

  // ---- HTTP: phone page (LAN) and control API (loopback; the caller already checked)
  function setup(req, res, u) {
    const m = /^\/setup\/([0-9a-f]{24})(?:\/(status|start|finish))?$/.exec(u.pathname); if (!m) return json(res, 404, { error: 'not found' }); const p = pairOf(m[1]);
    if (!p) { if (!m[2]) { res.writeHead(410, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'Cache-Control': 'no-store' }); return res.end(PAGE.expired(PAGE.langOf(u.searchParams.get('lang')))); } return json(res, 410, { error: 'expired' }); }
    if (!m[2] && req.method === 'GET') { const lang = PAGE.langOf(u.searchParams.get('lang') || p.lang); const b = Buffer.from(PAGE.html(p.provider, lang, publicState(p))); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }); return res.end(b); }
    if (m[2] === 'status' && req.method === 'GET') return json(res, 200, publicState(p));
    if (req.method !== 'POST' || (m[2] !== 'start' && m[2] !== 'finish')) return json(res, 405, { error: 'method' });
    return readBody(req, async function (err, b) { if (err) return json(res, 400, { error: err.message }); try { const r = m[2] === 'start' ? await pairStart(m[1], b) : await pairFinish(m[1], b); return json(res, r.code, r.state || { error: r.error }); } catch (e) { L('setup error: ' + (e && e.message)); return json(res, 500, { error: 'internal' }); } });
  }
  function api(req, res, u) {
    const p = u.pathname;
    if (p === '/api/cloud/tokens' && req.method === 'GET') return json(res, 200, { tokens: Array.from(accounts.values()).map(function (x) { return { id: x.id, refreshToken: x.refreshToken }; }) });   // loopback only: lets the UI keep a rotated refresh token
    if (p === '/api/cloud/status' && req.method === 'GET') return json(res, 200, { accounts: Array.from(accounts.values()).map(function (a) { return { id: a.id, provider: a.provider, ok: !a.error, error: a.error }; }) });
    let m = /^\/api\/cloud\/pair\/([0-9a-f]{24})$/.exec(p);
    if (m && req.method === 'GET') { const q = pairOf(m[1]); if (!q) return json(res, 410, { error: 'expired' }); const out = publicState(q); if (q.state === 'done' && q.result) { out.result = q.result; pairs.delete(m[1]); } return json(res, 200, out); }
    m = /^\/api\/cloud\/pair\/([0-9a-f]{24})\/cancel$/.exec(p); if (m && req.method === 'POST') { const q = pairs.get(m[1]); if (q && q.timer) clearTimeout(q.timer); pairs.delete(m[1]); return json(res, 200, { ok: true }); }
    if (req.method !== 'POST') return json(res, 404, { error: 'unknown api' });
    return readBody(req, async function (err, b) {
      if (err) return json(res, err.message === 'too large' ? 413 : 400, { error: err.message });
      try {
        if (p === '/api/cloud/pair/new') { const tok = newPair(b); const ips = []; const ifs = os.networkInterfaces(); Object.keys(ifs).forEach(function (n) { ifs[n].forEach(function (i) { if (i.family === 'IPv4' && !i.internal) ips.push(i.address); }); });
          return json(res, 200, { token: tok, path: '/setup/' + tok, ttl: PAIR_TTL / 1000, ips: ips }); }
        if (p === '/api/cloud/register') { register(b); return json(res, 200, { ok: true }); }
        if (p === '/api/cloud/forget') { accounts.delete(String(b.id || '')); return json(res, 200, { ok: true }); }
        if (p === '/api/cloud/fetch') { const r = await fetchFor(String(b.id || ''), b); return json(res, 200, r); }
      } catch (e) { return json(res, 400, { error: String(e && e.message || e) }); }
      return json(res, 404, { error: 'unknown api' });
    }, 16 * 1024);
  }
  return { api: api, setup: setup, coverBytes: coverBytes, register: register, token: token, authFor: authFor, fetchFor: fetchFor, latestRefresh: latestRefresh, accounts: accounts, pairs: pairs, isAccountAuth: function (a) { return /^cloud:[\w\-]{3,64}$/.test(String(a || '')); }, hostAllowed: hostAllowed };
}
module.exports = { createCloud: createCloud, defaultNet: defaultNet };
