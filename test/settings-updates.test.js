const test = require('node:test'), assert = require('node:assert/strict'); const crypto = require('node:crypto'); const { Settings } = require('../src/core/settings.js'); const U = require('../src/core/updates.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m }; };
test('settings: defaults, validation, persistence, unknown keys, corrupt/foreign data ignored, partially invalid values fall back per key', () => {
  const st = mem(); const s = new Settings(st); assert.deepEqual([s.get('startPage'), s.get('seekStep'), s.get('updateRepo')], ['home', 10, 'PhungP/Kutit']);
  assert.equal(s.set('seekStep', 30), true); assert.equal(s.set('seekStep', 30), false); assert.throws(() => s.set('seekStep', 7), /invalid/); assert.throws(() => s.set('startPage', 'nowhere')); assert.throws(() => s.set('updateRepo', 'not a repo')); assert.throws(() => s.get('nope')); assert.throws(() => s.set('nope', 1));
  s.set('startPage', 'last'); s.set('updateRepo', 'someone/samplayer'); const s2 = new Settings(st); assert.deepEqual([s2.get('startPage'), s2.get('seekStep'), s2.get('updateRepo')], ['last', 30, 'someone/samplayer']);
  st.setItem('g2p.settings.v1', JSON.stringify({ version: 1, values: { seekStep: 999, startPage: 'lib', updateRepo: '../../etc' } })); const s3 = new Settings(st); assert.deepEqual([s3.get('seekStep'), s3.get('startPage'), s3.get('updateRepo')], [10, 'lib', 'PhungP/Kutit']);
  st.setItem('g2p.settings.v1', '{bad'); assert.equal(new Settings(st).status, 'corrupt-reset'); st.setItem('g2p.settings.v1', JSON.stringify({ version: 5, values: {} })); assert.equal(new Settings(st).get('seekStep'), 10); s.reset(); assert.equal(s.get('seekStep'), 10);
  assert.equal(new Settings({ getItem() { throw new Error('x'); }, setItem() { throw new Error('y'); } }).status, 'storage-error');
});
test('version comparison: numeric, v-prefix, missing parts, pre-release older than release, junk equal', () => {
  const c = U.compareVersions; assert.equal(c('1.2.10', '1.2.9'), 1); assert.equal(c('v1.3.0', '1.2.9'), 1); assert.equal(c('1.2', '1.2.0'), 0); assert.equal(c('1.2.0', '1.10.0'), -1); assert.equal(c('2.0.0-rc1', '2.0.0'), -1); assert.equal(c('2.0.0', '2.0.0-rc1'), 1); assert.equal(c('1.1.9', '1.2.0'), -1); assert.equal(c('abc', '1.0'), 0); assert.equal(c('1.0.0.1', '1.0.0'), 1);
});
const sample = { tag_name: 'v1.4.0', name: 'KutitPlay 1.4.0', html_url: 'https://github.com/o/r/releases/tag/v1.4.0', body: 'Thay đổi:\n- Sửa lỗi\nSHA-256: ' + 'ab'.repeat(32) + '\n', assets: [{ name: 'KutitPlay-1.4.0.wgt', browser_download_url: 'https://github.com/o/r/releases/download/v1.4.0/KutitPlay-1.4.0.wgt', size: 170000 }, { name: 'notes.txt', browser_download_url: 'x' }] };
test('GitHub release parsing: version, notes, .wgt asset, hash from the notes or a .sha256 asset; invalid input rejected', () => {
  const r = U.parseRelease(sample); assert.equal(r.version, '1.4.0'); assert.equal(r.asset.name, 'KutitPlay-1.4.0.wgt'); assert.equal(r.asset.size, 170000); assert.equal(r.sha256, 'ab'.repeat(32)); assert.match(r.notes, /Sửa lỗi/); assert.equal(r.hashAsset, null);
  const r2 = U.parseRelease({ ...sample, body: 'no hash', assets: [...sample.assets, { name: 'KutitPlay-1.4.0.wgt.sha256', browser_download_url: 'https://h/x.sha256' }] }); assert.equal(r2.sha256, null); assert.equal(r2.hashAsset.url, 'https://h/x.sha256'); assert.equal(U.parseRelease({ ...sample, assets: [] }).asset, null);
  assert.throws(() => U.parseRelease(null)); assert.throws(() => U.parseRelease({})); assert.equal(U.parseRelease({ tag_name: 'release-2.0', body: '' }).version, '2.0');
});
test('checkLatest: not configured, network error, 404, rate limit, other HTTP, bad JSON, newer / same / older; only the GitHub API URL for a valid repo is requested', async () => {
  const urls = []; const mk = (r) => async (u) => { urls.push(u); if (r instanceof Error) throw r; return r; };
  assert.match((await U.checkLatest({ repo: '', current: '1.0.0', fetchJson: mk({}) })).error, /Chưa cấu hình/); assert.match((await U.checkLatest({ repo: 'a b/c', current: '1.0.0', fetchJson: mk({}) })).error, /Chưa cấu hình/); assert.equal(urls.length, 0, 'invalid repo: nothing is requested');
  assert.match((await U.checkLatest({ repo: 'o/r', current: '1.0.0', fetchJson: mk(new Error('offline')) })).error, /offline/); assert.match((await U.checkLatest({ repo: 'o/r', current: '1', fetchJson: mk({ status: 404 }) })).error, /Không tìm thấy/); assert.match((await U.checkLatest({ repo: 'o/r', current: '1', fetchJson: mk({ status: 403 }) })).error, /quá nhiều/); assert.match((await U.checkLatest({ repo: 'o/r', current: '1', fetchJson: mk({ status: 500 }) })).error, /HTTP 500/); assert.equal((await U.checkLatest({ repo: 'o/r', current: '1', fetchJson: mk({ status: 200, json: { x: 1 } }) })).ok, false);
  let r = await U.checkLatest({ repo: 'o/r', current: '1.3.0', fetchJson: mk({ status: 200, json: sample }) }); assert.equal(r.ok, true); assert.equal(r.newer, true); assert.equal(r.latest, '1.4.0'); assert.equal(urls.at(-1), 'https://api.github.com/repos/o/r/releases/latest');
  r = await U.checkLatest({ repo: 'o/r', current: '1.4.0', fetchJson: mk({ status: 200, json: sample }) }); assert.equal(r.newer, false); r = await U.checkLatest({ repo: 'o/r', current: '1.5.0', fetchJson: mk({ status: 200, json: sample }) }); assert.equal(r.newer, false);
});
test('sha256 matches Node crypto for many lengths (block boundaries included)', () => {
  for (const n of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 100000]) { const b = crypto.randomBytes(n); assert.equal(U.sha256(new Uint8Array(b)), crypto.createHash('sha256').update(b).digest('hex'), 'length ' + n); }
  assert.equal(U.sha256(new Uint8Array(Buffer.from('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('verifyDownload: match, mismatch, no published hash, empty/oversized/failed downloads, missing asset', async () => {
  const bytes = new Uint8Array(crypto.randomBytes(5000)), good = crypto.createHash('sha256').update(bytes).digest('hex'), asset = { name: 'a.wgt', url: 'https://h/a.wgt', size: 5000 };
  let r = await U.verifyDownload({ asset, expected: good.toUpperCase(), fetchBytes: async () => bytes }); assert.deepEqual([r.ok, r.match, r.size, r.sha256], [true, true, 5000, good]); r = await U.verifyDownload({ asset, expected: 'f'.repeat(64), fetchBytes: async () => bytes }); assert.equal(r.ok, true); assert.equal(r.match, false);
  r = await U.verifyDownload({ asset, expected: null, fetchBytes: async () => bytes }); assert.equal(r.match, null); assert.equal((await U.verifyDownload({ asset, fetchBytes: async () => new Uint8Array(0) })).ok, false); assert.match((await U.verifyDownload({ asset, fetchBytes: async () => { throw new Error('boom'); } })).error, /boom/);
  assert.match((await U.verifyDownload({ asset: { ...asset, size: 99e6 }, fetchBytes: async () => bytes })).error, /quá lớn/); assert.equal((await U.verifyDownload({ asset: null, fetchBytes: async () => bytes })).ok, false);
});

test('autoCheck: disabled makes no request; once a day; notifies once per version; failure retried in an hour; zip asset accepted', async () => {
  let calls = 0; const rel = tag => ({ status: 200, json: { tag_name: tag, html_url: 'https://github.com/x/y/releases/tag/' + tag, assets: [{ name: 'K-unsigned.zip', browser_download_url: 'https://e/k.zip', size: 5 }] } });
  let tag = 'v2.2.0'; const fetchJson = async () => { calls++; return rel(tag); }; const base = { repo: 'x/y', current: '2.1.4', fetchJson, ttlMs: 1000, enabled: true };
  let r = await U.autoCheck(Object.assign({}, base, { state: null, now: 5000, enabled: false })); assert.equal(calls, 0); assert.equal(r.update, null);
  r = await U.autoCheck(Object.assign({}, base, { state: null, now: 5000 })); assert.equal(calls, 1); assert.equal(r.notify, '2.2.0'); assert.equal(r.update.version, '2.2.0'); assert.ok(U.parseRelease(rel('v1').json).asset);
  r = await U.autoCheck(Object.assign({}, base, { state: r.state, now: 5500 })); assert.equal(calls, 1); assert.equal(r.notify, null); assert.equal(r.update.version, '2.2.0');
  tag = 'v2.3.0'; r = await U.autoCheck(Object.assign({}, base, { state: r.state, now: 7000 })); assert.equal(calls, 2); assert.equal(r.notify, '2.3.0');
  r = await U.autoCheck(Object.assign({}, base, { state: r.state, now: 9000, current: '2.3.0' })); assert.equal(r.update, null); assert.equal(r.notify, null);
  const bad = async () => { calls++; throw new Error('off'); }; const n = calls; r = await U.autoCheck(Object.assign({}, base, { fetchJson: bad, state: null, now: 1e6, ttlMs: 86400000 })); assert.equal(calls, n + 1); assert.ok(r.state.error);
  r = await U.autoCheck(Object.assign({}, base, { fetchJson: bad, state: r.state, now: 1e6 + 1000, ttlMs: 86400000 })); assert.equal(calls, n + 1);
  r = await U.autoCheck(Object.assign({}, base, { state: r.state, now: 1e6 + 3700000, ttlMs: 86400000 })); assert.equal(calls, n + 2);
});
