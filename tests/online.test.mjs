/* End-to-end test of the online game server. Starts its own `wrangler dev` with a fresh database, then plays real
   games over real WebSockets. Run with:  node tests/online.test.mjs   (needs Node 22+ and `npm install`) */
import { spawn, execSync } from 'node:child_process';
import { rmSync, mkdirSync } from 'node:fs';

const PORT = 8799, B = `http://localhost:${PORT}`, WS = `ws://localhost:${PORT}`, STATE = '/tmp/hex-test-state';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0; const failures = [];

/* ---------- start the server ---------- */
rmSync(STATE, { recursive: true, force: true }); mkdirSync(STATE, { recursive: true });
execSync(`npx wrangler d1 migrations apply hex --local --persist-to ${STATE}`, { stdio: 'ignore' });
const dev = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--persist-to', STATE,
  '--var', 'DISABLE_LIMITS:1', '--var', 'GRACE_MS:2500', '--var', 'JOIN_WAIT_MS:4000', '--var', 'QUEUE_MS:7000', '--var', 'POLL_TTL_MS:3000', '--var', 'CLOCK_MS_PER_SEC:100', '--var', 'COUNTDOWN_MS:1'], { stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; dev.stdout.on('data', d => log += d); dev.stderr.on('data', d => log += d);
const stop = () => { try { dev.kill('SIGTERM'); execSync('pkill -x workerd || true'); } catch { } };
process.on('exit', stop);
for (let i = 0; i < 60; i++) { try { if ((await fetch(B + '/api/config')).ok) break; } catch { } await sleep(500); }

/* ---------- helpers ---------- */
async function http(method, path, body, token) {
  const r = await fetch(B + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); return { status: r.status, ...j };
}
async function until(fn, ms = 4000, what = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(20); }
  throw new Error('timed out waiting for ' + what);
}
class Player {
  static async make(name) { const p = new Player(name); const g = await http('POST', '/api/guest', {}); p.token = g.token; p.id = g.user.id; return p; }
  constructor(name) { this.name = name; this.socks = []; }
  open(path, token = this.token) {
    const c = { msgs: [], state: null, closed: null, open: false };
    const ws = c.ws = new WebSocket(WS + path, token === null ? ['hex'] : ['hex', 't.' + token]);
    ws.onopen = () => { c.open = true; };
    ws.onmessage = e => { if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { m = { t: 'text', text: e.data }; } c.msgs.push(m); if (m.t === 'state') c.state = m; if (m.t === 'bye') c.closed = { code: m.code, reason: m.reason }; };
    ws.onclose = e => { c.closed = { code: e.code, reason: e.reason }; };
    c.send = o => ws.send(JSON.stringify(o));
    c.close = () => ws.close(1000);
    c.drop = () => ws.close(3000);
    c.room = () => c.state && c.state.room; c.you = () => c.state && c.state.you;
    this.socks.push(c); return c;
  }
  async create(s = { n: 7, tm: 0, swp: 0 }, pub = 0) { return http('POST', '/api/rooms', { public: pub, s }, this.token); }
  async join(code) { const c = this.open('/ws/room/' + code); await until(() => c.state || c.closed, 4000, this.name + ' joins ' + code); return c; }
  closeAll() { this.socks.forEach(c => { try { c.ws ? c.ws.close() : c.stop(); } catch { } }); }
  openPoll(path) { const c = new PollSock(this.token, path); this.socks.push(c); return c; }
  async joinPoll(code) { const c = this.openPoll('/ws/room/' + code); await until(() => c.state || c.closed, 5000, this.name + ' polls into ' + code); return c; }
}
/* The browser's HTTP fallback (js/net/socket.js Poller), written again here so the server is tested on its own. */
class PollSock {
  constructor(token, path) { Object.assign(this, { token, url: B + '/rt' + path.slice(3), sid: '', ack: 0, msgs: [], state: null, closed: null, dead: false, open: false }); this.run(); }
  post(body) { return fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json', ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) }, body: JSON.stringify(body) }).then(r => r.json()); }
  handle(j) {
    if (this.dead) return;
    if (j.reset) { this.sid = ''; this.ack = 0; this.reset = true; return; }
    if (j.sid) { this.sid = j.sid; this.open = true; }
    for (const x of j.msgs || []) { if (x.n <= this.ack) continue; this.ack = x.n; this.msgs.push(x.m); if (x.m.t === 'state') this.state = x.m; if (x.m.t === 'bye') this.closed = { code: x.m.code, reason: x.m.reason }; }
    if (j.closed) this.closed = j.closed;
  }
  async run() { while (!this.dead && !this.closed) { try { this.handle(await this.post({ sid: this.sid, ack: this.ack, wait: this.sid ? 20 : 0 })); } catch { await sleep(100); } } }
  send(o) { return this.post({ sid: this.sid, ack: this.ack, msgs: [o], wait: 0 }).then(j => this.handle(j)); }
  room() { return this.state && this.state.room; } you() { return this.state && this.state.you; }
  stop() { this.dead = true; }                       // vanish without saying goodbye
  async leave() { this.dead = true; await this.post({ sid: this.sid, close: 1 }); }
}
async function test(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  const t0 = Date.now();
  try { await fn(); passed++; console.log(`  ✓ ${name} (${Date.now() - t0} ms)`); }
  catch (e) { failed++; failures.push(name); console.log(`  ✗ ${name}\n      ${e.message}`); }
}
const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
/* Red wins on a 7x7 board down column 0 while blue plays column 1: cell = row*7+col */
const RED = [0, 7, 14, 21, 28, 35, 42], BLUE = [1, 8, 15, 22, 29, 36];
async function playOut(red, blue) {   // red/blue are the sockets that currently hold those colours
  for (let k = 0; k < 7; k++) {
    red.send({ t: 'move', i: RED[k] }); await until(() => red.room().g && red.room().g.mv.length === 2 * k + 1, 3000, 'red move ' + k);
    if (k < 6) { blue.send({ t: 'move', i: BLUE[k] }); await until(() => blue.room().g.mv.length === 2 * k + 2, 3000, 'blue move ' + k); }
  }
}

console.log('\nOnline server tests\n');

await test('health endpoint reports database, lobby and room', async () => {
  const h = await http('GET', '/api/health'); eq(h.ok, true, 'ok');
  for (const k of ['database', 'lobby', 'room']) eq(h.checks[k].ok, true, k);
});

await test('echo socket works without signing in', async () => {
  const c = new Player('x').open('/ws/ping', null);
  await until(() => c.msgs.length || c.closed, 3000, 'hello'); c.ws.close();
});

await test('refusals arrive as readable close codes', async () => {
  const p = await Player.make('p');
  const bad = p.open('/ws/lobby', 'not-a-token'); await until(() => bad.closed, 3000, 'bad token'); eq(bad.closed.code, 4401, 'bad token code');
  const none = p.open('/ws/lobby', null); await until(() => none.closed, 3000, 'no token'); eq(none.closed.code, 4401, 'no token code');
  const nr = p.open('/ws/room/AAAAAA'); await until(() => nr.closed, 3000, 'no room'); eq(nr.closed.code, 4404, 'missing room code');
  const bc = p.open('/ws/room/garbage'); await until(() => bc.closed, 3000, 'bad code'); eq(bc.closed.code, 4404, 'bad code');
});

await test('create room requires sign-in and returns a joinable code', async () => {
  eq((await http('POST', '/api/rooms', { public: 0, s: {} })).status, 401, 'anonymous create');
  const a = await Player.make('A'); const r = await a.create(); eq(r.status, 200, 'status');
  if (!/^[A-Z0-9]{6}$/.test(r.code)) throw new Error('bad code ' + r.code);
  const ca = await a.join(r.code); eq(ca.you().seat, 0, 'host seat'); eq(ca.room().phase, 'lobby', 'phase'); a.closeAll();
});

await test('asking for a room twice returns the same live room', async () => {
  const a = await Player.make('A'); const r1 = await a.create(); const r2 = await a.create();
  eq(r2.code, r1.code, 'same code'); eq(r2.existing, true, 'existing flag');
  const c = await a.join(r2.code); eq(c.room().code, r1.code, 'joinable'); a.closeAll();
});

await test('full private game: join, ready, start, play, win, rematch with sides swapped', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B');
  const { code } = await A.create({ n: 7, tm: 0, swp: 0 });
  const a = await A.join(code), b = await Bp.join(code);
  eq(b.you().seat, 1, 'guest seat'); await until(() => a.room().seats[1] && a.room().seats[1].online, 3000, 'host sees guest');
  a.send({ t: 'start' }); await sleep(150); eq(a.room().phase, 'lobby', 'cannot start before ready');
  b.send({ t: 'ready', v: true }); await until(() => a.room().seats[1].ready, 3000, 'ready');
  a.send({ t: 'start' }); await until(() => a.room().phase === 'play' && b.room().phase === 'play', 3000, 'play phase');
  eq(a.you().color, 1, 'host is red'); eq(b.you().color, 2, 'guest is blue');
  b.send({ t: 'move', i: 40 }); await sleep(150); eq(a.room().g.mv.length, 0, 'blue cannot open');
  await sleep(150); a.send({ t: 'move', i: 0 }); await until(() => b.room().g.mv.length === 1, 2000, 'first move');
  a.send({ t: 'move', i: 5 }); await sleep(150); eq(b.room().g.mv.length, 1, 'red cannot move twice');
  b.send({ t: 'move', i: 0 }); await sleep(150); eq(a.room().g.mv.length, 1, 'occupied cell refused');
  await sleep(160); b.send({ t: 'move', i: BLUE[0] }); await until(() => a.room().g.mv.length === 2, 2000, 'blue reply');
  for (let k = 1; k < 7; k++) {
    await sleep(160); a.send({ t: 'move', i: RED[k] }); await until(() => b.room().g.mv.length === 2 * k + 1, 2000, 'red ' + k);
    if (k < 6) { await sleep(160); b.send({ t: 'move', i: BLUE[k] }); await until(() => a.room().g.mv.length === 2 * k + 2, 2000, 'blue ' + k); }
  }
  await until(() => a.room().g.over === 1 && b.room().g.over === 1, 3000, 'game over');
  eq(a.room().g.why, 'win', 'why'); eq(a.room().g.path.length >= 7, true, 'win path'); eq(a.room().sess.w[0], 1, 'session score');
  a.send({ t: 'rematch' }); await sleep(150); eq(a.room().phase, 'over', 'waits for opponent');
  b.send({ t: 'rematch' }); await until(() => a.room().phase === 'play' && a.room().gn === 2, 3000, 'rematch starts');
  eq(a.room().flip, 1, 'sides swapped'); eq(a.you().color, 2, 'host is now blue'); eq(b.you().color, 1, 'guest is now red');
  A.closeAll(); Bp.closeAll();
});

