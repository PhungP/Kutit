'use strict';
// Online cover search for the UI (loopback only), started by the user. Sends ONLY the search text (and artist/album hints) to MusicBrainz, Deezer and iTunes Search; no key, no account.
// The TV service makes the requests (no browser CORS limits, can set the User-Agent MusicBrainz asks for). Node 12 syntax.
const A = require('../core/artsearch.js'); const { defaultNet } = require('./cloudsvc.js');
const MB_GAP = 1100, TTL = 10 * 60 * 1000, MAX_CACHE = 50;
function createArt(o) {
  const net = o.net || defaultNet(), now = o.now || Date.now, sleep = o.sleep || function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }, L = o.log || function () {}, json = o.json, readBody = o.readBody;
  const UA = 'KutitPlay/' + (o.appVersion || '1.7') + ' ( https://github.com/PhungP/Kutit )', cache = new Map(); let mbLast = 0, mbQueue = Promise.resolve();
  const get = function (url, extra) { return net.request({ url: url, method: (extra && extra.method) || 'GET', headers: { 'User-Agent': UA, Accept: 'application/json' }, timeoutMs: 8000, maxBytes: 512 * 1024 }); };
  const parse = function (r) { if (r.status !== 200) throw new Error('HTTP ' + r.status); return JSON.parse(r.body.toString('utf8')); };
  // MusicBrainz asks for at most one request per second: serialise and space them
  function mbGet(url) { const run = function () { const wait = Math.max(0, mbLast + MB_GAP - now()); return sleep(wait).then(function () { mbLast = now(); return get(url); }).then(function (r) { if (r.status !== 503) return r; return sleep(MB_GAP + 400).then(function () { mbLast = now(); return get(url); }); }); }; /* 503 = MusicBrainz rate limit: wait once and retry */ const p = mbQueue.then(run, run); mbQueue = p.then(function () {}, function () {}); return p; }
  const exists = function (c) { return get(c.full, { method: 'HEAD' }).then(function (r) { return r.status === 200 || r.status === 307 || r.status === 302; }, function () { return false; }); };
  async function search(b) {
    const q = A.clip(b.q, 120), hints = { artist: A.clip(b.artist), album: A.clip(b.album) }; if (!q && !hints.album) throw new Error('empty query');
    const key = JSON.stringify([q, hints.artist, hints.album]), c = cache.get(key); if (c && now() - c.at < TTL) return c.v; const errors = {};
    const src = {
      MusicBrainz: function () { return mbGet(A.mbUrl(q, hints)).then(parse).then(A.parseMb).then(function (l) { return Promise.all(l.map(exists)).then(function (ok) { return l.filter(function (x, i) { return ok[i]; }).map(function (x) { delete x.needsCheck; return x; }); }); }); },
      Deezer: function () { const first = get(A.dzUrl(q, hints)).then(parse).then(A.parseDz); return first.then(function (l) { return l.length || hints.album ? l : get(A.dzTrackUrl(q)).then(parse).then(A.parseDz); }); },
      iTunes: function () { return get(A.itUrl(q, hints)).then(parse).then(A.parseIt); },
    };
    const lists = await Promise.all(Object.keys(src).map(function (k) { return src[k]().catch(function (e) { errors[k] = String(e && e.message || e).slice(0, 80); L('cover search: ' + k + ' failed'); return []; }); }));
    const out = { candidates: A.merge(lists, 8), errors: errors }; if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value); if (out.candidates.length || !Object.keys(errors).length) cache.set(key, { at: now(), v: out }); return out;
  }
  function api(req, res, u) {
    if (u.pathname !== '/api/art/search' || req.method !== 'POST') return json(res, 404, { error: 'unknown api' });
    return readBody(req, function (err, b) { if (err) return json(res, 400, { error: err.message }); search(b || {}).then(function (r) { json(res, 200, r); }, function (e) { json(res, 400, { error: String(e && e.message || e) }); }); }, 4096);
  }
  return { api: api, search: search };
}
module.exports = { createArt: createArt };
