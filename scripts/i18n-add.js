#!/usr/bin/env node
// Adds/replaces keys in app/lang/keys.json and en.json. Usage: node scripts/i18n-add.js <file.json>   file = { remove:[vi...], add:{ "<vi key>": {en:"...", example:"..."?} } }
const fs = require('fs'), path = require('path'); const dir = path.join(__dirname, '..', 'app', 'lang'); const K = JSON.parse(fs.readFileSync(path.join(dir, 'keys.json'), 'utf8')), E = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8'));
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const k of spec.remove || []) { K.keys = K.keys.filter(x => x !== k); delete E[k]; delete K.examples[k]; }
for (const [k, v] of Object.entries(spec.add || {})) { if (!K.keys.includes(k)) K.keys.push(k); E[k] = v.en; if (v.example) K.examples[k] = v.example; }
fs.writeFileSync(path.join(dir, 'keys.json'), JSON.stringify(K, null, 1)); fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify(E, null, 1)); console.log(K.keys.length + ' keys');
