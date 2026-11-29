// Worker "media": HTTP media server (non-blocking, concurrent, chunked, GET/HEAD/Range). Closes every socket on 'stop'.
importScripts('../core/range.js');
const T = self.tizentvwasm, SM = T.SocketsManager, NA = T.NetAddress, PF = T.PollFd, PL = T.PollFlags, NB = T.SockFlags.SOCK_NONBLOCK;
const { parseRange } = self.G2P.range;
const CH = 64 * 1024, MAX_CONNS = 8, REQ_TIMEOUT_MS = 5000, STALL_MS = 30000;
const enc = new TextEncoder(), dec = new TextDecoder();
const REASONS = { 200: 'OK', 206: 'Partial Content', 400: 'Bad Request', 404: 'Not Found', 405: 'Method Not Allowed', 416: 'Range Not Satisfiable', 503: 'Service Unavailable' };
const wouldBlock = e => /EAGAIN|temporarily unavailable|\(11\)/i.test(String(e && e.message || e));
const routes = new Map();   // path -> {blob|remote,size,mime,pn}
let rid = 0; const reads = new Map();
const readChunk = (rt, o, n) => rt.blob ? rt.blob.slice(o, o + n).arrayBuffer().then(b => new Uint8Array(b)) : new Promise((res, rej) => { const id = ++rid; const t = setTimeout(() => { reads.delete(id); rej(new Error('read timeout')); }, 10000); reads.set(id, { res, rej, t }); postMessage({ type: 'read', rid: id, id: rt.remote, offset: o, len: n }); });
let stopping = false, running = false;
onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === 'start') { if (running) return postMessage({ type: 'error', message: 'already running' }); running = true; serve(m).catch(err => { running = false; postMessage({ type: 'error', message: 'FATAL ' + (err && err.message || err) }); }); }
    else if (m.type === 'add') { if (m.remote) { routes.set('/m/' + m.token + '.' + m.ext, { remote: m.remote.id, size: m.remote.size, mime: m.mime, pn: m.pn || '' }); postMessage({ type: 'added', size: m.remote.size }); } else { const blob = await (await fetch(m.file)).blob(); routes.set('/m/' + m.token + '.' + m.ext, { blob, size: blob.size, mime: m.mime, pn: m.pn || '' }); postMessage({ type: 'added', size: blob.size }); } }
    else if (m.type === 'chunk') { const r = reads.get(m.rid); if (r) { reads.delete(m.rid); clearTimeout(r.t); m.error ? r.rej(new Error(m.error)) : r.res(new Uint8Array(m.data)); } }
    else if (m.type === 'remove') routes.delete('/m/' + m.token + '.' + m.ext);
    else if (m.type === 'stop') stopping = true;
  } catch (err) { postMessage({ type: 'error', message: String(err && err.message || err) }); }
};
function parse(req) {
  const lines = req.split('\r\n'); const m = /^([A-Z]+) (\/[^ ]*) HTTP\/1\.[01]$/.exec(lines[0]); if (!m) return { err: 400 };
  const r = lines.slice(1).find(l => /^range:/i.test(l)); return { method: m[1], path: m[2], range: r ? r.slice(r.indexOf(':') + 1).trim() : '', ua: ((lines.find(l => /^user-agent:/i.test(l)) || '').split(': ')[1] || '-').slice(0, 40) };
}
function plan(p) {
  if (p.err) return { status: p.err };
  const rt = routes.get(p.path); if (!rt) return { status: 404 };
  if (p.method !== 'GET' && p.method !== 'HEAD') return { status: 405 };
  const r = parseRange(p.range, rt.size);
  if (r.type === 'invalid') return { status: 416, rt };
  if (r.type === 'range') return { status: 206, start: r.start, end: r.end, len: r.end - r.start + 1, rt };
  return { status: 200, start: 0, end: rt.size - 1, len: rt.size, rt };
}
function header(pl) {
  let h = 'HTTP/1.1 ' + pl.status + ' ' + REASONS[pl.status] + '\r\n';
  if (pl.status === 200 || pl.status === 206) {
    h += 'Content-Type: ' + pl.rt.mime + '\r\nAccept-Ranges: bytes\r\nContent-Length: ' + pl.len + '\r\ntransferMode.dlna.org: Streaming\r\ncontentFeatures.dlna.org: ' + (pl.rt.pn ? 'DLNA.ORG_PN=' + pl.rt.pn + ';' : '') + 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000\r\n';
    if (pl.status === 206) h += 'Content-Range: bytes ' + pl.start + '-' + pl.end + '/' + pl.rt.size + '\r\n';
  } else { h += 'Content-Length: 0\r\n'; if (pl.status === 416) h += 'Content-Range: bytes */' + pl.rt.size + '\r\n'; }
  return enc.encode(h + 'Connection: close\r\n\r\n');
}
async function serve({ port, subnet }) {
  const ls = SM.create('af_inet', 'sock_stream', 0);
  SM.setSockOpt(ls, 'sol_socket', 'so_reuseaddr', 1);
  try { SM.bind(ls, new NA('af_inet', Uint8Array.from([0, 0, 0, 0]), port)); SM.listen(ls, 16); } catch (err) { try { SM.close(ls); } catch (e) {} running = false; return postMessage({ type: 'error', message: 'bind/listen failed: ' + (err.message || err) }); }
  postMessage({ type: 'listening', port });
  const conns = new Set();
  const close = (c, why) => { try { SM.close(c.fd); } catch (e) {} conns.delete(c); if (why) postMessage({ type: 'log', message: why }); };
  while (!stopping) {
    const lp = new PF(ls, PL.POLLIN), pfs = [lp], list = [...conns];
    for (const c of list) { c.pf = new PF(c.fd, c.state === 'req' ? PL.POLLIN : PL.POLLOUT); pfs.push(c.pf); }
    let n = 0; try { n = SM.poll(pfs, 100); } catch (err) { postMessage({ type: 'log', message: 'poll error ' + err.message }); }
    const now = Date.now();
    if (n && (lp.revents & PL.POLLIN)) {
      let fd; try { fd = SM.accept4(ls, NB); } catch (err) { fd = undefined; }
      if (fd !== undefined) {
        let ok = false, ip = '?'; try { const b = SM.getPeerName(fd).bytes; ip = Array.from(b).join('.'); ok = b[0] === subnet[0] && b[1] === subnet[1] && b[2] === subnet[2]; } catch (err) {}
        if (!ok) { try { SM.close(fd); } catch (e) {} postMessage({ type: 'log', message: 'rejected non-LAN peer' }); }
        else if (conns.size >= MAX_CONNS) { try { SM.send(fd, enc.encode('HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'), 0); SM.close(fd); } catch (e) {} postMessage({ type: 'log', message: '503 max connections' }); }
        else conns.add({ fd, ip, state: 'req', t0: now, tl: now, buf: '', sent: 0, hOff: 0 });
      }
    }
    for (const c of list) {
      if (!conns.has(c)) continue; const rev = c.pf.revents | 0;
      if ((rev & (PL.POLLERR | PL.POLLHUP | PL.POLLNVAL)) && !(rev & PL.POLLIN)) { close(c, 'peer closed (' + c.state + ') from ' + c.ip + ' sent=' + c.sent); continue; }
      try {
        if (c.state === 'req') {
          if (now - c.t0 > REQ_TIMEOUT_MS) { close(c, 'request timeout'); continue; } if (!(rev & PL.POLLIN)) continue;
          const b = new Uint8Array(2048); let r; try { r = SM.recv(c.fd, b, 0); } catch (err) { if (wouldBlock(err)) continue; throw err; }
          if (!(r > 0)) { close(c, 'peer closed before request'); continue; }
          c.buf += dec.decode(b.subarray(0, r)); if (c.buf.length > 8192) { close(c, 'request too large'); continue; }
          const end = c.buf.indexOf('\r\n\r\n'); if (end < 0) continue;
          const p = parse(c.buf.slice(0, end)); c.p = p; c.pl = plan(p); c.head = header(c.pl); c.state = 'send'; c.pos = c.pl.start || 0; c.tl = now;
        }
        if (c.state === 'send') {
          if (!(rev & PL.POLLOUT)) { if (now - c.tl > STALL_MS) close(c, 'send stalled'); continue; }
          if (!c.pend || c.pend.length === 0) {
            if (c.hOff < c.head.length) { c.pend = c.head.subarray(c.hOff); c.isHead = true; }
            else if (c.p.method === 'GET' && (c.pl.status === 200 || c.pl.status === 206) && c.pos <= c.pl.end) { const nn = Math.min(CH, c.pl.end + 1 - c.pos); c.pend = await readChunk(c.pl.rt, c.pos, nn); if (c.pend.length !== nn) throw new Error('short read ' + c.pend.length + '/' + nn); c.isHead = false; }
            else { postMessage({ type: 'req', ip: c.ip, method: c.p.method || '?', status: c.pl.status, range: c.p.range || '', bytes: c.sent, ua: c.p.ua || '-' }); close(c); continue; }
          }
          let w; try { w = SM.send(c.fd, c.pend, 0); } catch (err) { if (wouldBlock(err)) continue; throw err; }
          if (w > 0) { c.tl = now; if (c.isHead) c.hOff += w; else { c.pos += w; c.sent += w; } c.pend = c.pend.subarray(w); }
        }
      } catch (err) { close(c, /104|reset|pipe/i.test(String(err.message)) ? 'reset by peer (normal on seek/stop) from ' + c.ip + ' sent=' + c.sent : 'conn error ' + err.message); }
    }
    await new Promise(r => setTimeout(r, 0));
  }
  for (const c of [...conns]) close(c); try { SM.close(ls); } catch (e) {}
  running = false; stopping = false; postMessage({ type: 'stopped' });
}
