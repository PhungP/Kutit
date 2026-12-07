// Test helper: the service refuses POSTs without the X-Kutit header (audit K-1; the real UI adds it in its http helper). Requiring this file makes every Node http.request POST to a
// loopback address carry it, unless the request sets X-Kutit itself or X-Kutit-Raw (tests of the refusal).
const http = require('node:http'); const orig = http.request;
http.request = function (a, b, c) {
  const o = typeof a === 'string' || a instanceof URL ? b : a; const wrapped = o && typeof o === 'object' && String(o.method || 'GET').toUpperCase() === 'POST' && /^(127\.0\.0\.1|localhost)?$/.test(String(o.hostname || o.host || '127.0.0.1')) ? Object.assign({}, o, { headers: (o.headers || {})['X-Kutit-Raw'] ? o.headers : Object.assign({ 'X-Kutit': '1' }, o.headers || {}) }) : o;
  return typeof a === 'string' || a instanceof URL ? orig.call(http, a, wrapped, c) : orig.call(http, wrapped, b);
};
