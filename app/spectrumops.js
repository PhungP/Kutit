// Spectrum check of a track (see core/spectrum.js): read the start of the ORIGINAL file (local USB, DLNA, WebDAV or cloud), decode it with the browser's own decoder, analyse it.
// Nothing is transcoded for playback and nothing is stored; only the first LIMIT bytes are read (a whole file when it is smaller).
(function () {
  const { Controller } = self.G2P.controller; const { cloud: CL, webdav: WD, sources: SRC } = self.G2P;
  const LIMIT = 16 * 1024 * 1024, CHUNK = 4 * 1024 * 1024, UNDECODABLE = ['dsf', 'dff', 'wma'];
  const cat = parts => { let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
  Object.assign(Controller.prototype, {
    // -> Uint8Array: the first min(size, LIMIT) bytes of the track's file
    async _trackBytes(t, onStep) {
      const want = Math.min(t.size || LIMIT, LIMIT), parts = []; let got = 0; const src = String(t.src || '');
      let read;
      if (!SRC.isRemoteSrc(src)) { const o = await this._openFor(t.id); read = (off, n) => o.f.read(off, n); }
      else if (/^dlna:/.test(src)) { if (!t.url) throw new Error('bài không có địa chỉ'); read = async (off, n) => { const r = await this._netIo.bytes({ url: t.url, headers: { Range: 'bytes=' + off + '-' + (off + n - 1) }, timeoutMs: 30000 }); if (r.status !== 206 && r.status !== 200) throw new Error('HTTP ' + r.status); return r.status === 200 ? r.bytes.subarray(off, off + n) : r.bytes; }; }
      else { const s = this.netSources.byKey(src); if (!s) throw new Error('không thấy nguồn của bài');
        if (s.type === 'cloud') { if (!t.ref) throw new Error('bài không có mã tệp'); await this._cloudEnsure(); const io = this._cloudIo(s.id), url = CL.fileUrl(s.provider, t.ref); read = async (off, n) => { const r = await io.bytes({ url, headers: { Range: 'bytes=' + off + '-' + (off + n - 1) }, timeoutMs: 30000 }); if (r.status !== 206 && r.status !== 200) throw new Error('HTTP ' + r.status); return r.status === 200 ? r.bytes.subarray(off, off + n) : r.bytes; }; }
        else { const f = await WD.makeFs({ baseUrl: s.url, user: s.user, pass: s.pass, io: this._netIo }).open(t.path); read = (off, n) => f.read(off, n); } }
      while (got < want) { const n = Math.min(CHUNK, want - got), b = await read(got, n); if (!b || !b.length) break; parts.push(b); got += b.length; if (onStep) onStep(got, want); if (b.length < n) break; }
      if (!got) throw new Error('tệp rỗng'); return { bytes: cat(parts), truncated: !!(t.size && got < t.size) };
    },
    // -> {ok, res, verdict, truncated, mb} or {ok:false, error}
    async spectrumOf(t, onStep) {
      const S = self.G2P.spectrum, fmt = String(t.fmt || '').toLowerCase(); if (UNDECODABLE.indexOf(fmt) >= 0) return { ok: false, error: fmt === 'wma' ? 'Định dạng WMA không giải mã được trên TV.' : 'Định dạng DSD không phân tích được phổ tần bằng tiện ích này.' };
      try {
        const got = await this._trackBytes(t, onStep), Ctx = self.OfflineAudioContext || self.webkitOfflineAudioContext; if (!Ctx) return { ok: false, error: 'Trình duyệt của TV không có bộ giải mã âm thanh.' };
        const ctx = new Ctx(1, 2, Math.min(96000, Math.max(22050, t.sr || 44100))), ab = got.bytes.buffer.slice(got.bytes.byteOffset, got.bytes.byteOffset + got.bytes.length);
        const buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); });
        const ch = buf.numberOfChannels, mono = new Float32Array(buf.length), d0 = buf.getChannelData(0); if (ch > 1) { const d1 = buf.getChannelData(1); for (let i = 0; i < mono.length; i++) mono[i] = (d0[i] + d1[i]) / 2; } else mono.set(d0);
        await new Promise(r => setTimeout(r, 0)); const res = S.analyze(mono, buf.sampleRate), verdict = S.judge(res, t), gram = S.spectrogram(mono, buf.sampleRate);
        return { ok: true, res, verdict, gram, truncated: got.truncated, mb: Math.round(got.bytes.length / 104857.6) / 10, secs: Math.round(buf.length / buf.sampleRate) };
      } catch (e) { return { ok: false, error: String(e && e.message || e || 'lỗi giải mã') }; }
    },
    // ---- hide tracks / folders (kept in the index; see Library.hideTrack)
    _folderOf(t) { const p = String(t.path || ''), i = p.lastIndexOf('/'); return i > 0 ? p.slice(0, i) : ''; },
    hideTrackItem(t) { if (!t) return false; const ok = this.lib.hideTrack(t.id); this.lib.saveUser(); this._emit(); this.toast(ok ? 'Đã ẩn bài. Hiện lại ở Cài đặt → Thư viện → Bài và thư mục đã ẩn.' : 'Bài này đã được ẩn', 6000); return ok; },
    hideFolderOf(t) { if (!t) return false; const dir = this._folderOf(t); if (!dir) { this.toast('Bài nằm ở thư mục gốc: hãy ẩn riêng bài này'); return false; } return this.hideFolderPath(t.src, dir); },
    hideFolderPath(src, dir) { const ok = this.lib.hideFolder(src, dir); this.lib.saveUser(); this._emit(); this.toast(ok ? 'Đã ẩn thư mục. Hiện lại ở Cài đặt → Thư viện → Bài và thư mục đã ẩn.' : 'Thư mục này đã được ẩn', 6000); return ok; },
    unhideTrackItem(id) { this.lib.unhideTrack(id); this.lib.saveUser(); this._emit(); },
    unhideFolderPath(src, dir) { this.lib.unhideFolder(src, dir); this.lib.saveUser(); this._emit(); },
    unhideEverything() { const n = this.lib.unhideAll(); this.lib.saveUser(); this._emit(); this.toast(n ? 'Đã bỏ ẩn ' + n + ' mục' : 'Không có mục nào bị ẩn'); },
  });
})();
