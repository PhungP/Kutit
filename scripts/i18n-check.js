#!/usr/bin/env node
// Checks a translation table against app/lang/keys.json.  Usage: node scripts/i18n-check.js <en|zh|ko>
// keys.json = { keys: [Vietnamese texts, templates use {0},{1}], examples: { "<template or text>": "<a real composed Vietnamese string it must match>" } }
const fs = require('fs'), path = require('path'); const lang = process.argv[2]; if (!['en', 'zh', 'ko'].includes(lang)) { console.error('usage: i18n-check.js <en|zh|ko>'); process.exit(2); }
const dir = path.join(__dirname, '..', 'app', 'lang'); const K = JSON.parse(fs.readFileSync(path.join(dir, 'keys.json'), 'utf8')); let T; try { T = JSON.parse(fs.readFileSync(path.join(dir, lang + '.json'), 'utf8')); } catch (e) { console.error('cannot read ' + lang + '.json: ' + e.message); process.exit(1); }
const I = require('../app/i18n.js'); const problems = [];
const phset = s => [...String(s).matchAll(/\{(\d+)(?:\?[^|}]*\|[^}]*)?\}/g)].map(m => m[1]).sort().filter((x, i, a) => a.indexOf(x) === i).join(',');
for (const k of K.keys) { if (!(k in T)) { problems.push('MISSING: ' + JSON.stringify(k)); continue; } const v = T[k]; if (typeof v !== 'string' || !v.trim()) { problems.push('EMPTY: ' + JSON.stringify(k)); continue; }
  if (phset(k) !== phset(v)) problems.push('PLACEHOLDERS differ: ' + JSON.stringify(k) + ' -> ' + JSON.stringify(v)); if ((k.match(/\n/g) || []).length !== (v.match(/\n/g) || []).length) problems.push('NEWLINES differ: ' + JSON.stringify(k)); }
for (const k of Object.keys(T)) if (!K.keys.includes(k)) problems.push('EXTRA key: ' + JSON.stringify(k));
I.add(lang, T); I.setLang(lang, false);
for (const [k, ex] of Object.entries(K.examples || {})) { const out = I.tr(ex); if (out === ex) problems.push('EXAMPLE not translated: ' + JSON.stringify(ex)); else if (/[À-ỹà-ỹđĐ]/.test(out.replace(/«[^»]*»/g, ''))) problems.push('EXAMPLE still has Vietnamese: ' + JSON.stringify(ex) + ' -> ' + JSON.stringify(out)); }
const cjk = lang !== 'en'; if (cjk) for (const k of K.keys) { const v = T[k]; if (typeof v === 'string' && /[À-ỹà-ỹđĐ]{2,}/.test(v) && !/KutitPlay|Phan Kim/.test(v)) problems.push('VIETNAMESE left in ' + lang + ': ' + JSON.stringify(v)); }
console.log(K.keys.length + ' keys, ' + Object.keys(T).length + ' translations, ' + Object.keys(K.examples || {}).length + ' examples checked'); if (problems.length) { console.log(problems.slice(0, 80).join('\n')); console.log('PROBLEMS: ' + problems.length); process.exit(1); } console.log('OK');
