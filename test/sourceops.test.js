const test = require('node:test'), assert = require('node:assert/strict');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const wrap = inner => `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">${inner}</DIDL-Lite>`;
const item = (id, t) => `<item id="${id}" parentID="0"><dc:title>${t}</dc:title><dc:creator>Ar</dc:creator><upnp:album>Al</upnp:album><upnp:class>object.item.audioItem.musicTrack</upnp:class><res protocolInfo="http-get:*:audio/flac:*" duration="0:03:00">http://10.0.0.9:8200/${id}.flac</res></item>`;
const env = body => `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>${body}</s:Body></s:Envelope>`;
function load(httpImpl) {
  global.self = global; global.localStorage = mem(); global.fetch = async () => { throw new Error('no network'); }; class Controller {}
  const G = self.G2P = {}; for (const m of ['xml', 'ssdp', 'upnp', 'avtransport', 'tags', 'library', 'scanner', 'dlna', 'webdav', 'sources']) { const mod = require('../src/core/' + m + '.js'); G[m] = mod; }
  G.controller = { Controller, http: httpImpl }; delete require.cache[require.resolve('../app/sourceops.js')]; require('../app/sourceops.js'); return Controller;
}
function mk(C) { const c = new C(); const { Library } = self.G2P.library, { Sources } = self.G2P.sources; Object.assign(c, { lib: new Library(mem()), netSources: new Sources(mem()), toasts: [], toast(m) { this.toasts.push(m); }, _emit() {}, scan: { running: false } }); return c; }
const server = (items, o = {}) => async ({ url, body }) => { if (/rootDesc/.test(url)) return { status: 200, body: `<root xmlns="urn:schemas-upnp-org:device-1-0"><device><deviceType>urn:schemas-upnp-org:device:MediaServer:1</deviceType><friendlyName>Srv</friendlyName><UDN>uuid:srv</UDN><serviceList><service><serviceType>urn:schemas-upnp-org:service:ContentDirectory:1</serviceType><serviceId>urn:upnp-org:serviceId:ContentDirectory</serviceId><controlURL>/ctl</controlURL><eventSubURL>/ev</eventSubURL><SCPDURL>/s.xml</SCPDURL></service></serviceList></device></root>` };
  if (o.down) throw new Error('ECONNREFUSED'); if (o.fault) return { status: 500, body: env('<s:Fault><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="x"><errorCode>501</errorCode><errorDescription>Action Failed</errorDescription></UPnPError></detail></s:Fault>') };
  const start = +/<StartingIndex>(\d+)</.exec(body)[1]; const page = items.slice(start, start + 100); return { status: 200, body: env('<u:BrowseResponse xmlns:u="x"><Result>' + wrap(page.join('')).replace(/</g, '&lt;') + '</Result><NumberReturned>' + page.length + '</NumberReturned><TotalMatches>' + items.length + '</TotalMatches></u:BrowseResponse>') }; };
