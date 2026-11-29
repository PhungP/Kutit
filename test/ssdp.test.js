const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'); const ssdp = require('../src/core/ssdp.js');
const jbl = fs.readFileSync(__dirname + '/fixtures/jbl-ssdp-response.txt', 'utf8');
test('M-SEARCH packet is exact', () => {
  assert.equal(ssdp.buildMSearch('ssdp:all'), 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ssdp:all\r\n\r\n');
  assert.equal(ssdp.buildMSearch('upnp:rootdevice', { mx: 3, host: '192.168.1.41:1900' }), 'M-SEARCH * HTTP/1.1\r\nHOST: 192.168.1.41:1900\r\nMAN: "ssdp:discover"\r\nMX: 3\r\nST: upnp:rootdevice\r\n\r\n');
});
test('M-SEARCH rejects header injection and bad MX', () => {
  assert.throws(() => ssdp.buildMSearch('x\r\nEvil: 1')); assert.throws(() => ssdp.buildMSearch('a b')); assert.throws(() => ssdp.buildMSearch('ssdp:all', { mx: 0 })); assert.throws(() => ssdp.buildMSearch('ssdp:all', { mx: 99 }));
});
test('parses the real JBL L75ms response', () => {
  const r = ssdp.parseResponse(jbl);
  assert.equal(r.udn, 'uuid:00000000-0000-4000-8000-000000000001'); assert.equal(r.location, 'http://192.168.1.41:43725/00000000-0000-4000-8000-000000000001.xml');
  assert.equal(r.st, 'urn:schemas-upnp-org:device:MediaRenderer:2'); assert.equal(r.maxAge, 1800); assert.equal(r.kind, 'response'); assert.equal(ssdp.ipOf(r.location), '192.168.1.41');
});
test('header names are case-insensitive; NOTIFY alive accepted, byebye rejected', () => {
  const base = 'NOTIFY * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nlocation: http://10.0.0.5:80/d.xml\r\nnt: upnp:rootdevice\r\nnts: ssdp:alive\r\nusn: uuid:ABC::upnp:rootdevice\r\n\r\n';
  assert.equal(ssdp.parseResponse(base).udn, 'uuid:abc'); assert.equal(ssdp.parseResponse(base.replace('alive', 'byebye')), null);
});
test('rejects junk, missing LOCATION/USN, non-http location, oversized', () => {
  assert.equal(ssdp.parseResponse('garbage'), null); assert.equal(ssdp.parseResponse(jbl.replace(/^Location:.*$/m, '')), null);
  assert.equal(ssdp.parseResponse(jbl.replace(/^USN:.*$/m, 'USN: nope')), null); assert.equal(ssdp.parseResponse(jbl.replace('http://', 'file://')), null);
  assert.equal(ssdp.parseResponse('HTTP/1.1 200 OK\r\n' + 'X: ' + 'a'.repeat(5000)), null); assert.equal(ssdp.parseResponse(undefined), null);
});
test('dedupe by UDN keeps latest location and caps size', () => {
  const a = { udn: 'u1', location: 'http://1/a' }, b = { udn: 'u1', location: 'http://2/b' };
  assert.deepEqual(ssdp.dedupe([a, b]), [b]);
  const many = Array.from({ length: 100 }, (_, i) => ({ udn: 'u' + i })); assert.equal(ssdp.dedupe(many, 10).length, 10);
});
test('IPv6 literal host', () => assert.equal(ssdp.ipOf('http://[fe80::1]:80/x'), '[fe80::1]'));
