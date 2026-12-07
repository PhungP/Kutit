// The TV speaker ("Loa TV") as a selectable speaker: registry entry, profiles text, never scanned or forgotten, and the UI file wiring.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { Registry } = require('../src/core/registry.js'); const P = require('../src/core/profiles.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');

test('registry: upsertLocal adds local:tv once, always available; a UPnP scan never ages it; it cannot be forgotten; it survives a reload', () => {
  const st = mem(), r = new Registry(st); assert.equal(r.list().length, 0, 'plain registries stay empty until asked');
  const d = r.upsertLocal(); assert.deepEqual([d.udn, d.kind, d.ip, d.available, d.services], ['local:tv', 'local', '127.0.0.1', true, []]); assert.equal(r.list().length, 1);
  r.upsertLocal(); assert.equal(r.list().length, 1);
  for (let i = 0; i < 10; i++) r.recordScan([]); r.recordCastScan([]); assert.equal(r.get('local:tv').available, true);
  assert.equal(r.forget('local:tv'), false); assert.ok(r.get('local:tv'));
  r.setDefault ? r.setDefault('local:tv') : null; const r2 = new Registry(st); assert.ok(r2.get('local:tv'));
});

test('profiles: status, advice and details describe the TV speaker (no UPnP "verification" levels)', () => {
  const d = new Registry(mem()).upsertLocal(); assert.equal(P.statusOf(d).text, 'Loa của TV'); assert.equal(P.statusOf(d).tone, 'ok');
  const adv = P.advice(d).join(' '); assert.match(adv, /Home/); assert.doesNotMatch(adv, /AVTransport/);
  const det = P.detailLines(d, Date.now()); assert.match(det, /DSD/); assert.match(det, /remote/); assert.doesNotMatch(det, /Các mức xác minh/);
});

test('UI wiring: Loa screen row, menu without reconnect/troubleshoot/forget, script tags, controller payload and refusals', () => {
  const sc = rd('screens.js'), mn = rd('main.js'), ct = rd('controller.js'), html = rd('index.html'), lp = rd('localplayer.js');
  assert.match(sc, /const tvBtn = \(c, ui\)/); assert.match(sc, /tvBtn\(c, ui\), /); assert.match(sc, /c\.reg\.get\('local:tv'\)/);
  assert.match(mn, /d\.kind === 'local' \? \[\] : \[\{ label: 'Quên loa này'/); assert.match(mn, /d\.kind === 'cast' \|\| d\.kind === 'local' \? \[\] : \[\{ label: 'Xử lý sự cố'/);
  assert.match(ct, /renderer: d\.kind === 'local' \? \{ udn: 'local:tv', ip: '127\.0\.0\.1', kind: 'local', services: \[\] \}/); assert.match(ct, /this\.reg\.upsertLocal\(\)/); assert.match(ct, /'Loa TV không phát được DSD/); assert.match(ct, /async _localSync\(report\)/);
  assert.match(html, /core\/localdriver\.js/); assert.match(html, /localplayer\.js/); assert.ok(html.indexOf('core/localdriver.js') < html.indexOf('localplayer.js'));
  assert.match(lp, /d\.kind === 'local'/); assert.match(lp, /drv\.stop\(\); drv = null; silence\(\)/);
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'src/core/localdriver.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '..', 'app/core/localdriver.js'), 'utf8'), 'packaged copy in sync');
});

test('P2-1: choosing another speaker while a session plays stops the old one, leaves session mode, and does not mark the new speaker unavailable', async () => {
  const P2 = path.join(__dirname, '..'); const saved = { self: global.self, ls: global.localStorage, doc: global.document };
  global.self = { G2P: {} }; const G = global.self.G2P; for (const m of ['xml', 'upnp', 'avtransport', 'playback', 'queue', 'ssdp', 'registry', 'profiles', 'library']) G[m] = require(P2 + '/src/core/' + m + '.js');
  global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; global.document = { addEventListener() {} }; delete require.cache[require.resolve(P2 + '/app/controller.js')]; require(P2 + '/app/controller.js');
  try {
    const c = new G.controller.Controller(); c.toast = () => {}; c.reg = new Registry(mem()); c.reg.upsertLocal(); c.reg.upsertCast({ id: 'abc', name: 'JBL', ip: '192.168.1.40', port: 8009, kind: 'audio', model: 'x' });
    const posts = []; c._svcPost = async (p, o) => { posts.push([p, o]); return { ok: true }; }; c._refreshVolume = async () => {}; c._mkClient = () => {};
    c.s.selectedUdn = 'cast:abc'; c.mode = 'session'; c.stimer = setInterval(() => {}, 100000);
    c.select('local:tv'); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(posts, [['/api/session/cmd', { cmd: 'stop' }]]); assert.equal(c.mode, null); assert.equal(c.s.selectedUdn, 'local:tv');
    posts.length = 0; c.select('local:tv'); await new Promise(r => setTimeout(r, 5)); assert.equal(posts.length, 0, 'choosing the same speaker again stops nothing');
    clearInterval(c.stimer);
  } finally { global.self = saved.self; global.localStorage = saved.ls; global.document = saved.doc; }
});
