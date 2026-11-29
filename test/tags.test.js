const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'); const { readTags } = require('../src/core/tags.js');
const fileReader = p => { const fd = fs.openSync(p, 'r'); const size = fs.fstatSync(fd).size; return { size, read: async (o, n) => { const b = Buffer.alloc(Math.max(0, Math.min(n, size - o))); fs.readSync(fd, b, 0, b.length, o); return new Uint8Array(b); } }; };
const memReader = buf => ({ size: buf.length, read: async (o, n) => new Uint8Array(buf.subarray(o, o + n)) });
const MP3 = __dirname + '/../server/track.flac', FLAC = MP3;   // app/ holds the user's FLAC; MP3 sample is in playtest/
const MP3F = __dirname + '/../playtest/track.mp3';
test('real FLAC: STREAMINFO matches what the speaker reported (44.1k/16/2ch, 332 s)', { skip: !fs.existsSync(FLAC) }, async () => {
  const r = fileReader(FLAC); const t = await readTags(r.read, r.size, 'Thúy Hà – Người Tình.flac');
  assert.equal(t.format, 'flac'); assert.equal(t.sampleRate, 44100); assert.equal(t.bits, 16); assert.equal(t.channels, 2); assert.ok(Math.abs(t.durationSec - 332) < 1, 'duration ' + t.durationSec); assert.ok(t.title.length > 0);
  console.log('   FLAC tags:', JSON.stringify({ title: t.title, artist: t.artist, album: t.album, genre: t.genre, track: t.track, year: t.year, kbps: t.bitrateKbps, picture: t.picture && { mime: t.picture.mime, length: t.picture.length } }));
});
test('real MP3: tags + duration; speaker reported 2:57 for this file', { skip: !fs.existsSync(MP3F) }, async () => {
  const r = fileReader(MP3F); const t = await readTags(r.read, r.size, 'Như Một Người Rưng.mp3');
  assert.equal(t.format, 'mp3'); assert.equal(t.sampleRate, 44100); assert.ok(t.durationSec > 150 && t.durationSec < 200, 'duration ' + t.durationSec);
  console.log('   MP3 tags:', JSON.stringify({ title: t.title, artist: t.artist, album: t.album, genre: t.genre, track: t.track, year: t.year, dur: Math.round(t.durationSec), kbps: t.bitrateKbps, vbr: t.vbr, picture: t.picture && { mime: t.picture.mime, length: t.picture.length } }));
});
test('reads only headers: far fewer bytes than the file for the real FLAC', { skip: !fs.existsSync(FLAC) }, async () => {
  const r = fileReader(FLAC); let total = 0; await readTags(async (o, n) => { const b = await r.read(o, n); total += b.length; return b; }, r.size, 'x.flac'); assert.ok(total < r.size / 5, 'read ' + total + ' of ' + r.size);
});
function id3(frames, ver = 3) { const fr = Buffer.concat(frames.map(([id, body]) => { const h = Buffer.alloc(10); h.write(id, 0, 'latin1'); h.writeUInt32BE(body.length, 4); return Buffer.concat([h, body]); })); const h = Buffer.alloc(10); h.write('ID3'); h[3] = ver; const s = fr.length; h[6] = (s >> 21) & 127; h[7] = (s >> 14) & 127; h[8] = (s >> 7) & 127; h[9] = s & 127; return Buffer.concat([h, fr]); }
const txt = (enc, s) => Buffer.concat([Buffer.from([enc]), enc === 1 ? Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]) : Buffer.from(s, enc === 3 ? 'utf8' : 'latin1')]);
test('synthetic ID3v2.3: UTF-16 + UTF-8 + Latin-1 text, track "3/12", genre "(13)", picture reference', async () => {
  const pic = Buffer.concat([Buffer.from([0]), Buffer.from('image/png\0'), Buffer.from([3]), Buffer.from('\0'), Buffer.from('PNGDATA')]);
  const tag = id3([['TIT2', txt(1, 'Người Tình')], ['TPE1', txt(3, 'Thúy Hà')], ['TALB', txt(0, 'Café')], ['TRCK', txt(0, '3/12')], ['TCON', txt(0, '(13)')], ['TYER', txt(0, '1999')], ['APIC', pic]]);
  const buf = Buffer.concat([tag, Buffer.alloc(2000, 0)]); const r = memReader(buf); const t = await readTags(r.read, r.size, 'a.mp3');
  assert.equal(t.title, 'Người Tình'); assert.equal(t.artist, 'Thúy Hà'); assert.equal(t.album, 'Café'); assert.equal(t.track, 3); assert.equal(t.year, 1999); assert.equal(t.genre, '');
  assert.equal(t.picture.mime, 'image/png'); assert.equal(buf.subarray(t.picture.start, t.picture.start + t.picture.length).toString(), 'PNGDATA');
});
function flacBuf({ rate = 96000, ch = 2, bits = 24, total = 96000n * 10n, comments = [], pic = null }) {
  const si = Buffer.alloc(34); const v = (BigInt(rate) << 44n) | (BigInt(ch - 1) << 41n) | (BigInt(bits - 1) << 36n) | BigInt(total); const hi = Number((v >> 32n) & 0xffffffffn), lo = Number(v & 0xffffffffn); si.writeUInt32BE(hi, 10); si.writeUInt32BE(lo, 14);
  const blk = (type, body, last) => { const h = Buffer.alloc(4); h[0] = (last ? 0x80 : 0) | type; h[1] = (body.length >> 16) & 255; h[2] = (body.length >> 8) & 255; h[3] = body.length & 255; return Buffer.concat([h, body]); };
  const vendor = Buffer.from('test'); const cs = comments.map(c => Buffer.from(c, 'utf8')); const vc = Buffer.concat([Buffer.from([vendor.length, 0, 0, 0]), vendor, Buffer.from([cs.length, 0, 0, 0]), ...cs.map(c => Buffer.concat([Buffer.from([c.length & 255, c.length >> 8, 0, 0]), c]))]);
  const blocks = [blk(0, si, false), blk(4, vc, !pic)]; if (pic) { const mime = Buffer.from('image/jpeg'); const pb = Buffer.alloc(4 + 4 + mime.length + 4 + 16 + 4 + pic.length); let q = 0; pb.writeUInt32BE(3, q); q += 4; pb.writeUInt32BE(mime.length, q); q += 4; mime.copy(pb, q); q += mime.length; q += 4 + 16; pb.writeUInt32BE(pic.length, q); q += 4; pic.copy(pb, q); blocks.push(blk(6, pb, true)); }
  return Buffer.concat([Buffer.from('fLaC'), ...blocks, Buffer.alloc(5000, 7)]);
}
test('synthetic FLAC: Hi-Res STREAMINFO (24/96), Vorbis comments with diacritics, picture reference', async () => {
  const jpg = Buffer.from('JPEGBYTES'); const b = flacBuf({ comments: ['TITLE=Người Tình', 'artist=Thúy Hà', 'ALBUM=Vol.2', 'GENRE=Bolero', 'TRACKNUMBER=5/12', 'DATE=2020-05-01', 'DISCNUMBER=1'], pic: jpg });
  const r = memReader(b); const t = await readTags(r.read, r.size, 'x.flac');
  assert.deepEqual([t.sampleRate, t.bits, t.channels, t.durationSec], [96000, 24, 2, 10]); assert.deepEqual([t.title, t.artist, t.album, t.genre, t.track, t.disc, t.year], ['Người Tình', 'Thúy Hà', 'Vol.2', 'Bolero', 5, 1, 2020]);
  assert.equal(b.subarray(t.picture.start, t.picture.start + t.picture.length).toString(), 'JPEGBYTES'); assert.equal(t.picture.mime, 'image/jpeg'); assert.equal(t.tagError, undefined);
});
test('WAV: sample rate, bits, channels and duration from the header', async () => {
  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(2, 2); fmt.writeUInt32LE(96000, 4); fmt.writeUInt32LE(96000 * 2 * 3, 8); fmt.writeUInt16LE(6, 12); fmt.writeUInt16LE(24, 14);
  const ck = (id, b) => { const h = Buffer.alloc(8); h.write(id); h.writeUInt32LE(b.length, 4); return Buffer.concat([h, b]); }; const data = Buffer.alloc(96000 * 6 * 4);
  const body = Buffer.concat([Buffer.from('WAVE'), ck('fmt ', fmt), ck('LIST', Buffer.alloc(10)), ck('data', data)]); const h = Buffer.alloc(8); h.write('RIFF'); h.writeUInt32LE(body.length, 4); const b = Buffer.concat([h, body]);
  const r = memReader(b); const t = await readTags(r.read, r.size, 'a.wav'); assert.deepEqual([t.sampleRate, t.bits, t.channels, t.durationSec], [96000, 24, 2, 4]); assert.equal(t.title, 'a');
});
test('garbage, empty, truncated and unknown files never throw and fall back to the file name', async () => {
  for (const [name, buf] of [['x.flac', Buffer.from('fLaC\x00\x00\x00\x22')], ['x.mp3', Buffer.alloc(0)], ['x.mp3', Buffer.from('ID3\x03\x00\x00\x7f\x7f\x7f\x7f')], ['Bài hát.flac', Buffer.from('not audio at all')], ['x.wav', Buffer.from('RIFF')], ['song.m4a', Buffer.alloc(100)], ['noext', Buffer.alloc(10)]]) {
    const r = memReader(buf); const t = await readTags(r.read, r.size, name); assert.ok(typeof t.title === 'string' && t.title.length > 0, name);
  }
  const r = memReader(Buffer.from('not audio')); assert.equal((await readTags(r.read, r.size, 'Bài hát.flac')).title, 'Bài hát');
});
test('oversized ID3 tag is not read into memory', async () => {
  const h = Buffer.alloc(10); h.write('ID3'); h[3] = 3; const s = 20 * 1024 * 1024; h[6] = (s >> 21) & 127; h[7] = (s >> 14) & 127; h[8] = (s >> 7) & 127; h[9] = s & 127; let max = 0;
  const big = Buffer.concat([h, Buffer.alloc(30 * 1024 * 1024)]); await readTags(async (o, n) => { max = Math.max(max, n); return new Uint8Array(big.subarray(o, o + n)); }, big.length, 'big.mp3'); assert.ok(max <= 4096, 'largest single read ' + max);
});

