// Lyrics: LRC (synchronised) and plain text parsing, text decoding and "which line is current". Pure logic; never invents lyrics.
(function () {
  const MAX_CHARS = 200000;
  // bytes -> text: BOM-aware UTF-8/UTF-16, strict UTF-8 first, then Windows-1252 as a last resort
  function decode(bytes) {
    if (!bytes || !bytes.length) return ''; let b = bytes;
    try { if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder('utf-8').decode(b.subarray(3)).slice(0, MAX_CHARS); if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2)).slice(0, MAX_CHARS); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2)).slice(0, MAX_CHARS); } catch (e) { return ''; }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b).slice(0, MAX_CHARS); } catch (e) { try { return new TextDecoder('windows-1252').decode(b).slice(0, MAX_CHARS); } catch (z) { return ''; } }
  }
  const TS = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g, META = /^\[(ti|ar|al|au|by|offset|length|re|ve):(.*)\]$/i;
  // LRC -> {synced, lines:[{t:seconds, text}], meta}. A line may carry several timestamps. "<mm:ss.xx>" word marks are dropped. Not LRC (no timestamps) -> synced:false with the text as lines.
  function parse(text) {
    const src = String(text || '').replace(/\r\n?/g, '\n').slice(0, MAX_CHARS), meta = {}, timed = [], plain = []; let any = false;
    for (const raw of src.split('\n')) {
      const line = raw.trim(); if (!line) { plain.push(''); continue; }
      const m = META.exec(line); if (m) { meta[m[1].toLowerCase()] = m[2].trim(); continue; }
      const stamps = []; let last = 0; TS.lastIndex = 0; let r; while ((r = TS.exec(line))) { if (r.index !== last && stamps.length) break; stamps.push(Number(r[1]) * 60 + Number(r[2]) + (r[3] ? Number('0.' + r[3].padEnd(3, '0').slice(0, 3)) : 0)); last = TS.lastIndex; }
      if (stamps.length) { any = true; const body = line.slice(last).replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').trim(); for (const t of stamps) timed.push({ t, text: body }); }
      else plain.push(line.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, ''));
    }
    if (any) { const off = Number(meta.offset) / 1000 || 0; const lines = timed.map(x => ({ t: Math.max(0, x.t - off), text: x.text })).sort((a, b) => a.t - b.t); return { synced: true, lines, meta }; }
    while (plain.length && plain[plain.length - 1] === '') plain.pop(); while (plain.length && plain[0] === '') plain.shift();
    return { synced: false, lines: plain.map(t => ({ t: null, text: t })), meta };
  }
  // index of the line being sung at time t (-1 before the first line)
  function indexAt(lines, t) { let lo = 0, hi = lines.length - 1, r = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (lines[mid].t <= t) { r = mid; lo = mid + 1; } else hi = mid - 1; } return r; }
  // lines of text for a window of `n` lines around the current one (for the TV: no scrolling needed)
  function windowAt(lines, t, n = 9) { const i = Math.max(0, indexAt(lines, t)), half = Math.floor(n / 2); let from = Math.max(0, i - half), to = Math.min(lines.length, from + n); from = Math.max(0, to - n); return { from, to, current: indexAt(lines, t) }; }
  // sidecar candidates for an audio path: same base name, same folder
  const sidecarPaths = path => { const m = /^(.*?)(\.[^./]+)?$/.exec(String(path || '')); const base = m ? m[1] : String(path || ''); return [base + '.lrc', base + '.LRC', base + '.txt', base + '.TXT']; };
  const L = { decode, parse, indexAt, windowAt, sidecarPaths, MAX_CHARS };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else (self.G2P = self.G2P || {}).lyrics = L;
})();
