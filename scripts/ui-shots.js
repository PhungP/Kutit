#!/usr/bin/env node
// Browser-preview screenshots and layout check of the UI at 1920x1080 (NOT a TV test). Needs Node 22+ and a Chromium-family browser.
//   node scripts/ui-shots.js <outDir> [skin=luxury]
// The library, speaker and playback state below are DEMO data injected into the preview page only; nothing here ships in the app.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const app = path.join(__dirname, '..', 'app'), out = path.resolve(process.argv[2] || 'ui-shots'), skin = process.argv[3] || 'luxury';
const BROWSER = process.env.BROWSER_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- runs inside the page
const SEED = long => `(() => {
  const c = G2P.app.c, ui = G2P.app.ui, L = c.lib;
  const art = (a, b) => { const v = document.createElement('canvas'); v.width = v.height = 400; const g = v.getContext('2d'), gr = g.createLinearGradient(0, 0, 400, 400); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 400, 400); g.strokeStyle = 'rgba(255,255,255,.35)'; for (let r = 40; r < 180; r += 34) { g.beginPath(); g.arc(200, 200, r, 0, 7); g.stroke(); } return v.toDataURL(); };
  const pals = [['#3a2c1c', '#b48a52'], ['#102a33', '#3f7f8f'], ['#2b1730', '#8a4f86'], ['#1d2b18', '#6f8f4a'], ['#33161a', '#a4545a'], ['#1a1f36', '#5668a8']];
  const albums = [['Demo Nocturnes', 'Demo Trio'], ['Harbour Lights', 'Sample Quartet'], ['Quiet Rooms', 'Test Ensemble'], ['Northern Lines', 'Example Band'], ['Paper Moon Suite', 'Demo Trio'], ['Slow Rivers', 'Sample Quartet']];
  const names = ['Opening', 'Evening Walk', 'Glass', 'Returning Home', 'Interlude', 'Last Train'];
  const covers = {}, ids = [];
  albums.forEach(([al, ar], i) => names.forEach((n, k) => { const t = L.upsert({ src: 'demo', path: al + '/' + k + '.flac', title: n + (k ? '' : ' (' + al + ')'), artist: ar, album: al, format: 'flac', sampleRate: 96000, bitsPerSample: 24, durationSec: 200 + k * 17, mtime: 1000 + i }); t.bits = 24; ids.push(t.id); if (i !== 3) covers[t.id] = art(...pals[i]); }));
  if (${long}) { const t = L.get(ids[0]); t.title = 'Concerto for an Extraordinarily Long Title That Keeps Going: IV. Allegro ma non troppo, con molto sentimento (2026 Remaster, Live)'; t.artist = 'The Very Long Named International Philharmonic Chamber Orchestra and Choir'; t.album = 'A Collection With A Remarkably Long Album Name, Volume Twelve'; }
  c.coverUrl = t => (t && covers[t.id]) || null;
  [20, 14, 8, 2, 32, 26, 0].forEach(i => { L.played(ids[i]); L.listened(ids[i], 260000); }); [1, 7, 13, 19].forEach(i => L.toggleFav(ids[i]));
  try { c.pls.create('Demo playlist'); } catch (e) {}
  c.s.selectedUdn = 'local:tv'; const cur = L.get(ids[0]); c.q.set(ids.slice(0, 8).map(i => L.get(i)), cur.id); c.s.track = cur; c.s.position = 74; c.s.duration = cur.dur; c.s.volume = 22; c.s.mute = false; c.pb.state = 'Playing'; c._emit();
})()`;
const CHECK = `(() => { const bad = []; for (const e of document.querySelectorAll('.f, .dlg, .dash > *')) { if (e.closest('.list, .dbtns, .dscroll')) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; if (r.right > 1921 || r.bottom > 1081 || r.left < -1 || r.top < -1) bad.push((e.getAttribute('data-key') || e.className) + ' ' + Math.round(r.right) + 'x' + Math.round(r.bottom)); } return bad; })()`;
// Remote-control behaviour, driven with real keydown events (the exit call is stubbed: there is no Tizen here)
const REMOTE = `(async () => {
  const app = G2P.app, ui = app.ui, F = G2P.ui.Focus, out = [], wait = () => new Promise(r => setTimeout(r, 60));
  let exits = 0; self.tizen = { application: { getCurrentApplication: () => ({ exit: () => { exits++; } }) } };
  const key = async k => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: k, bubbles: true })); await wait(); };
  const K = { left: 37, up: 38, right: 39, down: 40, ok: 13, back: 10009 };
  const check = (name, ok) => out.push((ok ? 'PASS ' : 'FAIL ') + name);
  const text = () => (F.cur ? F.cur.textContent.trim() : '');
  // every control of a screen can be reached with the four arrows
  const reach = async screen => { ui.dialog = null; ui.go(screen, true); await wait(); const start = F.key(), seen = new Set([start]), paths = [[]];
    const replay = async p => { ui.dialog = null; F.restore(start); for (const k of p) await key(K[k]); };
    for (let i = 0; i < paths.length && i < 200; i++) for (const d of ['up', 'down', 'left', 'right']) { if (ui.screen !== screen) ui.go(screen, true); await replay(paths[i]); if (F.key() === 'vol' && (d === 'left' || d === 'right')) continue; if (F.key() === 'seek' && (d === 'left' || d === 'right')) continue; await key(K[d]); if (!seen.has(F.key())) { seen.add(F.key()); paths.push(paths[i].concat(d)); } }
    const all = F.items().map(e => e.getAttribute('data-key')), lost = all.filter(k => !seen.has(k));
    check(screen + ': ' + all.length + ' controls reachable by arrows' + (lost.length ? ' - UNREACHABLE ' + lost.join(', ') : ''), !lost.length); };
  for (const s of ['home', 'np', 'set']) await reach(s);
  for (const screen of ['home', 'lib', 'lists', 'src', 'spk', 'set']) { ui.dialog = null; ui.go(screen, true); await wait(); await key(K.back); const d = ui.dialog; check(screen + ': Back asks before leaving, focus on Hủy', !!d && d.kind === 'confirm' && text() === 'Hủy'); await key(K.ok); check(screen + ': OK on the default closes the dialog without exiting', !ui.dialog && exits === 0 && ui.screen === screen); }
  ui.go('home', true); await wait(); await key(K.back); await key(K.back); check('Back closes the exit dialog', !ui.dialog && exits === 0);
  await key(K.back); await key(K.right); check('Right reaches Thoát', text() === 'Thoát'); await key(K.ok); check('Thoát exits once', exits === 1);
  ui.dialog = null; ui.go('np', true); await wait(); await key(K.back); check('Now Playing: Back goes to the menu, no dialog', !ui.dialog && F.key() === 'nav:np'); await key(K.back); check('Now Playing: second Back goes Home, no dialog', !ui.dialog && ui.screen === 'home');
  const t = app.c.s.track; for (const [name, open] of [['hide track', () => ui.hideTrackAsk(t)], ['clear history', () => ui.confirm('a', 'b', () => { exits += 100; }, 'Xóa')]]) { ui.dialog = null; ui.go('home', true); await wait(); open(); await wait(); check(name + ': confirmation starts on Hủy', text() === 'Hủy'); await key(K.ok); check(name + ': nothing removed by a stray OK', exits === 1 && !!app.c.lib.get(t.id) && !app.c.lib.hideT.has(t.id)); }
  ui.dialog = null; ui.go('lib', true); await wait(); ui.trackMenu(t, [t]); await wait(); const n = ui.dialog.buttons.length, got = new Set([F.key()]);
  for (let r = 0; r < 12; r++) { for (const d of ['right', 'left']) { await key(K[d]); got.add(F.key()); } await key(K.down); got.add(F.key()); }
  for (let r = 0; r < 12; r++) { await key(K.right); got.add(F.key()); await key(K.up); got.add(F.key()); }
  check('track menu: all ' + n + ' buttons reachable, focus stays in the dialog', got.size === n && [...got].every(k => k.startsWith('dlg:')));
  return out;
})()`;
const SHOTS = [
  ['home', "G2P.app.ui.go('home', true)"],
  ['now-playing', "G2P.app.ui.go('np', true)"],
  ['dialog-exit', "G2P.app.ui.go('home', true); G2P.app.ui.askExit()"],
  ['dialog-track-menu', "G2P.app.ui.go('lib', true); G2P.app.ui.trackMenu(G2P.app.c.s.track, [G2P.app.c.s.track])"],
  ['dialog-confirm-hide', "G2P.app.ui.go('lib', true); G2P.app.ui.hideTrackAsk(G2P.app.c.s.track)"],
  ['dialog-speaker', "G2P.app.ui.go('spk', true); G2P.app.ui.speakerMenu('local:tv')"],
  ['library', "G2P.app.ui.go('lib', true)"],
  ['speakers', "G2P.app.ui.go('spk', true)"],
  ['settings', "G2P.app.ui.go('set', true)"],
];

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((q, r) => { const f = path.join(app, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(app + path.sep)) { r.writeHead(403); return r.end(); } fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html', profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kutit-shots-'));
  const proc = cp.spawn(BROWSER, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1920,1080', '--hide-scrollbars', '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((ok, no) => { let s = ''; const t = setTimeout(() => no(new Error('browser did not start')), 20000); proc.stderr.on('data', d => { s += d; const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(s); if (m) { clearTimeout(t); ok(m[1]); } }); });
  const port = new URL(ws).port, page = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(x => x.type === 'page');
  const sock = new WebSocket(page.webSocketDebuggerUrl); await new Promise(ok => { sock.onopen = ok; });
  let seq = 0; const wait = new Map(), errors = [];
  sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text); };
  const send = (method, params) => new Promise(ok => { const id = ++seq; wait.set(id, ok); sock.send(JSON.stringify({ id, method, params })); });
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear(); localStorage.setItem('g2p.skin', ${JSON.stringify(skin)});` });
  const report = [];
  const open = async () => { await send('Page.navigate', { url }); await sleep(6000); await run("(() => { const s = document.getElementById('splash'); if (s) s.remove(); })()"); };
  const shot = async name => { await sleep(900); await run("(() => { G2P.app.c.s.toast = ''; const t = document.querySelector('.toast'); if (t) t.remove(); })()"); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.result.data, 'base64')); const bad = await run(CHECK); report.push(name + ': ' + (bad.length ? 'OUTSIDE SCREEN ' + bad.join(', ') : 'all controls inside 1920x1080')); };
  try {
    await open(); await run("G2P.app.ui.go('home', true)"); await shot('home-empty');
    await run(SEED(false)); for (const [name, js] of SHOTS) { await run('G2P.app.ui.dialog = null'); await run(js); await shot(name); }
    await open(); await run(SEED(false)); report.push(...await run(REMOTE));
    await open(); await run(SEED(true)); await run("G2P.app.ui.go('home', true)"); await shot('home-long-titles'); await run("G2P.app.ui.go('np', true)"); await shot('now-playing-long-titles');
    console.log(report.join('\n')); if (errors.length) console.log('page errors:\n' + [...new Set(errors)].slice(0, 10).join('\n'));
  } finally { sock.close(); proc.kill(); server.close(); await sleep(500); fs.rmSync(profile, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
