const test = require('node:test'), assert = require('node:assert/strict'); const { createLog, redact } = require('../src/core/applog.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m }; };
test('redact: credentials, tokens, keys, basic/bearer headers, user:pass@ and query strings never reach the log', () => {
  const cases = [['Authorization: Basic dXNlcjpwYXNzd29yZDEyMw==', /dXNlcjpwYXNz/], ['auth=Basic dXNlcjpwYXNzd29yZDEyMw== failed', /dXNlcjpwYXNz/], ['Bearer abcDEF123456789xyz', /abcDEF123456789/], ['GET http://u:secretpw@nas.local/m?x=1', /secretpw/], ['http://h/a?token=SECRET123&b=2', /SECRET123/], ['https://x/y?X-Amz-Signature=abc123def456&v=1', /abc123def456/], ['{"password":"hunter2","user":"me"}', /hunter2/], ['apikey=AIza123456 ok', /AIza123456/], ['url http://192.168.1.17:9790/m/a.flac?sid=77&tok=zz', /sid=77/]];
  for (const [input, leak] of cases) { const out = redact(input); assert.doesNotMatch(out, leak, input + ' -> ' + out); }
  assert.equal(redact('Không phát được: speaker fault 701'), 'Không phát được: speaker fault 701'); assert.equal(redact('http://192.168.1.17:9790/music/a.flac'), 'http://192.168.1.17:9790/music/a.flac'); assert.equal(redact(null), ''); assert.equal(redact('x'.repeat(1000)).length, 400);
});
test('log: ring buffer, severity filter (minimum), counts, newest first, identical consecutive entries folded, clear', () => {
  let t = 1000; const lg = createLog({ max: 5, now: () => (t += 10) });
  lg.info('app', 'start'); lg.warn('net', 'slow'); lg.error('play', 'boom', 'E1'); lg.error('play', 'boom', 'E1'); lg.info('app', 'x');
  assert.deepEqual(lg.list().map(x => [x.sev, x.msg, x.n]), [['info', 'x', 1], ['error', 'boom', 2], ['warn', 'slow', 1], ['info', 'start', 1]]); assert.deepEqual(lg.list({ sev: 'warn' }).map(x => x.msg), ['boom', 'slow']); assert.deepEqual(lg.list({ sev: 'error' }).map(x => x.msg), ['boom']); assert.deepEqual(lg.list({ mod: 'net' }).map(x => x.msg), ['slow']);
  for (let i = 0; i < 10; i++) lg.info('app', 'm' + i); assert.equal(lg.size(), 5); assert.equal(lg.list()[0].msg, 'm9'); assert.deepEqual(lg.counts(), { error: 0, warn: 0, info: 5 }); lg.clear(); assert.equal(lg.size(), 0);
  assert.equal(lg.add('weird', 'm', 'x'), true); assert.equal(lg.list()[0].sev, 'info', 'unknown severity becomes info');
});
test('log: secrets are redacted before storing; errors are persisted at once, the rest at most every persistEvery ms; corrupt storage is ignored; old entries survive a restart', () => {
  const st = mem(); let t = 0; const lg = createLog({ store: st, now: () => t, persistEvery: 5000 });
  lg.info('app', 'Authorization: Basic dXNlcjpwYXNzd29yZDEyMw== sent'); assert.equal(st.getItem('g2p.log.v1'), null, 'info is batched'); t = 6000; lg.info('app', 'later'); assert.match(st.getItem('g2p.log.v1'), /later/); assert.doesNotMatch(st.getItem('g2p.log.v1'), /dXNlcjpwYXNz/);
  t = 6100; lg.error('speaker', 'down'); assert.match(st.getItem('g2p.log.v1'), /down/); const lg2 = createLog({ store: st }); assert.deepEqual(lg2.list().map(x => x.msg).slice(0, 2), ['down', 'later']);
  const bad = mem(); bad.setItem('g2p.log.v1', '{oops'); assert.equal(createLog({ store: bad }).size(), 0); const wrong = mem(); wrong.setItem('g2p.log.v1', JSON.stringify({ version: 9, items: [1] })); assert.equal(createLog({ store: wrong }).size(), 0);
  const full = { getItem: () => null, setItem() { throw new Error('quota'); } }; const lg3 = createLog({ store: full }); assert.doesNotThrow(() => lg3.error('a', 'b'));
});
