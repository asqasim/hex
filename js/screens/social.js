/* Leaderboard (live from the server) and the admin dashboard. */
let lt = 'Global';
async function board(p = '') {   // p: id prefix of the containers (#<p>lt tabs, #<p>lb table)
  const tabs = ['Global', 'Weekly'].concat(S.country ? ['My country'] : []);
  if (!$('#' + p + 'lt')) return;
  $('#' + p + 'lt').innerHTML = tabs.map(t => `<button class="${t == lt ? 'on' : ''}" onclick="lt='${t}';board('${p}')">${t}</button>`).join('');
  const T = $('#' + p + 'lb');
  if (!API.ok) { T.innerHTML = '<tr><td class="mu">The leaderboard needs a connection to the server.'; return; }
  T.innerHTML = '<tr><td class="mu">Loading…';
  try {
    const { rows } = await API.call('GET', '/api/leaderboard?scope=' + (lt == 'Weekly' ? 'weekly' : 'global') + (lt == 'My country' ? '&country=' + encodeURIComponent(S.country) : ''));
    T.innerHTML = rows.length ? '<tr><th>#<th>Player<th>Rating<th>Wins</tr>' + rows.map(r => `<tr${API.user && r.id == API.user.id ? ' style="font-weight:700"' : ''}><td>${r.rank}<td><span class="plk" data-uid="${esc(r.id)}">${esc(r.name)}</span>${flag(r.country)}<td>${r.rating}<td>${r.wins}</tr>`).join('') : '<tr><td class="mu">No ranked games yet. Sign in and play a ranked game to appear here.';
  } catch (e) { T.innerHTML = '<tr><td class="mu">' + esc(e.message); }
}
async function admin() {
  const el = $('#ad');
  if (!API.ok || !API.user.admin) { el.innerHTML = '<div class="card">Admins only.</div>'; return; }
  try {
    const s = await API.call('GET', '/api/admin/stats'), r = (await API.call('GET', '/api/admin/reports')).rows;
    const K = [['Online now', s.online], ['Visits today', s.visitsToday], ['Unique today', s.uniquesToday], ['Games today', s.gamesToday], ['Signups today', s.signupsToday], ['Players', s.users]];
    el.innerHTML = '<div class="g2">' + K.map(k => `<div class="card"><h3>${k[0]}</h3><b style="font-size:1.6rem">${k[1]}</b></div>`).join('') + '</div><div class="card" style="margin-top:1rem"><h3>Open reports</h3><table>' + (r.length ? r.map(x => `<tr><td>${esc(x.target_name || x.target)}<td class="mu">${esc(x.reason || '')}<td><button onclick="banUser('${x.target}',24)">Suspend 24h</button></tr>`).join('') : '<tr><td class="mu">No open reports.') + '</table></div>';
  } catch (e) { el.innerHTML = '<div class="card">' + esc(e.message) + '</div>'; }
}
async function banUser(id, hours) { try { await API.call('POST', '/api/admin/ban', { uid: id, hours, reason: 'Admin action' }); toast(hours ? 'Suspended' : 'Reinstated'); admin(); } catch (e) { toast(e.message); } }
