// Google Cast v2 (CASTV2) wire format: the CastMessage protobuf, the 4-byte length framing used on the TLS socket (port 8009), and the JSON payloads we exchange.
// Pure functions, no I/O (app/service/castclient.js does the TLS). Node 12 + browser safe (no optional chaining or nullish coalescing). Input from the device is untrusted: sizes and nesting are bounded.
(function () {
  const NS = {
    connection: 'urn:x-cast:com.google.cast.tp.connection',
    heartbeat: 'urn:x-cast:com.google.cast.tp.heartbeat',
    receiver: 'urn:x-cast:com.google.cast.receiver',
    media: 'urn:x-cast:com.google.cast.media',
  };
  const DEFAULT_MEDIA_RECEIVER = 'CC1AD845';
  const MAX_FRAME = 1024 * 1024, MAX_STR = 256 * 1024;

  // ---- protobuf (only what CastMessage needs): varint (wire 0) and length-delimited (wire 2); unknown fields are skipped
  function varint(n) { const out = []; while (n > 127) { out.push((n & 127) | 128); n = Math.floor(n / 128); } out.push(n); return Buffer.from(out); }
  const field = (num, wire, body) => Buffer.concat([varint(num * 8 + wire), body]);
  const str = (num, s) => { const b = Buffer.from(String(s), 'utf8'); return field(num, 2, Buffer.concat([varint(b.length), b])); };
  function readVarint(buf, pos) { let n = 0, mul = 1; for (let i = 0; i < 10; i++) { if (pos + i >= buf.length) return null; const b = buf[pos + i]; n += (b & 127) * mul; if (!(b & 128)) return { n, next: pos + i + 1 }; mul *= 128; } return null; }

  // CastMessage { protocol_version=1 (enum, 0 = CASTV2_1_0); source_id=2; destination_id=3; namespace=4; payload_type=5 (0 = STRING); payload_utf8=6 }
  function encodeMessage(m) {
    const payload = typeof m.payload === 'string' ? m.payload : JSON.stringify(m.payload);
    return Buffer.concat([field(1, 0, varint(0)), str(2, m.source), str(3, m.dest), str(4, m.namespace), field(5, 0, varint(0)), str(6, payload)]);
  }
  // -> { source, dest, namespace, payloadType, payload (string), binary (Buffer|null) } or null when malformed
  function decodeMessage(buf) {
    const m = { source: '', dest: '', namespace: '', payloadType: 0, payload: '', binary: null }; let pos = 0;
    while (pos < buf.length) {
      const k = readVarint(buf, pos); if (!k) return null; pos = k.next; const num = Math.floor(k.n / 8), wire = k.n % 8;
      if (wire === 0) { const v = readVarint(buf, pos); if (!v) return null; pos = v.next; if (num === 5) m.payloadType = v.n; }
      else if (wire === 2) { const l = readVarint(buf, pos); if (!l || l.n > MAX_STR || l.next + l.n > buf.length) return null; const body = buf.slice(l.next, l.next + l.n); pos = l.next + l.n;
        if (num === 2) m.source = body.toString('utf8'); else if (num === 3) m.dest = body.toString('utf8'); else if (num === 4) m.namespace = body.toString('utf8'); else if (num === 6) m.payload = body.toString('utf8'); else if (num === 7) m.binary = Buffer.from(body); }
      else if (wire === 1) { if (pos + 8 > buf.length) return null; pos += 8; } else if (wire === 5) { if (pos + 4 > buf.length) return null; pos += 4; } else return null;
    }
    return m;
  }
  // 4-byte big-endian length + message
  function frame(m) { const body = encodeMessage(m), head = Buffer.alloc(4); head.writeUInt32BE(body.length, 0); return Buffer.concat([head, body]); }
  // Stream parser: feed(chunk) -> [messages]; a frame over 1 MiB (or a malformed message) puts the parser in the failed state (caller closes the socket).
  class Deframer {
    // chunks are kept in a list and joined only when a whole frame is available: a device trickling one byte at a time cannot make this quadratic (audit K-3)
    constructor() { this.buf = Buffer.alloc(0); this.parts = []; this.partLen = 0; this.failed = false; }
    feed(chunk) {
      const out = []; if (this.failed) return out; this.parts.push(chunk); this.partLen += chunk.length;
      for (;;) {
        const have = this.buf.length + this.partLen; if (have < 4) break;
        if (this.buf.length < 4) { this.buf = Buffer.concat([this.buf].concat(this.parts)); this.parts = []; this.partLen = 0; }
        const len = this.buf.readUInt32BE(0); if (len === 0 || len > MAX_FRAME) { this.failed = true; this.buf = Buffer.alloc(0); this.parts = []; this.partLen = 0; break; }
        if (this.buf.length + this.partLen < 4 + len) break;
        if (this.parts.length) { this.buf = Buffer.concat([this.buf].concat(this.parts)); this.parts = []; this.partLen = 0; } const m = decodeMessage(this.buf.slice(4, 4 + len)); this.buf = this.buf.slice(4 + len); if (!m) { this.failed = true; this.buf = Buffer.alloc(0); break; } out.push(m);
      }
      return out;
    }
  }
  // parsed JSON payload of a message (null when it is not a JSON object)
  function json(m) { if (!m || m.payloadType !== 0) return null; try { const v = JSON.parse(m.payload); return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } }

  // ---- messages we send. source 'sender-0' is a fixed sender id; the platform destination is 'receiver-0'; an app's transportId is its destination
  const SENDER = 'sender-0', PLATFORM = 'receiver-0';
  const msg = (namespace, dest, payload) => ({ source: SENDER, dest, namespace, payload });
  const connect = dest => msg(NS.connection, dest, { type: 'CONNECT', origin: {}, userAgent: 'KutitPlay', connType: 0 });
  const close = dest => msg(NS.connection, dest, { type: 'CLOSE' });
  const ping = () => msg(NS.heartbeat, PLATFORM, { type: 'PING' }), pong = () => msg(NS.heartbeat, PLATFORM, { type: 'PONG' });
  const receiverStatus = id => msg(NS.receiver, PLATFORM, { type: 'GET_STATUS', requestId: id });
  const launch = (id, appId) => msg(NS.receiver, PLATFORM, { type: 'LAUNCH', appId: appId || DEFAULT_MEDIA_RECEIVER, requestId: id });
  const stopApp = (id, sessionId) => msg(NS.receiver, PLATFORM, { type: 'STOP', sessionId: String(sessionId), requestId: id });
  const volume = (id, v) => msg(NS.receiver, PLATFORM, { type: 'SET_VOLUME', volume: v, requestId: id });   // v = { level: 0..1 } or { muted: bool }
  const mediaStatus = (id, transportId) => msg(NS.media, transportId, { type: 'GET_STATUS', requestId: id });
  // media = { url, mime, title, artist, album }; metadataType 3 = music track
  function load(id, transportId, sessionId, media, startPos) {
    const md = { metadataType: 3 }; if (media.title) md.title = String(media.title).slice(0, 200); if (media.artist) md.artist = String(media.artist).slice(0, 200); if (media.album) md.albumName = String(media.album).slice(0, 200);
    return msg(NS.media, transportId, { type: 'LOAD', requestId: id, sessionId: String(sessionId), autoplay: true, currentTime: Math.max(0, Number(startPos) || 0), media: { contentId: String(media.url), contentType: String(media.mime), streamType: 'BUFFERED', metadata: md } });
  }
  const mediaCmd = (id, transportId, type, mediaSessionId, extra) => msg(NS.media, transportId, Object.assign({ type, requestId: id, mediaSessionId }, extra || {}));
  const play = (id, t, ms) => mediaCmd(id, t, 'PLAY', ms), pause = (id, t, ms) => mediaCmd(id, t, 'PAUSE', ms), stop = (id, t, ms) => mediaCmd(id, t, 'STOP', ms);
  const seek = (id, t, ms, sec) => mediaCmd(id, t, 'SEEK', ms, { currentTime: Math.max(0, Number(sec) || 0), resumeState: 'PLAYBACK_START' });

  // ---- reading what the device tells us
  // RECEIVER_STATUS -> { app: { appId, transportId, sessionId, name } | null, volume: { level (0..100) | null, muted } }
  function parseReceiverStatus(p) {
    const st = p && p.status; if (!st || typeof st !== 'object') return null; const a = Array.isArray(st.applications) && st.applications[0];
    const app = a && a.transportId ? { appId: String(a.appId || ''), transportId: String(a.transportId), sessionId: String(a.sessionId || ''), name: String(a.displayName || '').slice(0, 80) } : null;
    const v = st.volume && typeof st.volume === 'object' ? st.volume : {}; return { app, volume: { level: typeof v.level === 'number' ? Math.max(0, Math.min(100, Math.round(v.level * 100))) : null, muted: !!v.muted } };
  }
  // MEDIA_STATUS -> { mediaSessionId, state: 'PLAYING'|'PAUSED'|'BUFFERING'|'IDLE', idleReason, position, duration } | null (an empty status list = nothing loaded)
  function parseMediaStatus(p) {
    const l = p && Array.isArray(p.status) ? p.status : null; if (!l || !l.length) return null; const s = l[0]; if (!s || typeof s !== 'object') return null;
    const num = x => (typeof x === 'number' && isFinite(x) && x >= 0 ? x : 0), media = s.media && typeof s.media === 'object' ? s.media : {};
    return { mediaSessionId: typeof s.mediaSessionId === 'number' ? s.mediaSessionId : null, state: ['PLAYING', 'PAUSED', 'BUFFERING', 'IDLE'].indexOf(s.playerState) >= 0 ? s.playerState : 'IDLE', idleReason: String(s.idleReason || ''), position: num(s.currentTime), duration: num(media.duration) };
  }
  // error payloads of the media namespace -> short description, or '' when the payload is not an error
  function errorOf(p) { if (!p || typeof p.type !== 'string') return ''; if (['LOAD_FAILED', 'LOAD_CANCELLED', 'INVALID_PLAYER_STATE', 'INVALID_REQUEST', 'ERROR'].indexOf(p.type) < 0) return ''; return p.type + (p.reason ? ' (' + String(p.reason).slice(0, 60) + ')' : '') + (p.detailedErrorCode ? ' #' + Number(p.detailedErrorCode) : ''); }

  const C = { NS, DEFAULT_MEDIA_RECEIVER, SENDER, PLATFORM, encodeMessage, decodeMessage, frame, Deframer, json, connect, close, ping, pong, receiverStatus, launch, stopApp, volume, mediaStatus, load, play, pause, stop, seek, parseReceiverStatus, parseMediaStatus, errorOf, MAX_FRAME };
  if (typeof module !== 'undefined' && module.exports) module.exports = C; else (self.G2P = self.G2P || {}).castv2 = C;
})();
