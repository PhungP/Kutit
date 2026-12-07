'use strict';
// Google Cast player for the background service: a CASTV2 client (TLS, port 8009) wrapped in the SAME interface as the UPnP AVTransport client (setUri/play/pause/stop/seek/transportInfo/
// positionInfo/getVolume/setVolume/getMute/setMute) so session.js drives a Cast device exactly like a UPnP renderer. The device fetches the ORIGINAL file from this TV over HTTP (no transcoding);
// we only tell it what to load. Results are { ok:true, ... } or { ok:false, kind:'network'|'fault', ... } like the UPnP client, so session.js and its recovery logic are reused unchanged.
// The device certificate is self-signed by design, so it is not verified (LAN only, the same trust level as plain-HTTP UPnP). Node 12 safe.
const tls = require('tls');
const C = require('../core/castv2.js');

// formats the Default Media Receiver can play; anything else (DSD, WMA, unknown) is refused up front with a clear message instead of a silent failure on the device
const OK_MIME = /^audio\/(mpeg|mp3|flac|x-flac|mp4|x-m4a|aac|aacp|ogg|opus|wav|x-wav|vnd\.wave|webm)$/i;
const sleep = ms => new Promise(function (r) { setTimeout(r, ms); });
const net = function (e) { return { ok: false, kind: 'network', error: String((e && e.message) || e).slice(0, 80) }; };
const fault = function (code, description) { return { ok: false, kind: 'fault', fault: { code: code, description: String(description).slice(0, 120) } }; };

