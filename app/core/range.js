// HTTP Range parsing (single range only). Mirrors the logic measured on the TV in server/srv.js.
(function () {
  // -> {type:'none'} | {type:'range',start,end} | {type:'invalid'}  (end inclusive)
  function parseRange(header, size) {
    if (header === undefined || header === null || header === '') return { type: 'none' };
    const m = /^\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*$/i.exec(String(header));
    if (!m) return /,/.test(header) && /^\s*bytes\s*=/i.test(header) ? { type: 'none' } : { type: 'invalid' };  // multi-range: ignore, serve full
    const a = m[1], b = m[2];
    if (a === '' && b === '') return { type: 'invalid' };
    if (!Number.isSafeInteger(size) || size < 0) return { type: 'invalid' };
    let start, end;
    if (a === '') { const n = Number(b); if (!Number.isSafeInteger(n) || n === 0 || size === 0) return { type: 'invalid' }; start = Math.max(0, size - n); end = size - 1; }
    else { start = Number(a); end = b === '' ? size - 1 : Math.min(Number(b), size - 1); if (!Number.isSafeInteger(start) || !Number.isSafeInteger(Number(b || 0))) return { type: 'invalid' }; }
    if (start >= size || start > end) return { type: 'invalid' };
    return { type: 'range', start, end };
  }
  const R = { parseRange };
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else (self.G2P = self.G2P || {}).range = R;
})();
