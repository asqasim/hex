/* Game connections. Sock opens a WebSocket (heartbeat, stale-connection detection, automatic reconnect with back-off).
   If WebSockets cannot be opened at all (some networks, proxies and security software block them), Sock switches by
   itself to Poller, which carries the same messages over ordinary HTTPS requests (long-polling). The rest of the game
   cannot tell the difference: both offer send(), close(), poke() and the same callbacks.

   Ending on purpose: the server sends {t:'bye',code,reason} (and closes with a 4000+ code): 4401 sign in again,
   4403 not allowed, 4404 no such room, 4409 full, 4410 opponent did not join, 4429 too many, 4503 busy.
   That is final, so there is no retry. Anything else (network drop, sleeping phone) is retried quietly. If a connection
   can never be established, `fail` is called after maxFail tries (a few more once it has worked at least once). */
const CONNECT_MS = 5000;      // a WebSocket that is not open after this long counts as a failed attempt

class Sock {
  constructor(path, on, maxFail = 5) {
    Object.assign(this, { path, on, maxFail, fails: 0, n: 0, dead: false, everOpen: false, rx: 0, status: 'connecting', p: null });
    if (Sock.wsOk === false) this.usePoll(); else this.open();
  }
  set(st) { if (this.status !== st) { this.status = st; this.on.status && this.on.status(st); } }
  usePoll() { clearTimeout(this.t); clearInterval(this.hb); if (this.ws) { this.ws.onclose = null; try { this.ws.close(); } catch { } } this.p = new Poller(this.path, this.on, this.maxFail); }
  open() {
    if (this.dead) return;
    clearTimeout(this.t);
    let ws, up = false;
    try { ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + this.path, ['hex', 't.' + API.token]); }
    catch (e) { console.error('WebSocket could not start', e); return this.lost(false, 0, ''); }
    this.set('connecting');
    const ct = setTimeout(() => { if (!up && ws === this.ws) { ws.onclose = null; try { ws.close(); } catch { } this.lost(false, 0, 'timeout'); } }, CONNECT_MS);
    ws.onopen = () => {
      if (ws !== this.ws) return;
      clearTimeout(ct); up = this.everOpen = true; this.fails = 0; this.n = 0; this.rx = Date.now(); this.beat(); this.set('open');
      Sock.wsOk = true; try { sessionStorage.removeItem('hexPoll'); } catch { }
    };
    ws.onmessage = e => {
      if (ws !== this.ws) return;
      this.rx = Date.now(); if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'bye') return this.end(m.code, m.reason);
      try { this.on.msg(m); } catch (err) { console.error('Handler error for', m && m.t, err); }
    };
    ws.onclose = e => { clearTimeout(ct); if (ws === this.ws) this.lost(up, e.code, e.reason); };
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
    /* Never managed to open a WebSocket on this page: after two failures use plain HTTPS instead. */
    if (!this.everOpen && Sock.wsOk !== true && (this.fails >= 2 || Sock.wsOk === false)) {
      Sock.wsOk = false; try { sessionStorage.setItem('hexPoll', Date.now()); } catch { }
      return this.usePoll();
    }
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
    if (this.p) return this.p.poke();
    if (this.dead) return;
    const ws = this.ws;
    if (ws && ws.readyState === 0) return;
    if (ws && ws.readyState === 1 && Date.now() - this.rx < 30000) { try { ws.send('ping'); } catch { } return; }
    if (ws) { ws.onclose = null; try { ws.close(); } catch { } }
    clearTimeout(this.t); this.n = 0; this.open();
  }
  send(o) { if (this.p) return this.p.send(o); if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(o)); return true; } return false; }
  close() { if (this.p) return this.p.close(); this.dead = true; clearTimeout(this.t); clearInterval(this.hb); try { this.ws.close(1000); } catch { } }
}
/* null = not tried yet on this page, true = a WebSocket worked, false = blocked here (use HTTP). A recent "blocked"
   result is remembered for this browser tab so reloading the page does not wait for the failures again. */
Sock.wsOk = (() => { try { const t = +sessionStorage.getItem('hexPoll'); return t && Date.now() - t < 30 * 60e3 ? false : null; } catch { return null; } })();

/* The same connection over HTTPS long-polling. One request waits for news (the server answers within 20 s at the
   latest); messages the player sends travel in short separate requests, kept in order. Every server message has a
   number and the next request acknowledges it, so a lost response only means the messages come again (and are skipped). */
class Poller {
  constructor(path, on, maxFail) {
    Object.assign(this, { url: '/rt' + path.slice(3), on, maxFail, sid: '', ack: 0, fails: 0, n: 0, dead: false, everOpen: false, status: 'connecting', chain: Promise.resolve(), ctl: null, wake: null });
    this.loop();
  }
  set(st) { if (this.status !== st) { this.status = st; this.on.status && this.on.status(st); } }
  async post(body, signal) {
    const r = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + API.token }, body: JSON.stringify(body), signal, keepalive: !!body.close });
    if (!r.ok) { const e = new Error('http ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  /* Handles one server answer. Returns true if the connection was ended by the server. */
  handle(j) {
    if (this.dead) return true;
    if (j.reset) { this.sid = ''; this.ack = 0; return false; }
    if (j.sid) this.sid = j.sid;
    if (j.sid || j.closed) { this.fails = 0; this.n = 0; this.everOpen = true; this.set('open'); }
    for (const x of j.msgs || []) {
      if (x.n <= this.ack) continue;
      this.ack = x.n;
      if (x.m.t === 'bye') { this.end(x.m.code, x.m.reason); return true; }
      try { this.on.msg(x.m); } catch (err) { console.error('Handler error for', x.m && x.m.t, err); }
    }
    if (j.closed) { this.end(j.closed.code, j.closed.reason); return true; }
    return false;
  }
  async loop() {
    while (!this.dead) {
      try {
        this.ctl = new AbortController();
        const j = await this.post({ sid: this.sid, ack: this.ack, wait: this.sid ? 20 : 0 }, this.ctl.signal);
        if (this.handle(j)) return;
      } catch (e) {
        if (this.dead) return;
        if (++this.fails >= (this.everOpen ? this.maxFail + 3 : this.maxFail)) { this.dead = true; this.set('failed'); return this.on.fail && this.on.fail(); }
        this.set('retry');
        await new Promise(res => { this.wake = res; setTimeout(res, Math.min(10000, 1000 * 2 ** this.n++)); });
      }
    }
  }
  end(code, reason) {
    if (this.dead && this.ended) return;
    this.dead = true; this.ended = true; try { this.ctl && this.ctl.abort(); } catch { }
    this.set('closed'); this.on.close && this.on.close(code, reason);
  }
  send(o) {
    if (this.dead || this.status !== 'open' || !this.sid) return false;
    const sid = this.sid;
    this.chain = this.chain.then(() => this.post({ sid, ack: this.ack, msgs: [o], wait: 0 })).then(j => { if (j && !this.dead) this.handle(j); }).catch(() => { });
    return true;
  }
  poke() { if (this.wake) { const w = this.wake; this.wake = null; this.n = 0; w(); } }
  close() {
    if (this.dead) return;
    this.dead = true; const sid = this.sid; try { this.ctl && this.ctl.abort(); } catch { }
    if (sid) this.chain = this.chain.then(() => this.post({ sid, close: 1 })).catch(() => { });   // after any pending messages such as "leave"
  }
}
