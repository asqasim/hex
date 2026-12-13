/* Small shared helpers: encoding, tokens, ids, text filtering, settings validation. */
export const enc = new TextEncoder(), dec = new TextDecoder();
export const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const fail = (status, error, message) => json({ error, message }, status);

/* Browsers cannot read the HTTP status of a failed WebSocket handshake, so every refusal is sent as a normal
   connection that is closed at once with an application code (4000+). The client turns the code into a message.
   4401 sign in again, 4403 not allowed, 4404 no such room, 4409 room full, 4410 opponent did not join,
   4429 too many requests, 4503 servers busy. Works in a Worker and in a Durable Object. */
export function reject(code, reason) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept(); server.close(code, reason);
  return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'hex' } });
}
/* Ends a live connection on purpose. The code travels twice: as a normal message (read at once by the page) and as the
   close code, so the player is told why even if the closing handshake is slow or never delivered. */
export function bye(ws, code, reason) {
  try { ws.send(JSON.stringify({ t: 'bye', code, reason })); } catch { }
  try { ws.close(code, reason); } catch { }
}
/* Rate limit check that never blocks players if the limiter itself fails. DISABLE_LIMITS is for automated tests only. */
export const limited = async (env, name, key) => { try { return env.DISABLE_LIMITS || !env[name] ? false : !(await env[name].limit({ key })).success; } catch { return false; } };
/* Timing constants can be overridden by variables so tests do not have to wait minutes. */
export const ms = (v, d) => (+v > 0 ? +v : d);

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no look-alikes
export const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ALPHA[x % 32]).join('');
/* Room codes are 6 characters from a 32-symbol alphabet without look-alikes (about a billion codes); the lobby re-rolls on a clash. */
export const roomCode = () => rnd(6);
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

export const digest = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const safeEq = (a, b) => { const x = enc.encode(a), y = enc.encode(b); if (x.length !== y.length) return false; let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; };
export const cleanEmail = s => { s = String(s ?? '').trim().toLowerCase(); return s.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? s : null; };
export const sha = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s))).slice(0, 22);
const hkey = (secret, use) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [use]);
export const sign = async (secret, data) => b64u(await crypto.subtle.sign('HMAC', await hkey(secret, 'sign'), enc.encode(data)));
export const check = async (secret, data, sig) => crypto.subtle.verify('HMAC', await hkey(secret, 'verify'), unb64u(sig), enc.encode(data));

export const SIZES = [7, 9, 11, 13, 14, 19];
/* Time control: each player's total time for the game, in seconds (0 = no clock). 60, 180, 300 ... = 1, 3, 5 ... minutes. */
export const TIMES = [0, 60, 180, 300, 600, 900, 1800];
export const COUNTRIES = ['', 'Pakistan', 'India', 'Japan', 'Germany', 'Brazil', 'Spain', 'USA', 'UK'];
export const ISO = { PK: 'Pakistan', IN: 'India', JP: 'Japan', DE: 'Germany', BR: 'Brazil', ES: 'Spain', US: 'USA', GB: 'UK' };
export const normSettings = (s = {}) => ({
  n: SIZES.includes(+s.n) ? +s.n : 11,
  tm: TIMES.includes(+s.tm) ? +s.tm : 0,
  swp: s.swp == 0 ? 0 : 1,
});

/* ---- text filtering. Extend these lists (including other languages) as needed. ---- */
const STRONG = ['fuck', 'shit', 'cunt', 'nigg', 'porn'];
const WORDS = ['bitch', 'dick', 'pussy', 'slut', 'whore', 'fag', 'rape', 'nazi', 'asshole'];
const MASK = new RegExp(`\\b\\w*(?:${STRONG.join('|')})\\w*\\b|\\b(?:${WORDS.join('|')})s?\\b`, 'gi');
export const maskBad = t => t.replace(MASK, '***');
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
const LINK = /(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|gg|me|co|pk|ly|xyz|app|dev|info|ru|tk)\b\S*/gi;
export function cleanChat(t) {
  t = String(t ?? '').normalize('NFKC').replace(CONTROL, '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const noLinks = t.replace(LINK, '[link removed]');
  const masked = maskBad(noLinks);
  return { text: masked, flagged: masked !== t };
}
/* Display names: 3 to 20 letters, numbers, spaces and . _ ' - ; no profanity. */
export function cleanName(s) {
  s = String(s ?? '').normalize('NFKC').replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'-]{1,18}[\p{L}\p{N}]$/u.test(s)) return null;
  const squashed = s.toLowerCase().replace(/[^a-z]/g, '');
  if (maskBad(s) !== s || STRONG.some(w => squashed.includes(w))) return null;
  return s;
}
export const cleanText = (s, max) => maskBad(String(s ?? '').normalize('NFKC').replace(CONTROL, '').replace(/\s+/g, ' ').trim().slice(0, max));