const spec = { type: 'dlna', name: 'Srv', udn: 'uuid:srv', location: 'http://10.0.0.9:8200/rootDesc.xml', controlUrl: 'http://10.0.0.9:8200/old' };
test('DLNA scan: tracks land in the library as dlna:<id> with url/art; control URL refreshed from the description; rescan removes only what vanished; failures never delete', async () => {
  let items = [item('a', 'A'), item('b', 'B'), item('c', 'C')], impl = server(items); const C = load((r) => impl(r)); const c = mk(C); const id = c.netSources.add(spec); const key = 'dlna:' + id;
  await c.scanNetSource(id); assert.equal(c.lib.size, 3); assert.ok(c.lib.all().every(t => t.src === key && t.url && /^http:\/\/10\.0\.0\.9:8200\/[abc]\.flac$/.test(t.url))); assert.equal(c.netSources.get(id).controlUrl, 'http://10.0.0.9:8200/ctl'); assert.equal(c.netSources.get(id).lastScan.tracks, 3); assert.equal(c.scan.running, false);
  items.pop(); impl = server(items); await c.scanNetSource(id); assert.equal(c.lib.size, 2, 'vanished track removed after a clean scan');
  impl = server(items, { fault: true }); await c.scanNetSource(id); assert.equal(c.lib.size, 2, 'server fault: nothing deleted'); assert.equal(c.scan.summary.errors.length > 0, true);
  impl = server([]); await c.scanNetSource(id); assert.equal(c.lib.size, 2, 'empty result for a source that had tracks: nothing deleted');
  const t = c.lib.all()[0]; assert.deepEqual(c._remoteTrack(t), { id: t.id, ext: 'flac', mime: 'audio/flac', pn: '', title: t.title, artist: 'Ar', album: 'Al', dur: 180, direct: t.url });
  c.removeNetSource(id); assert.equal(c.lib.size, 0); assert.equal(c.netSources.list().length, 0); assert.match(c.toasts.at(-1), /Đã xóa nguồn Srv và 2 bài/);
});
test('WebDAV: add checks the login first; _remoteTrack gives the service an authenticated upstream URL; local tracks are not touched; scan guard while another scan runs', async () => {
  const C = load(async ({ method, headers }) => { if (headers.Authorization !== 'Basic ' + Buffer.from('me:pw').toString('base64')) return { status: 401, body: '' }; return { status: 207, body: '<D:multistatus xmlns:D="DAV:"><D:response><D:href>/m/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat></D:response></D:multistatus>' }; }); const c = mk(C);
  assert.equal(await c.addWebdav({ url: 'ftp://x', user: '', pass: '' }), null); assert.match(c.toasts.at(-1), /không hợp lệ/); assert.equal(await c.addWebdav({ url: 'http://nas/m', user: 'me', pass: 'bad' }), null); assert.match(c.toasts.at(-1), /đăng nhập bị từ chối/); assert.equal(c.netSources.list().length, 0);
  const id = await c.addWebdav({ url: 'http://nas/m', name: 'NAS', user: 'me', pass: 'pw' }); assert.ok(id); const key = 'dav:' + id;
  const tr = c.lib.upsert({ src: key, path: 'Nhạc/Bài 1.flac', format: 'flac', title: 'B1', size: 5 }); const r = c._remoteTrack(tr); assert.equal(r.remote.url, 'http://nas/m/Nh%E1%BA%A1c/B%C3%A0i%201.flac'); assert.equal(r.remote.auth, 'Basic ' + Buffer.from('me:pw').toString('base64')); assert.equal(r.direct, undefined);
  assert.equal(c._remoteTrack({ id: 'x', src: 'vol:ABC', path: 'a.flac', fmt: 'flac' }), null); assert.equal(c._remoteTrack({ id: 'y', src: 'dav:gone', path: 'a', fmt: 'flac' }), null);
  c.scan.running = true; await c.scanNetSource(id); assert.match(c.toasts.at(-1), /Đang quét/); assert.equal(c.netSourceList()[0].tracks, 1);
  assert.equal(JSON.stringify(c.netSources.list()).includes('pw'), false, 'listing never contains the password');
});
test('regression: only tracks on the TV\'s own storage are probed before playing; network tracks are never opened through the TV filesystem', () => {
  const c = mk(load(async () => ({ status: 200, body: '' })));
  assert.equal(c._isLocalFile({ src: 'vol:ABC', path: 'a.flac' }), true); assert.equal(c._isLocalFile({ src: 'removable_sda1', path: 'a.flac' }), true);
  assert.equal(c._isLocalFile({ src: 'dlna:x1', path: 'Rock/#1', url: 'http://h/1.flac' }), false); assert.equal(c._isLocalFile({ src: 'dav:x2', path: 'a.flac' }), false);
  assert.equal(c._isLocalFile({ id: 'bundled:tone', file: 'testtone.wav' }), false);   // bundled sample: no src, handled by the in-app server
});
