// Single authoritative playback state. "Playing"/"Paused"/"Stopped" are entered ONLY from a renderer report,
// never from a local command, so the UI cannot show a state the speaker did not report.
(function () {
  const STATES = ['Idle', 'Discovering', 'Connecting', 'Preparing', 'Playing', 'Paused', 'Stopped', 'Buffering', 'Seeking', 'Error', 'Disconnected'];
  const REPORT = { PLAYING: 'Playing', PAUSED_PLAYBACK: 'Paused', PAUSED_RECORDING: 'Paused', STOPPED: 'Stopped', TRANSITIONING: 'Buffering', NO_MEDIA_PRESENT: 'Idle' };
  const ACTIVE = new Set(['Preparing', 'Playing', 'Paused', 'Buffering', 'Seeking', 'Stopped']);
  class Playback {
    constructor() { this.state = 'Idle'; this.renderer = null; this.error = null; this.listeners = []; this.history = []; }
    on(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter(f => f !== fn); }; }
    snapshot() { return { state: this.state, renderer: this.renderer, error: this.error }; }
    _to(s, why) { if (s === this.state) return { ok: true, changed: false }; const from = this.state; this.state = s; this.history.push([from, s, why]); if (this.history.length > 100) this.history.shift(); for (const f of this.listeners) f(this.snapshot(), from, why); return { ok: true, changed: true }; }
    _no(reason) { return { ok: false, reason }; }
    dispatch(e) {
      const s = this.state;
      switch (e.type) {
        case 'discover-start': return ['Idle', 'Stopped', 'Disconnected', 'Error'].includes(s) ? this._to('Discovering', e.type) : this._no('busy');
        case 'discover-end': return s === 'Discovering' ? this._to(this.renderer ? 'Idle' : 'Idle', e.type) : this._no('not discovering');
        case 'connect': if (!e.renderer) return this._no('renderer required'); if (['Discovering', 'Preparing', 'Seeking'].includes(s)) return this._no('busy'); this.renderer = e.renderer; this.error = null; return this._to('Connecting', e.type);
        case 'connected': return s === 'Connecting' ? this._to('Idle', e.type) : this._no('not connecting');
        case 'play-request': if (!this.renderer) return this._no('no renderer'); if (['Discovering', 'Connecting', 'Disconnected'].includes(s)) return this._no('not ready'); return s === 'Paused' ? { ok: true, changed: false } : this._to('Preparing', e.type);
        case 'seek-request': return s === 'Playing' || s === 'Paused' ? this._to('Seeking', e.type) : this._no('cannot seek in ' + s);
        case 'report': {
          const t = REPORT[e.transport]; if (!t) return this._no('unknown transport state');
          if (!this.renderer) return this._no('no renderer');
          if (['Discovering', 'Connecting', 'Disconnected', 'Error'].includes(s)) return this._no('stale report ignored');
          if (s === 'Idle' && t !== 'Idle') return this._no('stale report ignored');
          if (s === 'Preparing' && t === 'Stopped') return { ok: true, changed: false };   // renderer not started yet: still preparing
          if (s === 'Seeking' && t === 'Buffering') return { ok: true, changed: false };
          return this._to(t, 'report:' + e.transport);
        }
        case 'error': this.error = String(e.message || 'error'); return this._to('Error', e.type);
        case 'disconnect': return this.renderer ? this._to('Disconnected', e.type) : this._no('no renderer');
        case 'reconnected': return s === 'Disconnected' ? this._to('Idle', e.type) : this._no('not disconnected');
        case 'reset': this.renderer = null; this.error = null; return this._to('Idle', e.type);
        default: return this._no('unknown event');
      }
    }
    // End-of-track detection from renderer data (position close to duration while STOPPED).
    static trackEnded(prev, report) { return !!prev && prev.state === 'Playing' && report.transport === 'STOPPED' && prev.duration > 0 && prev.position >= prev.duration - 3; }
  }
  const P = { Playback, STATES, REPORT, ACTIVE };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else (self.G2P = self.G2P || {}).playback = P;
})();
