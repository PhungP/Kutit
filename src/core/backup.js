// Backup / restore of the user's own data: playlists, favourites + listening history, saved speakers, settings, language, source list. NOT included: the library index (a rescan rebuilds it;
// track ids are derived from source id + path, so favourites and playlists match again), logs, the play queue, and every secret (WebDAV passwords, cloud tokens/secrets; cloud sources are skipped).
(function () {
  const KEYS = ['g2p.playlists.v1', 'g2p.covers.v1', 'g2p.library.user.v1', 'g2p.registry.v1', 'g2p.settings.v1', 'g2p.lang', 'g2p.oled', 'g2p.selected', 'g2p.libview.v1'], SRC = 'g2p.sources.v1', MAX = 3 * 1024 * 1024, APP = 'kutitplay-backup';
  const jparse = s => { try { return JSON.parse(s); } catch (e) { return undefined; } };
  function sanitizeSources(raw) { const o = jparse(raw); if (!o || !Array.isArray(o.sources)) return null; return JSON.stringify({ version: o.version, sources: o.sources.filter(x => x && (x.type === 'dlna' || x.type === 'webdav')).map(x => { const c = Object.assign({}, x, { lastScan: null }); if (c.type === 'webdav') c.pass = ''; return c; }) }); }
  function collect(storage, now) { const data = {}; for (const k of KEYS) { const v = storage.getItem(k); if (v !== null && v !== undefined) data[k] = v; } const s = storage.getItem(SRC); if (s) { const c = sanitizeSources(s); if (c) data[SRC] = c; } return { app: APP, v: 1, at: now || Date.now(), data }; }
  function count(o, key, f) { const j = jparse(o.data[key]); return j ? f(j) : 0; }
  function describe(o) { return { playlists: count(o, 'g2p.playlists.v1', j => (j.lists || []).length), favourites: count(o, 'g2p.library.user.v1', j => (j.favs || []).length), sources: count(o, SRC, j => (j.sources || []).length), speakers: o.data['g2p.registry.v1'] ? 1 : 0, at: o.at }; }
  // -> {ok, error?, summary?}
  function validate(text) {
    if (typeof text !== 'string' || text.length > MAX) return { ok: false, error: 'too-large' }; const o = jparse(text); if (!o || o.app !== APP || o.v !== 1 || !o.data || typeof o.data !== 'object') return { ok: false, error: 'not-a-backup' };
    for (const k of Object.keys(o.data)) { if (k !== SRC && KEYS.indexOf(k) < 0) return { ok: false, error: 'unexpected-key' }; if (typeof o.data[k] !== 'string') return { ok: false, error: 'bad-value' }; if (['g2p.lang', 'g2p.selected', 'g2p.oled'].indexOf(k) < 0 && jparse(o.data[k]) === undefined) return { ok: false, error: 'bad-json:' + k }; }
    if (o.data[SRC]) { const j = jparse(o.data[SRC]); if (!j || !Array.isArray(j.sources) || j.sources.length > 200) return { ok: false, error: 'bad-sources' };   // audit S-2: a restored file may only add plain DLNA/WebDAV sources with http(s) addresses
      for (const x of j.sources) { if (!x || typeof x !== 'object' || (x.type !== 'dlna' && x.type !== 'webdav') || typeof x.id !== 'string' || x.id.length > 100) return { ok: false, error: 'bad-sources' }; for (const u of x.type === 'webdav' ? [x.url] : [x.location, x.controlUrl]) if (u !== undefined && u !== null && u !== '' && !/^https?:\/\/[^\s/]+/i.test(String(u))) return { ok: false, error: 'bad-sources' }; if (x.pass) return { ok: false, error: 'bad-sources' }; } }
    if (o.data['g2p.lang'] && ['vi', 'en', 'zh', 'ko'].indexOf(o.data['g2p.lang']) < 0) return { ok: false, error: 'bad-lang' };
    return { ok: true, backup: o, summary: describe(o) };
  }
  // Writes the keys; the source list is MERGED (sources already on this TV keep their passwords/ids; missing ones from the backup are added).
  function apply(storage, o) {
    const wrote = [], before = {}; try { for (const k of Object.keys(o.data)) { if (k === SRC) continue; before[k] = storage.getItem(k); storage.setItem(k, o.data[k]); wrote.push(k); }
      if (o.data[SRC]) { const cur = jparse(storage.getItem(SRC) || 'null') || { version: 1, sources: [] }, inc = jparse(o.data[SRC]); const have = new Set((cur.sources || []).map(x => x.id)); let added = 0; for (const s of inc.sources || []) if (s && s.id && !have.has(s.id)) { cur.sources.push(s); added++; } before[SRC] = storage.getItem(SRC); storage.setItem(SRC, JSON.stringify({ version: cur.version || inc.version || 1, sources: cur.sources })); wrote.push(SRC); return { ok: true, wrote, sourcesAdded: added }; }
      return { ok: true, wrote, sourcesAdded: 0 }; }
    catch (e) { for (const k of Object.keys(before)) { try { if (before[k] === null) storage.removeItem(k); else storage.setItem(k, before[k]); } catch (z) {} } return { ok: false, error: String(e && e.message || e) }; }          // all-or-nothing
  }
  const B = { collect, validate, apply, describe, sanitizeSources, KEYS, MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = B; else (self.G2P = self.G2P || {}).backup = B;
})();
