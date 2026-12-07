// Runs scripts/check-syntax.js: service+core must stay Node 12 syntax-safe, the UI must parse for Chromium 85 (no CSS inset), app/core must equal src/core. Skipped when the acorn parser is not installed.
const test = require('node:test'), assert = require('node:assert/strict'), cp = require('node:child_process'), path = require('node:path');
test('syntax gate (Node 12 service/core, Chromium 85 UI) passes', t => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'check-syntax.js')], { encoding: 'utf8' });
  if (r.status === 2) return t.skip('acorn not installed: ' + r.stderr.split('\n')[0]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
});
