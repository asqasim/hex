/* WebSocket with heartbeat and automatic reconnect (exponential back-off). The session token travels in the
   Sec-WebSocket-Protocol header. Close codes 4000+ come from the server and are final (no retry). */
class Sock {
  constructor(path, on, maxFail = 5) { this.path = path; this.on = on; this.maxFail = maxFail; this.fails = 0; this.n = 0; this.dead = false; this.opened = false; this.open(); }
  open() {
    if (this.dead) return;
    const ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + this.path, ['hex', 't.' + API.token]);
    ws.onopen = () => { this.opened = true; this.n = 0; this.fails = 0; clearInterval(this.hb); this.hb = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000); this.on.open && this.on.open(); };
    ws.onmessage = e => { if (e.data === 'pong') return; try { this.on.msg(JSON.parse(e.data)); } catch { } };
    ws.onclose = e => {
      clearInterval(this.hb);
      if (this.dead) return;
      if (e.code >= 4000) { this.dead = true; return this.on.close && this.on.close(e.code); }
      if (!this.opened && ++this.fails >= this.maxFail) { this.dead = true; return this.on.fail && this.on.fail(); }
      this.t = setTimeout(() => this.open(), Math.min(15000, 1000 * 2 ** this.n++) + Math.random() * 500);
    };
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  close() { this.dead = true; clearTimeout(this.t); clearInterval(this.hb); try { this.ws.close(1000); } catch { } }
}
