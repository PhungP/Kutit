'use strict';
// Tizen TV service entry. Picks the first free port in 8890..8899 (a previous service process can keep a port for minutes after an update).
const ms = require('./mediaserver.js');
let svc = null;
module.exports.onStart = function () {
  svc = ms.createService({ mediaRoot: '/media', devSha: false });
  const PORTS = [8890, 8891, 8892, 8893, 8894, 8895, 8896, 8897, 8898, 8899];
  svc.listen(PORTS).then(function (p) { svc.port = p; PORTS.forEach(function (q) { if (q === p) return; const r = require('http').request({ host: '127.0.0.1', port: q, path: '/api/retire', method: 'POST', headers: { 'Content-Length': 0, 'X-Kutit': '1' }, timeout: 1500 }, function (rs) { rs.resume(); }); r.on('error', function () {}); r.on('timeout', function () { r.destroy(); }); r.end(); }); }, function (e) { svc = null; });
};
module.exports.onRequest = function () {};
module.exports.onExit = function () { if (svc) svc.close(); };
