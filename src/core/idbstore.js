// Big-value storage for the library index. localStorage holds ~5 MB per origin, which capped the index at ~9.000 network tracks. This keeps the SAME synchronous getItem/setItem
// interface the Library already uses, but the large key lives in IndexedDB: it is read once at start into memory, and writes go to IndexedDB in the background (coalesced).
// Every other key still goes to localStorage. If IndexedDB is missing/slow/fails, it falls back to plain localStorage (old 4.5 MB limit) — nothing is lost.
// Migration: an index found in localStorage is copied to IndexedDB, read back and compared; only then is the localStorage copy removed.
(function () {
  const BIG_KEY = 'g2p.library.v1', DB = 'kutitplay', STORE = 'kv', MAX_IDB = 64 * 1024 * 1024, MAX_LS = 4.5 * 1024 * 1024;
  const req2p = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || new Error('idb request failed')); });
  const tx2p = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error || new Error('idb transaction failed')); t.onabort = () => rej(t.error || new Error('idb transaction aborted')); });
  function plain(ls, why) { return { backend: 'localStorage', why: why || '', maxBytes: MAX_LS, pending: 0, error: '', getItem: k => ls.getItem(k), setItem: (k, v) => ls.setItem(k, v), removeItem: k => ls.removeItem(k), flush: () => Promise.resolve(), health() { return { backend: 'localStorage', why: this.why, error: '', pending: 0 }; } }; }
  function open(ls, o) {
    o = o || {}; const idb = o.idb || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    return new Promise(resolve => {
      let done = false; const fin = s => { if (!done) { done = true; clearTimeout(timer); resolve(s); } }; const fallback = why => fin(plain(ls, why)); const timer = setTimeout(() => fallback('timeout'), o.timeoutMs || 4000);
      if (!idb) return fallback('no-indexeddb'); let rq; try { rq = idb.open(DB, 1); } catch (e) { return fallback('open-failed'); }
      rq.onupgradeneeded = () => { try { rq.result.createObjectStore(STORE); } catch (e) {} }; rq.onerror = () => fallback('open-error'); rq.onblocked = () => fallback('open-blocked');
      rq.onsuccess = async () => {
        const db = rq.result;
        const get = () => { const t = db.transaction(STORE, 'readonly'); return req2p(t.objectStore(STORE).get(BIG_KEY)); };
        const put = v => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, BIG_KEY); return tx2p(t); };
        const del = () => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(BIG_KEY); return tx2p(t); };
        let mem = null, migrated = false;
        try {
          const v = await get(), legacy = ls.getItem(BIG_KEY);
          if (typeof v === 'string' && v) { mem = v; if (legacy !== null) { try { ls.removeItem(BIG_KEY); } catch (e) {} } }                 // IndexedDB already authoritative
          else if (legacy) { await put(legacy); const back = await get(); if (back !== legacy) return fallback('migration-verify-failed'); mem = legacy; migrated = true; try { ls.removeItem(BIG_KEY); } catch (e) {} }
        } catch (e) { return fallback('read-failed: ' + String(e && e.message || e)); }
        let writing = false, dirty = false, cur = Promise.resolve(); const st = { backend: 'indexeddb', why: '', maxBytes: MAX_IDB, pending: 0, error: '', migrated, writes: 0 };
        const pump = async () => { if (writing) { dirty = true; return; } writing = true;
          do { dirty = false; const v = mem; st.pending = 1;
            try { if (v === null) await del(); else await put(v); st.error = ''; st.writes++; }
            catch (e) { st.error = String(e && e.message || e); if (v !== null && v.length <= MAX_LS) { try { ls.setItem(BIG_KEY, v); st.error += ' (kept a copy in localStorage)'; } catch (z) {} } }
          } while (dirty); st.pending = 0; writing = false; };
        const kick = () => { cur = pump(); return cur; };
        st.getItem = k => (k === BIG_KEY ? mem : ls.getItem(k)); st.setItem = (k, v) => { if (k !== BIG_KEY) return ls.setItem(k, v); mem = String(v); kick(); }; st.removeItem = k => { if (k !== BIG_KEY) return ls.removeItem(k); mem = null; kick(); };
        st.flush = () => cur.then(() => (writing ? new Promise(r => setTimeout(r, 20)).then(st.flush) : undefined)); st.health = () => ({ backend: st.backend, why: st.why, error: st.error, pending: st.pending, migrated: st.migrated, writes: st.writes });
        fin(st);
      };
    });
  }
  const S = { open, plain, BIG_KEY, MAX_IDB, MAX_LS };
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else (self.G2P = self.G2P || {}).idbstore = S;
})();