await test('swap rule hands the first move over', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B');
  const { code } = await A.create({ n: 7, tm: 0, swp: 1 });
  const a = await A.join(code), b = await Bp.join(code);
  b.send({ t: 'ready', v: true }); await until(() => a.room().seats[1].ready, 2000, 'ready'); a.send({ t: 'start' });
  await until(() => a.room().phase === 'play', 2000, 'play');
  a.send({ t: 'move', i: 3 }); await until(() => b.room().g.mv.length === 1, 2000, 'open');
  a.send({ t: 'swap' }); await sleep(150); eq(b.room().g.mv.length, 1, 'red cannot swap');
  b.send({ t: 'swap' }); await until(() => a.room().g.mv.length === 2 && a.room().g.mv[1] === -1, 2000, 'swap recorded');
  A.closeAll(); Bp.closeAll();
});

await test('time control: a bank per player that only runs on their own turn; running out loses on time', async () => {
  /* the test server runs clocks 10x fast (CLOCK_MS_PER_SEC:100), so a 60 s bank is 6 s here */
  const A0 = await Player.make('A0'); const a0 = await A0.join((await A0.create({ n: 7, tm: 30, swp: 0 })).code);
  eq(a0.room().s.tm, 0, 'an unknown time control falls back to no clock'); A0.closeAll();
  const A = await Player.make('A'), Bp = await Player.make('B');
  const { code } = await A.create({ n: 7, tm: 60, swp: 0 });
  const a = await A.join(code), b = await Bp.join(code);
  eq(a.room().s.tm, 60, 'time control saved');
  await until(() => a.room().seats[1] && a.room().seats[1].online, 3000, 'host sees guest');
  b.send({ t: 'ready', v: true }); await until(() => a.room().seats[1].ready, 3000, 'ready');
  a.send({ t: 'start' }); await until(() => a.room().phase === 'play' && b.room().phase === 'play', 3000, 'play phase');
  const c0 = a.room().g.clk; eq(c0.length, 2, 'two banks'); eq(c0[0] > 5500 && c0[1] > 5500, true, 'both banks start full');
  await sleep(800); a.send({ t: 'move', i: 0 }); await until(() => b.room().g.mv.length === 1, 2000, 'red moved');
  const [r1, b1] = b.room().g.clk;
  eq(r1 < 5500 && r1 > 4000, true, 'red paid for the time it thought (' + r1 + ')'); eq(b1 > 5800, true, 'blue has not started yet (' + b1 + ')');
  await sleep(700); b.send({ t: 'move', i: 40 }); await until(() => a.room().g.mv.length === 2, 2000, 'blue moved');
  const [r2, b2] = a.room().g.clk;
  eq(Math.abs(r2 - r1) < 150, true, 'red bank paused while blue thought (' + r1 + ' -> ' + r2 + ')'); eq(b2 < 5600 && b2 > 4500, true, 'blue paid for its own thinking (' + b2 + ')');
  await until(() => a.room().g.over === 2 && b.room().g.over === 2, 9000, 'red runs out of time and blue wins');
  eq(a.room().g.why, 'time', 'reason'); eq(a.room().g.clk[0], 0, 'red bank is empty'); eq(a.room().g.clk[1] > 4000, true, 'blue bank untouched after the game ended');
  A.closeAll(); Bp.closeAll();
});

