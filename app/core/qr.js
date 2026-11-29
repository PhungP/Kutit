// QR Code generator (ISO/IEC 18004), byte mode, versions 1-10, error correction L or M. Dependency-free; returns a boolean matrix (true = dark module).
// Verified against a real decoder in test/qr.test.js (macOS Core Image) when available, and against the standard's capacity tables always.
(function () {
  const ECC_PER_BLOCK = { L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18], M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26] };
  const NUM_BLOCKS = { L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4], M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5] };
  const RAW_CODEWORDS = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
  const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const FMT_BITS = { L: 1, M: 0 };
  const dataCodewords = (v, ecc) => RAW_CODEWORDS[v - 1] - ECC_PER_BLOCK[ecc][v - 1] * NUM_BLOCKS[ecc][v - 1];
  const capacityBytes = (v, ecc) => Math.floor((dataCodewords(v, ecc) * 8 - 4 - (v <= 9 ? 8 : 16)) / 8);
  // ---- Reed-Solomon over GF(256), x^8+x^4+x^3+x^2+1
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256); { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
  const gmul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
  function rsGenerator(deg) { let g = [1]; for (let i = 0; i < deg; i++) { const next = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= gmul(g[j], EXP[i]); } g = next; } return g; }   // highest degree first
  function rsRemainder(data, deg) { const g = rsGenerator(deg), res = new Array(deg).fill(0); for (const b of data) { const f = b ^ res.shift(); res.push(0); if (f !== 0) for (let i = 0; i < deg; i++) res[i] ^= gmul(g[i + 1], f); } return res; }
  function utf8(str) { return Array.from(new TextEncoder().encode(str)); }
  function encode(text, ecc = 'M') {
    if (!FMT_BITS.hasOwnProperty(ecc)) throw new Error('qr: ecc must be L or M'); const bytes = typeof text === 'string' ? utf8(text) : Array.from(text);
    let v = 1; while (v <= 10 && capacityBytes(v, ecc) < bytes.length) v++; if (v > 10) throw new Error('qr: text too long (' + bytes.length + ' bytes; max ' + capacityBytes(10, ecc) + ')');
    // bit stream: mode 0100, char count, data, terminator, padding
    const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v <= 9 ? 8 : 16); for (const b of bytes) put(b, 8); const cap = dataCodewords(v, ecc) * 8; put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0); for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
    // split into blocks, add RS codewords, interleave
    const nb = NUM_BLOCKS[ecc][v - 1], eccLen = ECC_PER_BLOCK[ecc][v - 1], raw = RAW_CODEWORDS[v - 1], numShort = nb - (raw % nb), shortLen = Math.floor(raw / nb); const blocks = []; let k = 0;
    for (let i = 0; i < nb; i++) { const dl = shortLen - eccLen + (i < numShort ? 0 : 1); const d = data.slice(k, k + dl); k += dl; blocks.push({ d, e: rsRemainder(d, eccLen) }); }
    const out = []; for (let i = 0; i < shortLen - eccLen + 1; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]); for (let i = 0; i < eccLen; i++) for (const b of blocks) out.push(b.e[i]);
    return matrix(v, ecc, out);
  }
  function matrix(v, ecc, codewords) {
    const n = v * 4 + 17, M = Array.from({ length: n }, () => new Array(n).fill(false)), F = Array.from({ length: n }, () => new Array(n).fill(false));   // F: function module (not data)
    const setF = (x, y, dark) => { if (x < 0 || y < 0 || x >= n || y >= n) return; M[y][x] = dark; F[y][x] = true; };
    for (let i = 0; i < n; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }                                   // timing
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); setF(cx + dx, cy + dy, d !== 2 && d !== 4); } };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    const pos = ALIGN[v - 1]; for (let i = 0; i < pos.length; i++) for (let j = 0; j < pos.length; j++) { if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
    const drawFormat = (mask) => { const d = (FMT_BITS[ecc] << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const bitsF = ((d << 10) | r) ^ 0x5412; const bit = i => ((bitsF >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(i)); setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8)); for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setF(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) setF(8, n - 15 + i, bit(i)); setF(8, n - 8, true); };
    drawFormat(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const bitsV = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3), b = Math.floor(i / 3), dark = ((bitsV >>> i) & 1) !== 0; setF(a, b, dark); setF(b, a, dark); } }
    // data placement (zigzag from the bottom-right)
    let idx = 0; for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert; if (!F[y][x] && idx < codewords.length * 8) { M[y][x] = ((codewords[idx >>> 3] >>> (7 - (idx & 7))) & 1) !== 0; idx++; } } }
    const maskFn = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
    const apply = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && maskFn[m](x, y)) M[y][x] = !M[y][x]; };
    let best = 0, bestScore = Infinity; for (let m = 0; m < 8; m++) { apply(m); drawFormat(m); const s = penalty(M, n); if (s < bestScore) { bestScore = s; best = m; } apply(m); }
    apply(best); drawFormat(best); return { version: v, size: n, ecc, mask: best, modules: M };
  }
  function penalty(M, n) {
    let p = 0; const run = (get) => { for (let a = 0; a < n; a++) { let same = 1; for (let b = 1; b < n; b++) { if (get(a, b) === get(a, b - 1)) { same++; if (same === 5) p += 3; else if (same > 5) p++; } else same = 1; } } };
    run((a, b) => M[a][b]); run((a, b) => M[b][a]);
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
    const pat = [true, false, true, true, true, false, true, false, false, false, false], pat2 = pat.slice().reverse(); const find = (get) => { for (let a = 0; a < n; a++) for (let b = 0; b + 11 <= n; b++) { let m1 = true, m2 = true; for (let k = 0; k < 11; k++) { if (get(a, b + k) !== pat[k]) m1 = false; if (get(a, b + k) !== pat2[k]) m2 = false; } if (m1 || m2) p += 40; } };
    find((a, b) => M[a][b]); find((a, b) => M[b][a]);
    let dark = 0; for (const r of M) for (const c of r) if (c) dark++; p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10; return p;
  }
  const Q = { encode, capacityBytes, dataCodewords, MAX_VERSION: 10 };
  if (typeof module !== 'undefined' && module.exports) module.exports = Q; else (self.G2P = self.G2P || {}).qr = Q;
})();
