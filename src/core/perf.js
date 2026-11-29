// Turns the service's /api/diag data into numbers a person can read: memory now/peak/drift, CPU share, UI heap and DOM size, startup timings. Pure; used by the app and by tests.
(function () {
  const r1 = x => Math.round(x * 10) / 10;
  function summarize(d) {
    d = d || {}; const s = Array.isArray(d.samples) ? d.samples : [], u = Array.isArray(d.ui) ? d.ui : []; const out = { samples: s.length, ui: null, svc: null, startup: d.startup || null, totalMB: d.totalMB || 0 };
    if (s.length) { const a = s[0], z = s[s.length - 1], spanMs = z.t - a.t, cpuMs = (z.cpuUserMs + z.cpuSysMs) - (a.cpuUserMs + a.cpuSysMs); const peak = k => Math.max.apply(null, s.map(x => x[k]));
      out.svc = { memSrc: z.memSrc || 'memoryUsage', windowMin: r1(spanMs / 60000), upMin: d.started ? r1(((d.now || z.t) - d.started) / 60000) : null, rssNowMB: z.rssMB, rssPeakMB: peak('rssMB'), heapNowMB: z.heapMB, heapPeakMB: peak('heapMB'), cpuPct: spanMs > 0 ? r1(cpuMs / spanMs * 100) : 0, load1: z.load1, freeMB: z.freeMB, lagMaxMs: d.lagMaxMs || 0,
        rssDriftMBh: spanMs >= 10 * 60000 ? r1((z.rssMB - a.rssMB) / (spanMs / 3600000)) : null, cpus: d.cpus || 0 }; }
    if (u.length) { const a = u[0], z = u[u.length - 1], spanMs = z.t - a.t; out.ui = { windowMin: r1(spanMs / 60000), heapNowMB: z.heapMB, heapPeakMB: Math.max.apply(null, u.map(x => x.heapMB)), heapLimitMB: z.heapLimitMB, nodesNow: z.nodes, nodesPeak: Math.max.apply(null, u.map(x => x.nodes)), tracks: z.tracks, heapDriftMBh: spanMs >= 10 * 60000 ? r1((z.heapMB - a.heapMB) / (spanMs / 3600000)) : null }; }
    return out;
  }
  const P = { summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else (self.G2P = self.G2P || {}).perf = P;
})();
