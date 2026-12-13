// Cloud sources (OneDrive / Google Drive) on top of the controller. Sign-in happens on the user's phone (QR code -> page served by the TV service); the TV service holds the tokens
// in memory, refreshes them, adds the Bearer header, and streams the original file bytes to the speaker. This module only pairs, registers accounts with the service and scans.
(function () {
  const { Controller, http } = self.G2P.controller; const { cloud: CL, scanner: SCN, sources: SRC } = self.G2P;
  const b64ToBytes = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const NEED_V = 5; const ART_NAMES = [/^cover\.(jpe?g|png)$/i, /^folder\.(jpe?g|png)$/i, /^front\.(jpe?g|png)$/i, /^album(art)?(small|large)?\.(jpe?g|png)$/i, /^(art|artwork|thumb)\.(jpe?g|png)$/i]; const SKIP_DIR = /^(\.|\$|System Volume Information|lost\+found|RECYCLE)/i;
  Object.assign(Controller.prototype, {
    async _cloudSvc(min) { const svc = await this.ensureService(); if (!svc) throw new Error('Dịch vụ nền của ứng dụng chưa chạy'); if (svc.version < (min || NEED_V)) throw new Error('Dịch vụ nền là bản cũ (v' + svc.version + '). Hãy thoát hẳn ứng dụng rồi mở lại.'); return svc; },
    async _cloudCall(path, body, minV) {
      const svc = await this._cloudSvc(minV); const get = body === undefined; const r = await http({ url: 'http://127.0.0.1:' + svc.port + path, method: get ? 'GET' : 'POST', headers: get ? {} : { 'Content-Type': 'application/json' }, body: get ? undefined : JSON.stringify(body), timeoutMs: 15000 });
      let j = null; try { j = JSON.parse(r.body); } catch (e) {} if (r.status !== 200) { const e = new Error((j && j.error) || 'HTTP ' + r.status); e.status = r.status; throw e; } return j;
    },
    // ---- online cover search (service v6): q = text typed by the user, hints = {artist, album} when the tags are known
    artSearch(q, hints) { return this._cloudCall('/api/art/search', Object.assign({ q }, hints || {}), 6); },
    setCover(scope, t, url) { const ok = this.covers.set(scope, t, url); this._emit(); return ok; },
    clearCover(t) { const s = this.covers.clear(t); this._emit(); return s; },
    // ---- pairing from a phone: returns {token, url, ips}; the URL is what the QR code encodes
    async cloudPairNew(provider, lang) {
      const j = await this._cloudCall('/api/cloud/pair/new', { provider, lang }), svc = this.svc, spk = this.selected && this.selected.ip, net = ip => String(ip).split('.').slice(0, 3).join('.');
      const ip = (spk && j.ips.find(x => net(x) === net(spk))) || j.ips[0]; if (!ip) throw new Error('TV chưa có địa chỉ mạng LAN (cần kết nối Wi-Fi/Ethernet)');
      return { token: j.token, ips: j.ips, url: 'http://' + ip + ':' + svc.port + j.path + '?lang=' + encodeURIComponent(lang || 'vi') };
    },
    _lanUrl(j, query) { const svc = this.svc, spk = this.selected && this.selected.ip, net = ip => String(ip).split('.').slice(0, 3).join('.'); const ip = (spk && j.ips.find(x => net(x) === net(spk))) || j.ips[0]; if (!ip) throw new Error('TV chưa có địa chỉ mạng LAN (cần kết nối Wi-Fi/Ethernet)'); return 'http://' + ip + ':' + svc.port + j.path + (query || ''); },
    // ---- backup / restore through the phone (see core/backup.js)
    async backupPrepare() { try { this.lib.saveUser(); } catch (e) {} const json = JSON.stringify(self.G2P.backup.collect(localStorage)); const j = await this._cloudCall('/api/backup/prepare', { json }); return { token: j.token, url: this._lanUrl(j), bytes: json.length }; },
    async restoreNew(lang) { const j = await this._cloudCall('/api/backup/receive-new', { lang }); return { token: j.token, url: this._lanUrl(j, '?lang=' + encodeURIComponent(lang || 'vi')) }; },
    restorePoll(token) { return this._cloudCall('/api/backup/receive/' + token); },
    restoreCheck(text) { return self.G2P.backup.validate(text); },
    restoreApply(backup) { const r = self.G2P.backup.apply(localStorage, backup); if (this.log) this.log[r.ok ? 'info' : 'error']('backup', r.ok ? 'Đã khôi phục dữ liệu từ bản sao lưu' : 'Khôi phục lỗi: ' + r.error); return r; },
    cloudPairPoll(token) { return this._cloudCall('/api/cloud/pair/' + token); },
    cloudPairCancel(token) { return this._cloudCall('/api/cloud/pair/' + token + '/cancel', {}).catch(() => {}); },
    // result = {provider, clientId, clientSecret, tenant, refreshToken, who}
    cloudAddFromPair(res) {
      try { const base = CL.PROVIDERS[res.provider].name, id = this.netSources.add({ type: 'cloud', name: base + (res.who ? ' – ' + res.who : ''), provider: res.provider, clientId: res.clientId, clientSecret: res.clientSecret, tenant: res.tenant, refreshToken: res.refreshToken, who: res.who });
        this.toast('Đã thêm ' + base); this._emit(); return id; } catch (e) { this.toast(e.message === 'sources: already added' ? 'Tài khoản này đã có' : 'Không thêm được: ' + e.message); return null; }
    },
    cloudRelogin(id, res) { this.netSources.updateCloud(id, res); this._cloudReg = null; if (this._lazyFs) { delete this._lazyFs[id]; delete this._lazyDone[id]; } this.toast('Đã đăng nhập lại'); this._emit(); },
    // ---- accounts known to the service (it forgets them when it restarts)
    async _cloudEnsure() {
      const svc = await this._cloudSvc(), key = svc.port + ':' + svc.started; if (!this._cloudReg || this._cloudReg.key !== key) this._cloudReg = { key, ids: new Set() };
      for (const s of this.netSources.list_.filter(x => x.type === 'cloud')) { if (this._cloudReg.ids.has(s.id)) continue; await this._cloudCall('/api/cloud/register', { id: s.id, provider: s.provider, clientId: s.clientId, clientSecret: s.clientSecret, tenant: s.tenant, refreshToken: s.refreshToken }); this._cloudReg.ids.add(s.id); }
    },
    async _cloudSyncTokens() { try { const j = await this._cloudCall('/api/cloud/tokens'); for (const t of j.tokens) { const s = this.netSources.get(t.id); if (s && s.type === 'cloud' && t.refreshToken && t.refreshToken !== s.refreshToken) this.netSources.updateCloud(t.id, { refreshToken: t.refreshToken }); } } catch (e) {} },
    _cloudIo(id) {
      const call = (r, bytes) => this._cloudCall('/api/cloud/fetch', { id, url: r.url, method: r.method, headers: r.headers, timeoutMs: r.timeoutMs, bytes });
      return { text: async r => { const j = await call(r, false); return { status: j.status, body: j.body }; }, bytes: async r => { const j = await call(r, true); return { status: j.status, headers: {}, bytes: b64ToBytes(j.b64) }; } };
    },
    // ---- lazy browsing: a cloud folder is read only when the user opens it (no full scan). Files become bare records (title = file name) shown in the Folders tab; Full scan ("Quét") still fills Albums/Artists with tags.
    lazyRev: 0,
    isLazy(src) { const s = this.netSources.byKey(src); return !!s && s.type === 'cloud' && s.lazy !== false; },
    lazySrcs() { return this.netSources.list().filter(x => x.type === 'cloud' && x.lazy !== false).map(x => x.src); },
    lazyBusy(src, dir) { return !!(this._lazyBusy && this._lazyBusy[src + '|' + dir]); },
    async lazyOpen(src, dir, force) {
      dir = dir || ''; if (!this.isLazy(src)) return; const key = src + '|' + dir; this._lazyBusy = this._lazyBusy || {}; if (this._lazyBusy[key] || (!force && this.lib.lazyListed(src, dir))) return;
      const s = this.netSources.byKey(src); this._lazyBusy[key] = 1; this.lazyRev++; this._emit(); this._lazyFs = this._lazyFs || {}; this._lazyDone = this._lazyDone || {};
      try {
        const fsx = this._lazyFs[s.id] || (this._lazyFs[s.id] = await this._cloudFs(s)), done = this._lazyDone[s.id] || (this._lazyDone[s.id] = new Set()), parts = dir ? dir.split('/') : [];
        for (let i = 0; i <= parts.length; i++) {   // a folder id is only known after its parent was listed in this session
          const d = parts.slice(0, i).join('/'); if (i < parts.length && done.has(d)) continue;
          const entries = await fsx.list(d), names = [], keep = []; let art = null, rank = 99;
          for (const e of entries) { if (e.isDir) { if (!SKIP_DIR.test(e.name)) names.push(e.name); continue; }
            { const k = ART_NAMES.findIndex(re => re.test(e.name)); if (k >= 0 && k < rank && e.ref && e.size >= 16 && e.size <= 4 * 1024 * 1024) { rank = k; art = { ref: e.ref, size: e.size }; } } const x = ((/\.([a-z0-9]+)$/i.exec(e.name) || [])[1] || '').toLowerCase(); if (!SCN.AUDIO.has(x) || e.name.startsWith('._')) continue;
            const rec = this.lib.upsertLazy({ src, path: (d ? d + '/' : '') + e.name, name: e.name, title: e.name.replace(/\.[^.]+$/, ''), format: x, size: e.size, mtime: e.mtime || 0, ref: e.ref }); keep.push(rec.id); }
          this.lib.setLazyDirs(src, d, names, keep, art); done.add(d);
          if (i === parts.length) this._lazyPrefetch(src, dir, s.id, names);
        }
        await this._cloudSyncTokens(); this.lib.save();
      } catch (e) { delete this._lazyFs[s.id]; delete this._lazyDone[s.id]; this.toast('Không đọc được thư mục: ' + String(e && e.message || e).replace(/^cloud: /, ''), 8000); if (this.log) this.log.warn('scan', 'Đọc thư mục ' + s.name + '/' + dir + ': ' + (e && e.message)); }
      delete this._lazyBusy[key]; this.lazyRev++; this._emit();
    },
    // folder tiles need the picture that sits in each sub-folder: read up to 24 of them in the background (one at a time), cheaper than a scan
    async _lazyPrefetch(src, dir, id, names) {
      const my = this._lazyPf = (this._lazyPf || 0) + 1; const fsx = this._lazyFs && this._lazyFs[id], done = this._lazyDone && this._lazyDone[id]; if (!fsx || !done) return; let n = 0;
      for (const nm of names) { if (this._lazyPf !== my || n >= 24) return; const d = (dir ? dir + '/' : '') + nm; if (this.lib.lazyListed(src, d)) continue; n++;
        try { const entries = await fsx.list(d), nn = [], keep = []; let art = null, rank = 99;
          for (const e of entries) { if (e.isDir) { if (!SKIP_DIR.test(e.name)) nn.push(e.name); continue; } const k = ART_NAMES.findIndex(re => re.test(e.name)); if (k >= 0 && k < rank && e.ref && e.size >= 16 && e.size <= 4 * 1024 * 1024) { rank = k; art = { ref: e.ref, size: e.size }; }
            const x = ((/\.([a-z0-9]+)$/i.exec(e.name) || [])[1] || '').toLowerCase(); if (!SCN.AUDIO.has(x) || e.name.startsWith('._')) continue; keep.push(this.lib.upsertLazy({ src, path: d + '/' + e.name, name: e.name, title: e.name.replace(/\.[^.]+$/, ''), format: x, size: e.size, mtime: e.mtime || 0, ref: e.ref }).id); }
          this.lib.setLazyDirs(src, d, nn, keep, art); done.add(d); this.lazyRev++; this._emit(); } catch (e) { return; } }
    },
    async _cloudFs(s) { await this._cloudEnsure(); return CL.makeFs({ provider: s.provider, io: this._cloudIo(s.id) }); },
  });
})();
