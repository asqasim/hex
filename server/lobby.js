/* Lobby Durable Object: presence, public room list, quick-play matchmaking and capacity limits.
   One instance ("main") serves everyone, which is plenty for a few dozen players. */
import { json, fail, roomCode } from './util.js';

const MAX_ROOMS = 40, MAX_SOCKETS = 150, PER_IP = 10, DAILY_GAMES = 1500, STALE = 6 * 36e5;
const today = () => new Date().toISOString().slice(0, 10);

export class Lobby {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.rooms = {}; this.day = { d: today(), n: 0 };
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.rooms = (await ctx.storage.get('rooms')) || {};
      this.day = (await ctx.storage.get('day')) || this.day;
    });
  }
  socks() { return this.ctx.getWebSockets(); }
  users() { return new Set(this.socks().map(w => w.deserializeAttachment()?.uid)); }
  count() { if (this.day.d !== today()) this.day = { d: today(), n: 0 }; return this.day.n; }
  persist() { return Promise.all([this.ctx.storage.put('rooms', this.rooms), this.ctx.storage.put('day', this.day)]); }
  async dirty() { if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 1500); }

  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/count') return json({ online: this.users().size });
    if (u.pathname === '/create') return this.create(await req.json());
    if (u.pathname === '/update') return this.update(await req.json());
    if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const p = JSON.parse(decodeURIComponent(req.headers.get('x-peer'))), ip = req.headers.get('x-ip');
    const all = this.socks();
    if (all.length >= MAX_SOCKETS) return new Response('Servers are busy', { status: 503 });
    if (all.filter(w => w.deserializeAttachment()?.ip === ip).length >= PER_IP) return new Response('Too many connections', { status: 429 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ ...p, ip, q: null });
    await this.dirty();
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'hex' } });
  }

  /* A player asked the Worker for a new room. One open room per host; capacity limits protect the free plan. */
  async create(b) {
    const ex = Object.values(this.rooms).find(r => r.uid === b.host.uid);
    if (ex) return json({ code: ex.code, existing: true });
    if (Object.keys(this.rooms).length >= MAX_ROOMS || this.count() >= DAILY_GAMES)
      return json({ error: 'busy', message: 'Servers are busy right now. Try again soon, or play offline.' }, 503);
    const code = roomCode();
    this.rooms[code] = { code, uid: b.host.uid, host: b.host.name, public: +b.public, phase: 'lobby', n: b.s.n, tm: b.s.tm, swp: b.s.swp, rk: +b.rk, players: 1, spec: 0, ts: Date.now() };
    await this.persist(); await this.dirty();
    return json({ code });
  }
  /* Rooms report their state here when something changes. */
  async update(s) {
    if (s.closed) delete this.rooms[s.code];
    else this.rooms[s.code] = { ...this.rooms[s.code], ...s, ts: Date.now() };
    if (s.started) { this.count(); this.day.n++; }
    await this.persist(); await this.dirty();
    return json({ ok: true });
  }

  view() {
    const rooms = Object.values(this.rooms).filter(r => r.public && r.phase === 'lobby' && r.players < 2).sort((a, b) => b.ts - a.ts).slice(0, 30)
      .map(r => ({ code: r.code, host: r.host, n: r.n, tm: r.tm, swp: r.swp, rk: r.rk, players: r.players }));
    return { t: 'lobby', online: this.users().size, rooms, queued: this.socks().filter(w => w.deserializeAttachment()?.q).length };
  }
  broadcast() { const m = JSON.stringify(this.view()); for (const w of this.socks()) { try { w.send(m); } catch { } } }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 500) return;
    const a = ws.deserializeAttachment(); let m; try { m = JSON.parse(raw); } catch { return; }
    const now = Date.now(); a.rl = (a.rl || []).filter(t => now - t < 5000); if (a.rl.length >= 10) return ws.close(4429, 'rate'); a.rl.push(now);
    if (m.t === 'quick') { a.q = { rk: a.kind === 'google' && m.rk ? 1 : 0, ts: now }; ws.send(JSON.stringify({ t: 'queued' })); }
    else if (m.t === 'cancel') { a.q = null; ws.send(JSON.stringify({ t: 'queued', off: 1 })); }
    else if (m.t === 'list') ws.send(JSON.stringify(this.view()));
    ws.serializeAttachment(a); this.dirty();
  }
  webSocketClose(ws) { try { ws.close(); } catch { } this.dirty(); }
  webSocketError() { this.dirty(); }

  /* Every 1.5 s while something changes: refresh listings, match waiting players, drop stale rooms. */
  async alarm() {
    const now = Date.now();
    for (const c of Object.keys(this.rooms)) if (now - this.rooms[c].ts > STALE) delete this.rooms[c];
    const q = this.socks().map(w => ({ w, a: w.deserializeAttachment() })).filter(x => x.a.q).sort((x, y) => x.a.q.ts - y.a.q.ts), used = new Set();
    for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length && !used.has(i); j++) {
      if (used.has(j)) continue;
      const A = q[i], B = q[j], wait = (now - Math.min(A.a.q.ts, B.a.q.ts)) / 1000;
      if (A.a.q.rk !== B.a.q.rk || A.a.uid === B.a.uid || Math.abs(A.a.rating - B.a.rating) > Math.min(800, 100 + 30 * wait)) continue;
      used.add(i); used.add(j);
      const code = roomCode(), rk = A.a.q.rk;
      const strip = a => ({ uid: a.uid, name: a.name, av: a.av, rating: a.rating, kind: a.kind });
      await this.env.ROOM.get(this.env.ROOM.idFromName(code)).fetch('https://room/init', { method: 'POST', body: JSON.stringify({ code, host: strip(A.a), guest: strip(B.a), public: 0, rk, auto: 1, s: { n: 11, tm: 30, swp: 1 } }) });
      this.rooms[code] = { code, uid: A.a.uid, host: A.a.name, public: 0, phase: 'lobby', n: 11, tm: 30, swp: 1, rk, players: 2, spec: 0, ts: now };
      for (const x of [A, B]) { x.a.q = null; x.w.serializeAttachment(x.a); try { x.w.send(JSON.stringify({ t: 'matched', code })); } catch { } }
    }
    await this.persist(); this.broadcast();
    if (this.socks().some(w => w.deserializeAttachment()?.q)) await this.ctx.storage.setAlarm(Date.now() + 2000);
  }
}
