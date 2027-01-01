// Luxury Home dashboard, confirmation dialogs and remote focus. Node tests with a minimal DOM stand-in; layout on screen is checked by scripts/ui-shots.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');

class El {
  constructor(tag) { this.nodeType = 1; this.tag = tag; this.attrs = {}; this.kids = []; this.className = ''; this.events = {}; this.text = null; this.style = {}; }
  set textContent(v) { this.text = String(v); this.kids = []; } get textContent() { return this.text !== null ? this.text : this.kids.map(k => k.textContent).join(''); }
  setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } hasAttribute(k) { return k in this.attrs; }
  addEventListener(k, f) { this.events[k] = f; } append(...k) { this.kids.push(...k); } appendChild(k) { this.kids.push(k); return k; }
  all(pred, out = []) { if (pred(this)) out.push(this); for (const k of this.kids) if (k instanceof El) k.all(pred, out); return out; }
}
const byClass = (root, c) => root.all(e => e.className.split(' ').includes(c));
const byKey = (root, k) => root.all(e => e.attrs['data-key'] === k)[0];

function load() {
  const ctx = { document: { createElement: t => new El(t), createTextNode: s => { const e = new El('#text'); e.textContent = s; return e; } } };
  ctx.self = ctx; vm.createContext(ctx); vm.runInContext(rd('ui.js'), ctx);
  ctx.G2P.nowplaying = { ico: () => new El('svg'), fmtMeta: () => new El('div') }; ctx.G2P.libui = { st: {} };
  vm.runInContext(rd('homedash.js'), ctx); return ctx;
}
const track = (id, over) => Object.assign({ id, title: 'Title ' + id, artist: 'Artist', album: 'Album' }, over);
function controller(o = {}) {
  const tracks = o.tracks || [], cur = o.current || null;
  return { s: { track: cur, position: 30, duration: cur ? 120 : 0 }, pb: { state: o.state || 'Idle' }, selected: o.speaker || null, storages: o.storages || [], updateInfo: null,
    lib: { size: tracks.length, rev: 1, albums: () => tracks.slice(0, 2), artists: () => tracks.slice(0, 1), recents: () => tracks, favorites: () => o.favs || [], habits: () => ({ todayMs: 0, weekMs: 0, week: Array.from({ length: 7 }, () => ({ ms: 0 })) }) },
    pls: { list: () => [] }, netSources: { list: () => o.nets || [] }, coverUrl: () => null, displayName: d => d.name, stateText: () => 'Sẵn sàng' };
}
const UI = () => { const log = []; return { log, go: (...a) => log.push(['go', ...a]), trackMenu: t => log.push(['menu', t.id]), addDlnaFlow: () => log.push(['dlna']), addWebdavFlow: () => log.push(['webdav']), cloudFlow: p => log.push(['cloud', p]), netSourceMenu: id => log.push(['net', id]) }; };

