// WebDAV source: PROPFIND listing + ranged reads, exposed as the fs adapter the library scanner already uses (list/open).
// Transport is injected: io.text({url,method,headers,body}) -> {status, body:string}; io.bytes({url,headers}) -> {status, headers:{}, bytes:Uint8Array}.
(function () {
  const dep = n => (typeof require === 'function' ? require('./' + n) : self.G2P[n]);
  const xml = dep('xml');
  const b64 = s => (typeof Buffer !== 'undefined' ? Buffer.from(s, 'utf8').toString('base64') : btoa(unescape(encodeURIComponent(s))));
  const basicAuth = (u, p) => (u ? 'Basic ' + b64(u + ':' + (p || '')) : '');
  const encPath = p => String(p || '').split('/').filter(s => s !== '').map(encodeURIComponent).join('/');
  const joinUrl = (base, rel) => { const b = String(base).replace(/\/+$/, ''), e = encPath(rel); return e ? b + '/' + e : b + '/'; };
  const PROPFIND = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/></d:prop></d:propfind>';
  const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  const lastSeg = h => { const p = String(h).replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/\/+$/, ''); return dec(p.slice(p.lastIndexOf('/') + 1)); };
  // multistatus -> [{name, isDir, size, mtime, href}] excluding the collection itself (the first/self entry)
  function parseMultistatus(src, selfUrl) {
    const root = xml.parse(src), out = [], selfPath = dec(String(selfUrl || '').replace(/^[a-z]+:\/\/[^/]+/i, '')).replace(/\/+$/, '');
    for (const r of xml.walk(root, 'response')) {
      const href = xml.text(r, 'href'); if (!href) continue; const hp = dec(href.replace(/^[a-z]+:\/\/[^/]+/i, '')).replace(/\/+$/, ''); if (hp === selfPath) continue;
      const prop = xml.walk(r, 'prop')[0]; if (!prop) continue; const isDir = !!(xml.find(prop, 'resourcetype') && xml.find(prop, 'resourcetype', 'collection'));
      const size = parseInt(xml.text(prop, 'getcontentlength'), 10), t = Date.parse(xml.text(prop, 'getlastmodified'));
      out.push({ name: lastSeg(href), isDir, size: Number.isFinite(size) ? size : 0, mtime: Number.isFinite(t) ? Math.floor(t / 1000) : 0, href });
    }
    return out.filter(e => e.name && e.name !== '.' && e.name !== '..' && !/[\/\\\0]/.test(e.name));   // a hostile server cannot make us walk out of the share (audit S-5)
  }
  // fs adapter for scanner.scan(). baseUrl is the share root (http/https only).
  function makeFs({ baseUrl, user, pass, io }) {
    if (!/^https?:\/\/[^/\s]+/i.test(String(baseUrl || ''))) throw new Error('webdav: baseUrl must be http(s)://host/...');
    const auth = basicAuth(user, pass), H = extra => Object.assign({}, auth ? { Authorization: auth } : {}, extra || {}), sizes = new Map();
    const list = async (dir) => {
      const url = joinUrl(baseUrl, dir), r = await io.text({ url, method: 'PROPFIND', headers: H({ Depth: '1', 'Content-Type': 'application/xml' }), body: PROPFIND, timeoutMs: 20000 });
      if (r.status === 401 || r.status === 403) throw new Error('webdav: đăng nhập bị từ chối (HTTP ' + r.status + ')'); if (r.status !== 207 && r.status !== 200) throw new Error('webdav: PROPFIND HTTP ' + r.status);
      const es = parseMultistatus(r.body, url); for (const e of es) if (!e.isDir) sizes.set((dir ? dir + '/' : '') + e.name, e.size); return es.map(e => ({ name: e.name, isDir: e.isDir, size: e.size, mtime: e.mtime }));
    };
    const open = async (path) => {
      const url = joinUrl(baseUrl, path); let size = sizes.get(path);
      if (size === undefined) { const r = await io.text({ url, method: 'PROPFIND', headers: H({ Depth: '0', 'Content-Type': 'application/xml' }), body: PROPFIND, timeoutMs: 15000 }); if (r.status !== 207 && r.status !== 200) throw new Error('webdav: PROPFIND HTTP ' + r.status); const p = xml.walk(xml.parse(r.body), 'getcontentlength')[0]; size = p ? parseInt(p.text, 10) : NaN; if (!Number.isFinite(size)) throw new Error('webdav: unknown size'); }
      const read = async (o, n) => { if (n <= 0 || o >= size) return new Uint8Array(0); const end = Math.min(size - 1, o + n - 1); const r = await io.bytes({ url, headers: H({ Range: 'bytes=' + o + '-' + end }), timeoutMs: 20000 });
        if (r.status === 206) return r.bytes; if (r.status === 200 && r.bytes.length <= 4 * 1024 * 1024) return r.bytes.subarray(o, o + n); throw new Error('webdav: server does not support Range (HTTP ' + r.status + ')'); };
      return { size, read, close() {} };
    };
    return { list, open, urlFor: p => joinUrl(baseUrl, p), authHeader: () => auth };
  }
  const W = { makeFs, parseMultistatus, joinUrl, encPath, basicAuth, PROPFIND };
  if (typeof module !== 'undefined' && module.exports) module.exports = W; else (self.G2P = self.G2P || {}).webdav = W;
})();
