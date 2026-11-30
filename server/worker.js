/* Entry point. Static files are served by Cloudflare directly; this Worker only handles /api and /ws. */
import { api, purge, peer } from './api.js';
import { verify } from './auth.js';
import { json, fail, CODE_RE, sha } from './util.js';
export { Lobby } from './lobby.js';
export { Room } from './room.js';
export { Account } from './account.js';

/* WebSocket upgrade: the session token travels in the Sec-WebSocket-Protocol header ("t.<token>"). */
async function socket(req, env, url, ip) {
  if (req.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket upgrade', { status: 426 });
  const tok = (req.headers.get('sec-websocket-protocol') || '').split(',').map(s => s.trim()).find(p => p.startsWith('t.'));
  const s = await verify(env, tok ? tok.slice(2) : '');
  if (!s) return new Response('Please sign in again', { status: 401 });
  if (env.RL_WS && !(await env.RL_WS.limit({ key: ip })).success) return new Response('Too many connections', { status: 429 });
  const u = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(s.u).first();
  if (!u) return new Response('Please sign in again', { status: 401 });
  if (u.banned_until > Date.now()) return new Response('Suspended', { status: 403 });
  const m = url.pathname.match(/^\/ws\/room\/(.+)$/);
  if (!m && url.pathname !== '/ws/lobby') return new Response('Not found', { status: 404 });
  if (m && !CODE_RE.test(m[1])) return new Response('Bad room code', { status: 404 });
  const h = new Headers(req.headers);
  h.set('x-peer', encodeURIComponent(JSON.stringify(peer(u))));
  h.set('x-ip', await sha(ip + env.SESSION_SECRET));
  const stub = m ? env.ROOM.get(env.ROOM.idFromName(m[1])) : env.LOBBY.get(env.LOBBY.idFromName('main'));
  return stub.fetch(new Request(req, { headers: h }));
}

export default {
  async fetch(req, env) {
    if (!env.SESSION_SECRET) return new Response('SESSION_SECRET is not set. See DEPLOY.md.', { status: 500 });
    const url = new URL(req.url), ip = req.headers.get('cf-connecting-ip') || '0.0.0.0';
    try {
      if (url.pathname.startsWith('/ws/')) return await socket(req, env, url, ip);
      if (url.pathname.startsWith('/api/')) return await api(req, env, url, ip, req.cf || {});
    } catch (e) { console.error(e); return fail(500, 'server', 'Something went wrong. Please try again.'); }
    return env.ASSETS.fetch(req);
  },
  async scheduled(_ev, env, ctx) { ctx.waitUntil(purge(env)); },
};
