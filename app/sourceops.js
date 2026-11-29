// Network sources on top of the controller: discover/add DLNA servers and WebDAV shares, scan them into the library, remove them, and describe their tracks to the playback service.
// DLNA tracks are played by the speaker straight from the server (`direct`); WebDAV tracks go through the TV service, which logs in for the speaker (`remote`).
(function () {
  const { Controller, http } = self.G2P.controller; const { ssdp, upnp, dlna: DL, webdav: WD, scanner: SCN, sources: SRC } = self.G2P;
  const binary = async ({ url, headers = {}, timeoutMs = 20000 }) => { const c = new AbortController(), t = setTimeout(() => c.abort(), timeoutMs); try { const r = await fetch(url, { headers, signal: c.signal }); const buf = new Uint8Array(await r.arrayBuffer()); return { status: r.status, headers: {}, bytes: buf }; } finally { clearTimeout(t); } };
  const io = { text: http, bytes: binary }; const DL_CAP_LS = 9000, DL_CAP_IDB = 40000;   // ~500 B per network track (compact index, long URLs) in the 4.5 MB localStorage index => ~9.400 tracks; see docs/KNOWN_LIMITATIONS.md
  Object.assign(Controller.prototype, {
    _netIo: io,
    // A track read from the TV's own storage (USB/internal) must be opened and probed before playing. DLNA/WebDAV tracks are not on the TV: the speaker (or the service proxy) fetches them.
    _isLocalFile(t) { return t.src !== undefined && t.file === undefined && !SRC.isRemoteSrc(t.src); },
    // ---- describing network tracks for the playback service
    _remoteTrack(t) {
      const src = String(t.src || ''); if (!SRC.isRemoteSrc(src)) return null; const base = { id: t.id, ext: t.fmt, mime: t.mime || self.G2P.avtransport.mimeFor('x.' + t.fmt), pn: '', title: t.title, artist: t.artist, album: t.album, dur: t.dur };
      if (/^dlna:/.test(src)) return t.url ? Object.assign(base, { direct: t.url }) : null;
      const s = this.netSources.byKey(src); if (!s) return null;
      if (s.type === 'cloud') return t.ref ? Object.assign(base, { remote: { url: self.G2P.cloud.fileUrl(s.provider, t.ref), auth: 'cloud:' + s.id } }) : null;
      const fsx = WD.makeFs({ baseUrl: s.url, user: s.user, pass: s.pass, io }); return Object.assign(base, { remote: { url: fsx.urlFor(t.path), auth: fsx.authHeader() } });
    },
    // ---- DLNA
    // Find media servers (SSDP) that offer ContentDirectory. Returns [{udn,name,location,controlUrl,serviceType,added}]
    async discoverMediaServers() {
      const m = await this._rpc({ type: 'search', targets: DL.SERVER_TARGETS, mcast: true, unicast: [], timeoutMs: 5000 }); const texts = this.ssdpBuf.get(m.id) || []; this.ssdpBuf.delete(m.id);
      const found = ssdp.dedupe(texts.map(ssdp.parseResponse).filter(Boolean)).slice(0, 16), out = [];
      await Promise.all(found.map(async r => { try { const res = await http({ url: r.location, timeoutMs: 4000 }); if (res.status !== 200) return; const d = upnp.parseDeviceDescription(res.body, r.location), cd = upnp.findService(d, 'ContentDirectory'); if (!cd) return;
        out.push({ udn: d.udn, name: d.friendlyName || d.model || r.location, location: r.location, controlUrl: cd.controlUrl, serviceType: cd.type, added: this.netSources.list().some(x => x.type === 'dlna' && x.udn === d.udn) }); } catch (e) {} }));
      return out.sort((a, b) => a.name.localeCompare(b.name));
    },
    addDlnaServer(info) { try { const id = this.netSources.add({ type: 'dlna', name: info.name, udn: info.udn, location: info.location, controlUrl: info.controlUrl, serviceType: info.serviceType }); this.toast('Đã thêm máy chủ: ' + info.name); this._emit(); return id; } catch (e) { this.toast(e.message === 'sources: already added' ? 'Máy chủ này đã có' : 'Không thêm được: ' + e.message); return null; } },
    // ---- WebDAV: prove the login works (list the root) before saving
    async addWebdav({ name, url, user, pass }) {
      let fsx; try { fsx = WD.makeFs({ baseUrl: url, user, pass, io }); } catch (e) { this.toast('Địa chỉ không hợp lệ (cần http://… hoặc https://…)'); return null; }
      this.toast('Đang kết nối tới ' + url + '…', 15000); try { await fsx.list(''); } catch (e) { this.toast('Không kết nối được: ' + String(e.message).replace(/^webdav: /, ''), 8000); return null; }
      try { const host = (/^https?:\/\/([^/:]+)/i.exec(url) || [0, 'WebDAV'])[1]; const id = this.netSources.add({ type: 'webdav', name: name || host, url, user, pass }); this.toast('Đã thêm nguồn WebDAV'); this._emit(); return id; } catch (e) { this.toast(e.message === 'sources: already added' ? 'Nguồn này đã có' : 'Không thêm được: ' + e.message); return null; }
    },
    // ---- scanning (shares the `scan` state shown on the Sources screen)
    async scanNetSource(id) {
      const s = this.netSources.get(id); if (!s) return; const DL_CAP = (this.storeInfo ? this.storeInfo() : {}).backend === 'indexeddb' ? DL_CAP_IDB : DL_CAP_LS; if (this.scan.running) return this.toast('Đang quét, hãy đợi hoặc hủy'); const src = SRC.srcKey(s);
      this.scan = { running: true, label: s.name, progress: { files: 0, tracks: 0, dirs: 0 }, summary: null, cancel: false }; this._emit(); let sum;
      try {
        if (s.type === 'dlna') {
          let svc = { type: s.serviceType, controlUrl: s.controlUrl };
          try { const res = await http({ url: s.location, timeoutMs: 4000 }); if (res.status === 200) { const d = upnp.parseDeviceDescription(res.body, s.location), cd = upnp.findService(d, 'ContentDirectory'); if (cd) { svc = { type: cd.type, controlUrl: cd.controlUrl }; this.netSources.updateDlna(id, cd.controlUrl, s.location); } } } catch (e) {}   // the control port can change after the server restarts
          const r = await DL.crawl({ browse: DL.makeBrowse(svc, http), src, limits: { maxTracks: DL_CAP }, shouldCancel: () => this.scan.cancel, onProgress: p => { this.scan.progress = { files: p.containers, tracks: p.tracks, dirs: p.containers }; this._emit(); } });
          sum = r.summary; const had = Array.from(this.lib.tracks.values()).filter(t => t.src === src).length; const keep = [];
          for (const t of r.tracks) { const rec = this.lib.upsert(t); keep.push(rec.id); }
          // same safety rule as the USB scanner: remove vanished tracks only after a complete scan that read everything and found something
          if (!sum.cancelled && !sum.limited && !sum.errors.length && !(keep.length === 0 && had > 0)) sum.removed = this.lib.removeMissing(src, keep);
        } else {
          const fsx = s.type === 'cloud' ? await this._cloudFs(s) : WD.makeFs({ baseUrl: s.url, user: s.user, pass: s.pass, io });
          sum = await SCN.scan({ fs: fsx, src, library: this.lib, shouldCancel: () => this.scan.cancel, onProgress: p => { this.scan.progress = p; this._emit(); } });
        }
        if (s.type === 'cloud') await this._cloudSyncTokens(); sum.saved = this.lib.save(); this.netSources.setScan(id, sum); this.scan.summary = sum; if (this.log) this.log[sum.errors.length ? 'warn' : 'info']('scan', 'Quét ' + s.name + ': ' + sum.tracks + ' bài, ' + sum.errors.length + ' lỗi' + (sum.errors[0] ? ' — ' + sum.errors[0] : '') + (sum.limited ? ' (dừng: ' + sum.limited + ')' : ''));
        this.toast(sum.cancelled ? 'Đã hủy quét (giữ ' + sum.tracks + ' bài đã đọc)' : 'Quét xong ' + s.name + ': ' + sum.tracks + ' bài' + (sum.errors.length ? ', ' + sum.errors.length + ' lỗi' : '') + (sum.duplicates ? ', bỏ ' + sum.duplicates + ' bài trùng' : '') + (sum.view === 'folders' ? ' (theo cây thư mục của máy chủ)' : '') + (sum.limited ? ' — DỪNG vì ' + ({ tracks: 'đạt giới hạn ' + DL_CAP + ' bài mạng của chỉ mục (các bài còn lại chưa vào thư viện)', time: 'hết thời gian quét (quét lại để lấy tiếp)', containers: 'quá nhiều thư mục' }[sum.limited] || sum.limited) : '') + (sum.saved.ok ? '' : ' — KHÔNG lưu được chỉ mục (' + sum.saved.reason + ')'), 8000);
      } catch (e) { this.scan.summary = { errors: [String(e && e.message || e).replace(/Basic [A-Za-z0-9+/=]+/g, '***')], tracks: 0 }; this.toast('Quét lỗi: ' + String(e && e.message || e), 8000); }
      this.scan.running = false; this._emit();
    },
    renameNetSource(id, name) { try { this.netSources.rename(id, name); this._emit(); } catch (e) { this.toast('Tên không hợp lệ'); } },
    // Remove the source and every track it contributed (favourites/playlist entries for those tracks go too)
    removeNetSource(id) { const s = this.netSources.get(id); if (!s) return; const src = SRC.srcKey(s); const n = this.lib.removeMissing(src, []); this.netSources.remove(id); this.lib.save(); this.lib.saveUser(); this.toast('Đã xóa nguồn ' + s.name + (n ? ' và ' + n + ' bài' : '')); this._emit(); },
    netSourceList() { return this.netSources.list().map(x => Object.assign(x, { tracks: Array.from(this.lib.tracks.values()).filter(t => t.src === x.src).length })); },
  });
})();
