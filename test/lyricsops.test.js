const test = require('node:test'), assert = require('node:assert/strict');
function load(files) {   // files: { 'path': Buffer } served by a fake TV filesystem
  global.self = global; class Controller {} const G = self.G2P = {}; for (const m of ['xml', 'upnp', 'tags', 'lyrics', 'webdav', 'sources']) G[m] = require('../src/core/' + m + '.js');
  const opens = []; G.tvfs = { makeFs: label => ({ open: async p => { opens.push(label + ':' + p); const b = files[p]; if (!b) throw new Error('ENOENT'); return { size: b.length, read: async (o, n) => new Uint8Array(b.subarray(o, o + n)), close() {} }; } }) };
  G.controller = { Controller, http: async () => ({ status: 500, body: '' }) }; delete require.cache[require.resolve('../app/lyricsops.js')]; require('../app/lyricsops.js');
  const c = new Controller(); Object.assign(c, { labelOf: src => (src === 'vol:A' ? 'USB1' : null), refreshStorages: async () => {}, netSources: { byKey: () => null } }); return { c, opens };
}
const trk = (src, path) => ({ id: src + path, src, path, title: 't' });
test('sidecar .lrc wins (synchronised), then .txt, with UTF-8 Vietnamese and CRLF; the result is cached per track', async () => {
  const { c, opens } = load({ 'M/A/01.lrc': Buffer.from('[ti:x]\r\n[00:01.00]Đêm buồn\r\n[00:05.00]Người tình'), 'M/A/02.txt': Buffer.from('Dòng một\r\nDòng hai') });
  let v = await c.loadLyrics(trk('vol:A', 'M/A/01.flac')); assert.equal(v.found, true); assert.equal(v.synced, true); assert.equal(v.source, 'Tệp .lrc cạnh bài'); assert.deepEqual(v.lines.map(l => l.text), ['Đêm buồn', 'Người tình']); assert.equal(opens[0], 'USB1:M/A/01.lrc');
  const n = opens.length; await c.loadLyrics(trk('vol:A', 'M/A/01.flac')); assert.equal(opens.length, n, 'cached for the same track');
  v = await c.loadLyrics(trk('vol:A', 'M/A/02.mp3')); assert.equal(v.found, true); assert.equal(v.synced, false); assert.equal(v.source, 'Tệp .txt cạnh bài'); assert.deepEqual(v.lines.map(l => l.text), ['Dòng một', 'Dòng hai']);
});
test('no sidecar -> embedded lyrics (FLAC LYRICS comment); nothing anywhere -> an honest "not found"; empty sidecar is ignored', async () => {
  const vc = (kv) => { const items = kv.map(s => Buffer.from(s)); const out = [Buffer.from([1, 0, 0, 0]), Buffer.from('v'), Buffer.alloc(4)]; out[2].writeUInt32LE(items.length); for (const it of items) { const l = Buffer.alloc(4); l.writeUInt32LE(it.length); out.push(l, it); } return Buffer.concat(out); };
  const blk = (ty, b, last) => Buffer.concat([Buffer.from([(last ? 0x80 : 0) | ty, 0, b.length >> 8, b.length & 255]), b]); const si = Buffer.alloc(34); const v = (44100n << 44n) | (1n << 41n) | (15n << 36n) | 44100n; si.writeUInt32BE(Number((v >> 32n) & 0xffffffffn), 10); si.writeUInt32BE(Number(v & 0xffffffffn), 14);
  const flac = Buffer.concat([Buffer.from('fLaC'), blk(0, si, false), blk(4, vc(['TITLE=T', 'LYRICS=[00:02.00]Hello\n[00:04.00]World']), true), Buffer.alloc(100)]);
  const { c } = load({ 'x/a.flac': flac, 'x/b.flac': Buffer.concat([Buffer.from('fLaC'), blk(0, si, false), blk(4, vc(['TITLE=T']), true)]), 'x/c.lrc': Buffer.from('   \n'), 'x/c.flac': Buffer.concat([Buffer.from('fLaC'), blk(0, si, false), blk(4, vc(['TITLE=T']), true)]) });
  let r = await c.loadLyrics(trk('vol:A', 'x/a.flac')); assert.equal(r.found, true); assert.equal(r.source, 'Nhúng trong tệp'); assert.equal(r.synced, true); assert.equal(r.lines[1].text, 'World');
  r = await c.loadLyrics(trk('vol:A', 'x/b.flac')); assert.equal(r.found, false); assert.match(r.reason, /Không tìm thấy lời bài hát/); r = await c.loadLyrics(trk('vol:A', 'x/c.flac')); assert.equal(r.found, false, 'a blank .lrc is not lyrics');
});
test('network and unavailable sources: DLNA says so; a source that is offline is reported; no track is safe', async () => {
  const { c } = load({}); let r = await c.loadLyrics(trk('dlna:z', 'F/#1')); assert.equal(r.found, false); assert.match(r.reason, /DLNA không cung cấp/);
  r = await c.loadLyrics(trk('vol:GONE', 'a.flac')); assert.equal(r.found, false); assert.match(r.reason, /không sẵn sàng/); r = await c.loadLyrics(null); assert.equal(r.found, false); r = await c.loadLyrics(trk('dav:none', 'a.flac')); assert.equal(r.found, false);
});
