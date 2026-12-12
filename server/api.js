/* REST API: sessions, profiles, leaderboard, rooms, reports, analytics and the admin tools. */
import { json, fail, rnd, sha, cleanName, cleanText, cleanEmail, COUNTRIES, ISO, normSettings, limited } from './util.js';
import { issue, authed, verifyGoogle, turnstile } from './auth.js';

const q = (env, sql, ...a) => env.DB.prepare(sql).bind(...a);
const lobby = (env, path, body) => env.LOBBY.get(env.LOBBY.idFromName('main')).fetch('https://lobby' + path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
/* Admins are listed by player ID (ADMIN_IDS). Email addresses are not verified, so only a verified Google email counts. */
const isAdmin = (env, u) => String(env.ADMIN_IDS || '').split(',').map(s => s.trim()).includes(u.id) || (u.kind === 'google' && !!u.email && String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).includes(u.email.toLowerCase()));
/* Avatars are a fixed gallery (img/av/a0.svg ... a29.svg); users pick an id, they never upload an image, so no user-supplied bytes. */
const AVATARS = 30;
const validAvatar = a => typeof a === 'string' && /^a(\d|[12]\d)$/.test(a) && +a.slice(1) < AVATARS;
const randomAvatar = () => 'a' + Math.floor(Math.random() * AVATARS);
export const peer = u => ({ uid: u.id, name: u.name, av: u.avatar, rating: u.rating, kind: u.kind, cc: u.hide_country ? '' : (u.country || '') });
const view = (env, u, self) => ({
  id: u.id, name: u.name, avatar: u.avatar, country: u.hide_country && !self ? '' : u.country, hideCountry: !!u.hide_country, bio: u.bio,
  kind: u.kind, rating: u.rating, games: u.games, wins: u.wins, streak: u.streak, best: u.best_streak, created: u.created,
  ...(self ? { admin: isAdmin(env, u), email: u.email || '' } : {}),
});
const body = async req => { try { return await req.json(); } catch { return {}; } };
const day = t => new Date(t).toISOString().slice(0, 10);

export async function api(req, env, url, ip, cf) {
  const p = url.pathname, m = req.method;
  if (p === '/api/config') return json({ googleClientId: env.GOOGLE_CLIENT_ID || '', turnstileSiteKey: env.TURNSTILE_SITE_KEY || '' });
  if (p === '/api/health') return health(env);
  if (await limited(env, 'RL_API', ip)) return fail(429, 'rate', 'Too many requests. Please slow down.');
  if (p === '/api/guest' && m === 'POST') return guest(req, env, ip, cf);
  if (p === '/api/login/google' && m === 'POST') return google(req, env, ip, cf);
  if (p === '/api/register' && m === 'POST') return register(req, env, ip, cf);
  if (p === '/api/login/email' && m === 'POST') return loginEmail(req, env, ip);
  if (p === '/api/reset' && m === 'POST') return resetPassword(req, env, ip);
  if (p === '/api/leaderboard' && m === 'GET') return leaderboard(env, url);
  if (p === '/api/online' && m === 'GET') return online(env);

  const u = await authed(req, env);
  if (p === '/api/hit' && m === 'POST') return hit(req, env, ip, cf, u);
  if (!u) return fail(401, 'auth', 'Please sign in again.');
  if (u.banned_until > Date.now()) return fail(403, 'banned', 'This account is suspended.' + (u.ban_reason ? ' Reason: ' + u.ban_reason : ''));

  if (p === '/api/me' && m === 'GET') {
    if (u.seen < Date.now() - 864e5) await q(env, 'UPDATE users SET seen=? WHERE id=?', Date.now(), u.id).run();
    return json({ user: view(env, u, true) });
  }
  if (p === '/api/me' && m === 'PATCH') return patchMe(req, env, u);
  if (p === '/api/me' && m === 'DELETE') return deleteMe(env, u);
  if (p === '/api/rooms' && m === 'POST') return createRoom(req, env, u);
  if (p === '/api/report' && m === 'POST') return report(req, env, u);
  if (p.startsWith('/api/profile/') && m === 'GET') {
    const t = await q(env, 'SELECT * FROM users WHERE id=?', p.slice(13)).first();
    return t ? json({ user: view(env, t, false) }) : fail(404, 'none', 'Player not found.');
  }
  if (p.startsWith('/api/admin/')) return isAdmin(env, u) ? admin(req, env, url, u) : fail(403, 'admin', 'Admins only.');
  return fail(404, 'none', 'Not found.');
}

