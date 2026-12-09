// Diagnostics on top of the controller: app version, lifecycle events (the platform hides the app on Home / USB dialog / standby), network checks and the service logs.
(function () {
  const { Controller, http } = self.G2P.controller;
  Object.assign(Controller.prototype, {
    // ---- performance recorder: every 30 s the UI tells the service its JS heap and DOM size; the service samples itself (memory, CPU). Read back with perfReport().
    _diagStart() { if (this._diagTimer) return; this._diagTimer = setInterval(() => this._diagTick(), 30000); setTimeout(() => this._diagTick(), 4000); },
    async _diagPost(obj) { const svc = this.svc; if (!svc || svc.version < 7) return; try { await http({ url: 'http://127.0.0.1:' + svc.port + '/api/diag/ui', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj), timeoutMs: 3000 }); } catch (e) {} },
    _diagTick() { const pm = (typeof performance !== 'undefined' && performance.memory) || {}; return this._diagPost({ heapUsed: pm.usedJSHeapSize, heapTotal: pm.totalJSHeapSize, heapLimit: pm.jsHeapSizeLimit, nodes: document.getElementsByTagName('*').length, tracks: this.lib ? this.lib.size : 0 }); },
    reportStartup(m) { return this._diagPost({ startup: m }); },
    // -> text lines (Vietnamese; translated at display) or throws
    async perfReport() {
      const svc = await this.ensureService(); if (!svc) throw new Error('Dịch vụ nền chưa chạy'); if (svc.version < 7) throw new Error('Dịch vụ nền là bản cũ (v' + svc.version + '). Hãy thoát hẳn ứng dụng rồi mở lại.');
      const r = await http({ url: 'http://127.0.0.1:' + svc.port + '/api/diag', timeoutMs: 5000 }); if (r.status !== 200) throw new Error('HTTP ' + r.status); const s = self.G2P.perf.summarize(JSON.parse(r.body)), L = [];
      if (s.svc) { const v = s.svc; L.push('Dịch vụ nền: đã chạy ' + v.upMin + ' phút (mẫu trong ' + v.windowMin + ' phút)', (v.memSrc === 'v8-approx' ? 'RAM dịch vụ (ước lượng từ heap V8, TV không cho đọc RSS): ' : v.memSrc === 'none' ? 'RAM dịch vụ (không đọc được): ' : 'RAM dịch vụ: ') + v.rssNowMB + ' MB (đỉnh ' + v.rssPeakMB + ' MB), heap ' + v.heapNowMB + ' MB (đỉnh ' + v.heapPeakMB + ' MB)', 'CPU dịch vụ trung bình: ' + v.cpuPct + '% của một lõi; trễ vòng lặp lớn nhất ' + v.lagMaxMs + ' ms'); if (v.rssDriftMBh !== null) L.push('Xu hướng RAM dịch vụ: ' + (v.rssDriftMBh >= 0 ? '+' : '') + v.rssDriftMBh + ' MB mỗi giờ'); L.push('RAM TV: trống ' + v.freeMB + ' MB / tổng ' + s.totalMB + ' MB'); }
      if (s.ui) { const u = s.ui; L.push('Giao diện (JS heap): ' + u.heapNowMB + ' MB (đỉnh ' + u.heapPeakMB + ' MB, giới hạn ' + u.heapLimitMB + ' MB)', 'Phần tử DOM: ' + u.nodesNow + ' (đỉnh ' + u.nodesPeak + '), ' + u.tracks + ' bài trong thư viện'); if (u.heapDriftMBh !== null) L.push('Xu hướng heap giao diện: ' + (u.heapDriftMBh >= 0 ? '+' : '') + u.heapDriftMBh + ' MB mỗi giờ'); }
      if (s.startup) L.push('Khởi động: DOM sẵn sàng ' + s.startup.dclMs + ' ms, vẽ lần đầu ' + s.startup.firstRenderMs + ' ms, khởi tạo xong ' + s.startup.initDoneMs + ' ms');
      return L.length ? L : ['Chưa có số đo (đợi vài chục giây rồi thử lại).'];
    },
    version: '?',
    // Update notice: at most one GitHub request a day (a failed one is retried after an hour), a toast once per new version, and `updateInfo` for the Home card. Never installs anything.
    async fetchJson(url) { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000); try { const r = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal }); let json = null; try { json = await r.json(); } catch (e) { /* not JSON */ } return { status: r.status, json }; } finally { clearTimeout(t); } },
    async updateCheck(force) {
      if (!this._updTimer) this._updTimer = setInterval(() => this.updateCheck(), 6 * 3600000);
      const UP = self.G2P.updates; if (!UP || this._updBusy || !this.version || this.version === '?') return null; this._updBusy = true;
      try {
        let st = null; try { st = JSON.parse(localStorage.getItem('g2p.update.v1')); } catch (e) { /* none */ }
        const r = await UP.autoCheck({ state: st, now: Date.now(), enabled: this.settings.get('updateCheck'), force: !!force, repo: this.settings.get('updateRepo'), current: this.version, fetchJson: u => this.fetchJson(u) });
        if (r.checked) { try { localStorage.setItem('g2p.update.v1', JSON.stringify(r.state)); } catch (e) { /* full */ } if (r.state.error) this.log && this.log.warn('update', r.state.error); else this.log && this.log.info('update', 'Bản mới nhất: ' + r.state.version); }
        else if (r.notify) { try { localStorage.setItem('g2p.update.v1', JSON.stringify(r.state)); } catch (e) { /* full */ } }
        this.updateInfo = r.update; if (r.notify) { this.toast('Có bản mới ' + r.notify + '. Xem Cài đặt → Cập nhật để tải và cài.', 8000); this._emit(); } else if (r.checked) this._emit();
        return r;
      } finally { this._updBusy = false; }
    },
    // Installed package version: the platform API when present, else the packaged config.xml.
    async loadVersion() {
      try { const v = self.tizen && tizen.application && tizen.application.getCurrentApplication().appInfo.version; if (v) { this.version = String(v); this.log && this.log.info('app', 'Phiên bản ' + this.version); this._emit(); setTimeout(() => this.updateCheck(), 10000); return this.version; } } catch (e) {}
      try { const r = await fetch('config.xml'); const t = await r.text(); const m = /<widget[^>]*\sversion="([^"]+)"/.exec(t); if (m) { this.version = m[1]; this.log && this.log.info('app', 'Phiên bản ' + this.version); this._emit(); setTimeout(() => this.updateCheck(), 10000); } } catch (e) {}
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
