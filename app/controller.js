// Controller: owns workers, registry, playback state, queue. UI subscribes via on(). State shown to the user comes from speaker reports only.
(function () {
  const { ssdp, upnp, avtransport: av, registry: RG, playback: PB, queue: QU, library: LB, scanner: SCN, tvfs } = self.G2P;
  const CFG = { PORT: 8899, SERVICE_ID: 'GrapePlay1.media', SERVICE_PORTS: [8890, 8891, 8892, 8893, 8894, 8895, 8896, 8897, 8898, 8899] };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const http = async ({ url, method = 'GET', headers = {}, body, timeoutMs = 8000 }) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), timeoutMs); try { if (method === 'POST' && url.indexOf('http://127.0.0.1:') === 0) headers = Object.assign({ 'X-Kutit': '1' }, headers);   // the service refuses state-changing calls without it (audit K-1)
      const r = await fetch(url, { method, headers, body, signal: c.signal }); return { status: r.status, body: await r.text() }; } finally { clearTimeout(t); } };
  const BUNDLED = [{ id: 'bundled:tone', title: 'Âm thử 440 Hz', artist: 'KutitPlay', album: '', file: 'testtone.wav', ext: 'wav', mime: 'audio/wav', pn: '', dur: 3 }];   // tiny tone used by "Kiểm tra thiết bị"
  const PRESET_NAMES = ['Phòng khách', 'Phòng ngủ', 'Phòng làm việc', 'Bếp', 'Phòng nghe nhạc'];
  const ST_VN = { Idle: 'Sẵn sàng', Discovering: 'Đang tìm', Connecting: 'Đang kết nối', Preparing: 'Đang chuẩn bị', Playing: 'Đang phát', Paused: 'Tạm dừng', Stopped: 'Đã dừng', Buffering: 'Đang đệm', Seeking: 'Đang tua', Error: 'Lỗi', Disconnected: 'Mất kết nối' };

  class Controller {
    constructor() {
      this.listeners = []; this.reg = null; this.pb = new PB.Playback(); this.q = new QU.Queue(); this.sources = { bundled: BUNDLED };
      this.s = { scanning: false, scanNote: '', selectedUdn: null, tvIp: '', position: 0, duration: 0, volume: null, mute: null, track: null, toast: '', server: 'stopped', testLog: null };
      this.net = null; this.media = null; this.seq = 0; this.waiters = new Map(); this.ssdpBuf = new Map(); this.mediaWait = {}; this.client = null; this.timer = null; this.fails = 0; this.token = null; this.curSearch = null; this.lastReport = null; this.mediaReqs = [];
      this.pb.on(() => this._emit());
      this.lib = null; this.pls = null; this.offline = new Set(); this.openFiles = new Map(); this.scan = { running: false, label: '', progress: null, summary: null, cancel: false }; this.storages = [];
    }
    // where the big library index lives: IndexedDB (set up in main.js before init) or plain localStorage
    storeInfo() { const s = this.store; return s ? s.health() : { backend: 'localStorage', why: 'not-opened', error: '', pending: 0 }; }
    on(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter(f => f !== fn); }; }
    // Volume: remember the last value shown for the selected speaker, so the screen has it at once after a restart; the speaker's real value replaces it as soon as it answers (_refreshVolume / refreshAudio).
    _saveVol() { try { if (this.s.selectedUdn && this.s.volume !== null && this.s.volume !== undefined && this._lv !== this.s.selectedUdn + '|' + this.s.volume) { this._lv = this.s.selectedUdn + '|' + this.s.volume; localStorage.setItem('g2p.lastvol', JSON.stringify({ udn: this.s.selectedUdn, v: this.s.volume })); } } catch (e) {} }
    _loadVol(udn) { try { const o = JSON.parse(localStorage.getItem('g2p.lastvol') || 'null'); return o && o.udn === udn && typeof o.v === 'number' ? o.v : null; } catch (e) { return null; } }
    _emit() { this._saveVol(); for (const f of this.listeners) { try { f(); } catch (e) {} } }
    toast(m, ms = 4000) { if (this.log) { try { this.log.add(/lỗi|không (thể|được|phát|đọc|kết nối|dừng|thêm|xóa|tìm|sửa|thực hiện)|thất bại|mất kết nối|hỏng|từ chối|quá lớn|KHÔNG/i.test(String(m)) ? 'warn' : 'info', 'ui', m); } catch (e) {} } this.s.toast = m; this.s.toastWarn = /lỗi|không (thể|được|phát|đọc|kết nối|dừng|thêm|xóa|tìm|sửa|thực hiện)|thất bại|mất kết nối|hỏng|từ chối|quá lớn|KHÔNG/i.test(String(m)); this._emit(); clearTimeout(this._tt); this._tt = setTimeout(() => { this.s.toast = ''; this._emit(); }, ms); }
    get speakers() { return this.reg ? this.reg.list().filter(d => /MediaRenderer/.test(d.deviceType || '')) : []; }
    get selected() { return this.reg && this.s.selectedUdn ? this.reg.get(this.s.selectedUdn) : null; }
    displayName(d) { return d.userName || d.friendlyName || d.ip; }
    stateText() { if (this.s.recovering) return 'Đang nối lại loa'; return ST_VN[this.pb.state] || this.pb.state; }

    init() {
      this.log = self.G2P.applog.createLog({ store: localStorage }); this.settings = new self.G2P.settings.Settings(localStorage); this.log.info('app', 'Khởi động ứng dụng'); if (this.loadVersion) this.loadVersion();
      this.reg = new RG.Registry(localStorage); this.reg.upsertLocal(); this.netSources = new self.G2P.sources.Sources(localStorage); this.lib = new LB.Library(this.store || localStorage); this.pls = new LB.Playlists(localStorage); this.covers = new self.G2P.covers.Covers(localStorage); this.applyHidden(); try { const cl = this.netSources.list_.some(x => x.type === 'cloud'); if (Array.from(this.lib.tracks.values()).some(t => t.pic) || cl) this.ensureService().then(() => (cl ? this._cloudEnsure().then(() => this._emit()) : null)).catch(() => {}); } catch (e) {}   /* embedded USB covers come from the background service: start/find it now so the album grid has pictures before the first play */ setInterval(() => this._sweepFiles(), 2000); try { this.s.selectedUdn = localStorage.getItem('g2p.selected') || null; } catch (e) {}
      if (this.reg.defaultUdn && this.reg.get(this.reg.defaultUdn)) this.s.selectedUdn = this.reg.defaultUdn;   // user-chosen default speaker wins over the last-used one
      if (this.s.selectedUdn && !this.reg.get(this.s.selectedUdn)) this.s.selectedUdn = null;
      this._restoreQueue(); setInterval(() => this._saveQueue(), 5000);
      this.net = new Worker('workers/net.js'); this.media = new Worker('workers/media.js');
      this.net.onerror = e => this.toast('Lỗi luồng mạng: ' + e.message); this.media.onerror = e => this.toast('Lỗi máy chủ nhạc: ' + e.message);
      this.net.onmessage = e => { const m = e.data, w = this.waiters.get(m.id);
        if (m.type === 'ssdp') (this.ssdpBuf.get(m.id) || this.ssdpBuf.set(m.id, []).get(m.id)).push(m.text);
        else if (w && (m.type === 'search-done' || m.type === 'localip')) { this.waiters.delete(m.id); w.resolve(m); } else if (w && m.type === 'error') { this.waiters.delete(m.id); w.reject(new Error(m.message)); } };
      this.media.onmessage = e => { const m = e.data;
        if (m.type === 'req') this._onMediaReq(m); if (m.type === 'read') this._serveRead(m);
        if (this.mediaWait[m.type]) { this.mediaWait[m.type](m); delete this.mediaWait[m.type]; } if (m.type === 'listening') this.s.server = 'listening'; if (m.type === 'stopped') this.s.server = 'stopped'; };
      this.pb.dispatch({ type: 'reset' }); if (this.selected) { this.pb.dispatch({ type: 'connect', renderer: this.s.selectedUdn }); this.pb.dispatch({ type: 'connected' }); this._mkClient(); }
      setTimeout(() => { this._adoptSession().catch(() => {}); }, 800);
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.onHidden(); else this.onVisible(); });   // the TV's own USB dialog / other apps hide us; timers freeze meanwhile
      try { tizen.filesystem.addStorageStateChangeListener(() => { setTimeout(() => this.refreshStorages(), 1500); }); } catch (e) {}
      addEventListener('unload', () => { try { this.media.postMessage({ type: 'stop' }); } catch (e) {} });
      this.refreshStorages(); this._emit(); return this.discover();
    }
    _rpc(msg) { return new Promise((resolve, reject) => { const id = ++this.seq; this.waiters.set(id, { resolve, reject }); this.curSearch = msg.type === 'search' ? id : this.curSearch; this.net.postMessage({ ...msg, id }); }); }
    _once(t, ms) { return Promise.race([new Promise(r => { this.mediaWait[t] = r; }), sleep(ms).then(() => null)]); }
    _mkClient() { const d = this.selected; this.client = d && d.services.length ? av.client({ services: d.services }, http, { log: m => { try { this.log && this.log.info('upnp', 'Lệnh từ giao diện: ' + m); } catch (e) {} } }) : null; }

    // ---- discovery (cancellable, bounded)
    async discover(extraIps = []) {
      if (this.s.scanning) return; this.s.scanning = true; this.s.scanNote = 'Đang tìm loa…'; this._emit();
      try {
        const known = this.reg.list().filter(d => d.kind !== 'cast' && d.kind !== 'local').map(d => d.ip).filter(Boolean).concat(extraIps);
        const run = async (mcast, unicast, ms) => { const m = await this._rpc({ type: 'search', targets: ssdp.TARGETS, mcast, unicast, timeoutMs: ms }); const t = this.ssdpBuf.get(m.id) || []; this.ssdpBuf.delete(m.id); return t.map(ssdp.parseResponse).filter(Boolean); };
        const a = await run(true, known, 5000); if (this.s.scanning === false) return;
        const all = ssdp.dedupe(a); for (const r of all) this.reg.seenViaSsdp(r); this.reg.recordScan(all.map(r => r.udn));
        const cand = all.filter(r => /MediaRenderer/.test(r.st) || known.includes(ssdp.ipOf(r.location))).slice(0, 12);
        await Promise.all(cand.map(async r => { try { const res = await http({ url: r.location, timeoutMs: 4000 }); if (res.status !== 200) return; this.reg.updateFromDescription(upnp.parseDeviceDescription(res.body, r.location)); } catch (e) {} }));
        const n = this.speakers.filter(d => d.available).length; this.s.scanNote = n ? n + ' loa khả dụng' : 'Không tìm thấy loa. Hãy bật loa và thử lại.';
        if (this.s.selectedUdn) { this._mkClient(); this._clearStaleSession(); }
      } catch (e) { this.s.scanNote = 'Quét lỗi: ' + (e && e.message || e); }
      this.s.scanning = false; this._emit();
    }
    // After an app restart/crash the speaker can keep pointing at a dead stream of ours. Measured: the JBL then sits in PAUSED_PLAYBACK and
    // IGNORES Stop and an empty URI; only starting a new track clears it. So we only tell the user; we do not send ineffective commands.
    async _clearStaleSession() {
      const d = this.selected; if (!d || !this.client || !this.client.hasAVTransport) return;
      try { const ip = (await this._rpc({ type: 'localip', target: d.ip })).ip; const mi = await this.client.mediaInfo(); const uri = (mi.ok && mi.values.CurrentURI) || '';
        if (uri.startsWith('http://' + ip + ':' + CFG.PORT + '/m/')) { const t = await this.client.transportInfo(); if (t.ok && t.state !== 'STOPPED' && t.state !== 'NO_MEDIA_PRESENT') this.toast('Loa còn giữ phiên phát cũ (' + t.state + '). Hãy phát một bài mới để dọn.', 8000); } }
      catch (e) { /* speaker offline: nothing to report */ }
    }
    cancelScan() { if (!this.s.scanning) return; this.s.scanning = false; this.s.scanNote = 'Đã hủy quét'; if (this.curSearch) this.net.postMessage({ type: 'cancel', id: this.curSearch }); this._emit(); }

    // ---- speaker management
    select(udn) { const d = this.reg.get(udn); if (!d) return;
      // a session is still playing on the previous speaker: stop it, and stop mirroring it (otherwise it keeps playing, and its status is shown for, and blamed on, the NEW speaker; audit P2-1)
      if (this.s.selectedUdn && this.s.selectedUdn !== udn && this.mode === 'session') { this._svcPost('/api/session/cmd', { cmd: 'stop' }).catch(() => {}); this.mode = null; clearInterval(this.stimer); }
      this.s.selectedUdn = udn; try { localStorage.setItem('g2p.selected', udn); } catch (e) {}
      this.pb.dispatch({ type: 'reset' }); this.pb.dispatch({ type: 'connect', renderer: udn }); this.pb.dispatch({ type: 'connected' }); this._mkClient(); this.s.volume = this._loadVol(udn); this.toast('Đã chọn loa: ' + this.displayName(d)); this._refreshVolume(); }
    rename(udn, name) { this.reg.rename(udn, name); this._emit(); }
    forget(udn) { if (udn === this.s.selectedUdn) { this.stop(true); this.s.selectedUdn = null; this.client = null; try { localStorage.removeItem('g2p.selected'); } catch (e) {} this.pb.dispatch({ type: 'reset' }); } this.reg.forget(udn); this._emit(); }
    verification(d) { return this.reg.summary(d.udn); }

    // ---- media service (Tizen background service, Node): keeps streaming while this UI is hidden. The Worker server stays only as a fallback and for the bundled sample.
    async _probeService() { let best = null; for (const p of CFG.SERVICE_PORTS) { try { const r = await http({ url: 'http://127.0.0.1:' + p + '/api/status', timeoutMs: 1200 }); if (r.status !== 200) continue; const j = JSON.parse(r.body); if (j.app === 'grape2play-media' && j.version >= 4 && !j.retired && (!best || j.version > best.version || (j.version === best.version && j.started > best.started))) best = { port: p, version: j.version, started: j.started, mounts: j.mounts }; } catch (e) {} } return best; }
    async ensureService() {
      if (this.svc) { try { const r = await http({ url: 'http://127.0.0.1:' + this.svc.port + '/api/status', timeoutMs: 1500 }); if (r.status === 200 && !JSON.parse(r.body).retired) return this.svc; } catch (e) {} this.svc = null; }   // a retired service is as good as gone (audit S2)
      let found = await this._probeService(); if (!found) { try { await new Promise((ok, no) => tizen.application.launch(CFG.SERVICE_ID, ok, no)); } catch (e) { this.svcError = String(e && e.message || e); return null; } for (let i = 0; i < 12 && !found; i++) { await sleep(700); found = await this._probeService(); } }
      this.svc = found; this.svcError = found ? '' : 'service did not answer'; this._emit(); return found;
    }
    async _volId(label) { if (this.volIds && label in this.volIds) return this.volIds[label]; this.volIds = this.volIds || {}; let id = ''; try { const es = await tvfs.makeFs(label).list(''); const m = es.filter(e => e.name.indexOf('.device_info_') === 0)[0]; if (m) id = m.name.slice('.device_info_'.length); } catch (e) { return ''; } this.volIds[label] = id; return id; }
    async _serveViaService(track) {
      const svc = await this.ensureService(); if (!svc) return null; const vol = String(track.src).indexOf('vol:') === 0 ? String(track.src).slice(4) : await this._volId(track.src);
      const r = await http({ url: 'http://127.0.0.1:' + svc.port + '/api/serve', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vol, rel: track.path, mime: track.mime, pn: track.pn, ext: track.ext }), timeoutMs: 4000 });
      if (this.svcToken) { http({ url: 'http://127.0.0.1:' + svc.port + '/api/revoke', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: this.svcToken }), timeoutMs: 2000 }).catch(() => {}); this.svcToken = null; }
      if (r.status !== 200) throw new Error('service refused: ' + (r.status === 404 ? 'file or drive not found' : 'HTTP ' + r.status));
      const j = JSON.parse(r.body); this.svcToken = j.token; return { path: j.path, port: svc.port, size: j.size };
    }

    // ---- media server (Worker fallback)
    async _ensureServer() {
      if (this.s.server === 'listening') return true; const d = this.selected; if (!d) return false;
      const ip = (await this._rpc({ type: 'localip', target: d.ip })).ip; this.s.tvIp = ip;
      this.media.postMessage({ type: 'start', port: CFG.PORT, subnet: this.s.tvIp.split('.').slice(0, 3).map(Number) }); const l = await this._once('listening', 5000); if (!l) throw new Error('Không mở được máy chủ nhạc trên TV'); this.s.server = 'listening'; return true;
    }
    _onMediaReq(m) { this.mediaReqs.push(m); if (this.mediaReqs.length > 50) this.mediaReqs.shift(); const d = this.selected;
      if (d && m.ip === d.ip && (m.status === 200 || m.status === 206)) { try { this.reg.setVerified(d.udn, 'mediaDelivery', { source: 'server-log', from: m.ip, status: m.status, method: m.method }); } catch (e) {} } }

    // ---- playback
    library() { return this.sources.bundled; }
    async playTrack(track, fromQueue) {
      const d = this.selected; if (!d) { this.toast('Hãy chọn loa trước'); return { ok: false, need: 'speaker' }; }
      if (!d.available) this.toast('Loa có thể đang tắt: đang thử kết nối…');
      const local = d.kind === 'local', cast = d.kind === 'cast' || local;   // Google Cast and the TV's own speakers: always played through the background service, never from the app
      if (!cast) { if (!this.client) this._mkClient(); if (!this.client || !this.client.hasAVTransport) { this.toast('Loa không hỗ trợ AVTransport'); return { ok: false }; } }
      if (cast) { const bad = this._codecRefusal(d, track); if (bad) { this.toast(bad, 8000); return { ok: false, error: 'format' }; } }   // codec compatibility per renderer; UPnP/DLNA renderers are not restricted here (their own profile check decides)
      if (cast && !this._svcCap(track)) { this.toast(local ? 'Loa TV chỉ phát được nhạc từ USB, DLNA, WebDAV hoặc đám mây.' : 'Loa Google Cast chỉ phát được nhạc từ USB, DLNA, WebDAV hoặc đám mây.', 8000); return { ok: false, error: 'source' }; }
      if (!fromQueue) this.q.set(this.queueSource || this.library(), track.id); if (this.lib && this.lib.get(track.id)) { this.lib.played(track.id); this.lib.saveUser(); }
      if (this._isLocalFile(track)) { try { const o = await this._openFor(track.id); await o.f.read(0, 16); this.offline.delete(track.src); } catch (e) { this.openFiles.delete(track.id); this.offline.add(track.src); this.applyHidden(); this.toast('Không đọc được tệp: nguồn "' + track.src + '" không còn (đã rút USB?)', 8000); this._emit(); return { ok: false, error: 'source offline' }; } }
      if (this._svcCap(track)) { try { const svc = await this.ensureService(); if (svc) { this.pb.dispatch({ type: 'play-request' }); const rp = this.resumePos && this.s.track && this.s.track.id === track.id ? this.resumePos : 0; this.resumePos = 0; return await this._sessionPlay(track, rp); } } catch (e) { if (!/service not available/.test(e.message)) { this.pb.dispatch({ type: 'error', message: String(e.message) }); this.toast('Không phát được: ' + e.message, 8000); return { ok: false, error: e.message }; } } }
      if (cast) { this.toast(local ? 'Loa TV cần dịch vụ nền của ứng dụng đang chạy. Hãy thoát hẳn ứng dụng rồi mở lại.' : 'Loa Google Cast cần dịch vụ nền của ứng dụng đang chạy. Hãy thoát hẳn ứng dụng rồi mở lại.', 8000); return { ok: false, error: 'service' }; }
      if (this.mode === 'session') { try { await this._svcPost('/api/session/cmd', { cmd: 'stop' }); } catch (e) {} this.mode = null; clearInterval(this.stimer); }
      try {
        this.pb.dispatch({ type: 'play-request' });
        const rem = track.src !== undefined && track.file === undefined; const ext = rem ? track.fmt : track.ext, mime = rem ? av.mimeFor('x.' + track.fmt) : track.mime, pn = rem ? (track.fmt === 'mp3' ? 'MP3' : '') : track.pn; track = { ...track, ext, mime, pn };
        let url = null;
        if (rem && /^(vol:|removable)/.test(String(track.src))) {              // USB: served by the background service (keeps playing when this UI is hidden)
          let sv = null; try { sv = await this._serveViaService(track); } catch (e) { if (/service refused/.test(e.message)) throw e; sv = null; }
          if (sv) { this.s.tvIp = (await this._rpc({ type: 'localip', target: d.ip })).ip; this.s.server = 'service:' + sv.port; url = 'http://' + this.s.tvIp + ':' + sv.port + sv.path; }
          else this.toast('Service nền không sẵn sàng — dùng máy chủ trong ứng dụng (nhạc sẽ dừng khi ứng dụng bị ẩn)', 7000);
        }
        if (!url) {                                                              // fallback / bundled sample / internal storage: Worker server inside the UI
          await this._ensureServer(); if (this.token) this.media.postMessage({ type: 'remove', token: this.token, ext: this.tokenExt });
          this.token = Array.from(crypto.getRandomValues(new Uint8Array(12))).map(x => x.toString(16).padStart(2, '0')).join(''); this.tokenExt = ext;
          this.media.postMessage({ type: 'add', token: this.token, ext, mime, pn, ...(rem ? { remote: { id: track.id, size: track.size } } : { file: new URL(track.file, location.href).href }) }); const ad = await this._once('added', 10000); if (!ad) throw new Error('Không nạp được bài vào máy chủ');
          url = 'http://' + this.s.tvIp + ':' + CFG.PORT + '/m/' + this.token + '.' + ext;
        }
        this.s.track = track; this.s.position = 0; this.s.duration = 0; this._emit();
        const r1 = await this.client.setUri(url, av.didl({ title: track.title, artist: track.artist, album: track.album, mime: track.mime, url, pn: track.pn })); if (!r1.ok) throw new Error(this._why(r1));
        this.reg.setVerified(d.udn, 'soap', { source: 'soap', action: 'SetAVTransportURI' });
        const r2 = await this.client.play(); if (!r2.ok) throw new Error(this._why(r2));
        this._startPoll(); return { ok: true };
      } catch (e) { try { if (this.selected) this.reg.noteError(this.s.selectedUdn, String(e.message)); } catch (z) {} this.pb.dispatch({ type: 'error', message: String(e.message) }); if (/mất kết nối/.test(String(e.message))) { try { this.reg.setAvailable(this.s.selectedUdn, false); } catch (z) {} this._reconnectLoop(); } this.toast('Không phát được: ' + e.message, 7000); return { ok: false, error: e.message }; }
    }
    _why(r) { return r.kind === 'fault' ? 'loa báo lỗi ' + r.fault.code + ' ' + r.fault.description : r.kind === 'network' ? 'mất kết nối tới loa' : r.kind === 'http' ? 'HTTP ' + r.status : (r.error || r.kind); }
    _startPoll() { clearInterval(this.timer); this.fails = 0; let n = 0; this.timer = setInterval(() => this._tick(n++), 1000); }
    async _tick(n) {
      const st = this.pb.state; if (!this.client || this.busyTick) return; const active = ['Preparing', 'Playing', 'Buffering', 'Seeking'].includes(st);
      if (!active && n % 3 !== 0) return; if (!active && !['Paused', 'Stopped'].includes(st)) return;
      this.busyTick = true;
      try {
        const t = await this.client.transportInfo();
        if (!t.ok) { if (++this.fails >= 3) { this.pb.dispatch({ type: 'disconnect' }); try { this.reg.setAvailable(this.s.selectedUdn, false); } catch (e) {} this.toast('Mất kết nối với loa — đang thử kết nối lại', 7000); clearInterval(this.timer); this._reconnectLoop(); } return; }
        this.fails = 0; const prev = { state: st, duration: this.s.duration, position: this.s.position };
        if (this.pb.state === 'Disconnected') this.pb.dispatch({ type: 'reconnected' });
        this.pb.dispatch({ type: 'report', transport: t.state }); this.reg.setVerified(this.s.selectedUdn, 'soap', { source: 'soap', action: 'GetTransportInfo' });
        if (t.state === 'PLAYING' || t.state === 'PAUSED_PLAYBACK' || t.state === 'TRANSITIONING') { const p = await this.client.positionInfo(); if (p.ok) { this.s.position = p.position || 0; this.s.duration = p.duration || this.s.duration; } }
        if (t.state === 'STOPPED' && PB.Playback.trackEnded(prev, { transport: 'STOPPED' })) { clearInterval(this.timer); this.s.position = 0; this._emit(); const nx = this.q.next(true); if (nx) this.playTrack(nx, true); else this.toast('Hết danh sách phát'); }
        if (t.state === 'STOPPED') clearInterval(this.timer);
        this._emit();
      } finally { this.busyTick = false; }
    }
    // A power-cycled speaker can come back on a NEW control port (measured: JBL 43725 -> 39357). Identity is the UDN, so re-run SSDP (multicast + unicast to the
    // known IP), refresh description/services in the registry and rebuild the SOAP client.
    async _rediscoverSpeaker() {
      const d = this.selected; if (!d || d.kind === 'cast' || d.kind === 'local') return false;   // UPnP only: a Cast speaker is found again by the Google Cast scan
      try { const m = await this._rpc({ type: 'search', targets: ssdp.TARGETS.slice(0, 2), mcast: true, unicast: d.ip ? [d.ip] : [], timeoutMs: 3000 }); const texts = this.ssdpBuf.get(m.id) || []; this.ssdpBuf.delete(m.id);
        const r = texts.map(ssdp.parseResponse).filter(Boolean).find(x => x.udn === d.udn); if (!r) return false;
        const res = await http({ url: r.location, timeoutMs: 4000 }); if (res.status !== 200) return false; this.reg.seenViaSsdp(r); this.reg.updateFromDescription(upnp.parseDeviceDescription(res.body, r.location)); this._mkClient(); return true; }
      catch (e) { return false; }
    }
    // After a disconnect: probe the speaker every 5 s for up to 5 minutes (bounded). On success go back to Idle; never auto-resume playback.
    _reconnectLoop() {
      clearInterval(this.rtimer); const t0 = Date.now();
      let n = 0; this.rtimer = setInterval(async () => {
        if (this.rbusy) return;
        if (Date.now() - t0 > 5 * 60 * 1000 || !['Disconnected', 'Error'].includes(this.pb.state) || !this.client) { clearInterval(this.rtimer); if (['Disconnected', 'Error'].includes(this.pb.state)) this.toast('Loa vẫn không phản hồi. Kiểm tra nguồn/mạng của loa rồi quét lại.', 8000); return; }
        this.rbusy = true;
        try { let t = await this.client.transportInfo(); if (!t.ok && n++ % 2 === 0 && await this._rediscoverSpeaker()) t = await this.client.transportInfo(); if (t.ok) { clearInterval(this.rtimer); this.fails = 0; if (this.pb.state === 'Disconnected') this.pb.dispatch({ type: 'reconnected' }); else { this.pb.dispatch({ type: 'reset' }); this.pb.dispatch({ type: 'connect', renderer: this.s.selectedUdn }); this.pb.dispatch({ type: 'connected' }); } try { this.reg.setAvailable(this.s.selectedUdn, true); } catch (e) {} this.toast('Đã kết nối lại với loa (' + t.state + ')', 6000); this._startPoll(); } } catch (e) {} finally { this.rbusy = false; }
      }, 5000);
    }

    // ---- background playback session (runs in the service): the UI is a thin client that sends commands and mirrors the speaker's reported state
    _svcCap(t) { return t && (String(t.src || '').indexOf('vol:') === 0 || /^(dlna|dav|cloud):/.test(String(t.src || ''))) && t.file === undefined; }
    // TV speakers ("Loa TV"): one loopback sync with the background service; the <audio> driver (app/localplayer.js) calls this every few hundred ms. null = the service did not answer.
    async _localSync(report) { const svc = this.svc; if (!svc) return null; try { const r = await http({ url: 'http://127.0.0.1:' + svc.port + '/api/local/sync', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report || {}), timeoutMs: 2500 }); if (r.status !== 200) return null; return JSON.parse(r.body); } catch (e) { return null; } }
    async _svcPost(path, obj) { const svc = await this.ensureService(); if (!svc) throw new Error('service not available'); if (obj && Array.isArray(obj.tracks) && obj.tracks.some(t => t && t.remote && /^cloud:/.test(String(t.remote.auth)))) await this._cloudEnsure(); const r = await http({ url: 'http://127.0.0.1:' + svc.port + path, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj || {}), timeoutMs: path === '/api/session/play' ? 40000 : 12000 }); let j = null;   /* a speaker that has been idle can need ~8 s to answer the first call */ try { j = JSON.parse(r.body); } catch (e) {} if (r.status !== 200) throw new Error((j && j.error) || 'HTTP ' + r.status); return j; }
    // Saved queue survives app restarts: ids + order are rewritten only when they change; position/modes every few seconds (small key).
    _saveQueue() {
      try { if (!this.q.length) { if (this._qSig) { localStorage.removeItem('g2p.queue.v1'); localStorage.removeItem('g2p.np.v1'); this._qSig = ''; } return; }
        const sn = this.q.snapshot(), sig = sn.ids.join(',') + '|' + sn.order.join(',');
        if (sig !== this._qSig) { localStorage.setItem('g2p.queue.v1', JSON.stringify({ v: 1, ids: sn.ids, order: sn.order })); this._qSig = sig; }
        localStorage.setItem('g2p.np.v1', JSON.stringify({ cur: sn.cur, repeat: sn.repeat, shuffle: sn.shuffle, pos: Math.round(this.s.position || 0) }));
      } catch (e) {}
    }
    _restoreQueue() {
      try { const qs = JSON.parse(localStorage.getItem('g2p.queue.v1') || 'null'), np = JSON.parse(localStorage.getItem('g2p.np.v1') || 'null'); if (!qs || !np) return;
        const ok = this.q.restore({ v: 1, ids: qs.ids, order: qs.order, cur: np.cur, repeat: np.repeat, shuffle: np.shuffle }, id => this.lib.get(id)); if (!ok) return;
        this._qSig = qs.ids.join(',') + '|' + qs.order.join(','); this.queueSource = this.q.items.slice(); const t = this.q.current(); if (t) { this.s.track = t; this.s.position = Number(np.pos) || 0; this.s.duration = t.dur || 0; this.resumePos = this.s.position; }
      } catch (e) {}
    }
    // URL of the embedded cover art served by the local service (null when the track has none or the service is not up)
    coverState(t) { const cv = this.covers; if (!cv) return undefined; for (const k in cv.map) { const o = cv.get(t); return o === null || o === undefined ? undefined : o !== 'none'; } return undefined; }   // true: a cover the user picked applies; false: hidden ('none'); undefined: use the file's own picture (cheap exit when none was ever picked)
    // Cover priority: the user's own choice > the picture inside the music file > the picture file in the folder (cover.jpg ... on a cloud folder)
    coverUrl(t) { const ov = this.covers && this.covers.get(t); if (ov) return ov === 'none' ? null : ov; const u = this._fileCoverUrl(t); if (u) return u; if (!t || !/^cloud:/.test(t.src || '') || !this.svc || !this._cloudReg || !this._cloudReg.ids.has(String(t.src).slice(6))) return null;
      const a = t.fart || (t.lz ? this.lib.lazyArtOf(t.src, String(t.path || '').replace(/\/[^/]*$/, '')) : null); return a ? 'http://127.0.0.1:' + this.svc.port + '/api/cover?cloud=' + encodeURIComponent(String(t.src).slice(6)) + '&ref=' + encodeURIComponent(a.ref) + '&start=0&len=' + a.size : null; }
    _fileCoverUrl(t) { if (t && t.art) return t.art;
      if (t && /^cloud:/.test(t.src || '') && t.pic && t.pic.length && t.ref && this.svc && this._cloudReg && this._cloudReg.ids.has(String(t.src).slice(6))) return 'http://127.0.0.1:' + this.svc.port + '/api/cover?cloud=' + encodeURIComponent(String(t.src).slice(6)) + '&ref=' + encodeURIComponent(t.ref) + '&start=' + t.pic.start + '&len=' + t.pic.length; const p = t && t.pic, svc = this.svc; if (!p || !svc || !p.length) return null; return 'http://127.0.0.1:' + svc.port + '/api/cover?vol=' + encodeURIComponent(String(t.src).slice(4)) + '&rel=' + encodeURIComponent(t.path) + '&start=' + p.start + '&len=' + p.length; }
    _sessTrack(t) { if (this._remoteTrack) { const r = this._remoteTrack(t); if (r) return r; } return { id: t.id, vol: String(t.src).slice(4), rel: t.path, ext: t.fmt, mime: av.mimeFor('x.' + t.fmt), pn: t.fmt === 'mp3' ? 'MP3' : '', title: t.title, artist: t.artist, album: t.album, dur: t.dur }; }
    // Cast and the TV's own speakers: only formats confirmed to decode are accepted (mp3, flac, wav, aac/m4a, ogg/opus). Returns the message to show, or '' when the track may play. The Loa TV also asks the <audio> element itself.
    _codecRefusal(d, track) {
      const local = d.kind === 'local', fmt = String(track.fmt || track.ext || '').toLowerCase(), codec = String(track.codec || '').toLowerCase();
      if (fmt === 'dsf' || fmt === 'dff') return local ? 'Loa TV không phát được DSD. Hãy chọn loa UPnP/DLNA cho nhạc DSD.' : 'Loa Google Cast không phát được DSD. Hãy chọn loa UPnP/DLNA cho nhạc DSD.';
      if (fmt === 'wma' || codec === 'alac') return local ? 'Loa TV không phát được ALAC/WMA. Hãy chọn loa UPnP/DLNA cho tệp này.' : 'Loa Google Cast không phát được ALAC/WMA. Hãy chọn loa UPnP/DLNA cho tệp này.';
      const known = ['mp3', 'flac', 'wav', 'aac', 'm4a', 'mp4', 'ogg', 'oga', 'opus'];
      if (fmt && known.indexOf(fmt) < 0) return local ? 'Loa TV chưa xác nhận phát được định dạng này. Hãy chọn loa UPnP/DLNA.' : 'Loa Google Cast chưa xác nhận phát được định dạng này. Hãy chọn loa UPnP/DLNA.';
      if (local && fmt && this.canPlayLocal && !this.canPlayLocal(av.mimeFor('x.' + fmt))) return 'Loa TV chưa xác nhận phát được định dạng này. Hãy chọn loa UPnP/DLNA.';
      return '';
    }
    async _sessionPlay(track, startPos) {
      const d = this.selected; const list = (this.queueSource || [track]).filter(t => this._svcCap(t)); const idx = Math.max(0, list.findIndex(t => t.id === track.id)); const l2 = this._fitQueue(idx === 0 && list[0] && list[0].id !== track.id ? [track, ...list] : list, track);   // a 6000-track list is far too big for one request: send a window that starts at the chosen track
      const st = await this._svcPost('/api/session/play', { renderer: d.kind === 'local' ? { udn: 'local:tv', ip: '127.0.0.1', kind: 'local', services: [] } : d.kind === 'cast' ? { udn: d.udn, ip: d.ip, kind: 'cast', port: d.castPort || 8009, services: [] } : { udn: d.udn, ip: d.ip, services: d.services.map(s => ({ type: s.type, controlUrl: s.controlUrl })) }, tracks: l2.map(t => this._sessTrack(t)), index: Math.max(0, l2.findIndex(t => t.id === track.id)), startPos: startPos || 0, repeat: this.q.repeat, shuffle: this.q.shuffle });
      this.mode = 'session'; this.sessList = l2; this.s.server = 'service:' + (this.svc && this.svc.port); this.s.track = track; this.s.position = startPos || 0; this.s.duration = track.dur || 0;
      if (!st.ok) { this._refreshServices(st.state); this.pb.dispatch({ type: 'error', message: (st.state && st.state.error) || 'không phát được' }); this.toast('Không phát được: ' + ((st.state && st.state.error) || 'loa từ chối'), 8000); this._emit(); return { ok: false, error: st.state && st.state.error }; }
      this._syncPb(st.state); this._startSessionPoll(); return { ok: true };
    }
    // The UI was closed (Home / app restart) while the background service kept playing: pick that session up again instead of showing a stopped player (audit S1). Never launches the service.
    async _adoptSession() {
      if (this.mode === 'session') return; const found = await this._probeService(); if (!found || this.mode === 'session') return;
      const r = await http({ url: 'http://127.0.0.1:' + found.port + '/api/session', timeoutMs: 3000 }); if (r.status !== 200) return; const st = JSON.parse(r.body);
      if (!st || !st.track || !st.renderer || st.status === 'idle' || st.status === 'stopped') return;
      const dev = this.reg.get(st.renderer.udn); if (!dev) return;
      this.svc = found; this.s.selectedUdn = st.renderer.udn; this.mode = 'session'; this.s.server = 'service:' + found.port; this.qsig = ''; this._mkClient(); if (this.s.volume === null) this.s.volume = this._loadVol(st.renderer.udn); this._sessionApply(st); this._startSessionPoll(); this._sessionCmd('refreshAudio');
    }
    // The service found the speaker again on another control port (power-cycled JBL): keep the saved speaker in step, also after a Play that failed
    _refreshServices(st) {
      try { if (st && st.renderer && st.renderer.services && this.selected && st.renderer.udn === this.selected.udn) { const cur = this.selected.services; const same = st.renderer.services.every(n => cur.some(o => o.type === n.type && o.controlUrl === n.controlUrl)); if (!same) { for (const n of st.renderer.services) { const o = cur.find(x => x.type === n.type); if (o) o.controlUrl = n.controlUrl; } if (st.renderer.ip && this.selected.ip !== st.renderer.ip) this.selected.ip = st.renderer.ip; this.reg.save(); this._mkClient(); } } } catch (e) {}
    }
    _startSessionPoll() { clearInterval(this.stimer); this.stimer = setInterval(() => this._sessionPoll(), 1000); }
    async _sessionPoll() {
      if (this.mode !== 'session' || this.sbusy) return; this.sbusy = true;
      try { const svc = this.svc; if (!svc) return; const r = await http({ url: 'http://127.0.0.1:' + svc.port + '/api/session', timeoutMs: 3000 }); if (r.status === 200) this._sessionApply(JSON.parse(r.body)); }
      catch (e) { this.sfails = (this.sfails || 0) + 1; if (this.sfails >= 3) { this.toast('Mất liên lạc với service nền', 6000); this.sfails = 0; } } finally { this.sbusy = false; }
    }
    _sessionApply(st) {
      try { const sel = this.s.selectedUdn; if (sel && this.reg.get(sel)) { if (st.status === 'error' && st.error) { if (this.reg.noteError(sel, st.error) && this.log) this.log.error('speaker', st.error, 'session'); } else if (st.status === 'playing' && this.reg.get(sel).lastError) this.reg.noteOk(sel); } } catch (e) {}   // remember the last speaker problem / clear it when playback works again
      this.sfails = 0; const t = st.track && (this.lib.get(st.track.id) || (this.sessList || []).find(x => x.id === st.track.id)); if (t) { this.s.track = t; if (this.q.current() && this.q.current().id !== t.id && !this.q.jumpTo(t.id) && this.sessList) this.q.set(this.sessList, t.id); }
      if (st.qsig && st.qsig !== this.qsig) { this.qsig = st.qsig; if (this._mirrorQueue) this._mirrorQueue(); }   // the service queue changed (edit, shuffle toggle, reshuffle): re-read it
      this.s.position = st.position || 0; if (st.duration) this.s.duration = st.duration; if (st.volume !== null && st.volume !== undefined) this.s.volume = st.volume; if (st.mute !== null && st.mute !== undefined) this.s.mute = st.mute;
      const rec = st.status === 'recovering'; if (rec && !this.s.recovering) this.toast('Đang nối lại với loa (loa vừa ngắt luồng)…', 6000); if (!rec && this.s.recovering && st.status === 'playing') this.toast('Đã phát tiếp', 3000); this.s.recovering = rec;
      this._refreshServices(st);
      this._syncPb(st); this._emit();
    }
    _syncPb(st) {
      const pb = this.pb;
      if (st.status === 'error') { if (pb.state !== 'Error') pb.dispatch({ type: 'error', message: st.error || 'lỗi' }); return; }
      if (st.status === 'disconnected') { if (pb.state !== 'Disconnected') { pb.dispatch({ type: 'disconnect' }); try { this.reg.setAvailable(this.s.selectedUdn, false); } catch (e) {} } return; }
      if (['Disconnected', 'Error'].includes(pb.state)) { pb.dispatch({ type: 'reset' }); pb.dispatch({ type: 'connect', renderer: this.s.selectedUdn }); pb.dispatch({ type: 'connected' }); try { this.reg.setAvailable(this.s.selectedUdn, true); } catch (e) {} }
      if (['preparing', 'buffering', 'recovering', 'playing', 'paused'].includes(st.status) && ['Idle', 'Stopped'].includes(pb.state)) pb.dispatch({ type: 'play-request' });
      const m = { playing: 'PLAYING', paused: 'PAUSED_PLAYBACK', stopped: 'STOPPED', buffering: 'TRANSITIONING', idle: 'STOPPED' }[st.status]; if (m) pb.dispatch({ type: 'report', transport: m });
    }
    async _sessionCmd(cmd, value) { try { const j = await this._svcPost('/api/session/cmd', { cmd, value }); if (j.state) this._sessionApply(j.state); return j.ok; } catch (e) { this.toast('Lệnh không thực hiện được: ' + e.message, 5000); return false; } }
    async togglePlay() {
      const st = this.pb.state, d = this.selected;
      if (!d) return this.toast('Hãy chọn loa trước');
      if (this.mode === 'session') { if (st === 'Playing' || st === 'Buffering' || st === 'Preparing') return this._sessionCmd('pause'); if (st === 'Paused') return this._sessionCmd('resume'); const t = this.s.track; if (t) return this._sessionPlay(t, 0); return; }
      if (st === 'Playing' || st === 'Buffering') { const r = await this.client.pause(); if (!r.ok) this.toast('Tạm dừng lỗi: ' + this._why(r)); this._startPoll(); }
      else if (st === 'Paused') { this.pb.dispatch({ type: 'play-request' }); const r = await this.client.play(); if (!r.ok) this.toast('Phát lỗi: ' + this._why(r)); this._startPoll(); }
      else if (this.resumePoint && this.s.track && this.resumePoint.track.id === this.s.track.id) { this._resumeFromPoint(); }
      else { const t = this.s.track || this.q.current() || this.library()[0]; if (t) { if (!this.q.length) this.q.set(this.library(), t.id); this.playTrack(t, true); } }
    }
    async stop(silent) { if (this.mode === 'session') { await this._sessionCmd('stop'); return; } if (!this.client || !['Playing', 'Paused', 'Buffering', 'Seeking', 'Preparing'].includes(this.pb.state)) return; const r = await this.client.stop(); if (!r.ok && !silent) this.toast('Dừng lỗi: ' + this._why(r)); this._startPoll(); }
    async seekRel(sec) { if (this.mode === 'session') { if (!['Playing', 'Paused'].includes(this.pb.state)) return; return this._sessionCmd('seek', Math.max(0, Math.min((this.s.duration || 1) - 1, this.s.position + sec))); } if (!this.client || !['Playing', 'Paused'].includes(this.pb.state)) return; const target = Math.max(0, Math.min((this.s.duration || 1) - 1, this.s.position + sec)); this.pb.dispatch({ type: 'seek-request' }); const r = await this.client.seek(target); if (!r.ok) this.toast('Tua lỗi: ' + this._why(r)); this._startPoll(); }
    next() { if (this.mode === 'session') { this._sessionCmd('next'); return; } const t = this.q.next(false); if (t) this.playTrack(t, true); else this.toast('Không có bài tiếp theo'); }
    prev() { if (this.mode === 'session') { this._sessionCmd('prev'); return; } const r = this.q.prev(this.s.position); if (!r) return; if (r.restart && this.s.position > 3 && this.client) { this.pb.dispatch({ type: 'seek-request' }); this.client.seek(0).then(() => this._startPoll()); } else if (r.track) this.playTrack(r.track, true); }
    toggleShuffle() { if (this.mode === 'session') { this.q.setShuffle(!this.q.shuffle); this._sessionCmd('shuffle', this.q.shuffle); this.toast('Ngẫu nhiên: ' + (this.q.shuffle ? 'bật' : 'tắt')); return; } this.q.setShuffle(!this.q.shuffle); this.toast('Ngẫu nhiên: ' + (this.q.shuffle ? 'bật' : 'tắt')); }
    cycleRepeat() { if (this.mode === 'session') { const r = this.q.cycleRepeat(); this._sessionCmd('repeat', r); this.toast('Lặp lại: ' + { off: 'tắt', all: 'tất cả', one: 'một bài' }[r]); return; } const r = this.q.cycleRepeat(); this.toast('Lặp lại: ' + { off: 'tắt', all: 'tất cả', one: 'một bài' }[r]); }
    async _refreshVolume() { if (!this.client || !this.client.hasRenderingControl) return; const v = await this.client.getVolume(); if (v.ok) this.s.volume = v.volume; const m = await this.client.getMute(); if (m.ok) this.s.mute = m.mute; this._emit(); }
    async changeVolume(delta) { if (this.mode === 'session') { if (this.s.volume === null) await this._sessionCmd('refreshAudio'); const nv = Math.max(0, Math.min(100, (this.s.volume || 0) + delta)); await this._sessionCmd('volume', nv); return; } if (!this.client || !this.client.hasRenderingControl) return this.toast('Loa không hỗ trợ chỉnh âm lượng'); if (this.s.volume === null) await this._refreshVolume(); const nv = Math.max(0, Math.min(100, (this.s.volume || 0) + delta)); const r = await this.client.setVolume(nv); if (r.ok) { this.s.volume = nv; this._emit(); } else this.toast('Chỉnh âm lượng lỗi: ' + this._why(r)); }
    async toggleMute() { if (this.mode === 'session') { await this._sessionCmd('mute', !this.s.mute); return; } if (!this.client || !this.client.hasRenderingControl) return; const nm = !this.s.mute; const r = await this.client.setMute(nm); if (r.ok) { this.s.mute = nm; this._emit(); } else this.toast('Tắt tiếng lỗi: ' + this._why(r)); }


    // ---- library / scanning / file reads (tizen.filesystem lives on the main thread; the media Worker asks for chunks)
    // Measured: after the USB is pulled, listStorages() STILL reports it as MOUNTED, while resolve() fails with "PLATFORM ERROR". So reachability is probed, not trusted.
    async probeStorage(label) { try { await tvfs.probe(label); this.offline.delete(label); return true; } catch (e) { this.offline.add(label); return false; } }
    // Drive identity = the volume id (.device_info_<uuid> at the drive root). Labels (removable_sda1/sdb1) and mount names change on every remount.
    async _volIdOfLabel(label) { try { const es = await tvfs.makeFs(label).list(''); const m = es.filter(e => e.name.indexOf('.device_info_') === 0)[0]; return m ? m.name.slice('.device_info_'.length) : ''; } catch (e) { return ''; } }
    labelOf(src) { const rs = this.netSources && this.netSources.byKey(String(src)); if (rs) return rs.name; return String(src).indexOf('vol:') === 0 ? ((this.volLabels || {})[String(src).slice(4)] || null) : src; }
    // Unplugged drives: their tracks stay in the index (so favourites/playlists survive a replug) but are hidden from browsing unless the user turns the setting off
    applyHidden() { try { this.lib.hidden = this.settings && this.settings.get('hideOffline') ? new Set(this.offline) : new Set(); this.lib.rev++; } catch (e) {} }
    offlineSources() { const m = new Map(); for (const t of this.lib.tracks.values()) { if (!this.offline.has(t.src) || !/^(vol:|removable)/.test(t.src)) continue; const e = m.get(t.src) || { src: t.src, name: String(t.src).replace(/^vol:/, '').slice(0, 8), tracks: 0, sample: String(t.path || '').split('/').slice(0, 2).join('/') }; e.tracks++; m.set(t.src, e); } return Array.from(m.values()); }
    removeSourceTracks(src) { const n = this.lib.removeMissing(src, []); this.lib.save(); this.lib.saveUser(); this.offline.delete(src); this.applyHidden(); this.toast('Đã xóa ' + n + ' bài khỏi thư viện'); this._emit(); return n; }
    async refreshStorages() {
      try { const all = await tvfs.storages(); const cand = all.filter(s => s.state === 'MOUNTED' && (s.type === 'EXTERNAL' || ['music', 'downloads', 'documents'].includes(s.label))); const live = []; this.volLabels = {};
        for (const s of cand) { if (s.type !== 'EXTERNAL') { live.push({ ...s, src: s.label }); continue; } if (!(await this.probeStorage(s.label))) continue; const vol = await this._volIdOfLabel(s.label); if (vol) this.volLabels[vol] = s.label; live.push({ ...s, vol, src: vol ? 'vol:' + vol : s.label }); }
        // one-time migration of libraries built before volume ids existed (src was the label, e.g. removable_sda1): re-key to the single mounted drive, keeping favorites/playlists
        const legacy = [...new Set(Array.from(this.lib.tracks.values()).map(t => t.src).filter(x => /^removable/.test(x)))]; const ext = live.filter(s => s.type === 'EXTERNAL' && s.vol);
        if (legacy.length === 1 && ext.length === 1) { const map = this.lib.renameSource(legacy[0], ext[0].src); this.pls.remapIds(map); this.lib.save(); this.lib.saveUser(); this.offline.delete(legacy[0]); this.toast('Đã chuyển thư viện USB sang nhận diện theo ổ đĩa'); }
        const liveSrcs = new Set(live.map(s => s.src)); for (const src of new Set(Array.from(this.lib.tracks.values()).map(t => t.src))) { if (/^(vol:|removable)/.test(src)) { if (liveSrcs.has(src)) this.offline.delete(src); else this.offline.add(src); } }
        this.storages = live; }
      catch (e) { this.storages = []; this.toast('Không đọc được danh sách bộ nhớ: ' + e.message); } this.applyHidden(); this._emit(); return this.storages;
    }
    async scanSource(label) {
      if (this.scan.running) return this.toast('Đang quét, hãy đợi hoặc hủy'); const st = this.storages.find(x => x.label === label); const srcKey = (st && st.src) || label; this.scan = { running: true, label, progress: { files: 0, tracks: 0, dirs: 0 }, summary: null, cancel: false }; this._emit();
      try { const s = await SCN.scan({ fs: tvfs.makeFs(label), src: srcKey, library: this.lib, shouldCancel: () => this.scan.cancel, onProgress: p => { this.scan.progress = p; this._emit(); } });
        const saved = this.lib.save(); s.saved = saved; this.scan.summary = s; if (this.log) this.log[s.errors.length ? 'warn' : 'info']('scan', 'Quét ' + label + ': ' + s.tracks + ' bài, ' + s.errors.length + ' lỗi' + (s.errors[0] ? ' — ' + s.errors[0] : '')); this.toast(s.cancelled ? 'Đã hủy quét (giữ ' + s.tracks + ' bài đã đọc)' : 'Quét xong: ' + this.lib.size + ' bài' + (s.errors.length ? ', ' + s.errors.length + ' lỗi' : '') + (saved.ok ? '' : ' — KHÔNG lưu được chỉ mục (' + saved.reason + ')'), 8000); }
      catch (e) { this.scan.summary = { errors: [String(e && e.message || e)], tracks: 0 }; this.toast('Quét lỗi: ' + (e && e.message || e), 8000); }
      this.scan.running = false; this._emit();
    }
    cancelScan2() { if (this.scan.running) { this.scan.cancel = true; this._emit(); } }
    async _openFor(id) { let o = this.openFiles.get(id); if (o) { o.last = Date.now(); return o; } const t = this.lib.get(id); if (!t) throw new Error('unknown track'); let label = this.labelOf(t.src); if (!label) { await this.refreshStorages(); label = this.labelOf(t.src); } if (!label) throw new Error('source offline'); const f = await tvfs.makeFs(label).open(t.path); o = { f, last: Date.now() }; this.openFiles.set(id, o); return o; }
    _sweepFiles() { const now = Date.now(); for (const [id, o] of this.openFiles) if (now - o.last > 5000) { try { o.f.close(); } catch (e) {} this.openFiles.delete(id); } }
    async _serveRead(m) { try { const { f } = await this._openFor(m.id); const b = await f.read(m.offset, m.len); this.media.postMessage({ type: 'chunk', rid: m.rid, data: b.buffer }, [b.buffer]); } catch (e) { const t = this.lib.get(m.id); if (t && !this.svc) { if (!this._svcDownToast || Date.now() - this._svcDownToast > 15000) { this._svcDownToast = Date.now(); this.toast('Không phát được: dịch vụ nền của ứng dụng không chạy (không phải do ổ bị rút). Hãy thoát hẳn ứng dụng rồi mở lại.', 9000); } } else if (t && !this.offline.has(t.src)) { this.offline.add(t.src); this.openFiles.delete(m.id); this.toast('Không đọc được tệp nhạc — nguồn "' + t.src + '" có thể đã bị rút', 9000); } this.media.postMessage({ type: 'chunk', rid: m.rid, error: String(e && e.message || e) }); } }
    setQueueSource(list) { this.queueSource = list; }

    // ---- device test (honest: each step reports what it actually observed)
    async testDevice(udn, withAudio) {
      const d = this.reg.get(udn); const log = []; this.s.testLog = log; const add = (ok, t) => { log.push((ok === null ? '… ' : ok ? '✔ ' : '✘ ') + t); this._emit(); };
      add(null, 'Đọc mô tả thiết bị'); try { const res = await http({ url: d.locationUrl, timeoutMs: 4000 }); if (res.status !== 200) throw new Error('HTTP ' + res.status); const p = upnp.parseDeviceDescription(res.body, d.locationUrl); this.reg.updateFromDescription(p); log[log.length - 1] = '✔ Mô tả: ' + p.manufacturer + ' ' + p.model; } catch (e) { log[log.length - 1] = '✘ Không đọc được mô tả: ' + e.message; this._emit(); return log; }
      const c = av.client({ services: this.reg.get(udn).services }, http); if (!c.hasAVTransport) { add(false, 'Loa không có AVTransport'); return log; } add(true, 'Có dịch vụ AVTransport' + (c.hasRenderingControl ? ' + RenderingControl' : ''));
      const t = await c.transportInfo(); if (t.ok) { this.reg.setVerified(udn, 'soap', { source: 'soap', action: 'GetTransportInfo' }); add(true, 'Điều khiển SOAP: trạng thái loa = ' + t.state); } else { add(false, 'SOAP lỗi: ' + this._why(t)); return log; }
      if (this.readSinkProtocols) { const sk = await this.readSinkProtocols(udn); if (sk.ok) { const f = self.G2P.profiles.sinkFormats(sk.mimes); add(true, 'Loa khai báo hỗ trợ: ' + (f.groups.concat(f.other).join(', ') || '(không có định dạng âm thanh)')); } else add(null, 'Chưa đọc được danh sách định dạng của loa (' + sk.error + ')'); }
      if (c.hasRenderingControl) { const v = await c.getVolume(); add(v.ok, v.ok ? 'Âm lượng loa đọc được: ' + v.volume : 'Không đọc được âm lượng: ' + this._why(v)); }
      if (withAudio) { if (udn !== this.s.selectedUdn) this.select(udn); add(null, 'Phát thử bài mẫu…'); const r = await this.playTrack(this.library()[0]); if (!r.ok) { log[log.length - 1] = '✘ Không phát được: ' + r.error; this._emit(); return log; }
        const t0 = Date.now(); while (Date.now() - t0 < 15000 && this.pb.state !== 'Playing') await sleep(500); log[log.length - 1] = this.pb.state === 'Playing' ? '✔ Loa báo ĐANG PHÁT (vị trí ' + Math.round(this.s.position) + ' s)' : '✘ Loa không báo Đang phát (trạng thái: ' + this.pb.state + ')'; this._emit();
        const got = this.reg.get(udn).verification.mediaDelivery; add(!!got, got ? 'Loa đã tải nhạc từ TV (log máy chủ)' : 'Chưa thấy loa tải nhạc từ TV'); }
      return log;
    }
    confirmHeard(udn) { this.reg.setVerified(udn, 'playback', { source: 'user-confirmed' }); this._emit(); }
    resetData() { try { localStorage.removeItem('g2p.registry.v1'); localStorage.removeItem('g2p.selected'); } catch (e) {} this.reg = new RG.Registry(localStorage); this.reg.upsertLocal(); this.s.selectedUdn = null; this.client = null; this.pb.dispatch({ type: 'reset' }); this._emit(); }
  }
  const C = { Controller, ST_VN, PRESET_NAMES, CFG, http };
  (self.G2P = self.G2P || {}).controller = C;
})();
