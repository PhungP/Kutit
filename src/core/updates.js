// Update checking (GitHub Releases), version comparison and a dependency-free SHA-256 for verifying a downloaded package.
// A Tizen web app cannot install a .wgt by itself: the result is a verified download plus install instructions, never an automatic install.
(function () {
  // "v1.2.3", "1.2", "1.2.3-rc1" -> [1,2,3] + pre-release flag (a pre-release is older than the same release)
  function parseVersion(s) { const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:\.(\d+))?([-+][0-9A-Za-z.-]*)?/.exec(String(s || '')); if (!m) return null; return { n: [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0), Number(m[4] || 0)], pre: !!(m[5] && m[5][0] === '-') }; }
  function compareVersions(a, b) { const x = parseVersion(a), y = parseVersion(b); if (!x || !y) return 0; for (let i = 0; i < 4; i++) if (x.n[i] !== y.n[i]) return x.n[i] > y.n[i] ? 1 : -1; return x.pre === y.pre ? 0 : x.pre ? -1 : 1; }
  const SHA = /\b([a-f0-9]{64})\b/i;
  // GitHub "latest release" JSON -> {version, name, notes, pageUrl, asset:{name,url,size}|null, sha256|null}
  function parseRelease(j) {
    if (!j || typeof j !== 'object' || !j.tag_name) throw new Error('bản phát hành không hợp lệ');
    const assets = Array.isArray(j.assets) ? j.assets : [], wgt = assets.find(a => /\.wgt$/i.test(a.name || '')) || assets.find(a => /\.zip$/i.test(a.name || '')),   /* releases carry a signed .wgt or (since 2.1.0) an unsigned .zip */ hashAsset = assets.find(a => /\.sha-?256(sum)?$/i.test(a.name || '') || /sha-?256/i.test(a.name || ''));
    const body = String(j.body || ''), line = body.split('\n').find(l => /sha-?256/i.test(l) && SHA.test(l)), fromBody = line ? SHA.exec(line)[1].toLowerCase() : null;
    return { version: String(j.tag_name).replace(/^[^\d]*/, ''), name: String(j.name || j.tag_name), notes: body.slice(0, 1500), pageUrl: String(j.html_url || ''), draft: !!j.draft, prerelease: !!j.prerelease,
      asset: wgt ? { name: String(wgt.name), url: String(wgt.browser_download_url || ''), size: Number(wgt.size) || 0 } : null, hashAsset: hashAsset && hashAsset.browser_download_url ? { name: String(hashAsset.name), url: String(hashAsset.browser_download_url) } : null, sha256: fromBody };
  }
  async function checkLatest({ repo, current, fetchJson }) {
    if (!/^[A-Za-z0-9_.-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(String(repo || ''))) return { ok: false, error: 'Chưa cấu hình kho cập nhật (dạng chủ-sở-hữu/tên-kho).' };
    let r; try { r = await fetchJson('https://api.github.com/repos/' + repo + '/releases/latest'); } catch (e) { return { ok: false, error: 'Không kết nối được tới GitHub: ' + String(e && e.message || e) }; }
    if (r.status === 404) return { ok: false, error: 'Không tìm thấy bản phát hành nào ở ' + repo + ' (kho riêng tư hoặc chưa có bản phát hành).' };
    if (r.status === 403 || r.status === 429) return { ok: false, error: 'GitHub từ chối vì quá nhiều yêu cầu; thử lại sau.' };
    if (r.status !== 200) return { ok: false, error: 'GitHub trả về HTTP ' + r.status };
    let rel; try { rel = parseRelease(r.json); } catch (e) { return { ok: false, error: e.message }; }
    return { ok: true, current, latest: rel.version, newer: compareVersions(rel.version, current) > 0, release: rel };
  }
  // ---- SHA-256 (FIPS 180-4), bytes in, lowercase hex out
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes), len = data.length, padded = new Uint8Array(((len + 9 + 63) >> 6) << 6); padded.set(data); padded[len] = 0x80;
    const dv = new DataView(padded.buffer); dv.setUint32(padded.length - 8, Math.floor((len * 8) / 4294967296)); dv.setUint32(padded.length - 4, (len * 8) >>> 0);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64), rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < padded.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4); for (let i = 16; i < 64; i++) { const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0; }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) { const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[i] + w[i]) >>> 0, S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) >>> 0; h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0; }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H, x => x.toString(16).padStart(8, '0')).join('');
  }
  // download the package (bytes) and compare its SHA-256 with the published one. fetchBytes(url) -> Uint8Array
  async function verifyDownload({ asset, expected, fetchBytes, maxBytes = 30 * 1024 * 1024 }) {
    if (!asset || !asset.url) return { ok: false, error: 'Bản phát hành không có tệp .wgt.' };
    if (asset.size && asset.size > maxBytes) return { ok: false, error: 'Tệp quá lớn (' + asset.size + ' byte).' };
    let bytes; try { bytes = await fetchBytes(asset.url); } catch (e) { return { ok: false, error: 'Tải không được: ' + String(e && e.message || e) }; }
    if (!bytes || bytes.length === 0) return { ok: false, error: 'Tệp tải về rỗng.' }; if (bytes.length > maxBytes) return { ok: false, error: 'Tệp tải về quá lớn.' };
    const sha = sha256(bytes), exp = expected ? String(expected).toLowerCase() : null;
    return { ok: true, size: bytes.length, sha256: sha, expected: exp, match: exp ? exp === sha : null };
  }
  // Automatic check (at most once per ttlMs; a failed check is retried in an hour). state = what was stored last time {at, version, pageUrl, notified}.
  // -> { state (to store), notify: version to tell the user about once (or null), update: {version, pageUrl} while a newer version exists (or null), checked: a request was made }
  async function autoCheck({ state, now, ttlMs = 86400000, enabled, repo, current, fetchJson, force }) {
    let st = state && typeof state === 'object' ? state : {};
    if (!enabled && !force) return { state: st, notify: null, update: null, checked: false };
    const fresh = !force && st.at && now - st.at >= 0 && now - st.at < ttlMs; let checked = false;
    if (!fresh) { checked = true; const r = await checkLatest({ repo, current, fetchJson });
      if (!r.ok) return { state: Object.assign({}, st, { at: now - ttlMs + 3600000, error: r.error }), notify: null, update: null, checked };
      st = { at: now, version: r.latest, pageUrl: r.release.pageUrl, notified: st.notified || '' }; }
    const newer = !!st.version && compareVersions(st.version, current) > 0, notify = newer && st.notified !== st.version ? st.version : null; if (notify) st = Object.assign({}, st, { notified: st.version });
    return { state: st, notify, update: newer ? { version: st.version, pageUrl: st.pageUrl || '' } : null, checked };
  }
  const U = { autoCheck, compareVersions, parseVersion, parseRelease, checkLatest, sha256, verifyDownload };
  if (typeof module !== 'undefined' && module.exports) module.exports = U; else (self.G2P = self.G2P || {}).updates = U;
})();
