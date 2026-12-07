'use strict';
// DNS lookup for the service's outgoing HTTP clients that refuses names resolving to loopback / link-local / unspecified addresses (audit K-7): the redirect guard only sees the NAME, and a
// name can point at 127.0.0.1 (or be re-pointed between check and connect). Literal IPs never reach this hook (Node skips lookup for them). Node 12 safe.
const dns = require('dns'); const NG = require('../core/netguard.js');
function lookup(host, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  dns.lookup(host, opts, function (err, addr, fam) {
    if (err) return cb(err); const list = Array.isArray(addr) ? addr.map(function (a) { return a.address; }) : [addr];
    for (let i = 0; i < list.length; i++) if (NG.blockedHost(list[i])) { const e = new Error('blocked address'); e.code = 'EBLOCKED'; return cb(e); }
    cb(null, addr, fam);
  });
}
module.exports = { lookup: lookup };
