// "Loa TV" driver: plays what the background service tells it on an HTML5 <audio> element (the service has no audio output; the UI app does).
// Protocol (loopback, polled): report(state) -> { cmds:[{seq,type,...}] }. The service keeps a mailbox of commands and re-sends them until we acknowledge (ack = highest seq applied);
// commands with seq <= what we already applied are ignored, so repeats are harmless. Pure logic over an audio-like object (src, currentTime, duration, paused, ended, volume, muted,
// readyState, error, play(), pause(), load(), removeAttribute()), so tests drive it with a fake. Chromium 85 safe (no optional chaining or nullish coalescing).
(function () {
  const BOOT = String(Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  const num = (x, d) => (typeof x === 'number' && isFinite(x) && x >= 0 ? x : d);

  // sync(report) -> Promise<{cmds:[...]} | null>; opts: { audio, sync, pollMs = 300, now = Date.now, idleMs, setTimeout/clearTimeout (tests) }
  function create(opts) {
    const audio = opts.audio, sync = opts.sync, pollMs = opts.pollMs || 300, now = opts.now || Date.now, st = opts.setTimeout || setTimeout, ct = opts.clearTimeout || clearTimeout;
    let lastKick = 0, epoch = '', applied = 0, loadSeq = 0, loadAt = 0, err = null, wanted = false, timer = null, running = false, busy = false, stopped = false, fails = 0;

    const hasSrc = () => !!(audio.src && String(audio.src) !== '' && String(audio.src) !== (typeof location !== 'undefined' ? location.href : '\u0000'));
    // state names are the UPnP ones session.js already understands
    function state() {
      if (err) return 'STOPPED';
      if (!wanted && !hasSrc()) return 'NO_MEDIA_PRESENT';
      if (audio.ended) return 'STOPPED';
      if (audio.paused) return wanted && audio.readyState < 2 && audio.currentTime === 0 && now() - loadAt < 15000 && !audio.error ? 'TRANSITIONING' : (hasSrc() ? 'PAUSED_PLAYBACK' : 'NO_MEDIA_PRESENT');
      return audio.readyState < 3 ? 'TRANSITIONING' : 'PLAYING';
    }
    function report() {
      return { boot: BOOT, epoch: epoch, ack: applied, loadSeq: loadSeq, state: state(), position: num(audio.currentTime, 0), duration: num(audio.duration, 0), volume: Math.round(num(audio.volume, 1) * 100), muted: !!audio.muted, error: err, at: now() };
    }
    const fail = (code, msg) => { err = { code: String(code), message: String(msg || '').slice(0, 120) }; wanted = false; };
    function mediaError() { const e = audio.error; if (!e) return null; return { code: 'MEDIA_ERR_' + ({ 1: 'ABORTED', 2: 'NETWORK', 3: 'DECODE', 4: 'SRC_NOT_SUPPORTED' }[e.code] || e.code), message: String(e.message || '').slice(0, 120) }; }
    function startPlay() {
      let p; try { p = audio.play(); } catch (e) { fail('PLAY', e && e.message); return; }
      if (p && typeof p.catch === 'function') p.catch(function (e) { if (e && e.name === 'AbortError') return; fail(e && e.name === 'NotAllowedError' ? 'NOT_ALLOWED' : (e && e.name) || 'PLAY', e && e.message); });
    }
    function apply(c) {
      switch (c.type) {
        case 'load':
          err = null; loadSeq = c.seq; loadAt = now(); wanted = true; try { audio.pause(); } catch (e) {}
          try { audio.src = String(c.url || ''); if (audio.load) audio.load(); } catch (e) { fail('SRC', e && e.message); break; }
          startPlay(); break;
        case 'resume': if (hasSrc()) { wanted = true; startPlay(); } break;
        case 'pause': wanted = false; try { audio.pause(); } catch (e) {} break;
        case 'stop': wanted = false; err = null; try { audio.pause(); audio.removeAttribute('src'); audio.src = ''; if (audio.load) audio.load(); } catch (e) {} break;
        case 'seek': try { audio.currentTime = Math.max(0, Number(c.sec) || 0); } catch (e) {} break;
        case 'volume': { const v = Number(c.value); if (isFinite(v)) audio.volume = Math.max(0, Math.min(1, v / 100)); break; }
        case 'mute': audio.muted = !!c.value; break;
        default: break;
      }
    }
    function pickCmds(res) { return res && Array.isArray(res.cmds) ? res.cmds.filter(c => c && typeof c === 'object' && Number.isSafeInteger(c.seq) && c.seq > applied).sort((a, b) => a.seq - b.seq) : []; }

    async function once() {
      // the platform paused the element behind our back (measured on the TV: Home then back leaves it paused with its source): restore what the service asked for
      if (wanted && !err && hasSrc() && audio.paused && !audio.ended && now() - lastKick > 1500) { lastKick = now(); startPlay(); }
      const me = mediaError(); if (me && !err && wanted) { err = me; wanted = false; }
      let res; try { res = await sync(report()); } catch (e) { res = null; }
      if (stopped) return false;   // stop() ran while this sync was in flight (the speaker was deselected): never start the element now (audit P2-5)
      if (!res) { fails++; return false; } fails = 0;
      if (typeof res.epoch === 'string' && res.epoch !== epoch) { epoch = res.epoch; applied = 0; }   // the service restarted: its command numbers start over
      const cmds = pickCmds(res); for (const c of cmds) { if (stopped) break; if (c.seq <= applied) continue; apply(c); applied = c.seq; }
      if (cmds.length) { try { await sync(report()); } catch (e) {} }   // acknowledge at once so the service does not wait a whole poll
      return true;
    }
    function loop() {
      if (stopped || !running) return; if (busy) return; busy = true;
      once().then(function () {}, function () {}).then(function () { busy = false; if (stopped || !running) return; timer = st(loop, fails ? Math.min(3000, pollMs * (1 + fails)) : pollMs); });
    }
    return {
      start: function () { if (running) return; running = true; stopped = false; loop(); },
      stop: function () { running = false; stopped = true; if (timer) ct(timer); timer = null; try { audio.pause(); } catch (e) {} },
      once: once, report: report, state: state,
      get applied() { return applied; },
    };
  }

  // can this <audio> play the mime type? canPlayType returns '', 'maybe' or 'probably'
  function canPlay(audio, mime) { try { return !!(audio && audio.canPlayType && audio.canPlayType(String(mime || ''))); } catch (e) { return false; } }

  const L = { create, canPlay, BOOT };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else (self.G2P = self.G2P || {}).localdriver = L;
})();
