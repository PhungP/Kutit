'use strict';
// Mailbox between the session (service) and the UI app's <audio> element ("Loa TV"). The UI polls POST /api/local/sync with its state and acknowledgement; we answer with the commands it
// has not acknowledged yet. send() resolves when a command is acknowledged (or fails after timeoutMs). The service never trusts the numbers it receives: they are clamped and typed here.
// Node 12 safe.
const TYPES = ['load', 'resume', 'pause', 'stop', 'seek', 'volume', 'mute'];

function create(o) {
  const opt = o || {}, now = opt.now || Date.now, staleMs = opt.staleMs || 4000, ackMs = opt.ackMs || 12000, cmdMaxAgeMs = opt.cmdMaxAgeMs || 6000;
  let seq = 0, last = null, seen = 0, boot = '';
  const epoch = Math.random().toString(36).slice(2, 10) + now().toString(36);   // a restarted service numbers commands from 1 again: the UI forgets what it applied when this changes
  const mailbox = [];   // { cmd, resolve, timer }

  const finish = function (m, v) { const i = mailbox.indexOf(m); if (i >= 0) mailbox.splice(i, 1); clearTimeout(m.timer); m.resolve(v); };
  const net = function (why) { return { ok: false, kind: 'network', error: why }; };
  const clampNum = function (x, lo, hi) { const n = Number(x); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0; };
  const STATES = ['PLAYING', 'PAUSED_PLAYBACK', 'STOPPED', 'TRANSITIONING', 'NO_MEDIA_PRESENT'];

  const H = {
    // body from the UI -> { cmds }
    sync: function (b) {
      const s = b && typeof b === 'object' ? b : {};
      seen = now();
      last = { state: STATES.indexOf(s.state) >= 0 ? s.state : 'NO_MEDIA_PRESENT', position: clampNum(s.position, 0, 1e7), duration: clampNum(s.duration, 0, 1e7), volume: Math.round(clampNum(s.volume, 0, 100)), muted: !!s.muted, loadSeq: Math.floor(clampNum(s.loadSeq, 0, 1e12)), error: s.error && typeof s.error === 'object' ? { code: String(s.error.code || '').slice(0, 40), message: String(s.error.message || '').slice(0, 120) } : null, at: seen };
      boot = String(s.boot || '').slice(0, 24);
      const ack = s.epoch === epoch ? Math.floor(clampNum(s.ack, 0, 1e12)) : 0;   // an acknowledgement from before a service restart counts for nothing
      mailbox.slice().forEach(function (m) { if (m.cmd.seq <= ack) finish(m, { ok: true, seq: m.cmd.seq }); });
      mailbox.slice().forEach(function (m) { if (now() - m.at > cmdMaxAgeMs) finish(m, net('stale command dropped')); });   // a UI that was frozen must not replay old commands when it wakes (audit P3-6)
      return { cmds: mailbox.map(function (m) { return m.cmd; }), epoch: epoch };
    },
    // queue a command; a load or stop replaces everything still waiting (a UI that was away must not replay stale commands)
    send: function (cmd, timeoutMs) {
      if (!cmd || TYPES.indexOf(cmd.type) < 0) return Promise.resolve(net('bad command'));
      if (cmd.type === 'load' || cmd.type === 'stop') mailbox.slice().forEach(function (m) { finish(m, net('superseded')); });
      const c = Object.assign({}, cmd, { seq: ++seq });
      return new Promise(function (resolve) {
        const m = { cmd: c, resolve: resolve, timer: null, at: now() }; m.timer = setTimeout(function () { finish(m, net('no answer from the TV speaker app')); }, timeoutMs || ackMs); if (m.timer.unref) m.timer.unref(); mailbox.push(m);
      });
    },
    get state() { return last; },
    get boot() { return boot; },
    get fresh() { return !!last && now() - seen <= staleMs; },
    get lastSeen() { return seen; },
    pending: function () { return mailbox.length; },
    reset: function () { mailbox.slice().forEach(function (m) { finish(m, net('reset')); }); last = null; seen = 0; },
  };
  return H;
}
module.exports = { create: create, TYPES: TYPES };
