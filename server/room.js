/* Room Durable Object: one per game room. It is the referee: it validates every move with the shared rules,
   runs the turn timer, keeps the head-to-head score, relays chat (with spam control) and records results. */
import R from '../js/game/rules.js';
import { rnd, normSettings, cleanChat, reject, bye, ms, json } from './util.js';
import { VSock, pollTtl } from './vsock.js';
const { dist, winPath, rpl } = R;

const MAX_SPEC = 10, GRACE = 60e3, IDLE = 10 * 60e3, JOIN_WAIT = 30e3, MUTES = [5, 15, 60];
const q = (env, sql, ...a) => env.DB.prepare(sql).bind(...a);

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.r = null;
    this.buckets = new WeakMap(); this.strikes = {}; this.lastMsg = {}; this.gone = new WeakSet(); this.v = new Map();   // v: players connected over HTTP polling instead of a WebSocket
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.r = (await ctx.storage.get('r')) || null; });
  }

  /* ---- helpers ---- */
  get grace() { return ms(this.env.GRACE_MS, GRACE); }
  get clockUnit() { return ms(this.env.CLOCK_MS_PER_SEC, 1000); }   // ms per clock second (tests run clocks fast)
  get countdown() { return ms(this.env.COUNTDOWN_MS, 3000); }   // 3-2-1 before the first move; no clock runs during it
  get idle() { return ms(this.env.IDLE_MS, IDLE); }
  get joinWait() { return ms(this.env.JOIN_WAIT_MS, JOIN_WAIT); }
  color(seat) { return 1 + ((seat + this.r.flip) & 1); }          // seat 0 is red until sides are swapped
  seatOf(color) { return ((color - 1) + this.r.flip) & 1; }
  /* Open connections only: a socket that is closing must not count as "still online". */
  socks() { return [...this.ctx.getWebSockets(), ...this.v.values()].filter(w => !this.gone.has(w) && w.readyState <= 1); }
  online(uid, except) { return this.socks().some(w => w !== except && w.deserializeAttachment()?.uid === uid); }
  board() { return rpl(this.r.g.mv, this.r.g.mv.length, this.r.s.n); }
  /* Chess-style time control: each player has a bank of r.s.tm seconds that runs only on their own turn (0 = no clock).
     g.clock holds each colour's bank in ms as of g.turnAt; the colour to move is the one whose bank is running. */
  clocks() {
    const { r } = this, g = r.g; if (!r.s.tm || !g.clock) return [0, 0];
    const run = r.phase === 'play' && !g.over ? this.board().turn - 1 : -1;
    return g.clock.map((ms, i) => i === run ? Math.max(0, ms - Math.max(0, Date.now() - g.turnAt)) : ms);
  }
  /* Takes the time used so far off the side to move and returns what it has left (Infinity without a clock). Call before the move is added. */
  charge() {
    const { r } = this, g = r.g; if (!r.s.tm || !g.clock) return Infinity;
    const now = Date.now(), i = this.board().turn - 1; g.clock[i] = Math.max(0, g.clock[i] - Math.max(0, now - g.turnAt)); g.turnAt = now; return g.clock[i];
  }
  /* After the turn changed: the alarm fires when the new side to move runs out of time. */
  arm() { const { r } = this, g = r.g; g.deadline = r.s.tm && g.clock ? Date.now() + g.clock[this.board().turn - 1] : 0; }
  swapOpen() { const { r } = this; return !!r.s.swp && r.phase === 'play' && r.g.mv.length === 1 && !r.g.over; }
  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch { } }
  /* Token bucket per socket: `per` tokens per second up to `cap`. */
  rate(ws, k, cost, per, cap) {
    const now = Date.now(); let o = this.buckets.get(ws); if (!o) this.buckets.set(ws, o = {});
    const x = o[k] || (o[k] = { t: cap, ts: now });
    x.t = Math.min(cap, x.t + (now - x.ts) / 1000 * per); x.ts = now;
    if (x.t < cost) return false; x.t -= cost; return true;
  }
  save() { return this.ctx.storage.put('r', this.r); }

  view() {
    const { r } = this, g = r.g;
    return {
      code: r.code, public: r.public, rk: r.rk, auto: r.auto, s: r.s, phase: r.phase, flip: r.flip, gn: r.gn, host: r.host, sess: r.sess, rm: r.rematch,
      seats: r.seats.map(s => s && { uid: s.uid, name: s.name, av: s.av, cc: s.cc || '', rating: s.rating, kind: s.kind, ready: s.ready, online: this.online(s.uid) }),
      spec: this.socks().filter(w => w.deserializeAttachment().seat < 0).length,
      g: r.phase === 'lobby' ? null : { mv: g.mv, over: g.over, why: g.why || '', path: g.path || [], delta: g.delta || [0, 0], clk: this.clocks(), cd: g.mv.length || g.over ? 0 : Math.max(0, (g.t0 || 0) + this.countdown - Date.now()) },
    };
  }
  broadcast() {
    const room = this.view();
    for (const w of this.socks()) { const a = w.deserializeAttachment(); this.send(w, { t: 'state', you: { seat: a.seat, color: a.seat < 0 ? 0 : this.color(a.seat) }, room }); }
  }
  notify(extra = {}) {
    const { r } = this;
    const s = r ? { code: r.code, public: r.public, phase: r.phase, host: r.seats[0]?.name, hcc: r.seats[0]?.cc || '', n: r.s.n, tm: r.s.tm, swp: r.s.swp, rk: r.rk, players: r.seats.filter(Boolean).length, spec: this.socks().filter(w => (w.deserializeAttachment() || {}).seat < 0).length, away: r.seats[0] && !this.online(r.seats[0].uid) ? 1 : 0, ...extra } : { closed: 1, code: extra.code };
    this.ctx.waitUntil(this.env.LOBBY.get(this.env.LOBBY.idFromName('main')).fetch('https://lobby/update', { method: 'POST', body: JSON.stringify(s) }));
  }
  async commit(extra) { await this.save(); await this.schedule(); this.broadcast(); this.notify(extra); }

  /* One alarm covers every deadline: turn timer, reconnect grace and idle clean-up. */
  async schedule() {
    const { r } = this, t = [...Object.values(r.dc)];
    if (r.phase === 'play' && r.g.deadline) t.push(r.g.deadline);
    if (r.idleAt) t.push(r.idleAt);
    for (const vs of this.v.values()) t.push(vs.last + pollTtl(this.env));
    if (t.length) await this.ctx.storage.setAlarm(Math.min(...t) + 50); else await this.ctx.storage.deleteAlarm();
  }

  /* ---- connections ---- */
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/ping') return new Response('ok');
    if (u.pathname === '/init') {
      if (this.r) return new Response('exists', { status: 409 });
      const b = await req.json();
      if (!b || !b.code || !b.host || !b.host.uid) return new Response('bad init', { status: 400 });
      this.r = {
        code: b.code, host: b.host.uid, public: b.public ? 1 : 0, rk: b.rk ? 1 : 0, auto: b.auto ? 1 : 0, s: normSettings(b.s),
        seats: [{ ...b.host, ready: true }, b.guest ? { ...b.guest, ready: true } : null],
        phase: 'lobby', flip: 0, gn: 0, sess: { w: [0, 0], n: 0 }, rematch: [0, 0], g: { mv: [], over: 0, path: [], deadline: 0 },
        dc: {}, chat: [], mute: {}, mc: {}, kicked: [], idleAt: Date.now() + this.idle, created: Date.now(),
      };
      /* A quick-play match: both players were told to connect. Whoever does not show up within the join window is dropped. */
      if (this.r.auto) for (const sd of this.r.seats) if (sd) this.r.dc[sd.uid] = Date.now() + this.joinWait;
      await this.save(); await this.schedule(); this.notify();
      return new Response('ok');
    }
    if (u.pathname === '/poll') return this.poll(req);
    if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const p = JSON.parse(decodeURIComponent(req.headers.get('x-peer')));
    const adm = this.admit(p); if (adm.reject) return reject(adm.reject[0], adm.reject[1]);
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ uid: p.uid, name: p.name, cc: p.cc || '', seat: adm.seat });
    await this.joined(server, adm.seat);
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'hex' } });
  }

  /* Decides whether this player may enter and where they sit. A second player takes the free seat; anyone else watches. */
  admit(p) {
    const r = this.r; if (!r) return { reject: [4404, 'That room does not exist or has closed'] };
    if (r.kicked.includes(p.uid)) return { reject: [4403, 'You were removed from this room'] };
    let seat = r.seats.findIndex(s => s && s.uid === p.uid);
    if (seat < 0 && r.phase === 'lobby' && !r.seats[1] && p.uid !== r.host) { seat = 1; r.seats[1] = { ...p, ready: !!r.auto }; }
    if (seat < 0 && this.socks().filter(w => w.deserializeAttachment().seat < 0).length >= MAX_SPEC) return { reject: [4409, 'Room is full'] };
    if (seat >= 0) { delete r.dc[p.uid]; r.seats[seat] = { ...r.seats[seat], name: p.name, av: p.av, cc: p.cc || '', rating: p.rating }; }
    return { seat };
  }
  /* Runs once a connection (of either kind) is attached: chat history, automatic start of a quick match, state to everyone. */
  async joined(ws, seat) {
    const r = this.r; r.idleAt = 0;
    this.send(ws, { t: 'history', msgs: r.chat.filter(m => !m.spec || seat < 0) });
    if (r.auto && r.phase === 'lobby' && r.seats[0] && r.seats[1] && this.online(r.seats[0].uid) && this.online(r.seats[1].uid)) this.start();
    await this.commit(r.phase === 'play' && r.g.mv.length === 0 ? { started: 1 } : {});
  }

  /* ---- HTTP polling fallback: one request sends messages and/or waits for news ---- */
  async poll(req) {
    const p = JSON.parse(decodeURIComponent(req.headers.get('x-peer'))), b = await req.json().catch(() => ({}));
    let vs = b.sid ? this.v.get(String(b.sid)) : null;
    if (b.sid && (!vs || vs.att.uid !== p.uid)) return json({ reset: 1, msgs: [] });       // we forgot this connection: start over
    if (!vs) {
      const adm = this.admit(p); if (adm.reject) return json({ msgs: [], closed: { code: adm.reject[0], reason: adm.reject[1] } });
      vs = new VSock({ uid: p.uid, name: p.name, cc: p.cc || '', seat: adm.seat }); this.v.set(vs.sid, vs);
      await this.joined(vs, adm.seat);
    }
    if (b.close) { this.v.delete(vs.sid); await this.webSocketClose(vs); return json({ ok: 1, msgs: [] }); }
    if (Array.isArray(b.msgs)) for (const m of b.msgs.slice(0, 10)) await this.webSocketMessage(vs, JSON.stringify(m));
    const out = await vs.take(+b.ack || 0, Math.max(0, Math.min(+b.wait || 0, 20)));
    if (out.closed) { this.v.delete(vs.sid); await this.webSocketClose(vs); }
    return json(out);
  }
  async sweepV() {
    const now = Date.now(), ttl = pollTtl(this.env);
    for (const vs of [...this.v.values()]) if (now - vs.last > ttl) { this.v.delete(vs.sid); vs.readyState = 3; await this.webSocketClose(vs); }
  }

  async webSocketMessage(ws, raw) {
    if (!this.r || typeof raw !== 'string' || raw.length > 2000) return;
    if (!this.rate(ws, 'all', 1, 10, 25)) return bye(ws, 4429, 'Too many messages');
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (typeof m.t !== 'string' || !/^[a-z]+$/.test(m.t)) return;
    const f = this['on_' + m.t];
    if (f) await f.call(this, ws, ws.deserializeAttachment(), m);
  }
  async webSocketClose(ws) {
    this.gone.add(ws);
    try { ws.close(); } catch { }
    const r = this.r; if (!r) return;
    const a = ws.deserializeAttachment();
    if (a && a.seat >= 0 && !this.online(a.uid, ws)) r.dc[a.uid] = Date.now() + this.grace;     // seat is kept for a minute
    if (!this.socks().some(w => w !== ws)) r.idleAt = Date.now() + this.idle;
    await this.commit();
  }
  webSocketError(ws) { return this.webSocketClose(ws); }

  /* ---- messages ---- */
  async on_chat(ws, a, m) {
    const { r } = this, now = Date.now();
    if ((r.mute[a.uid] || 0) > now) return this.send(ws, { t: 'err', code: 'muted', msg: 'You are muted for a few minutes.' });
    if (!this.rate(ws, 'chat', 1, 0.8, 3)) { this.strike(a.uid); return this.send(ws, { t: 'err', code: 'slow', msg: 'Slow down a little.' }); }
    const { text, flagged } = cleanChat(m.text); if (!text) return;
    const last = this.lastMsg[a.uid];
    if (last && last.text === text && now - last.ts < 10000) { this.strike(a.uid); return; }
    this.lastMsg[a.uid] = { text, ts: now };
    if (flagged) this.strike(a.uid);
    const msg = { id: now + rnd(3), uid: a.uid, name: a.name, cc: a.cc || '', text, reply: cleanChat(m.reply).text.slice(0, 80), ts: now, spec: a.seat < 0 };
    r.chat.push(msg); if (r.chat.length > 40) r.chat.shift();
    await this.save();
    for (const w of this.socks()) if (!(msg.spec && w.deserializeAttachment().seat >= 0)) this.send(w, { t: 'chat', m: msg });
  }
  /* Five strikes (flood, repeats, filtered words) = a timed mute that doubles up to an hour. */
  strike(uid) {
    const s = this.strikes[uid] = (this.strikes[uid] || 0) + 1, { r } = this;
    if (s < 5) return;
    this.strikes[uid] = 0;
    const n = r.mc[uid] = (r.mc[uid] || 0) + 1;
    r.mute[uid] = Date.now() + MUTES[Math.min(n, MUTES.length) - 1] * 60e3;
  }

  async on_settings(ws, a, m) {
    const { r } = this;
    if (a.seat !== 0 || r.phase === 'play' || !this.rate(ws, 'set', 1, 1, 3)) return;
    r.s = normSettings(m.s); r.public = m.public ? 1 : 0;
    r.rk = m.rk && r.seats[1] && r.seats.every(s => s.kind !== 'guest') ? 1 : 0;
    if (r.seats[1] && !r.auto) r.seats[1].ready = false;    // guest must agree to the new settings
    await this.commit();
  }
  async on_ready(ws, a, m) {
    const { r } = this; if (a.seat !== 1 || r.phase !== 'lobby') return;
    r.seats[1].ready = !!m.v; await this.commit();
  }
  async on_start(ws, a) {
    const { r } = this;
    if (a.seat !== 0 || r.phase !== 'lobby' || !r.seats[1] || !r.seats[1].ready) return;
    if (!this.online(r.seats[1].uid)) return this.send(ws, { t: 'err', code: 'offline', msg: 'Your opponent is not connected.' });
    this.start(); await this.commit({ started: 1 });
  }
  start() {
    const { r } = this; r.phase = 'play'; r.gn++; r.rematch = [0, 0];
    const now = Date.now(); r.g = { mv: [], over: 0, path: [], clock: [r.s.tm * this.clockUnit, r.s.tm * this.clockUnit], turnAt: now + this.countdown, deadline: r.s.tm ? now + this.countdown + r.s.tm * this.clockUnit : 0, t0: now };
  }
  async on_move(ws, a, m) {
    const { r } = this, n = r.s.n, i = m.i;
    if (r.phase !== 'play' || a.seat < 0 || !this.rate(ws, 'mv', 1, 8, 4) || !Number.isInteger(i) || i < 0 || i >= n * n) return;
    const b = this.board();
    if (b.turn !== this.color(a.seat) || b.cells[i]) return;
    if (this.charge() <= 0) return this.finish(b.turn === 1 ? 2 : 1, 'time');
    r.g.mv.push(i); b.cells[i] = b.turn;
    if (dist(b.cells, n, b.turn) === 0) return this.finish(b.turn, 'win', b.cells);
    this.arm();
    await this.commit();
  }
  async on_swap(ws, a) {
    const { r } = this;
    if (!this.swapOpen() || a.seat < 0 || this.color(a.seat) !== 2) return;
    if (this.charge() <= 0) return this.finish(1, 'time');
    r.g.mv.push(-1); this.arm();
    await this.commit();
  }
  async on_resign(ws, a) { if (this.r.phase === 'play' && a.seat >= 0) return this.finish(this.color(a.seat) === 1 ? 2 : 1, 'resign'); }
  async on_rematch(ws, a) {
    const { r } = this; if (r.phase !== 'over' || a.seat < 0) return;
    r.rematch[a.seat] = 1;
    if (r.rematch[0] && r.rematch[1]) { r.flip ^= 1; this.start(); return this.commit({ started: 1 }); }   // sides swap each game
    await this.commit();
  }
  async on_kick(ws, a) {
    const { r } = this; if (a.seat !== 0 || r.phase === 'play' || !r.seats[1]) return;
    const uid = r.seats[1].uid; r.kicked.push(uid); r.seats[1] = null;
    for (const w of this.socks()) if (w.deserializeAttachment().uid === uid) bye(w, 4403, 'Removed by the host');
    await this.commit();
  }
  async on_leave(ws, a) {
    const { r } = this;
    if (a.seat >= 0) { if (r.phase === 'play') return this.finish(this.color(a.seat) === 1 ? 2 : 1, 'left'); await this.seatLeft(a.seat); }
    try { ws.close(1000, 'bye'); } catch { }
  }
  async seatLeft(seat) {
    const { r } = this;
    if (r.auto && r.phase === 'lobby') return this.close(4410, 'Your opponent did not join');
    if (seat === 1) r.seats[1] = null;
    else if (r.seats[1]) { r.seats[0] = { ...r.seats[1], ready: true }; r.seats[1] = null; r.host = r.seats[0].uid; for (const w of this.socks()) { const b = w.deserializeAttachment(); if (b.seat === 1) { b.seat = 0; w.serializeAttachment(b); } } }
    else return this.close();
    if (r.phase === 'over') r.phase = 'lobby';
    await this.commit();
  }

  /* ---- results ---- */
  async finish(w, why, cells) {
    const { r } = this, g = r.g;
    if (r.s.tm && g.clock) { if (why === 'time') g.clock[w === 1 ? 1 : 0] = 0; else if (why === 'resign' || why === 'left') this.charge(); }   // freeze the clocks
    g.over = w; g.why = why; g.deadline = 0; g.path = why === 'win' && cells ? (winPath(cells, r.s.n, w) || []) : [];
    r.phase = 'over'; r.sess.w[this.seatOf(w)]++; r.sess.n++; r.rematch = [0, 0];
    try { await this.record(w); } catch (e) { console.error('record failed', e); }
    await this.commit();
  }
  /* Saves the game and updates stats. Rating changes only for ranked games between two Google accounts,
     with at least 8 moves and at most 6 ranked games per pair per day (stops rating farming). */
  async record(w) {
    const { r } = this, g = r.g, red = r.seats[this.seatOf(1)], blue = r.seats[this.seatOf(2)], now = Date.now();
    let ranked = 0, dr = 0;
    if (r.rk && g.mv.length >= 8 && red.kind !== 'guest' && blue.kind !== 'guest') {
      const c = await q(this.env, 'SELECT COUNT(*) c FROM games WHERE ranked=1 AND ts>? AND ((red=? AND blue=?) OR (red=? AND blue=?))', now - 864e5, red.uid, blue.uid, blue.uid, red.uid).first();
      if (c.c < 6) { ranked = 1; const E = 1 / (1 + 10 ** ((blue.rating - red.rating) / 400)); dr = Math.round(32 * ((w === 1 ? 1 : 0) - E)); }
    }
    g.delta = [dr, -dr]; red.rating = Math.max(100, red.rating + dr); blue.rating = Math.max(100, blue.rating - dr);
    const upd = (uid, won, d) => q(this.env, 'UPDATE users SET games=games+1,wins=wins+?1,streak=CASE WHEN ?1=1 THEN streak+1 ELSE 0 END,best_streak=MAX(best_streak,CASE WHEN ?1=1 THEN streak+1 ELSE 0 END),rating=MAX(100,rating+?2),seen=?3 WHERE id=?4', won, d, now, uid);
    await this.env.DB.batch([
      q(this.env, 'INSERT INTO games(id,ts,n,red,blue,winner,ranked,moves,secs) VALUES(?,?,?,?,?,?,?,?,?)', r.code + '-' + r.gn + rnd(3), now, r.s.n, red.uid, blue.uid, w, ranked, g.mv.join(','), Math.round((now - (g.t0 || now)) / 1000)),
      upd(red.uid, w === 1 ? 1 : 0, dr), upd(blue.uid, w === 2 ? 1 : 0, -dr),
    ]);
  }

  /* ---- timers ---- */
  async alarm() {
    const { r } = this; if (!r) return;
    await this.sweepV();
    const now = Date.now();
    for (const [uid, d] of Object.entries(r.dc)) {
      if (d > now) continue; delete r.dc[uid];
      const seat = r.seats.findIndex(s => s && s.uid === uid); if (seat < 0) continue;
      if (r.phase === 'play') return this.finish(this.color(seat) === 1 ? 2 : 1, 'left');
      return this.seatLeft(seat);
    }
    if (r.phase === 'play' && r.g.deadline && r.g.deadline <= now) return this.finish(this.board().turn === 1 ? 2 : 1, 'time');
    if (r.idleAt && r.idleAt <= now && !this.socks().length) return this.close();
    await this.schedule();
  }
  async close(code = 4404, reason = 'Room closed') {
    const rc = this.r && this.r.code;
    for (const w of this.socks()) bye(w, code, reason);
    this.r = null;
    try { await this.ctx.storage.deleteAlarm(); } catch { }
    await this.ctx.storage.deleteAll();
    this.notify({ code: rc });
  }
}
