const test = require('node:test'), assert = require('node:assert/strict'); const S = require('../src/core/idbstore.js'), LB = require('../src/core/library.js');
const tick = () => new Promise(r => setImmediate(r));
// Minimal async IndexedDB double: one database "kutitplay", one store "kv". opts: failOpen, failPut, hang.
function fakeIdb(opts) {
  opts = opts || {}; const data = new Map(); let upgraded = false;
  const idb = { data, opens: 0, open() { idb.opens++; const rq = {}; setImmediate(() => { if (opts.hang) return; if (opts.failOpen) return rq.onerror && rq.onerror(); const db = { transaction() { const tx = {}; const st = { get(k) { const r = {}; setImmediate(() => { r.result = data.get(k); r.onsuccess && r.onsuccess(); }); return r; }, put(v, k) { setImmediate(() => { if (opts.failPut) { tx.error = new Error('QuotaExceeded'); return tx.onabort && tx.onabort(); } data.set(k, v); setImmediate(() => tx.oncomplete && tx.oncomplete()); }); }, delete(k) { setImmediate(() => { data.delete(k); setImmediate(() => tx.oncomplete && tx.oncomplete()); }); } }; tx.objectStore = () => st; return tx; }, createObjectStore() { upgraded = true; } }; rq.result = db; if (!upgraded && rq.onupgradeneeded) rq.onupgradeneeded(); rq.onsuccess && rq.onsuccess(); }); return rq; } };
  return idb;
}
const mkLs = init => { const m = new Map(Object.entries(init || {})); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } }; };
const BIG = 'g2p.library.v1';

test('fresh start: IndexedDB backend, big key kept in memory + persisted, other keys stay in localStorage', async () => {
  const idb = fakeIdb(), ls = mkLs(); const st = await S.open(ls, { idb }); assert.equal(st.backend, 'indexeddb'); assert.ok(st.maxBytes > 32 * 1024 * 1024);
  assert.equal(st.getItem(BIG), null); st.setItem(BIG, 'x'.repeat(1000)); st.setItem('g2p.other', 'a'); await st.flush(); assert.equal(idb.data.get(BIG).length, 1000); assert.equal(ls.getItem(BIG), null, 'big key never touches localStorage'); assert.equal(ls.getItem('g2p.other'), 'a');
  const st2 = await S.open(ls, { idb }); assert.equal(st2.getItem(BIG).length, 1000, 'survives a restart');
});
test('migration: a localStorage index is copied, verified, then removed from localStorage; nothing lost', async () => {
  const idb = fakeIdb(), blob = JSON.stringify({ version: 1, bases: {}, tracks: [{ id: 'a' }] }), ls = mkLs({ [BIG]: blob }); const st = await S.open(ls, { idb });
  assert.equal(st.backend, 'indexeddb'); assert.equal(st.health().migrated, true); assert.equal(st.getItem(BIG), blob); assert.equal(idb.data.get(BIG), blob); assert.equal(ls.getItem(BIG), null);
});
test('migration failure (write refused) keeps using localStorage with the data intact', async () => {
  const idb = fakeIdb({ failPut: true }), ls = mkLs({ [BIG]: 'DATA' }); const st = await S.open(ls, { idb }); assert.equal(st.backend, 'localStorage'); assert.match(st.why, /read-failed|verify/); assert.equal(st.getItem(BIG), 'DATA'); assert.equal(ls.getItem(BIG), 'DATA');
});
test('no IndexedDB / open error / hang all fall back to localStorage (and hang does not block start)', async () => {
  for (const [o, why] of [[{ idb: null }, /no-indexeddb/], [{ idb: fakeIdb({ failOpen: true }) }, /open-error/], [{ idb: fakeIdb({ hang: true }), timeoutMs: 50 }, /timeout/]]) { const ls = mkLs({ [BIG]: 'D' }); const st = await S.open(ls, Object.assign({ idb: null }, o)); assert.equal(st.backend, 'localStorage'); assert.match(st.why, why); assert.equal(st.getItem(BIG), 'D'); }
});
test('a later write failure is reported and a small index is also kept in localStorage', async () => {
  const o = {}, idb = fakeIdb(o), ls = mkLs(); const st = await S.open(ls, { idb }); o.failPut = true;
  st.setItem(BIG, 'SMALL'); await st.flush(); await tick(); assert.match(st.health().error, /Quota/); assert.match(st.health().error, /kept a copy/); assert.equal(ls.getItem(BIG), 'SMALL');
});
test('coalescing: many rapid saves end with the latest value persisted', async () => {
  const idb = fakeIdb(), ls = mkLs(); const st = await S.open(ls, { idb }); for (let i = 0; i < 20; i++) st.setItem(BIG, 'v' + i); await st.flush(); assert.equal(idb.data.get(BIG), 'v19'); assert.ok(st.health().writes <= 20);
});
test('Library: a 30.000-track index (far over 4.5 MB) saves and reloads through the IndexedDB store; plain localStorage still refuses it', async () => {
  const idb = fakeIdb(), ls = mkLs(); const st = await S.open(ls, { idb }); const lib = new LB.Library(st);
  for (let i = 0; i < 30000; i++) lib.upsert({ src: 'dlna:x', path: 'Artist ' + (i % 500) + '/Album ' + (i % 90) + '/' + String(i).padStart(5, '0') + ' - Some Track Title.flac', name: 'Some Track Title ' + i, title: 'Some Track Title ' + i, artist: 'Artist ' + (i % 500), album: 'Album ' + (i % 90), format: 'flac', durationSec: 200, url: 'http://192.168.1.50:9790/minimserver/*/Music/Artist%20' + (i % 500) + '/Album%20' + (i % 90) + '/' + i + '.flac', mime: 'audio/flac', art: 'http://192.168.1.50:9790/minimserver/art/' + i + '.jpg' });
  const r = lib.save(); assert.equal(r.ok, true); assert.ok(r.bytes > 4.5 * 1024 * 1024, 'bigger than the old cap: ' + r.bytes); await st.flush();
  const st2 = await S.open(ls, { idb }); const lib2 = new LB.Library(st2); assert.equal(lib2.size, 30000);
  const lib3 = new LB.Library(S.plain(mkLs())); for (const t of lib.tracks.values()) lib3.tracks.set(t.id, t); assert.equal(lib3.save().reason, 'too-large');
});
