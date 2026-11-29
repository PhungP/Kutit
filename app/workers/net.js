// Worker "net": SSDP over UDP via tizentvwasm sockets. No parsing here beyond decoding bytes.
importScripts('../core/ssdp.js');
const T = self.tizentvwasm, SM = T.SocketsManager, NA = T.NetAddress, PF = T.PollFd, PL = T.PollFlags;
const ssdp = self.G2P.ssdp, dec = new TextDecoder(), enc = new TextEncoder();
const addr = (ip, port) => new NA('af_inet', Uint8Array.from(ip.split('.').map(Number)), port);
const ipRe = /^\d{1,3}(\.\d{1,3}){3}$/;
let cancelled = new Set();
onmessage = e => {
  const m = e.data;
  if (m.type === 'cancel') cancelled.add(m.id);
  else if (m.type === 'search') search(m).catch(err => postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) }));
  else if (m.type === 'localip') { try { postMessage({ type: 'localip', id: m.id, ip: localIp(m.target) }); } catch (err) { postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) }); } }
};
function localIp(target) {
  if (!ipRe.test(target)) throw new Error('bad target');
  const s = SM.create('af_inet', 'sock_dgram', 0);
  try { SM.connect(s, addr(target, 9)); return Array.from(SM.getSockName(s).bytes).join('.'); } finally { SM.close(s); }
}
async function search({ id, targets, mcast, unicast = [], mx = 2, timeoutMs = 6000 }) {
  const s = SM.create('af_inet', 'sock_dgram', 0); let count = 0;
  try {
    SM.bind(s, addr('0.0.0.0', 0));
    const send = () => {
      for (const st of targets) {
        if (mcast) SM.sendTo(s, enc.encode(ssdp.buildMSearch(st, { mx })), 0, addr(ssdp.MCAST, ssdp.PORT));
        for (const ip of unicast) if (ipRe.test(ip)) SM.sendTo(s, enc.encode(ssdp.buildMSearch(st, { mx, host: ip + ':1900' })), 0, addr(ip, ssdp.PORT));
      }
    };
    send(); let resent = false; const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs && !cancelled.has(id) && count < 128) {
      if (!resent && Date.now() - t0 > 1000) { send(); resent = true; }     // one resend only (bounded retry)
      const p = new PF(s, PL.POLLIN);
      if (SM.poll([p], 200) && (p.revents & PL.POLLIN)) {
        const buf = new Uint8Array(2048); SM.recvFrom(s, buf, 0);
        let end = buf.length; while (end > 0 && buf[end - 1] === 0) end--;
        postMessage({ type: 'ssdp', id, text: dec.decode(buf.subarray(0, end)) }); count++;
      }
      await new Promise(r => setTimeout(r, 0));
    }
  } finally { try { SM.close(s); } catch (e) {} cancelled.delete(id); }
  postMessage({ type: 'search-done', id, count });
}
