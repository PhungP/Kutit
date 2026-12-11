// Spectrum analysis of decoded audio (mono samples): averaged power spectrum + the frequency where the content stops ("cut-off"), used to judge the real quality of a track.
// Lossy encoders low-pass the sound (MP3 128k ~16 kHz, 192k ~19 kHz); a "lossless" file that stops at 16 kHz was probably made from a lossy source; a 96 kHz file that stops at 22 kHz is an up-sampled CD.
// Pure logic (Node 12 and Chromium 85): no DOM, no decoding; the caller supplies Float32Array samples and the sample rate.
(function () {
  const N = 4096, BANDS = 160;
  const HANN = (() => { const w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)); return w; })();
  const WSUM = HANN.reduce((a, b) => a + b, 0);
  // in-place radix-2 FFT (re, im: Float64Array of length N)
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
      for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < half; k++) { const a = i + k, b = a + half, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
    }
  }
  const pct = (arr, p) => { const s = Array.from(arr).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))]; };
  // samples: Float32Array (mono). -> {ok:false, reason} or {ok:true, sr, nyquist, step (Hz per band), bands:[dBFS x BANDS], cutoffHz, signalDb, floorDb, windows, verdict}
  function analyze(samples, sr, opt) {
    opt = opt || {}; const maxWin = opt.windows || 48;
    if (!samples || samples.length < N * 4 || !(sr >= 8000)) return { ok: false, reason: 'short' };
    // windows spread over the whole decoded part, skipping near-silent ones
    const span = samples.length - N, cand = []; const total = Math.min(maxWin * 3, Math.floor(span / N)); for (let i = 0; i < total; i++) cand.push(Math.floor((span * (i + 0.5)) / total));
    const acc = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); let used = 0;
    for (const pos of cand) {
      if (used >= maxWin) break; let e = 0; for (let i = 0; i < N; i++) { const v = samples[pos + i]; e += v * v; } if (Math.sqrt(e / N) < 0.002) continue;          // below about -54 dBFS: pause between songs/silence
      for (let i = 0; i < N; i++) { re[i] = samples[pos + i] * HANN[i]; im[i] = 0; } fft(re, im);
      for (let k = 0; k < N / 2; k++) acc[k] += re[k] * re[k] + im[k] * im[k]; used++;
    }
    if (used < 3) return { ok: false, reason: 'silent' };
    const nyq = sr / 2, per = N / 2 / BANDS, bands = new Array(BANDS); const norm = (WSUM / 2) * (WSUM / 2) * used;
    for (let b = 0; b < BANDS; b++) { let p = 0, n = 0; for (let k = Math.floor(b * per); k < Math.floor((b + 1) * per) && k < N / 2; k++) { p += acc[k]; n++; } bands[b] = 10 * Math.log10(Math.max(p / Math.max(1, n) / norm, 1e-14)); }
    const step = nyq / BANDS, at = hz => Math.min(BANDS - 1, Math.max(0, Math.round(hz / step)));
    // reference level: the loud part of the music (100 Hz - 4 kHz); floor: the quietest 5 % of the upper half of the spectrum
    let sig = 0, sn = 0; for (let b = at(100); b <= at(4000); b++) { sig += bands[b]; sn++; } sig /= Math.max(1, sn);
    const floor = pct(bands.slice(at(nyq * 0.5)), 0.05), range = sig - floor;
    let cutoff = nyq; const conclusive = sig > -80;                                  // a flat spectrum up to Nyquist (range < 25 dB) means no low-pass: the cut-off is the Nyquist limit
    if (conclusive && range >= 25) { const thr = floor + Math.max(10, range * 0.15); cutoff = 0; for (let b = BANDS - 1; b >= 3; b--) { if ((bands[b] + bands[b - 1] + bands[b - 2] + bands[b - 3]) / 4 > thr) { cutoff = (b + 1) * step; break; } } if (cutoff >= nyq * 0.96) cutoff = nyq; }
    return { ok: true, sr, nyquist: nyq, step, bands, cutoffHz: Math.round(cutoff), signalDb: Math.round(sig), floorDb: Math.round(floor), windows: used, conclusive };
  }
  // Spek-style spectrogram: `cols` time slices spread over the samples, `rows` frequency rows (row 0 = 0 Hz), 0..255 = -120..0 dBFS (strongest bin of each row).
  const WINS = {};
  const hann = n => WINS[n] || (WINS[n] = (() => { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)); return w; })());
  function spectrogram(samples, sr, opt) {
    opt = opt || {}; const n = opt.n || 2048, cols = opt.cols || 480, rows = opt.rows || 256; if (!samples || samples.length < n * 2 || !(sr >= 8000)) return null;
    const w = hann(n); let ws = 0; for (let i = 0; i < n; i++) ws += w[i]; const k2 = (ws / 2) * (ws / 2), re = new Float64Array(n), im = new Float64Array(n), data = new Uint8Array(cols * rows), hop = (samples.length - n) / Math.max(1, cols - 1), half = n / 2;
    for (let c = 0; c < cols; c++) {
      const pos = Math.floor(c * hop); for (let i = 0; i < n; i++) { re[i] = samples[pos + i] * w[i]; im[i] = 0; } fft(re, im);
      for (let r = 0; r < rows; r++) { let m = 0; const k0 = Math.floor((r * half) / rows), k1 = Math.max(k0 + 1, Math.floor(((r + 1) * half) / rows)); for (let k = k0; k < k1; k++) { const p = re[k] * re[k] + im[k] * im[k]; if (p > m) m = p; }
        const db = 10 * Math.log10(Math.max(m / k2, 1e-14)); data[c * rows + r] = Math.max(0, Math.min(255, Math.round(((db + 120) / 120) * 255))); }
    }
    return { cols, rows, data, nyquist: sr / 2, secs: samples.length / sr, minDb: -120, maxDb: 0 };
  }
  // r: result of analyze(); t: {fmt, sr, kbps}. -> {level:'good'|'fair'|'low'|'poor'|'unknown', lossless, fake, upsampled}
  // good: content reaches ~20 kHz or the Nyquist limit; fair: 18-20 kHz (good lossy / old master); low: 15-18 kHz (typical 128-160 kbps MP3, or lossy converted to lossless); poor: below 15 kHz.
  const LOSSLESS = ['flac', 'wav', 'aiff', 'aif', 'alac', 'ape', 'wv'];
  function judge(r, t) {
    t = t || {}; if (!r || !r.ok || !r.conclusive) return { level: 'unknown', lossless: false, fake: false, upsampled: false };
    const c = r.cutoffHz, lossless = LOSSLESS.indexOf(String(t.fmt || '').toLowerCase()) >= 0 || (String(t.fmt).toLowerCase() === 'm4a' && String(t.codec || '').toLowerCase() === 'alac');
    const full = c >= r.nyquist * 0.96 || c >= 19500; const level = full ? 'good' : c >= 18000 ? 'fair' : c >= 15000 ? 'low' : 'poor';
    return { level, lossless, fake: lossless && c < 18000, upsampled: lossless && r.sr > 48000 && c < 23000 && c < r.nyquist * 0.5 + 1 };
  }
  const S = { analyze, spectrogram, judge, fft, N, BANDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else (self.G2P = self.G2P || {}).spectrum = S;
})();
