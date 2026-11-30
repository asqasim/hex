/* Account Durable Object: one per email address. It keeps that email's login check, so sign-up is atomic
   (no duplicate emails), wrong passwords are counted per email, and a one-time recovery code can reset it.
   The heavy password stretching happens in the browser (see kdf in js/net/api.js): the free plan allows only
   10 ms of CPU per request, so the server only compares a hash of what the browser sends. */
import { json, rnd, digest, safeEq } from './util.js';

const LOCK = 15 * 60e3, MAX_FAILS = 5;
const recCode = () => [rnd(4), rnd(4), rnd(4), rnd(4)].join('-');
const norm = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export class Account {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(req) {
    const { pathname: p } = new URL(req.url), b = await req.json().catch(() => ({})), st = this.ctx.storage, now = Date.now();
    let a = await st.get('a');
    if (p === '/register') {
      if (a) return new Response('exists', { status: 409 });
      const salt = rnd(16), rec = recCode();
      await st.put('a', { uid: b.uid, salt, h: await digest(salt + ':' + b.key), rec: await digest(norm(rec)), fails: 0, lock: 0 });
      return json({ rec });
    }
    if (!a) return json({ error: 'none' }, 404);
    if (p === '/delete') { await st.deleteAll(); return json({ ok: 1 }); }
    if (a.lock > now) return json({ error: 'locked' }, 429);
    const ok = p === '/login' ? safeEq(await digest(a.salt + ':' + b.key), a.h) : p === '/reset' ? safeEq(await digest(norm(b.code)), a.rec) : null;
    if (ok === null) return json({ error: 'none' }, 404);
    if (!ok) {                                   // five wrong tries lock this email for 15 minutes
      a.fails++; if (a.fails >= MAX_FAILS) { a.lock = now + LOCK; a.fails = 0; }
      await st.put('a', a); return json({ error: 'bad' }, 401);
    }
    if (p === '/reset') {                        // new password and a fresh recovery code
      const salt = rnd(16), rec = recCode();
      a = { ...a, salt, h: await digest(salt + ':' + b.key), rec: await digest(norm(rec)), fails: 0, lock: 0 };
      await st.put('a', a); return json({ uid: a.uid, rec });
    }
    if (a.fails) { a.fails = 0; await st.put('a', a); }
    return json({ uid: a.uid });
  }
}
