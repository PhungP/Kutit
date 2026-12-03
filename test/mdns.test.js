// Google Cast discovery over multicast DNS: query builder, packet parser (hostile input!) and device extraction. Packets are built by hand, byte for byte.
const test = require('node:test'), assert = require('node:assert/strict'); const M = require('../src/core/mdns.js');
const enc = name => Buffer.concat([...name.split('.').map(l => Buffer.concat([Buffer.from([Buffer.byteLength(l)]), Buffer.from(l)])), Buffer.from([0])]);
const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const rec = (nameBuf, type, rdata, ttl) => Buffer.concat([nameBuf, u16(type), u16(1), u32(ttl === undefined ? 120 : ttl), u16(rdata.length), rdata]);
const txt = kv => Buffer.concat(Object.entries(kv).map(([k, v]) => { const s = Buffer.from(k + '=' + v); return Buffer.concat([Buffer.from([s.length]), s]); }));
const packet = (answers, extra) => Buffer.concat([Buffer.from([0, 0, 0x84, 0, 0, 0]), u16(answers.length), Buffer.from([0, 0]), u16((extra || []).length), ...answers, ...(extra || [])]);
const SVC = '_googlecast._tcp.local', INST = 'Living-Room-0123456789abcdef0123456789abcdef';
const ptr = (inst) => rec(enc(SVC), 12, enc(inst + '.' + SVC), 4500);
const srv = (inst, port, target) => rec(enc(inst + '.' + SVC), 33, Buffer.concat([u16(0), u16(0), u16(port), enc(target)]));
const tx = (inst, kv) => rec(enc(inst + '.' + SVC), 16, txt(kv));
const a = (host, ip) => rec(enc(host), 1, Buffer.from(ip.split('.').map(Number)));
const full = (inst, kv, host, ip, port) => packet([ptr(inst)], [srv(inst, port === undefined ? 8009 : port, host), tx(inst, kv), a(host, ip)]);

