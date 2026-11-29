// Library scanner: walks a source through an injected fs adapter, reads tags (headers only), updates the Library.
// fs adapter: list(path) -> Promise<[{name,isDir,size,mtime}]>, open(path) -> Promise<{size, read(o,n)->Promise<Uint8Array>, close()}>
(function () {
  const dep = n => (typeof require === 'function' ? require('./' + n) : self.G2P[n]);
  const tags = dep('tags'), lib = dep('library');
  const AUDIO = new Set(['mp3', 'flac', 'wav', 'dsf', 'dff', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wma']);
  // Bump when the tag readers learn something new (e.g. codec): files already in the library are then re-read once even if their size/mtime did not change.
  const META_VER = 2;
  const SKIP_DIR = /^(\.|\$|System Volume Information|lost\+found|RECYCLE)/i;
  const ext = n => ((/\.([a-z0-9]+)$/i.exec(n) || [])[1] || '').toLowerCase();
  async function scan({ fs, root = '', src, library, onProgress = () => {}, shouldCancel = () => false, limits = {} }) {
    const L = { maxFiles: 50000, maxDepth: 12, maxMs: 15 * 60 * 1000, ...limits }; const t0 = Date.now();
    const sum = { dirs: 0, files: 0, tracks: 0, added: 0, updated: 0, skipped: 0, errors: [], cancelled: false, limited: '', ms: 0 }; const seen = [];
    const err = (p, e) => { if (sum.errors.length < 20) sum.errors.push(p + ': ' + String(e && e.message || e)); };
    const stack = [[root, 0]];
    while (stack.length) {
      if (shouldCancel()) { sum.cancelled = true; break; }
      if (Date.now() - t0 > L.maxMs) { sum.limited = 'time'; break; } if (sum.files >= L.maxFiles) { sum.limited = 'files'; break; }
      const [dir, depth] = stack.pop(); let entries; sum.dirs++;
      try { entries = await fs.list(dir); } catch (e) { err(dir || '/', e); sum.unreadable = (sum.unreadable || 0) + 1; continue; }                  // one unreadable folder must not abort the scan
      entries.sort((a, b) => (a.name < b.name ? 1 : -1));                                                  // reversed: stack pops in name order
      for (const e of entries) {
        const p = (dir ? dir + '/' : '') + e.name;
        if (e.isDir) { if (depth < L.maxDepth && !SKIP_DIR.test(e.name)) stack.push([p, depth + 1]); continue; }
        if (!AUDIO.has(ext(e.name)) || e.name.startsWith('._')) continue; sum.files++;
        const id = lib.trackId(src, p), old = library.get(id);
        if (old && old.size === e.size && old.mtime === (e.mtime || 0) && old.mv === META_VER) { sum.skipped++; seen.push(id); continue; }   // unchanged: no tag read
        let f; try { f = await fs.open(p); const t = await tags.readTags(f.read, f.size, e.name); if (t.tagError) err(p, 'tags: ' + t.tagError);
          library.upsert({ ...t, src, path: p, name: e.name, size: f.size, mtime: e.mtime || 0, mv: META_VER, ...(e.ref ? { ref: e.ref } : {}) }); seen.push(id); old ? sum.updated++ : sum.added++; sum.tracks++; }
        catch (x) { err(p, x); if (old) seen.push(id); } finally { try { f && f.close && f.close(); } catch (z) {} }
        if (sum.files % 10 === 0) onProgress({ ...sum, current: p, errors: sum.errors.length });
        if (shouldCancel()) { sum.cancelled = true; break; }
      }
      if (sum.cancelled) break;
    }
    // Remove vanished tracks only after a COMPLETE and TRUSTWORTHY scan: not cancelled/limited, no folder that could not be listed, and not an empty result for a source that had tracks (drive unplugged, share offline).
    const had = library.tracks ? Array.from(library.tracks.values()).filter(t => t.src === src).length : 0;
    if (!sum.cancelled && !sum.limited && !sum.unreadable && !(seen.length === 0 && had > 0)) sum.removed = library.removeMissing(src, seen); else if (!sum.cancelled && !sum.limited) sum.kept = 'removal skipped: ' + (sum.unreadable ? 'some folders could not be read' : 'scan found nothing');
    sum.ms = Date.now() - t0; onProgress({ ...sum, current: '', errors: sum.errors.length, done: true }); return sum;
  }
  const S = { scan, AUDIO, META_VER };
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else (self.G2P = self.G2P || {}).scanner = S;
})();
