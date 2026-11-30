/* Small shared helpers: encoding, tokens, ids, text filtering, settings validation. */
export const enc = new TextEncoder(), dec = new TextDecoder();
export const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const fail = (status, error, message) => json({ error, message }, status);

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no look-alikes
export const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ALPHA[x % 32]).join('');
export const roomCode = () => `HEX-${rnd(4)}-${rnd(4)}`;
export const CODE_RE = /^HEX-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

export const digest = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const safeEq = (a, b) => { const x = enc.encode(a), y = enc.encode(b); if (x.length !== y.length) return false; let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; };
export const cleanEmail = s => { s = String(s ?? '').trim().toLowerCase(); return s.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? s : null; };
export const sha = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s))).slice(0, 22);
const hkey = (secret, use) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [use]);
export const sign = async (secret, data) => b64u(await crypto.subtle.sign('HMAC', await hkey(secret, 'sign'), enc.encode(data)));
export const check = async (secret, data, sig) => crypto.subtle.verify('HMAC', await hkey(secret, 'verify'), unb64u(sig), enc.encode(data));

export const SIZES = [7, 9, 11, 13, 14, 19];
export const TIMES = [0, 10, 15, 20, 30, 45, 60, 90, 120];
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
