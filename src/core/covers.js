// Cover overrides chosen by the user (from the online search). Only an https image ADDRESS is stored, never image data, and nothing is written to the music files.
// Precedence for a track: its own override > its album's > its folder's. The value 'none' hides a wrong cover (e.g. a server-side folder picture shared by unrelated songs).
(function () {
  const KEY = 'g2p.covers.v1', MAX = 5000;
  const dep = n => (typeof require === 'function' ? require('./' + n) : self.G2P[n]);
  const AS = dep('artsearch'), LB = dep('library');
  const dirOf = p => { const s = String(p || ''), i = s.lastIndexOf('/'); return i > 0 ? s.slice(0, i) : ''; };
  const keysOf = t => ({ track: 't:' + t.id, album: t.album || t.albumArtist ? 'a:' + LB.albumKey(t) : null, dir: dirOf(t.path) ? 'd:' + t.src + ':' + dirOf(t.path) : null });
  class Covers {
    constructor(storage) { this.s = storage; this.map = {}; this.rev = 0; this.status = 'empty'; this.load(); }
    load() { let raw; try { raw = this.s.getItem(KEY); } catch (e) { this.status = 'storage-error'; return; } if (!raw) return; try { const o = JSON.parse(raw); if (o.version !== 1 || !o.map || typeof o.map !== 'object') throw new Error('schema'); for (const k of Object.keys(o.map)) if (o.map[k] === 'none' || AS.imageUrlOk(o.map[k])) this.map[k] = o.map[k]; this.status = 'ok'; } catch (e) { this.map = {}; this.status = 'corrupt-reset'; } }
    save() { try { this.s.setItem(KEY, JSON.stringify({ version: 1, map: this.map })); return true; } catch (e) { return false; } }
    // -> {url, scope} or null; url may be 'none'
    find(t) { if (!t) return null; const k = keysOf(t); for (const sc of ['track', 'album', 'dir']) if (k[sc] && this.map[k[sc]] !== undefined) return { url: this.map[k[sc]], scope: sc }; return null; }
    get(t) { const f = this.find(t); return f ? f.url : null; }
    scopes(t) { const k = keysOf(t); return { track: true, album: !!k.album, dir: !!k.dir }; }
    set(scope, t, url) { const k = keysOf(t)[scope]; if (!k) throw new Error('covers: scope not available'); if (url !== 'none' && !AS.imageUrlOk(url)) throw new Error('covers: image address not allowed'); if (Object.keys(this.map).length >= MAX && this.map[k] === undefined) throw new Error('covers: too many overrides'); this.map[k] = url; this.rev++; return this.save(); }
    // removes the override that is in effect for this track; returns its scope or null
    clear(t) { const f = this.find(t); if (!f) return null; delete this.map[keysOf(t)[f.scope]]; this.rev++; this.save(); return f.scope; }
  }
  const C = { Covers, KEY, keysOf, dirOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = C; else (self.G2P = self.G2P || {}).covers = C;
})();
