// Interface skins: "classic" (ui.css) and "typo" (ui-typo.css). Only the chosen stylesheet is loaded; the classic look must stay untouched.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');

function loadSkin(stored) {
  const store = new Map(stored ? [['g2p.skin', stored]] : []), link = { href: '', setAttribute(k, v) { this.href = v; } };
  const ctx = { self: {}, localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) }, document: { getElementById: id => (id === 'skincss' ? link : null) }, setTimeout: (f) => 0 };
  ctx.self = ctx; vm.runInNewContext(rd('skin.js'), ctx); return { S: ctx.G2P.skin, store, link };
}
test('skin: default is classic; luxury is remembered and swaps only the stylesheet link; junk values fall back to classic; the removed Typography/Gallery skins map to Luxury', () => {
  let r = loadSkin(); assert.equal(r.S.id, 'classic'); assert.ok(r.S.is('classic'));
  r = loadSkin('luxury'); assert.equal(r.S.id, 'luxury'); r = loadSkin('nonsense'); assert.equal(r.S.id, 'classic');
  r = loadSkin(); r.S.set('luxury', () => {}); assert.equal(r.S.id, 'luxury'); assert.equal(r.store.get('g2p.skin'), 'luxury'); assert.equal(r.link.href, 'ui-luxury.css'); r.S.set('bogus'); assert.equal(r.S.id, 'luxury', 'unknown skin ignored');
  r.S.set('classic'); assert.equal(r.link.href, 'ui.css'); assert.equal(r.store.get('g2p.skin'), 'classic');
  assert.equal(JSON.stringify(r.S.list), JSON.stringify(['classic', 'luxury'])); assert.equal(r.S.next(), 'luxury'); assert.ok(!r.S.rich()); r.S.set('luxury'); assert.ok(r.S.rich()); assert.equal(r.S.next(), 'classic');
  for (const old of ['typo', 'gallery']) assert.equal(loadSkin(old).S.id, 'luxury', old + ' -> luxury'); assert.equal(loadSkin('studio').S.id, 'classic'); assert.equal(loadSkin('constructor').S.id, 'classic'); assert.equal(loadSkin('toString').S.id, 'classic');
});
test('skin: index.html picks ONE stylesheet before first paint and loads skin.js; the CSS files ship, the removed skins are gone', () => {
  const html = rd('index.html'); assert.match(html, /g2p\.skin/); assert.match(html, /id="skincss"/); assert.ok(!/<link rel="stylesheet" href="ui(-luxury)?\.css">/.test(html), 'no static stylesheet link (it would load both)');
  assert.match(html, /<script src="skin\.js"><\/script>/); assert.ok(html.indexOf('skin.js') < html.indexOf('nowplaying.js')); assert.match(html, /luxury\.js/);
  for (const f of ['ui.css', 'ui-luxury.css', 'luxury.js']) assert.ok(fs.existsSync(path.join(__dirname, '..', 'app', f)), f);
  for (const f of ['ui-typo.css', 'ui-gallery.css', 'ui-luxury-fx.css', 'img/vinyl.svg']) assert.ok(!fs.existsSync(path.join(__dirname, '..', 'app', f)), f + ' was removed');
});
test('skin: the classic stylesheet has no typography-skin rules (the classic look is untouched)', () => {
  const css = rd('ui.css'); for (const sel of ['.upnext', '.clock', '.npmain', '.nav .ico', '--r-pill', '.np-gallery', '.spkbox']) assert.ok(!css.includes(sel), sel);
});
test('skin: luxury stylesheet keeps the design-system guard (tokens, dark linear gradients only, inset focus markers only, two weights, one text family plus monospace, no scaling on focus)', () => {
  const css = rd('ui-luxury.css'); for (const tok of ['--bg:', '--text:', '--accent:', '--fs-display:', '--s1:', '--r:']) assert.ok(css.includes(tok), tok);
  assert.ok(!/(radial|conic)-gradient|backdrop-filter|blur\(|drop-shadow|text-shadow/.test(css)); for (const m of css.matchAll(/box-shadow:([^;}]*)/g)) assert.ok(/^\s*(inset|none)/.test(m[1]), m[1]);
  assert.ok(!/transform:scale\((?!Y)/i.test(css)); for (const m of css.matchAll(/border-radius:([^;}]*)/g)) assert.ok(/^(var\(--r\)|50%|0)$/.test(m[1].trim()), m[1]);
  const w = new Set([...css.matchAll(/font-weight:(\d+)/g)].map(m => m[1])); assert.deepEqual([...w].sort(), ['400', '700']); assert.equal((css.match(/font-family:(?!inherit|var\(--mono\))/g) || []).length, 0);
  assert.ok(!/[^-a-z]inset:/.test(css), 'no CSS inset property (Chromium 85)'); assert.ok(!/@import/.test(css), 'one self-contained file'); assert.match(css, /--accent:#cba36b/); assert.match(css, /--bg:#000/); assert.match(css, /prefers-reduced-motion/);
});
test('skin: typography JS is gated by the skin (classic markup unchanged: no nav icons, no row numbers, no Up next strip)', () => {
  const np = rd('nowplaying.js'), m = rd('main.js'), l = rd('libui.js'), s = rd('screens.js');
  assert.match(np, /if \(self\.G2P\.skin\.rich\(\)\) return renderTypo\(c, ui\)/); assert.match(np, /class: 'upnext'/); assert.match(np, /'un:' \+ x\.id/); assert.match(np, /queueJump\(x\.id\)/); assert.match(np, /'data-key': 'unall'/); assert.match(np, /class: 'clock'/);
  assert.match(m, /\.\.\.\(TY \? \[self\.G2P\.nowplaying\.ico/); assert.match(m, /if \(TY\) self\.G2P\.nowplaying\.fit\(\)/); assert.match(l, /self\.G2P\.skin\.rich\(\) \? \[h\('span', \{ class: 'ix'/);
  assert.match(s, /if \(self\.G2P\.skin\.rich\(\)\) return self\.G2P\.homedash\.render\(c, ui\)/);
  // the classic Now Playing markup is still there
  assert.match(np, /cbtn\('shf', 'shuffle'/); assert.match(np, /fmtChips\(t\)/);
});
test('skin: both skins keep every Now Playing control (same data-keys)', () => {
  const np = rd('nowplaying.js'); for (const k of ['seek', 'prev', 'play', 'next', 'shf', 'rep', 'fav', 'queue', 'lyr', 'details', 'vol']) assert.ok(np.includes("'" + k + "'"), k);
});

test('luxury skin: Pure/Ambient buttons, round icon buttons, wide album/artist cards and the album page exist only for this skin', () => {
  const np = rd('nowplaying.js'), lib = rd('libui.js'); assert.match(np, /skin\.is\('luxury'\) \? \[tbtn\('pure'/); assert.match(np, /class: 'f ibtn'/); assert.ok(!/SK === 'gallery'|np-gallery/.test(np + rd('main.js')));
  assert.match(lib, /function luxHead/); assert.match(lib, /kind: 'alb'/); assert.match(lib, /kind: 'arc'/); assert.match(lib, /cols = \(\) => \(self\.G2P\.skin\.rich\(\) \? 4 : 5\)/); assert.ok(!/setFx|g2p\.fx/.test(rd('settingsui.js') + rd('skin.js') + rd('index.html')), 'the effects switch is gone');
  const css = rd('ui-luxury.css'); for (const k of ['.ibtn{', '.tile.alb', '.tile.arc', '.dhead.lux']) assert.ok(css.includes(k), k);
});
test('luxury: visualizer helpers are bounded and deterministic; styles cycle; the layer owns keys but lets media keys through', () => {
  const L = require('../app/luxury.js'); assert.deepEqual(L.STYLES, ['waveform', 'bars', 'spectrum', 'circle', 'ambient']);
  for (let i = 0; i < 100; i++) for (const t of [0, 1234, 99999]) { const v = L.level(i, t, 1); assert.ok(v >= 0.04 && v <= 1, String(v)); assert.equal(v, L.level(i, t, 1)); } assert.ok(L.level(3, 500, 0.5) <= 0.5);
  assert.equal(L.next('ambient', 1), 'waveform'); assert.equal(L.next('waveform', -1), 'ambient'); assert.equal(L.next('bars', 1), 'spectrum');
  const src = rd('luxury.js'); assert.match(src, /415, 19, 413, 417, 412, 10252/); assert.match(src, /DECORATIVE/); assert.match(src, /prefers-reduced-motion/);
});
test('volume: the last value is remembered per speaker and the real one is read when a session is adopted; Luxury has no mute button and one Pure/Ambient button', () => {
  const ct = rd('controller.js'); assert.match(ct, /g2p\.lastvol/); assert.match(ct, /this\.s\.volume = this\._loadVol\(udn\)/); assert.match(ct, /_startSessionPoll\(\); this\._sessionCmd\('refreshAudio'\)/);
  const np = rd('nowplaying.js'), rich = np.slice(np.indexOf('function renderTypo')); assert.ok(!/tbtn\('mute'/.test(rich) && !/tbtn\('ambient'/.test(rich) && true);
});
test('classic skin: has the Nghe thuần (Pure Listening) button and its stylesheet block; both skins draw the cover at the same size', () => {
  assert.match(rd('nowplaying.js'), /cbtn\('pure', 'pure', 'Nghe thuần', \(\) => self\.G2P\.luxury\.open\(c, 'pure'\)/); assert.match(rd('ui.css'), /#lux\{position:fixed/); assert.match(rd('luxury.js'), /getComputedStyle\(document\.documentElement\)/);
  assert.match(rd('ui.css'), /--artw:min\(760px,calc\(100vh - 300px\)\)/); assert.match(rd('ui-luxury.css'), /\.art\{width:760px;height:760px/);
});
test('i18n: release notes show the English part after the <!--EN--> marker; the listening-time row translates each figure on its own', () => {
  const su = rd('settingsui.js'); assert.match(su, /split\('<!--EN-->'\)/); assert.match(su, /\[hb\.todayMs, hb\.weekMs, hb\.totalMs\]\.map\(ms => self\.G2P\.i18n\.tr\(fmtMs\(ms\)\)\)/); assert.match(rd('core/updates.js'), /body\.slice\(0, 4000\)/);
});
test('brand: the logo is in the menu, the splash and About; the launcher icon is square and the service icon is square', () => {
  assert.match(rd('main.js'), /img\/logo\.png/); assert.match(rd('settingsui.js'), /img\/logo\.png/); assert.match(rd('index.html'), /id="splash"><img src="img\/logo\.png"/);
  const size = f => { const b = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(size('icon.png'), [512, 512]); assert.deepEqual(size('img/logo-gold.png'), [128, 128]); assert.match(rd('ui-luxury.css'), /content:url\(img\/logo-gold\.png\)/); assert.deepEqual(size('service/icon.png'), [117, 117]); assert.deepEqual(size('img/logo.png'), [128, 128]);
});
test('back: every page but Now Playing asks before leaving; UPnP keeps the JBL orange; About colours "Play"', () => {
  const m = rd('main.js'); assert.match(m, /ui\.screen !== 'np'\) ui\.askExit\(\)/); assert.equal(m.split('getCurrentApplication().exit()').length, 2, 'the only exit is behind the question');
  assert.match(rd('ui.css'), /body\.upnp-mode\{--accent:#ff5a1f/); assert.match(rd('settingsui.js'), /'Kutit', h\('span', \{ text: 'Play' \}\)/);
});
