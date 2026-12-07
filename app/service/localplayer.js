'use strict';
// "Loa TV" client for the session: the SAME interface as the UPnP AVTransport client and castplayer.js (setUri/play/pause/stop/seek/transportInfo/positionInfo/getVolume/setVolume/
// getMute/setMute), implemented over localhub.js: the UI app plays the file on its <audio> element and reports back. Results are { ok:true, ... } or { ok:false, kind:'network'|'fault', ... }.
// Node 12 safe.
const OK_MIME = /^audio\/(mpeg|mp3|flac|x-flac|mp4|x-m4a|aac|aacp|ogg|opus|wav|x-wav|vnd\.wave|webm)$/i;
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
const net = function (why) { return { ok: false, kind: 'network', error: String(why || 'network').slice(0, 80) }; };
const fault = function (code, description) { return { ok: false, kind: 'fault', fault: { code: code, description: String(description).slice(0, 120) } }; };
const MSG = { NotSupportedError: 'Loa TV không phát được tệp này (định dạng không hỗ trợ hoặc không tải được)', MEDIA_ERR_SRC_NOT_SUPPORTED: 'Loa TV không phát được định dạng này', MEDIA_ERR_DECODE: 'Loa TV không giải mã được tệp này', MEDIA_ERR_NETWORK: 'Loa TV không tải được tệp', NOT_ALLOWED: 'Trình phát của TV chặn tự phát' };

// o: { hub, now, log(fn), settleMs = 3000 (how long play() waits for an early error), pollMs = 100 }
function create(o) {
  const hub = o.hub, log = o.log || function () {}, settleMs = o.settleMs === undefined ? 3000 : o.settleMs, pollMs = o.pollMs || 100, now = o.now || Date.now;
  let pending = null, closed = false, loadSeq = 0;
  const gone = function () { return closed ? net('closed') : !hub.fresh ? net('the TV speaker app is not responding') : null; };
  const cmd = async function (c) { const r = await hub.send(c); return r.ok ? { ok: true } : r; };
  const errOf = function (e) { return fault(e.code, MSG[e.code] || e.message || e.code); };

  const P = {
    local: true, hasAVTransport: true, hasRenderingControl: true,
    setUri: async function (url, didl, meta) {
      const mt = meta || {}; if (mt.mime && !OK_MIME.test(String(mt.mime))) return fault('FORMAT', 'Loa TV không phát được định dạng này (' + mt.mime + ')');
      pending = { url: String(url) }; return { ok: true };
    },
    play: async function () {
      if (pending) {
        for (let w = 0; w < 25 && !hub.fresh && !closed; w++) await sleep(100);   // the app's driver may have started a moment ago
        const g0 = gone(); if (g0) return g0; const p = pending; pending = null; const r = await hub.send({ type: 'load', url: p.url }); if (!r.ok) return r.kind === 'network' ? r : net(r.error);
        loadSeq = r.seq; const t0 = now();
        // an unsupported format fails within a moment: report it now instead of leaving the session to time out
        while (now() - t0 < settleMs) { const s = hub.state; if (s && s.loadSeq === loadSeq) { if (s.error) return errOf(s.error); if (s.state === 'PLAYING') break; } await sleep(pollMs); }
        const s = hub.state; if (s && s.loadSeq === loadSeq && s.error) return errOf(s.error); return { ok: true };
      }
      const g = gone(); if (g) return g; return cmd({ type: 'resume' });
    },
    pause: async function () { const g = gone(); if (g) return g; return cmd({ type: 'pause' }); },
    stop: async function () { pending = null; const g = gone(); if (g) return g; return cmd({ type: 'stop' }); },
    seek: async function (sec) { const g = gone(); if (g) return g; return cmd({ type: 'seek', sec: Math.max(0, Number(sec) || 0) }); },
    transportInfo: async function () {
      const g = gone(); if (g) return g; const s = hub.state;
      if (pending && (!s || s.state === 'NO_MEDIA_PRESENT')) return { ok: true, state: 'TRANSITIONING', status: 'OK' };
      return { ok: true, state: s.state, status: s.error ? 'ERROR_OCCURRED' : 'OK' };
    },
    positionInfo: async function () { const s = hub.state; if (!s) return { ok: true, duration: 0, position: 0, uri: '' }; return { ok: true, duration: Math.round(s.duration), position: Math.floor(s.position), uri: '' }; },
    getVolume: async function () { const g = gone(); if (g) return g; return { ok: true, volume: hub.state.volume }; },
    setVolume: async function (v) { const n = Math.max(0, Math.min(100, Math.round(Number(v)))); if (!isFinite(n)) return fault('VOL', 'âm lượng không hợp lệ'); const g = gone(); if (g) return g; return cmd({ type: 'volume', value: n }); },
    getMute: async function () { const g = gone(); if (g) return g; return { ok: true, mute: !!hub.state.muted }; },
    setMute: async function (m) { const g = gone(); if (g) return g; return cmd({ type: 'mute', value: !!m }); },
    // leaving the TV speaker: stop what plays; close() must NOT touch the hub (it belongs to the service and the next session reuses it)
    quit: async function () { pending = null; if (hub.fresh) { try { await Promise.race([hub.send({ type: 'stop' }, 1500), sleep(1500)]); } catch (e) {} } },
    close: function () { closed = true; },
    get connected() { return hub.fresh; },
  };
  return P;
}
module.exports = { create: create, OK_MIME: OK_MIME };
