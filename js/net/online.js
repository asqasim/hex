/* Realtime state: the lobby socket (presence, public rooms, quick play) and the room socket (one game).

   Joining a room: Net.join(code) opens the room socket and sets `joining` until the first state arrives. The
   server answers every refusal with a close code (see WSMSG), so the player always sees the real reason. */
let RS = null;   // latest room state from the server: {you:{seat,color}, room}
const WSMSG = {
  4401: 'Your session expired. Please try again.',
  4403: 'You cannot join this room.',
  4404: 'That room does not exist or has closed.',
  4409: 'That room is full.',
  4410: 'Your opponent did not join. Try again.',
  4429: 'Too many requests. Wait a minute and try again.',
  4503: 'The servers are busy. Try again soon.',
};
const NOCONN = 'Could not open a live connection to the game server. Use "Test connection" on the Multiplayer screen to find out why.';

const Net = {
  lobby: null, room: null, live: false, online: 0, rooms: [], queued: 0,
  searching: false, qAt: 0, rk: false,      // quick play
  busy: false, joining: '', pend: '', sig: '',

  /* Called once the server session is ready (at start-up, or after a retry). */
  start() {
    this.connectLobby();
    const c = this.pend;
    if (c) { this.pend = ''; toast('Joining room ' + c + '…'); this.join(c); }
  },
  connectLobby() {
    if (!API.ok || this.lobby) return;
    const s = this.lobby = new Sock('/ws/lobby', {
      status: st => { if (this.lobby !== s) return; this.live = st === 'open'; if (!this.live) this.searching = false; this.refresh(true); },
      msg: m => this.lobbyMsg(m),
      close: c => { if (this.lobby !== s) return; this.lobby = null; this.live = false; this.searching = false; if (c === 4401) this.reauth(); else this.refresh(true); },
      fail: () => { if (this.lobby !== s) return; this.lobby = null; this.live = false; this.searching = false; this.refresh(true); },
    }, 6);
  },
  async reauth() { if (await API.reauth()) { np(); this.reconnect(); } else toast('Please sign in again.'); },
  disconnect() { if (this.lobby) this.lobby.close(); this.lobby = null; this.live = false; this.searching = false; this.leave(true); },
  reconnect() { this.disconnect(); this.connectLobby(); },
  /* The page is visible again or the network came back: check both connections and reconnect at once if needed. */
  poke() { [this.lobby, this.room].forEach(s => s && s.poke()); if (API.ok && !this.lobby) this.connectLobby(); },

  lobbyMsg(m) {
    if (m.t === 'lobby') { this.online = m.online; this.rooms = m.rooms; this.queued = m.queued; this.refresh(); }
    else if (m.t === 'queued') {
      if (m.off) { const was = this.searching; this.searching = false; if (was && m.why === 'timeout') toast('No opponent found right now. Try again, open a room, or play the computer.'); }
      else { this.searching = true; if (!this.qAt || Date.now() - this.qAt > 5000) this.qAt = Date.now(); }
      this.refresh(true);
    }
    else if (m.t === 'matched') { if (!this.searching) return; this.searching = false; this.join(m.code); }
  },
  /* Repaints the Multiplayer screens, but only when something they show has changed (so buttons are not replaced under a tap). */
  refresh(force) {
    refreshHome();
    if (CUR === 'rooms') { const k = this.rooms.map(r => r.code + r.players).join(); if (force || k !== this.rk2) { this.rk2 = k; renderRooms(); } }
    if (CUR === 'online') { const k = [this.online, this.rooms.length, this.queued, this.searching, this.live, !!this.lobby, this.busy, this.joining, API.ok].join('|'); if (force || k !== this.sig) { this.sig = k; onl(); } }
  },

  send(o) { return !!(this.room && this.room.send(o)); },

  /* ---- quick play ---- */
  quick() {
    if (this.searching) return this.cancelQuick();
    if (!this.lobby || !this.live) return toast('Still connecting to the lobby. Try again in a moment.');
    this.lobby.send({ t: 'quick', rk: this.rk && S.signed ? 1 : 0 });
    this.searching = true; this.qAt = Date.now(); this.refresh(true);
  },
  cancelQuick() { if (this.lobby) this.lobby.send({ t: 'cancel' }); this.searching = false; this.refresh(true); },

  /* ---- rooms ---- */
  async create(pub) {
    if (this.busy || this.joining) return;
    if (this.searching) this.cancelQuick();
    this.busy = true; this.refresh(true);
    try {
      const j = await API.call('POST', '/api/rooms', { public: pub ? 1 : 0, s: { n: SU.n, tm: SU.tm, swp: SU.swp } });
      this.busy = false; this.join(j.code);
    } catch (e) {
      this.busy = false;
      if (e.status === 401 && await API.reauth()) { this.reconnect(); return this.create(pub); }
      toast(e.message); this.refresh(true);
    }
  },
  join(code) {
    this.leave(true);
    this.joining = code; this.refresh(true);
    this.jt = setTimeout(() => { if (this.joining === code) { this.leave(true); this.ended('The server did not answer in time. Please try again.'); } }, 25000);
    const s = this.room = new Sock('/ws/room/' + code, {
      msg: m => { if (this.room === s) this.roomMsg(m); },
      close: (c, why) => {
        if (this.room !== s) return;
        if (c === 4401 && !this.retried) { this.retried = true; this.room = null; API.reauth().then(ok => ok ? (this.reconnect(), this.join(code)) : this.ended(WSMSG[4401])); return; }
        this.room = null; this.ended(WSMSG[c] || why || 'Disconnected.');
      },
      fail: () => { if (this.room !== s) return; this.room = null; this.ended(NOCONN); },
    }, 3);
  },
  /* A room connection ended for good: tell the player why and bring them back to the Multiplayer menu. */
  ended(msg) {
    clearTimeout(this.jt); this.joining = ''; RS = null;
    const inRoom = CUR === 'room' || CUR === 'game';
    toast(msg);
    if (inRoom) { if (G && G.mode === 'online') G = null; closeResult(); show('online'); } else this.refresh(true);
  },
  leave(quiet) {
    clearTimeout(this.jt); this.joining = '';
    if (this.room) { if (!quiet) this.room.send({ t: 'leave' }); this.room.close(); this.room = null; }
    RS = null;
  },
  roomMsg(m) {
    if (m.t === 'state') { if (this.joining) { this.joining = ''; clearTimeout(this.jt); this.retried = false; } RS = m; this.sync(); }
    else if (m.t === 'history') { chatReset(); m.msgs.forEach(say); }
    else if (m.t === 'chat') say(m.m);
    else if (m.t === 'err') toast(m.msg);
  },
  sync() {
    if (!RS) return;
    const { room: r, you } = RS;
    if (r.phase !== 'lobby') return syncGame(r, you);
    if (CUR !== 'room') { if (G && G.mode === 'online') G = null; show('room'); } else paintRoom();
  },
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) Net.poke(); });
addEventListener('online', () => { if (!API.ok) API.retry(); else Net.poke(); });
