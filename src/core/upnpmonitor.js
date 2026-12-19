// UPnP Now Playing monitor (pure logic, I/O injected): follows what a UPnP/DLNA renderer is REALLY playing, whoever started it (KutitPlay, mconnect, another controller).
// The renderer's AVTransport state is the only source of truth: nothing here reads KutitPlay's queue or track objects, and nothing here ever sets a media URI
// or starts/stops playback by itself (commands only run when the user presses a button). Node 12 + Chromium 85 safe (no ?. / ??).
(function () {
  const dep = n => (typeof require === 'function' ? require('./' + n) : self.G2P[n]);
  const xml = dep('xml'), upnp = dep('upnp'), av = dep('avtransport'), NG = dep('netguard');

  // ---- metadata -------------------------------------------------------------------------------------------------------------------------------------------------
  const EMPTY_META = /^\s*(NOT_IMPLEMENTED)?\s*$/i;
  // Some renderers escape the DIDL twice ("&amp;lt;"): undo one level when the text holds no tag but holds an escaped one.
  const unescapeTwice = s => (s.indexOf('<') < 0 && /&lt;\s*DIDL/i.test(s) ? s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&') : s);
  const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  // Absolute http(s) URL or '' (relative values are resolved against `base`)
  const absUrl = (v, base) => { v = String(v || '').trim(); if (!v) return ''; try { const u = new URL(v, base || undefined); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };
  // Format name and whether it is a lossless/PCM/DSD family, from the MIME type the renderer states, else from the file extension of the stream address (the address itself is never kept).
  const FORMATS = [[/flac/i, 'FLAC', true], [/(wav|wave|l16|x-pn-wav)/i, 'WAV', true], [/aiff/i, 'AIFF', true], [/alac/i, 'ALAC', true], [/(dsf|dff|dsd)/i, 'DSD', true], [/(mpeg|mp3)/i, 'MP3', false], [/(aac|mp4|m4a)/i, 'AAC', false], [/(ogg|opus|vorbis)/i, 'OGG', false], [/(wma|asf)/i, 'WMA', false]];
  const EXT = { flac: 'audio/flac', wav: 'audio/wav', wave: 'audio/wav', aif: 'audio/aiff', aiff: 'audio/aiff', alac: 'audio/alac', dsf: 'audio/dsf', dff: 'audio/dsf', dsd: 'audio/dsf', mp3: 'audio/mpeg', aac: 'audio/aac', m4a: 'audio/mp4', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wma: 'audio/x-ms-wma' };
  function formatOf(mime, uri) { let m = String(mime || ''); if (!/^audio\//i.test(m) || /octet|x-unknown/i.test(m)) { const e = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(String(uri || '')); m = e && EXT[e[1].toLowerCase()] ? EXT[e[1].toLowerCase()] : ''; } if (!m) return null; for (const f of FORMATS) if (f[0].test(m)) return { name: f[1], lossless: f[2] }; return null; }
  // DIDL-Lite -> {title, artist, album, albumArtUri, upnpClass, duration, uri, tech} (every field may be ''/0/null). Never throws: bad XML gives {ok:false}.
  function parseMetadata(didl, base) {
    const out = { ok: false, title: '', artist: '', album: '', albumArtUri: '', upnpClass: '', duration: 0, uri: '', tech: null };
    let s = typeof didl === 'string' ? didl : ''; if (EMPTY_META.test(s)) return out; s = unescapeTwice(s);
    let root; try { root = xml.parse(s); } catch (e) { out.error = 'bad-xml'; return out; }
    const item = xml.walk(root, 'item')[0] || xml.walk(root, 'container')[0]; if (!item) { out.error = 'no-item'; return out; }
    out.ok = true; out.title = xml.text(item, 'title'); out.artist = xml.text(item, 'artist') || xml.text(item, 'creator') || xml.text(item, 'albumArtist'); out.album = xml.text(item, 'album');
    out.upnpClass = xml.text(item, 'class'); const art = xml.find(item, 'albumArtURI'); out.albumArtUri = art ? absUrl(art.text, base) : '';
    const res = item.children.filter(c => c.name === 'res'); const pick = res.find(r => /^http-get:\*:audio\//i.test(r.attrs.protocolInfo || '')) || res[0];
    if (pick) {
      out.uri = pick.text.trim(); const d = av.parseTime(pick.attrs.duration); out.duration = d || 0;
      const tech = {}; const sr = num(pick.attrs.sampleFrequency), bits = num(pick.attrs.bitsPerSample), ch = num(pick.attrs.nrAudioChannels), br = num(pick.attrs.bitrate);   // only what the metadata states; DIDL bitrate is bytes/s
      if (sr) tech.sampleRate = sr; if (bits) tech.bitDepth = bits; if (ch) tech.channels = ch; if (br) tech.bitrateKbps = Math.round(br * 8 / 1000);
      const sz = num(pick.attrs.size); if (!tech.bitrateKbps && sz && out.duration) tech.bitrateKbps = Math.round(sz * 8 / out.duration / 1000);   // average of the file, only when the metadata gives its size
      const mime = /^[^:]*:[^:]*:([^:]*):/.exec(pick.attrs.protocolInfo || ''); if (mime && mime[1] && mime[1] !== '*') tech.mime = mime[1];
      const fm = formatOf(tech.mime, pick.text); if (fm) { tech.format = fm.name; tech.lossless = fm.lossless; }
      out.tech = Object.keys(tech).length ? tech : null;
      const em = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(pick.text.trim().replace(/^[a-z]+:\/\/[^\/]*/i, '')); out.raw = { protocolInfo: pick.attrs.protocolInfo || '', sampleFrequency: pick.attrs.sampleFrequency || '', bitsPerSample: pick.attrs.bitsPerSample || '', nrAudioChannels: pick.attrs.nrAudioChannels || '', bitrate: pick.attrs.bitrate || '', ext: em ? em[1].toLowerCase() : '' };   // for the log only: no address, it may carry tokens
    }
    return out;
  }
  // One renderer's AVTransport LastChange event (GENA NOTIFY body) -> {state, meta, uri, duration} (only the fields present)
  function parseLastChange(body) {
    const o = {}; let root; try { root = xml.parse(String(body || '')); } catch (e) { return o; }
    const lc = xml.walk(root, 'LastChange')[0]; if (!lc) return o; let ev; try { ev = xml.parse(lc.text); } catch (e) { return o; }
    const val = n => { const e = xml.walk(ev, n)[0]; return e ? e.attrs.val : undefined; };
    if (val('TransportState') !== undefined) o.state = val('TransportState'); if (val('CurrentTrackMetaData') !== undefined) o.meta = val('CurrentTrackMetaData');
    if (val('CurrentTrackURI') !== undefined) o.uri = val('CurrentTrackURI'); if (val('CurrentTrackDuration') !== undefined) o.duration = av.parseTime(val('CurrentTrackDuration')) || 0;
    if (val('CurrentTransportActions') !== undefined) o.actions = val('CurrentTransportActions'); return o;
  }
  const parseActions = s => { const set = {}; for (const a of String(s || '').split(',')) { const k = a.trim().toLowerCase(); if (k) set[k] = true; } return set; };
  const STATES = { PLAYING: 'playing', PAUSED_PLAYBACK: 'paused', PAUSED_RECORDING: 'paused', STOPPED: 'stopped', TRANSITIONING: 'transitioning', NO_MEDIA_PRESENT: 'stopped' };

  // Art addresses are fetched by the TV service, so they must stay on the LAN: http(s) to a private IPv4 literal (no host names: no DNS tricks), never loopback/link-local.
  const artUrlOk = u => { try { const p = new URL(u); return (p.protocol === 'http:' || p.protocol === 'https:') && !p.username && !p.password && !NG.blockedHost(p.hostname) && NG.privateLan(p.hostname); } catch (e) { return false; } };
  // Small LRU of fetched images: {key -> {type, bytes}}; failures are remembered for a short while so a broken address is not re-requested every second.
  function createArtCache({ fetchImage, now = Date.now, max = 8, failMs = 30000 } = {}) {
    const ok = new Map(), bad = new Map(), busy = new Map();
    return {
      async get(url) {
        if (!artUrlOk(url)) return { ok: false, reason: 'blocked' };
        if (ok.has(url)) { const v = ok.get(url); ok.delete(url); ok.set(url, v); return { ok: true, ...v }; }
        const b = bad.get(url); if (b && now() - b < failMs) return { ok: false, reason: 'failed' };
        if (busy.has(url)) return busy.get(url);
        const p = Promise.resolve().then(() => fetchImage(url)).then(r => { if (r && r.bytes && r.type) { ok.set(url, { type: r.type, bytes: r.bytes }); while (ok.size > max) ok.delete(ok.keys().next().value); return { ok: true, type: r.type, bytes: r.bytes }; } bad.set(url, now()); return { ok: false, reason: 'failed' }; }, () => { bad.set(url, now()); return { ok: false, reason: 'failed' }; }).then(r => { busy.delete(url); return r; });
        busy.set(url, p); return p;
      },
      size: () => ok.size,
    };
  }

  const hashKey = u => { let h = 5381; for (let i = 0; i < u.length; i++) h = ((h << 5) + h + u.charCodeAt(i)) >>> 0; return h.toString(36); };
  // ---- monitor --------------------------------------------------------------------------------------------------------------------------------------------------
  // deps: http (SOAP transport), rediscover(renderer) -> renderer|null (fresh description when the control URL moved), timers, now, log.
  function createMonitor(deps0) {
    const deps = {}; for (const k of Object.keys(deps0 || {})) if (deps0[k] !== undefined) deps[k] = deps0[k];   // undefined options keep their defaults
    const d = Object.assign({ now: Date.now, setTimer: (f, ms) => setTimeout(f, ms), clearTimer: t => clearTimeout(t), playMs: 3000, idleMs: 8000, eventMs: 10000, timeoutMs: 12000, failLimit: 3, rediscoverMs: 10000, log: () => {} }, deps);
    let R = null, caps = null, lastMediaAt = 0, timer = null, inflight = null, gen = 0, fails = 0, lastRediscover = 0, lastEventAt = 0, lastActionsKey = '';
    const S = { status: 'idle', renderer: null, transport: '', transportStatus: '', track: null, position: 0, duration: 0, at: 0, trackKey: '', actions: null, next: null, error: '', seq: 0, updated: 0, polls: 0, events: false, tech: null };
    const bump = () => { S.seq++; S.updated = d.now(); };
    const clientOf = () => { const r = R && R.renderer; return r && r.services ? av.client({ services: r.services }, d.http, { retries: 1, timeoutMs: d.timeoutMs }) : null; };
    const svcOf = () => { const r = R && R.renderer; return r && r.services ? upnp.findService({ services: r.services }, 'AVTransport') : null; };
    const call = (a, args) => { const s = svcOf(); return s ? upnp.call(s, a, [['InstanceID', 0], ...(args || [])], { http: d.http, timeoutMs: d.timeoutMs, retries: 1 }) : Promise.resolve({ ok: false, kind: 'network', error: 'no AVTransport' }); };
    const setNext = ms => { if (timer) d.clearTimer(timer); timer = null; if (!R) return; const g = gen; timer = d.setTimer(() => { timer = null; if (g === gen) poll(); }, ms); };
    const interval = () => { if (d.now() - lastEventAt < 2 * d.eventMs && S.events) return d.eventMs; return S.transport === 'playing' ? d.playMs : d.idleMs; };
    let loggedKey = null;
    function applyTrack(meta, posInfo, base) {
      const m = meta && meta.ok ? meta : { title: '', artist: '', album: '', albumArtUri: '', upnpClass: '', duration: 0, uri: '', tech: null };
      const uri = (posInfo && posInfo.uri) || m.uri || ''; const dur = (posInfo && posInfo.duration) || m.duration || 0;
      const has = !!(m.title || m.artist || m.album || uri); const key = [uri, m.title, m.artist, m.album].join('\u0001');
      S.track = has ? { title: m.title, artist: m.artist, album: m.album, artUri: m.albumArtUri, upnpClass: m.upnpClass, hasUri: !!uri, metadata: !!(meta && meta.ok) } : null;   // the address itself is not exposed to the UI (it may carry tokens)
      if (key !== loggedKey) { loggedKey = key; if (m.raw) d.log('monitor: stream info as stated by the metadata: protocolInfo=' + m.raw.protocolInfo + ' sampleFrequency=' + (m.raw.sampleFrequency || '-') + ' bitsPerSample=' + (m.raw.bitsPerSample || '-') + ' channels=' + (m.raw.nrAudioChannels || '-') + ' bitrate=' + (m.raw.bitrate || '-') + ' fileExt=' + (m.raw.ext || '-')); }
      S.tech = m.tech; S.duration = dur; return key;
    }
    async function poll() {
      if (!R) return null; if (inflight) return inflight;   // never two requests at once
      const g = gen; inflight = (async () => {
        S.polls++; let ti = await call('GetTransportInfo'); if (g !== gen) return;
        if (!ti.ok) { fails++; if (fails >= d.failLimit) { S.status = 'unavailable'; S.error = ti.kind === 'fault' ? 'fault ' + (ti.fault && ti.fault.code) : ti.kind; bump(); await tryRediscover(g); } else if (S.status === 'connecting') bump(); return; }
        fails = 0; S.status = 'ok'; S.error = ''; const st = String(ti.values.CurrentTransportState || '').toUpperCase(); const tr = STATES[st] || (st ? 'unknown' : ''); if (tr !== S.transport) d.log('monitor: speaker transport state ' + (S.transport || '-') + ' -> ' + (tr || '-') + ' (raw ' + (st || '-') + ')'); S.transport = tr; S.transportStatus = ti.values.CurrentTransportStatus || '';
        let pi = null; if (S.transport !== 'stopped' || !S.track) { pi = await call('GetPositionInfo'); if (g !== gen) return; }
        let meta = null, posInfo = null;
        if (pi && pi.ok) { const v = pi.values; posInfo = { duration: av.parseTime(v.TrackDuration), position: av.parseTime(v.RelTime), uri: v.TrackURI || '' }; meta = parseMetadata(v.TrackMetaData, posInfo.uri || R.renderer.location); }
        if ((!meta || !meta.ok) && (S.transport === 'playing' || S.transport === 'paused')) { const mi = await call('GetMediaInfo'); if (g !== gen) return; if (mi.ok) { const m2 = parseMetadata(mi.values.CurrentURIMetaData, mi.values.CurrentURI || R.renderer.location); if (m2.ok) meta = m2; if (!posInfo) posInfo = { duration: av.parseTime(mi.values.MediaDuration), position: 0, uri: mi.values.CurrentURI || '' }; } }
        if (S.transport === 'stopped' && !(pi && pi.ok)) { S.position = 0; } else if (posInfo) { S.position = posInfo.position === null ? S.position : posInfo.position; }
        S.at = d.now(); const key = applyTrack(meta, posInfo, R.renderer.location); if (key !== S.trackKey) { S.trackKey = key; lastActionsKey = ''; lastMediaAt = 0; S.next = null; }
        if (S.transport !== 'stopped' && lastActionsKey !== S.trackKey) { lastActionsKey = S.trackKey; const ca = await call('GetCurrentTransportActions'); if (g !== gen) return; S.actions = ca.ok ? parseActions(ca.values.Actions) : null; }
        if (!(S.track || S.transport === 'playing' || S.transport === 'paused')) { S.actions = null; S.next = null; }
        else if (S.transport !== 'stopped' && (d.now() - lastMediaAt > 15000 || lastActionsKey === S.trackKey && lastMediaAt === 0)) { lastMediaAt = d.now(); const mi2 = await call('GetMediaInfo'); if (g !== gen) return; if (mi2.ok) { const nm = parseMetadata(mi2.values.NextURIMetaData, mi2.values.NextURI || R.renderer.location); S.next = nm.ok && (nm.title || nm.artist) ? { title: nm.title, artist: nm.artist, album: nm.album } : null; } }
        bump();
      })().catch(e => { d.log('monitor poll error: ' + (e && e.message)); }).then(() => { inflight = null; if (g === gen) setNext(interval()); });
      return inflight;
    }
    async function tryRediscover(g) {
      if (!d.rediscover || d.now() - lastRediscover < d.rediscoverMs) return; lastRediscover = d.now();
      let nr = null; try { nr = await d.rediscover(R.renderer); } catch (e) { nr = null; } if (g !== gen || !nr) return;
      R.renderer = Object.assign({}, R.renderer, nr); fails = 0; d.log('monitor: control endpoint refreshed'); if (d.onRenderer) { try { d.onRenderer(R.renderer); } catch (e) {} }
    }
    // renderer: {udn, name, ip, location, services:[{type, controlUrl, eventSubUrl}]}. Starting the same renderer again is a no-op (one session per renderer).
    function start(renderer) {
      if (!renderer || !renderer.udn || !renderer.services || !upnp.findService({ services: renderer.services }, 'AVTransport')) return { ok: false, error: 'no AVTransport' };
      if (R && R.renderer.udn === renderer.udn) { R.renderer = Object.assign({}, R.renderer, renderer); return { ok: true, already: true }; }
      stop(); gen++; R = { renderer: Object.assign({}, renderer) }; fails = 0; lastRediscover = 0; lastEventAt = 0; lastActionsKey = '';
      Object.assign(S, { status: 'connecting', renderer: { udn: renderer.udn, name: renderer.name || renderer.udn }, transport: '', transportStatus: '', track: null, position: 0, duration: 0, at: d.now(), trackKey: '', actions: null, next: null, error: '', polls: 0, events: false, tech: null }); lastMediaAt = 0; bump(); poll(); return { ok: true };
    }
    function stop() { gen++; if (timer) d.clearTimer(timer); timer = null; inflight = null; R = null; Object.assign(S, { status: 'idle', renderer: null, transport: '', track: null, position: 0, duration: 0, actions: null, next: null, error: '', events: false, tech: null }); bump(); }
    // A GENA event only says "something changed": the renderer is then asked, so the answer is always its real state.
    function onEvent(body) { if (!R) return; lastEventAt = d.now(); S.events = true; const ev = parseLastChange(body); if (ev.state !== undefined) { const st = STATES[String(ev.state).toUpperCase()]; if (st) { if (st !== S.transport) d.log('monitor: speaker event, transport state ' + (S.transport || '-') + ' -> ' + st); S.transport = st; S.at = d.now(); bump(); } } if (timer) d.clearTimer(timer); timer = null; poll(); }
    const CMD = { play: ['Play', [['Speed', 1]], 'play'], pause: ['Pause', [], 'pause'], stop: ['Stop', [], 'stop'], next: ['Next', [], 'next'], prev: ['Previous', [], 'previous'] };
    // Only explicit user commands reach the renderer. Unsupported ones (per GetCurrentTransportActions, when it answers) are refused here too.
    async function command(name, arg) {
      if (!R) return { ok: false, error: 'not monitoring' }; const g = gen; d.log('monitor: command ' + name + ' requested by the user');
      const allowed = k => !S.actions || S.actions[k] === true || (k === 'play' && S.transport !== 'playing') || (k === 'stop' && S.transport !== 'stopped');
      let r;
      if (name === 'seek') { const sec = Number(arg); if (!Number.isFinite(sec) || sec < 0 || (S.duration && sec > S.duration)) return { ok: false, error: 'bad position' }; if (S.actions ? !S.actions.seek : true) return { ok: false, error: 'unsupported' }; r = await call('Seek', [['Unit', 'REL_TIME'], ['Target', av.formatTime(sec)]]); }
      else { const c = CMD[name]; if (!c) return { ok: false, error: 'unknown command' }; if (!allowed(c[2])) return { ok: false, error: 'unsupported' }; if ((name === 'next' || name === 'prev') && !S.actions) return { ok: false, error: 'unsupported' }; r = await call(c[0], c[1]); }
      if (g !== gen) return { ok: false, error: 'stopped' };
      if (timer) d.clearTimer(timer); timer = null; await new Promise(res => d.setTimer(res, 250)); await poll();   // reflect what the renderer really did
      return r.ok ? { ok: true } : { ok: false, error: r.kind === 'fault' ? 'fault ' + (r.fault && r.fault.code) : r.kind };
    }
    const artUri = () => (S.track ? S.track.artUri : '');
    const snapshot = () => ({ status: S.status, renderer: S.renderer, transport: S.transport, transportStatus: S.transportStatus, track: S.track ? { title: S.track.title, artist: S.track.artist, album: S.track.album, upnpClass: S.track.upnpClass, hasUri: S.track.hasUri, metadata: S.track.metadata } : null, position: S.position, duration: S.duration, at: S.at, now: d.now(), actions: S.actions, next: S.next, error: S.error, seq: S.seq, updated: S.updated, events: S.events, tech: S.tech, artKey: S.track && S.track.artUri ? hashKey(S.track.artUri) : '' });
    return { start, stop, poll, command, onEvent, snapshot, artUri, isRunning: () => !!R, current: () => (R ? R.renderer : null), _state: S };
  }

  const M = { parseMetadata, parseLastChange, parseActions, artUrlOk, createArtCache, createMonitor, absUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (self.G2P = self.G2P || {}).upnpmonitor = M;
})();
