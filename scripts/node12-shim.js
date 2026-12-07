'use strict';
// Preload (node -r scripts/node12-shim.js test/x.test.js) that lets the test files run on Node 12.16: it maps `node:xyz` -> `xyz`, `assert/strict` -> assert.strict, and provides a minimal
// `node:test` (sequential test(name, [opts], fn(t)), t.skip, one summary line, exit code). Used by scripts/run-tests-node12.js. Node 12 syntax only.
const Module = require('module'), assert = require('assert'); const orig = Module._load;
// Test-code conveniences newer than Node 12 (the product code is syntax/API-checked separately and must not use them): Array/String .at, fs.rmSync.
if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', { value: function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; }, configurable: true, writable: true });
{ const fs = require('fs'); if (!fs.rmSync) fs.rmSync = function (p, o) { try { const st = fs.lstatSync(p); if (st.isDirectory()) fs.rmdirSync(p, { recursive: true }); else fs.unlinkSync(p); } catch (e) { if (!(o && o.force && e.code === 'ENOENT')) throw e; } }; }
// tags.js / lyrics.js run in the UI (Chromium has windows-1252); the service never loads them. Node 12's small-icu TextDecoder lacks it, so emulate it for the tests (latin1 is exact outside 0x80-0x9f).
{ const TD = global.TextDecoder; if (TD) { let ok = true; try { new TD('windows-1252'); } catch (e) { ok = false; } if (!ok) global.TextDecoder = class extends TD { constructor(enc, o) { const e = String(enc || '').toLowerCase(); const l = e === 'windows-1252' || e === 'latin1' || e === 'iso-8859-1'; super(l ? 'utf-8' : enc, o); this._l1 = l; } decode(b, o) { return this._l1 ? Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString('latin1') : super.decode(b, o); } }; } }
const queue = []; let started = false;
function test(name, opts, fn) { if (typeof opts === 'function') { fn = opts; opts = {}; } queue.push({ name: String(name), fn: fn, opts: opts || {} }); if (!started) { started = true; setImmediate(run); } }
async function run() {
  const keep = setInterval(function () {}, 1000);   // a test awaiting only unref'd timers must not let the process exit silently
  let pass = 0, fail = 0, skip = 0;
  for (const t of queue) {
    if (t.opts.skip) { skip++; console.log('- SKIP ' + t.name); continue; }
    const ctx = { skip: function () { ctx.skipped = true; }, name: t.name }; const t0 = Date.now();
    try { await t.fn(ctx); if (ctx.skipped) { skip++; console.log('- SKIP ' + t.name); } else { pass++; console.log('ok  ' + t.name + ' (' + (Date.now() - t0) + ' ms)'); } }
    catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n     ')); }
  }
  console.log('# tests ' + queue.length + ' pass ' + pass + ' fail ' + fail + ' skip ' + skip + ' node ' + process.version); process.exit(fail ? 1 : 0);
}
Module._load = function (request, parent, isMain) {
  let r = String(request); if (r.indexOf('node:') === 0) r = r.slice(5);
  if (r === 'test') { test.test = test; test.it = test; return test; }
  if (r === 'assert/strict') return assert.strict;
  return orig.call(this, r, parent, isMain);
};
