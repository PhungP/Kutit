'use strict';
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";   // phone pages (audit SEC-6): inline code only, nothing external, no framing
// Backup download and restore upload through the user's phone (QR code): the TV service holds the file for a few minutes behind a random token path (the download can be repeated until it expires; restore accepts one upload), LAN peers only.
// Node 12 syntax. Nothing here parses or trusts the backup content; the app validates it on the TV and asks for confirmation before applying.
const crypto = require('crypto'), os = require('os'); const PAGE = require('./cloudpage.js');
const TTL = 10 * 60 * 1000, MAX_ITEMS = 4, MAX_BODY = 3 * 1024 * 1024 + 4096;
const TX = {
  vi: { t: 'Khôi phục dữ liệu KutitPlay', pick: 'Chọn tệp sao lưu (.json) đã tải trước đó:', send: 'Gửi lên TV', ok: 'Đã gửi. Hãy xác nhận trên màn hình TV.', bad: 'Không gửi được: ', exp: 'Phiên đã hết hạn. Mở lại cửa sổ mã QR trên TV.', note: 'Tệp không chứa mật khẩu hay mã đăng nhập đám mây.' },
  en: { t: 'Restore KutitPlay data', pick: 'Choose the backup file (.json) you saved earlier:', send: 'Send to TV', ok: 'Sent. Confirm on the TV screen.', bad: 'Could not send: ', exp: 'This session has expired. Open the QR window on the TV again.', note: 'The file contains no passwords or cloud sign-in tokens.' },
};
const esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
function restorePage(lang) {
  const s = TX[lang] || TX.vi;
  return '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>KutitPlay</title><style>body{font:17px/1.5 system-ui,-apple-system,"Noto Sans CJK SC","Noto Sans CJK KR",sans-serif;margin:0;padding:20px 16px;max-width:600px;margin:auto;color:#14171f;background:#fff}@media(prefers-color-scheme:dark){body{color:#eef1f6;background:#0b0d12}}button{margin-top:14px;padding:12px 18px;border:0;border-radius:10px;background:#0a7cc4;color:#fff;font:600 16px system-ui}input{width:100%;padding:10px 0}.dim{opacity:.7;font-size:14px}</style></head><body><h1>' + esc(s.t) + '</h1><p>' + esc(s.pick) + '</p><input id=f type=file accept="application/json,.json"><button id=go>' + esc(s.send) + '</button><p id=m></p><p class=dim>' + esc(s.note) + '</p>'
    + '<script>var X=' + JSON.stringify({ ok: s.ok, bad: s.bad, exp: s.exp }).replace(/</g, '\\u003c') + ';document.getElementById("go").onclick=function(){var f=document.getElementById("f").files[0],m=document.getElementById("m");if(!f)return;var r=new FileReader();r.onload=function(){fetch(location.pathname,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({json:String(r.result)})}).then(function(x){return x.json().then(function(j){m.textContent=x.ok?X.ok:(x.status===410?X.exp:X.bad+(j.error||x.status))})}).catch(function(e){m.textContent=X.bad+e})};r.readAsText(f)}</script></body></html>';
}
function createBackup(o) {
  const now = o.now || Date.now, json = o.json, readBody = o.readBody, items = new Map();
  const sweep = function () { const t = now(); items.forEach(function (v, k) { if (v.exp < t) items.delete(k); }); };
  const ips = function () { const out = [], ifs = os.networkInterfaces(); Object.keys(ifs).forEach(function (n) { ifs[n].forEach(function (i) { if (i.family === 'IPv4' && !i.internal) out.push(i.address); }); }); return out; };
  function mint(item) { sweep(); while (items.size >= MAX_ITEMS) items.delete(items.keys().next().value); const tok = crypto.randomBytes(12).toString('hex'); item.exp = now() + TTL; items.set(tok, item); return tok; }
  function api(req, res, u) {
    const p = u.pathname; let m = /^\/api\/backup\/receive\/([0-9a-f]{24})$/.exec(p);
    if (m && req.method === 'GET') { sweep(); const it = items.get(m[1]); if (!it || it.kind !== 'restore') return json(res, 410, { error: 'expired' }); if (it.data === null) return json(res, 200, { state: 'waiting' }); const d = it.data; items.delete(m[1]); return json(res, 200, { state: 'received', json: d }); }
    if (req.method !== 'POST') return json(res, 404, { error: 'unknown api' });
    return readBody(req, function (err, b) {
      if (err) return json(res, err.message === 'too large' ? 413 : 400, { error: err.message });
      if (p === '/api/backup/prepare') { if (typeof b.json !== 'string' || b.json.length > 3 * 1024 * 1024) return json(res, 400, { error: 'bad json' }); const tok = mint({ kind: 'backup', data: b.json, name: 'kutitplay-backup-' + new Date(now()).toISOString().slice(0, 10) + '.json' }); return json(res, 200, { token: tok, path: '/backup/' + tok, ips: ips(), ttl: TTL / 1000 }); }
      if (p === '/api/backup/receive-new') { const lang = PAGE.langOf(b.lang); const tok = mint({ kind: 'restore', data: null, lang: lang }); return json(res, 200, { token: tok, path: '/restore/' + tok, ips: ips(), ttl: TTL / 1000 }); }
      return json(res, 404, { error: 'unknown api' });
    }, MAX_BODY);
  }
  function lan(req, res, u) {
    const m = /^\/(backup|restore)\/([0-9a-f]{24})$/.exec(u.pathname); if (!m) return json(res, 404, { error: 'not found' }); sweep(); const it = items.get(m[2]);
    if (!it || it.kind !== (m[1] === 'backup' ? 'backup' : 'restore')) { if (req.method === 'GET' && m[1] === 'restore') { res.writeHead(410, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP }); return res.end(PAGE.expired(PAGE.langOf(u.searchParams.get('lang')))); } return json(res, 410, { error: 'expired' }); }
    if (m[1] === 'backup' && req.method === 'GET') { const b = Buffer.from(it.data); res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Content-Disposition': 'attachment; filename="' + it.name + '"', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); return res.end(b); }
    if (m[1] === 'restore' && req.method === 'GET') { const b = Buffer.from(restorePage(PAGE.langOf(u.searchParams.get('lang') || it.lang))); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'Content-Length': b.length, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); return res.end(b); }
    if (m[1] === 'restore' && req.method === 'POST') return readBody(req, function (err, b) { if (err) return json(res, err.message === 'too large' ? 413 : 400, { error: err.message }); if (it.data !== null) return json(res, 409, { error: 'already received' }); if (typeof b.json !== 'string' || b.json.length > 3 * 1024 * 1024) return json(res, 400, { error: 'bad file' }); it.data = b.json; return json(res, 200, { ok: true }); }, MAX_BODY);
    return json(res, 405, { error: 'method' });
  }
  return { api: api, lan: lan, items: items };
}
module.exports = { createBackup: createBackup };
