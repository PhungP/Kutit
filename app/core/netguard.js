// Redirect guard for the TV service's HTTP clients (WebDAV/DLNA proxy, cloud downloads). The service runs ON the TV, so a redirect to 127.0.0.1 / localhost / link-local would reach the
// service's own loopback control API (tokens, log) or a cloud-metadata address with the TV's own identity. LAN (RFC 1918) targets stay allowed: NAS boxes legitimately redirect there.
// Node 12 + browser safe (no ?. / ??). Pure functions.
(function () {
  const v4 = h => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h); return m ? m.slice(1).map(Number) : null; };
  const badV4 = a => !!a && (a[0] === 127 || a[0] === 0 || (a[0] === 169 && a[1] === 254));
  function blockedHost(host) {
    const h = String(host || '').toLowerCase().replace(/^\[/, '').replace(/\]$/, '').replace(/\.$/, '');
    if (!h) return true;
    if (h === 'localhost' || /\.localhost$/.test(h)) return true;
    if (badV4(v4(h))) return true;
    if (h.indexOf(':') >= 0) {                       // IPv6 literal (WHATWG URL already lower-cases and compresses it)
      if (h === '::' || h === '::1' || /^fe[89ab][0-9a-f]:/.test(h)) return true;
      const m = /^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(h);     // IPv4-mapped, dotted or hex form
      if (m) { if (m[1]) return badV4(v4(m[1])); const hi = parseInt(m[2], 16), lo = parseInt(m[3], 16); return badV4([hi >> 8, hi & 255, lo >> 8, lo & 255]); }
    }
    return false;
  }
  // '' = fine to follow; otherwise the reason it is refused
  function redirectBlocked(fromUrl, toUrl) {
    let f, t; try { f = new URL(fromUrl); t = new URL(toUrl); } catch (e) { return 'invalid'; }
    if (t.protocol !== 'http:' && t.protocol !== 'https:') return 'scheme';
    if (f.protocol === 'https:' && t.protocol === 'http:') return 'downgrade';
    if (blockedHost(t.hostname)) return 'local';
    return '';
  }
  const G = { redirectBlocked, blockedHost };
  if (typeof module !== 'undefined' && module.exports) module.exports = G; else (self.G2P = self.G2P || {}).netguard = G;
})();
