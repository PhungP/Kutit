'use strict';
// SSDP lookup for the background service (Node dgram): used to find a speaker again after it power-cycled and came back on a new control port.
const dgram = require('dgram');
const ssdp = require('../core/ssdp.js');
const upnp = require('../core/upnp.js');

function search(ip, udn, opts) {
  const o = Object.assign({ port: 1900, mcast: ssdp.MCAST, timeoutMs: 3000, targets: ssdp.TARGETS.slice(0, 2) }, opts || {});
  return new Promise(function (resolve) {
    let done = false, sock; const fin = function (v) { if (done) return; done = true; try { sock.close(); } catch (e) {} clearTimeout(t); resolve(v); };
    try { sock = dgram.createSocket('udp4'); } catch (e) { return resolve(null); }
    const t = setTimeout(function () { fin(null); }, o.timeoutMs);
    sock.on('error', function () { fin(null); });
    sock.on('message', function (msg) { const r = ssdp.parseResponse(msg.toString('utf8')); if (r && (!udn || r.udn === String(udn).toLowerCase())) fin(r.location); });
    sock.bind(0, function () {
      const send = function (host, port) { o.targets.forEach(function (st) { let pkt; try { pkt = Buffer.from(ssdp.buildMSearch(st, { host: host + ':' + port })); } catch (e) { return; } sock.send(pkt, 0, pkt.length, port, host, function () {}); }); };
      if (ip) send(ip, o.port); if (o.mcast) send(o.mcast, o.port);
    });
  });
}
// -> { ip, services:[{type,controlUrl}] } or null
async function rediscover(renderer, httpCall, opts) {
  const loc = await search(renderer.ip, renderer.udn, opts); if (!loc) return null;
  const res = await httpCall({ url: loc, method: 'GET', headers: {}, timeoutMs: 4000 }); if (res.status !== 200) return null;
  const desc = upnp.parseDeviceDescription(res.body, loc); if (desc.udn !== String(renderer.udn).toLowerCase()) return null;
  return { ip: new URL(loc).hostname, services: desc.services.filter(function (s) { return /:service:(AVTransport|RenderingControl):/.test(s.type); }).map(function (s) { return { type: s.type, controlUrl: s.controlUrl }; }) };
}
module.exports = { search: search, rediscover: rediscover };
