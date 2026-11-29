const test = require('node:test'), assert = require('node:assert/strict'); const { Sources, srcKey, isRemoteSrc } = require('../src/core/sources.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
const dlna = { type: 'dlna', name: 'MiniDLNA', udn: 'uuid:1', location: 'http://10.0.0.9:8200/rootDesc.xml', controlUrl: 'http://10.0.0.9:8200/ctl/ContentDir' };
test('add/list/persist/rename/remove; keys; duplicates and invalid input are refused; list() never exposes the password', () => {
  const st = mem(); const s = new Sources(st, () => 42); const a = s.add(dlna), b = s.add({ type: 'webdav', name: 'NAS', url: 'http://nas.local:5005/music/', user: 'me', pass: 'pw' });
  assert.equal(s.list().length, 2); assert.equal(s.list()[1].url, 'http://nas.local:5005/music'); assert.equal(s.list()[1].pass, undefined); assert.equal(s.list()[1].hasAuth, true); assert.equal(s.get(b).pass, 'pw'); assert.equal(srcKey(s.get(a)), 'dlna:' + a); assert.equal(srcKey(s.get(b)), 'dav:' + b); assert.equal(s.byKey('dav:' + b).name, 'NAS');
  assert.throws(() => s.add(dlna), /already added/); assert.throws(() => s.add({ type: 'webdav', name: 'x', url: 'http://nas.local:5005/music', user: 'me' }), /already added/); assert.doesNotThrow(() => s.add({ type: 'webdav', name: 'y', url: 'http://nas.local:5005/music', user: 'other' }));
  for (const bad of [{ type: 'smb', name: 'x' }, { type: 'webdav', name: '', url: 'http://h/x' }, { type: 'webdav', name: 'x', url: 'ftp://h/x' }, { type: 'webdav', name: 'x', url: 'http://u:p@h/x' }, { type: 'dlna', name: 'x', udn: '', location: 'http://h/x', controlUrl: 'http://h/y' }, { type: 'dlna', name: 'x', udn: 'u', location: 'file:///x', controlUrl: 'http://h/y' }]) assert.throws(() => s.add(bad), bad.type + bad.url);
  s.rename(a, '  Music Server '); s.setScan(a, { tracks: 120, errors: ['x'], limited: 'time', ms: 900 }); const s2 = new Sources(st); assert.equal(s2.get(a).name, 'Music Server'); assert.deepEqual(s2.get(a).lastScan, { at: 42, tracks: 120, errors: 1, cancelled: false, limited: 'time', ms: 900 });
  assert.throws(() => s.rename('nope', 'x')); assert.throws(() => s.rename(a, ' ')); assert.equal(s.remove(a), true); assert.equal(s.remove(a), false); assert.equal(new Sources(st).list().length, 2);
  assert.equal(s.updateDlna(a, 'http://x/y', 'http://x/z'), false); const c = s.list().find(x => x.type === 'dlna'); assert.equal(c, undefined);
});
test('corrupt or foreign storage is reset safely; isRemoteSrc recognises network sources only; updateDlna rejects bad URLs', () => {
  const st = mem(); st.setItem('g2p.sources.v1', '{bad'); assert.equal(new Sources(st).status, 'corrupt-reset'); st.setItem('g2p.sources.v1', JSON.stringify({ version: 9, sources: [] })); assert.equal(new Sources(st).list().length, 0);
  assert.equal(isRemoteSrc('dlna:abc'), true); assert.equal(isRemoteSrc('dav:abc'), true); assert.equal(isRemoteSrc('vol:123'), false); assert.equal(isRemoteSrc('removable_sda1'), false);
  const s = new Sources(mem()); const id = s.add(dlna); assert.equal(s.updateDlna(id, 'http://10.0.0.9:9000/ctl', 'http://10.0.0.9:9000/d.xml'), true); assert.equal(s.get(id).controlUrl, 'http://10.0.0.9:9000/ctl'); s.updateDlna(id, 'javascript:1', 'x'); assert.equal(s.get(id).controlUrl, 'http://10.0.0.9:9000/ctl');
});
