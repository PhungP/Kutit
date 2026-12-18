require('./kutit-header.js');const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'); const P = require('../src/core/perf.js'), { createService } = require('../app/service/mediaserver.js');
test('summarize: memory now/peak, CPU share over the window, drift per hour (only for >=10 min windows), UI heap/DOM, startup', () => {
  const s = []; for (let i = 0; i <= 120; i++) s.push({ t: 1e9 + i * 30000, rssMB: 60 + i * 0.05, heapMB: 20, extMB: 3, cpuUserMs: i * 300, cpuSysMs: i * 100, load1: 0.4, freeMB: 900 });
  const u = [{ t: 1e9, heapMB: 30, heapTotalMB: 40, heapLimitMB: 512, nodes: 900, tracks: 6453 }, { t: 1e9 + 3600000, heapMB: 33, heapTotalMB: 40, heapLimitMB: 512, nodes: 1000, tracks: 6453 }];
  const r = P.summarize({ samples: s, ui: u, startup: { dclMs: 800, firstRenderMs: 1200, initDoneMs: 2500 }, started: 1e9 - 600000, now: 1e9 + 3600000, totalMB: 2048, lagMaxMs: 640, cpus: 4 });
  assert.equal(r.svc.rssNowMB, 66); assert.equal(r.svc.rssPeakMB, 66); assert.equal(r.svc.cpuPct, 1.3); assert.equal(r.svc.windowMin, 60); assert.equal(r.svc.upMin, 70); assert.equal(r.svc.rssDriftMBh, 6); assert.equal(r.ui.heapNowMB, 33); assert.equal(r.ui.heapDriftMBh, 3); assert.equal(r.ui.nodesPeak, 1000); assert.equal(r.startup.firstRenderMs, 1200);
  const short = P.summarize({ samples: s.slice(0, 5) }); assert.equal(short.svc.rssDriftMBh, null, 'too short for a trend'); assert.deepEqual(P.summarize({}), { samples: 0, ui: null, svc: null, startup: null, totalMB: 0 });
});
test('service recorder: samples itself, accepts UI heap/DOM reports and startup timings (sanitised), loopback only', async () => {
  const svc = createService({ diagMs: 20, isLan: () => true, isLoopback: ip => ip !== 'x', mediaRoot: '/nonexistent' }); await svc.listen([0], '127.0.0.1'); const port = svc.server.address().port;
  const rq = (method, path, body) => new Promise((res, rej) => { const r = http.request({ port, path, method, headers: { 'Content-Type': 'application/json' } }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res({ code: x.statusCode, o: JSON.parse(s) })); }); r.on('error', rej); r.end(body ? JSON.stringify(body) : undefined); });
  await rq('POST', '/api/diag/ui', { heapUsed: 31457280, heapTotal: 41943040, heapLimit: 536870912, nodes: 1234, tracks: 6453 }); await rq('POST', '/api/diag/ui', { startup: { dclMs: 700, firstRenderMs: 'abc', initDoneMs: -5 } }); await rq('POST', '/api/diag/ui', { heapUsed: 'nope', nodes: -1 });
  await new Promise(r => setTimeout(r, 120)); const d = (await rq('GET', '/api/diag')).o;
  assert.equal(d.version, 10); assert.ok(d.samples.length >= 3 && d.samples.every(x => x.rssMB > 0 && x.heapMB > 0 && x.cpuUserMs >= 0)); assert.equal(d.ui[0].heapMB, 30); assert.equal(d.ui[0].nodes, 1234); assert.equal(d.ui[1].heapMB, 0, 'garbage becomes 0, never NaN'); assert.deepEqual([d.startup.dclMs, d.startup.firstRenderMs, d.startup.initDoneMs], [700, 0, 0]); assert.ok(d.totalMB > 0);
  svc.close();
});

test('regression (1.7.3 killed the service on the TV): diagnostics that throw (e.g. /proc unreadable) never stop the service from starting, sampling or answering', async () => {
  const os = require('node:os'), orig = { mem: process.memoryUsage, cpu: process.cpuUsage, la: os.loadavg, fm: os.freemem, tm: os.totalmem, cpus: os.cpus }; const boom = () => { throw new Error('EACCES: /proc'); };
  process.memoryUsage = boom; process.cpuUsage = boom; os.loadavg = boom; os.freemem = boom; os.totalmem = boom; os.cpus = boom;
  try {
    const svc = createService({ diagMs: 20, isLan: () => true, isLoopback: () => true, mediaRoot: '/nonexistent' }); await svc.listen([0], '127.0.0.1'); const port = svc.server.address().port;
    await new Promise(r => setTimeout(r, 100));       // several sampler ticks must not throw out of the timer either
    const d = await new Promise((res, rej) => { http.get({ port, path: '/api/diag' }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res(JSON.parse(s))); }).on('error', rej); });
    svc.close(); assert.equal(d.version, 10); assert.ok(d.samples.length >= 2); assert.equal(typeof d.samples[0].rssMB, 'number'); assert.equal(d.totalMB, 0); assert.equal(d.cpus, 0);
  } finally { process.memoryUsage = orig.mem; process.cpuUsage = orig.cpu; os.loadavg = orig.la; os.freemem = orig.fm; os.totalmem = orig.tm; os.cpus = orig.cpus; }
});

test('service memory figures survive a blocked process.memoryUsage(): V8 heap statistics are used and flagged as an approximation; summarize carries the source', async () => {
  const orig = process.memoryUsage; process.memoryUsage = () => { throw new Error('EACCES: /proc'); };
  try {
    const svc = createService({ diagMs: 20, isLan: () => true, isLoopback: () => true, mediaRoot: '/nonexistent' }); await svc.listen([0], '127.0.0.1'); const port = svc.server.address().port; await new Promise(r => setTimeout(r, 80));
    const d = await new Promise((res, rej) => { http.get({ port, path: '/api/diag' }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res(JSON.parse(s))); }).on('error', rej); }); svc.close();
    const z = d.samples[d.samples.length - 1]; assert.ok(['v8-approx', 'statm'].includes(z.memSrc), z.memSrc); assert.ok(z.rssMB > 0 && z.heapMB > 0, 'real numbers, not zeros'); assert.equal(P.summarize(d).svc.memSrc, z.memSrc);
  } finally { process.memoryUsage = orig; }
});
