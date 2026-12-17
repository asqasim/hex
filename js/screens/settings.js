/* Settings: tabbed (Sound, Gameplay, Account, Data). */
let STab = 'Sound'; const sw = (t, k, d) => `<label><input type="checkbox" ${(S[k] === undefined ? d : S[k]) ? 'checked' : ''} onchange="S.${k}=this.checked;sv()"> ${t}</label>`;
const TABS = {
  Sound: () => `<label>Volume</label><input type="range" min="0" max="1" step=".05" value="${S.vol}" oninput="S.vol=+this.value;sv()">${sw('Sound effects', 'sfx', 1)}${sw('Vibrate on moves (phones)', 'hap', 1)}`,
  Gameplay: () => `${sw('Mark the last move', 'last', 1)}${sw('Confirm before resigning', 'cr', 1)}`,
  Account: () => !API.ok ? '<p>Offline: accounts are available when the server is reachable.</p>' : S.signed
    ? `<p>Signed in as <b>${esc(S.name)}</b>${API.user.email ? ' (' + esc(API.user.email) + ')' : ''}.</p><p class="mu">Your player ID: <code>${esc(API.user.id)}</code></p><div class="row"><button onclick="API.signOut()">Sign out</button><button onclick="show('profile')">Edit profile</button></div>`
    : '<p>Playing as a guest. Create an account to keep your rating and appear on the leaderboard.</p><div class="row"><button class="p" onclick="authDialog(\'up\')">Create account</button><button onclick="authDialog(\'in\')">Sign in</button><div id="gbtn2"></div></div>',
  Data: () => `<p class="mu">Offline stats and settings live only on this device.</p><div class="row"><button onclick="if(confirm('Clear all offline stats?')){ST=[];LS.set('st',ST);toast('Stats cleared')}">Clear stats</button><button onclick="S.vol=.5;S.sfx=true;S.last=true;S.hap=true;S.cr=true;sv();settings()">Reset settings</button>${API.ok && API.user.admin ? '<button onclick="show(\'admin\')">Admin dashboard</button>' : ''}${API.ok ? '<button class="danger" onclick="deleteAccount()">Delete my account</button>' : ''}</div>`,
};
function settings() {
  $('#s-settings').innerHTML = `<h2>Settings</h2><div class="tabbar" role="tablist">${Object.keys(TABS).map(t => `<button role="tab" aria-selected="${t == STab}" class="${t == STab ? 'on' : ''}" onclick="STab='${t}';settings()">${t}</button>`).join('')}</div><div class="tabpanel" role="tabpanel">${TABS[STab]()}</div>`;
  API.googleButton($('#gbtn2'));
}
async function deleteAccount() {
  if (!confirm('Delete your account and its data? This cannot be undone.')) return;
  try { await API.call('DELETE', '/api/me'); } catch (e) { return toast(e.message); }
  API.clear(); Net.disconnect(); toast('Account deleted'); await API.signOut().catch(() => { });
}
