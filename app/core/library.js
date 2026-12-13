// Music library index (artists/albums/genres/search/favorites/recents) + playlists. Pure logic; storage injected (localStorage-like).
(function () {
  const LIB_KEY = 'g2p.library.v1', USER_KEY = 'g2p.library.user.v1', PL_KEY = 'g2p.playlists.v1', VERSION = 1, MAX_BYTES = 4.5 * 1024 * 1024;
  // norm() is called many times per track by sorting/grouping/searching; results are cached (bounded) because NFD+regex is slow on the TV's CPU.
  const NC = new Map();
  const norm = s => { const k = s === undefined || s === null ? '' : String(s); let v = NC.get(k); if (v !== undefined) return v; v = k.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim(); if (NC.size > 60000) NC.clear(); NC.set(k, v); return v; };
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
  const trackId = (src, path) => hash(src + '|' + path) + hash(path + '|' + src);
  // plain code-unit comparison of the normalised text (ASCII after accent stripping): same order as before for Latin text, and much cheaper than localeCompare on the TV
  const cmpText = (a, b) => { const x = norm(a), y = norm(b); if (x < y) return -1; if (x > y) return 1; a = String(a); b = String(b); return a < b ? -1 : a > b ? 1 : 0; };
  const fmtGroup = t => (t.fmt === 'dsf' || t.fmt === 'dff') ? 'DSD' : String(t.fmt || '?').toUpperCase();
  // ---- compact storage: the index lives in a ~4.5 MB localStorage string, so fields equal to their default are not written, and network URLs are stored relative
  // to a per-source common prefix (art URLs relative to the track URL when they extend it). Loading restores every field, so the rest of the code is unaffected.
  const DEF = { size: 0, mtime: 0, fmt: '', title: '', artist: '', album: '', albumArtist: '', genre: '', track: 0, disc: 0, year: 0, dur: 0, sr: 0, bits: 0, ch: 0, kbps: 0, pic: null, codec: '', composer: '', mv: 0 };
  const commonBase = urls => { if (!urls.length) return ''; let p = urls[0]; for (const u of urls) { let i = 0; while (i < p.length && i < u.length && p[i] === u[i]) i++; p = p.slice(0, i); if (!p) return ''; } const k = p.lastIndexOf('/'); return k > 12 ? p.slice(0, k + 1) : ''; };
  function compactTracks(tracks) {
    const bySrc = new Map(); for (const t of tracks) if (t.url) { (bySrc.get(t.src) || bySrc.set(t.src, []).get(t.src)).push(t.url); } const bases = {}; for (const [s, urls] of bySrc) { const b = commonBase(urls); if (b) bases[s] = b; }
    const out = tracks.map(t => { const c = {}; for (const k of Object.keys(t)) { const v = t[k]; if (k in DEF ? v === DEF[k] : (v === '' || v === undefined || v === null)) continue; c[k] = v; }
      const b = bases[t.src]; if (t.url) { if (t.art && t.art.indexOf(t.url) === 0) c.art = 'U' + t.art.slice(t.url.length); else if (t.art && b && t.art.indexOf(b) === 0) c.art = 'B' + t.art.slice(b.length); if (b && t.url.indexOf(b) === 0) c.url = t.url.slice(b.length); } return c; });
    return { bases, out };
  }
  function expandTrack(c, bases) { const t = Object.assign({}, DEF, c); if (t.url !== undefined) { const b = bases[t.src] || ''; const full = b && c.url.indexOf('http') !== 0 ? b + c.url : c.url; if (t.art) { if (t.art[0] === 'U') t.art = full + t.art.slice(1); else if (t.art[0] === 'B') t.art = b + t.art.slice(1); } else t.art = ''; t.url = full; if (t.mime === undefined) t.mime = ''; } return t; }
  const dirName = p => { const s = String(p || ''), i = s.lastIndexOf('/'); return i > 0 ? s.slice(0, i) : ''; };
  const albumKey = t => norm(t.albumArtist || t.artist) + '|' + norm(t.album);
  // A track can supply a tile cover when it shows one: cov(t) -> true (the user picked a cover), false (the user hid it: 'none'), undefined (no opinion: use the embedded picture / art URL)
  const shows = (t, cov) => { const v = cov ? cov(t) : undefined; return v === undefined ? !!(t.pic || t.art) : !!v; };

  class Library {
    constructor(storage) { this.s = storage; this.rev = 0; this.hidden = new Set(); this.hideT = new Set(); this.hideF = []; this.lazyDirs = new Map(); this.lazyArt = new Map(); this.lzAny = false; this.tracks = new Map(); this.favs = new Set(); this.recent = []; this.plays = {}; this.days = {}; this.rng = Math.random; this.now = Date.now; this.status = 'empty'; this.load(); }
    load() {
      let raw; try { raw = this.s.getItem(LIB_KEY); } catch (e) { this.status = 'storage-error'; return; } if (!raw) return;
      try { const o = JSON.parse(raw); if (o.version !== VERSION || !Array.isArray(o.tracks)) throw new Error('schema'); const bases = o.bases && typeof o.bases === 'object' ? o.bases : {}; for (const t of o.tracks) { this.tracks.set(t.id, expandTrack(t, bases)); if (t.lz) this.lzAny = true; } this.rev++; this.status = 'ok'; }
      catch (e) { this.tracks.clear(); this.status = 'corrupt-reset'; }
      try { const u = JSON.parse(this.s.getItem(USER_KEY) || 'null'); if (u && u.version === VERSION) { this.favs = new Set(u.favs || []); this.recent = u.recent || []; this.plays = u.plays && typeof u.plays === 'object' ? u.plays : {}; this.days = u.days && typeof u.days === 'object' ? u.days : {}; this.hideT = new Set(Array.isArray(u.hideT) ? u.hideT.filter(x => typeof x === 'string') : []); this.hideF = Array.isArray(u.hideF) ? u.hideF.filter(f => Array.isArray(f) && typeof f[0] === 'string' && typeof f[1] === 'string' && f[1]) : []; } } catch (e) { this.favs = new Set(); this.recent = []; this.plays = {}; this.days = {}; this.hideT = new Set(); this.hideF = []; }
    }
    save() { let json; try { const c = compactTracks([...this.tracks.values()]); json = JSON.stringify({ version: VERSION, bases: c.bases, tracks: c.out }); } catch (e) { return { ok: false, reason: 'serialize' }; }
      const max = (this.s && this.s.maxBytes) || MAX_BYTES; if (json.length > max) return { ok: false, reason: 'too-large', bytes: json.length }; try { this.s.setItem(LIB_KEY, json); return { ok: true, bytes: json.length }; } catch (e) { return { ok: false, reason: 'storage' }; } }
    // favorites/recents live under their own small key so toggling a favorite never rewrites the whole index
    saveUser() { try { this.s.setItem(USER_KEY, JSON.stringify({ version: VERSION, favs: [...this.favs], recent: this.recent, plays: this.plays, days: this.days, hideT: [...this.hideT], hideF: this.hideF })); return true; } catch (e) { return false; } }
    // t: {src, path, name, size, mtime, tags...}; returns the stored track
    upsert(t) { const id = trackId(t.src, t.path); const o = { id, src: t.src, path: t.path, size: t.size || 0, mtime: t.mtime || 0, fmt: t.format || '', title: t.title || t.name || '', artist: t.artist || '', album: t.album || '', albumArtist: t.albumArtist || '', genre: t.genre || '', track: t.track || 0, disc: t.disc || 0, year: t.year || 0, dur: t.durationSec ? Math.round(t.durationSec) : 0, sr: t.sampleRate || 0, bits: t.bits || 0, ch: t.channels || 0, kbps: t.bitrateKbps || 0, pic: t.picture || null, codec: t.codec || '', composer: t.composer || '', mv: t.mv || 0, ...(t.url ? { url: t.url, art: t.art || '', mime: t.mime || '' } : {}), ...(t.ref ? { ref: t.ref } : {}), ...(t.lz ? { lz: 1 } : {}) }; this.tracks.set(id, o); this.rev++; if (t.lz) this.lzAny = true; return o; }
    // Lazy browsing (cloud folders): a file seen in a folder listing becomes a bare record (title = file name, flagged lz) that only the folder views show. A record with tags read by a full scan is kept as is.
    upsertLazy(t) { const old = this.tracks.get(trackId(t.src, t.path)); if (old && !old.lz && old.size === (t.size || 0)) return old; return this.upsert({ ...t, lz: 1 }); }
    setLazyDirs(src, dir, names, keepIds, art) { this.lazyDirs.set(src + '|' + dir, names); if (art) this.lazyArt.set(src + '|' + dir, art); else this.lazyArt.delete(src + '|' + dir); const pre = dir ? dir + '/' : '', keep = new Set(keepIds || []); let n = 0; for (const [id, t] of this.tracks) if (t.lz && t.src === src && t.path.startsWith(pre) && t.path.indexOf('/', pre.length) < 0 && !keep.has(id)) { this.tracks.delete(id); this.favs.delete(id); this.hideT.delete(id); n++; } this.rev++; return n; }
    lazyArtOf(src, dir) { return this.lazyArt.get(src + '|' + dir) || null; }   // {ref,size} of a cover.jpg-like picture sitting in that cloud folder (last priority: after the user's choice and the file's own picture)
    _shows(t, has) { const v = has ? has(t) : undefined; return v !== undefined ? !!v : !!(t.pic || t.art || t.fart || (t.lz && this.lazyArt.has(t.src + '|' + dirName(t.path)))); }
    lazyListed(src, dir) { return this.lazyDirs.has(src + '|' + dir); }
    // A drive keeps its identity (volume id) but the TV renames the storage label/mount (removable_sda1 -> removable_sdb1). Re-key tracks and the user data that points at them.
    renameSource(oldSrc, newSrc) { this.rev++; const map = {}; for (const [id, t] of Array.from(this.tracks)) if (t.src === oldSrc) { const nid = trackId(newSrc, t.path); this.tracks.delete(id); t.id = nid; t.src = newSrc; this.tracks.set(nid, t); map[id] = nid; }
      this.favs = new Set(Array.from(this.favs).map(i => map[i] || i)); this.hideT = new Set(Array.from(this.hideT).map(i => map[i] || i)); this.hideF = this.hideF.map(f => (f[0] === oldSrc ? [newSrc, f[1]] : f)); this.recent = this.recent.map(i => map[i] || i); for (const [o, n] of Object.entries(map)) if (this.plays[o]) { this.plays[n] = this.plays[o]; delete this.plays[o]; } return map; }
    removeMissing(src, keepIds) { this.rev++; const keep = new Set(keepIds); let n = 0; for (const [id, t] of this.tracks) if (t.src === src && !keep.has(id)) { this.tracks.delete(id); this.favs.delete(id); this.hideT.delete(id); n++; } this.recent = this.recent.filter(i => this.tracks.has(i)); for (const i of Object.keys(this.plays)) if (!this.tracks.has(i)) delete this.plays[i]; return n; }
    get(id) { return this.tracks.get(id) || null; } get size() { return this.tracks.size; }
    // browse views skip tracks of hidden sources (e.g. unplugged USB drives); save()/size/get() still see everything
    _valsF() { return this.hidden.size || this.hideT.size || this.hideF.length ? [...this.tracks.values()].filter(t => !this.isHidden(t)) : this.tracks.values(); }   // everything the folder views show (lazy records included)
    _vals() { return this.lzAny ? [...this._valsF()].filter(t => !t.lz) : this._valsF(); }                                        // albums / artists / songs / search: tagged tracks only
    // The user can hide single tracks and whole folders (e.g. poor-quality shared music). They stay in the index (a rescan does not bring them back) and are listed under Settings > Library > Hidden.
    isHidden(t) { if (this.hidden.has(t.src) || this.hideT.has(t.id)) return true; for (const f of this.hideF) if (f[0] === t.src && t.path.indexOf(f[1] + '/') === 0) return true; return false; }
    hideTrack(id) { if (!this.tracks.has(id) || this.hideT.has(id)) return false; this.hideT.add(id); this.rev++; return true; }
    unhideTrack(id) { if (!this.hideT.delete(id)) return false; this.rev++; return true; }
    hideFolder(src, dir) { dir = String(dir || '').replace(/\/+$/, ''); if (!dir || this.hideF.some(f => f[0] === src && f[1] === dir)) return false; this.hideF.push([src, dir]); this.rev++; return true; }
    unhideFolder(src, dir) { const n = this.hideF.length; this.hideF = this.hideF.filter(f => !(f[0] === src && f[1] === dir)); if (this.hideF.length === n) return false; this.rev++; return true; }
    unhideAll() { const n = this.hideT.size + this.hideF.length; this.hideT = new Set(); this.hideF = []; if (n) this.rev++; return n; }
    // -> {tracks:[track], folders:[{src, dir, tracks}]} for the "Hidden" screen (tracks inside a hidden folder are counted there, not listed)
    hiddenItems() { const all = [...this.tracks.values()]; return { tracks: [...this.hideT].map(i => this.tracks.get(i)).filter(t => t && !this.hideF.some(f => f[0] === t.src && t.path.indexOf(f[1] + '/') === 0)), folders: this.hideF.map(f => ({ src: f[0], dir: f[1], tracks: all.filter(t => t.src === f[0] && t.path.indexOf(f[1] + '/') === 0).length })) }; }
    all(sortBy = 'title') { return this.sort([...this._vals()], sortBy); }
    sort(list, by = 'title') { const f = { title: (a, b) => cmpText(a.title, b.title), artist: (a, b) => cmpText(a.artist, b.artist) || cmpText(a.album, b.album) || a.disc - b.disc || a.track - b.track, album: (a, b) => cmpText(a.album, b.album) || a.disc - b.disc || a.track - b.track, year: (a, b) => b.year - a.year || cmpText(a.title, b.title), duration: (a, b) => b.dur - a.dur, added: (a, b) => (b.mtime || 0) - (a.mtime || 0) || cmpText(a.title, b.title) }[by]; if (!f) throw new Error('library: bad sort'); return list.slice().sort(f); }
    artists() { const m = new Map(); for (const t of this._vals()) { const name = t.albumArtist || t.artist || ''; const k = norm(name); const e = m.get(k) || { name: name || 'Không rõ nghệ sĩ', raw: name, tracks: 0, albums: new Set() }; e.tracks++; e.albums.add(albumKey(t)); m.set(k, e); } return [...m.values()].map(e => ({ name: e.name, raw: e.raw, tracks: e.tracks, albums: e.albums.size })).sort((a, b) => cmpText(a.name, b.name)); }
    albums(artist, pred, has) { const m = new Map(); for (const t of this._vals()) { if (artist !== undefined && norm(t.albumArtist || t.artist) !== norm(artist)) continue; if (pred && !pred(t)) continue; const k = albumKey(t); const e = m.get(k) || { key: k, album: t.album || 'Không rõ album', artist: t.albumArtist || t.artist || 'Không rõ nghệ sĩ', year: 0, tracks: 0, pic: null, cover: null, dur: 0, added: 0 }; e.tracks++; e.dur += t.dur; e.year = e.year || t.year; e.added = Math.max(e.added, t.mtime || 0); if (!e.cover && shows(t, has)) { e.cover = t; e.pic = t.pic ? { id: t.id, ...t.pic } : null; } m.set(k, e); } return [...m.values()].sort((a, b) => cmpText(a.album, b.album)); }
    sortAlbums(list, by) { const f = { name: (a, b) => cmpText(a.album, b.album), artist: (a, b) => cmpText(a.artist, b.artist) || cmpText(a.album, b.album), year: (a, b) => (b.year || 0) - (a.year || 0) || cmpText(a.album, b.album), added: (a, b) => b.added - a.added || cmpText(a.album, b.album) }[by]; if (!f) throw new Error('library: bad sort'); return list.slice().sort(f); }
    // format groups present in the library, e.g. [{name:'FLAC',tracks:12},{name:'DSD',tracks:3}]; DSF/DFF are one group
    formats() { const m = new Map(); for (const t of this._vals()) { const g = fmtGroup(t); m.set(g, (m.get(g) || 0) + 1); } return [...m].map(([name, tracks]) => ({ name, tracks })).sort((a, b) => cmpText(a.name, b.name)); }
    // has(t): optional cover state of a track (see `shows`): true = the user picked a cover (so a tile can show it even when no file carries a picture), false = hidden, undefined = use the file's own picture.
    // Folder browsing from the stored paths. folderChildren() lists the sources; folderChildren(src, dir) lists sub-folders (with recursive track counts) and the tracks directly inside.
    folderChildren(src, dir = '', has, lazySrcs) {
      if (src === undefined || src === null) { const m = new Map(); const cv = new Map(); for (const k of lazySrcs || []) m.set(k, 0); for (const t of this._valsF()) { m.set(t.src, (m.get(t.src) || 0) + 1); if (!cv.has(t.src) && this._shows(t, has)) cv.set(t.src, t); } return { dirs: [...m].map(([name, tracks]) => ({ name, src: name, path: '', tracks, cover: cv.get(name) || null })).sort((a, b) => cmpText(a.name, b.name)), tracks: [] }; }
      const pre = dir ? dir + '/' : '', dirs = new Map(), here = [], cov = new Map(); for (const n of this.lazyDirs.get(src + '|' + dir) || []) dirs.set(n, 0);
      for (const t of this._valsF()) { if (t.src !== src || (pre && !t.path.startsWith(pre))) continue; const rest = t.path.slice(pre.length), i = rest.indexOf('/'); if (i < 0) here.push(t); else { const n = rest.slice(0, i); dirs.set(n, (dirs.get(n) || 0) + 1); if (!cov.has(n) && this._shows(t, has)) cov.set(n, t); } }
      for (const n of dirs.keys()) if (!cov.has(n)) { const a = this.lazyArt.get(src + '|' + pre + n); if (a) { const ps = { id: 'fa:' + src + ':' + pre + n, src, path: pre + n + '/', fart: a }; if (!has || has(ps) !== false) cov.set(n, ps); } }
      return { dirs: [...dirs].map(([name, tracks]) => ({ name, src, path: pre + name, tracks, cover: cov.get(name) || null })).sort((a, b) => cmpText(a.name, b.name)), tracks: this.sort(here, 'album') };
    }
    tracksUnder(src, dir = '') { const pre = dir ? dir + '/' : ''; return this.sort([...this._valsF()].filter(t => t.src === src && (!pre || t.path.startsWith(pre))), 'album'); }
    genres() { const m = new Map(); for (const t of this._vals()) { const g = t.genre || 'Không rõ thể loại'; m.set(g, (m.get(g) || 0) + 1); } return [...m].map(([name, tracks]) => ({ name, tracks })).sort((a, b) => cmpText(a.name, b.name)); }
    tracksOfAlbum(key) { return this.sort([...this._vals()].filter(t => albumKey(t) === key), 'album'); }
    tracksOfArtist(name) { return this.sort([...this._vals()].filter(t => norm(t.albumArtist || t.artist) === norm(name)), 'artist'); }
    tracksOfGenre(name) { return this.sort([...this._vals()].filter(t => (t.genre || 'Không rõ thể loại') === name), 'artist'); }
    // every whitespace-separated token must appear in title/artist/album/genre (accent- and case-insensitive; "dinh" matches "Đình")
    // Results are ranked: title starts with the token (40) > a title word starts with it (30) > title contains it (20) > artist (10) > album (5) > genre/album artist (1); ties keep artist/album/track order.
    search(q, limit = 200) { const toks = norm(q).split(/\s+/).filter(Boolean); if (!toks.length) return []; const out = [];
      for (const t of this._vals()) { const ti = norm(t.title), ar = norm(t.artist), al = norm(t.album), ex = norm([t.albumArtist, t.genre].join(' ')); let score = 0, ok = true;
        for (const k of toks) { if (ti.startsWith(k)) score += 40; else if (ti.includes(' ' + k)) score += 30; else if (ti.includes(k)) score += 20; else if (ar.includes(k)) score += 10; else if (al.includes(k)) score += 5; else if (ex.includes(k)) score += 1; else { ok = false; break; } }
        if (ok) out.push({ t, score }); }
      const order = this.sort(out.map(x => x.t), 'artist'), rank = new Map(order.map((t, i) => [t.id, i]));
      return out.sort((a, b) => b.score - a.score || rank.get(a.t.id) - rank.get(b.t.id)).slice(0, limit).map(x => x.t); }
    isFav(id) { return this.favs.has(id); } toggleFav(id) { if (!this.tracks.has(id)) return false; if (this.favs.has(id)) this.favs.delete(id); else this.favs.add(id); return this.favs.has(id); }
    favorites() { return this.sort([...this.favs].map(i => this.tracks.get(i)).filter(Boolean), 'artist'); }
    // History: `recent` keeps the last 50 distinct tracks; `plays[id] = {n: times started, last: epoch ms, ms: listened milliseconds}`. All local; clearHistory() wipes it.
    played(id) { if (!this.tracks.has(id)) return; this.recent = [id, ...this.recent.filter(i => i !== id)].slice(0, 50); const p = this.plays[id] || (this.plays[id] = { n: 0, last: 0, ms: 0 }); p.n++; p.last = this.now(); }
    // listening time per local calendar day (last 90 days kept) for the habits view
    dayKey(t) { const d = new Date(t === undefined ? this.now() : t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    listened(id, ms) { if (!this.tracks.has(id) || !(ms > 0)) return; const p = this.plays[id] || (this.plays[id] = { n: 0, last: 0, ms: 0 }); p.ms += ms; const k = this.dayKey(); this.days[k] = (this.days[k] || 0) + ms; const keys = Object.keys(this.days); if (keys.length > 90) for (const o of keys.sort().slice(0, keys.length - 90)) delete this.days[o]; }
    // {todayMs, weekMs (today + previous 6 days), totalMs, week: [{d:'YYYY-MM-DD', ms}] oldest first}
    habits() { const week = []; for (let i = 6; i >= 0; i--) { const d = this.dayKey(this.now() - i * 86400000); week.push({ d, ms: this.days[d] || 0 }); } return { todayMs: week[6].ms, weekMs: week.reduce((a, x) => a + x.ms, 0), totalMs: this.listeningMs(), week }; }
    topAlbums(limit = 5) { const m = new Map(); for (const t of this._vals()) { const p = this.plays[t.id]; if (!p || !p.n || !t.album) continue; const k = albumKey(t); const e = m.get(k) || { key: k, album: t.album, artist: t.albumArtist || t.artist, plays: 0, ms: 0 }; e.plays += p.n; e.ms += p.ms || 0; m.set(k, e); } return [...m.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms).slice(0, limit); }
    // ---- smart lists: computed locally from the index and the history; nothing is stored
    smartList(id) {
      const all = [...this._vals()], by = f => all.filter(f);
      switch (id) {
        case 'added': return this.sort(all, 'added').slice(0, 100);
        case 'top': return this.top(100, 1);
        case 'unplayed': return this.sort(by(t => !(this.plays[t.id] && this.plays[t.id].n)), 'artist').slice(0, 500);
        case 'flac': return this.sort(by(t => t.fmt === 'flac'), 'artist').slice(0, 500);
        case 'hires': return this.sort(by(t => t.fmt === 'dsf' || t.fmt === 'dff' || t.bits >= 24 || t.sr > 48000), 'artist').slice(0, 500);
        case 'dsd': return this.sort(by(t => t.fmt === 'dsf' || t.fmt === 'dff'), 'artist').slice(0, 500);
        case 'random': { const a = all.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 50); }
        default: throw new Error('library: unknown smart list');
      }
    }
    playInfo(id) { return this.plays[id] || { n: 0, last: 0, ms: 0 }; }
    clearHistory() { this.recent = []; this.plays = {}; this.days = {}; }
    // most played tracks (n desc, then listening time), only those played at least `min` times
    top(limit = 10, min = 1) { return [...this._vals()].filter(t => this.playInfo(t.id).n >= min).sort((a, b) => this.playInfo(b.id).n - this.playInfo(a.id).n || this.playInfo(b.id).ms - this.playInfo(a.id).ms || cmpText(a.title, b.title)).slice(0, limit); }
    listeningMs() { return Object.values(this.plays).reduce((a, p) => a + (p.ms || 0), 0); }
    topArtists(limit = 5) { const m = new Map(); for (const t of this._vals()) { const p = this.plays[t.id]; if (!p || !p.n) continue; const k = t.albumArtist || t.artist || ''; if (!k) continue; const e = m.get(norm(k)) || { name: k, plays: 0, ms: 0 }; e.plays += p.n; e.ms += p.ms || 0; m.set(norm(k), e); } return [...m.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms).slice(0, limit); }
    recents() { return this.recent.map(i => this.tracks.get(i)).filter(Boolean); }
  }

  class Playlists {
    constructor(storage) { this.s = storage; this.lists = []; this.status = 'empty'; this.load(); }
    load() { let raw; try { raw = this.s.getItem(PL_KEY); } catch (e) { this.status = 'storage-error'; return; } if (!raw) return; try { const o = JSON.parse(raw); if (o.version !== VERSION || !Array.isArray(o.lists)) throw new Error('schema'); this.lists = o.lists; this.status = 'ok'; } catch (e) { this.lists = []; this.status = 'corrupt-reset'; } }
    save() { try { this.s.setItem(PL_KEY, JSON.stringify({ version: VERSION, lists: this.lists })); return true; } catch (e) { return false; } }
    _find(id) { const p = this.lists.find(l => l.id === id); if (!p) throw new Error('playlist: unknown id'); return p; }
    _name(name, except) { const n = String(name || '').trim().slice(0, 64); if (!n) throw new Error('playlist: empty name'); if (this.lists.some(l => l.id !== except && norm(l.name) === norm(n))) throw new Error('playlist: name already used'); return n; }
    create(name) { const n = this._name(name); const id = 'pl' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); this.lists.push({ id, name: n, ids: [] }); this.save(); return id; }
    rename(id, name) { const p = this._find(id); p.name = this._name(name, id); this.save(); }
    delete(id) { this._find(id); this.lists = this.lists.filter(l => l.id !== id); this.save(); }
    add(id, trackId) { const p = this._find(id); if (p.ids.includes(trackId)) return false; p.ids.push(trackId); this.save(); return true; }
    remove(id, trackId) { const p = this._find(id); const k = p.ids.indexOf(trackId); if (k < 0) return false; p.ids.splice(k, 1); this.save(); return true; }
    move(id, from, to) { const p = this._find(id); if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= p.ids.length || to >= p.ids.length) throw new Error('playlist: bad index'); const [x] = p.ids.splice(from, 1); p.ids.splice(to, 0, x); this.save(); }
    remapIds(map) { for (const l of this.lists) l.ids = l.ids.map(i => map[i] || i); this.save(); }
    tracks(id, lib) { return this._find(id).ids.map(i => lib.get(i)).filter(Boolean); }   // tracks no longer in the library are skipped, not deleted
    duplicate(id) { const p = this._find(id); let name = p.name + ' (bản sao)', k = 2; while (this.lists.some(l => norm(l.name) === norm(name))) name = p.name + ' (bản sao ' + k++ + ')'; const nid = this.create(name); this._find(nid).ids = p.ids.slice(); this.save(); return nid; }
    addMany(id, trackIds) { const p = this._find(id); let n = 0; for (const t of trackIds) if (!p.ids.includes(t)) { p.ids.push(t); n++; } if (n) this.save(); return n; }
    // move a track (by id, so tracks missing from the library do not shift indexes) to position `to` of the playlist
    moveTrack(id, trackId, to) { const p = this._find(id); const from = p.ids.indexOf(trackId); if (from < 0) return false; to = Math.max(0, Math.min(p.ids.length - 1, to)); if (to === from) return true; p.ids.splice(from, 1); p.ids.splice(to, 0, trackId); this.save(); return true; }
    list() { return this.lists.map(l => ({ id: l.id, name: l.name, count: l.ids.length })).sort((a, b) => cmpText(a.name, b.name)); }
  }
  const SMART = [['added', 'Mới thêm', '100 bài thêm gần nhất'], ['top', 'Nghe nhiều', 'Theo số lần nghe'], ['unplayed', 'Chưa nghe bao giờ', 'Bài chưa phát lần nào'], ['flac', 'FLAC', 'Toàn bộ bài FLAC'], ['hires', 'Hi-res', '24 bit trở lên, trên 48 kHz, hoặc DSD'], ['dsd', 'DSD', 'DSF và DFF'], ['random', 'Ngẫu nhiên', '50 bài ngẫu nhiên, đổi mỗi lần mở']].map(([id, title, desc]) => ({ id, title, desc }));
  const L = { Library, Playlists, norm, trackId, fmtGroup, SMART, albumKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else (self.G2P = self.G2P || {}).library = L;
})();
