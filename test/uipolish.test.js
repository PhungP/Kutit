const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'); const rd = f => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');
// Source-level guards for the 1.8 UI polish (the behaviour itself was measured in the browser preview; see docs/UI_AUDIT_v1.8.md). They stop the defects from creeping back.
test('F-03: action menus never draw a static primary button (focus must be the strongest mark); confirm and Done opt in explicitly', () => {
  const m = rd('main.js'); assert.ok(!/i === 0 \? ' primary'/.test(m), 'no "first button is primary" rule'); assert.ok(/b\.primary && !b\.danger \? ' primary'/.test(m)); assert.match(m, /label: action \|\| 'Đồng ý', primary: true/); assert.match(m, /label: 'Xong', primary: true/);
});
test('F-01/F-08: dialog button area scrolls within the screen; fade-in runs once per dialog (not on every re-render)', () => {
  const m = rd('main.js'), css = rd('ui.css'); assert.match(m, /class: 'dbtns'/); assert.match(m, /fresh = !d\._shown/); assert.match(css, /\.dlg\{[^}]*max-height:960px/); assert.match(css, /\.dbtns\{[^}]*overflow-y:auto/);
});
test('F-02: list rows are one line with ellipsis and a fixed height; 7 rows per page fit inside the safe area', () => {
  const css = rd('ui.css'), l = rd('libui.js'); assert.match(css, /\.list \.row\{height:88px/); assert.match(css, /\.row>span:first-child\{[^}]*text-overflow:ellipsis/); assert.match(l, /const ROWS = 7,/); assert.ok(!/\.list\{[^}]*max-height:830px/.test(css));
});
test('F-05: focusing the seek bar must not change layout (transform, not height)', () => { const css = rd('ui.css'); assert.match(css, /\.seek\.focus \.bar\{transform:scaleY/); assert.ok(!/\.seek\.focus \.bar\{height/.test(css)); });
test('F-06/F-07: artwork fades in and non-square pictures are shown whole', () => { const css = rd('ui.css'), ui = rd('ui.js'); assert.match(ui, /classList\.add\('fit'\)/); assert.match(ui, /classList\.add\('fd'\)/); assert.match(css, /img\.fd\.ld\{opacity:1\}/); assert.match(css, /img\.fit[^{]*\{[^}]*object-fit:contain/); });
test('F-09: toasts carry a severity edge; the level is computed once in the controller', () => { assert.match(rd('controller.js'), /this\.s\.toastWarn = /); assert.match(rd('main.js'), /c\.s\.toastWarn \? ' warn'/); assert.match(rd('ui.css'), /\.toast\.warn\{border-left-color:var\(--warn\)\}/); });
test('F-04: the empty state spans the full grid width', () => { assert.match(rd('ui.css'), /\.empty\{grid-column:1\/-1/); assert.match(rd('libui.js'), /emptyEl\(c, ui, v\.empty\)/); });

test('1.8.2: long-text dialogs scroll in a focusable pane that scrolls with Up/Down; Now Playing has a centred 5-slot transport row and a grouped volume capsule', () => {
  const m = rd('main.js'), css = rd('ui.css'), np = rd('nowplaying.js');
  assert.match(m, /class: 'f dscroll'/); assert.match(m, /sbUpdate\(el\)/); assert.match(m, /_focusPane/); assert.match(css, /\.dscroll\{max-height:560px;overflow:hidden/); assert.match(css, /\.dlg\.wide\{min-width:1000px\}/);
  assert.match(css, /\.ctlrow\.main\{display:grid;grid-template-columns:repeat\(5,1fr\)/); assert.match(np, /class: 'grp vgrp'/); assert.match(np, /fmtChips\(t\)/); assert.match(css, /\.art\{width:640px;height:640px\}/);
});

test('1.8.4: tiles are back to the 1.8.2 look (one-line title, 24/20 px, original spacing); long titles slide only while their tile/row has focus; the 1.8.3 tab/filter styling is kept', () => {
  const css = rd('ui.css'), l = rd('libui.js'), u = rd('ui.js');
  assert.ok(!/-webkit-line-clamp/.test(css), 'no two-line titles'); assert.ok(!/\.tile \.t(title|sub|cov)/.test(css), 'no 1.8.3 tile overrides'); assert.match(css, /\.ttitle\{margin-top:10px;font-size:24px/); assert.match(css, /\.tsub\{font-size:20px/); assert.ok(!/\.grid\{gap:12px/.test(css)); assert.match(l, /sub: \[a\.artist, a\.year \|\| ''\]\.filter\(Boolean\)\.join\(' · '\)/); assert.ok(!/tail: a\.year/.test(l));
  assert.match(l, /class: 'ttitle mqf'/); assert.match(l, /class: 'mqf' \}, h\('span', \{ class: 'mq', text: r\.label/); assert.match(css, /\.mqf \.mq\.run\{display:inline-block/); assert.match(u, /focusMarquee\(el\)/); assert.match(u, /const focusMarquee = el =>/);
  assert.match(css, /\.tab\.sel\{[^}]*box-shadow:inset 0 -6px 0 var\(--accent\)/); assert.match(css, /\.btn\.flt\{background:transparent/); assert.match(l, /class: 'f tab' \+ \(k === st\.tab \? ' sel' : ''\)/);
});

test('2.6.0: focus appears without a cross-fade, a mouse never selects text, and the classic skin keeps long menus and album rows on screen', () => {
  const css = rd('ui.css'), lux = rd('ui-luxury.css'), l = rd('libui.js');
  for (const s of [css, lux]) { assert.ok(!/(^|\})\.f\{[^}]*transition/m.test(s), '.f has no transition'); assert.match(s, /html\{cursor:default;-webkit-user-select:none;user-select:none\}/); }
  assert.match(css, /\.dbtns\.cols\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/); assert.match(l, /rowsMax: self\.G2P\.skin\.rich\(\) \? 4 : 5/);
});