await test('public room stays in the lobby list with its player and watcher counts', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'), W = await Player.make('W');
  const lob = W.open('/ws/lobby'); await until(() => lob.msgs.some(m => m.t === 'lobby'), 3000, 'lobby view');
  const { code } = await A.create({ n: 9, tm: 300, swp: 1 }, 1); await A.join(code);
  const listed = () => { const m = [...lob.msgs].reverse().find(x => x.t === 'lobby'); return m && m.rooms.some(r => r.code === code); };
  await until(listed, 6000, 'room listed'); eq(listed(), true, 'listed');
  const priv = await (await Player.make('P')).create({ n: 7, tm: 0, swp: 0 }, 0);
  await sleep(2000); const last = [...lob.msgs].reverse().find(x => x.t === 'lobby');
  const pe = last.rooms.find(r => r.priv); eq(!!pe, true, 'private room is listed'); eq(pe.code, undefined, 'a private listing carries no code');
  eq(JSON.stringify(lob.msgs).includes(priv.code), false, 'the private code never appears in the lobby feed'); eq(/^[A-Z0-9]{6}$/.test(priv.code), true, '6-character code');
  const entry = () => { const m = [...lob.msgs].reverse().find(x => x.t === 'lobby'); return m && m.rooms.find(r => r.code === code); };
  eq(entry().players, 1, 'one player while waiting'); eq(entry().phase, 'lobby', 'waiting phase');
  const b = await Bp.join(code); await until(() => entry() && entry().players === 2, 6000, 'listing shows both players'); eq(entry().n, 9, 'board size shown');
  const w = await W.join(code); await until(() => entry() && entry().spec === 1, 6000, 'spectator counted'); eq(w.you().seat, -1, 'watcher seat');
  W.closeAll(); A.closeAll(); Bp.closeAll();
});

