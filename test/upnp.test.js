const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'); const upnp = require('../src/core/upnp.js');
const desc = fs.readFileSync(__dirname + '/fixtures/jbl-l75ms-description.xml', 'utf8'); const LOC = 'http://192.168.1.41:43725/00000000-0000-4000-8000-000000000001.xml';
const d = upnp.parseDeviceDescription(desc, LOC);
test('parses the real JBL L75ms description', () => {
  assert.equal(d.udn, 'uuid:00000000-0000-4000-8000-000000000001'); assert.equal(d.friendlyName, 'JBL L75ms'); assert.equal(d.manufacturer, 'Harman Luxury Audio'); assert.equal(d.model, 'JBL L75ms');
  assert.equal(d.deviceType, 'urn:schemas-upnp-org:device:MediaRenderer:2'); assert.equal(d.services.length, 4);
  assert.deepEqual(d.services.map(s => s.type.split(':').slice(-2).join(':')).sort(), ['AVTransport:2', 'ConnectionManager:2', 'QPlay:1', 'RenderingControl:2']);
});
test('service URLs resolve to absolute LAN URLs', () => {
  const av = upnp.findService(d, 'AVTransport'); assert.equal(av.controlUrl, 'http://192.168.1.41:43725/Control/LibRygelRenderer/RygelAVTransport');
  assert.equal(av.eventSubUrl, 'http://192.168.1.41:43725/Event/LibRygelRenderer/RygelAVTransport'); assert.equal(upnp.findService(d, 'RenderingControl').scpdUrl, 'http://192.168.1.41:43725/xml/RenderingControl2.xml'); assert.equal(upnp.findService(d, 'Nope'), null);
});
test('findService prefers the highest version; URLBase is honoured', () => {
  const x = '<root><URLBase>http://h:9/base/</URLBase><device><UDN>uuid:x</UDN><serviceList><service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><controlURL>c1</controlURL></service><service><serviceType>urn:schemas-upnp-org:service:AVTransport:2</serviceType><controlURL>/c2</controlURL></service></serviceList></device></root>';
  const p = upnp.parseDeviceDescription(x, 'http://other/'); assert.equal(upnp.findService(p, 'AVTransport').controlUrl, 'http://h:9/c2');
});
test('description without UDN / device / root is rejected', () => { for (const bad of ['<root><device/></root>', '<root/>', '<x/>']) assert.throws(() => upnp.parseDeviceDescription(bad, LOC)); });
test('SOAP envelope escapes values and rejects bad names', () => {
  const e = upnp.soapEnvelope('urn:schemas-upnp-org:service:AVTransport:2', 'SetAVTransportURI', [['InstanceID', 0], ['CurrentURI', 'http://h/a?x=1&y=<2>']]);
  assert.ok(e.includes('<CurrentURI>http://h/a?x=1&amp;y=&lt;2&gt;</CurrentURI>')); assert.ok(e.includes('<InstanceID>0</InstanceID>'));
  assert.throws(() => upnp.soapEnvelope('t', 'Bad Action', [])); assert.throws(() => upnp.soapEnvelope('t', 'A', [['x y', 1]]));
  assert.equal(upnp.soapAction('urn:x:service:AVTransport:2', 'Play'), '"urn:x:service:AVTransport:2#Play"');
});
const GTI = '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:GetTransportInfoResponse xmlns:u="urn:schemas-upnp-org:service:AVTransport:2"><CurrentTransportState>STOPPED</CurrentTransportState><CurrentTransportStatus>OK</CurrentTransportStatus><CurrentSpeed>1</CurrentSpeed></u:GetTransportInfoResponse></s:Body></s:Envelope>';
const FAULT = '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="urn:schemas-upnp-org:control-1-0"><errorCode>701</errorCode><errorDescription>Transition not available</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>';
test('parses real GetTransportInfo response and UPnP fault', () => {
  assert.deepEqual(upnp.parseSoapResponse(GTI, 'GetTransportInfo').values, { CurrentTransportState: 'STOPPED', CurrentTransportStatus: 'OK', CurrentSpeed: '1' });
  assert.deepEqual(upnp.parseFault(FAULT), { code: 701, description: 'Transition not available', faultString: 'UPnPError' });
  assert.equal(upnp.parseSoapResponse(FAULT, 'X').fault.code, 701);
});
const av = upnp.findService(d, 'AVTransport');
test('call(): success, fault(500), http error without retry, malformed body', async () => {
  let n = 0; const mk = res => async req => { n++; assert.equal(req.method, 'POST'); assert.equal(req.url, av.controlUrl); assert.match(req.headers.SOAPAction, /^"urn:schemas-upnp-org:service:AVTransport:2#\w+"$/); assert.match(req.headers['Content-Type'], /text\/xml/); return res; };
  assert.deepEqual(await upnp.call(av, 'GetTransportInfo', [['InstanceID', 0]], { http: mk({ status: 200, body: GTI }) }), { ok: true, values: { CurrentTransportState: 'STOPPED', CurrentTransportStatus: 'OK', CurrentSpeed: '1' } });
  const f = await upnp.call(av, 'Play', [], { http: mk({ status: 500, body: FAULT }) }); assert.equal(f.kind, 'fault'); assert.equal(f.fault.code, 701);
  n = 0; const h = await upnp.call(av, 'Play', [], { http: mk({ status: 404, body: '' }) }); assert.deepEqual(h, { ok: false, kind: 'http', status: 404 }); assert.equal(n, 1);
  assert.equal((await upnp.call(av, 'Play', [], { http: mk({ status: 200, body: 'not xml' }) })).kind, 'bad-response');
});
test('call(): network errors are retried once, then reported; recovery works', async () => {
  let n = 0; const down = async () => { n++; throw new Error('timeout'); };
  const r = await upnp.call(av, 'Play', [], { http: down }); assert.equal(r.kind, 'network'); assert.equal(n, 2); assert.match(r.error, /timeout/);
  n = 0; const flaky = async () => { if (++n === 1) throw new Error('reset'); return { status: 200, body: GTI }; }; assert.equal((await upnp.call(av, 'GetTransportInfo', [], { http: flaky })).ok, true); assert.equal(n, 2);
  n = 0; assert.equal((await upnp.call(av, 'Play', [], { http: down, retries: 0 })).kind, 'network'); assert.equal(n, 1);
});
