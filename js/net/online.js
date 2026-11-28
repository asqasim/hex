/* Realtime state: the lobby socket (presence, public rooms, quick play) and the room socket (one game). */
let RS = null;   // latest room state from the server: {you:{seat,color}, room}
const Net = {
  lobby: null, room: null, online: 0, rooms: [], searching: false, rk: false,
  connectLobby() { if (API.ok && !this.lobby) this.lobby = new Sock('/ws/lobby', { msg: m => this.lobbyMsg(m), fail: () => { this.lobby = null; } }, 6); },
  disconnect() { if (this.lobby) this.lobby.close(); this.lobby = null; this.leave(true); },
  reconnect() { this.disconnect(); this.connectLobby(); },
  lobbyMsg(m) {
    if (m.t === 'lobby') { this.online = m.online; this.rooms = m.rooms; this.refresh(); }
    else if (m.t === 'queued') { this.searching = !m.off; this.refresh(); }
    else if (m.t === 'matched') { this.searching = false; this.join(m.code); }
  },
  refresh() { refreshHome(); if (CUR === 'rooms') renderRooms(); if (CUR === 'online') onl(); },
  send(o) { if (this.room) this.room.send(o); },
  quick() { if (this.lobby) this.lobby.send(this.searching ? { t: 'cancel' } : { t: 'quick', rk: this.rk && S.signed ? 1 : 0 }); },
  async create() { try { const j = await API.call('POST', '/api/rooms', { public: 0, s: { n: SU.n, tm: SU.tm, swp: SU.swp } }); this.join(j.code); } catch (e) { toast(e.message); } },
  join(code) {
    this.leave(true);
    this.room = new Sock('/ws/room/' + code, {
      msg: m => this.roomMsg(m),
      close: c => { this.room = null; RS = null; toast(c === 4403 ? 'You were removed from the room.' : c === 4404 ? 'That room has closed.' : 'Disconnected.'); if (CUR === 'room' || CUR === 'game') show('online'); },
      fail: () => { this.room = null; RS = null; toast('Could not join that room. Check the code.'); if (CUR === 'room' || CUR === 'game') show('online'); },
    }, 2);
  },
  leave(quiet) { if (this.room) { if (!quiet) this.room.send({ t: 'leave' }); this.room.close(); this.room = null; } RS = null; },
  roomMsg(m) {
    if (m.t === 'state') { RS = m; this.sync(); }
    else if (m.t === 'history') { chatReset(); m.msgs.forEach(say); }
    else if (m.t === 'chat') say(m.m);
    else if (m.t === 'err') toast(m.msg);
  },
  sync() {
    const { room: r, you } = RS;
    if (r.phase !== 'lobby') return syncGame(r, you);
    if (CUR !== 'room') { if (G && G.mode === 'online') G = null; show('room'); } else paintRoom();
  },
};
