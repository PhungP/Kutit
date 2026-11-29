// Diagnostics on top of the controller: app version, lifecycle events (the platform hides the app on Home / USB dialog / standby), network checks and the service logs.
(function () {
  const { Controller, http } = self.G2P.controller;
  Object.assign(Controller.prototype, {
    version: '?',
    // Installed package version: the platform API when present, else the packaged config.xml.
    async loadVersion() {
      try { const v = self.tizen && tizen.application && tizen.application.getCurrentApplication().appInfo.version; if (v) { this.version = String(v); this.log && this.log.info('app', 'Phiên bản ' + this.version); this._emit(); return this.version; } } catch (e) {}
      try { const r = await fetch('config.xml'); const t = await r.text(); const m = /<widget[^>]*\sversion="([^"]+)"/.exec(t); if (m) { this.version = m[1]; this.log && this.log.info('app', 'Phiên bản ' + this.version); this._emit(); } } catch (e) {}
      return this.version;
    },
    // The TV hides the UI app (Home, its own USB dialog, standby) and freezes its timers; log it and catch up immediately when it is visible again.
    onHidden() { this._hiddenAt = Date.now(); this.log && this.log.info('lifecycle', 'Ứng dụng bị ẩn (Home, hộp thoại hệ thống hoặc standby)'); },
    onVisible() { const gap = this._hiddenAt ? Math.round((Date.now() - this._hiddenAt) / 1000) : 0; this._hiddenAt = 0; this.log && this.log.info('lifecycle', 'Ứng dụng hiện lại' + (gap ? ' sau ' + gap + ' giây' : '')); if (this.mode === 'session' && this._sessionPoll) { try { this._sessionPoll(); } catch (e) {} } },
    // service side: the service's own log lines + the playback session events, as [{t (epoch ms or null), text, sev}]
    async serviceLog() {
      const svc = this.svc || await this.ensureService().catch(() => null); if (!svc) return { ok: false, error: 'Service nền không chạy.', items: [] }; const base = 'http://127.0.0.1:' + svc.port, items = []; let ok = false;
      const sev = m => (/error|fail|refused|denied|EARLY|reset|timeout|unreachable|too large|gone|not found/i.test(m) ? 'error' : /recover|retry|drop|paused|no next/i.test(m) ? 'warn' : 'info');
      try { const r = await http({ url: base + '/api/log', timeoutMs: 3000 }); if (r.status === 200) { ok = true; for (const l of (JSON.parse(r.body).log || [])) items.push({ t: null, text: String(l), sev: sev(l), src: 'service' }); } } catch (e) {}
      try { const r = await http({ url: base + '/api/session/events', timeoutMs: 3000 }); if (r.status === 200) { ok = true; for (const e of (JSON.parse(r.body).events || [])) items.push({ t: e.t, text: String(e.m), sev: sev(e.m), src: 'phiên phát' }); } } catch (e) {}
      return { ok, error: ok ? '' : 'Không đọc được nhật ký service.', items };
    },
    // Quick connectivity report: service, each saved speaker (description reachable?), TV address. Also written to the log.
    async runNetworkCheck() {
      const out = []; const t0 = Date.now(); out.push('Địa chỉ IP của TV: ' + (this.s.tvIp || 'chưa xác định (chưa phát lần nào)'));
      const svc = this.svc || await this.ensureService().catch(() => null);
      if (svc) { const t = Date.now(); try { const r = await http({ url: 'http://127.0.0.1:' + svc.port + '/api/status', timeoutMs: 2500 }); out.push((r.status === 200 ? '✔ ' : '✘ ') + 'Service nền cổng ' + svc.port + ': HTTP ' + r.status + ' (' + (Date.now() - t) + ' ms)'); } catch (e) { out.push('✘ Service nền không trả lời'); } } else out.push('✘ Service nền không chạy');
      for (const d of this.speakers.slice(0, 6)) { const t = Date.now(); try { const r = await http({ url: d.locationUrl, timeoutMs: 3000 }); out.push((r.status === 200 ? '✔ ' : '✘ ') + this.displayName(d) + ': HTTP ' + r.status + ' (' + (Date.now() - t) + ' ms)'); } catch (e) { out.push('✘ ' + this.displayName(d) + ': không trả lời'); } }
      if (!this.speakers.length) out.push('Chưa có loa nào được lưu.'); out.push('Mất ' + (Date.now() - t0) + ' ms'); this.log && this.log.info('net', 'Kiểm tra mạng: ' + out.filter(x => /^[✔✘]/.test(x)).length + ' mục, ' + out.filter(x => x[0] === '✘').length + ' lỗi'); return out;
    },
  });
})();
