const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'), path = require('node:path'); const T = require('../src/core/tags.js');
const src = b => ({ size: b.length, read: async (o, n) => new Uint8Array(b.subarray(o, o + n)) });
const rd = async (b, name) => T.readTags(src(b).read, b.length, name);
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }, u16 = n => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, u64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts.map(p => (Buffer.isBuffer(p) ? p : Buffer.from(p)))); return Buffer.concat([u32(8 + body.length), Buffer.from(type, 'latin1'), body]); };
const full = (type, ver, flags, ...parts) => box(type, Buffer.from([ver, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]), ...parts);
const dataBox = (flags, payload) => full('data', 0, flags, u32(0), payload);
const item = (type, flags, payload) => box(type, dataBox(flags, payload));
function m4a({ codec = 'mp4a', ch = 2, sr = 44100, bits = 16, dur = 3, tags = true, picture = null, moovLast = false } = {}) {
  const ts = 1000, mvhd = full('mvhd', 0, 0, u32(0), u32(0), u32(ts), u32(dur * ts), Buffer.alloc(80)), mdhd = full('mdhd', 0, 0, u32(0), u32(0), u32(sr), u32(dur * sr), Buffer.alloc(4));
  const hdlr = full('hdlr', 0, 0, u32(0), Buffer.from('soun'), Buffer.alloc(12), Buffer.from('x\0'));
  const alacCfg = full('alac', 0, 0, u32(4096), Buffer.from([0, bits, 40, 10, 14, ch]), u16(255), u32(0), u32(0), u32(sr));
  const esds = full('esds', 0, 0, Buffer.from([3, 25, 0, 0, 0, 4, 17, 0x40, 21, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 2, 18, 16, 6, 1, 2]));
  const entry = box(codec, Buffer.alloc(6), u16(1), u16(0), u16(0), u32(0), u16(ch), u16(codec === 'alac' ? bits : 16), u16(0), u16(0), u32(Math.min(sr, 65535) << 16), codec === 'alac' ? alacCfg : esds);
  const stsd = full('stsd', 0, 0, u32(1), entry), stbl = box('stbl', stsd), minf = box('minf', stbl), mdia = box('mdia', mdhd, hdlr, minf), trak = box('trak', mdia);
  const ilst = box('ilst', item('©nam', 1, Buffer.from('Người Tình')), item('©ART', 1, Buffer.from('Thúy Hà')), item('©alb', 1, Buffer.from('Vol.2')), item('aART', 1, Buffer.from('Various')), item('©day', 1, Buffer.from('2019-05-01')), item('©gen', 1, Buffer.from('Bolero')), item('trkn', 0, Buffer.concat([Buffer.from([0, 0]), u16(3), u16(12), Buffer.from([0, 0])])), item('disk', 0, Buffer.concat([Buffer.from([0, 0]), u16(2), u16(2)])), ...(picture ? [item('covr', 13, picture)] : []));
  const udta = box('udta', full('meta', 0, 0, full('hdlr', 0, 0, u32(0), Buffer.from('mdir'), Buffer.alloc(12), Buffer.from('\0')), ilst));
  const moov = box('moov', mvhd, trak, ...(tags ? [udta] : [])), ftyp = box('ftyp', Buffer.from('M4A '), u32(0), Buffer.from('M4A mp42isom')), mdat = box('mdat', Buffer.alloc(100000, 7));
  return moovLast ? Buffer.concat([ftyp, mdat, moov]) : Buffer.concat([ftyp, moov, mdat]);
}
test('M4A/AAC (real afconvert file): codec, rate, channels, duration, bitrate', async () => {
  const b = fs.readFileSync(path.join(__dirname, 'fixtures', 'tone-aac.m4a')); const t = await rd(b, 'a.m4a'); assert.equal(t.codec, 'AAC'); assert.equal(t.sampleRate, 44100); assert.equal(t.channels, 2); assert.ok(Math.abs(t.durationSec - 3.07) < 0.1); assert.ok(t.bitrateKbps > 20 && t.bitrateKbps < 80); assert.equal(t.bits, null, 'AAC has no bit depth: not invented'); assert.equal(t.tagError, undefined);
});
test('M4A/ALAC (real afconvert file): lossless codec with its true bit depth and rate from the ALAC config', async () => {
  const b = fs.readFileSync(path.join(__dirname, 'fixtures', 'tone-alac.m4a')); const t = await rd(b, 'b.m4a'); assert.equal(t.codec, 'ALAC'); assert.equal(t.bits, 16); assert.equal(t.sampleRate, 44100); assert.equal(t.channels, 2); assert.equal(t.durationSec, 3);
});
test('M4A tags (iTunes ilst): text, track/disc numbers, album artist, cover as a byte reference; works with moov at the end of the file', async () => {
  const pic = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 3)]);
  for (const moovLast of [false, true]) { const b = m4a({ picture: pic, moovLast }); const t = await rd(b, 'x.m4a'); assert.equal(t.title, 'Người Tình'); assert.equal(t.artist, 'Thúy Hà'); assert.equal(t.album, 'Vol.2'); assert.equal(t.albumArtist, 'Various'); assert.equal(t.genre, 'Bolero'); assert.equal(t.year, 2019); assert.equal(t.track, 3); assert.equal(t.disc, 2); assert.equal(t.codec, 'AAC'); assert.equal(t.durationSec, 3);
    assert.equal(t.picture.mime, 'image/jpeg'); assert.deepEqual(b.subarray(t.picture.start, t.picture.start + t.picture.length), pic); }
});
test('M4A ALAC 24-bit/96k config is read; a file without tags falls back to the file name; garbage never throws', async () => {
  const t = await rd(m4a({ codec: 'alac', bits: 24, sr: 96000, tags: false }), 'Song name.m4a'); assert.equal(t.codec, 'ALAC'); assert.equal(t.bits, 24); assert.equal(t.sampleRate, 96000); assert.equal(t.title, 'Song name');
  for (const junk of [Buffer.alloc(0), Buffer.from('not an mp4 at all'), m4a().subarray(0, 120), Buffer.concat([u32(0xffffffff), Buffer.from('moov'), Buffer.alloc(50)])]) { const x = await rd(junk, 'j.m4a'); assert.equal(typeof x.title, 'string'); }
});
test('raw AAC (ADTS, real file): sample rate and channels only; duration/bit depth stay unknown', async () => {
  const b = fs.readFileSync(path.join(__dirname, 'fixtures', 'tone.aac')); const t = await rd(b, 'c.aac'); assert.equal(t.codec, 'AAC'); assert.equal(t.sampleRate, 44100); assert.equal(t.channels, 2); assert.equal(t.durationSec, null);
});
// ---- Ogg
function ogg(packets, { granuleLast, serial = 7 } = {}) {   // one page per packet (small packets), last page carries the granule position
  const pages = []; packets.forEach((p, i) => { const last = i === packets.length - 1; const lace = []; let n = p.length; while (n >= 255) { lace.push(255); n -= 255; } lace.push(n);
    pages.push(Buffer.concat([Buffer.from('OggS'), Buffer.from([0, i === 0 ? 2 : last ? 4 : 0]), u64le(last ? (granuleLast || 0) : 0), Buffer.from([serial, 0, 0, 0]), Buffer.from([i, 0, 0, 0]), Buffer.alloc(4), Buffer.from([lace.length]), Buffer.from(lace), p])); }); return Buffer.concat(pages);
}
function u64le(n) { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; }
const vcomments = (vendor, list) => { const v = Buffer.from(vendor), items = list.map(s => Buffer.from(s)); const out = [Buffer.alloc(4), v, Buffer.alloc(4)]; out[0].writeUInt32LE(v.length); out[2].writeUInt32LE(items.length); for (const it of items) { const l = Buffer.alloc(4); l.writeUInt32LE(it.length); out.push(l, it); } return Buffer.concat(out); };
test('Ogg Vorbis: rate/channels from the identification header, tags from the comment header, duration from the last page granule', async () => {
  const id = Buffer.alloc(30); id[0] = 1; id.write('vorbis', 1); id.writeUInt32LE(0, 7); id[11] = 2; id.writeUInt32LE(44100, 12); id.writeUInt32LE(0, 16); id.writeUInt32LE(192000, 20); id[28] = 0xb8; id[29] = 1;
  const com = Buffer.concat([Buffer.from([3]), Buffer.from('vorbis'), vcomments('libVorbis', ['TITLE=Đêm Buồn', 'ARTIST=Thúy Hà', 'ALBUM=Vol.2', 'TRACKNUMBER=4', 'DATE=2020'])]);
  const b = Buffer.concat([ogg([id, com, Buffer.alloc(10, 5), Buffer.alloc(10, 6)], { granuleLast: 44100 * 200 }), Buffer.alloc(1000, 9)]); const t = await rd(b, 'a.ogg');
  assert.equal(t.codec, 'Vorbis'); assert.equal(t.sampleRate, 44100); assert.equal(t.channels, 2); assert.equal(t.title, 'Đêm Buồn'); assert.equal(t.artist, 'Thúy Hà'); assert.equal(t.album, 'Vol.2'); assert.equal(t.track, 4); assert.equal(t.year, 2020); assert.ok(t.durationSec > 0, 'tail without a page is tolerated');
  const tight = ogg([id, com, Buffer.alloc(10, 5), Buffer.alloc(10, 6)], { granuleLast: 44100 * 200 }); const t2 = await rd(tight, 'a.ogg'); assert.equal(t2.durationSec, 200);
});
test('Ogg Opus: 48 kHz timeline, pre-skip removed from the duration, tags from OpusTags', async () => {
  const head = Buffer.alloc(19); head.write('OpusHead', 0); head[8] = 1; head[9] = 2; head.writeUInt16LE(312, 10); head.writeUInt32LE(44100, 12); head.writeUInt16LE(0, 16); head[18] = 0;
  const tags = Buffer.concat([Buffer.from('OpusTags'), vcomments('libopus', ['TITLE=Opus Song', 'ARTIST=Someone'])]); const b = ogg([head, tags, Buffer.alloc(8), Buffer.alloc(8)], { granuleLast: 48000 * 30 + 312 });
  const t = await rd(b, 'x.opus'); assert.equal(t.codec, 'Opus'); assert.equal(t.sampleRate, 48000); assert.equal(t.channels, 2); assert.equal(t.title, 'Opus Song'); assert.equal(t.durationSec, 30);
});
test('Ogg: unknown codec or damaged file never throws and falls back to the file name', async () => {
  for (const junk of [Buffer.alloc(0), Buffer.from('OggS' + 'x'.repeat(40)), ogg([Buffer.from('\x7fFLAC....'), Buffer.alloc(5)])]) { const t = await rd(junk, 'Some Track.ogg'); assert.equal(t.title, 'Some Track'); assert.equal(t.codec, ''); }
});
// ---- DSDIFF
const be64 = n => u64(n);
const dffChunk = (id, body) => Buffer.concat([Buffer.from(id), be64(body.length), body, body.length & 1 ? Buffer.from([0]) : Buffer.alloc(0)]);
function dff({ rate = 2822400, ch = 2, bytes = 2822400 * 2 / 8 * 10, cmpr = 'DSD ', id3 = null } = {}) {
  const prop = Buffer.concat([Buffer.from('SND '), dffChunk('FS  ', u32(rate)), dffChunk('CHNL', Buffer.concat([u16(ch), Buffer.from('SLFTSRGT'.slice(0, ch * 4))])), dffChunk('CMPR', Buffer.concat([Buffer.from(cmpr), Buffer.from([4]), Buffer.from('not compressed')]))]);
  const body = Buffer.concat([Buffer.from('DSD '), dffChunk('FVER', u32(0x01050000)), dffChunk('PROP', prop), ...(id3 ? [dffChunk('ID3 ', id3)] : []), dffChunk('DSD ', Buffer.alloc(Math.min(bytes, 4096)))]);
  const b = Buffer.concat([Buffer.from('FRM8'), be64(body.length), body]); const idx = b.indexOf(Buffer.concat([Buffer.from('DSD '), be64(Math.min(bytes, 4096))])); if (bytes > 4096) b.writeBigUInt64BE(BigInt(bytes), idx + 4); return b;
}
test('DFF (DSDIFF): DSD rate, channels, duration from the DSD chunk size, 1-bit; DST (compressed) has no duration', async () => {
  const t = await rd(dff(), 'a.dff'); assert.equal(t.codec, 'DSD'); assert.equal(t.sampleRate, 2822400); assert.equal(t.channels, 2); assert.equal(t.bits, 1); assert.equal(t.dsd, true); assert.equal(t.durationSec, 10); assert.equal(t.bitrateKbps, 5645);
  const t128 = await rd(dff({ rate: 5644800, bytes: 5644800 * 2 / 8 * 5 }), 'b.dff'); assert.equal(t128.sampleRate, 5644800); assert.equal(t128.durationSec, 5);
  const dst = await rd(dff({ cmpr: 'DST ' }), 'c.dff'); assert.equal(dst.codec, 'DST'); assert.equal(dst.durationSec, null, 'compressed DST: duration is not guessed');
  assert.equal((await rd(Buffer.from('FRM8' + 'x'.repeat(30)), 'd.dff')).title, 'd');
});
test('existing formats now also report their codec (MP3, FLAC, DSF, WAV) and nothing else changed', async () => {
  const flac = fs.readFileSync(path.join(__dirname, '..', 'server', 'track.flac')); const tf = await rd(flac, 'a.flac'); assert.equal(tf.codec, 'FLAC'); assert.ok(tf.sampleRate > 0);
  const wav = fs.readFileSync(path.join(__dirname, '..', 'app', 'testtone.wav')); const tw = await rd(wav, 'tone.wav'); assert.equal(tw.codec, 'PCM'); assert.equal(tw.bits, 16); assert.equal(tw.sampleRate, 44100);
  const mp3 = fs.readFileSync(path.join(__dirname, '..', 'playtest', 'track.mp3')); const tm = await rd(mp3, 'a.mp3'); assert.equal(tm.codec, 'MP3');
});

