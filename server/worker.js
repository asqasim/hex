/* Entry point. Static files are served by Cloudflare directly; this Worker only handles /api and /ws. */
import { api, purge, peer } from './api.js';
import { verify, authed } from './auth.js';
import { fail, json, CODE_RE, sha, reject, limited } from './util.js';
export { Lobby } from './lobby.js';
export { Room } from './room.js';
export { Account } from './account.js';

/* A bare echo socket with no sign-in and no Durable Object. If this connects but the lobby does not, the problem is
   in the game server; if it does not connect, the player's network or browser is blocking WebSockets. */
async function ping(req, env, ip) {
  if (await limited(env, 'RL_WS', 'ping' + ip)) return reject(4429, 'Too many connections');
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send('hello');
  server.addEventListener('message', e => { try { server.send(String(e.data).slice(0, 100)); } catch { } });
  const offered = req.headers.get('sec-websocket-protocol');
  return new Response(null, { status: 101, webSocket: client, headers: offered ? { 'Sec-WebSocket-Protocol': offered.split(',')[0].trim() } : {} });
}

/* WebSocket upgrade: the session token travels in the Sec-WebSocket-Protocol header ("t.<token>").
   Every refusal is a closed socket with a code the client understands (see reject in util.js). */
async function socket(req, env, url, ip) {
  if (req.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket upgrade', { status: 426 });
  if (url.pathname === '/ws/ping') return ping(req, env, ip);
  const m = url.pathname.match(/^\/ws\/room\/(.+)$/);
  if (!m && url.pathname !== '/ws/lobby') return reject(4404, 'Not found');
  if (m && !CODE_RE.test(m[1])) return reject(4404, 'Bad room code');
  if (await limited(env, 'RL_WS', ip)) return reject(4429, 'Too many connections');
  const tok = (req.headers.get('sec-websocket-protocol') || '').split(',').map(s => s.trim()).find(p => p.startsWith('t.'));
  const s = await verify(env, tok ? tok.slice(2) : '');
  if (!s) return reject(4401, 'Please sign in again');
  const u = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(s.u).first();
  if (!u) return reject(4401, 'Please sign in again');
  if (u.banned_until > Date.now()) return reject(4403, 'This account is suspended');
  const h = new Headers(req.headers);
  h.set('x-peer', encodeURIComponent(JSON.stringify(peer(u))));
  h.set('x-ip', await sha(ip + env.SESSION_SECRET));
  const stub = m ? env.ROOM.get(env.ROOM.idFromName(m[1])) : env.LOBBY.get(env.LOBBY.idFromName('main'));
  return stub.fetch(new Request(req, { headers: h }));
}

/* The same game connections over plain HTTPS, for networks that block WebSockets. The browser polls /rt/lobby or
   /rt/room/<code>; every answer is JSON with status 200 (a refusal is a `closed` field, like a WebSocket close code). */
async function rt(req, env, url, ip) {
  if (req.method !== 'POST') return fail(405, 'method', 'POST only.');
  if (url.pathname === '/rt/ping') return json({ ok: 1, t: Date.now() });
  const m = url.pathname.match(/^\/rt\/room\/(.+)$/), done = (code, reason) => json({ msgs: [], closed: { code, reason } });
  if (!m && url.pathname !== '/rt/lobby') return done(4404, 'Not found');
  if (m && !CODE_RE.test(m[1])) return done(4404, 'Bad room code');
  if (await limited(env, 'RL_API', 'rt' + ip)) return done(4429, 'Too many requests');
  const u = await authed(req, env);
  if (!u) return done(4401, 'Please sign in again');
  if (u.banned_until > Date.now()) return done(4403, 'This account is suspended');
  const h = new Headers({ 'content-type': 'application/json', 'x-peer': encodeURIComponent(JSON.stringify(peer(u))), 'x-ip': await sha(ip + env.SESSION_SECRET) });
  const stub = m ? env.ROOM.get(env.ROOM.idFromName(m[1])) : env.LOBBY.get(env.LOBBY.idFromName('main'));
  return stub.fetch('https://do/poll', { method: 'POST', headers: h, body: await req.text() });
}

export default {
  async fetch(req, env) {
    if (!env.SESSION_SECRET) return new Response('SESSION_SECRET is not set. See DEPLOY.md.', { status: 500 });
    const url = new URL(req.url), ip = req.headers.get('cf-connecting-ip') || '0.0.0.0';
    try {
      if (url.pathname.startsWith('/ws/')) return await socket(req, env, url, ip);
      if (url.pathname.startsWith('/rt/')) return await rt(req, env, url, ip);
      if (url.pathname.startsWith('/api/')) return await api(req, env, url, ip, req.cf || {});
    } catch (e) {
      console.error(e);
      if (url.pathname.startsWith('/ws/') && req.headers.get('upgrade') === 'websocket') return reject(4503, 'Server error');
      return fail(500, 'server', 'Something went wrong. Please try again.');
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(_ev, env, ctx) { ctx.waitUntil(purge(env)); },
};
