// A Google Cast speaker as a first-class speaker: registry entry, status/detail text, controller play path (service only), UPnP scan leaves Cast entries alone.
const test = require('node:test'), assert = require('node:assert/strict'); const { Registry } = require('../src/core/registry.js'); const P = require('../src/core/profiles.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const DEV = { id: 'a'.repeat(32), name: 'Phòng khách', model: 'Google Home Mini', kind: 'audio', ip: '192.168.1.40', port: 8009, version: '05', instance: 'x' };

test('registry.upsertCast: a Cast speaker is stored as kind "cast" with udn cast:<id>, no UPnP services, available; updates keep user data (name, favourite, default)', () => {
  let t = 1000; const r = new Registry(mem(), () => t), d = r.upsertCast(DEV);
  assert.deepEqual([d.udn, d.kind, d.friendlyName, d.manufacturer, d.model, d.ip, d.castPort, d.castKind, d.services, d.available], ['cast:' + 'a'.repeat(32), 'cast', 'Phòng khách', 'Google Cast', 'Google Home Mini', '192.168.1.40', 8009, 'audio', [], true]); assert.ok(d.verification.discovery);
  r.rename(d.udn, 'Bếp'); r.setFavorite(d.udn, true); r.setDefault(d.udn); t = 5000; const d2 = r.upsertCast(Object.assign({}, DEV, { ip: '192.168.1.99', name: 'Phòng khách (mới)' }));
  assert.equal(d2.userName, 'Bếp'); assert.equal(d2.ip, '192.168.1.99'); assert.equal(d2.lastSeen, 5000); assert.equal(r.isFavorite(d.udn), true); assert.equal(r.defaultUdn, d.udn); assert.equal(r.list().length, 1);
});
test('registry.upsertCast rejects junk from the network (bad id/ip), sanitises text and ports, and is bounded (30 devices)', () => {
  const r = new Registry(mem()); assert.equal(r.upsertCast({ id: '', ip: '192.168.1.1' }), null); assert.equal(r.upsertCast({ id: 'abc', ip: 'not-an-ip' }), null); assert.equal(r.upsertCast(null), null); assert.equal(r.upsertCast({ id: '<script>', ip: '10.0.0.1' }).udn, 'cast:script', 'unsafe characters stripped');
  const x = r.upsertCast({ id: 'p1', ip: '10.0.0.2', name: 'n'.repeat(500), model: 'm'.repeat(500), port: 99999, kind: 'weird' }); assert.equal(x.friendlyName.length, 64); assert.equal(x.model.length, 48); assert.equal(x.castPort, 8009); assert.equal(x.castKind, 'unknown');
  for (let i = 0; i < 40; i++) r.upsertCast({ id: 'bulk' + i, ip: '10.0.1.' + (i + 1) }); assert.equal(r.list().filter(d => d.kind === 'cast').length, 30);
});
test('the UPnP scan (recordScan) never marks Cast speakers missing; the Cast scan (recordCastScan) does it after 3 misses and never touches UPnP speakers', () => {
  const r = new Registry(mem()); r.seenViaSsdp({ udn: 'uuid:u1', location: 'http://192.168.1.50:49152/d.xml', st: 'urn:schemas-upnp-org:device:MediaRenderer:1' }); const c = r.upsertCast(DEV);
  for (let i = 0; i < 5; i++) r.recordScan(['uuid:u1']); assert.equal(r.get(c.udn).available, true, 'UPnP scans leave Cast alone');
  for (let i = 0; i < 2; i++) r.recordCastScan([]); assert.equal(r.get(c.udn).available, true, 'two misses are tolerated'); r.recordCastScan([]); assert.equal(r.get(c.udn).available, false); assert.equal(r.get('uuid:u1').available, true, 'UPnP speaker untouched');
  r.recordCastScan([c.udn]); assert.equal(r.get(c.udn).available, true, 'seen again'); assert.equal(r.get(c.udn).misses, 0);
});
test('Cast speakers persist across restarts and can be forgotten', () => {
  const st = mem(); const a = new Registry(st); const d = a.upsertCast(DEV); a.setDefault(d.udn); const b = new Registry(st); assert.equal(b.get(d.udn).castPort, 8009); assert.equal(b.defaultUdn, d.udn); assert.equal(b.forget(d.udn), true); assert.equal(new Registry(st).list().length, 0);
});
test('profiles: a Cast speaker shows "Google Cast" (or "Không thấy" when offline), its details state the real behaviour (original file, no DSD, no bit-perfect) and advice does not talk about AVTransport', () => {
  const r = new Registry(mem()), d = r.upsertCast(DEV); assert.deepEqual([P.statusOf(d).text, P.statusOf(d).tone], ['Google Cast', 'ok']); const txt = P.detailLines(d, Date.now());
  assert.match(txt, /Loại: Google Cast, loa/); assert.match(txt, /Địa chỉ: 192\.168\.1\.40:8009/); assert.match(txt, /TỆP GỐC/); assert.match(txt, /Không phát được DSD/); assert.match(txt, /Không có chế độ bit-perfect/); assert.ok(!/AVTransport|UDN/.test(txt));
  assert.ok(!P.advice(d).some(x => /AVTransport/.test(x))); assert.ok(P.advice(d).some(x => /giao thức Cast/.test(x)));
  r.recordCastScan([]); r.recordCastScan([]); r.recordCastScan([]); assert.equal(P.statusOf(r.get(d.udn)).text, 'Không thấy'); assert.ok(P.advice(r.get(d.udn)).some(x => /Bật loa/.test(x)));
});

// ---- the controller: Controller.speakers stays UPnP-only; playing to a Cast speaker goes through the service (never the direct UPnP path) and refuses what Cast cannot play
function loadController() {
  const P2 = require('node:path').join(__dirname, '..'); const saved = { self: global.self, ls: global.localStorage, doc: global.document };
  global.self = { G2P: {} }; const G = global.self.G2P; for (const m of ['xml', 'upnp', 'avtransport', 'playback', 'queue', 'ssdp', 'registry', 'profiles', 'library']) G[m] = require(P2 + '/src/core/' + m + '.js');
  global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; global.document = { addEventListener() {} }; delete require.cache[require.resolve(P2 + '/app/controller.js')]; require(P2 + '/app/controller.js');
  return { Controller: G.controller.Controller, restore() { global.self = saved.self; global.localStorage = saved.ls; global.document = saved.doc; } };
}
test('Controller: speakers (UPnP list) excludes Cast; playing a USB track on a Cast speaker posts a Cast renderer to the service; DSD and non-service sources are refused with a message; no service = message, never the UPnP path', async () => {
  const L = loadController(); try {
    const c = new L.Controller(); const toasts = []; c.toast = m => toasts.push(m); c.reg = new Registry(mem()); c.reg.seenViaSsdp({ udn: 'uuid:u1', location: 'http://192.168.1.50:49152/d.xml', st: 'x' }); c.reg.updateFromDescription({ udn: 'uuid:u1', friendlyName: 'UPnP', manufacturer: 'M', model: 'X', deviceType: 'urn:schemas-upnp-org:device:MediaRenderer:1', services: [{ type: 'urn:schemas-upnp-org:service:AVTransport:1', controlUrl: 'http://192.168.1.50/c' }], locationUrl: 'http://192.168.1.50:49152/d.xml' });
    const cd = c.reg.upsertCast(DEV); assert.deepEqual(c.speakers.map(d => d.udn), ['uuid:u1'], 'the UPnP list has no Cast entry'); c.s.selectedUdn = cd.udn; assert.equal(c.selected.kind, 'cast');
    c.lib = { get: () => null, played() {}, saveUser() {} }; c.q.set = () => {}; c._isLocalFile = t => t.file !== undefined; c._fitQueue = l => l; let posted = null; c.ensureService = async () => ({ port: 8890, version: 8 }); c._svcPost = async (p, o) => { posted = { p, o }; return { ok: true, state: { status: 'preparing', position: 0, duration: 60, renderer: o.renderer } }; }; c._startSessionPoll = () => {};
    const usb = { id: 't1', src: 'vol:ABC', path: 'music/a.flac', fmt: 'flac', title: 'T', artist: 'A', album: 'B', dur: 60 };
    const r = await c.playTrack(usb, true); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(posted.p, '/api/session/play'); assert.deepEqual(posted.o.renderer, { udn: cd.udn, ip: '192.168.1.40', kind: 'cast', port: 8009, services: [] }); assert.equal(c.mode, 'session');
    posted = null; const dsd = await c.playTrack(Object.assign({}, usb, { id: 't2', fmt: 'dsf' }), true); assert.equal(dsd.ok, false); assert.equal(posted, null); assert.match(toasts.pop(), /không phát được DSD/);
    const local = await c.playTrack({ id: 't3', src: 'bundled', fmt: 'flac', title: 'x', file: {} }, true); assert.equal(local.ok, false); assert.equal(posted, null); assert.match(toasts.pop(), /chỉ phát được nhạc từ USB, DLNA, WebDAV hoặc đám mây/);
    c.ensureService = async () => null; const nos = await c.playTrack(usb, true); assert.equal(nos.ok, false); assert.equal(nos.error, 'service'); assert.match(toasts.pop(), /cần dịch vụ nền/); assert.equal(posted, null);
    c.s.selectedUdn = 'uuid:u1'; assert.equal(c.selected.kind, undefined, 'a UPnP speaker is unaffected'); assert.equal(await c._rediscoverSpeaker !== undefined, true);
    clearInterval(c.stimer);
  } finally { L.restore(); }
});
