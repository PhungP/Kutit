// Queue editing on top of the controller: while a playback session runs the queue lives in the background service (it owns the play order),
// so edits go there and the local queue is re-mirrored from it; otherwise they apply to the local queue directly.
(function () {
  const { Controller } = self.G2P.controller;
  const TXT = { append: 'Đã thêm vào cuối hàng đợi', next: 'Sẽ phát tiếp theo', remove: 'Đã xóa khỏi hàng đợi', clear: 'Đã xóa hàng đợi (giữ bài đang phát)' };
  const MAX_QUEUE = 1000;   // tracks per playback session / per queue edit: the service request is capped (1.5 MB / 2000 tracks)
  // The `max` tracks of `list` that start at track `id` (or the last `max` if fewer remain, so the chosen track is always inside).
  const windowAround = (list, id, max) => { if (list.length <= max) return { list, index: Math.max(0, list.findIndex(t => t.id === id)), trimmed: false }; const i = list.findIndex(t => t.id === id), start = Math.max(0, Math.min(i < 0 ? 0 : i, list.length - max)); return { list: list.slice(start, start + max), index: Math.max(0, i - start), trimmed: true }; };
  Object.assign(Controller.prototype, {
    _fitQueue(list, track) {
      const sample = list.slice(0, 20).map(t => JSON.stringify(this._sessTrack(t)).length), avg = sample.length ? sample.reduce((a, b) => a + b, 0) / sample.length : 400;
      const max = Math.max(50, Math.min(MAX_QUEUE, Math.floor(1.3e6 / (avg + 10)))), w = windowAround(list, track.id, max);
      if (w.trimmed) this.toast('Danh sách ' + list.length + ' bài quá lớn cho một hàng đợi: phát ' + w.list.length + ' bài bắt đầu từ bài này.', 7000); return w.list;
    },
    // History: count listening time (1 s ticks while the speaker reports Playing); play counts are bumped by Library.played() when a track starts.
    startHistory() { if (this._histTimer) return; let dirty = 0; this._histTimer = setInterval(() => { try { const t = this.s.track; if (this.pb.state === 'Playing' && t && this.lib && this.lib.get(t.id)) { this.lib.listened(t.id, 1000); dirty++; } if (dirty >= 30) { dirty = 0; this.lib.saveUser(); } } catch (e) {} }, 1000); },
    _inSession() { return this.mode === 'session' && !!this.svc; },
    // op: append | next | remove | move | clear | jump; arg: {tracks, id, to}
    async queueOp(op, arg = {}) {
      let tracks = (arg.tracks || []).filter(t => t && t.id !== undefined); if (tracks.length > MAX_QUEUE) { this.toast('Chỉ thêm ' + MAX_QUEUE + ' bài đầu tiên (giới hạn hàng đợi).', 6000); tracks = tracks.slice(0, MAX_QUEUE); }
      if (this._inSession()) {
        let r; try { r = await this._svcPost('/api/session/queue', { op, id: arg.id, to: arg.to, tracks: tracks.map(t => this._sessTrack(t)) }); } catch (e) { this.toast('Không sửa được hàng đợi: ' + e.message); return false; }
        if (!r || !r.ok) { if (op === 'remove') this.toast('Không thể xóa bài đang phát'); else if (op === 'jump') { this.toast('Không phát được bài này: ' + ((r && r.state && r.state.error) || 'loa không nhận bài'), 8000); if (r && r.state) this._sessionApply(r.state); } else this.toast('Hàng đợi không đổi'); return false; }
        if (op !== 'jump') await this._mirrorQueue(); if (r.state) this._sessionApply(r.state); if (TXT[op]) this.toast(TXT[op] + (tracks.length > 1 ? ' (' + tracks.length + ' bài)' : '')); return true;
      }
      const q = this.q; let ok = false;
      if (op === 'append') ok = q.append(tracks) > 0; else if (op === 'next') ok = q.insertNext(tracks) > 0; else if (op === 'move') ok = q.move(arg.id, arg.to);
      else if (op === 'remove') { const cur = q.current(); if (cur && cur.id === arg.id && ['Playing', 'Paused', 'Buffering'].includes(this.pb.state)) { this.toast('Không thể xóa bài đang phát'); return false; } ok = q.remove(arg.id); }
      else if (op === 'clear') ok = q.clearOthers() >= 0; else if (op === 'jump') { const t = q.jumpTo(arg.id); if (!t) return false; this.queueSource = q.items.slice(); await this.playTrack(t, true); return true; }
      this.queueSource = q.items.slice(); this._emit(); if (ok && TXT[op]) this.toast(TXT[op] + (tracks.length > 1 ? ' (' + tracks.length + ' bài)' : '')); return ok;
    },
    enqueue(tracks) { return this.queueOp('append', { tracks }); }, playNext(tracks) { return this.queueOp('next', { tracks }); },
    queueRemove(id) { return this.queueOp('remove', { id }); }, queueMove(id, to) { return this.queueOp('move', { id, to }); }, queueClear() { return this.queueOp('clear'); }, queueJump(id) { return this.queueOp('jump', { id }); },
    // Re-read the service queue (ids + play order + position) into the local queue so the Queue view shows the real order, including shuffle.
    async _mirrorQueue() {
      const svc = this.svc; if (!svc) return false;
      try { const { http } = self.G2P.controller; const r = await http({ url: 'http://127.0.0.1:' + svc.port + '/api/session/queue', timeoutMs: 3000 }); if (r.status !== 200) return false; const j = JSON.parse(r.body);
        const known = new Map((this.sessList || []).map(t => [t.id, t])); const ok = this.q.restore({ v: 1, ids: j.ids, order: j.order, cur: j.cur, repeat: j.repeat, shuffle: j.shuffle }, id => this.lib.get(id) || known.get(id));
        if (ok) { this.sessList = this.q.items.slice(); this.queueSource = this.sessList; this._emit(); } return ok; } catch (e) { return false; }
    },
  });
  Controller.windowAround = windowAround; Controller.MAX_QUEUE = MAX_QUEUE;
})();