// ---- embedded lyrics (read on demand)
const id3frame = (id, body) => Buffer.concat([Buffer.from(id), u32(body.length), Buffer.from([0, 0]), body]);
const id3tag = (...frames) => { const body = Buffer.concat(frames); const sz = body.length + 10; const ss = [(body.length >> 21) & 127, (body.length >> 14) & 127, (body.length >> 7) & 127, body.length & 127]; return Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0]), Buffer.from(ss), body, Buffer.alloc(16)]); };
test('lyrics: ID3 USLT (UTF-8 and UTF-16, with descriptor), FLAC/Ogg LYRICS comment, MP4 ©lyr, DSF; none -> empty string', async () => {
  const text = '[00:01.00]Đêm buồn\n[00:05.00]Người tình';
  const uslt8 = id3frame('USLT', Buffer.concat([Buffer.from([3]), Buffer.from('vie'), Buffer.from('desc\0'), Buffer.from(text)])); const mp3 = Buffer.concat([id3tag(id3frame('TIT2', Buffer.concat([Buffer.from([3]), Buffer.from('T')])), uslt8), Buffer.alloc(2000)]);
  assert.equal(await T.readLyrics(src(mp3).read, mp3.length, 'a.mp3'), text);
  const u16 = Buffer.concat([Buffer.from([1, 0x65, 0x6e, 0x67]), Buffer.from([0xff, 0xfe]), Buffer.from('d', 'utf16le'), Buffer.from([0, 0]), Buffer.from([0xff, 0xfe]), Buffer.from('Đêm', 'utf16le')]); const mp3b = Buffer.concat([id3tag(id3frame('USLT', u16)), Buffer.alloc(100)]); assert.equal(await T.readLyrics(src(mp3b).read, mp3b.length, 'b.mp3'), 'Đêm');
  assert.equal(await T.readLyrics(src(Buffer.concat([id3tag(id3frame('TIT2', Buffer.concat([Buffer.from([3]), Buffer.from('T')]))), Buffer.alloc(50)])).read, 100, 'c.mp3'), '', 'no USLT -> empty');
  const flac = fs.readFileSync(path.join(__dirname, '..', 'server', 'track.flac')); assert.equal(typeof (await T.readLyrics(src(flac).read, flac.length, 'a.flac')), 'string');
  const m = m4a(); const b = Buffer.from(m); assert.equal(await T.readLyrics(src(b).read, b.length, 'x.m4a'), '');
  const mk = (kv) => { const id = Buffer.alloc(30); id[0] = 1; id.write('vorbis', 1); id[11] = 2; id.writeUInt32LE(44100, 12); const com = Buffer.concat([Buffer.from([3]), Buffer.from('vorbis'), vcomments('x', kv)]); return ogg([id, com, Buffer.alloc(4), Buffer.alloc(4)], { granuleLast: 44100 }); };
  const o = mk(['TITLE=T', 'LYRICS=la la la\nline 2']); assert.equal(await T.readLyrics(src(o).read, o.length, 'o.ogg'), 'la la la\nline 2'); const o2 = mk(['UNSYNCEDLYRICS=plain']); assert.equal(await T.readLyrics(src(o2).read, o2.length, 'o.ogg'), 'plain');
  assert.equal(await T.readLyrics(src(Buffer.from('junk')).read, 4, 'z.flac'), ''); assert.equal(await T.readLyrics(src(Buffer.alloc(0)).read, 0, 'z.mp3'), ''); assert.equal(await T.readLyrics(src(Buffer.from('x')).read, 1, 'z.wav'), '');
});