async function guest(req, env, ip, cf) {
  if (await limited(env, 'RL_AUTH', ip)) return fail(429, 'rate', 'Too many attempts. Try again in a minute.');
  const b = await body(req);
  if (!await turnstile(env, b.ts, ip)) return fail(403, 'captcha', 'Please retry the human check.');
  const id = 'g_' + rnd(12), now = Date.now();
  const name = 'Guest' + (1000 + Math.floor(Math.random() * 9000));
  await q(env, 'INSERT INTO users(id,kind,name,country,avatar,created,seen) VALUES(?,?,?,?,?,?,?)', id, 'guest', name, ISO[cf.country] || '', randomAvatar(), now, now).run();
  const u = await q(env, 'SELECT * FROM users WHERE id=?', id).first();
  return json({ token: await issue(env, id, 'guest'), user: view(env, u, true) });
}

/* Signs in with Google. A guest session is upgraded in place (or merged into an existing account). */
async function google(req, env, ip, cf) {
  if (await limited(env, 'RL_AUTH', ip)) return fail(429, 'rate', 'Too many attempts. Try again in a minute.');
  const b = await body(req);
  let pay; try { pay = await verifyGoogle(env, b.credential); } catch { return fail(401, 'google', 'Google sign-in failed. Please try again.'); }
  const cur = await authed(req, env), now = Date.now();
  const existing = await q(env, 'SELECT * FROM users WHERE sub=?', pay.sub).first();
  const nm = cleanName(pay.given_name || pay.name) || 'Player' + (1000 + Math.floor(Math.random() * 9000));
  let u;
  if (existing) {
    if (cur && cur.kind === 'guest' && cur.id !== existing.id)
      await env.DB.batch([q(env, 'UPDATE games SET red=? WHERE red=?', existing.id, cur.id), q(env, 'UPDATE games SET blue=? WHERE blue=?', existing.id, cur.id), q(env, 'DELETE FROM users WHERE id=?', cur.id)]);
    u = existing;
  } else if (cur && cur.kind === 'guest') {
    await q(env, 'UPDATE users SET kind=?,sub=?,email=?,name=CASE WHEN name LIKE ? THEN ? ELSE name END,seen=? WHERE id=?', 'google', pay.sub, pay.email || null, 'Guest%', nm, now, cur.id).run();
    u = await q(env, 'SELECT * FROM users WHERE id=?', cur.id).first();
  } else {
    const id = 'u_' + rnd(12);
    await q(env, 'INSERT INTO users(id,kind,sub,email,name,country,avatar,created,seen) VALUES(?,?,?,?,?,?,?,?,?)', id, 'google', pay.sub, pay.email || null, nm, ISO[cf.country] || '', randomAvatar(), now, now).run();
    u = await q(env, 'SELECT * FROM users WHERE id=?', id).first();
  }
  if (u.banned_until > now) return fail(403, 'banned', 'This account is suspended.');
  return json({ token: await issue(env, u.id, 'google'), user: view(env, u, true) });
}