// o: { host, port = 8009, log(fn), now, timeoutMs = 8000 (per request), loadTimeoutMs = 15000, heartbeatMs = 5000, deadMs = 15000, connect(cb) -> socket (tests) }
function create(o) {
  const host = o.host, port = o.port || 8009, log = o.log || function () {}, now = o.now || Date.now, reqTimeout = o.timeoutMs || 8000, loadTimeout = o.loadTimeoutMs || 15000, hbMs = o.heartbeatMs || 5000, deadMs = o.deadMs || 15000;
  const connectFn = o.connect || function (cb) { return tls.connect({ host: host, port: port, rejectUnauthorized: false, checkServerIdentity: function () { return undefined; } }, cb); };
  let sock = null, deframer = null, connecting = null, rid = 0, hb = null, lastRx = 0, closed = false;
  const S = { appTransport: null, joined: null, sessionId: '', volume: { level: null, muted: false }, media: null, pending: null, lastError: '' };
  const waits = new Map();

  const teardown = function (why) {
    if (hb) clearInterval(hb); hb = null; const s = sock; sock = null; connecting = null; S.joined = null; S.appTransport = null; S.media = null;
    if (s) { try { s.destroy(); } catch (e) {} }
    waits.forEach(function (w) { clearTimeout(w.t); w.resolve({ netError: why || 'closed' }); }); waits.clear();
  };
  const send = function (m) { if (!sock || sock.destroyed) return false; try { sock.write(C.frame(m)); return true; } catch (e) { return false; } };
  const settle = function (id, v) { const w = waits.get(id); if (!w) return; waits.delete(id); clearTimeout(w.t); w.resolve(v); };
  // send a request carrying a fresh requestId and wait for the device's answer with that id ({ netError } on timeout/disconnect, { error } when the device refuses)
  const request = function (build, timeoutMs) {
    const id = ++rid; return new Promise(function (resolve) {
      const t = setTimeout(function () { waits.delete(id); resolve({ netError: 'timeout' }); }, timeoutMs || reqTimeout); waits.set(id, { t: t, resolve: resolve });
      if (!send(build(id))) { waits.delete(id); clearTimeout(t); resolve({ netError: 'not connected' }); }
    });
  };

  const onMessage = function (m) {
    const p = C.json(m); if (!p) return;
    if (m.namespace === C.NS.heartbeat) { if (p.type === 'PING') send(C.pong()); return; }
    if (m.namespace === C.NS.connection) { if (p.type === 'CLOSE' && S.joined && m.source === S.joined) { S.joined = null; S.appTransport = null; S.media = null; } return; }
    if (m.namespace === C.NS.receiver) {
      if (p.type === 'RECEIVER_STATUS') { const r = C.parseReceiverStatus(p); if (r) { S.volume = r.volume; S.appTransport = r.app && r.app.appId === C.DEFAULT_MEDIA_RECEIVER ? r.app : null; S.foreign = !!(r.app && r.app.appId && r.app.appId !== C.DEFAULT_MEDIA_RECEIVER && r.app.appId !== 'E8C28D3C'); if (!S.appTransport) { S.joined = null; S.media = null; } else if (S.joined && S.joined !== S.appTransport.transportId) { S.joined = null; S.media = null; } } }
      if (p.type === 'LAUNCH_ERROR' || p.type === 'INVALID_REQUEST') { settle(p.requestId, { error: p.type + (p.reason ? ' (' + String(p.reason).slice(0, 40) + ')' : '') }); return; }   // measured on a JBL speaker: the Default Media Receiver sometimes fails to start (CANCELLED after ~5 s) and works on the next try
      settle(p.requestId, p); return;
    }
    if (m.namespace === C.NS.media) {
      const err = C.errorOf(p); if (err) { S.lastError = err; settle(p.requestId, { error: err }); return; }
      if (p.type === 'MEDIA_STATUS') { const ms = C.parseMediaStatus(p); S.media = ms ? Object.assign(ms, { at: now() }) : null; settle(p.requestId, p); }
    }
  };

  const open = function () {
    if (closed) return Promise.reject(new Error('closed')); if (sock && sock.__ready) return Promise.resolve(); if (connecting) return connecting;
    connecting = new Promise(function (resolve, reject) {
      let done = false, s; const fin = function (e) { if (done) return; done = true; clearTimeout(t); if (e) { connecting = null; reject(e); } else { connecting = null; resolve(); } };
      const t = setTimeout(function () { try { if (s) s.destroy(); } catch (z) {} fin(new Error('connect timeout')); }, reqTimeout);
      try { s = connectFn(function () { s.__ready = true; sock = s; lastRx = now(); send(C.connect(C.PLATFORM)); hb = setInterval(function () { if (now() - lastRx > deadMs) { log('cast: no heartbeat, closing'); teardown('dead'); return; } send(C.ping()); }, hbMs); if (hb.unref) hb.unref(); fin(null); }); }
      catch (e) { return fin(e); }
      sock = s; deframer = new C.Deframer();
      s.on('data', function (chunk) { lastRx = now(); const msgs = deframer.feed(chunk); if (deframer.failed) { log('cast: bad frame, closing'); teardown('bad frame'); return; } msgs.forEach(onMessage); });
      s.on('error', function (e) { if (!done) fin(e); else teardown(String((e && e.code) || (e && e.message) || 'error')); });
      s.on('close', function () { if (!done) fin(new Error('closed')); teardown('closed'); });
    });
    return connecting;
  };
  const ensure = async function () { try { await open(); return null; } catch (e) { return net(e); } };

  // join the Default Media Receiver app (launching it when asked): CONNECT to its transportId
  const join = async function (launchIfNeeded) {
    let r = await request(function (id) { return C.receiverStatus(id); }); if (r.netError) return { netError: r.netError };
    if (!S.appTransport && launchIfNeeded) {
      // the app takes ~3 s to start on real speakers and the device sometimes cancels the first launch: try again, within a time budget (the UI waits ~12 s for the play request)
      const t0 = now(), budget = o.launchBudgetMs || 11000; let lastErr = '';
      for (let attempt = 0; attempt < 3 && !S.appTransport; attempt++) {
        if (attempt > 0 && now() - t0 > budget - 4500) break;
        r = await request(function (id) { return C.launch(id); }, Math.max(2000, Math.min(7000, budget - (now() - t0)))); if (r.netError === 'timeout') { lastErr = 'timeout'; continue; } if (r.netError) return { netError: r.netError }; if (r.error) { lastErr = r.error; await sleep(o.joinPollMs || 400); continue; }
        for (let i = 0; i < 20 && !S.appTransport && now() - t0 < budget; i++) { await sleep(o.joinPollMs || 400); r = await request(function (id) { return C.receiverStatus(id); }); if (r.netError) return { netError: r.netError }; }
      }
      if (!S.appTransport) return { error: lastErr || 'app did not start' };
    }
    const app = S.appTransport; if (!app) return { app: null };
    if (S.joined !== app.transportId) { send(C.connect(app.transportId)); S.joined = app.transportId; S.sessionId = app.sessionId; }
    return { app: app };
  };
  const mediaId = function () { return S.media && S.media.mediaSessionId !== null ? S.media.mediaSessionId : null; };

  const mimeOf = function (url, mime) { if (mime) return String(mime); const m = /\.([a-z0-9]+)(?:\?|$)/i.exec(url || ''); return m ? ({ mp3: 'audio/mpeg', flac: 'audio/flac', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/opus' })[m[1].toLowerCase()] || '' : ''; };

  const P = {
    cast: true, hasAVTransport: true, hasRenderingControl: true,
    // UPnP calls SetAVTransportURI then Play: setUri only remembers what to load, play() performs the LOAD (the device starts playing at once)
    setUri: async function (url, didl, meta) {
      const mt = meta || {}, mime = mimeOf(url, mt.mime); if (!OK_MIME.test(mime)) return fault('FORMAT', 'Cast không phát được định dạng này' + (mime ? ' (' + mime + ')' : ''));
      S.pending = { url: String(url), mime: mime, title: mt.title, artist: mt.artist, album: mt.album }; return { ok: true };
    },
    play: async function () {
      const e = await ensure(); if (e) return e;
      if (S.pending) {
        const j = await join(true); if (j.netError) return net(j.netError); if (j.error) return fault('LAUNCH', 'Thiết bị Cast không mở được ứng dụng phát nhạc (' + j.error + ')'); if (!j.app) return fault('NOAPP', 'Thiết bị Cast không mở được ứng dụng phát nhạc');
        const p = S.pending; S.pending = null; S.media = null; const r = await request(function (id) { return C.load(id, j.app.transportId, j.app.sessionId, p, 0); }, loadTimeout);
        if (r.netError) return net(r.netError); if (r.error) return fault('LOAD', r.error);
        if (S.media && S.media.state === 'IDLE' && S.media.idleReason === 'ERROR') return fault('LOAD', 'Thiết bị Cast không phát được tệp này');
        return { ok: true };
      }
      const ms = mediaId(); if (ms === null || !S.joined) return fault('NOMEDIA', 'chưa nạp bài'); const r = await request(function (id) { return C.play(id, S.joined, ms); }); if (r.netError) return net(r.netError); if (r.error) return fault('PLAY', r.error); return { ok: true };
    },
    pause: async function () { const e = await ensure(); if (e) return e; const ms = mediaId(); if (ms === null || !S.joined) return fault('NOMEDIA', 'chưa nạp bài'); const r = await request(function (id) { return C.pause(id, S.joined, ms); }); return r.netError ? net(r.netError) : r.error ? fault('PAUSE', r.error) : { ok: true }; },
    stop: async function () {
      S.pending = null; const e = await ensure(); if (e) return e; const ms = mediaId(); if (ms === null || !S.joined) return { ok: true };   // nothing loaded = already stopped
      const r = await request(function (id) { return C.stop(id, S.joined, ms); }); return r.netError ? net(r.netError) : r.error ? fault('STOP', r.error) : { ok: true };
    },
    seek: async function (sec) { const e = await ensure(); if (e) return e; const ms = mediaId(); if (ms === null || !S.joined) return fault('NOMEDIA', 'chưa nạp bài'); const r = await request(function (id) { return C.seek(id, S.joined, ms, sec); }); return r.netError ? net(r.netError) : r.error ? fault('SEEK', r.error) : { ok: true }; },
    // state names are the UPnP ones session.js already understands
    transportInfo: async function () {
      const e = await ensure(); if (e) return e;
      if (!S.joined) { const j = await join(false); if (j.netError) return net(j.netError); if (!j.app) return { ok: true, state: 'NO_MEDIA_PRESENT', status: 'OK', foreign: !!S.foreign }; }
      const r = await request(function (id) { return C.mediaStatus(id, S.joined); }); if (r.netError) return net(r.netError);
      const m = S.media; if (!m) return { ok: true, state: S.pending ? 'TRANSITIONING' : 'NO_MEDIA_PRESENT', status: 'OK' };
      return { ok: true, finished: m.state === 'IDLE' && m.idleReason === 'FINISHED', state: m.state === 'PLAYING' ? 'PLAYING' : m.state === 'PAUSED' ? 'PAUSED_PLAYBACK' : m.state === 'BUFFERING' ? 'TRANSITIONING' : 'STOPPED', status: m.idleReason === 'ERROR' ? 'ERROR_OCCURRED' : 'OK' };
    },
    positionInfo: async function () {
      const m = S.media; if (!m) return { ok: true, duration: 0, position: 0, uri: '' };
      let pos = m.position; if (m.state === 'PLAYING') pos += Math.max(0, (now() - m.at) / 1000); if (m.duration > 0) pos = Math.min(pos, m.duration);
      return { ok: true, duration: Math.round(m.duration), position: Math.floor(pos), uri: '' };
    },
    getVolume: async function () { const e = await ensure(); if (e) return e; const r = await request(function (id) { return C.receiverStatus(id); }); if (r.netError) return net(r.netError); return S.volume.level === null ? fault('NOVOL', 'thiết bị không báo âm lượng') : { ok: true, volume: S.volume.level }; },
    setVolume: async function (v) { const e = await ensure(); if (e) return e; const n = Math.max(0, Math.min(100, Math.round(Number(v)))); if (!isFinite(n)) return fault('VOL', 'âm lượng không hợp lệ'); const r = await request(function (id) { return C.volume(id, { level: n / 100 }); }); return r.netError ? net(r.netError) : r.error ? fault('VOL', r.error) : { ok: true }; },
    getMute: async function () { const e = await ensure(); if (e) return e; const r = await request(function (id) { return C.receiverStatus(id); }); if (r.netError) return net(r.netError); return { ok: true, mute: !!S.volume.muted }; },
    setMute: async function (m) { const e = await ensure(); if (e) return e; const r = await request(function (id) { return C.volume(id, { muted: !!m }); }); return r.netError ? net(r.netError) : r.error ? fault('MUTE', r.error) : { ok: true }; },
    // leave the speaker: stop the receiver app (the device returns to idle) and close the socket; close() only drops the socket (playback continues on the device)
    quit: async function () { try { if (sock && sock.__ready && S.sessionId && S.joined) { send(C.stopApp(++rid, S.sessionId)); await sleep(50); } } catch (e) {} P.close(); },
    close: function () { closed = true; teardown('closed'); },
    get connected() { return !!(sock && sock.__ready); },
  };
  return P;
}
module.exports = { create: create, OK_MIME: OK_MIME };
