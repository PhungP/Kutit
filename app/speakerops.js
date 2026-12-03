// Speaker actions on top of the controller: reconnect, disconnect, favourite, default output, add by IP.
(function () {
  const { Controller, http } = self.G2P.controller; const upnp = self.G2P.upnp, av = self.G2P.avtransport;
  const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
  Object.assign(Controller.prototype, {
    // Re-read the description (new control port after a power cycle), fall back to SSDP, then prove the speaker answers a SOAP call.
    async reconnect(udn) {
      const d = this.reg.get(udn); if (!d) return false; this.toast('Đang kết nối lại với ' + this.displayName(d) + '…', 20000); let ok = false;
      try { const res = await http({ url: d.locationUrl, timeoutMs: 4000 }); if (res.status === 200) { this.reg.updateFromDescription(upnp.parseDeviceDescription(res.body, d.locationUrl)); ok = true; } } catch (e) {}
      if (!ok && udn === this.s.selectedUdn) ok = await this._rediscoverSpeaker();
      if (!ok) { await this.discover(d.ip ? [d.ip] : []); const n = this.reg.get(udn); ok = !!(n && n.available && n.misses === 0); }
      if (ok) { const cur = this.reg.get(udn), c = av.client({ services: cur.services }, http), t = c.hasAVTransport ? await c.transportInfo() : { ok: false };
        if (t.ok) { this.reg.setVerified(udn, 'soap', { source: 'soap', action: 'GetTransportInfo' }); this.reg.setAvailable(udn, true); if (udn === this.s.selectedUdn) { this._mkClient(); if (['Disconnected', 'Error'].includes(this.pb.state)) { this.pb.dispatch({ type: 'reset' }); this.pb.dispatch({ type: 'connect', renderer: udn }); this.pb.dispatch({ type: 'connected' }); } } this.toast('Đã kết nối lại: ' + this.displayName(cur) + ' (' + t.state + ')', 5000); this._emit(); return true; }
        ok = false; }
      try { this.reg.setAvailable(udn, false); } catch (e) {} this.toast('Chưa kết nối được. Kiểm tra loa đã bật và cùng mạng, rồi thử lại.', 7000); this._emit(); return false;
    },
    // Stop using the current speaker (playback stops); the speaker stays in the list.
    async disconnect() {
      if (!this.s.selectedUdn) return; const d = this.selected; let stopped = true;
      try { if (this.mode === 'session') { stopped = await this._sessionCmd('stop'); if (!stopped) stopped = await this._sessionCmd('pause'); } else await this.stop(true); } catch (e) { stopped = false; }   // the speaker must really stop; if it did not, say so
      if (this.mode === 'session') { clearInterval(this.stimer); this.mode = null; }
      this.s.selectedUdn = null; this.client = null; try { localStorage.removeItem('g2p.selected'); } catch (e) {} this.pb.dispatch({ type: 'reset' }); this.s.volume = null;
      this.toast(stopped ? 'Đã ngắt kết nối' + (d ? ' với ' + this.displayName(d) : '') + '. Chưa chọn loa nào.' : 'Đã ngắt kết nối nhưng KHÔNG dừng được loa' + (d ? ' ' + this.displayName(d) : '') + ' — loa có thể vẫn đang phát.', stopped ? 5000 : 10000); this._emit();
    },
    // Ask the speaker which formats it says it can play (ConnectionManager.GetProtocolInfo). Stored on the speaker; shown in Details. Returns {ok, mimes, error}.
    async readSinkProtocols(udn) {
      const d = this.reg.get(udn); if (!d) return { ok: false, error: 'unknown speaker' }; const cm = upnp.findService({ services: d.services || [] }, 'ConnectionManager'); if (!cm) return { ok: false, error: 'loa không có ConnectionManager' };
      const r = await upnp.call(cm, 'GetProtocolInfo', [], { http, timeoutMs: 8000, retries: 1 }); if (!r.ok) return { ok: false, error: r.kind === 'fault' ? 'UPnP ' + r.fault.code : r.kind === 'http' ? 'HTTP ' + r.status : String(r.error || r.kind) };
      const mimes = self.G2P.profiles.parseSink(r.values.Sink); this.reg.setSink(udn, mimes); this._emit(); return { ok: true, mimes };
    },
    setFavorite(udn, on) { this.reg.setFavorite(udn, on); this._emit(); },
    setDefaultSpeaker(udn) { this.reg.setDefault(udn); this.toast(udn ? 'Đã đặt làm loa mặc định' : 'Đã bỏ loa mặc định'); this._emit(); },
    // Add a speaker by IP when discovery cannot see it (unicast SSDP to that address).
    async addSpeakerByIp(ip) { ip = String(ip || '').trim(); if (!IPV4.test(ip)) { this.toast('Địa chỉ IP không hợp lệ (ví dụ 192.168.1.50)'); return false; } await this.discover([ip]); const d = this.reg.list().find(x => x.ip === ip); this.toast(d ? 'Đã tìm thấy: ' + this.displayName(d) : 'Không thấy loa nào ở ' + ip, 6000); return !!d; },
    // Google Cast speakers (service v8, multicast DNS): found here, kept in the registry (kind 'cast') and played through the service's Cast player. UPnP speakers are unchanged.
    async castScan() {
      const st = this.s.cast = this.s.cast || { scanning: false, list: [], note: '' }; if (st.scanning) return; st.scanning = true; st.note = 'Đang quét Google Cast…'; this._emit();
      try { const j = await this._cloudCall('/api/cast/scan?ms=4000', undefined, 8); st.list = (j && Array.isArray(j.devices) ? j.devices : []).slice(0, 40); for (const d of st.list) this.reg.upsertCast(d); this.reg.recordCastScan(st.list.map(d => 'cast:' + String(d.id || '').replace(/[^0-9A-Za-z._-]/g, '').slice(0, 64))); st.note = st.list.length ? st.list.length + ' thiết bị Google Cast' : 'Không thấy thiết bị Google Cast nào.'; }
      catch (e) { st.note = 'Quét Google Cast lỗi: ' + (e && e.message || e); }
      st.scanning = false; this._emit();
    },
    // Ordering for the speaker list: current, favourites, reachable, then the rest (name order inside each group)
    orderedSpeakers() { const sel = this.s.selectedUdn; const rank = d => (d.udn === sel ? 0 : this.reg.isFavorite(d.udn) ? 1 : d.available ? 2 : 3); return this.speakers.slice().sort((a, b) => rank(a) - rank(b)); },
  });
  Controller.IPV4 = IPV4;
})();
