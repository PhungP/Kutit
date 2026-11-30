// Interface skins: "classic" (ui.css) and "typo" (ui-typo.css). Only the chosen stylesheet is loaded; the classic look must stay untouched.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');

function loadSkin(stored) {
  const store = new Map(stored ? [['g2p.skin', stored]] : []), link = { href: '', setAttribute(k, v) { this.href = v; } };
  const ctx = { self: {}, localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) }, document: { getElementById: id => (id === 'skincss' ? link : null) }, setTimeout: (f) => 0 };
  ctx.self = ctx; vm.runInNewContext(rd('skin.js'), ctx); return { S: ctx.G2P.skin, store, link };
}
test('skin: default is classic; typo is remembered and swaps only the stylesheet link; junk values fall back to classic', () => {
  let r = loadSkin(); assert.equal(r.S.id, 'classic'); assert.ok(r.S.is('classic'));
  r = loadSkin('typo'); assert.equal(r.S.id, 'typo'); r = loadSkin('nonsense'); assert.equal(r.S.id, 'classic');
  r = loadSkin(); let done = 0; r.S.set('typo', () => done++); assert.equal(r.S.id, 'typo'); assert.equal(r.store.get('g2p.skin'), 'typo'); assert.equal(r.link.href, 'ui-typo.css');
  assert.equal(r.S.next(), 'gallery'); r.S.set('bogus'); assert.equal(r.S.id, 'typo', 'unknown skin ignored');
  r.S.set('classic'); assert.equal(r.link.href, 'ui.css'); assert.equal(r.store.get('g2p.skin'), 'classic');
  // four skins, cycling in order; rich() is true for every skin except classic; 'constructor'-style junk cannot select a skin
  assert.equal(JSON.stringify(r.S.list), JSON.stringify(['classic', 'typo', 'gallery'])); const seen = []; for (let i = 0; i < 3; i++) { seen.push(r.S.id + ':' + r.S.rich() + ':' + r.S.files[r.S.id]); r.S.set(r.S.next()); }
  assert.equal(seen.join(' '), 'classic:false:ui.css typo:true:ui-typo.css gallery:true:ui-gallery.css'); assert.equal(r.S.id, 'classic');
  assert.equal(loadSkin('studio').S.id, 'classic', 'the removed Studio skin falls back to classic'); assert.equal(loadSkin('gallery').S.id, 'gallery'); assert.equal(loadSkin('constructor').S.id, 'classic'); assert.equal(loadSkin('toString').S.id, 'classic');
});
test('skin: index.html picks ONE stylesheet before first paint and loads skin.js; both CSS files ship', () => {
  const html = rd('index.html'); assert.match(html, /g2p\.skin/); assert.match(html, /id="skincss"/); assert.ok(!/<link rel="stylesheet" href="ui(-typo)?\.css">/.test(html), 'no static stylesheet link (it would load both)');
  assert.ok(!/studio/.test(html)); assert.match(html, /gallery/); assert.match(html, /<script src="skin\.js"><\/script>/); assert.ok(html.indexOf('skin.js') < html.indexOf('nowplaying.js'));
  for (const f of ['ui.css', 'ui-typo.css', 'ui-gallery.css', 'img/vinyl.svg']) assert.ok(fs.existsSync(path.join(__dirname, '..', 'app', f)), f);
  for (const f of ['ui-studio.css', 'img/vinyl-studio.svg']) assert.ok(!fs.existsSync(path.join(__dirname, '..', 'app', f)), f + ' was removed');
});
test('skin: the classic stylesheet has no typography-skin rules (the classic look is untouched)', () => {
  const css = rd('ui.css'); for (const sel of ['.upnext', '.clock', '.npmain', '.mfmt', '.nav .ico', '--r-pill', '.np-gallery', '.spkbox']) assert.ok(!css.includes(sel), sel);
});
test('skin: typography stylesheet keeps the design-system guard (tokens, no gradients/blur/glow, inset focus markers only, two weights, one font-family, no scaling on focus)', () => {
  const css = rd('ui-typo.css'); for (const tok of ['--bg:', '--text:', '--accent:', '--fs-display:', '--s1:', '--r:']) assert.ok(css.includes(tok), tok);
  assert.ok(!/(linear|radial|conic)-gradient|backdrop-filter|blur\(|drop-shadow|text-shadow/.test(css)); for (const m of css.matchAll(/box-shadow:([^;}]*)/g)) assert.ok(/^\s*(inset|none)/.test(m[1]), m[1]);
  assert.ok(!/transform:scale\((?!Y)/i.test(css)); for (const m of css.matchAll(/border-radius:([^;}]*)/g)) assert.ok(/^(var\(--r\)|50%|0)$/.test(m[1].trim()), m[1]);
  const w = new Set([...css.matchAll(/font-weight:(\d+)/g)].map(m => m[1])); assert.deepEqual([...w].sort(), ['400', '700']); assert.equal((css.match(/font-family:/g) || []).length, 1);
  assert.match(css, /\.nav\.sel\{background:var\(--accent\)/); assert.match(css, /\.nav\{[^}]*border-radius:var\(--r\)/); assert.match(css, /\.cbtn\.big\{[^}]*border-radius:50%/); assert.match(css, /\.art\{[^}]*width:600px;height:600px/);
});
test('skin: typography JS is gated by the skin (classic markup unchanged: no nav icons, no row numbers, no Up next strip)', () => {
  const np = rd('nowplaying.js'), m = rd('main.js'), l = rd('libui.js'), s = rd('screens.js');
  assert.match(np, /if \(self\.G2P\.skin\.rich\(\)\) return renderTypo\(c, ui\)/); assert.match(np, /class: 'upnext'/); assert.match(np, /'un:' \+ x\.id/); assert.match(np, /queueJump\(x\.id\)/); assert.match(np, /'data-key': 'unall'/); assert.match(np, /class: 'clock'/);
  assert.match(m, /\.\.\.\(TY \? \[self\.G2P\.nowplaying\.ico/); assert.match(m, /if \(TY\) self\.G2P\.nowplaying\.fit\(\)/); assert.match(l, /self\.G2P\.skin\.rich\(\) \? \[h\('span', \{ class: 'ix'/);
  assert.match(s, /budget = TY \? 5 : 1e9/); assert.match(s, /class: 'f card' \+ \(TY \? ' hero' : ''\)/);
  // the classic Now Playing markup is still there
  assert.match(np, /cbtn\('shf', 'shuffle'/); assert.match(np, /fmtChips\(t\)/);
});
test('skin: both skins keep every Now Playing control (same data-keys)', () => {
  const np = rd('nowplaying.js'); for (const k of ['seek', 'prev', 'play', 'next', 'shf', 'rep', 'fav', 'queue', 'lyr', 'mute', 'details', 'vdn', 'vup']) assert.ok(np.includes("'" + k + "'"), k);
});

test('typography skin: focus is an empty accent rectangle (no underline or side-bar markers) and the title box keeps its descenders', () => {
  const css = rd('ui-typo.css'), tail = css.slice(css.indexOf('focus = an empty accent rectangle'));
  assert.match(tail, /\.btn\.focus,\.btn\.flt\.focus,\.cbtn\.focus,\.tbtn\.focus,\.un\.focus,\.unall\.focus,\.vbtn\.focus\{box-shadow:inset 0 0 0 3px var\(--accent\)\}/);
  assert.match(tail, /\.row\.focus,\.card\.focus\{box-shadow:inset 0 0 0 3px var\(--accent\)/); assert.match(tail, /\.btn,\.tab,\.cbtn,\.tbtn,\.un,\.unall,\.vbtn,\.btn\.flt\{border-bottom:0/);
  assert.match(css, /\.title\{[^}]*line-height:1\.14[^}]*max-height:280px/); assert.match(rd('nowplaying.js'), /\[104, 92, 80, 68, 58, 48, 40\]/);
});
test('gallery skin: built on ui-typo.css, purple accent, inset-only focus markers, no gradients/blur, vinyl ground drawn as a small SVG', () => {
  for (const f of ['ui-gallery.css']) {
    const css = rd(f); assert.ok(css.startsWith('@import url("ui-typo.css");'), f + ' imports the typography base first'); assert.match(css, /--accent:#7c5cff/); assert.match(css, /url\(img\/vinyl\.svg\)/);
    assert.ok(!/(linear|radial|conic)-gradient|backdrop-filter|blur\(|drop-shadow|text-shadow/.test(css), f); for (const m of css.matchAll(/box-shadow:([^;}]*)/g)) assert.ok(/^\s*(inset|none)/.test(m[1]), f + ' ' + m[1]);
    assert.ok(!/transform:scale\((?!Y)/i.test(css), f); assert.ok(css.length < 6000, f + ' stays a small override file');
  }
  for (const f of ['img/vinyl.svg']) { const svg = rd(f); assert.ok(svg.length < 9000 && svg.startsWith('<svg') && !/<image|href=|<script/i.test(svg), f + ' is plain vector shapes'); }
  const ga = rd('ui-gallery.css'); assert.match(ga, /\.nav\{border-radius:999px/); assert.match(ga, /\.np-gallery \.rc\{/);
  const np = rd('nowplaying.js'), m = rd('main.js'); assert.match(np, /class: 'np np-' \+ SK/); assert.match(np, /ui\.trackMenu\(x, list\)/); assert.match(np, /c\.lib\.recents\(\)/); assert.ok(!/spkbox|studio/.test(m + np), 'no Studio leftovers in the JS');
});
test('AUDIT: no CSS "inset" shorthand property in the typography/gallery skins (Chromium 85 on the TV lacks it; box-shadow inset is a different thing)', () => {
  for (const f of ['ui-typo.css', 'ui-gallery.css']) assert.ok(!/[^-a-z]inset:/.test(rd(f)), f);
});