await test('a waiting public room is hidden while its host is away and returns with them', async () => {
  const A = await Player.make('A'), W = await Player.make('W'); const lob = W.open('/ws/lobby');
  const { code } = await A.create({ n: 7, tm: 0, swp: 0 }, 1); let a = await A.join(code);
  const listed = () => { const m = [...lob.msgs].reverse().find(x => x.t === 'lobby'); return !!(m && m.rooms.some(r => r.code === code)); };
  await until(listed, 6000, 'listed'); a.drop(); await until(() => !listed(), 6000, 'hidden while host is away');
  a = await A.join(code); await until(listed, 6000, 'listed again'); A.closeAll(); W.closeAll();
});

await test('chat reaches the other player and bad words are masked', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'); const { code } = await A.create();
  const a = await A.join(code), b = await Bp.join(code);
  a.send({ t: 'chat', text: 'hello there' }); await until(() => b.msgs.some(m => m.t === 'chat' && m.m.text === 'hello there'), 2000, 'chat');
  a.send({ t: 'chat', text: 'you are a bitch' }); await until(() => b.msgs.some(m => m.t === 'chat' && m.m.text.includes('***')), 2000, 'masked');
  const late = await (await Player.make('L')).join(code); await until(() => late.msgs.some(m => m.t === 'history' && m.msgs.length >= 2), 2000, 'history for latecomer');
  A.closeAll(); Bp.closeAll();
});

