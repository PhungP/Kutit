// Samsung TV filesystem adapter (main thread only: tizen.* is not available in Workers). Paths are relative to a storage label.
(function () {
  // Platform calls can hang (callbacks never fire) while the TV shows its own USB dialog / remounts: every call has a timeout.
  const P = (f, ms = 8000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('filesystem timeout')), ms); f(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); }); const FS = () => tizen.filesystem;
  const full = (label, p) => label + (p ? '/' + p : '');
  async function storages() { const s = await P((ok, no) => FS().listStorages(ok, no)); return s.map(x => ({ label: x.label, type: x.type, state: x.state })); }
  function makeFs(label) {
    return {
      async list(path) { const dir = await P((ok, no) => FS().resolve(full(label, path), ok, no, 'r')); const files = await P((ok, no) => dir.listFiles(ok, no)); return files.map(f => ({ name: f.name, isDir: !!f.isDirectory, size: f.fileSize || 0, mtime: f.modified ? +f.modified : 0 })); },
      async open(path) { const file = await P((ok, no) => FS().resolve(full(label, path), ok, no, 'r')); const st = await P((ok, no) => file.openStream('r', ok, no)); const size = file.fileSize;
        return { size, read: async (o, n) => { n = Math.max(0, Math.min(n, size - o)); if (!n) return new Uint8Array(0); st.position = o; return Uint8Array.from(st.readBytes(n)); }, close() { try { st.close(); } catch (e) {} } }; },
    };
  }
  async function probe(label) { const dir = await P((ok, no) => FS().resolve(label, ok, no, 'r')); await P((ok, no) => dir.listFiles(ok, no)); return true; }
  (self.G2P = self.G2P || {}).tvfs = { storages, makeFs, probe };
})();
