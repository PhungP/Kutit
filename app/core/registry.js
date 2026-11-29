// UPnP device registry. Identity = UDN. Storage is injected (localStorage-like: getItem/setItem).
(function () {
  const dep = n => (typeof require === 'function' ? require('./' + n) : self.G2P[n]);
  const ssdp = dep('ssdp');
  const KEY = 'g2p.registry.v1', VERSION = 1, MISS_LIMIT = 3;
  const LEVELS = ['discovery', 'description', 'avtransport', 'soap', 'mediaDelivery', 'playback'];
  class Registry {
    constructor(storage, now = () => Date.now()) { this.s = storage; this.now = now; this.devices = {}; this.defaultUdn = null; this.loadStatus = 'empty'; this.load(); }
    load() {
      let raw = null; try { raw = this.s.getItem(KEY); } catch (e) { this.loadStatus = 'storage-error'; return; }
      if (!raw) return;
      try {
        const o = JSON.parse(raw);
        if (!o || o.version !== VERSION || typeof o.devices !== 'object') throw new Error('bad schema');
        this.devices = o.devices; this.defaultUdn = typeof o.defaultUdn === 'string' && o.devices[o.defaultUdn] ? o.defaultUdn : null; this.loadStatus = 'ok';
      } catch (e) { this.devices = {}; this.loadStatus = 'corrupt-reset'; }
    }
    save() { try { this.s.setItem(KEY, JSON.stringify({ version: VERSION, devices: this.devices, defaultUdn: this.defaultUdn })); return true; } catch (e) { return false; } }
    get(udn) { return this.devices[udn] || null; }
    list() { return Object.values(this.devices).sort((a, b) => (a.userName || a.friendlyName).localeCompare(b.userName || b.friendlyName)); }
    // Called when an SSDP response was parsed for a device (not yet described).
    seenViaSsdp(r) {
      const d = this.devices[r.udn] || this._new(r.udn);
      d.locationUrl = r.location; d.ip = ssdp.ipOf(r.location); d.lastSeen = this.now(); d.misses = 0; d.available = true;
      this._verify(d, 'discovery', { source: 'ssdp', st: r.st });
      this.devices[r.udn] = d; this.save(); return d;
    }
    // Called with a parsed device description. Keeps user data; updates IP/services by UDN.
    updateFromDescription(desc) {
      const d = this.devices[desc.udn] || this._new(desc.udn);
      Object.assign(d, { friendlyName: desc.friendlyName, manufacturer: desc.manufacturer, model: desc.model, deviceType: desc.deviceType, services: desc.services, locationUrl: desc.locationUrl || d.locationUrl });
      if (desc.locationUrl) d.ip = ssdp.ipOf(desc.locationUrl);
      d.lastSeen = this.now(); d.misses = 0; d.available = true;
      this._verify(d, 'description', { source: 'description' });
      if (desc.services.some(s => /:service:AVTransport:\d+$/.test(s.type))) this._verify(d, 'avtransport', { source: 'description' });
      this.devices[desc.udn] = d; this.save(); return d;
    }
    // After a scan: devices not seen MISS_LIMIT times in a row become unavailable (never deleted automatically).
    recordScan(seenUdns) {
      const seen = new Set(seenUdns);
      for (const d of Object.values(this.devices)) { if (seen.has(d.udn)) { d.misses = 0; d.available = true; } else { d.misses = (d.misses || 0) + 1; if (d.misses >= MISS_LIMIT) d.available = false; } }
      this.save();
    }
    // Verification levels are independent, evidence-carrying. 'playback' is user-confirmed only.
    setVerified(udn, level, evidence = {}) {
      const d = this._must(udn); this._verify(d, level, evidence); this.save(); return d.verification[level];
    }
    // Runtime reachability (set by the controller on repeated SOAP failures / recovery) so the UI never shows "available" for a speaker that just stopped answering.
    setAvailable(udn, on) { const d = this._must(udn); d.available = !!on; d.misses = on ? 0 : 3; if (on) d.lastSeen = this.now(); this.save(); }
    clearVerified(udn, level) { const d = this._must(udn); delete d.verification[level]; this.save(); }
    summary(udn) { const d = this._must(udn); return LEVELS.map(l => ({ level: l, ok: !!d.verification[l], at: d.verification[l] ? d.verification[l].at : null })); }
    rename(udn, name) { const d = this._must(udn); d.userName = String(name || '').trim().slice(0, 64) || undefined; this.save(); }
    setPref(udn, k, v) { const d = this._must(udn); d.prefs[k] = v; this.save(); }
    forget(udn) { const had = !!this.devices[udn]; delete this.devices[udn]; if (this.defaultUdn === udn) this.defaultUdn = null; this.save(); return had; }
    setSink(udn, mimes) { const d = this.devices[udn]; if (!d) return false; d.sink = { at: this.now(), mimes: (mimes || []).slice(0, 80).map(String) }; this.save(); return true; }
    setFavorite(udn, on) { const d = this._must(udn); if (on) d.prefs.favorite = true; else delete d.prefs.favorite; this.save(); }
    isFavorite(udn) { const d = this.devices[udn]; return !!(d && d.prefs && d.prefs.favorite); }
    setDefault(udn) { if (udn !== null) this._must(udn); this.defaultUdn = udn; this.save(); }
    // last problem seen with this speaker (message only, no secrets); cleared by noteOk when it works again
    noteError(udn, msg) { const d = this.devices[udn]; if (!d) return false; const m = String(msg || '').slice(0, 200); if (d.lastError && d.lastError.msg === m) return false; d.lastError = { at: this.now(), msg: m }; this.save(); return true; }
    noteOk(udn) { const d = this.devices[udn]; if (!d) return false; d.lastOk = this.now(); if (!d.lastError) return false; this.save(); return true; }
    _new(udn) { return { udn, friendlyName: '', userName: undefined, manufacturer: '', model: '', deviceType: '', ip: '', locationUrl: '', services: [], lastSeen: 0, misses: 0, available: false, verification: {}, prefs: {} }; }
    _must(udn) { const d = this.devices[udn]; if (!d) throw new Error('registry: unknown device'); return d; }
    _verify(d, level, evidence) {
      if (!LEVELS.includes(level)) throw new Error('registry: unknown verification level');
      if (level === 'playback' && evidence.source !== 'user-confirmed') throw new Error('registry: playback can only be verified by user confirmation');
      if (level === 'mediaDelivery' && evidence.source !== 'server-log') throw new Error('registry: mediaDelivery needs server-log evidence');
      d.verification[level] = { at: this.now(), ...evidence };
    }
  }
  const R = { Registry, LEVELS, KEY, MISS_LIMIT };
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else (self.G2P = self.G2P || {}).registry = R;
})();
