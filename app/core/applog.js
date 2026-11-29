// Diagnostic log: a bounded ring of {t, sev, mod, code, msg, n}. Secrets are removed before anything is stored (never log credentials, tokens or API keys).
(function () {
  const SEVS = ['error', 'warn', 'info'];
  // Order matters: the broadest credential patterns first.
  function redact(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/(authorization\s*[:=]\s*)(basic|bearer)\s+[^\s,;"']+/gi, '$1$2 ***')
      .replace(/\b(basic|bearer)\s+[A-Za-z0-9+/=._-]{12,}/gi, '$1 ***')
      .replace(/(\/\/)[^\/\s:@]+:[^@\s\/]*@/g, '$1***:***@')                                    // user:pass@host
      .replace(/(\b(?:pass(?:word)?|pwd|pw|token|access_token|refresh_token|api[_-]?key|key|secret|sig|signature|x-amz-signature|auth)=)[^&\s;"']+/gi, '$1***')
      .replace(/("(?:pass(?:word)?|pwd|token|api[_-]?key|secret|authorization)"\s*:\s*")[^"]*(")/gi, '$1***$2')
      .replace(/(https?:\/\/[^\s?#"']+)\?[^\s"']*/gi, '$1?…')                                    // drop remaining query strings (signed URLs)
      .slice(0, 400);
  }
  function createLog({ max = 400, store = null, key = 'g2p.log.v1', now = Date.now, persistEvery = 5000 } = {}) {
    let items = [], dirty = false, lastSave = 0;
    if (store) { try { const o = JSON.parse(store.getItem(key) || 'null'); if (o && o.version === 1 && Array.isArray(o.items)) items = o.items.filter(x => x && SEVS.includes(x.sev)).slice(-max); } catch (e) { items = []; } }
    const save = () => { if (!store || !dirty) return; try { store.setItem(key, JSON.stringify({ version: 1, items: items.slice(-200) })); dirty = false; lastSave = now(); } catch (e) { /* storage full: keep in memory only */ } };
    const log = {
      // add(sev, mod, msg, code): identical consecutive entries are folded into a counter (no spam)
      add(sev, mod, msg, code = '') {
        if (!SEVS.includes(sev)) sev = 'info'; const m = redact(msg), md = String(mod || 'app').slice(0, 16), cd = String(code || '').slice(0, 24), t = now(); const last = items[items.length - 1];
        if (last && last.sev === sev && last.mod === md && last.msg === m && last.code === cd && t - last.t < 60000) { last.n++; last.t = t; }
        else { items.push({ t, sev, mod: md, code: cd, msg: m, n: 1 }); if (items.length > max) items.shift(); }
        dirty = true; if (sev === 'error' || t - lastSave >= persistEvery) save(); return true;
      },
      error(mod, msg, code) { return log.add('error', mod, msg, code); }, warn(mod, msg, code) { return log.add('warn', mod, msg, code); }, info(mod, msg, code) { return log.add('info', mod, msg, code); },
      list({ sev = 'all', mod = '' } = {}) { const rank = { error: 0, warn: 1, info: 2 }; return items.filter(x => (sev === 'all' || rank[x.sev] <= rank[sev]) && (!mod || x.mod === mod)).slice().reverse(); },   // newest first; sev = minimum severity to show
      counts() { const c = { error: 0, warn: 0, info: 0 }; for (const x of items) c[x.sev] += 1; return c; },
      clear() { items = []; dirty = true; save(); }, flush: save, size: () => items.length,
    };
    return log;
  }
  const A = { createLog, redact, SEVS };
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else (self.G2P = self.G2P || {}).applog = A;
})();
