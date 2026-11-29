// Cloud sources (OneDrive / Google Drive) on top of the controller. Sign-in happens on the user's phone (QR code -> page served by the TV service); the TV service holds the tokens
// in memory, refreshes them, adds the Bearer header, and streams the original file bytes to the speaker. This module only pairs, registers accounts with the service and scans.
(function () {
  const { Controller, http } = self.G2P.controller; const { cloud: CL, scanner: SCN, sources: SRC } = self.G2P;
  const b64ToBytes = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const NEED_V = 5;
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
    cloudRelogin(id, res) { this.netSources.updateCloud(id, res); this._cloudReg = null; this.toast('Đã đăng nhập lại'); this._emit(); },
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
    async _cloudFs(s) { await this._cloudEnsure(); return CL.makeFs({ provider: s.provider, io: this._cloudIo(s.id) }); },
  });
})();