await test('a disconnected player keeps their seat and game when they come back in time', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'); const { code } = await A.create();
  const a = await A.join(code); let b = await Bp.join(code);
  b.send({ t: 'ready', v: true }); await until(() => a.room().seats[1].ready, 2000, 'ready'); a.send({ t: 'start' }); await until(() => a.room().phase === 'play', 2000, 'play');
  a.send({ t: 'move', i: 0 }); await until(() => a.room().g.mv.length === 1, 2000, 'move');
  b.drop(); await until(() => a.room().seats[1].online === false, 2000, 'host sees opponent offline');
  b = await Bp.join(code); eq(b.you().seat, 1, 'same seat'); eq(b.room().g.mv.length, 1, 'game preserved');
  await until(() => a.room().seats[1].online === true, 2000, 'host sees opponent back');
  await sleep(3000); eq(a.room().g.over, 0, 'no forfeit after reconnecting');
  A.closeAll(); Bp.closeAll();
});

await test('a player who stays away loses by forfeit after the grace period', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'); const { code } = await A.create();
  const a = await A.join(code), b = await Bp.join(code);
  b.send({ t: 'ready', v: true }); await until(() => a.room().seats[1].ready, 2000, 'ready'); a.send({ t: 'start' }); await until(() => a.room().phase === 'play', 2000, 'play');
  b.drop(); await until(() => a.room().g.over, 6000, 'forfeit');
  eq(a.room().g.over, 1, 'host (red) wins'); eq(a.room().g.why, 'left', 'reason'); A.closeAll();
});

await test('host can remove a guest, who cannot come back', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'); const { code } = await A.create();
  const a = await A.join(code), b = await Bp.join(code);
  a.send({ t: 'kick' }); await until(() => b.closed, 3000, 'kicked'); eq(b.closed.code, 4403, 'close code');
  const again = Bp.open('/ws/room/' + code); await until(() => again.closed, 3000, 'rejoin refused'); eq(again.closed.code, 4403, 'refused');
  A.closeAll();
});

await test('leaving an empty room closes it for good', async () => {
  const A = await Player.make('A'); const { code } = await A.create(); const a = await A.join(code);
  a.send({ t: 'leave' }); await sleep(400);
  const c = A.open('/ws/room/' + code); await until(() => c.closed, 3000, 'closed'); eq(c.closed.code, 4404, 'gone');
  const fresh = await A.create(); if (fresh.code === code) throw new Error('reused a dead code'); A.closeAll();
});

