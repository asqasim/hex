/* Backend client: session (guest or Google), profile and a small REST helper.
   If the server cannot be reached (for example the page is opened from disk), API.ok stays false
   and every offline mode keeps working. */
const loadScript = (src, cb) => { if (loadScript[src]) return cb(); const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => { loadScript[src] = 1; cb(); }; document.head.append(s); };
/* Cloudflare Turnstile: invisible human check, only used when the server has a site key configured. */
const captcha = key => !key ? Promise.resolve('') : new Promise(res => {
  loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js', () => { const d = document.createElement('div'); document.body.append(d); turnstile.render(d, { sitekey: key, appearance: 'interaction-only', callback: t => res(t), 'error-callback': () => res('') }); });
  setTimeout(() => res(''), 15000);
});

/* Password stretching happens here, in the browser: PBKDF2 (600,000 rounds) with the email as salt. Only the result
   is sent, never the password, and the server stores a hash of it. The free Workers plan allows 10 ms of CPU per
   request, far too little to do this work on the server. */
async function kdf(email, pw) {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('hex-game:' + email), iterations: 600000 }, k, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const API = {
  ok: false, state: 'connecting', cfg: {}, token: null, user: null, banned: '', err: '', tries: 0,
  async call(method, path, body) {
    let r;
    try { r = await fetch(path, { method, headers: { 'content-type': 'application/json', ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
    catch { const e = new Error('Cannot reach the game server. Check your internet connection.'); e.status = 0; e.code = 'network'; throw e; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.message || 'Something went wrong. Please try again.'); e.status = r.status; e.code = j.error; throw e; }
    return j;
  },
  /* The server is the source of truth for name, avatar, country and bio once we are online. */
  setUser(u, token) {
    if (token) { this.token = token; LS.set('auth', { token }); }
    this.user = u;
    Object.assign(S, { name: u.name, av: u.avatar, country: u.country || '', bio: u.bio || '', hc: u.hideCountry, signed: u.kind !== 'guest', joined: u.created }); sv();
  },
  clear() { this.token = null; this.user = null; LS.set('auth', null); },
  async newGuest() { const j = await this.call('POST', '/api/guest', { ts: await captcha(this.cfg.turnstileSiteKey) }); this.setUser(j.user, j.token); },
  /* Connects to the server. Never throws: on failure the app stays usable offline, `err` says why, and a few quiet
     retries follow (back-off 3 s, 6 s, 12 s ... up to 30 s) so a short network hiccup does not leave a whole session offline. */
  async boot() {
    this.state = 'connecting';
    try { await this.connect(); this.err = ''; this.tries = 0; }
    catch (e) { this.err = (e && e.message) || 'Could not reach the game server.'; console.warn('Server connection failed:', e); }
    this.state = this.ok ? 'ok' : 'offline';
    if (!this.ok && !this.banned) this.later();
    return this.ok;
  },
  later() { clearTimeout(this.rt); if (this.tries >= 8) return; this.rt = setTimeout(() => this.retry(), Math.min(30000, 3000 * 2 ** this.tries++)); },
  async retry() {
    clearTimeout(this.rt); if (this.ok) return true;
    this.state = 'connecting'; refreshHome(); if (CUR === 'online') onl();
    const ok = await this.boot(); np(); refreshHome();
    if (ok) Net.start();
    if (CUR === 'online') onl();
    return ok;
  },
  /* The server no longer accepts our session. A guest simply gets a fresh guest identity; a signed-in player must sign in again. */
  async reauth() { if (this.user && this.user.kind !== 'guest') return false; try { this.clear(); await this.newGuest(); return true; } catch { return false; } },
  async connect() {
    const c = await fetch('/api/config').catch(() => null);
    if (!c) throw new Error('Cannot reach the game server. Check your internet connection.');
    if (!c.ok || !(c.headers.get('content-type') || '').includes('json')) throw new Error('The game server is not answering (status ' + c.status + ').');
    this.cfg = await c.json();
    const saved = LS.get('auth', null);
    if (saved && saved.token) {
      this.token = saved.token;
      try { this.setUser((await this.call('GET', '/api/me')).user); }
      catch (e) { if (e.status === 403) { this.banned = e.message; return; } if (e.status === 401) this.clear(); else throw e; }
    }
    if (!this.user) await this.newGuest();
    this.ok = true;
    if (!sessionStorage.getItem('hexHit')) { sessionStorage.setItem('hexHit', 1); this.call('POST', '/api/hit', { ref: document.referrer.slice(0, 100) }).catch(() => { }); }
  },
  async patch(fields) { this.setUser((await this.call('PATCH', '/api/me', fields)).user); },
  async after(j) { this.setUser(j.user, j.token); Net.reconnect(); },
  async register(email, pw, name) { const j = await this.call('POST', '/api/register', { email, name, key: await kdf(email, pw), ts: await captcha(this.cfg.turnstileSiteKey) }); await this.after(j); return j.recovery; },
  async loginEmail(email, pw) { await this.after(await this.call('POST', '/api/login/email', { email, key: await kdf(email, pw) })); },
  async reset(email, code, pw) { const j = await this.call('POST', '/api/reset', { email, code, key: await kdf(email, pw) }); await this.after(j); return j.recovery; },
  /* Google sign-in is built but switched off until GOOGLE_CLIENT_ID is set. */
  googleButton(el) {
    const id = this.cfg.googleClientId; if (!id || !el) return;
    loadScript('https://accounts.google.com/gsi/client', () => { google.accounts.id.initialize({ client_id: id, callback: r => API.google(r.credential) }); google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill' }); });
  },
  async google(credential) {
    try { const j = await this.call('POST', '/api/login/google', { credential }); this.setUser(j.user, j.token); Net.reconnect(); toast('Signed in as ' + j.user.name); if (CUR !== 'game') show(CUR); }
    catch (e) { toast(e.message); }
  },
  async signOut() {
    this.clear(); Net.disconnect();
    try { await this.newGuest(); Net.connectLobby(); } catch { this.ok = false; this.state = 'offline'; }
    toast('Signed out'); show(CUR);
  },
};
