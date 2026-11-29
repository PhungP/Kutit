// Lyrics on demand: a .lrc/.txt next to the audio file, else lyrics embedded in the file. Network (DLNA) tracks have none. Nothing is stored in the library index and nothing is invented.
(function () {
  const { Controller } = self.G2P.controller; const { lyrics: LY, tags: TG, tvfs, webdav: WD } = self.G2P; const MAX_SIDECAR = 512 * 1024;
  const NONE = 'Không tìm thấy lời bài hát (cần tệp .lrc/.txt cùng tên cạnh bài, hoặc lời nhúng trong tệp).';
  Object.assign(Controller.prototype, {
    async loadLyrics(track) {
      if (!track) return { found: false, reason: 'Chưa có bài đang phát.' };
      if (this._lyr && this._lyr.id === track.id) return this._lyr.v;
      let v; try { v = await this._findLyrics(track); } catch (e) { v = { found: false, reason: 'Không đọc được lời bài hát: ' + String(e && e.message || e) }; }
      this._lyr = { id: track.id, v }; return v;
    },
    async _lyricsFs(track) {
      const src = String(track.src || '');
      if (/^dav:/.test(src)) { const s = this.netSources && this.netSources.byKey(src); if (!s) return null; return WD.makeFs({ baseUrl: s.url, user: s.user, pass: s.pass, io: this._netIo }); }
      if (/^(vol:|removable)/.test(src)) { let label = this.labelOf(src); if (!label) { await this.refreshStorages(); label = this.labelOf(src); } return label ? tvfs.makeFs(label) : null; }
      return null;
    },
    async _findLyrics(track) {
      if (/^dlna:/.test(String(track.src || ''))) return { found: false, reason: 'Máy chủ DLNA không cung cấp lời bài hát.' };
      if (/^cloud:/.test(String(track.src || ''))) return { found: false, reason: 'Nguồn đám mây chưa hỗ trợ lời bài hát.' };
      const fsx = await this._lyricsFs(track); if (!fsx) return { found: false, reason: 'Nguồn của bài này đang không sẵn sàng.' };
      for (const p of LY.sidecarPaths(track.path)) {
        let f; try { f = await fsx.open(p); } catch (e) { continue; }
        try { if (f.size > MAX_SIDECAR) continue; const text = LY.decode(await f.read(0, f.size)); if (text.trim()) { const r = LY.parse(text); if (r.lines.length) return Object.assign({ found: true, source: /\.lrc$/i.test(p) ? 'Tệp .lrc cạnh bài' : 'Tệp .txt cạnh bài' }, r); } } catch (e) { /* unreadable sidecar: try the next */ } finally { try { f.close && f.close(); } catch (e) {} }
      }
      let f; try { f = await fsx.open(track.path); } catch (e) { return { found: false, reason: NONE }; }
      try { const text = await TG.readLyrics(f.read, f.size, track.path); if (text) { const r = LY.parse(text); if (r.lines.length) return Object.assign({ found: true, source: 'Nhúng trong tệp' }, r); } } finally { try { f.close && f.close(); } catch (e) {} }
      return { found: false, reason: NONE };
    },
  });
})();
