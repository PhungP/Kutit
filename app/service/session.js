'use strict';
// Playback session that lives in the background service: owns the queue, talks UPnP/SOAP to the speaker, watches it, advances tracks and
// recovers when the speaker drops the stream (measured: pressing Home makes the JBL reset the stream; the service itself keeps running).
// The speaker's own reports are the only source of "playing"; no state is invented. Node 12 compatible (no ?. / ??).
const av = require('../core/avtransport.js');
const { Queue } = require('../core/queue.js');

function createSession(deps) {
  const d = Object.assign({ now: Date.now, pollMs: 1500, backoffMs: [1000, 2000, 4000, 8000, 15000], maxRecoveries: 5, failLimit: 3, rediscoverEveryMs: 10000, seekSettleMs: 300, stopGraceMs: 8000, busyBackoffMs: [500, 1000, 1500, 2000], tickCallMs: 10000, downAfterMs: 12000, upnpTimeoutMs: 12000, cmdMaxWaitMs: 10000, maxDownMs: 180000 }, deps);
  const q = new Queue();
  const S = { status: 'idle', desired: 'stopped', renderer: null, track: null, index: -1, position: 0, duration: 0, lastGoodPos: 0, speaker: 'STOPPED', volume: null, mute: null, recoveries: 0, error: '', events: [], seq: 0, updated: 0 };
  let downSince = 0, backGraceUntil = 0, stopUntil = 0, stopsSent = 0, client = null, timer = null, busy = Promise.resolve(), fails = 0, nextRecoveryAt = 0, lastRediscover = 0, pendingSeek = 0, seekTries = 0, mediaRef = null, tickBusy = false, gen = 0, firstFailAt = 0;
  const ev = function (m) { S.events.push({ t: d.now(), m: m }); if (S.events.length > 100) S.events.shift(); S.seq++; };
  const locked = function (fn) { const r = busy.then(fn, fn); busy = r.then(function () {}, function () {}); return r; };      // one command/tick at a time
  // a user command that waited too long for the lock (a tick stuck on an unreachable speaker) is dropped: the UI already gave up on it, and running it late makes a second press skip two tracks (audit P2-4)
  const cmd = function (fn) { const t0 = d.now(); return locked(function () { if (d.now() - t0 > d.cmdMaxWaitMs) { ev('command dropped: waited ' + Math.round((d.now() - t0) / 1000) + ' s for the speaker'); return false; } return fn(); }); };
  const bounded = function (p) { let t; return Promise.race([p, new Promise(function (r) { t = setTimeout(function () { r({ ok: false, kind: 'network', error: 'timeout' }); }, d.tickCallMs); if (t.unref) t.unref(); })]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; }); };
  const mkClient = function () {
    if (client && client.close) { try { client.close(); } catch (e) {} }   // a Cast client holds a TLS socket: never leave one behind
    if (S.renderer.kind === 'cast') client = (d.castClient || require('./castplayer.js').create)({ host: S.renderer.ip, port: S.renderer.port, log: function (m) { ev(m); } });   // Google Cast speaker: same interface as the UPnP client
    else if (S.renderer.kind === 'local') client = (d.localClient || require('./localplayer.js').create)({ hub: d.localHub, now: d.now, log: function (m) { ev(m); } });   // the TV's own speakers: the UI app plays on its <audio> element
    else client = av.client({ services: S.renderer.services }, d.http, { retries: 1, timeoutMs: d.upnpTimeoutMs, log: function (m) { ev('speaker command: ' + m); } });   // a JBL that has been idle needs up to ~8 s for its first answer (measured on the TV)
  };
  const why = function (r) { return r && r.kind === 'fault' ? 'speaker fault ' + r.fault.code + ' ' + r.fault.description : r && r.kind === 'network' ? 'speaker unreachable' : r && r.kind === 'http' ? 'HTTP ' + r.status : String((r && (r.error || r.kind)) || 'error'); };
  const endOfTrack = function () { return S.duration > 0 && S.lastGoodPos >= S.duration - Math.max(4, S.duration * 0.02); /* a late tick or a tag length off by a few seconds must not turn the end of a track into a "speaker stopped early" recovery (audit S3) */ };
  // cheap fingerprint of queue contents + order; the UI re-reads the queue when it changes (edits, shuffle toggle, reshuffle on repeat-all wrap)
  const qsig = function () { let h = 5381; for (let i = 0; i < q.order.length; i++) h = ((h * 33) ^ q.order[i]) >>> 0; for (let i = 0; i < q.items.length; i++) { const id = q.items[i].id; for (let j = 0; j < id.length; j++) h = ((h * 33) ^ id.charCodeAt(j)) >>> 0; } return q.items.length + ':' + h.toString(36); };
  const dropMedia = function () { if (mediaRef && d.release) { try { d.release(mediaRef); } catch (e) {} } mediaRef = null; };

  // a failed start is an error for the user on the first attempt; during recovery the next tick retries with back-off
  function failPlay(msg) { ev(msg); if (S.recoveries) { S.status = 'recovering'; return false; } S.status = 'error'; S.error = msg; S.desired = 'stopped'; return false; }
  // UPnP 701 "transition not available" / 705 "transport is locked": the speaker is still busy (e.g. just after an app restart, or while it changes track). Retry a few times with growing waits.
  async function withBusyRetry(label, fn) {
    let r = await fn(); const back = d.busyBackoffMs;
    for (let i = 0; i < back.length && !r.ok && r.kind === 'fault' && r.fault && (r.fault.code === 701 || r.fault.code === 705); i++) {
      ev(label + ': speaker busy (UPnP ' + r.fault.code + '), retry ' + (i + 1) + '/' + back.length); await new Promise(function (res) { setTimeout(res, back[i]); }); if (S.desired !== 'playing') return r; r = await fn();
    }
    return r;
  }
  // UPnP only: SSDP lookup by UDN; true when the speaker answered at (possibly) another address/port and the client was rebuilt
  async function refindSpeaker(what) {
    if (!d.rediscover || !S.renderer || S.renderer.kind === 'cast' || S.renderer.kind === 'local') return false;
    try { const nr = await d.rediscover(S.renderer); if (!nr) return false; S.renderer = Object.assign({}, S.renderer, nr); mkClient(); ev('speaker found again at ' + S.renderer.ip + ' (after ' + what + ' failed)'); return true; } catch (e) { return false; }
  }
  async function playCurrent(startPos) {
    const t = q.current(); if (!t) { S.status = 'stopped'; S.desired = 'stopped'; ev('queue empty'); return false; }
    S.track = t; S.index = q.items.findIndex(function (x) { return x.id === t.id; }); S.status = S.recoveries ? 'recovering' : 'preparing'; S.startedAt = d.now(); S.desired = 'playing'; S.position = startPos || 0; S.lastGoodPos = startPos || 0; S.duration = t.dur || 0; pendingSeek = startPos > 5 ? startPos : 0; seekTries = 0;
    let m; try { m = await d.urlFor(t, S.renderer); } catch (e) { S.status = 'error'; S.error = 'cannot serve file: ' + e.message; ev(S.error); S.desired = 'stopped'; return false; }
    dropMedia(); mediaRef = m;
    const didl = av.didl({ id: String(t.id).slice(0, 24), title: t.title || '', artist: t.artist || '', album: t.album || '', mime: t.mime, url: m.url, pn: t.pn });
    let r1 = await withBusyRetry('SetAVTransportURI', function () { return client.setUri(m.url, didl, { mime: t.mime, title: t.title, artist: t.artist, album: t.album }); });
    if (!r1.ok && r1.kind === 'network' && await refindSpeaker('SetAVTransportURI')) r1 = await withBusyRetry('SetAVTransportURI', function () { return client.setUri(m.url, didl, { mime: t.mime, title: t.title, artist: t.artist, album: t.album }); });   // the control port changes when the speaker is power-cycled: look it up again once and retry (audit: JBL)
    if (!r1.ok) return failPlay('SetAVTransportURI failed: ' + why(r1));
    const r2 = await withBusyRetry('Play', function () { return client.play(); }); if (!r2.ok) return failPlay('Play failed: ' + why(r2));
    ev('play ' + (t.title || t.id) + (startPos > 5 ? ' from ' + Math.round(startPos) + 's' : '')); return true;
  }
  async function advance() {
    const nx = q.next(true); if (!nx) { S.status = 'stopped'; S.desired = 'stopped'; S.position = 0; ev('end of queue'); dropMedia(); return; }
    S.recoveries = 0; await playCurrent(0);
  }
  async function recover(reason) {
    const now = d.now(); if (now < nextRecoveryAt) return;
    if (S.recoveries >= d.maxRecoveries) { S.status = 'error'; S.desired = 'stopped'; S.error = 'speaker keeps dropping the stream (' + reason + ')'; ev(S.error); return; }
    nextRecoveryAt = now + d.backoffMs[Math.min(S.recoveries, d.backoffMs.length - 1)]; S.recoveries++; ev('recovering #' + S.recoveries + ' (' + reason + ') at ' + Math.round(S.lastGoodPos) + 's');
    const ok = await playCurrent(S.lastGoodPos); if (!ok && S.status !== 'error') S.status = 'recovering';
  }

  async function tick() {
    if (!client || S.status === 'idle') return;
    const t = await bounded(client.transportInfo());
    if (!t.ok) {
      if (!fails) firstFailAt = d.now(); fails++; if (fails >= d.failLimit && (S.renderer.kind === 'cast' || S.renderer.kind === 'local' || d.now() - firstFailAt >= d.downAfterMs) && S.status !== 'disconnected') { S.status = 'disconnected'; downSince = d.now(); ev('speaker unreachable'); }
      // a speaker that stays away for minutes is not coming back to finish this track: give up instead of restarting playback on its own whenever it returns (audit P2-2). Home presses are far shorter.
      if (S.status === 'disconnected' && d.now() - downSince > d.maxDownMs) { ev('speaker unreachable for ' + Math.round((d.now() - downSince) / 60000) + ' min: session ended, press Play to start again'); S.status = 'idle'; S.desired = 'stopped'; S.position = 0; dropMedia(); S.updated = d.now(); return; }
      if (S.status === 'disconnected' && d.rediscover && S.renderer.kind !== 'cast' && S.renderer.kind !== 'local' && d.now() - lastRediscover >= d.rediscoverEveryMs) { lastRediscover = d.now(); try { const nr = await d.rediscover(S.renderer); if (nr) { S.renderer = Object.assign({}, S.renderer, nr); mkClient(); ev('speaker found again at ' + S.renderer.ip); } } catch (e) {} }
      S.updated = d.now(); return;
    }
    const wasDown = S.status === 'disconnected'; fails = 0; S.speaker = t.state; if (wasDown) { ev('speaker reachable again'); S.status = 'stopped'; nextRecoveryAt = 0; if (S.renderer.kind === 'local') backGraceUntil = d.now() + (d.backGraceMs === undefined ? 6000 : d.backGraceMs); }   // the TV app returned: it resumes its own <audio>, do not take its brief paused state for a user pause
    const p = await bounded(client.positionInfo()); if (p.ok) { if (p.duration) S.duration = p.duration; if (t.state === 'PLAYING' || t.state === 'PAUSED_PLAYBACK') S.position = p.position || 0; }
    S.updated = d.now();
    // Another controller (e.g. mconnect on a phone) put its own stream on the speaker: its address is not this server's. Never pause, stop or "recover" over it: let go of the session without sending anything.
    if (p.ok && p.uri && mediaRef && mediaRef.url && !(S.status === 'preparing' || S.status === 'recovering') && d.now() - S.startedAt >= 15000) {
      const origin = function (u) { const m = /^[a-z]+:\/\/([^\/?#]+)/i.exec(String(u || '')); return m ? m[1].toLowerCase() : ''; };
      const mine = origin(mediaRef.url), theirs = origin(p.uri);
      if (mine && theirs && mine !== theirs) { if (S.desired !== 'stopped' || S.status !== 'stopped') { S.desired = 'stopped'; S.status = 'stopped'; S.position = 0; dropMedia(); ev('another app is playing its own stream on the speaker: not touching it'); } return; }
    }
    if (t.state === 'PLAYING') {
      if (S.desired === 'stopped' && d.now() < stopUntil) {   // measured: the JBL keeps reporting PLAYING for a moment after Stop; do not mistake that for "someone started playback"
        if (stopsSent < 3) { stopsSent++; client.stop(); } S.status = 'stopped'; return;
      }
      if (S.desired !== 'playing') { if (S.desired === 'paused') { client.pause(); } else { S.desired = 'playing'; ev('playing started on the speaker: adopting it'); } }
      if (S.recoveries && S.status !== 'playing') ev('playback recovered');
      S.status = 'playing'; if (pendingSeek) { const to = pendingSeek; pendingSeek = 0; if (d.seekSettleMs) await new Promise(function (r) { setTimeout(r, d.seekSettleMs); }); const sk = await client.seek(to); ev(sk.ok ? 'resumed at ' + Math.round(to) + 's' : 'seek failed: ' + why(sk)); if (!sk.ok && ++seekTries < 3) pendingSeek = to; } else { S.lastGoodPos = S.position; if (S.position > 20) S.recoveries = 0; }
    } else if (t.state === 'TRANSITIONING') { if (S.desired === 'playing') S.status = S.recoveries ? 'recovering' : 'buffering'; }
    else if (t.state === 'PAUSED_PLAYBACK') {
      if (S.desired === 'paused') { S.status = 'paused'; S.lastGoodPos = S.position || S.lastGoodPos; }
      else if (S.desired === 'playing') {
        if ((S.position || 0) < 2 && S.lastGoodPos > 5) await recover('stream dropped, speaker paused at 0');          // the JBL signature after it resets the connection
        else if ((S.status === 'preparing' || S.status === 'recovering') && d.now() - S.startedAt >= 15000) await recover('speaker stayed paused after Play');
        else if (d.now() < backGraceUntil) { /* the returning app is resuming */ }
        else if (S.status !== 'preparing' && S.status !== 'recovering') { S.desired = 'paused'; S.status = 'paused'; ev('paused on the speaker'); }
      }
    } else if (t.state === 'STOPPED' || t.state === 'NO_MEDIA_PRESENT') {
      if (S.desired === 'playing') { if ((S.status === 'preparing' || S.status === 'recovering') && d.now() - S.startedAt < 15000) { /* just asked to play (or a recovery is still starting) */ } else if (endOfTrack() || t.finished) await advance(); else if (t.foreign) { S.desired = 'stopped'; S.status = 'stopped'; ev('another app took the speaker: not taking it back'); } else await recover('speaker stopped early'); }
      else if (S.status !== 'idle' && S.status !== 'error') S.status = 'stopped';
    }
  }
  const guardedTick = function () { if (tickBusy) return Promise.resolve(); tickBusy = true; return locked(tick).then(function () { tickBusy = false; }, function (e) { tickBusy = false; ev('tick error: ' + (e && e.message)); }); };
  const startTimer = function () { if (timer) return; timer = setInterval(guardedTick, d.pollMs); if (timer.unref) timer.unref(); };

  const api = {
    state: S, queue: q, tick: guardedTick,
    start: function (o) { return cmd(async function () {
      if (client && S.renderer && o.renderer && S.renderer.udn && o.renderer.udn && S.renderer.udn !== o.renderer.udn) { const old = client; try { await Promise.race([old.stop(), new Promise(function (r) { setTimeout(r, 2500); })]); ev('stopped the previous speaker'); if (old.quit) await Promise.race([old.quit(), new Promise(function (r) { setTimeout(r, 1500); })]); } catch (e) {} }
      S.renderer = o.renderer; mkClient(); q.setShuffle(false); q.set(o.tracks, o.tracks[o.index || 0].id); q.setRepeat(o.repeat || 'off'); if (o.shuffle) { q.setShuffle(true); q.set(o.tracks, o.tracks[o.index || 0].id); }
      S.recoveries = 0; S.error = ''; fails = 0; nextRecoveryAt = 0; gen++; const ok = await playCurrent(o.startPos || 0); startTimer(); return ok; }); },
    pause: function () { return cmd(async function () { if (!client) return false; S.desired = 'paused'; const r = await client.pause(); if (!r.ok) ev('pause failed: ' + why(r)); return r.ok; }); },
    resume: function () { return cmd(async function () { if (!client) return false; S.desired = 'playing'; if (S.status === 'paused' && S.speaker === 'PAUSED_PLAYBACK') { const r = await client.play(); if (r.ok) return true; ev('resume: Play refused (' + why(r) + '), restarting the track'); } S.recoveries = 0; nextRecoveryAt = 0; return playCurrent(S.lastGoodPos || S.position || 0); }); },
    stop: function () { return cmd(async function () { if (!client) return false; S.desired = 'stopped'; const r = await client.stop(); S.status = 'stopped'; S.position = 0; dropMedia(); stopUntil = d.now() + d.stopGraceMs; stopsSent = 1; ev('stopped by user'); return r.ok; }); },
    next: function () { return cmd(async function () { if (!client) return false; const nx = q.next(false); if (!nx) { ev('no next track'); return false; } S.recoveries = 0; return playCurrent(0); }); },
    prev: function () { return cmd(async function () { if (!client) return false; const r = q.prev(S.position); if (!r) return false; S.recoveries = 0; if (r.restart && S.position > 3) { const sk = await client.seek(0); return sk.ok; } return playCurrent(0); }); },
    seekTo: function (sec) { return cmd(async function () { if (!client) return false; const to = Math.max(0, Math.min(S.duration ? S.duration - 1 : sec, sec)); const r = await client.seek(to); if (r.ok) { S.position = to; S.lastGoodPos = to; pendingSeek = 0; } else ev('seek failed: ' + why(r)); return r.ok; }); },
    setVolume: function (v) { return cmd(async function () { if (!client) return false; const r = await client.setVolume(v); if (r.ok) S.volume = Math.max(0, Math.min(100, Math.round(v))); return r.ok; }); },
    setMute: function (m) { return cmd(async function () { if (!client) return false; const r = await client.setMute(!!m); if (r.ok) S.mute = !!m; return r.ok; }); },
    refreshAudio: function () { return cmd(async function () { if (!client) return; const v = await client.getVolume(); if (v.ok) S.volume = v.volume; const m = await client.getMute(); if (m.ok) S.mute = m.mute; }); },
    setRepeat: function (r) { q.setRepeat(r); return true; }, setShuffle: function (on) { q.setShuffle(!!on); return true; },
    // ---- queue editing while playing. These only change the queue (never the speaker, except `jump`, which starts that track like Next does).
    // Ids are stable; the current track can not be removed. Returns true when something changed.
    queueOp: function (o) { return cmd(async function () {
      const cur = q.current(); const tr = Array.isArray(o.tracks) ? o.tracks : []; let r = false;
      if (o.op === 'append') r = q.append(tr) > 0; else if (o.op === 'next') r = q.insertNext(tr) > 0;
      else if (o.op === 'remove') { if (cur && cur.id === o.id) { ev('queue: refused to remove the playing track'); return false; } r = q.remove(o.id); }
      else if (o.op === 'move') r = q.move(o.id, Number(o.to) || 0); else if (o.op === 'clear') { q.clearOthers(); r = true; }
      else if (o.op === 'jump') { if (!client) return false; if (!q.jumpTo(o.id)) return false; S.recoveries = 0; return playCurrent(0); }
      if (r) ev('queue ' + o.op + ' (' + q.length + ' tracks)'); return r; }); },
    // all recent session events (state changes, recoveries, refused commands), oldest first; for the in-app log viewer
    events: function () { return S.events.map(function (e) { return { t: e.t, m: e.m }; }); },
    queueInfo: function () { const cur = q.current(); return { ids: q.items.map(function (t) { return t.id; }), order: q.order.slice(), cur: cur ? cur.id : null, repeat: q.repeat, shuffle: q.shuffle }; },
    snapshot: function () { const t = S.track; return { qsig: qsig(), status: S.status, desired: S.desired, speaker: S.speaker, position: S.position, duration: S.duration, volume: S.volume, mute: S.mute, index: S.index, count: q.length, repeat: q.repeat, shuffle: q.shuffle, recoveries: S.recoveries, error: S.error, seq: S.seq, renderer: S.renderer ? { udn: S.renderer.udn, ip: S.renderer.ip, services: S.renderer.services } : null, track: t ? { id: t.id, title: t.title, artist: t.artist, album: t.album, dur: t.dur, fmt: t.ext } : null, events: S.events.slice(-12).map(function (e) { return e.m; }) }; },
    dispose: function () { if (timer) clearInterval(timer); timer = null; dropMedia(); if (client && client.close) { try { client.close(); } catch (e) {} } client = null; S.status = 'idle'; },
  };
  return api;
}
module.exports = { createSession: createSession };
