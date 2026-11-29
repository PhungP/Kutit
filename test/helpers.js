const http = require('node:http');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nodeHttp = ({ url, method = 'GET', headers = {}, body, timeoutMs = 4000 }) => new Promise((res, rej) => { const u = new URL(url); const r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method, headers: Object.assign({}, headers, body ? { 'Content-Length': Buffer.byteLength(body) } : {}), agent: false, timeout: timeoutMs }, rs => { const ch = []; rs.on('data', c => ch.push(c)); rs.on('end', () => res({ status: rs.statusCode, body: Buffer.concat(ch).toString('utf8') })); }); r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', rej); if (body) r.write(body); r.end(); });
const hms = s => { s = Math.floor(s); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') };
const unhms = t => { const m = /(\d+):(\d+):(\d+)/.exec(t); return +m[1] * 3600 + +m[2] * 60 + +m[3]; };
// A fake UPnP renderer: real HTTP + SOAP, simulated clock (speed x), and ways to misbehave like the JBL does.
async function fakeRenderer({ speed = 20, dur = 60 } = {}) {
  const R = { uri: '', state: 'STOPPED', pos: 0, dur, last: Date.now(), uris: [], plays: 0, seeks: [], volume: 10, mute: false, failPlay: false, busySet: 0, busyPlay: 0, dropAfterPlay: false, down: false, calls: [] };
  const adv = () => { const n = Date.now(); if (R.state === 'PLAYING') { R.pos += (n - R.last) / 1000 * speed; if (R.pos >= R.dur) { R.state = 'STOPPED'; R.pos = 0; } } R.last = n; };
  const wrap = (a, st, inner) => '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:' + a + 'Response xmlns:u="urn:schemas-upnp-org:service:' + st + ':2">' + inner + '</u:' + a + 'Response></s:Body></s:Envelope>';
  const fault = (c, m) => '<?xml version="1.0"?><s:Envelope xmlns:s="x"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="urn:schemas-upnp-org:control-1-0"><errorCode>' + c + '</errorCode><errorDescription>' + m + '</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>';
  const handler = (req, res) => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => {
    if (R.down) return req.socket.destroy(); const body = Buffer.concat(ch).toString(); const a = /#(\w+)"/.exec(req.headers.soapaction || '')[1]; const st = /RenderingControl/.test(req.headers.soapaction) ? 'RenderingControl' : 'AVTransport'; adv(); R.calls.push(a); let out = '';
    if (a === 'SetAVTransportURI' && R.busySet > 0) { R.busySet--; R.busyHits = (R.busyHits || 0) + 1; res.writeHead(500); return res.end(fault(701, 'Transition not available')); }
    if (a === 'SetAVTransportURI') { R.uri = /<CurrentURI>(.*?)<\/CurrentURI>/.exec(body)[1]; R.uris.push(R.uri); R.state = 'STOPPED'; R.pos = 0; }
    else if (a === 'Play') { if (R.busyPlay > 0) { R.busyPlay--; R.busyHits = (R.busyHits || 0) + 1; res.writeHead(500); return res.end(fault(701, 'Transition not available')); } if (R.failPlay) { res.writeHead(500); return res.end(fault(701, 'Play failed')); } R.state = 'PLAYING'; R.plays++; R.last = Date.now(); if (R.dropAfterPlay) setTimeout(() => { R.state = 'PAUSED_PLAYBACK'; R.pos = 0; }, 150); }
    else if (a === 'Pause') { R.state = 'PAUSED_PLAYBACK'; } else if (a === 'Stop') { R.stops = (R.stops || 0) + 1; const apply = () => { R.state = 'STOPPED'; R.pos = 0; }; if (R.stopDelayMs) setTimeout(apply, R.stopDelayMs); else apply(); }
    else if (a === 'Seek') { R.pos = unhms(/<Target>(.*?)<\/Target>/.exec(body)[1]); R.seeks.push(R.pos); }
    else if (a === 'GetTransportInfo') out = '<CurrentTransportState>' + R.state + '</CurrentTransportState><CurrentTransportStatus>OK</CurrentTransportStatus><CurrentSpeed>1</CurrentSpeed>';
    else if (a === 'GetPositionInfo') out = '<Track>1</Track><TrackDuration>' + hms(R.dur) + '</TrackDuration><RelTime>' + hms(R.state === 'STOPPED' ? 0 : R.pos) + '</RelTime><TrackURI>' + R.uri + '</TrackURI>';
    else if (a === 'GetVolume') out = '<CurrentVolume>' + R.volume + '</CurrentVolume>'; else if (a === 'SetVolume') R.volume = +/<DesiredVolume>(\d+)/.exec(body)[1];
    else if (a === 'GetMute') out = '<CurrentMute>' + (R.mute ? 1 : 0) + '</CurrentMute>'; else if (a === 'SetMute') R.mute = /<DesiredMute>1/.test(body);
    res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end(wrap(a, st, out)); }); };
  const server = http.createServer(handler); await new Promise(r => server.listen(0, '127.0.0.1', r)); R.port = () => server.address().port;
  R.renderer = () => ({ udn: 'uuid:fake', ip: '127.0.0.1', services: [{ type: 'urn:schemas-upnp-org:service:AVTransport:2', controlUrl: 'http://127.0.0.1:' + R.port() + '/av' }, { type: 'urn:schemas-upnp-org:service:RenderingControl:2', controlUrl: 'http://127.0.0.1:' + R.port() + '/rc' }] });
  R.close = () => new Promise(r => server.close(r)); R.restartOnNewPort = async () => { await new Promise(r => server.close(r)); await new Promise(r => server.listen(0, '127.0.0.1', r)); };
  return R;
}

async function until(f, ms = 4000, msg = 'condition') { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return; await sleep(15); } throw new Error('timeout waiting for ' + msg); }
module.exports = { sleep, nodeHttp, hms, unhms, fakeRenderer, until };