/* ---- email accounts. The browser sends a stretched key (never the password); see account.js ---- */
const acct = (env, email, path, b) => env.ACCOUNT.get(env.ACCOUNT.idFromName('acct:' + email)).fetch('https://acct' + path, { method: 'POST', body: JSON.stringify(b || {}) });
const validKey = k => /^[A-Za-z0-9_-]{43}$/.test(String(k));
const mergeGuest = (env, cur, uid) => env.DB.batch([q(env, 'UPDATE games SET red=? WHERE red=?', uid, cur.id), q(env, 'UPDATE games SET blue=? WHERE blue=?', uid, cur.id), q(env, 'DELETE FROM users WHERE id=?', cur.id)]);
const session = async (env, u) => u.banned_until > Date.now() ? fail(403, 'banned', 'This account is suspended.') : json({ token: await issue(env, u.id, u.kind), user: view(env, u, true) });

/* Creates an account. A guest session is upgraded in place, so its games and name carry over. */
async function register(req, env, ip, cf) {
  if (await limited(env, 'RL_AUTH', ip)) return fail(429, 'rate', 'Too many attempts. Try again in a minute.');
  const b = await body(req), email = cleanEmail(b.email);
  if (!email || !validKey(b.key)) return fail(400, 'input', 'Enter a valid email address and password.');
  if (!await turnstile(env, b.ts, ip)) return fail(403, 'captcha', 'Please retry the human check.');
  const cur = await authed(req, env), upgrade = cur && cur.kind === 'guest', uid = upgrade ? cur.id : 'u_' + rnd(12);
  const r = await acct(env, email, '/register', { uid, key: b.key });
  if (r.status === 409) return fail(409, 'exists', 'That email already has an account. Try signing in.');
  const { rec } = await r.json(), now = Date.now();
  const name = cleanName(b.name) || (upgrade && !/^Guest\d+$/.test(cur.name) ? cur.name : null) || cleanName(email.split('@')[0]) || 'Player' + (1000 + Math.floor(Math.random() * 9000));
  try {
    if (upgrade) await q(env, 'UPDATE users SET kind=?,email=?,name=?,seen=? WHERE id=?', 'email', email, name, now, uid).run();
    else await q(env, 'INSERT INTO users(id,kind,email,name,country,avatar,created,seen) VALUES(?,?,?,?,?,?,?,?)', uid, 'email', email, name, ISO[cf.country] || '', randomAvatar(), now, now).run();
  } catch { await acct(env, email, '/delete'); return fail(500, 'server', 'Could not create the account. Please try again.'); }
  const res = await session(env, await q(env, 'SELECT * FROM users WHERE id=?', uid).first());
  return res.ok ? json({ ...(await res.json()), recovery: rec }) : res;
}

async function loginEmail(req, env, ip) {
  if (await limited(env, 'RL_AUTH', ip)) return fail(429, 'rate', 'Too many attempts. Try again in a minute.');
  const b = await body(req), email = cleanEmail(b.email);
  if (!email || !validKey(b.key)) return fail(400, 'input', 'Enter a valid email address and password.');
  const r = await acct(env, email, '/login', { key: b.key });
  if (r.status === 429) return fail(429, 'locked', 'Too many wrong attempts. Try again in 15 minutes.');
  if (!r.ok) return fail(401, 'bad', 'Wrong email or password.');
  const u = await q(env, 'SELECT * FROM users WHERE id=?', (await r.json()).uid).first();
  if (!u) return fail(401, 'bad', 'Wrong email or password.');
  const cur = await authed(req, env);
  if (cur && cur.kind === 'guest' && cur.id !== u.id) await mergeGuest(env, cur, u.id);
  return session(env, u);
}

