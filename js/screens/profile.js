/* Profile card, edit dialog and achievements. Server profile when online, local profile otherwise. */
const FL = { Pakistan: '🇵🇰', India: '🇮🇳', Japan: '🇯🇵', Germany: '🇩🇪', Brazil: '🇧🇷', Spain: '🇪🇸', USA: '🇺🇸', UK: '🇬🇧' };
const AV = Array.from({ length: 8 }, (_, i) => 'a' + i);
let pa;   // avatar picked in the edit dialog
const streak = () => { let b = 0, c = 0; ST.filter(x => x.mode == 'ai').forEach(x => { c = x.win ? c + 1 : 0; b = Math.max(b, c); }); return b; }, W = () => ST.filter(x => x.win);
const ACH = [['First game', () => ST.length > 0], ['10 games played', () => ST.length >= 10], ['Five wins vs the computer', () => W().length >= 5], ['Three wins in a row', () => streak() >= 3], ['Beat Hard or Expert', () => W().some(x => x.lvl >= 2)], ['Win on a 19x19 board', () => W().some(x => x.n == 19)], ['Play a two-player game', () => ST.some(x => x.mode == 'local')]];

function profile() {
  const u = API.ok ? API.user : null, g = u ? u.games : ST.length, wn = u ? u.wins : W().length;
  const tile = (k, v) => `<div class="tile"><b>${v}</b><span class="mu">${k}</span></div>`;
  const bd = ACH.map(a => `<span style="opacity:${a[1]() ? 1 : .4}">${a[1]() ? I.star : I.star0} ${a[0]}</span>`).join('<br>');
  const acct = !API.ok ? '<p class="mu">Offline: your profile is stored on this device.</p>' : S.signed ? '<button onclick="API.signOut()">Sign out</button>' : '<p class="mu">Create an account to keep your rating and appear on the leaderboard.</p><div class="row"><button class="p" onclick="authDialog(\'up\')">Create account</button><button onclick="authDialog(\'in\')">Sign in</button><div id="gbtn"></div></div>';
  $('#s-profile').innerHTML = `<h2>Profile</h2><div class="card pc"><button class="ed" title="Edit profile" aria-label="Edit profile" onclick="editP()">${I.pen}</button><div class="pav">${avSvg(S.av)}</div><h2 style="margin:0">${esc(S.name)}</h2><p class="mu">${S.hc ? '' : (FL[S.country] || '') + ' ' + esc(S.country || '') + ' · '}Joined ${new Date(S.joined).toLocaleDateString()} · ${S.signed ? 'Account' : 'Guest'}</p><p>${esc(S.bio) || '<span class="mu">No bio yet.</span>'}</p><div class="tiles">${tile(u ? 'Online games' : 'Played', g)}${tile('Won', wn)}${tile('Win rate', g ? Math.round(wn / g * 100) + '%' : '-')}${tile('Rating', u && u.kind != 'guest' ? u.rating : 'Unranked')}</div><h3 style="margin-top:1rem">Achievements</h3><p class="mu">${bd}</p><div class="row" style="margin-top:1rem"><button onclick="show('stats')">Offline stats</button></div><div style="margin-top:1rem">${acct}</div></div>`;
  API.googleButton($('#gbtn'));
}
function editP() {
  let m = $('#ed'); if (!m) { m = document.createElement('div'); m.id = 'ed'; m.className = 'ovl'; m.onclick = e => e.target == m && m.classList.remove('on'); document.body.append(m); }
  pa = S.av;
  m.innerHTML = `<div class="card" style="width:min(420px,100%)"><h2>Edit profile</h2><label>Avatar</label><div class="row">${AV.map(a => `<button type="button" data-a="${a}" class="${a == pa ? 'p' : ''}">${avSvg(a)}</button>`).join('')}</div><label>Display name</label><input id="en" maxlength="20" value="${esc(S.name)}"><label>Country</label><select id="ec"><option value="">Not set</option>${Object.keys(FL).map(c => `<option ${c == S.country ? 'selected' : ''}>${c}</option>`).join('')}</select><label>Bio</label><textarea id="eb" maxlength="120" rows="2">${esc(S.bio)}</textarea><label><input type="checkbox" id="eh" ${S.hc ? 'checked' : ''}> Hide my country</label><div class="row" style="margin-top:1rem"><button class="p" onclick="saveP()">Save</button><button onclick="$('#ed').classList.remove('on')">Cancel</button></div></div>`;
  m.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { pa = b.dataset.a; m.querySelectorAll('[data-a]').forEach(x => x.classList.toggle('p', x == b)); });
  m.classList.add('on');
}
async function saveP() {
  const f = { name: $('#en').value.trim(), country: $('#ec').value, bio: $('#eb').value, avatar: pa, hideCountry: $('#eh').checked };
  if (API.ok) { try { await API.patch(f); } catch (e) { return toast(e.message); } }
  else { Object.assign(S, { name: f.name || 'Player', country: f.country, bio: f.bio, av: pa, hc: f.hideCountry }); sv(); }
  $('#ed').classList.remove('on'); profile(); np(); toast('Profile saved');
}
