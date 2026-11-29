const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs');
const { Registry, KEY } = require('../src/core/registry.js'), upnp = require('../src/core/upnp.js'), ssdp = require('../src/core/ssdp.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m }; };
const desc = upnp.parseDeviceDescription(fs.readFileSync(__dirname + '/fixtures/jbl-l75ms-description.xml', 'utf8'), 'http://192.168.1.41:43725/x.xml');
const resp = ssdp.parseResponse(fs.readFileSync(__dirname + '/fixtures/jbl-ssdp-response.txt', 'utf8'));
test('discovery then description set only the levels that were actually evidenced', () => {
  const r = new Registry(mem()); r.seenViaSsdp(resp); let s = Object.fromEntries(r.summary(resp.udn).map(x => [x.level, x.ok]));
  assert.deepEqual(s, { discovery: true, description: false, avtransport: false, soap: false, mediaDelivery: false, playback: false });
  r.updateFromDescription(desc); s = Object.fromEntries(r.summary(resp.udn).map(x => [x.level, x.ok]));
  assert.deepEqual(s, { discovery: true, description: true, avtransport: true, soap: false, mediaDelivery: false, playback: false });
});
test('identity is the UDN: IP change updates the same record and keeps user data', () => {
  const r = new Registry(mem()); r.updateFromDescription(desc); r.rename(desc.udn, 'Living room'); r.setPref(desc.udn, 'vol', 20);
  r.seenViaSsdp({ ...resp, location: 'http://192.168.1.99:5000/x.xml' });
  assert.equal(r.list().length, 1); const d = r.get(desc.udn); assert.equal(d.ip, '192.168.1.99'); assert.equal(d.userName, 'Living room'); assert.equal(d.prefs.vol, 20); assert.equal(d.manufacturer, 'Harman Luxury Audio');
});
test('playback verification is user-confirmed only; mediaDelivery needs server-log evidence', () => {
  const r = new Registry(mem()); r.updateFromDescription(desc);
  assert.throws(() => r.setVerified(desc.udn, 'playback', { source: 'soap-200' }), /user confirmation/); assert.throws(() => r.setVerified(desc.udn, 'playback'));
  assert.throws(() => r.setVerified(desc.udn, 'mediaDelivery', { source: 'soap-200' }), /server-log/); assert.throws(() => r.setVerified(desc.udn, 'bogus', {}));
  r.setVerified(desc.udn, 'mediaDelivery', { source: 'server-log', from: '192.168.1.41' }); r.setVerified(desc.udn, 'playback', { source: 'user-confirmed', format: 'flac16' });
  const sm = Object.fromEntries(r.summary(desc.udn).map(x => [x.level, x.ok])); assert.equal(sm.soap, false); assert.equal(sm.mediaDelivery, true); assert.equal(sm.playback, true); assert.equal(r.get(desc.udn).verification.playback.format, 'flac16');
});
test('devices become unavailable after 3 missed scans, are never auto-deleted, and recover', () => {
  const r = new Registry(mem()); r.updateFromDescription(desc);
  r.recordScan([]); r.recordScan([]); assert.equal(r.get(desc.udn).available, true); r.recordScan([]); assert.equal(r.get(desc.udn).available, false); assert.equal(r.list().length, 1);
  r.recordScan([desc.udn]); assert.equal(r.get(desc.udn).available, true); assert.equal(r.get(desc.udn).misses, 0);
});
test('persists across instances; forget removes', () => {
  const s = mem(); const a = new Registry(s); a.updateFromDescription(desc); a.rename(desc.udn, 'JBL'); a.setVerified(desc.udn, 'playback', { source: 'user-confirmed' });
  const b = new Registry(s); assert.equal(b.loadStatus, 'ok'); assert.equal(b.get(desc.udn).userName, 'JBL'); assert.ok(b.get(desc.udn).verification.playback);
  assert.equal(b.forget(desc.udn), true); assert.equal(new Registry(s).list().length, 0); assert.equal(b.forget('nope'), false);
});
test('corrupt or wrong-version storage resets safely; storage failures do not throw', () => {
  const s = mem(); s.setItem(KEY, '{not json'); assert.equal(new Registry(s).loadStatus, 'corrupt-reset');
  s.setItem(KEY, JSON.stringify({ version: 99, devices: {} })); assert.equal(new Registry(s).loadStatus, 'corrupt-reset');
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } }; const r = new Registry(bad); assert.equal(r.loadStatus, 'storage-error'); r.updateFromDescription(desc); assert.equal(r.save(), false); assert.equal(r.list().length, 1);
});
test('rename trims, caps and clears; unknown UDN throws', () => {
  const r = new Registry(mem()); r.updateFromDescription(desc); r.rename(desc.udn, '  ' + 'x'.repeat(100) + ' '); assert.equal(r.get(desc.udn).userName.length, 64); r.rename(desc.udn, '  '); assert.equal(r.get(desc.udn).userName, undefined); assert.throws(() => r.rename('nope', 'a'));
});
test('setAvailable reflects runtime reachability and survives persistence; a later scan can restore it', () => {
  const s = mem(); const r = new Registry(s); r.updateFromDescription(desc); assert.equal(r.get(desc.udn).available, true);
  r.setAvailable(desc.udn, false); assert.equal(r.get(desc.udn).available, false); assert.equal(new Registry(s).get(desc.udn).available, false); assert.throws(() => r.setAvailable('nope', true));
  r.recordScan([desc.udn]); assert.equal(r.get(desc.udn).available, true); r.setAvailable(desc.udn, true); assert.equal(r.get(desc.udn).misses, 0);
});