/* Forgot password: the recovery code shown at sign-up sets a new password and issues a new code. */
async function resetPassword(req, env, ip) {
  if (await limited(env, 'RL_AUTH', ip)) return fail(429, 'rate', 'Too many attempts. Try again in a minute.');
  const b = await body(req), email = cleanEmail(b.email);
  if (!email || !validKey(b.key) || !b.code) return fail(400, 'input', 'Enter your email, recovery code and a new password.');
  const r = await acct(env, email, '/reset', { code: b.code, key: b.key });
  if (r.status === 429) return fail(429, 'locked', 'Too many wrong attempts. Try again in 15 minutes.');
  if (!r.ok) return fail(401, 'bad', 'That email and recovery code do not match.');
  const { uid, rec } = await r.json(), u = await q(env, 'SELECT * FROM users WHERE id=?', uid).first();
  if (!u) return fail(401, 'bad', 'That email and recovery code do not match.');
  const res = await session(env, u);
  return res.ok ? json({ ...(await res.json()), recovery: rec }) : res;
}

async function patchMe(req, env, u) {
  const b = await body(req), set = [], val = [];
  if ('name' in b) { const n = cleanName(b.name); if (!n) return fail(400, 'name', 'Names are 3 to 20 letters or numbers, with no bad words.'); set.push('name=?'); val.push(n); }
  if ('country' in b) { if (!COUNTRIES.includes(b.country)) return fail(400, 'country', 'Unknown country.'); set.push('country=?'); val.push(b.country); }
  if ('bio' in b) { set.push('bio=?'); val.push(cleanText(b.bio, 120)); }
  if ('avatar' in b) { if (!validAvatar(b.avatar)) return fail(400, 'avatar', 'Unknown avatar.'); set.push('avatar=?'); val.push(b.avatar); }
  if ('hideCountry' in b) { set.push('hide_country=?'); val.push(b.hideCountry ? 1 : 0); }
  if (set.length) await q(env, `UPDATE users SET ${set.join(',')} WHERE id=?`, ...val, u.id).run();
  return json({ user: view(env, await q(env, 'SELECT * FROM users WHERE id=?', u.id).first(), true) });
}

async function deleteMe(env, u) {
  if (u.kind === 'email' && u.email) { try { await acct(env, u.email, '/delete'); } catch { } }
  await env.DB.batch([q(env, "UPDATE games SET red='deleted' WHERE red=?", u.id), q(env, "UPDATE games SET blue='deleted' WHERE blue=?", u.id), q(env, "UPDATE visits SET uid=NULL,ip=NULL WHERE uid=?", u.id), q(env, 'DELETE FROM users WHERE id=?', u.id)]);
  return json({ ok: true });
}

const LB = new Map(); // short cache so the leaderboard barely touches the database
async function leaderboard(env, url) {
  const scope = url.searchParams.get('scope') === 'weekly' ? 'weekly' : 'global', c = url.searchParams.get('country') || '';
  if (!COUNTRIES.includes(c)) return fail(400, 'country', 'Unknown country.');
  const key = scope + '|' + c, hit = LB.get(key);
  if (hit && hit.t > Date.now()) return json({ rows: hit.rows });
  let rows;
  if (scope === 'global') {
    rows = (await q(env, `SELECT id,name,avatar,country,hide_country,rating,games,wins FROM users WHERE kind!='guest' AND games>=3 ${c ? 'AND country=?' : ''} ORDER BY rating DESC LIMIT 50`, ...(c ? [c] : [])).all()).results;
  } else {
    rows = (await q(env, `SELECT u.id,u.name,u.avatar,u.country,u.hide_country,u.rating,u.games,w.wins FROM (SELECT CASE winner WHEN 1 THEN red ELSE blue END AS uid, COUNT(*) AS wins FROM games WHERE ts>? AND ranked=1 GROUP BY 1 ORDER BY wins DESC LIMIT 50) w JOIN users u ON u.id=w.uid ${c ? 'WHERE u.country=?' : ''} ORDER BY w.wins DESC`, Date.now() - 7 * 864e5, ...(c ? [c] : [])).all()).results;
  }
  rows = rows.map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, avatar: r.avatar, country: r.hide_country ? '' : r.country, rating: r.rating, games: r.games, wins: r.wins }));
  LB.set(key, { t: Date.now() + 30e3, rows });
  return json({ rows });
}

