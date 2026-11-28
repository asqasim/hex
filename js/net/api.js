/* Backend client: session (guest or Google), profile and a small REST helper.
   If the server cannot be reached (for example the page is opened from disk), API.ok stays false
   and every offline mode keeps working. */
const loadScript = (src, cb) => { if (loadScript[src]) return cb(); const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => { loadScript[src] = 1; cb(); }; document.head.append(s); };
/* Cloudflare Turnstile: invisible human check, only used when the server has a site key configured. */
const captcha = key => !key ? Promise.resolve('') : new Promise(res => {
  loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js', () => { const d = document.createElement('div'); document.body.append(d); turnstile.render(d, { sitekey: key, appearance: 'interaction-only', callback: t => res(t), 'error-callback': () => res('') }); });
  setTimeout(() => res(''), 15000);
});

const API = {
  ok: false, state: 'connecting', cfg: {}, token: null, user: null, banned: '',
  async call(method, path, body) {
    const r = await fetch(path, { method, headers: { 'content-type': 'application/json', ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.message || 'Something went wrong. Please try again.'); e.status = r.status; e.code = j.error; throw e; }
    return j;
  },
  /* The server is the source of truth for name, avatar, country and bio once we are online. */
  setUser(u, token) {
    if (token) { this.token = token; LS.set('auth', { token }); }
    this.user = u;
    Object.assign(S, { name: u.name, av: u.avatar, country: u.country || '', bio: u.bio || '', hc: u.hideCountry, signed: u.kind === 'google', joined: u.created }); sv();
  },
  clear() { this.token = null; this.user = null; LS.set('auth', null); },
  async newGuest() { const j = await this.call('POST', '/api/guest', { ts: await captcha(this.cfg.turnstileSiteKey) }); this.setUser(j.user, j.token); },
  async boot() { try { await this.connect(); } catch { } this.state = this.ok ? 'ok' : 'offline'; },
  async connect() {
    const c = await fetch('/api/config');
    if (!c.ok || !(c.headers.get('content-type') || '').includes('json')) return;
    this.cfg = await c.json();
    const saved = LS.get('auth', null);
    if (saved && saved.token) {
      this.token = saved.token;
      try { this.setUser((await this.call('GET', '/api/me')).user); }
      catch (e) { if (e.status === 403) { this.banned = e.message; return; } if (e.status === 401) this.clear(); else return; }
    }
    if (!this.user) await this.newGuest();
    this.ok = true;
    if (!sessionStorage.getItem('hexHit')) { sessionStorage.setItem('hexHit', 1); this.call('POST', '/api/hit', { ref: document.referrer.slice(0, 100) }).catch(() => { }); }
  },
  async patch(fields) { this.setUser((await this.call('PATCH', '/api/me', fields)).user); },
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
