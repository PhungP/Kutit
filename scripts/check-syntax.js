#!/usr/bin/env node
// Syntax gate for the TV runtimes (audit: "Node 26 passing does not prove Node 12"). The background service and the shared core run on Node 12.16.3: no `?.`, `??`, logical assignment,
// numeric separators, class fields/private methods, top-level await. The UI runs on Chromium 85 (optional chaining / ?? are fine there) and must avoid the CSS `inset` shorthand (Chromium 87).
// Needs the `acorn` parser: `npm i -g acorn`, or set ACORN=/path/to/acorn. Usage: node scripts/check-syntax.js   (exit 1 on any finding). This is a syntax/AST check, NOT a Node 12 run.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
function loadAcorn() {
  const tried = []; for (const p of [process.env.ACORN, 'acorn', '/opt/homebrew/lib/node_modules/acorn', '/usr/local/lib/node_modules/acorn', '/opt/homebrew/lib/node_modules/@webos-tools/cli/node_modules/acorn', path.join(process.env.HOME || '', 'tizen-studio/tools/ide/plugins/node_modules/acorn')].filter(Boolean)) { try { return require(p); } catch (e) { tried.push(p); } }
  console.error('acorn not found (tried: ' + tried.join(', ') + '). Install with: npm i -g acorn   or set ACORN=/path/to/acorn'); process.exit(2);
}
const acorn = loadAcorn(); const bad = [];
const walk = (n, f) => { if (!n || typeof n.type !== 'string') return; f(n); for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => x && typeof x.type === 'string' && walk(x, f)); else if (v && typeof v.type === 'string') walk(v, f); } };
const list = (dir, re) => fs.readdirSync(path.join(root, dir)).filter(f => re.test(f)).map(f => path.join(dir, f));
function node12(file) {
  const src = fs.readFileSync(path.join(root, file), 'utf8'); let ast;
  try { ast = acorn.parse(src, { ecmaVersion: 2020, allowHashBang: true }); } catch (e) { bad.push(file + ': ' + e.message); return; }   // 2020 so BigInt literals parse (Node 12 has BigInt); the walk below rejects what Node 12 lacks
  walk(ast, n => {
    const at = n.loc ? '' : ':' + src.slice(0, n.start).split('\n').length;
    if (n.type === 'ChainExpression') bad.push(file + at + ': optional chaining (?.) is not in Node 12');
    if (n.type === 'LogicalExpression' && n.operator === '??') bad.push(file + at + ': nullish coalescing (??) is not in Node 12');
    if (n.type === 'Literal' && typeof n.raw === 'string' && /\d_\d/.test(n.raw)) bad.push(file + at + ': numeric separator is not in Node 12');
    if (n.type === 'MemberExpression' && n.property && n.property.type === 'Identifier' && !n.computed && ['replaceAll', 'allSettled', 'hasOwn', 'findLast'].indexOf(n.property.name) >= 0) bad.push(file + at + ': .' + n.property.name + ' needs a newer Node than 12 (check the receiver)');
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.property.name === 'at' && n.arguments.length === 1) bad.push(file + at + ': .at() needs Node 16.6+ (check the receiver)');
  });
}
function ui(file) { const src = fs.readFileSync(path.join(root, file), 'utf8'); try { acorn.parse(src, { ecmaVersion: 2020 }); } catch (e) { bad.push(file + ': ' + e.message); } }
// src/core is shared by the service (Node 12) and the UI; app/core is its packaged copy and must be identical
for (const f of [...list('app/service', /\.js$/), ...list('src/core', /\.js$/)]) node12(f);
for (const f of list('app', /\.js$/)) ui(f);
for (const f of list('app', /\.css$/)) { const s = fs.readFileSync(path.join(root, f), 'utf8'); s.split('\n').forEach((l, i) => { if (/(^|[;{\s])inset\s*:/.test(l)) bad.push(f + ':' + (i + 1) + ': `inset` shorthand needs Chromium 87 (TV has 85): use top/left/right/bottom'); }); }
for (const f of fs.readdirSync(path.join(root, 'src/core'))) { const a = path.join(root, 'app/core', f); if (!fs.existsSync(a) || fs.readFileSync(a, 'utf8') !== fs.readFileSync(path.join(root, 'src/core', f), 'utf8')) bad.push('app/core/' + f + ' differs from src/core/' + f + ' (copy it)'); }
if (bad.length) { console.error(bad.join('\n') + '\n' + bad.length + ' finding(s)'); process.exit(1); }
console.log('syntax OK: service+core are Node 12 syntax-safe, UI parses as ES2020, no CSS inset, app/core in sync');
