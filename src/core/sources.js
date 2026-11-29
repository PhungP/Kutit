// Network music sources (DLNA servers, WebDAV shares): persisted list with versioning. USB/TV storage is handled by the scanner/storages code, not here.
// NOTE: WebDAV passwords and cloud refresh tokens/client secrets are stored as plain text in the app's private localStorage (Tizen web apps have no OS keystore). They are never logged and never shown.
(function () {
  const KEY = 'g2p.sources.v1', VERSION = 1, TYPES = ['dlna', 'webdav', 'cloud'];
  const srcKey = s => (s.type === 'dlna' ? 'dlna:' : s.type === 'cloud' ? 'cloud:' : 'dav:') + s.id;
  const isRemoteSrc = src => /^(dlna|dav|cloud):/.test(String(src || ''));
  const httpUrl = u => /^https?:\/\/[^\s/@]+(:\d+)?(\/[^\s]*)?$/i.test(String(u || ''));
  class Sources {
    constructor(storage, now = Date.now) { this.s = storage; this.now = now; this.list_ = []; this.status = 'empty'; this.load(); }
    load() { let raw; try { raw = this.s.getItem(KEY); } catch (e) { this.status = 'storage-error'; return; } if (!raw) return;
      try { const o = JSON.parse(raw); if (o.version !== VERSION || !Array.isArray(o.sources)) throw new Error('schema'); this.list_ = o.sources.filter(x => x && TYPES.includes(x.type) && x.id); this.status = 'ok'; } catch (e) { this.list_ = []; this.status = 'corrupt-reset'; } }
    save() { try { this.s.setItem(KEY, JSON.stringify({ version: VERSION, sources: this.list_ })); return true; } catch (e) { return false; } }
    _id() { return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
    // spec: dlna {name, udn, location, controlUrl, serviceType} | webdav {name, url, user, pass}
    add(spec) {
      const type = spec.type; if (!TYPES.includes(type)) throw new Error('sources: unknown type');
      const name = String(spec.name || '').trim().slice(0, 64); if (!name) throw new Error('sources: empty name');
      let rec;
      if (type === 'dlna') { if (!httpUrl(spec.controlUrl) || !httpUrl(spec.location) || !spec.udn) throw new Error('sources: bad DLNA server'); const dup = this.list_.find(x => x.type === 'dlna' && x.udn === spec.udn); if (dup) throw new Error('sources: already added'); rec = { type, name, udn: String(spec.udn), location: String(spec.location), controlUrl: String(spec.controlUrl), serviceType: String(spec.serviceType || 'urn:schemas-upnp-org:service:ContentDirectory:1') }; }
      else if (type === 'cloud') { const prov = String(spec.provider || ''); if (prov !== 'onedrive' && prov !== 'gdrive') throw new Error('sources: unknown cloud provider'); if (!spec.clientId || !spec.refreshToken) throw new Error('sources: missing cloud login'); const dup = this.list_.find(x => x.type === 'cloud' && x.provider === prov && x.clientId === String(spec.clientId) && x.who && x.who === String(spec.who || '') ); if (dup) throw new Error('sources: already added'); rec = { type, name, provider: prov, clientId: String(spec.clientId).slice(0, 200), clientSecret: String(spec.clientSecret || '').slice(0, 256), tenant: String(spec.tenant || '').slice(0, 64), refreshToken: String(spec.refreshToken).slice(0, 4096), who: String(spec.who || '').slice(0, 128) }; }
      else { if (!httpUrl(spec.url)) throw new Error('sources: URL must be http(s)://host/path'); const url = String(spec.url).replace(/\/+$/, ''); const dup = this.list_.find(x => x.type === 'webdav' && x.url === url && (x.user || '') === String(spec.user || '')); if (dup) throw new Error('sources: already added'); rec = { type, name, url, user: String(spec.user || '').slice(0, 128), pass: String(spec.pass || '').slice(0, 256) }; }
      rec.id = this._id(); rec.addedAt = this.now(); rec.lastScan = null; this.list_.push(rec); this.save(); return rec.id;
    }
    get(id) { return this.list_.find(x => x.id === id) || null; }
    byKey(src) { return this.list_.find(x => srcKey(x) === src) || null; }
    // a copy that never contains the password
    list() { return this.list_.map(x => { const c = Object.assign({}, x); delete c.pass; delete c.refreshToken; delete c.clientSecret; c.hasAuth = !!(x.user || x.pass); c.src = srcKey(x); return c; }); }
    rename(id, name) { const x = this.get(id); if (!x) throw new Error('sources: unknown id'); const n = String(name || '').trim().slice(0, 64); if (!n) throw new Error('sources: empty name'); x.name = n; this.save(); }
    // cloud: replace the login after signing in again, or keep a rotated refresh token
    updateCloud(id, patch) { const x = this.get(id); if (!x || x.type !== 'cloud') return false; for (const k of ['clientId', 'clientSecret', 'tenant', 'refreshToken', 'who']) if (typeof patch[k] === 'string' && patch[k]) x[k] = patch[k].slice(0, k === 'refreshToken' ? 4096 : 256); this.save(); return true; }
    updateDlna(id, controlUrl, location) { const x = this.get(id); if (!x || x.type !== 'dlna') return false; if (httpUrl(controlUrl)) x.controlUrl = controlUrl; if (httpUrl(location)) x.location = location; this.save(); return true; }
    setScan(id, summary) { const x = this.get(id); if (!x) return; x.lastScan = { at: this.now(), tracks: summary.tracks || 0, errors: (summary.errors || []).length, cancelled: !!summary.cancelled, limited: summary.limited || '', ms: summary.ms || 0 }; this.save(); }
    remove(id) { const had = !!this.get(id); this.list_ = this.list_.filter(x => x.id !== id); this.save(); return had; }
  }
  const S = { Sources, srcKey, isRemoteSrc, httpUrl, KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else (self.G2P = self.G2P || {}).sources = S;
})();