function dsfBuf({ rate = 2822400, ch = 2, samples = 2822400n * 10n, title = 'Sometimes When We Touch', artist = 'Susan Wong' }) {
  const id3b = (() => { const fr = (id, body) => { const h = Buffer.alloc(10); h.write(id); h.writeUInt32BE(body.length, 4); return Buffer.concat([h, body]); }; const t = (s) => Buffer.concat([Buffer.from([3]), Buffer.from(s, 'utf8')]); const f = Buffer.concat([fr('TIT2', t(title)), fr('TPE1', t(artist)), fr('TRCK', t('1'))]); const h = Buffer.alloc(10); h.write('ID3'); h[3] = 3; h[6] = (f.length >> 21) & 127; h[7] = (f.length >> 14) & 127; h[8] = (f.length >> 7) & 127; h[9] = f.length & 127; return Buffer.concat([h, f]); })();
  const head = Buffer.alloc(92); head.write('DSD ', 0); head.writeUInt32LE(28, 4); const audio = Buffer.alloc(4096 * 2, 0x69); const total = 92 + audio.length + id3b.length; head.writeUInt32LE(total, 12); head.writeUInt32LE(92 + audio.length, 20);
  head.write('fmt ', 28); head.writeUInt32LE(52, 32); head.writeUInt32LE(1, 40); head.writeUInt32LE(0, 44); head.writeUInt32LE(2, 48); head.writeUInt32LE(ch, 52); head.writeUInt32LE(rate, 56); head.writeUInt32LE(1, 60); head.writeUInt32LE(Number(samples & 0xffffffffn), 64); head.writeUInt32LE(Number(samples >> 32n), 68); head.writeUInt32LE(4096, 72);
  return Buffer.concat([head, audio, id3b]);
}
test('DSF: DSD64 stream info, duration and ID3 at the metadata pointer', async () => {
  const b = dsfBuf({}); const r = memReader(b); const t = await readTags(r.read, r.size, '01 - Sometimes When We Touch.dsf');
  assert.deepEqual([t.format, t.sampleRate, t.bits, t.channels, t.durationSec, t.dsd], ['dsf', 2822400, 1, 2, 10, true]); assert.deepEqual([t.title, t.artist, t.track], ['Sometimes When We Touch', 'Susan Wong', 1]); assert.equal(t.bitrateKbps, 5645);
  const b2 = dsfBuf({ rate: 5644800, samples: 5644800n * 3n }); const r2 = memReader(b2); assert.equal((await readTags(r2.read, r2.size, 'x.dsf')).durationSec, 3);
});
test('DSF: truncated or wrong-magic files fall back to the file name without throwing', async () => {
  for (const buf of [Buffer.from('DSD '), Buffer.alloc(200), dsfBuf({}).subarray(0, 60)]) { const r = memReader(buf); const t = await readTags(r.read, r.size, 'Bài.dsf'); assert.equal(t.title, 'Bài'); }
});
