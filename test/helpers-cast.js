// A fake Google Cast device for tests: a TLS server (self-signed certificate made with the openssl CLI at run time) that speaks enough CASTV2 to launch the
// Default Media Receiver, LOAD/PLAY/PAUSE/SEEK/STOP a "file", report MEDIA_STATUS, volume, heartbeat, and misbehave on demand. Positions advance with real time * speed.
const tls = require('node:tls'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'); const C = require('../src/core/castv2.js');
let creds = null;
function credentials() {
  if (creds !== null) return creds; try { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g2p-cast-')), k = path.join(dir, 'k.pem'), c = path.join(dir, 'c.pem'); cp.execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', k, '-out', c, '-days', '2', '-subj', '/CN=fake-cast'], { stdio: 'ignore' }); creds = { key: fs.readFileSync(k), cert: fs.readFileSync(c) }; fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { creds = false; }
  return creds;
}
async function fakeCast(opts) {
  const o = Object.assign({ dur: 60, speed: 1, launchDelayMs: 0, bufferMs: 20, volume: 0.5, launchFailures: 0, launchFailDelayMs: 60 }, opts || {}), cr = credentials(); if (!cr) throw new Error('openssl unavailable');
  const D = { received: [], conns: new Set(), app: null, media: null, volume: { level: o.volume, muted: false }, silent: false, failLoad: false, launches: 0, pings: 0, loads: [], seq: 0 };
  const now = () => Date.now(), cur = () => { const m = D.media; if (!m) return 0; if (m.state === 'PLAYING') { const p = m.pos + (now() - m.t) / 1000 * o.speed; if (p >= m.dur) { m.pos = m.dur; m.state = 'IDLE'; m.idleReason = 'FINISHED'; } else return p; } return m.pos; };
  const mediaPayload = id => { const m = D.media; if (!m) return { type: 'MEDIA_STATUS', requestId: id, status: [] }; const pos = cur(); return { type: 'MEDIA_STATUS', requestId: id, status: [Object.assign({ mediaSessionId: m.id, playerState: m.state, currentTime: pos, media: { duration: m.dur, contentId: m.url } }, m.state === 'IDLE' && m.idleReason ? { idleReason: m.idleReason } : {})] }; };
  const recvPayload = id => ({ type: 'RECEIVER_STATUS', requestId: id, status: { applications: D.app ? [D.app] : [], volume: { level: D.volume.level, muted: D.volume.muted } } });
  const out = (s, source, ns, payload) => { try { if (!s.destroyed) s.write(C.frame({ source, dest: 'sender-0', namespace: ns, payload })); } catch (e) {} };
  const broadcast = () => D.conns.forEach(s => out(s, D.app ? D.app.transportId : 'receiver-0', C.NS.media, mediaPayload(0)));
  function onMsg(s, m) {
    const p = C.json(m) || {}; D.received.push({ ns: m.namespace, dest: m.dest, type: p.type, payload: p }); if (D.silent) return;
    if (m.namespace === C.NS.heartbeat) { if (p.type === 'PING') { D.pings++; out(s, 'receiver-0', C.NS.heartbeat, { type: 'PONG' }); } return; }
    if (m.namespace === C.NS.connection) return;
    if (m.namespace === C.NS.receiver) {
      if (p.type === 'GET_STATUS') return out(s, 'receiver-0', C.NS.receiver, recvPayload(p.requestId));
      if (p.type === 'LAUNCH') { D.launches++; if (D.launches <= o.launchFailures) return setTimeout(() => out(s, 'receiver-0', C.NS.receiver, { type: 'LAUNCH_ERROR', requestId: p.requestId, reason: 'CANCELLED' }), o.launchFailDelayMs); const reply = () => { if (!D.app) { D.seq++; D.app = { appId: p.appId, transportId: 'web-' + D.seq, sessionId: 'sess-' + D.seq, displayName: 'Default Media Receiver' }; } out(s, 'receiver-0', C.NS.receiver, recvPayload(p.requestId)); }; return o.launchDelayMs ? setTimeout(reply, o.launchDelayMs) : reply(); }
      if (p.type === 'STOP') { D.app = null; D.media = null; return out(s, 'receiver-0', C.NS.receiver, recvPayload(p.requestId)); }
      if (p.type === 'SET_VOLUME') { if (p.volume && typeof p.volume.level === 'number') D.volume.level = p.volume.level; if (p.volume && typeof p.volume.muted === 'boolean') D.volume.muted = p.volume.muted; return out(s, 'receiver-0', C.NS.receiver, recvPayload(p.requestId)); }
      return;
    }
    if (m.namespace === C.NS.media && D.app && m.dest === D.app.transportId) {
      const reply = () => out(s, D.app.transportId, C.NS.media, mediaPayload(p.requestId));
      if (p.type === 'GET_STATUS') return reply();
      if (p.type === 'LOAD') { D.loads.push(p.media); if (D.failLoad) return out(s, D.app.transportId, C.NS.media, { type: 'LOAD_FAILED', requestId: p.requestId, detailedErrorCode: 905 }); if (!p.media || !/^http:\/\//.test(p.media.contentId || '')) return out(s, D.app.transportId, C.NS.media, { type: 'INVALID_REQUEST', requestId: p.requestId, reason: 'INVALID_COMMAND' });
        D.media = { id: ++D.seq, url: p.media.contentId, state: 'BUFFERING', pos: Number(p.currentTime) || 0, dur: o.dur, t: now(), idleReason: '' }; const mid = D.media.id; reply(); setTimeout(() => { if (D.media && D.media.id === mid && D.media.state === 'BUFFERING') { D.media.state = 'PLAYING'; D.media.t = now(); broadcast(); } }, o.bufferMs); return; }
      const mm = D.media; if (!mm || p.mediaSessionId !== mm.id) return out(s, D.app.transportId, C.NS.media, { type: 'INVALID_REQUEST', requestId: p.requestId, reason: 'INVALID_MEDIA_SESSION_ID' });
      if (p.type === 'PLAY') { if (mm.state === 'PAUSED') { mm.state = 'PLAYING'; mm.t = now(); } return reply(); }
      if (p.type === 'PAUSE') { mm.pos = cur(); if (mm.state === 'PLAYING') mm.state = 'PAUSED'; return reply(); }
      if (p.type === 'SEEK') { mm.pos = Math.max(0, Math.min(mm.dur, Number(p.currentTime) || 0)); mm.t = now(); if (mm.state === 'IDLE' && mm.idleReason === 'FINISHED') { mm.state = 'PLAYING'; mm.idleReason = ''; } return reply(); }
      if (p.type === 'STOP') { mm.pos = cur(); mm.state = 'IDLE'; mm.idleReason = 'CANCELLED'; return reply(); }
    }
  }
  const server = tls.createServer({ key: cr.key, cert: cr.cert }, s => { D.conns.add(s); const df = new C.Deframer(); s.on('data', ch => { for (const m of df.feed(ch)) onMsg(s, m); if (df.failed) s.destroy(); }); s.on('close', () => D.conns.delete(s)); s.on('error', () => {}); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); D.port = server.address().port;
  D.drop = () => D.conns.forEach(s => s.destroy());                                   // network drop: sockets die, the app and the media keep running on the "device"
  D.garbage = () => D.conns.forEach(s => { const h = Buffer.alloc(4); h.writeUInt32BE(C.MAX_FRAME + 5, 0); s.write(h); });   // hostile device: an oversize frame
  D.finish = () => { if (D.media) { D.media.pos = D.media.dur; D.media.state = 'IDLE'; D.media.idleReason = 'FINISHED'; broadcast(); } };
  D.errorOut = () => { if (D.media) { D.media.state = 'IDLE'; D.media.idleReason = 'ERROR'; broadcast(); } };
  D.position = cur; D.last = type => D.received.filter(r => r.type === type).pop();
  D.close = () => new Promise(r => { D.drop(); server.close(r); });
  return D;
}
module.exports = { fakeCast, available: () => !!credentials() };