let onlineCache = { t: 0, n: 0 };
async function online(env) {
  if (onlineCache.t < Date.now()) { try { onlineCache = { t: Date.now() + 15e3, n: (await (await lobby(env, '/count')).json()).online }; } catch { return json({ online: 0 }); } }
  return json({ online: onlineCache.n });
}

/* One URL that tells you whether the game server is healthy: database, lobby and a room object each get a round trip. */
async function health(env) {
  const out = { ok: true, t: Date.now(), checks: {}, notes: [] };
  const run = async (k, f) => {
    const t0 = Date.now();
    try { await f(); out.checks[k] = { ok: true, ms: Date.now() - t0 }; }
    catch (e) { out.ok = false; out.checks[k] = { ok: false, error: String((e && e.message) || e).slice(0, 120) }; }
  };
  await run('database', async () => { await q(env, 'SELECT 1 AS x').first(); });
  await run('lobby', async () => { const r = await lobby(env, '/count'); if (!r.ok) throw new Error('status ' + r.status); });
  await run('room', async () => { const r = await env.ROOM.get(env.ROOM.idFromName('health-check')).fetch('https://room/ping'); if (!r.ok) throw new Error('status ' + r.status); });
  try { if (!(await q(env, "SELECT 1 FROM sqlite_master WHERE type='index' AND name='users_email'").first())) out.notes.push('Database migration 0002_email.sql has not been applied.'); } catch { }
  return json(out, out.ok ? 200 : 503);
}

/* Creates a room. The Room object is created first and only then announced to the lobby, so a failure never leaves a
   listing that points at nothing. A player can have one open room: asking again returns that room (and revives it if
   the lobby still lists it but the room itself is gone). */
async function createRoom(req, env, u) {
  if (await limited(env, 'RL_ROOM', u.id)) return fail(429, 'rate', 'You are creating rooms too fast. Wait a minute and try again.');
  const b = await body(req), s = normSettings(b.s), rk = b.rk && u.kind !== 'guest' ? 1 : 0, pub = b.public ? 1 : 0;
  let d;
  try {
    const r = await lobby(env, '/create', { host: peer(u), public: pub, rk, s });
    d = await r.json();
    if (!r.ok) return fail(r.status, d.error || 'busy', d.message || 'Servers are busy right now. Try again soon, or play offline.');
  } catch (e) {
    console.error('createRoom lobby failed', e && e.message);
    return fail(503, 'busy', 'The lobby is not answering. Please try again in a moment.');
  }
  /* Always initialise: if the room is already alive the Room answers 409 and nothing changes. */
  try {
    const ri = await env.ROOM.get(env.ROOM.idFromName(d.code)).fetch('https://room/init', { method: 'POST', body: JSON.stringify({ code: d.code, host: peer(u), public: pub, rk, s }) });
    if (!ri.ok && ri.status !== 409) throw new Error('room init ' + ri.status);
  } catch (e) {
    console.error('createRoom init failed', d.code, e && e.message);
    try { await lobby(env, '/update', { code: d.code, closed: 1 }); } catch { }
    return fail(503, 'busy', 'Could not open a room right now. Please try again.');
  }
  return json({ code: d.code, existing: !!d.existing });
}

/* Three different players reporting the same person within a day suspends them for 24 hours. */
async function report(req, env, u) {
  if (await limited(env, 'RL_REPORT', u.id)) return fail(429, 'rate', 'Too many reports. Try again soon.');
  const b = await body(req), target = String(b.target || '').slice(0, 40);
  if (!target || target === u.id) return fail(400, 'target', 'Pick another player.');
  const now = Date.now();
  if (await q(env, 'SELECT 1 FROM reports WHERE reporter=? AND target=? AND ts>?', u.id, target, now - 864e5).first()) return json({ ok: true });
  await q(env, 'INSERT INTO reports(ts,reporter,target,room,reason) VALUES(?,?,?,?,?)', now, u.id, target, String(b.room || '').slice(0, 20), cleanText(b.reason, 120)).run();
  const c = await q(env, 'SELECT COUNT(DISTINCT reporter) c FROM reports WHERE target=? AND ts>?', target, now - 864e5).first();
  if (c.c >= 3) await q(env, "UPDATE users SET banned_until=?,ban_reason='Multiple player reports' WHERE id=? AND banned_until<?", now + 864e5, target, now).run();
  return json({ ok: true });
}

