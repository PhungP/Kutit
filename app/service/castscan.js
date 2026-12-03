'use strict';
// Google Cast speaker discovery for the background service (Node dgram, multicast DNS). SCAN ONLY: it lists the devices that answer; it does not talk the Cast protocol.
// A query sent from an ordinary (non-5353) source port is a "legacy unicast" query (RFC 6762 6.7): compliant responders answer straight to that port, so no multicast membership is needed.
// As an extra, best effort, a passive listener joins the mDNS group (port 5353, shared) to catch devices that announce by multicast; if the TV refuses it, scanning still works.
// Node 12 safe (no optional chaining / nullish coalescing). Everything received is untrusted: parsing and text cleaning live in core/mdns.js.
const dgram = require('dgram'), os = require('os');
const M = require('../core/mdns.js');
const GROUP = '224.0.0.251', PORT = 5353, MAX_POOL = 2000;

function localAddrs() {
  const out = []; try { const n = os.networkInterfaces(); Object.keys(n).forEach(function (k) { (n[k] || []).forEach(function (a) { if ((a.family === 'IPv4' || a.family === 4) && !a.internal && out.indexOf(a.address) < 0) out.push(a.address); }); }); } catch (e) {}
  return out;
}
const msgOf = function (e) { return String((e && (e.code || e.message)) || e).slice(0, 60); };

// opts: { timeoutMs = 4000 (clamped 500..10000), interfaces = [local IPv4 addresses], target = { host: '224.0.0.251', port: 5353 }, passive = (target.port === 5353), repeat = [0, 700, 1700] }
// -> { devices: [...], interfaces: <sockets that opened>, packets: <valid mDNS packets>, errors: [codes] }
function scan(opts) {
  const o = opts || {}, timeoutMs = Math.max(500, Math.min(10000, Number(o.timeoutMs) || 4000)), target = o.target || { host: GROUP, port: PORT };
  const addrs = (o.interfaces && o.interfaces.length ? o.interfaces : localAddrs()).slice(0, 8), list = addrs.length ? addrs : [''];   // no usable interface: let the OS pick one
  const passive = o.passive === undefined ? target.port === PORT : !!o.passive, repeat = o.repeat || [0, 700, 1700];
  return new Promise(function (resolve) {
    const socks = [], timers = [], errors = [], seen = {}, pool = [], src = {}; let packets = 0, opened = 0, finished = false;
    const onPacket = function (msg, rinfo) {
      const p = M.parse(msg); if (!p) return; packets++;
      for (let i = 0; i < p.records.length; i++) {
        const r = p.records[i]; if (pool.length >= MAX_POOL) break; const key = r.type + '|' + r.name + '|' + (r.ptr || r.target || r.ip || '') + '|' + (r.port || '') + '|' + (r.txt ? JSON.stringify(r.txt) : '');
        if (seen[key]) continue; seen[key] = true; pool.push(r);
        if (rinfo && rinfo.address && /\._googlecast\._tcp\.local$/.test(r.type === 12 ? (r.ptr || '') : r.name)) src[r.type === 12 ? r.ptr : r.name] = rinfo.address;
      }
    };
    const finish = function () {
      if (finished) return; finished = true; timers.forEach(clearTimeout); socks.forEach(function (s) { try { s.close(); } catch (e) {} });
      let devices = []; try { devices = M.castDevices(pool, src); } catch (e) { errors.push('parse'); }
      resolve({ devices: devices, interfaces: opened, packets: packets, errors: errors.slice(0, 8) });
    };
    const open = function (addr, isPassive) {
      let s; try { s = dgram.createSocket(isPassive ? { type: 'udp4', reuseAddr: true } : 'udp4'); } catch (e) { errors.push(msgOf(e)); return; }
      socks.push(s); s.on('error', function (e) { if (!isPassive) errors.push(msgOf(e)); try { s.close(); } catch (z) {} }); s.on('message', onPacket);
      const ready = function () {
        if (isPassive) { try { s.addMembership(GROUP, addr || undefined); } catch (e) { return; } return; }
        opened++; try { s.setMulticastTTL(255); if (addr) s.setMulticastInterface(addr); } catch (e) {}
        const q = M.buildQuery(M.CAST_SERVICE, { unicast: true });
        repeat.forEach(function (ms) { timers.push(setTimeout(function () { if (!finished) { try { s.send(q, 0, q.length, target.port, target.host, function (err) { if (err) errors.push(msgOf(err)); }); } catch (e) { errors.push(msgOf(e)); } } }, ms)); });
      };
      try { if (isPassive) s.bind(PORT, ready); else if (addr) s.bind(0, addr, ready); else s.bind(0, ready); } catch (e) { if (!isPassive) errors.push(msgOf(e)); }
    };
    list.forEach(function (a) { open(a, false); }); if (passive) list.forEach(function (a) { open(a, true); });
    timers.push(setTimeout(finish, timeoutMs));
  });
}
module.exports = { scan: scan, localAddrs: localAddrs };