await test('a third person watches as a spectator', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'), C = await Player.make('C'); const { code } = await A.create();
  await A.join(code); await Bp.join(code); const c = await C.join(code);
  eq(c.you().seat, -1, 'spectator seat'); eq(c.you().color, 0, 'no colour'); A.closeAll(); Bp.closeAll(); C.closeAll();
});

await test('quick play pairs two searching players and starts the game by itself', async () => {
  const P = await Player.make('P'), Q = await Player.make('Q');
  const lp = P.open('/ws/lobby'), lq = Q.open('/ws/lobby');
  await until(() => lp.open && lq.open, 3000, 'lobby sockets');
  lp.send({ t: 'quick' }); lq.send({ t: 'quick' });
  const mp = await until(() => lp.msgs.find(m => m.t === 'matched'), 8000, 'P matched'), mq = await until(() => lq.msgs.find(m => m.t === 'matched'), 8000, 'Q matched');
  eq(mp.code, mq.code, 'same room'); const a = await P.join(mp.code), b = await Q.join(mq.code);
  await until(() => a.room().phase === 'play' && b.room().phase === 'play', 4000, 'auto start');
  eq(a.room().s.n, 11, 'quick settings'); eq(a.room().rk, 0, 'guests are unrated');
  P.closeAll(); Q.closeAll();
});

await test('quick play: a match whose partner never shows up is cancelled', async () => {
  const P = await Player.make('P'), Q = await Player.make('Q');
  const lp = P.open('/ws/lobby'), lq = Q.open('/ws/lobby'); await until(() => lp.open && lq.open, 3000, 'sockets');
  lp.send({ t: 'quick' }); lq.send({ t: 'quick' }); const m = await until(() => lp.msgs.find(x => x.t === 'matched'), 8000, 'matched');
  const a = await P.join(m.code); await until(() => a.closed, 9000, 'room closes'); eq(a.closed.code, 4410, 'did not join code');
  P.closeAll(); Q.closeAll();
});

await test('quick play: searching alone ends with a timeout message', async () => {
  const P = await Player.make('P'); const l = P.open('/ws/lobby'); await until(() => l.open, 3000, 'socket');
  l.send({ t: 'quick' }); await until(() => l.msgs.find(m => m.t === 'queued' && !m.off), 3000, 'queued');
  const off = await until(() => l.msgs.find(m => m.t === 'queued' && m.off), 12000, 'timeout'); eq(off.why, 'timeout', 'reason'); P.closeAll();
});

await test('cancelling a search takes the player out of the queue', async () => {
  const P = await Player.make('P'), Q = await Player.make('Q');
  const lp = P.open('/ws/lobby'), lq = Q.open('/ws/lobby'); await until(() => lp.open && lq.open, 3000, 'sockets');
  lp.send({ t: 'quick' }); await until(() => lp.msgs.find(m => m.t === 'queued'), 2000, 'queued');
  lp.send({ t: 'cancel' }); await until(() => lp.msgs.find(m => m.t === 'queued' && m.off), 2000, 'cancelled');
  lq.send({ t: 'quick' }); await sleep(4000); eq(lq.msgs.some(m => m.t === 'matched'), false, 'no ghost match'); P.closeAll(); Q.closeAll();
});