test('Home, empty library: asks for music, shows zeros and empty notes, nothing invented', () => {
  const ctx = load(), ui = UI(), root = ctx.G2P.homedash.render(controller(), ui);
  assert.ok(byKey(root, 'h:addsrc').hasAttribute('data-first')); byKey(root, 'h:addsrc').events.click(); assert.deepEqual(ui.log[0], ['go', 'src', true]);
  assert.deepEqual(byClass(root, 'ds-n').map(e => e.textContent), ['0', '0', '0', '0']); assert.equal(byClass(root, 'dempty').length, 2); assert.equal(byClass(root, 'dtile').length, 0);
});
test('Home, missing speaker and missing artwork: says so, keeps the placeholder icon', () => {
  const ctx = load(), t = track('a'), root = ctx.G2P.homedash.render(controller({ tracks: [t], current: t }), UI());
  assert.match(byClass(root, 'dout')[0].textContent, /Chưa chọn loa/); assert.match(byClass(root, 'dh-time')[0].textContent, /Chưa chọn loa/);
  const art = byClass(root, 'dh-art')[0]; assert.equal(art.kids.length, 1); assert.equal(art.kids[0].tag, 'svg');
});
test('Home: at most 6 recent and 3 favourite cards; long titles stay whole in the DOM (the stylesheet cuts them); keys are unique', () => {
  const long = 'X'.repeat(300), list = Array.from({ length: 20 }, (_, i) => track('t' + i, { title: long, artist: long, album: long })), ui = UI();
  const ctx = load(), root = ctx.G2P.homedash.render(controller({ tracks: list, favs: list, current: list[0], state: 'Playing', speaker: { name: long, kind: 'upnp' } }), ui);
  assert.equal(byClass(root, 'dtile').length, 6); assert.equal(byClass(root, 'dfav').length, 3); assert.equal(byClass(root, 'dh-title')[0].textContent, long);
  const keys = root.all(e => e.attrs['data-key']).map(e => e.attrs['data-key']); assert.equal(new Set(keys).size, keys.length);
  byKey(root, 'h:recent:t1').events.click(); byKey(root, 'h:continue').events.click(); assert.deepEqual(ui.log, [['menu', 't1'], ['go', 'np', true]]);
});
test('Home quick access: a configured source opens its menu, a missing one starts the add flow; USB reflects what is mounted', () => {
  const ctx = load(), ui = UI(), root = ctx.G2P.homedash.render(controller({ nets: [{ id: 'n1', type: 'cloud', provider: 'gdrive' }], storages: [{ label: 'music' }] }), ui);
  for (const k of ['dlna', 'webdav', 'gdrive', 'onedrive', 'usb']) byKey(root, 'h:q:' + k).events.click();
  assert.deepEqual(ui.log, [['dlna'], ['webdav'], ['net', 'n1'], ['cloud', 'onedrive'], ['go', 'src', true]]); assert.match(byKey(root, 'h:q:usb').textContent, /Chưa cắm/); assert.match(byKey(root, 'h:q:gdrive').textContent, /Đã thêm/);
});
test('stylesheets keep the Home text inside its boxes', () => {
  const css = rd('ui-luxury.css'); assert.match(css, /\.dh-title\{[^}]*-webkit-line-clamp:2/); for (const c of ['.dh-sub,.dh-album', '.dt-s', '.do-name']) assert.match(css, new RegExp(c.replace(/[.]/g, '\\.') + '\\{[^}]*text-overflow:ellipsis'));
});
test('dialogs: every confirmation starts on "Hủy" and names the action; destructive calls all pass a label', () => {
  const m = rd('main.js'); assert.match(m, /ui\.confirm = \(title, body, yes, action\) =>[^\n]*buttons: \[\{ label: 'Hủy'[^\n]*danger: true[^\n]*render\('dlg:0'\)/);
  const calls = (m + rd('settingsui.js')).match(/ui\.confirm\('[^\n]*/g); assert.ok(calls.length >= 14);
  for (const line of calls) assert.match(line, /, '(Thoát|Ẩn|Quên loa|Xóa nguồn|Khôi phục|Xóa)'\)/, line.slice(0, 60));
});
test('remote focus: arrows move along a confirm row and through a two-column action menu', () => {
  const ctx = load(), F = ctx.G2P.ui.Focus;
  const grid = (n, cols) => Array.from({ length: n }, (_, i) => { const left = (i % cols) * 500, top = Math.floor(i / cols) * 90; return { i, offsetParent: {}, classList: { add() {}, remove() {} }, scrollIntoView() {}, getBoundingClientRect: () => ({ left, top, right: left + 460, bottom: top + 76, width: 460, height: 76 }) }; });
  const use = els => { ctx.document.querySelectorAll = () => els; F.cur = null; F.set(els[0]); };
  use(grid(2, 2)); F.move('right'); assert.equal(F.cur.i, 1); F.move('right'); assert.equal(F.cur.i, 1); F.move('left'); assert.equal(F.cur.i, 0);
  use(grid(11, 2)); F.move('down'); assert.equal(F.cur.i, 2); F.move('right'); assert.equal(F.cur.i, 3); F.move('up'); assert.equal(F.cur.i, 1); for (let k = 0; k < 9; k++) F.move('down'); assert.ok(F.cur.i >= 9);
});
