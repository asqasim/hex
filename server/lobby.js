/* Lobby Durable Object: presence, the public room list and capacity limits.
   One instance ("main") serves everyone, which is plenty for a few hundred players.

   The lobby is only a directory. A room's own object is the source of truth: a listing here can be stale for a
   moment, so joining always goes to the room itself and createRoom (api.js) revives a room whose listing outlived it. */
import { json, roomCode, rnd, reject, bye } from './util.js';
import { VSock, pollTtl } from './vsock.js';

const MAX_ROOMS = 60, MAX_SOCKETS = 300, PER_IP = 40, DAILY_GAMES = 3000, STALE = 2 * 36e5;
const today = () => new Date().toISOString().slice(0, 10);

export class Lobby {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.rooms = {}; this.day = { d: today(), n: 0 };
    this.v = new Map();   // players connected over HTTP polling instead of a WebSocket
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.rooms = (await ctx.storage.get('rooms')) || {};
      this.day = (await ctx.storage.get('day')) || this.day;
    });
  }
  socks() { return [...this.ctx.getWebSockets(), ...this.v.values()].filter(w => w.readyState <= 1); }
  att(w) { try { return w.deserializeAttachment() || {}; } catch { return {}; } }
  users() { return new Set(this.socks().map(w => this.att(w).uid).filter(Boolean)); }
  count() { if (this.day.d !== today()) this.day = { d: today(), n: 0 }; return this.day.n; }
  persist() { return Promise.all([this.ctx.storage.put('rooms', this.rooms), this.ctx.storage.put('day', this.day)]); }
  /* Make sure an alarm runs soon, even if a slower housekeeping alarm is already set. */
  async dirty() { const t = await this.ctx.storage.getAlarm(), soon = Date.now() + 1500; if (!t || t > soon) await this.ctx.storage.setAlarm(soon); }
  tell(w, o) { try { w.send(JSON.stringify(o)); } catch { } }

  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/count') return json({ online: this.users().size });
    if (u.pathname === '/create') return this.create(await req.json());
    if (u.pathname === '/update') return this.update(await req.json());
    if (u.pathname === '/poll') return this.poll(req);
    if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const p = JSON.parse(decodeURIComponent(req.headers.get('x-peer'))), ip = req.headers.get('x-ip');
    const all = this.socks();
    if (all.length >= MAX_SOCKETS) return reject(4503, 'Servers are busy');
    if (all.filter(w => this.att(w).ip === ip).length >= PER_IP) return reject(4429, 'Too many connections');
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ ...p, ip, q: null });
    this.tell(server, this.view());
    await this.dirty();
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'hex' } });
  }

  /* HTTP polling fallback for players whose network blocks WebSockets (see vsock.js). */
  async poll(req) {
    const p = JSON.parse(decodeURIComponent(req.headers.get('x-peer'))), ip = req.headers.get('x-ip'), b = await req.json().catch(() => ({}));
    let vs = b.sid ? this.v.get(String(b.sid)) : null;
    if (b.sid && (!vs || vs.att.uid !== p.uid)) return json({ reset: 1, msgs: [] });
    if (!vs) {
      const all = this.socks();
      if (all.length >= MAX_SOCKETS) return json({ msgs: [], closed: { code: 4503, reason: 'Servers are busy' } });
      if (all.filter(w => this.att(w).ip === ip).length >= PER_IP) return json({ msgs: [], closed: { code: 4429, reason: 'Too many connections' } });
      vs = new VSock({ ...p, ip, q: null }); this.v.set(vs.sid, vs);
      this.tell(vs, this.view()); await this.dirty();
    }
    if (b.close) { this.v.delete(vs.sid); vs.readyState = 3; await this.dirty(); return json({ ok: 1, msgs: [] }); }
    if (Array.isArray(b.msgs)) for (const m of b.msgs.slice(0, 10)) this.webSocketMessage(vs, JSON.stringify(m));
    const out = await vs.take(+b.ack || 0, Math.max(0, Math.min(+b.wait || 0, 20)));
    if (out.closed) { this.v.delete(vs.sid); await this.dirty(); }
    return json(out);
  }
  sweepV() { const now = Date.now(), ttl = pollTtl(this.env); for (const vs of [...this.v.values()]) if (now - vs.last > ttl) { this.v.delete(vs.sid); vs.readyState = 3; } }

  /* A code that no open room uses (checked against every room, public or private). */
  freshCode() { let c; do c = roomCode(); while (this.rooms[c]); return c; }
  /* A player asked for a new room. One open room per host; capacity limits protect the free plan. */
  async create(b) {
    const ex = Object.values(this.rooms).find(r => r.uid === b.host.uid);
    if (ex) return json({ code: ex.code, existing: true });
    if (Object.keys(this.rooms).length >= MAX_ROOMS || this.count() >= DAILY_GAMES)
      return json({ error: 'busy', message: 'Servers are busy right now. Try again soon, or play offline.' }, 503);
    const code = this.freshCode(), lid = rnd(8);
    this.rooms[code] = { code, lid, uid: b.host.uid, host: b.host.name, hcc: b.host.cc || '', public: +b.public, phase: 'lobby', n: b.s.n, tm: b.s.tm, swp: b.s.swp, rk: +b.rk, players: 1, spec: 0, ts: Date.now() };
    await this.persist(); await this.dirty();
    return json({ code });
  }
  /* Rooms report their state here when something changes. Updates for unknown rooms are ignored so a late message
     from a room that just closed can never bring a listing back. */
  async update(s) {
    if (s.closed) delete this.rooms[s.code];
    else if (this.rooms[s.code]) this.rooms[s.code] = { ...this.rooms[s.code], ...s, ts: Date.now() };
    if (s.started) { this.count(); this.day.n++; }
    await this.persist(); await this.dirty();
    return json({ ok: true });
  }

  /* Every public room, waiting ones first (newest first), then games in progress that can be watched. */
  view() {
    /* Public and private rooms are both listed. A private room is listed without its code: the row only carries an opaque
       id, so joining it takes the 6-character code from the host. */
    const rooms = Object.values(this.rooms).filter(r => r.lid && !(r.phase === 'lobby' && r.away))     // a waiting room whose host has dropped is hidden until they return
      .sort((a, b) => (a.phase === 'lobby' && a.players < 2 ? 0 : 1) - (b.phase === 'lobby' && b.players < 2 ? 0 : 1) || b.ts - a.ts).slice(0, 40)
      .map(r => ({ id: r.lid, ...(r.public ? { code: r.code } : { priv: 1 }), host: r.host, hcc: r.hcc || '', n: r.n, tm: r.tm, swp: r.swp, rk: r.rk, players: r.players, phase: r.phase, spec: r.spec || 0 }));
    return { t: 'lobby', online: this.users().size, rooms };
  }
  broadcast() { const m = JSON.stringify(this.view()); for (const w of this.socks()) { try { w.send(m); } catch { } } }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 500) return;
    const a = this.att(ws); let m; try { m = JSON.parse(raw); } catch { return; }
    const now = Date.now(); a.rl = (a.rl || []).filter(t => now - t < 5000); if (a.rl.length >= 10) return bye(ws, 4429, 'Too many requests'); a.rl.push(now);
    if (m.t === 'list') this.tell(ws, this.view());
    ws.serializeAttachment(a); this.dirty();
  }
  webSocketClose(ws) { try { ws.close(); } catch { } this.dirty(); }
  webSocketError() { this.dirty(); }

  /* Runs while something is changing: refresh listings, drop stale rooms and polling players who left. */
  async alarm() {
    const now = Date.now();
    this.sweepV();
    for (const c of Object.keys(this.rooms)) if (now - this.rooms[c].ts > STALE) delete this.rooms[c];
    await this.persist(); this.broadcast();
    if (this.v.size) await this.ctx.storage.setAlarm(Date.now() + 15e3);     // keep checking that polling players are still there
    else if (this.socks().length || Object.keys(this.rooms).length) await this.ctx.storage.setAlarm(Date.now() + 10 * 60e3);
  }
}
