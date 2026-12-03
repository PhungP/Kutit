// Minimal multicast-DNS helpers for discovering Google Cast devices (service type _googlecast._tcp.local). Pure functions, no I/O: the TV service does the UDP.
// Node 12 + browser safe (no optional chaining or nullish coalescing). Everything parsed here comes from the LAN and is untrusted: sizes, counts, name-compression loops and text are bounded and sanitised.
(function () {
  const CAST_SERVICE = '_googlecast._tcp.local';
  const T = { A: 1, PTR: 12, TXT: 16, AAAA: 28, SRV: 33 };
  const MAX_PACKET = 9000, MAX_RECORDS = 300, MAX_NAME = 255, MAX_JUMPS = 20;
  const lower = s => String(s || '').toLowerCase().replace(/\.$/, '');
  const clean = (s, n) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 64);
  const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

  // QUERY for a PTR record. unicast = set the "unicast response" (QU) bit. Sent from a source port other than 5353 the responder replies unicast anyway (RFC 6762 6.7).
  function buildQuery(name, opts) {
    const o = opts || {}, labels = lower(name || CAST_SERVICE).split('.'), parts = [Buffer.from([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0])];
    for (const l of labels) { const b = Buffer.from(l, 'utf8'); if (!b.length || b.length > 63) throw new Error('mdns: bad label'); parts.push(Buffer.from([b.length]), b); }
    const tail = Buffer.alloc(5); tail[0] = 0; tail.writeUInt16BE(T.PTR, 1); tail.writeUInt16BE(o.unicast === false ? 1 : 0x8001, 3); parts.push(tail); return Buffer.concat(parts);
  }

  // name at offset -> { name, next } (next = offset after the name in the original stream); null when malformed
  function readName(buf, off) {
    const labels = []; let pos = off, next = -1, jumps = 0, total = 0;
    for (;;) {
      if (pos >= buf.length) return null; const len = buf[pos];
      if (len === 0) { if (next < 0) next = pos + 1; break; }
      if ((len & 0xc0) === 0xc0) { if (pos + 1 >= buf.length) return null; if (next < 0) next = pos + 2; if (++jumps > MAX_JUMPS) return null; pos = ((len & 0x3f) << 8) | buf[pos + 1]; continue; }
      if ((len & 0xc0) !== 0 || pos + 1 + len > buf.length) return null;
      total += len + 1; if (total > MAX_NAME) return null; labels.push(buf.slice(pos + 1, pos + 1 + len).toString('utf8')); pos += 1 + len;
    }
    return { name: labels.join('.'), next };
  }

  function parseTxt(b) { const out = {}; let i = 0; while (i < b.length) { const n = b[i++]; if (i + n > b.length) break; const s = b.slice(i, i + n).toString('utf8'); i += n; const eq = s.indexOf('='); if (eq > 0) { const k = s.slice(0, eq).toLowerCase(); if (!(k in out)) out[k] = s.slice(eq + 1); } else if (s) out[s.toLowerCase()] = ''; } return out; }

  // -> { id, flags, records:[{name,type,ttl,...}] } or null. Record shapes: PTR {ptr}, SRV {port,target}, TXT {txt:{k:v}}, A {ip}, AAAA {ip}
  function parse(buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 12 || buf.length > MAX_PACKET) return null;
    try {
      const qd = buf.readUInt16BE(4), an = buf.readUInt16BE(6), ns = buf.readUInt16BE(8), ar = buf.readUInt16BE(10); if (an + ns + ar > MAX_RECORDS || qd > 20) return null;
      let off = 12; for (let i = 0; i < qd; i++) { const n = readName(buf, off); if (!n || n.next + 4 > buf.length) return null; off = n.next + 4; }
      const records = [];
      for (let i = 0; i < an + ns + ar; i++) {
        const n = readName(buf, off); if (!n || n.next + 10 > buf.length) break;
        const type = buf.readUInt16BE(n.next), ttl = buf.readUInt32BE(n.next + 4), rl = buf.readUInt16BE(n.next + 8), rs = n.next + 10; if (rs + rl > buf.length) break; off = rs + rl;
        const r = { name: lower(n.name), rname: n.name, type, ttl };
        if (type === T.PTR) { const p = readName(buf, rs); if (!p) continue; r.ptr = lower(p.name); r.ptrRaw = p.name; }
        else if (type === T.SRV) { if (rl < 7) continue; const t = readName(buf, rs + 6); if (!t) continue; r.port = buf.readUInt16BE(rs + 4); r.target = lower(t.name); }
        else if (type === T.TXT) r.txt = parseTxt(buf.slice(rs, rs + rl));
        else if (type === T.A) { if (rl !== 4) continue; r.ip = buf[rs] + '.' + buf[rs + 1] + '.' + buf[rs + 2] + '.' + buf[rs + 3]; }
        else if (type === T.AAAA) { if (rl !== 16) continue; const g = []; for (let k = 0; k < 16; k += 2) g.push(buf.readUInt16BE(rs + k).toString(16)); r.ip = g.join(':'); }
        else continue;
        records.push(r);
      }
      return { id: buf.readUInt16BE(0), flags: buf.readUInt16BE(2), records };
    } catch (e) { return null; }
  }

  // Cast capability bits (TXT "ca"): 1 video out, 2 video in, 4 audio out, 8 audio in, 32 dev mode
  function kindOf(model, ca) { if (/group/i.test(model || '')) return 'group'; if (ca & 1) return 'video'; if (ca & 4) return 'audio'; return 'unknown'; }
  const KIND_RANK = { audio: 0, group: 1, video: 2, unknown: 3 };

  // records = every record seen (any number of packets); srcIp = { '<instance name>': '<ip the packet came from>' } fallback when no A record arrived
  // -> [{ id, name, model, kind, ip, port, version, instance }] one per instance, sorted (speakers first, then by name)
  function castDevices(records, srcIp) {
    const by = {}; const get = (name, type) => (by[name + '|' + type] = by[name + '|' + type] || []); const inst = {};
    for (const r of records || []) { if (!r || !r.name) continue; get(r.name, r.type).push(r); if (r.type === T.PTR && r.name === CAST_SERVICE && r.ptr) inst[r.ptr] = r.ptrRaw || r.ptr; }
    for (const r of records || []) { if (r && r.type === T.SRV && /\._googlecast\._tcp\.local$/.test(r.name) && !inst[r.name]) inst[r.name] = r.rname || r.name; }   // an SRV without its PTR still names a device
    const out = [];
    for (const name of Object.keys(inst)) {
      const srv = (get(name, T.SRV)[0]) || {}, txt = Object.assign({}, ...get(name, T.TXT).map(x => x.txt || {}));
      let ip = ''; const a = get(srv.target || '', T.A)[0]; if (a && IPV4.test(a.ip)) ip = a.ip; else if (srcIp && IPV4.test(String((srcIp || {})[name] || ''))) ip = srcIp[name];
      if (!ip) continue;
      const port = srv.port > 0 && srv.port < 65536 ? srv.port : 8009, label = String(inst[name] === true ? name : inst[name]).replace(/\._googlecast\._tcp\.local$/i, '');
      const model = clean(txt.md, 48), ca = parseInt(txt.ca, 10) || 0, friendly = clean(txt.fn, 64) || clean(model || label.replace(/-[0-9a-f]{32}$/i, ''), 64);
      out.push({ id: clean(txt.id || label, 64), name: friendly || ip, model, kind: kindOf(model, ca), ip, port, version: clean(txt.ve, 16), instance: clean(label, 80) });
    }
    const seen = {}, list = out.filter(d => { const k = d.id + '|' + d.ip; if (seen[k]) return false; seen[k] = true; return true; });
    return list.sort((x, y) => (KIND_RANK[x.kind] - KIND_RANK[y.kind]) || x.name.localeCompare(y.name) || x.ip.localeCompare(y.ip));
  }

  const M = { CAST_SERVICE, buildQuery, parse, castDevices, readName, kindOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (self.G2P = self.G2P || {}).mdns = M;
})();
