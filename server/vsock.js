/* A "virtual socket" for players whose network blocks WebSockets. It looks like a WebSocket to the Room and Lobby
   code (send, close, readyState, attachments), so all game logic is shared. Instead of a live connection it keeps a
   small queue that the player's browser empties with ordinary HTTPS long-polling (see poll() in room.js / lobby.js).
   Messages carry a sequence number; the browser acknowledges what it has seen, so nothing is lost if a response is. */
import { rnd, ms } from './util.js';

export const POLL_TTL = 35e3;      // a player who has not polled for this long is treated as disconnected
export const POLL_WAIT = 20;       // seconds a poll waits for news before answering empty
const QMAX = 200;

export class VSock {
  constructor(att) { this.sid = rnd(20); this.att = att; this.q = []; this.seq = 0; this.waiter = null; this.timer = 0; this.readyState = 1; this.closed = null; this.last = Date.now(); }
  /* Attachments are copied, like on a real WebSocket. */
  serializeAttachment(a) { this.att = JSON.parse(JSON.stringify(a)); }
  deserializeAttachment() { return JSON.parse(JSON.stringify(this.att)); }
  send(s) {
    if (this.readyState !== 1) throw new Error('closed');
    let t; try { t = JSON.parse(s).t; } catch { }
    /* Only the newest snapshot of the room or lobby matters. */
    if ((t === 'state' || t === 'lobby') && this.q.length && this.q[this.q.length - 1].t === t) this.q.pop();
    this.q.push({ n: ++this.seq, t, m: s });
    if (this.q.length > QMAX) this.q.splice(0, this.q.length - QMAX);
    this.wake();
  }
  close(code, reason) { if (this.readyState !== 1) return; this.readyState = 2; this.closed = { code, reason }; this.wake(); }
  wake() { if (this.waiter) { const w = this.waiter; this.waiter = null; clearTimeout(this.timer); w(); } }
  /* One poll: drop what the browser has seen, wait for news (up to `wait` seconds), return everything new. */
  async take(ack, wait) {
    this.last = Date.now();
    if (ack) this.q = this.q.filter(x => x.n > ack);
    if (!this.q.length && this.readyState === 1 && wait > 0) {
      this.wake();
      await new Promise(res => { this.waiter = res; this.timer = setTimeout(() => { this.waiter = null; res(); }, Math.min(wait, POLL_WAIT) * 1000); });
    }
    this.last = Date.now();
    return { sid: this.sid, msgs: this.q.map(x => ({ n: x.n, m: JSON.parse(x.m) })), closed: this.readyState >= 2 ? this.closed || { code: 1006, reason: 'closed' } : null };
  }
}
export const pollTtl = env => ms(env.POLL_TTL_MS, POLL_TTL);
