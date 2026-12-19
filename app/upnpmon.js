// UPnP screen (own item in the menu): shows what the selected UPnP/DLNA speaker is REALLY playing (read from the speaker by the TV service), also when another app (mconnect, ...) started it.
// Showing this screen never starts, stops or replaces anything on the speaker; only the buttons on it send commands. All state comes from GET /api/monitor of the service.
// Labels: "Hi-Res" only from the sample rate / bit depth the speaker's metadata states; "Bit-perfect" when the speaker streams a lossless/DSD file straight from the server (a label by design, not a measurement).
(function () {
  const { h, Focus } = self.G2P.ui;
  const st = { snap: null, recv: 0, timer: null, tick: null, key: '', err: '', busy: false, nonce: 0, running: false, udn: '' };
  const MINV = 10;
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (hh ? hh + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const call = (c, path, body) => c._cloudCall(path, body, MINV);
  const I = { prev: '<path d="M6 5h2.4v14H6zM20 5v14L9.5 12z"/>', next: '<path d="M15.600 5H18v14h-2.400zM4 5v14l10.500-7z"/>', play: '<path d="M7 4.500v15L19.500 12z"/>', pause: '<path d="M6.500 4.500h4v15h-4zM13.500 4.500h4v15h-4z"/>', stop: '<path d="M6 6h12v12H6z"/>',
    back10: '<path d="M12 5V2L7 6l5 4V7a6 6 0 11-6 6H4a8 8 0 108-8z"/><text x="12" y="16.500" font-size="7" text-anchor="middle" font-weight="700">10</text>', fwd10: '<path d="M12 5V2l5 4-5 4V7a6 6 0 106 6h2a8 8 0 11-8-8z"/><text x="12" y="16.500" font-size="7" text-anchor="middle" font-weight="700">10</text>' };
  const icon = n => { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (I[n] || '') + '</svg>'; return s; };
  function rendererOf(c) {
    const d = c.selected; if (!d || d.kind === 'cast' || d.kind === 'local' || !d.services || !d.services.some(s => /:service:AVTransport:\d+$/.test(s.type))) return null;
    return { udn: d.udn, name: c.displayName(d), ip: d.ip, location: d.locationUrl || '', services: d.services.filter(s => /:service:(AVTransport|RenderingControl):\d+$/.test(s.type)).map(s => ({ type: s.type, controlUrl: s.controlUrl, eventSubUrl: s.eventSubUrl || '' })) };
  }
  const posNow = () => { const s = st.snap; if (!s) return 0; let p = s.position || 0; if (s.transport === 'playing') p += ((s.now - s.at) + (Date.now() - st.recv)) / 1000; return s.duration ? Math.min(p, s.duration) : p; };
  const stateText = s => (!s ? 'Đang kết nối tới loa…' : s.status === 'unavailable' ? 'Loa không phản hồi' : s.status === 'connecting' ? 'Đang kết nối tới loa…' : ({ playing: 'Đang phát', paused: 'Tạm dừng', stopped: 'Đã dừng', transitioning: 'Đang chuyển bài' }[s.transport] || 'Không rõ trạng thái'));
  const keyOf = s => s ? [s.status, s.transport, s.track ? [s.track.title, s.track.artist, s.track.album].join('|') : '-', s.artKey, JSON.stringify(s.actions), JSON.stringify(s.next), s.duration, JSON.stringify(s.tech), s.events, st.err].join('~') : 'none:' + st.err;
  // Hi-Res: same rule as the library's Hi-res list, but only from what the speaker's metadata states (DSD counts)
  // DSD: servers state it PCM-style (DSD64 = 2,822,400 bits/s -> sampleFrequency 352800 with 8 "bits" = bytes), so kHz / bit would mislead; show the DSD class instead. Values >= 2 MHz are taken as the real DSD rate.
  const dsdName = sr => { if (!sr) return ''; const hz = sr >= 2000000 ? sr : sr * 8, n = hz / 2822400; return n === 1 || n === 2 || n === 4 || n === 8 ? 'DSD' + 64 * n : ''; };
  const hiRes = t => !!t && (t.format === 'DSD' || t.bitDepth >= 24 || t.sampleRate > 48000);

  function stopTimers() { clearInterval(st.timer); clearInterval(st.tick); st.timer = st.tick = null; }
  function start(c, ui) {
    const r = rendererOf(c); if (!r) return; if (st.running && st.udn === r.udn) return; stopTimers();
    st.running = true; st.udn = r.udn; st.snap = null; st.err = ''; st.key = ''; const n = ++st.nonce;
    (async () => { try { st.snap = await call(c, '/api/monitor/start', { renderer: r }); st.recv = Date.now(); st.err = ''; } catch (e) { st.err = String(e && e.message || e); } if (n !== st.nonce) return; st.key = keyOf(st.snap); if (ui.screen === 'upnp') ui.refresh(Focus.key() || undefined); })();
    st.timer = setInterval(() => poll(c, ui, n), 1000); st.tick = setInterval(() => patch(), 500);
  }
  function stop(c) { stopTimers(); st.nonce++; st.running = false; st.udn = ''; st.snap = null; st.key = ''; call(c, '/api/monitor/stop', {}).catch(() => {}); }
  async function poll(c, ui, n) {
    if (n !== st.nonce) return; if (ui.screen !== 'upnp') { stop(c); return; } if (st.busy) return; st.busy = true;
    try { st.snap = await call(c, '/api/monitor'); st.recv = Date.now(); st.err = ''; } catch (e) { st.err = String(e && e.message || e); } st.busy = false; if (n !== st.nonce || ui.screen !== 'upnp' || ui.dialog) return;
    const k = keyOf(st.snap); if (k !== st.key) { st.key = k; ui.refresh(Focus.key() || undefined); } else patch();
  }
  // The title keeps its size and wraps over up to 2 lines; only a title that needs more than 2 lines runs as one scrolling line.
  function fitTitle() { const el = document.querySelector('.upm-title'); if (!el || el.classList.contains('run')) return; el.style.fontSize = '';
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 56;   /* count lines, not clientHeight: stacked Vietnamese diacritics make a one-line title a few px taller than its box */
    if (el.scrollHeight > lh * 2 + 8) { const txt = el.textContent; el.textContent = ''; el.style.fontSize = '46px'; el.classList.add('run'); const sp = document.createElement('span'); sp.textContent = txt; sp.style.animationDuration = Math.max(12, Math.round(txt.length * 0.35)) + 's'; el.appendChild(sp); } }
  function patch() { const s = st.snap; if (!s || !document.getElementById('u-pos')) return; const p = posNow(); document.getElementById('u-pos').textContent = fmt(p); const bar = document.getElementById('u-bar'); if (bar) bar.style.width = (s.duration ? Math.min(100, p / s.duration * 100) : 0) + '%'; }
  async function cmd(c, ui, name, arg) { if (st.busy) return; st.busy = true; try { const r = await call(c, '/api/monitor/cmd', { name, arg }); st.snap = r.snapshot; st.recv = Date.now(); if (!r.result.ok) c.toast(r.result.error === 'unsupported' ? 'Loa không hỗ trợ thao tác này' : 'Lệnh không thực hiện được: ' + r.result.error, 4000); } catch (e) { c.toast('Lệnh không thực hiện được: ' + String(e && e.message || e), 4000); } st.busy = false; st.key = ''; ui.refresh(Focus.key() || undefined); }

  function screen(c, ui) {
    const rr = rendererOf(c);
    if (!rr) return h('div', { class: 'upm upm-empty' }, h('div', { class: 'upm-title', text: 'UPnP' }), h('div', { class: 'upm-artist', text: 'Hãy chọn loa UPnP/DLNA trước (Google Cast và Loa TV không dùng được ở đây)' }), h('div', { class: 'f ubtn wide', 'data-key': 'ugo', 'data-first': '', role: 'button', onclick: () => ui.go('spk', true), text: 'Đến mục Loa' }));
    start(c, ui);
    const s = st.snap, svc = c.svc, t = s && s.track, a = (s && s.actions) || null, ok = s && s.status === 'ok', playing = s && s.transport === 'playing', has = ok && !!(t || playing || s.transport === 'paused');
    const can = k => !!a && a[k] === true, tech = s && s.tech;
    const btn = (key, ic, label, fn, o) => { o = o || {}; return h('div', { class: 'f ubtn' + (o.big ? ' big' : '') + (o.off ? ' disabled' : ''), 'data-key': key, ...(o.first ? { 'data-first': '' } : {}), role: 'button', 'aria-label': label, onclick: o.off ? () => {} : fn }, icon(ic)); };
    const art = h('div', { class: 'upm-art' }, h('div', { class: 'upm-ph', text: '♪' }));
    if (s && s.artKey && svc) { const im = document.createElement('img'); im.alt = ''; im.onerror = () => { im.remove(); }; im.src = 'http://127.0.0.1:' + svc.port + '/api/monitor/art?k=' + encodeURIComponent(s.artKey); art.appendChild(im); }
    if (has && hiRes(tech)) { const b = document.createElement('img'); b.className = 'upm-hires'; b.alt = 'Hi-Res Audio'; b.src = 'img/hires.png'; art.appendChild(b); }
    const title = t ? (t.title || 'Không rõ bài hát') : !s || s.status === 'connecting' ? 'Đang kết nối tới loa…' : s.status === 'unavailable' ? 'Loa không phản hồi' : has ? 'Loa không cung cấp thông tin bài hát' : 'Không có bài nào đang phát trên loa';
    const isDsd = !!tech && tech.format === 'DSD';
    /* bitrate: as stated by the speaker's metadata, else the file's average (size / duration), else for DSD the exact uncompressed rate (DSD64 stereo = 5645 kbps) */
    const kbps = !tech ? 0 : tech.bitrateKbps || (isDsd && tech.sampleRate ? Math.round((tech.sampleRate >= 2000000 ? tech.sampleRate : tech.sampleRate * 8) * (tech.channels || 2) / 1000) : 0);
    const specs = tech ? [isDsd ? (dsdName(tech.sampleRate) || 'DSD') : tech.format, isDsd ? '' : (tech.sampleRate ? (tech.sampleRate / 1000) + ' kHz' : ''), isDsd ? '' : (tech.bitDepth ? tech.bitDepth + '-bit' : ''), kbps ? kbps + ' kbps' : ''].filter(Boolean).join(' · ') : '';
    const pos = posNow(), pct = s && s.duration ? Math.min(100, pos / s.duration * 100) : 0, nx = s && s.next;
    const ctl = has ? h('div', { class: 'upm-ctl' },
      can('previous') ? btn('uprev', 'prev', 'Bài trước', () => cmd(c, ui, 'prev')) : null, can('seek') ? btn('ub10', 'back10', 'Lùi 10 giây', () => cmd(c, ui, 'seek', Math.max(0, posNow() - 10))) : null,
      btn('uplay', playing ? 'pause' : 'play', playing ? 'Tạm dừng' : 'Phát', () => cmd(c, ui, playing ? 'pause' : 'play'), { big: true, first: true }), btn('ustop', 'stop', 'Dừng', () => cmd(c, ui, 'stop'), { off: s.transport === 'stopped' }),
      can('seek') ? btn('uf10', 'fwd10', 'Tới 10 giây', () => cmd(c, ui, 'seek', posNow() + 10)) : null, can('next') ? btn('unext', 'next', 'Bài sau', () => cmd(c, ui, 'next')) : null) : null;
    const badges = has ? h('div', { class: 'upm-badges' }, specs ? h('span', { class: 'upm-spec', text: specs }) : null) : null;
    requestAnimationFrame(fitTitle);
    return h('div', { class: 'upm' },
      h('div', { class: 'upm-head' }, h('span', { class: 'upm-logo', text: 'UPnP' }), h('span', { class: 'upm-dot ' + (!ok ? (s && s.status === 'unavailable' ? 'bad' : 'warn') : playing ? 'ok' : 'warn') }), h('span', { class: 'upm-state', text: stateText(s) }), h('span', { class: 'upm-spk', text: rr.name })),
      h('div', { class: 'upm-main' }, art, h('div', { class: 'upm-info' },
        h('div', { class: 'upm-title', text: title }), t && t.artist ? h('div', { class: 'upm-artist', text: t.artist }) : null, t && t.album ? h('div', { class: 'upm-album', text: t.album }) : null, badges,
        has ? h('div', { class: 'upm-prog' }, h('div', { class: 'upm-track' }, h('i', { id: 'u-bar', style: 'width:' + pct + '%' })), h('div', { class: 'upm-time' }, h('span', { id: 'u-pos', text: fmt(pos) }), h('span', { text: s.duration ? fmt(s.duration) : '--:--' }))) : null,
        ctl,
        has ? h('div', { class: 'upm-next' }, h('div', { class: 'upm-nl', text: 'Tiếp theo' }), nx ? h('div', { class: 'upm-nt' }, h('span', { class: 'upm-n1', text: nx.title || '' }), nx.artist ? h('span', { class: 'upm-n2', text: nx.artist }) : null) : h('div', { class: 'upm-n2', text: 'Loa chưa báo bài kế tiếp' })) : null)),
      h('div', { class: 'upm-foot' }, h('span', { text: 'UPnP · ' + (ok ? 'Đã kết nối' : st.err ? 'Lỗi: ' + st.err : 'Chưa kết nối') }), s && s.events ? h('span', { text: 'Nhận sự kiện từ loa' }) : null));
  }
  (self.G2P = self.G2P || {}).upnpmon = { screen, patch, stop, fitTitle, dsdName };
})();
