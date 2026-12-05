/* WebSocket with heartbeat, stale-connection detection and automatic reconnect (exponential back-off).
   The session token travels in the Sec-WebSocket-Protocol header.

   Ending on purpose: the server sends {t:'bye',code,reason} and closes with a 4000+ code (4401 sign in again,
   4403 not allowed, 4404 no such room, 4409 full, 4410 opponent did not join, 4429 too many, 4503 busy). That is final,
   so there is no retry. Anything else (network drop, sleeping phone) is retried quietly. If a connection can never be
   opened, `fail` is called after maxFail tries (a few more once it has worked at least once). */
class Sock {
  constructor(path, on, maxFail = 5) {
    Object.assign(this, { path, on, maxFail, fails: 0, n: 0, dead: false, everOpen: false, rx: 0, status: 'connecting' });
    this.open();
  }
  set(st) { if (this.status !== st) { this.status = st; this.on.status && this.on.status(st); } }
  open() {
    if (this.dead) return;
    clearTimeout(this.t);
    let ws, up = false;
    try { ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + this.path, ['hex', 't.' + API.token]); }
    catch (e) { console.error('WebSocket could not start', e); return this.lost(false, 0, ''); }
    this.set('connecting');
    ws.onopen = () => {
      if (ws !== this.ws) return;
      up = this.everOpen = true; this.fails = 0; this.n = 0; this.rx = Date.now(); this.beat(); this.set('open');
    };
    ws.onmessage = e => {
      if (ws !== this.ws) return;
      this.rx = Date.now(); if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'bye') return this.end(m.code, m.reason);
      try { this.on.msg(m); } catch (err) { console.error('Handler error for', m && m.t, err); }
    };
    ws.onclose = e => { if (ws === this.ws) this.lost(up, e.code, e.reason); };
  }
  end(code, reason) {
    if (this.dead) return;
    this.dead = true; clearInterval(this.hb); clearTimeout(this.t); this.set('closed');
    try { this.ws.close(); } catch { }
    this.on.close && this.on.close(code, reason);
  }
  lost(up, code, reason) {
    clearInterval(this.hb);
    if (this.dead) return;
    if (code >= 4000) return this.end(code, reason);
    if (!up) this.fails++;
    if (this.fails >= (this.everOpen ? this.maxFail + 3 : this.maxFail)) {
      this.dead = true; this.set('failed'); return this.on.fail && this.on.fail();
    }
    this.set('retry');
    this.t = setTimeout(() => this.open(), Math.min(15000, 1000 * 2 ** this.n++) + Math.random() * 500);
  }
  /* Phones can drop a connection without telling the page. If nothing arrived for a long time, start over. */
  beat() {
    clearInterval(this.hb);
    this.hb = setInterval(() => {
      const ws = this.ws; if (!ws || ws.readyState !== 1) return;
      if (Date.now() - this.rx > 50000) { ws.onclose = null; try { ws.close(); } catch { } return this.lost(true, 1006, 'stale'); }
      try { ws.send('ping'); } catch { }
    }, 20000);
  }
  /* The page came back to the foreground or the network returned: make sure the connection is really alive. */
  poke() {
    if (this.dead) return;
    const ws = this.ws;
    if (ws && ws.readyState === 0) return;
    if (ws && ws.readyState === 1 && Date.now() - this.rx < 30000) { try { ws.send('ping'); } catch { } return; }
    if (ws) { ws.onclose = null; try { ws.close(); } catch { } }
    clearTimeout(this.t); this.n = 0; this.open();
  }
  send(o) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(o)); return true; } return false; }
  close() { this.dead = true; clearTimeout(this.t); clearInterval(this.hb); try { this.ws.close(1000); } catch { } }
}
