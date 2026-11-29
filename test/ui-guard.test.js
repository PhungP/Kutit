const test = require('node:test'), assert = require('node:assert/strict'); const fs = require('node:fs'), path = require('node:path');
const src = n => fs.readFileSync(path.join(__dirname, '..', 'app', n), 'utf8');
test('regression: the on-screen keyboard dialog (new/rename playlist, add speaker by IP, WebDAV login) defines `build` before using it — a "//" comment once swallowed the rest of its line and broke every such dialog', () => {
  const m = /ui\.kbDialog = [^\n]*\n[^\n]*\n/.exec(src('main.js')); assert.ok(m, 'kbDialog definition found'); const def = m[0];
  assert.ok(def.indexOf('const build') >= 0, 'const build is defined'); assert.ok(def.indexOf('const build') < def.indexOf('ui.dialog = { title, build'), 'build is defined before the dialog uses it');
});
test('no line comment hides code that follows it on the same line (the failure mode above) in the UI files', () => {
  // a "// ..." comment that is followed on the SAME line by a statement keyword often means the statement was commented out by accident
  const bad = []; for (const f of fs.readdirSync(path.join(__dirname, '..', 'app')).filter(x => x.endsWith('.js'))) src(f).split('\n').forEach((l, i) => { const k = l.indexOf('   // '); if (k > 0 && /\b(const|let)\s+\w+\s*=/.test(l.slice(k)) && /;\s*$/.test(l.slice(0, k)) === false && /\bui\.\w+ = /.test(l.slice(0, k))) bad.push(f + ':' + (i + 1)); });
  assert.deepEqual(bad, []);
});
