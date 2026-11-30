// Online cover-art search: request builders and response parsers for MusicBrainz (+ Cover Art Archive), Deezer and iTunes Search. Pure functions, no I/O (the TV service does the HTTP).
// Node 12 + browser safe. Every image URL that leaves this module is https and on an allow-listed host, whatever the remote JSON says.
(function () {
  const MB = 'https://musicbrainz.org/ws/2/', CAA = 'https://coverartarchive.org/release-group/', DZ = 'https://api.deezer.com/search/', IT = 'https://itunes.apple.com/search';
  const IMG_HOSTS = [/^coverartarchive\.org$/, /^([a-z0-9-]+\.)?archive\.org$/, /^([a-z0-9-]+\.)?dzcdn\.net$/, /^([a-z0-9-]+\.)?mzstatic\.com$/];
  const imageUrlOk = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password && x.port === '' && IMG_HOSTS.some(r => r.test(x.hostname)); } catch (e) { return false; } };
  const clip = (s, n) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 120);
  const lucene = s => clip(s).replace(/([+\-&|!(){}\[\]^"~*?:\\\/])/g, '\\$1');
  const enc = encodeURIComponent;
  // q: free text typed by the user; hints: {artist, album} when the tags are known and the text was not edited (fielded search is more precise)
  function mbUrl(q, hints) {
    hints = hints || {}; const a = clip(hints.artist), al = clip(hints.album);
    const query = al ? 'releasegroup:"' + lucene(al) + '"' + (a ? ' AND artist:"' + lucene(a) + '"' : '') : lucene(q);
    return MB + 'release-group/?query=' + enc(query) + '&limit=5&fmt=json';
  }
  function parseMb(j) { const out = []; for (const r of (j && j['release-groups'] || [])) { if (!r || !/^[0-9a-f-]{36}$/.test(r.id || '')) continue; out.push({ source: 'MusicBrainz', title: clip(r.title), artist: clip(r['artist-credit'] && r['artist-credit'][0] && r['artist-credit'][0].name), thumb: CAA + r.id + '/front-250', full: CAA + r.id + '/front-500', px: 500, needsCheck: true }); } return out.filter(c => imageUrlOk(c.full)); }
  const dzUrl = (q, hints) => { hints = hints || {}; const a = clip(hints.artist), al = clip(hints.album); const term = al ? (a ? 'artist:"' + a.replace(/"/g, '') + '" album:"' + al.replace(/"/g, '') + '"' : 'album:"' + al.replace(/"/g, '') + '"') : clip(q); return DZ + 'album?q=' + enc(term) + '&limit=5'; };
  const dzTrackUrl = q => DZ + 'track?q=' + enc(clip(q)) + '&limit=5';
  function parseDz(j) { const out = []; for (const r of (j && j.data || [])) { const al = r && (r.album || r); const full = al && (al.cover_xl || al.cover_big), thumb = al && (al.cover_medium || al.cover_small); if (!full || !thumb) continue; out.push({ source: 'Deezer', title: clip(al.title), artist: clip((r.artist && r.artist.name) || (al.artist && al.artist.name)), thumb, full, px: al.cover_xl ? 1000 : 500 }); } return out.filter(c => imageUrlOk(c.full) && imageUrlOk(c.thumb)); }
  const itUrl = (q, hints) => { hints = hints || {}; const term = clip([hints.artist, hints.album].filter(Boolean).join(' ') || q); return IT + '?term=' + enc(term) + '&entity=album&limit=5'; };
  const itBig = (u, px) => String(u).replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/' + px + 'x' + px + 'bb.jpg');
  function parseIt(j) { const out = []; for (const r of (j && j.results || [])) { const u = r && r.artworkUrl100; if (!u) continue; out.push({ source: 'iTunes', title: clip(r.collectionName), artist: clip(r.artistName), thumb: itBig(u, 200), full: itBig(u, 600), px: 600 }); } return out.filter(c => imageUrlOk(c.full) && imageUrlOk(c.thumb)); }
  // px on a candidate = side length in pixels of the picture behind "full" (nominal: the size each source is asked for; MusicBrainz/CAA 500, Deezer 1000 or 500, iTunes 600)
  // interleave sources (so the first screen shows variety), drop duplicate images, cap
  function merge(lists, max) { const seen = new Set(), out = []; for (let i = 0; out.length < (max || 8); i++) { let any = false; for (const l of lists) { if (i < l.length) { any = true; const c = l[i]; if (!seen.has(c.full) && out.length < (max || 8)) { seen.add(c.full); out.push(c); } } } if (!any) break; } return out; }
  const A = { mbUrl, parseMb, dzUrl, dzTrackUrl, parseDz, itUrl, parseIt, merge, imageUrlOk, clip };
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else (self.G2P = self.G2P || {}).artsearch = A;
})();
