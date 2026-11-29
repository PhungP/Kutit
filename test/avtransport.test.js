const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs');
const upnp = require('../src/core/upnp.js'), A = require('../src/core/avtransport.js'), xml = require('../src/core/xml.js');
const d = upnp.parseDeviceDescription(fs.readFileSync(__dirname + '/fixtures/jbl-l75ms-description.xml', 'utf8'), 'http://192.168.1.41:43725/x.xml');
test('time format/parse', () => {
  assert.equal(A.formatTime(0), '0:00:00'); assert.equal(A.formatTime(177), '0:02:57'); assert.equal(A.formatTime(3725.9), '1:02:05'); assert.throws(() => A.formatTime(-1)); assert.throws(() => A.formatTime(NaN));
  assert.equal(A.parseTime('0:02:57'), 177); assert.equal(A.parseTime('0:00:09.250'), 9); assert.equal(A.parseTime('NOT_IMPLEMENTED'), null); assert.equal(A.parseTime(''), null);
});
test('mimeFor', () => { assert.equal(A.mimeFor('a.MP3'), 'audio/mpeg'); assert.equal(A.mimeFor('x.flac'), 'audio/flac'); assert.equal(A.mimeFor('noext'), 'application/octet-stream'); });
test('DIDL is well-formed, escapes metadata, protocolInfo has PN only when given', () => {
  const m = A.didl({ title: 'Tom & "Jerry" <3', artist: 'Thúy Hà', mime: 'audio/flac', url: 'http://192.168.1.31:8899/m/ab.flac?a=1&b=2', duration: 332, size: 36097420 });
  const r = xml.parse(m); assert.equal(xml.text(r, 'item', 'title'), 'Tom & "Jerry" <3'); assert.equal(xml.text(r, 'item', 'artist'), 'Thúy Hà');
  const res = xml.find(r, 'item', 'res'); assert.equal(res.attrs.protocolInfo, 'http-get:*:audio/flac:DLNA.ORG_OP=01'); assert.equal(res.attrs.duration, '0:05:32'); assert.equal(res.text, 'http://192.168.1.31:8899/m/ab.flac?a=1&b=2');
  assert.equal(xml.find(xml.parse(A.didl({ mime: 'audio/mpeg', pn: 'MP3', url: 'http://h/a.mp3' })), 'item', 'res').attrs.protocolInfo, 'http-get:*:audio/mpeg:DLNA.ORG_PN=MP3;DLNA.ORG_OP=01');
  assert.throws(() => A.didl({ mime: 'audio/mpeg', url: 'file:///etc/passwd' }));
});
function fake(replies) { const log = []; const http = async req => { const a = /#(\w+)"$/.exec(req.headers.SOAPAction)[1]; log.push({ a, body: req.body, url: req.url }); const v = replies[a] || ''; return { status: 200, body: '<s:Envelope xmlns:s="x"><s:Body><u:' + a + 'Response xmlns:u="y">' + v + '</u:' + a + 'Response></s:Body></s:Envelope>' }; }; return { http, log }; }
test('client: actions target the right services with the right arguments', async () => {
  const f = fake({ GetTransportInfo: '<CurrentTransportState>PLAYING</CurrentTransportState><CurrentTransportStatus>OK</CurrentTransportStatus>', GetPositionInfo: '<TrackDuration>0:05:32</TrackDuration><RelTime>0:00:21</RelTime><TrackURI>http://x</TrackURI>', GetVolume: '<CurrentVolume>17</CurrentVolume>', GetMute: '<CurrentMute>1</CurrentMute>' });
  const c = A.client(d, f.http); assert.ok(c.hasAVTransport && c.hasRenderingControl);
  assert.deepEqual(await c.transportInfo(), { ok: true, state: 'PLAYING', status: 'OK' }); assert.deepEqual(await c.positionInfo(), { ok: true, duration: 332, position: 21, uri: 'http://x' });
  assert.deepEqual(await c.getVolume(), { ok: true, volume: 17 }); assert.deepEqual(await c.getMute(), { ok: true, mute: true });
  await c.seek(20); await c.setVolume(250); await c.setVolume(-5); await c.setMute(true); await c.setUri('http://h/a?x=1&y=2', '<DIDL-Lite/>'); await c.play();
  const by = n => f.log.filter(l => l.a === n);
  assert.ok(by('Seek')[0].body.includes('<Unit>REL_TIME</Unit><Target>0:00:20</Target>')); assert.ok(by('Seek')[0].url.endsWith('RygelAVTransport'));
  assert.ok(by('SetVolume')[0].body.includes('<DesiredVolume>100</DesiredVolume>')); assert.ok(by('SetVolume')[1].body.includes('<DesiredVolume>0</DesiredVolume>')); assert.ok(by('SetVolume')[0].url.endsWith('RygelRenderingControl'));
  assert.ok(by('SetMute')[0].body.includes('<DesiredMute>1</DesiredMute>')); assert.ok(by('SetAVTransportURI')[0].body.includes('<CurrentURI>http://h/a?x=1&amp;y=2</CurrentURI>')); assert.ok(by('SetAVTransportURI')[0].body.includes('&lt;DIDL-Lite/&gt;')); assert.ok(by('Play')[0].body.includes('<Speed>1</Speed>'));
  await assert.rejects(c.setVolume('abc'), /not a number/);
});
test('client: missing service is an explicit error, not a silent no-op', async () => {
  const c = A.client({ services: [] }, async () => ({})); assert.equal(c.hasAVTransport, false); await assert.rejects(c.play(), /no AVTransport/); await assert.rejects(c.getVolume(), /no RenderingControl/);
});
