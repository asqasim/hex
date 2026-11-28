/* Sessions (signed tokens), Google sign-in verification and the optional Turnstile check. */
import { b64u, unb64u, enc, dec, sign, check } from './util.js';
const DAY = 864e5;

export async function issue(env, uid, kind) {
  const p = b64u(enc.encode(JSON.stringify({ u: uid, k: kind, e: Date.now() + 30 * DAY })));
  return p + '.' + await sign(env.SESSION_SECRET, p);
}
export async function verify(env, tok) {
  try {
    if (!tok || tok.length > 400) return null;
    const [p, s] = tok.split('.');
    if (!p || !s || !await check(env.SESSION_SECRET, p, s)) return null;
    const d = JSON.parse(dec.decode(unb64u(p)));
    return d.e > Date.now() ? d : null;
  } catch { return null; }
}
/* Loads the signed-in user, or null. */
export async function authed(req, env) {
  const h = req.headers.get('authorization') || '';
  const s = await verify(env, h.startsWith('Bearer ') ? h.slice(7) : null);
  return s ? env.DB.prepare('SELECT * FROM users WHERE id=?').bind(s.u).first() : null;
}

let jwks, jwksAt = 0;
async function googleKeys() {
  if (jwks && Date.now() - jwksAt < 36e5) return jwks;
  jwks = (await (await fetch('https://www.googleapis.com/oauth2/v3/certs')).json()).keys;
  jwksAt = Date.now();
  return jwks;
}
/* Verifies a Google ID token (signature, audience, issuer, expiry). Throws if invalid. */
export async function verifyGoogle(env, credential) {
  const [h, p, s] = String(credential).split('.');
  if (!s || !env.GOOGLE_CLIENT_ID) throw new Error('bad token');
  const head = JSON.parse(dec.decode(unb64u(h))), pay = JSON.parse(dec.decode(unb64u(p)));
  const jwk = (await googleKeys()).find(k => k.kid === head.kid);
  if (!jwk || head.alg !== 'RS256') throw new Error('unknown key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(s), enc.encode(h + '.' + p))) throw new Error('bad signature');
  if (pay.aud !== env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(pay.iss) || pay.exp * 1000 < Date.now() || !pay.sub) throw new Error('bad claims');
  return pay;
}
/* Cloudflare Turnstile (free CAPTCHA). Skipped unless TURNSTILE_SECRET is configured. */
export async function turnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }) });
    return (await r.json()).success === true;
  } catch { return false; }
}