test('buildQuery: one PTR question for _googlecast._tcp.local with the unicast-response bit; labels are validated', () => {
  const q = M.buildQuery(); assert.equal(q.readUInt16BE(4), 1, 'one question'); assert.equal(q.readUInt16BE(0), 0, 'query id 0'); assert.equal(q.readUInt16BE(2), 0, 'standard query');
  const n = M.readName(q, 12); assert.equal(n.name, SVC); assert.equal(q.readUInt16BE(n.next), 12, 'PTR'); assert.equal(q.readUInt16BE(n.next + 2), 0x8001, 'IN + QU'); assert.equal(M.buildQuery(SVC, { unicast: false }).readUInt16BE(n.next + 2), 1);
  assert.throws(() => M.buildQuery('a'.repeat(64) + '.local')); assert.throws(() => M.buildQuery('a..local'));
});
test('a Google Home Mini answer becomes one audio device with name, model, address and port', () => {
  const p = M.parse(full(INST, { id: '0123456789abcdef0123456789abcdef', fn: 'Phòng khách', md: 'Google Home Mini', ca: '199172', ve: '05' }, 'a1b2c3.local', '192.168.1.40'));
  assert.equal(p.records.length, 4); const d = M.castDevices(p.records);
  assert.deepEqual(d, [{ id: '0123456789abcdef0123456789abcdef', name: 'Phòng khách', model: 'Google Home Mini', kind: 'audio', ip: '192.168.1.40', port: 8009, version: '05', instance: INST }]);
});
test('kinds: speaker (audio out) < speaker group < video device (Chromecast/TV); sorted speakers first, then by name', () => {
  const recs = []; const add = (inst, kv, ip) => recs.push(...M.parse(full(inst, kv, inst.toLowerCase() + '.local', ip)).records);
  add('Z-Chromecast-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { id: 'a'.repeat(32), fn: 'TV bếp', md: 'Chromecast', ca: '201221' }, '192.168.1.141');
  add('Group-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', { id: 'b'.repeat(32), fn: 'Cả nhà', md: 'Google Cast Group', ca: '199172' }, '192.168.1.42');
  add('Nest-cccccccccccccccccccccccccccccccc', { id: 'c'.repeat(32), fn: 'Bàn làm việc', md: 'Nest Audio', ca: '199172' }, '192.168.1.43');
  add('Odd-dddddddddddddddddddddddddddddddd', { id: 'd'.repeat(32), fn: 'Lạ', md: 'Thing' }, '192.168.1.44');
  const d = M.castDevices(recs); assert.deepEqual(d.map(x => [x.name, x.kind]), [['Bàn làm việc', 'audio'], ['Cả nhà', 'group'], ['TV bếp', 'video'], ['Lạ', 'unknown']]);
});
test('records may arrive in separate packets (PTR, then SRV+TXT, then A); a device without an A record falls back to the packet source address; without any address it is skipped', () => {
  const recs = [...M.parse(packet([ptr(INST)])).records, ...M.parse(packet([srv(INST, 8009, 'cast.local'), tx(INST, { id: 'x'.repeat(32), fn: 'Loa A', md: 'Google Home', ca: '4' })])).records];
  assert.deepEqual(M.castDevices(recs), [], 'no address yet'); assert.equal(M.castDevices(recs, { [INST.toLowerCase() + '.' + SVC]: '192.168.1.60' })[0].ip, '192.168.1.60');
  recs.push(...M.parse(packet([a('cast.local', '192.168.1.61')])).records); assert.equal(M.castDevices(recs, { [INST.toLowerCase() + '.' + SVC]: '192.168.1.60' })[0].ip, '192.168.1.61', 'the A record wins');
  assert.equal(M.castDevices(recs).length, 1);
});
test('the same device answered twice (or by two interfaces) is listed once; port 0 / missing SRV port falls back to 8009', () => {
  const p1 = M.parse(full(INST, { id: 'e'.repeat(32), fn: 'Loa', md: 'Google Home', ca: '4' }, 'h.local', '192.168.1.70', 0)).records, p2 = M.parse(full(INST, { id: 'e'.repeat(32), fn: 'Loa', md: 'Google Home', ca: '4' }, 'h.local', '192.168.1.70', 8009)).records;
  const d = M.castDevices([...p1, ...p2]); assert.equal(d.length, 1); assert.equal(d[0].port, 8009);
});
test('name compression pointers are followed; a compressed answer parses like an uncompressed one', () => {
  // layout: header(12) | PTR "_googlecast._tcp.local" -> "Living" + pointer(12) | SRV name=pointer(PTR rdata) target="cst"+pointer(12) | TXT name=pointer | A name=pointer(SRV target)
  const nameLen = enc(SVC).length, r1 = rec(enc(SVC), 12, Buffer.concat([Buffer.from([6]), Buffer.from('Living'), Buffer.from([0xc0, 12])]), 4500);
  const o1 = 12 + nameLen + 10;   // start of the PTR rdata = the compressed instance name
  const r2start = 12 + r1.length, o2 = r2start + 2 + 10 + 6;   // start of the SRV target
  const r2 = rec(Buffer.from([0xc0, o1]), 33, Buffer.concat([u16(0), u16(0), u16(8009), Buffer.from([3]), Buffer.from('cst'), Buffer.from([0xc0, 12])]));
  const r3 = rec(Buffer.from([0xc0, o1]), 16, txt({ id: 'f'.repeat(32), fn: 'Nén', md: 'Google Home', ca: '4' })), r4 = rec(Buffer.from([0xc0, o2]), 1, Buffer.from([192, 168, 1, 9]));
  const p = M.parse(packet([r1], [r2, r3, r4])); assert.ok(p, 'parsed'); assert.equal(p.records[0].ptr, 'living._googlecast._tcp.local', JSON.stringify(p.records[0])); assert.equal(p.records[1].target, 'cst._googlecast._tcp.local');
  const d = M.castDevices(p.records); assert.equal(d.length, 1, JSON.stringify(p.records)); assert.equal(d[0].name, 'Nén'); assert.equal(d[0].ip, '192.168.1.9'); assert.equal(d[0].instance, 'Living');
});
test('hostile packets never hang, throw or allocate without bound: pointer loops, truncation, huge counts, oversize, bad labels, non-buffers', () => {
  const loop = Buffer.concat([Buffer.from([0, 0, 0x84, 0, 0, 0, 0, 1, 0, 0, 0, 0]), Buffer.from([0xc0, 12]), u16(12), u16(1), u32(1), u16(0)]);   // name = pointer to itself
  assert.doesNotThrow(() => M.parse(loop)); assert.deepEqual((M.parse(loop) || { records: [] }).records, []);
  assert.equal(M.parse(Buffer.alloc(11)), null); assert.equal(M.parse(Buffer.alloc(9001)), null); assert.equal(M.parse('x'), null); assert.equal(M.parse(null), null);
  assert.equal(M.parse(Buffer.from([0, 0, 0x84, 0, 0, 0, 0xff, 0xff, 0, 0, 0, 0])), null, 'answer count 65535 refused');
  const good = full(INST, { id: 'a'.repeat(32), fn: 'X', md: 'M', ca: '4' }, 'h.local', '10.0.0.2'); for (let cut = 12; cut < good.length; cut += 7) assert.doesNotThrow(() => M.castDevices((M.parse(good.slice(0, cut)) || { records: [] }).records), 'cut at ' + cut);
  assert.equal(M.readName(Buffer.from([63, 1, 2]), 0), null, 'label longer than the buffer'); assert.equal(M.readName(Buffer.from([0x80, 1, 0]), 0), null, 'reserved label type');
  const long = Buffer.concat([...Array(6).fill(0).map(() => Buffer.concat([Buffer.from([60]), Buffer.alloc(60, 97)])), Buffer.from([0])]); assert.equal(M.readName(long, 0), null, 'name over 255 bytes refused');
  const badTxt = rec(enc(INST + '.' + SVC), 16, Buffer.from([200, 0x61, 0x3d, 0x62])); assert.doesNotThrow(() => M.parse(packet([badTxt])));
  const badA = packet([rec(enc('h.local'), 1, Buffer.from([1, 2, 3])), ptr(INST), srv(INST, 8009, 'h.local'), tx(INST, { id: 'g'.repeat(32), fn: 'Y', ca: '4' })]); assert.deepEqual(M.castDevices(M.parse(badA).records), [], 'malformed A record ignored, so no address');
});
test('text from the network is sanitised: control characters removed, lengths capped, junk id/name fall back to the instance label', () => {
  const p = M.parse(full(INST, { id: 'h'.repeat(32), fn: 'Loa\u0007\r\n<b>x</b>' + 'y'.repeat(200), md: 'M'.repeat(200), ca: 'abc', ve: 'v'.repeat(100) }, 'h.local', '192.168.1.5'));
  const d = M.castDevices(p.records)[0]; assert.ok(d.name.length <= 64 && !/[\u0000-\u001f]/.test(d.name)); assert.ok(d.model.length <= 48); assert.ok(d.version.length <= 16); assert.equal(d.kind, 'unknown');
  const e = M.castDevices(M.parse(full(INST, { ca: '4' }, 'h.local', '192.168.1.206')).records)[0]; assert.equal(e.name, 'Living-Room', 'no friendly name or model: the instance label without its UUID'); assert.equal(e.id, INST);
});
test('Node 12 / Chromium 85 safe source: no optional chaining, nullish coalescing, replaceAll or .at()', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'core', 'mdns.js'), 'utf8'); assert.ok(!/\?\.[A-Za-z_\[(]|[^?]\?\?[^?.]|\.replaceAll\(|\.at\(-?\d/.test(src));
  assert.equal(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app', 'core', 'mdns.js'), 'utf8'), src, 'app/core copy is identical');
});
