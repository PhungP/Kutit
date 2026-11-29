// Interface language. The code and the data stay in Vietnamese; text is translated ONLY where it is put on screen (ui.js h(), via tr()), so no logic ever sees translated text.
// Tables map the Vietnamese text to the target language. A key containing {0}, {1}… is a template: it is matched against composed strings ("Đã thêm 3 bài vào Mix")
// and the captured parts are translated again (so a state name inside a longer line is translated too). {n?one|other} picks a form by whether capture n is "1".
(function () {
  const BRAND = 'KutitPlay';
  // Official developer information (single source for About and docs): do not reword.
  const DEV = { name: 'Phan Kim Phụng', github: 'https://github.com/PhungP/Kutit', githubUser: 'PhungP', copyright: '© 2026 Phan Kim Phụng. All rights reserved.' };
  const LANGS = [['vi', 'Tiếng Việt'], ['en', 'English'], ['zh', '中文'], ['ko', '한국어']];
  const TABLE = {
    vi: { 'nav.home': 'Trang chủ', 'nav.lists': 'Danh sách phát', 'nav.src': 'Nguồn', 'nav.np': 'Đang phát', 'nav.lib': 'Thư viện', 'nav.spk': 'Loa', 'nav.set': 'Cài đặt', 'about.tone.artist': 'KutitPlay' },
    en: { 'nav.home': 'Home', 'nav.lists': 'Playlists', 'nav.src': 'Sources', 'nav.np': 'Now Playing', 'nav.lib': 'Library', 'nav.spk': 'Speakers', 'nav.set': 'Settings', 'about.tone.artist': 'KutitPlay' },
    zh: { 'nav.home': '主页', 'nav.lists': '播放列表', 'nav.src': '音乐来源', 'nav.np': '正在播放', 'nav.lib': '音乐库', 'nav.spk': '扬声器', 'nav.set': '设置', 'about.tone.artist': 'KutitPlay' },
    ko: { 'nav.home': '홈', 'nav.lists': '재생목록', 'nav.src': '음악 소스', 'nav.np': '재생 중', 'nav.lib': '라이브러리', 'nav.spk': '스피커', 'nav.set': '설정', 'about.tone.artist': 'KutitPlay' },
  };
  let lang = 'vi'; try { const l = localStorage.getItem('g2p.lang'); if (TABLE[l]) lang = l; } catch (e) {}
  const VI = /[À-ỹà-ỹđĐ]|\b(Không|Chưa|Đang|Đã)\b/;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const compiled = {}, cache = {}, missing = new Set();
  function compile(l) {
    if (compiled[l]) return compiled[l]; const exact = new Map(), tpl = [];
    for (const [k, v] of Object.entries(TABLE[l] || {})) { if (/\{\d+\}/.test(k)) { const parts = k.split(/\{(\d+)\}/); let re = '^', idx = []; for (let i = 0; i < parts.length; i++) { if (i % 2 === 0) re += esc(parts[i]); else { re += '([\\s\\S]+?)'; idx.push(Number(parts[i])); } } tpl.push({ re: new RegExp(re + '$'), idx, out: v, len: k.replace(/\{\d+\}/g, '').length }); } else exact.set(k, v); }
    tpl.sort((a, b) => b.len - a.len); return (compiled[l] = { exact, tpl });
  }
  const fill = (out, caps, rec) => out.replace(/\{(\d+)(?:\?([^|}]*)\|([^}]*))?\}/g, (m, i, one, other) => (one !== undefined ? (caps[i] === '1' ? one : other) : rec(caps[i] === undefined ? '' : caps[i])));
  // tr(text): the text in the current language, or the Vietnamese text unchanged when there is no translation
  function tr(s) {
    if (lang === 'vi' || typeof s !== 'string' || !s) return s; const hit = (cache[lang] || (cache[lang] = new Map())).get(s); if (hit !== undefined) return hit;
    let r; const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
    if (!core) r = s; else if (core.indexOf('\n') >= 0) r = m[1] + core.split('\n').map(tr).join('\n') + m[3];
    else { const t = compile(lang), e = t.exact.get(core); if (e !== undefined) r = m[1] + e + m[3]; else { let found = null; for (const x of t.tpl) { const mm = x.re.exec(core); if (mm) { const caps = {}; x.idx.forEach((n, j) => { caps[n] = mm[j + 1]; }); found = fill(x.out, caps, tr); break; } } if (found !== null) r = m[1] + found + m[3]; else { r = s; if (VI.test(core) && missing.size < 600) missing.add(core); } } }
    const c = cache[lang]; if (c.size > 6000) c.clear(); c.set(s, r); return r;
  }
  // T('nav.home'): short keys for fixed labels (kept for the navigation); falls back to Vietnamese, then to the key
  const T = key => (TABLE[lang] && TABLE[lang][key]) || TABLE.vi[key] || key;
  const mark = () => { try { if (typeof document !== 'undefined') document.documentElement.lang = lang; } catch (e) {} };   // lets the browser pick the right CJK glyph variants
  mark();
  const I = { BRAND, DEV, LANGS, T, tr, TABLE, missing: () => Array.from(missing), get lang() { return lang; },
    add(l, obj) { if (!TABLE[l]) TABLE[l] = {}; Object.assign(TABLE[l], obj); delete compiled[l]; delete cache[l]; return Object.keys(TABLE[l]).length; },
    setLang(l, persist = true) { if (!TABLE[l]) return false; lang = l; if (persist) { try { localStorage.setItem('g2p.lang', l); } catch (e) {} } missing.clear(); mark(); return true; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = I; else (self.G2P = self.G2P || {}).i18n = I;
})();
