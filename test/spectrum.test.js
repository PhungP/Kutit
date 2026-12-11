const test = require('node:test'), assert = require('node:assert/strict'); const S = require('../src/core/spectrum.js');
// music-like test signal: many sinusoids (random phase) from 80 Hz up to `top`, spectrum falling gently, then silence in the pauses
function sig(sr, secs, top, seed) { let r = seed || 7; const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296; const n = Math.floor(sr * secs), out = new Float32Array(n), parts = [];
  for (let f = 80; f < top; f += 97) parts.push([2 * Math.PI * f / sr, rnd() * 6.28, 0.05 / Math.sqrt(1 + f / 2000)]); for (const [w, ph, a] of parts) for (let i = 0; i < n; i++) out[i] += a * Math.sin(w * i + ph); return out; }
test('fft: a pure tone lands in the right bin', () => { const re = new Float64Array(S.N), im = new Float64Array(S.N); for (let i = 0; i < S.N; i++) re[i] = Math.sin((2 * Math.PI * 100 * i) / S.N); S.fft(re, im); let k = 0; for (let i = 1; i < S.N / 2; i++) if (re[i] ** 2 + im[i] ** 2 > re[k] ** 2 + im[k] ** 2) k = i; assert.equal(k, 100); });
test('analyze: finds the low-pass cut-off of a 16 kHz and a 19 kHz source, and a full-band one', () => {
  const a = S.analyze(sig(44100, 3, 16000), 44100); assert.ok(a.ok && a.conclusive); assert.ok(Math.abs(a.cutoffHz - 16000) < 900, 'cutoff ' + a.cutoffHz);
  const b = S.analyze(sig(44100, 3, 19000), 44100); assert.ok(Math.abs(b.cutoffHz - 19000) < 900, 'cutoff ' + b.cutoffHz);
  const c = S.analyze(sig(44100, 3, 21800), 44100); assert.ok(c.cutoffHz >= 20500, 'cutoff ' + c.cutoffHz); assert.equal(a.bands.length, S.BANDS);
});
test('analyze: silence / too short / bad rate are inconclusive, not crashes', () => { assert.equal(S.analyze(new Float32Array(100000), 44100).reason, 'silent'); assert.equal(S.analyze(new Float32Array(10), 44100).reason, 'short'); assert.equal(S.analyze(sig(44100, 1, 5000), 4000).ok, false); });
test('judge: lossless that stops at 16 kHz is flagged fake; lossy 128k is "low" but not fake; full band is good; 96 kHz file ending at 22 kHz is up-sampled', () => {
  const r16 = S.analyze(sig(44100, 3, 16000), 44100), r21 = S.analyze(sig(44100, 3, 21800), 44100);
  assert.deepEqual([S.judge(r16, { fmt: 'flac' }).level, S.judge(r16, { fmt: 'flac' }).fake, S.judge(r16, { fmt: 'mp3' }).fake, S.judge(r16, { fmt: 'mp3' }).level], ['low', true, false, 'low']); assert.equal(S.judge(r21, { fmt: 'flac' }).level, 'good'); assert.equal(S.judge(r21, { fmt: 'flac' }).fake, false);
  const hi = S.analyze(sig(96000, 3, 21800, 3), 96000); assert.equal(S.judge(hi, { fmt: 'flac' }).upsampled, true); assert.equal(S.judge(null, {}).level, 'unknown');
});
test('spectrogram: a 5 kHz tone sits in the matching row in every column; short input is null', () => {
  const sr = 44100, n = sr * 2, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * 5000 * i) / sr); const g = S.spectrogram(x, sr, { cols: 40, rows: 128 });
  assert.deepEqual([g.cols, g.rows, g.data.length], [40, 128, 5120]); const want = Math.round((5000 / (sr / 2)) * 128); for (const c of [0, 20, 39]) { let best = 0; for (let r = 1; r < 128; r++) if (g.data[c * 128 + r] > g.data[c * 128 + best]) best = r; assert.ok(Math.abs(best - want) <= 2, 'row ' + best + ' vs ' + want); assert.ok(g.data[c * 128 + best] > 200); }
  assert.equal(S.spectrogram(new Float32Array(100), sr), null);
});
