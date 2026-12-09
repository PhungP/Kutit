// Versioned user settings (small JSON in localStorage). Every value is validated; unknown/invalid stored values fall back to the default.
(function () {
  const KEY = 'g2p.settings.v1', VERSION = 1;
  const START = ['home', 'lib', 'lists', 'np', 'spk', 'last'], SEEK = [5, 10, 15, 30, 60];
  const SPEC = {
    startPage: { def: 'home', ok: v => START.includes(v) },
    seekStep: { def: 10, ok: v => SEEK.includes(v) },
    updateCheck: { def: true, ok: v => typeof v === 'boolean' },
    updateRepo: { def: 'PhungP/Kutit', ok: v => v === '' || (typeof v === 'string' && /^[A-Za-z0-9_.-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(v)) },
    hideOffline: { def: true, ok: v => typeof v === 'boolean' },
    lastScreen: { def: 'home', ok: v => ['home', 'lib', 'lists', 'src', 'spk', 'set'].includes(v) },
  };
  class Settings {
    constructor(storage) { this.s = storage; this.v = {}; for (const k of Object.keys(SPEC)) this.v[k] = SPEC[k].def; this.status = 'empty'; this.load(); }
    load() { let raw; try { raw = this.s.getItem(KEY); } catch (e) { this.status = 'storage-error'; return; } if (!raw) return;
      try { const o = JSON.parse(raw); if (!o || o.version !== VERSION || typeof o.values !== 'object' || o.values === null) throw new Error('schema'); for (const k of Object.keys(SPEC)) if (k in o.values && SPEC[k].ok(o.values[k])) this.v[k] = o.values[k]; this.status = 'ok'; } catch (e) { this.status = 'corrupt-reset'; } }
    save() { try { this.s.setItem(KEY, JSON.stringify({ version: VERSION, values: this.v })); return true; } catch (e) { return false; } }
    get(k) { if (!(k in SPEC)) throw new Error('settings: unknown key'); return this.v[k]; }
    set(k, val) { if (!(k in SPEC)) throw new Error('settings: unknown key'); if (!SPEC[k].ok(val)) throw new Error('settings: invalid value for ' + k); if (this.v[k] === val) return false; this.v[k] = val; this.save(); return true; }
    reset() { for (const k of Object.keys(SPEC)) this.v[k] = SPEC[k].def; this.save(); }
  }
  const S = { Settings, KEY, START, SEEK };
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else (self.G2P = self.G2P || {}).settings = S;
})();
