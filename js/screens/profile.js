/* Player card: a small floating window with the essentials (avatar, name, flag, level, record, bio).
   Every name in the game opens one (data-uid); your own card also holds Edit, Stats and the account buttons.
   Levels: every game played is worth 10 XP and every win another 10. Level n starts at 50 * (n-1)^2 XP, so the first levels come quickly. */
const W = () => ST.filter(x => x.win);
const lvInfo = (g, w) => { const xp = 10 * (g + w), n = Math.min(99, 1 + Math.floor(Math.sqrt(xp / 50))), lo = 50 * (n - 1) ** 2, hi = 50 * n ** 2; return { n, xp, lo, hi, pct: n >= 99 ? 100 : Math.round((xp - lo) / (hi - lo) * 100) }; };
/* Your own totals: online games (from the server) plus the games you played on this device. */
const mine = () => ({ g: ST.length + (API.user ? API.user.games : 0), w: W().length + (API.user ? API.user.wins : 0) });
let pa;   // avatar picked in the edit form

const pfEl = () => $('#pf');
function pfClose() { const m = pfEl(); m.classList.remove('on'); m.innerHTML = ''; }
function pfOpen(html) { const m = pfEl(); m.innerHTML = html; m.onclick = e => { if (e.target === m) pfClose(); }; m.classList.add('on'); }

/* Opens a player's card: 'me' (or your own id) shows yours at once, anyone else is fetched from the server. */
async function pf(who) {
  if (!who || who === 'me' || (API.user && who === API.user.id)) return pfView({
    self: 1, name: S.name, av: S.av, cc: S.hc ? '' : S.country, bio: S.bio, joined: S.joined, guest: !S.signed, ...mine(),
    rating: API.user && API.user.kind !== 'guest' ? API.user.rating : null });
  if (!API.ok) return toast('Profiles are available when you are online.');
  pfOpen('<div class="card pf"><p class="mu" style="margin:1rem 0;text-align:center">Loading…</p></div>');
  try {
    const u = (await API.call('GET', '/api/profile/' + encodeURIComponent(who))).user;
    if (pfEl().classList.contains('on')) pfView({ name: u.name, av: u.avatar, cc: u.country, bio: u.bio, joined: u.created, guest: u.kind === 'guest', g: u.games, w: u.wins, rating: u.kind !== 'guest' ? u.rating : null });
  } catch (e) { pfClose(); toast(e.message); }
}

function pfView(d) {
  const L = lvInfo(d.g, d.w), tile = (k, v) => `<div class="tile"><b>${v}</b><span class="mu">${k}</span></div>`;
  const acct = !d.self ? '' : !API.ok ? '<p class="mu pf-n">Offline: your profile is stored on this device.</p>'
    : S.signed ? '<button onclick="pfClose();API.signOut()">Sign out</button>'
    : '<p class="mu pf-n">Create an account to keep your rating and appear on the leaderboard.</p><div class="row"><button class="p" onclick="pfClose();authDialog(\'up\')">Create account</button><button onclick="pfClose();authDialog(\'in\')">Sign in</button><div id="gbtn"></div></div>';
  pfOpen(`<div class="card pf" role="dialog" aria-label="Player profile">
    <button class="x" aria-label="Close" onclick="pfClose()">&#10005;</button>
    <div class="pf-h">${avSvg(d.av)}<div><h2>${esc(d.name)}${flag(d.cc)}</h2><p class="mu">${d.guest ? 'Guest' : 'Player'} · Joined ${new Date(d.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</p></div></div>
    <div class="pf-l"><b>Level ${L.n}</b><i class="bar"><b style="width:${L.pct}%"></b></i><span class="mu">${L.xp - L.lo} / ${L.hi - L.lo} XP</span></div>
    <div class="tiles">${tile('Games', d.g)}${tile('Won', d.w)}${tile('Win rate', d.g ? Math.round(d.w / d.g * 100) + '%' : '-')}${tile('Rating', d.rating == null ? '-' : d.rating)}</div>
    ${d.bio ? `<p class="pf-b">${esc(d.bio)}</p>` : ''}
    ${d.self ? `<div class="row pf-a"><button class="p" onclick="pfEdit()">Edit profile</button><button onclick="pfClose();show('stats')">Offline stats</button></div><div class="pf-c">${acct}</div>` : ''}
  </div>`);
  if (d.self && API.ok && !S.signed) API.googleButton($('#gbtn'));
}

function pfEdit() {
  pa = S.av;
  pfOpen(`<div class="card pf" role="dialog" aria-label="Edit profile">
    <button class="x" aria-label="Close" onclick="pfClose()">&#10005;</button>
    <h2 style="margin:0 0 .5rem">Edit profile</h2>
    <label><span>Avatar <span class="mu">· ${AV_N} to choose from</span></span><button type="button" class="lnk" onclick="pfPick('a'+Math.floor(Math.random()*AV_N))">Random</button></label>
    <div class="avg">${AV.map(a => `<button type="button" data-a="${a}" aria-label="Avatar ${+a.slice(1) + 1}" class="${a == pa ? 'p' : ''}">${avSvg(a, 1)}</button>`).join('')}</div>
    <label>Display name</label><input id="en" maxlength="20" value="${esc(S.name)}">
    <label>Country</label><select id="ec"><option value="">Not set</option>${Object.keys(CC).map(c => `<option ${c == S.country ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <label>Bio</label><textarea id="eb" maxlength="120" rows="2">${esc(S.bio)}</textarea>
    <label class="chk"><input type="checkbox" id="eh" ${S.hc ? 'checked' : ''}> Hide my country</label>
    <div class="row" style="margin-top:.8rem"><button class="p" onclick="saveP()">Save</button><button onclick="pf('me')">Cancel</button></div></div>`);
  pfEl().querySelectorAll('[data-a]').forEach(b => b.onclick = () => pfPick(b.dataset.a));
  const sel = pfEl().querySelector('[data-a].p'); if (sel) sel.scrollIntoView({ block: 'center' });
}
function pfPick(a) { pa = a; pfEl().querySelectorAll('[data-a]').forEach(x => { x.classList.toggle('p', x.dataset.a == a); if (x.dataset.a == a) x.scrollIntoView({ block: 'nearest' }); }); }

async function saveP() {
  const f = { name: $('#en').value.trim(), country: $('#ec').value, bio: $('#eb').value, avatar: pa, hideCountry: $('#eh').checked };
  if (API.ok) { try { await API.patch(f); } catch (e) { return toast(e.message); } }
  else { Object.assign(S, { name: f.name || 'Player', country: f.country, bio: f.bio, av: pa, hc: f.hideCountry }); sv(); }
  np(); pf('me'); toast('Profile saved');
}

/* Any element with data-uid opens that player's card. */
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-uid]'); if (t && t.dataset.uid) pf(t.dataset.uid); });
