// Cloud file sources (OneDrive, Google Drive): protocol helpers + a read-only fs adapter for the library scanner. Works in Node 12 (service) and the browser (UI).
// No file is ever transcoded or copied: the scanner reads tag headers with ranged reads, the TV service streams original bytes to the speaker.
// Transport is injected and ALREADY authenticated (the TV service adds the Bearer token), so this module never sees an access token:
//   io.text({url, method, headers, body, timeoutMs}) -> {status, body:string}      io.bytes({url, headers, timeoutMs}) -> {status, bytes:Uint8Array}
// OAuth helpers below (device code / authorization code + PKCE / refresh) take a plain `post(url, formObject) -> {status, json}` and are used by the service only.
(function () {
  const PROVIDERS = {
    onedrive: { name: 'OneDrive', hosts: ['graph.microsoft.com'], scope: 'Files.Read.All offline_access' },
    gdrive: { name: 'Google Drive', hosts: ['www.googleapis.com'], scope: 'https://www.googleapis.com/auth/drive.readonly' },
  };
  const MS = 'https://login.microsoftonline.com/', GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth', GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
  const GRAPH = 'https://graph.microsoft.com/v1.0', GAPI = 'https://www.googleapis.com/drive/v3';
  const GFOLDER = 'application/vnd.google-apps.folder', GSHORT = 'application/vnd.google-apps.shortcut';
  const isProvider = p => Object.prototype.hasOwnProperty.call(PROVIDERS, p);
  const form = o => Object.keys(o).filter(k => o[k] !== undefined && o[k] !== null && o[k] !== '').map(k => encodeURIComponent(k) + '=' + encodeURIComponent(String(o[k]))).join('&');
  const tenantOk = t => /^[A-Za-z0-9.\-]{1,64}$/.test(String(t || ''));
  const idOk = s => /^[\w.\-~]{6,200}$/.test(String(s || ''));
  const errText = j => (j && (j.error_description || (typeof j.error === 'string' ? j.error : j.error && j.error.message))) || '';
  const clean = s => String(s || '').replace(/\s+/g, ' ').slice(0, 200);

  // ---- OneDrive (Microsoft identity platform, device code flow: public client, no secret)
  const od = {
    async deviceStart(post, a) { const t = a.tenant || 'common'; if (!idOk(a.clientId) || !tenantOk(t)) throw new Error('cloud: Client ID không hợp lệ');
      const r = await post(MS + t + '/oauth2/v2.0/devicecode', { client_id: a.clientId, scope: PROVIDERS.onedrive.scope }); const j = r.json || {};
      if (r.status !== 200 || !j.device_code) throw new Error('cloud: ' + (clean(errText(j)) || 'Microsoft từ chối (HTTP ' + r.status + ')'));
      return { deviceCode: j.device_code, userCode: j.user_code, verifyUrl: j.verification_uri || 'https://microsoft.com/devicelogin', expiresIn: j.expires_in || 900, interval: Math.max(1, j.interval || 5) };
    },
    // -> {status:'pending'|'slow'|'ok'|'error', tokens?, error?}
    async devicePoll(post, a) { const t = a.tenant || 'common'; const r = await post(MS + t + '/oauth2/v2.0/token', { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: a.clientId, device_code: a.deviceCode }); const j = r.json || {};
      if (r.status === 200 && j.access_token) return { status: 'ok', tokens: { accessToken: j.access_token, refreshToken: j.refresh_token || '', expiresIn: j.expires_in || 3600 } };
      if (j.error === 'authorization_pending') return { status: 'pending' }; if (j.error === 'slow_down') return { status: 'slow' };
      return { status: 'error', error: j.error === 'expired_token' ? 'expired' : j.error === 'authorization_declined' ? 'declined' : clean(errText(j)) || 'HTTP ' + r.status };
    },
    async refresh(post, a) { const t = a.tenant || 'common'; const r = await post(MS + t + '/oauth2/v2.0/token', { grant_type: 'refresh_token', client_id: a.clientId, refresh_token: a.refreshToken }); const j = r.json || {};
      if (r.status === 200 && j.access_token) return { accessToken: j.access_token, refreshToken: j.refresh_token || a.refreshToken, expiresIn: j.expires_in || 3600 };
      const e = new Error('cloud: ' + (clean(errText(j)) || 'HTTP ' + r.status)); e.fatal = j.error === 'invalid_grant' || r.status === 400 || r.status === 401; throw e; },
  };
  // ---- Google Drive (installed-app flow with PKCE; the user pastes the redirect URL back because Google offers no device flow for Drive scopes)
  const REDIRECT = 'http://127.0.0.1:41823';   /* nothing listens there; the phone browser fails to load it and the address bar still shows ?code=... (NOT a browser-blocked port: port 1 is on Chrome/Safari's blocked list, so some phones showed nothing at all) */
  const gd = {
    authUrl(a) { return GOOGLE_AUTH + '?' + form({ client_id: a.clientId, redirect_uri: REDIRECT, response_type: 'code', scope: PROVIDERS.gdrive.scope, code_challenge: a.challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent', state: a.state }); },
    // accepts the whole redirected address, or only the code=... part, or the bare code
    parseRedirect(text, state) { const s = String(text || '').trim(); let code = '', st = '', err = ''; const q = s.indexOf('?') >= 0 ? s.slice(s.indexOf('?') + 1) : s; const m = k => { const r = new RegExp('(?:^|[&?#])' + k + '=([^&#\\s]*)').exec(q); return r ? decodeURIComponent(r[1].replace(/\+/g, ' ')) : ''; };
      code = m('code'); st = m('state'); err = m('error'); if (!code && !err && /^[\w\-./~]{10,}$/.test(s)) code = s;
      if (err) return { error: err }; if (!code) return { error: 'no code' }; if (st && state && st !== state) return { error: 'state mismatch' }; return { code };
    },
    async exchange(post, a) { const r = await post(GOOGLE_TOKEN, { grant_type: 'authorization_code', code: a.code, client_id: a.clientId, client_secret: a.clientSecret, redirect_uri: REDIRECT, code_verifier: a.verifier }); const j = r.json || {};
      if (r.status === 200 && j.access_token) { if (!j.refresh_token) throw new Error('cloud: Google không trả refresh token (hãy thử lại và chấp nhận mọi quyền)'); return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresIn: j.expires_in || 3600 }; }
      throw new Error('cloud: ' + (clean(errText(j)) || 'Google từ chối (HTTP ' + r.status + ')')); },
    async refresh(post, a) { const r = await post(GOOGLE_TOKEN, { grant_type: 'refresh_token', client_id: a.clientId, client_secret: a.clientSecret, refresh_token: a.refreshToken }); const j = r.json || {};
      if (r.status === 200 && j.access_token) return { accessToken: j.access_token, refreshToken: a.refreshToken, expiresIn: j.expires_in || 3600 };
      const e = new Error('cloud: ' + (clean(errText(j)) || 'HTTP ' + r.status)); e.fatal = j.error === 'invalid_grant' || j.error === 'invalid_client' || r.status === 401; throw e; },
  };
  // RFC 7636 helpers (Node crypto or WebCrypto-free fallback is unnecessary: only the service calls these)
  const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function pkce(crypto) { const verifier = b64url(crypto.randomBytes(48)); return { verifier, challenge: b64url(crypto.createHash('sha256').update(verifier).digest()), state: crypto.randomBytes(12).toString('hex') }; }
  const refresh = (provider, post, a) => (provider === 'onedrive' ? od : gd).refresh(post, a);

  // ---- file access
  // OneDrive items of another drive (shared with me) are addressed as "<driveId>~~<itemId>"
  const fileUrl = (provider, id) => { if (provider !== 'onedrive') return GAPI + '/files/' + encodeURIComponent(id) + '?alt=media&supportsAllDrives=true'; const k = String(id).indexOf('~~'); return k > 0 ? GRAPH + '/drives/' + encodeURIComponent(id.slice(0, k)) + '/items/' + encodeURIComponent(id.slice(k + 2)) + '/content' : GRAPH + '/me/drive/items/' + encodeURIComponent(id) + '/content'; };
  const hostAllowed = (provider, url) => { let h; try { h = new URL(url).hostname; } catch (e) { return false; } try { return /^https:/.test(url) && PROVIDERS[provider].hosts.indexOf(h) >= 0; } catch (e) { return false; } };
  const safeName = n => String(n || '').replace(/[\/\\]/g, '_');
  // fs adapter for scanner.scan(). Folders are addressed by display path ("Music/Album"); ids are remembered per scan. Duplicate names in one folder get " (2)" so track ids stay unique.
  function makeFs({ provider, io, shared = true }) {
    if (!isProvider(provider)) throw new Error('cloud: unknown provider'); const ids = new Map([['', provider === 'onedrive' ? 'root' : 'root']]), files = new Map();
    const gReason = r => { try { const e = (JSON.parse(r.body).error || {}); return { reason: ((e.errors || [])[0] || {}).reason || e.status || '', msg: e.message || '' }; } catch (e) { return { reason: '', msg: '' }; } };
    const RATE = /rateLimitExceeded|userRateLimitExceeded|sharingRateLimitExceeded|RESOURCE_EXHAUSTED/i;
    const json = r => { if (r.status === 403 && provider === 'gdrive') { const g = gReason(r); if (/accessNotConfigured|SERVICE_DISABLED/i.test(g.reason + ' ' + g.msg)) throw new Error('cloud: Google Drive API chưa được bật cho ứng dụng (HTTP 403)'); if (g.reason && !/authError|invalid|insufficientPermissions|forbidden/i.test(g.reason) || RATE.test(g.msg)) throw new Error('cloud: Google từ chối (HTTP 403 ' + (g.reason || 'forbidden') + (g.msg ? ': ' + g.msg.slice(0, 120) : '') + ')'); } if (r.status === 401 || r.status === 403) throw new Error('cloud: đăng nhập bị từ chối hoặc hết hạn (HTTP ' + r.status + ')'); if (r.status === 429) throw new Error('cloud: bị giới hạn tốc độ (HTTP 429), thử lại sau'); if (r.status !== 200) throw new Error('cloud: HTTP ' + r.status); try { return JSON.parse(r.body); } catch (e) { throw new Error('cloud: phản hồi không hợp lệ'); } };
    const uniq = (seen, name) => { let n = safeName(name), k = 2; const m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(n), base = m[1], ext = m[2] || ''; while (seen.has(n)) n = base + ' (' + (k++) + ')' + ext; seen.add(n); return n; };
    const SHARED = 'Được chia sẻ với tôi', SH = '@shared';   /* virtual folder at the root: items other people shared with this account */
    const sharedHint = e => { if (provider === 'onedrive' && /^cloud: đăng nhập bị từ chối/.test(e.message)) e.message = 'cloud: không đọc được thư mục được chia sẻ (HTTP 403) — hãy đăng nhập lại OneDrive để cấp thêm quyền Files.Read.All'; return e; };
    const odDrive = id => { const k = String(id).indexOf('~~'); return k > 0 ? id.slice(0, k) : ''; };
    const wait = ms => new Promise(res => setTimeout(res, ms));
    /* Drive/Graph answer a fast scan with 429/403(rate limit)/5xx: wait and retry a few times instead of failing the whole scan */
    const getJson = async (url) => { for (let i = 0; ; i++) { const r = await io.text({ url, method: 'GET', headers: {}, timeoutMs: 20000 }); const g = r.status === 403 && provider === 'gdrive' ? gReason(r) : null; const transient = r.status === 429 || r.status >= 500 || (g && (RATE.test(g.reason) || RATE.test(g.msg))); if (!transient || i >= 4) return json(r); await wait(800 * Math.pow(2, i)); } };
    const list = async (dir) => {
      const id = ids.get(dir); if (!id) throw new Error('cloud: unknown folder'); const out = [], seen = new Set(); let url, guard = 0; const drive = odDrive(id);
      if (provider === 'onedrive') url = id === SH ? GRAPH + '/me/drive/sharedWithMe?$top=200' : id === 'root' ? GRAPH + '/me/drive/root/children?$top=200&$select=id,name,size,folder,file,lastModifiedDateTime,remoteItem' : drive ? GRAPH + '/drives/' + encodeURIComponent(drive) + '/items/' + encodeURIComponent(id.slice(drive.length + 2)) + '/children?$top=200' : GRAPH + '/me/drive/items/' + encodeURIComponent(id) + '/children?$top=200&$select=id,name,size,folder,file,lastModifiedDateTime,remoteItem';
      else url = GAPI + '/files?' + form({ q: id === SH ? 'sharedWithMe=true and trashed=false' : "'" + id + "' in parents and trashed=false", fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,shortcutDetails)', pageSize: 1000, orderBy: id === SH ? undefined : 'name', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' });
      while (url && guard++ < 200) {
        let j; try { j = await getJson(url); } catch (e) { throw id === SH ? sharedHint(e) : e; } let next = '';
        if (provider === 'onedrive') { for (const e of j.value || []) { const r = e.remoteItem || e, d = e.remoteItem ? (r.parentReference && r.parentReference.driveId) || '' : drive, rid = d ? d + '~~' + r.id : r.id, isDir = !!r.folder; if (r.package) continue; const name = uniq(seen, e.name || r.name), path = (dir ? dir + '/' : '') + name, size = r.size || 0;
            if (isDir) ids.set(path, rid); else files.set(path, { id: rid, size }); const lm = r.lastModifiedDateTime || e.lastModifiedDateTime; out.push({ name, isDir, size, mtime: lm ? Math.floor(Date.parse(lm) / 1000) || 0 : 0, ref: isDir ? undefined : rid }); } next = j['@odata.nextLink'] || ''; }
        else { for (let e of j.files || []) { if (e.mimeType === GSHORT && e.shortcutDetails && e.shortcutDetails.targetMimeType === GFOLDER) e = { id: e.shortcutDetails.targetId, name: e.name, mimeType: GFOLDER }; const isDir = e.mimeType === GFOLDER; if (!isDir && /^application\/vnd\.google-apps\./.test(e.mimeType || '')) continue; const name = uniq(seen, e.name), path = (dir ? dir + '/' : '') + name, size = parseInt(e.size, 10) || 0; if (isDir) ids.set(path, e.id); else files.set(path, { id: e.id, size }); out.push({ name, isDir, size, mtime: e.modifiedTime ? Math.floor(Date.parse(e.modifiedTime) / 1000) || 0 : 0, ref: isDir ? undefined : e.id }); } next = j.nextPageToken ? url.replace(/&pageToken=[^&]*/, '') + '&pageToken=' + encodeURIComponent(j.nextPageToken) : ''; }
        url = next; if (url && !hostAllowed(provider, url)) throw new Error('cloud: nextLink ngoài máy chủ cho phép');
      }
      if (dir === '' && shared) { const name = uniq(seen, SHARED); ids.set(name, SH); out.push({ name, isDir: true, size: 0, mtime: 0 }); }
      return out;
    };
    const open = async (path) => { const f = files.get(path); if (!f) throw new Error('cloud: unknown file'); const url = fileUrl(provider, f.id), size = f.size;
      const read = async (o, n) => { if (n <= 0 || o >= size) return new Uint8Array(0); const end = Math.min(size - 1, o + n - 1); const r = await io.bytes({ url, headers: { Range: 'bytes=' + o + '-' + end }, timeoutMs: 25000 });
        if (r.status === 206) return r.bytes; if (r.status === 200 && r.bytes.length <= 4 * 1024 * 1024) return r.bytes.subarray(o, o + n); if (r.status === 401 || r.status === 403) throw new Error('cloud: đăng nhập bị từ chối hoặc hết hạn (HTTP ' + r.status + ')'); throw new Error('cloud: không đọc được dải byte (HTTP ' + r.status + ')'); };
      return { size, read, close() {} }; };
    return { list, open };
  }
  // who is signed in (display only): -> string or ''
  async function whoAmI(provider, io) { try { const u = provider === 'onedrive' ? GRAPH + '/me/drive?$select=owner' : GAPI + '/about?fields=user'; const r = await io.text({ url: u, method: 'GET', headers: {}, timeoutMs: 10000 }); if (r.status !== 200) return ''; const j = JSON.parse(r.body);
    return provider === 'onedrive' ? clean(j.owner && j.owner.user && (j.owner.user.displayName || j.owner.user.email)) : clean(j.user && (j.user.emailAddress || j.user.displayName)); } catch (e) { return ''; } }
  const C = { PROVIDERS, od, gd, pkce, refresh, fileUrl, hostAllowed, makeFs, whoAmI, form, isProvider, idOk, tenantOk, REDIRECT };
  if (typeof module !== 'undefined' && module.exports) module.exports = C; else (self.G2P = self.G2P || {}).cloud = C;
})();