console.log('\n  HTTP fallback (for networks that block WebSockets)');
await test('fallback echo needs no sign-in', async () => { const r = await http('POST', '/rt/ping', {}); eq(r.ok, 1, 'ping'); });
await test('fallback refusals are readable too', async () => {
  const none = new PollSock(null, '/ws/lobby'); await until(() => none.closed, 3000, 'no token'); eq(none.closed.code, 4401, 'no token'); none.stop();
  const p = await Player.make('p'); const nr = p.openPoll('/ws/room/AAAAAA'); await until(() => nr.closed, 3000, 'no room'); eq(nr.closed.code, 4404, 'missing room'); p.closeAll();
});
await test('fallback: a polling guest plays a full game against a WebSocket host', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'); const { code } = await A.create({ n: 7, tm: 0, swp: 0 });
  const a = await A.join(code), b = await Bp.joinPoll(code);
  eq(b.you().seat, 1, 'guest seat'); await until(() => a.room().seats[1] && a.room().seats[1].online, 3000, 'host sees polling guest online');
  b.send({ t: 'ready', v: true }); await until(() => a.room().seats[1].ready, 3000, 'ready'); a.send({ t: 'start' }); await until(() => b.room().phase === 'play', 4000, 'guest sees play');
  for (let k = 0; k < 7; k++) {
    await sleep(160); a.send({ t: 'move', i: RED[k] }); await until(() => b.room().g.mv.length === 2 * k + 1, 4000, 'polling guest sees red ' + k);
    if (k < 6) { await sleep(160); b.send({ t: 'move', i: BLUE[k] }); await until(() => a.room().g.mv.length === 2 * k + 2, 4000, 'host sees polling move ' + k); }
  }
  await until(() => b.room().g.over === 1, 4000, 'guest sees the result'); eq(b.you().color, 2, 'guest colour');
  a.send({ t: 'chat', text: 'gg' }); await until(() => b.msgs.some(m => m.t === 'chat' && m.m.text === 'gg'), 4000, 'chat over polling');
  await b.leave(); A.closeAll();
});
await test('fallback: two polling players use quick play together', async () => {
  const P = await Player.make('P'), Q = await Player.make('Q'); const lp = P.openPoll('/ws/lobby'), lq = Q.openPoll('/ws/lobby');
  await until(() => lp.msgs.some(m => m.t === 'lobby') && lq.msgs.some(m => m.t === 'lobby'), 4000, 'lobby views');
  lp.send({ t: 'quick' }); lq.send({ t: 'quick' });
  const m = await until(() => lp.msgs.find(x => x.t === 'matched'), 9000, 'matched'); eq((await until(() => lq.msgs.find(x => x.t === 'matched'), 9000, 'Q matched')).code, m.code, 'same room');
  const a = await P.joinPoll(m.code), b = await Q.joinPoll(m.code); await until(() => a.room().phase === 'play' && b.room().phase === 'play', 5000, 'auto start'); P.closeAll(); Q.closeAll();
});
await test('fallback: a polling player is told when the host removes them', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'); const { code } = await A.create();
  const a = await A.join(code), b = await Bp.joinPoll(code); a.send({ t: 'kick' });
  await until(() => b.closed, 4000, 'kicked'); eq(b.closed.code, 4403, 'code'); A.closeAll();
});
await test('fallback: a polling player who vanishes loses by forfeit', async () => {
  const A = await Player.make('A'), Bp = await Player.make('B'); const { code } = await A.create();
  const a = await A.join(code), b = await Bp.joinPoll(code);
  b.send({ t: 'ready', v: true }); await until(() => a.room().seats[1].ready, 3000, 'ready'); a.send({ t: 'start' }); await until(() => a.room().phase === 'play', 3000, 'play');
  b.stop();   // no goodbye: the connection simply stops polling
  await until(() => a.room().seats[1].online === false, 8000, 'host sees opponent gone'); await until(() => a.room().g.over, 8000, 'forfeit');
  eq(a.room().g.over, 1, 'host wins'); eq(a.room().g.why, 'left', 'reason'); A.closeAll();
});
await test('fallback: an unknown session id is told to start over', async () => {
  const P = await Player.make('P'); const r = await fetch(B + '/rt/lobby', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + P.token }, body: JSON.stringify({ sid: 'nope', wait: 0 }) }).then(x => x.json());
  eq(r.reset, 1, 'reset');
});

stop();
console.log(`\n${passed} passed, ${failed} failed\n`);
if (failed) { console.log('Failed:', failures.join('; ')); console.log('\n--- server log tail ---\n' + log.split('\n').slice(-25).join('\n')); }
process.exit(failed ? 1 : 0);
