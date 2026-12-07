'use strict';
// Runs every test/*.test.js in its own process with the Node 12 shim and prints a total. Usage: <node binary> scripts/run-tests-node12.js [file...]   (any Node >= 12.16 works; the point is to run it with the TV's Node version)
const cp = require('child_process'), fs = require('fs'), path = require('path'); const root = path.join(__dirname, '..');
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(path.join(root, 'test')).filter(function (f) { return /\.test\.js$/.test(f); }).sort().map(function (f) { return path.join('test', f); });
let pass = 0, fail = 0, skip = 0, bad = [];
for (const f of files) {
  const r = cp.spawnSync(process.execPath, ['-r', path.join(__dirname, 'node12-shim.js'), f], { cwd: root, encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024 });
  const m = /# tests \d+ pass (\d+) fail (\d+) skip (\d+)/.exec(r.stdout || ''); if (!m) { fail++; bad.push(f + ': no summary (' + (r.error ? r.error.message : 'exit ' + r.status) + ')\n' + String(r.stderr || r.stdout).slice(-600)); continue; }
  pass += +m[1]; fail += +m[2]; skip += +m[3]; if (+m[2]) bad.push(f + '\n' + (r.stdout.match(/FAIL [\s\S]*?(?=\nok |\nFAIL |\n# tests)/g) || []).join('\n'));
}
console.log('node ' + process.version + ': pass ' + pass + ' fail ' + fail + ' skip ' + skip); if (bad.length) console.log(bad.join('\n---\n')); process.exit(fail ? 1 : 0);