/* One row per visit. Raw IPs are cleared after 30 days by the daily clean-up. */
async function hit(req, env, ip, cf, u) {
  if (env.ANALYTICS === '0' || await limited(env, 'RL_AUTH', 'hit' + ip)) return json({ ok: true });
  const b = await body(req), now = Date.now(), ua = req.headers.get('user-agent') || '';
  const fam = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const dev = /Mobi|Android|iPhone/.test(ua) ? 'mobile' : 'desktop';
  await q(env, 'INSERT INTO visits(ts,day,uid,ip,ip_hash,country,ua,ref) VALUES(?,?,?,?,?,?,?,?)', now, day(now), u ? u.id : null, ip, await sha(ip + env.SESSION_SECRET), cf.country || '', fam + ' ' + dev, cleanText(b.ref, 100)).run();
  return json({ ok: true });
}

async function admin(req, env, url, u) {
  const p = url.pathname, now = Date.now(), d0 = new Date(day(now)).getTime();
  if (p === '/api/admin/stats') {
    const one = async (sql, ...a) => (await q(env, sql, ...a).first()).c;
    let on = 0; try { on = (await (await lobby(env, '/count')).json()).online; } catch { }
    return json({
      online: on, visitsToday: await one('SELECT COUNT(*) c FROM visits WHERE day=?', day(now)),
      uniquesToday: await one('SELECT COUNT(DISTINCT ip_hash) c FROM visits WHERE day=?', day(now)),
      gamesToday: await one('SELECT COUNT(*) c FROM games WHERE ts>=?', d0), signupsToday: await one('SELECT COUNT(*) c FROM users WHERE created>=?', d0),
      users: await one('SELECT COUNT(*) c FROM users'), openReports: await one("SELECT COUNT(*) c FROM reports WHERE status='open'"),
    });
  }
  if (p === '/api/admin/reports') return json({ rows: (await q(env, "SELECT r.id,r.ts,r.target,t.name target_name,r.reason,r.room FROM reports r LEFT JOIN users t ON t.id=r.target WHERE r.status='open' ORDER BY r.ts DESC LIMIT 50").all()).results });
  if (p === '/api/admin/ban' && req.method === 'POST') {
    const b = await body(req), hrs = Math.max(0, Math.min(24 * 365, +b.hours || 0));
    await env.DB.batch([q(env, 'UPDATE users SET banned_until=?,ban_reason=? WHERE id=?', hrs ? now + hrs * 36e5 : 0, hrs ? cleanText(b.reason, 100) : '', String(b.uid)), q(env, "UPDATE reports SET status='done' WHERE target=?", String(b.uid))]);
    return json({ ok: true });
  }
  return fail(404, 'none', 'Not found.');
}

/* Daily clean-up: drop raw IPs after 30 days, old visits, empty guests, old reports. */
export async function purge(env) {
  const now = Date.now();
  await env.DB.batch([
    q(env, 'UPDATE visits SET ip=NULL WHERE ts<? AND ip IS NOT NULL', now - 30 * 864e5),
    q(env, 'DELETE FROM visits WHERE ts<?', now - 180 * 864e5),
    q(env, "DELETE FROM users WHERE kind='guest' AND games=0 AND seen<?", now - 60 * 864e5),
    q(env, 'DELETE FROM reports WHERE ts<?', now - 180 * 864e5),
  ]);
}
