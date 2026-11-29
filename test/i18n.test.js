const test = require('node:test'), assert = require('node:assert/strict'); const I = require('../app/i18n.js');
test('brand is KutitPlay; every English key exists in Vietnamese and vice versa; unknown key falls back to itself', () => {
  assert.equal(I.BRAND, 'KutitPlay'); for (const l of ['en', 'zh', 'ko']) assert.deepEqual(Object.keys(I.TABLE[l]).filter(k => /^(nav|about)\./.test(k)).sort(), Object.keys(I.TABLE.vi).sort(), l);
  assert.equal(I.T('nav.np'), 'Đang phát'); assert.equal(I.T('no.such.key'), 'no.such.key');
});
test('no user-visible GRAPE2Play left in app/ (internal ids allowed)', () => {
  const fs = require('node:fs'), path = require('node:path'); const bad = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|html|css|xml)$/.test(e.name)) { const s = fs.readFileSync(p, 'utf8'); s.split('\n').forEach((l, i) => { if (/GRAPE2?Play|GRAPE/i.test(l) && !/GrapePlay1|grape2play-media|grape2play\.app\//.test(l)) bad.push(p + ':' + (i + 1)); }); } } })(path.join(__dirname, '..', 'app'));
  assert.deepEqual(bad, []);
});

test('official developer information is exact (name, GitHub, copyright) and used by About/config.xml/README; no leftover SamPlayer in the app', () => {
  const fs = require('node:fs'), path = require('node:path'); const root = path.join(__dirname, '..');
  assert.deepEqual(I.DEV, { name: 'Phan Kim Phụng', github: 'https://github.com/PhungP/Kutit', githubUser: 'PhungP', copyright: '© 2026 Phan Kim Phụng. All rights reserved.' });
  const cfg = fs.readFileSync(path.join(root, 'app', 'config.xml'), 'utf8'); assert.match(cfg, /<name>KutitPlay<\/name>/); assert.match(cfg, /<author href="https:\/\/github\.com\/PhungP\/Kutit">Phan Kim Phụng<\/author>/); assert.match(cfg, /<license>© 2026 Phan Kim Phụng\. All rights reserved\.<\/license>/); assert.match(cfg, /package="GrapePlay1"/, 'package id must not change');
  const ui = fs.readFileSync(path.join(root, 'app', 'settingsui.js'), 'utf8'); assert.match(ui, /Developed by/); assert.match(ui, /I\.DEV|D\.github/); const rd = fs.readFileSync(path.join(root, 'docs', 'README.md'), 'utf8'); assert.ok(rd.includes('Developed by **Phan Kim Phụng**') && rd.includes('https://github.com/PhungP/Kutit') && rd.includes('© 2026 Phan Kim Phụng. All rights reserved.'));
  const bad = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|html|css|xml)$/.test(e.name) && /SamPlayer/.test(fs.readFileSync(p, 'utf8'))) bad.push(p); } })(path.join(root, 'app')); assert.deepEqual(bad, []);
});

test('language files: JSON complete (checker), JS wrapper in sync, loaded by index.html, template engine translates composed strings and falls back to Vietnamese', () => {
  const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), root = path.join(__dirname, '..'), dir = path.join(root, 'app', 'lang'), html = fs.readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
  for (const l of ['en', 'zh', 'ko']) {
    const r = cp.spawnSync(process.execPath, [path.join(root, 'scripts', 'i18n-check.js'), l], { encoding: 'utf8' }); assert.equal(r.status, 0, l + ': ' + r.stdout.slice(0, 1500));
    const js = fs.readFileSync(path.join(dir, l + '.js'), 'utf8'), json = JSON.parse(fs.readFileSync(path.join(dir, l + '.json'), 'utf8')); assert.ok(js.includes(JSON.stringify(json)), l + '.js is stale: run node scripts/i18n-build.js'); assert.ok(html.includes('src="lang/' + l + '.js"'), l + ' not loaded by index.html');
  }
  const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8')); I.add('en', en); I.setLang('en', false); assert.equal(I.tr('Đã thêm 3 bài vào Mix'), 'Added 3 tracks to Mix'); assert.equal(I.tr('Câu chưa có bản dịch xyz'), 'Câu chưa có bản dịch xyz'); I.setLang('vi', false);
});
