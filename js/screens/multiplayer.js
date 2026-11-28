/* Multiplayer screens: lobby menu, public rooms and the room itself. All data comes from the server (js/net). */
const tmTxt = t => t ? t + 's timer' : 'no timer';

function onl() {
  const el = $('#s-online');
  if (!API.ok) {
    el.innerHTML = `<h2>Multiplayer</h2><div class="card" style="max-width:480px"><p>${esc(API.banned || (API.state === 'connecting' ? 'Connecting to the server…' : 'Multiplayer needs a connection to the Hex server.'))}</p><p class="mu">The offline modes still work.</p><button class="p" onclick="show('home')">Back to menu</button></div>`;
    return;
  }
  Net.connectLobby();
  const n = Net.rooms.length, keep = $('#code'), typed = keep ? keep.value : '', focused = keep && document.activeElement === keep;   // keep what the player is typing when the list refreshes
  el.innerHTML = `<h2>Multiplayer</h2>${opt(I.bolt, 'Quick play', Net.searching ? 'Searching for an opponent… tap to cancel' : 'Find an opponent at your level', 'Net.quick()')}${S.signed ? `<label><input type="checkbox" ${Net.rk ? 'checked' : ''} onchange="Net.rk=this.checked"> Ranked (counts for your rating)</label>` : ''}${opt(I.plus, 'Create private room', 'Get a code to share with friends', 'Net.create()')}${opt(I.users, 'Join public room', n + (n === 1 ? ' room' : ' rooms') + ' available', 'openRooms()')}<h3 style="margin-top:1.4rem">Have a code?</h3><div class="cmp"><input id="code" placeholder="Enter room code" autocapitalize="characters" onkeydown="if(event.key=='Enter')joinCode()"><button class="p" onclick="joinCode()">Join</button></div><div class="row" style="margin-top:1.2rem"><button onclick="show('board')">${I.cup}Leaderboard</button></div>`;
  if (typed) $('#code').value = typed;
  if (focused) $('#code').focus();
}
function renderRooms() {
  const rows = Net.rooms.map(r => `<div class="slot"><span class="pav2">${esc(r.host[0].toUpperCase())}</span><span><b>${esc(r.host)}</b><br><span class="mu">${r.n} × ${r.n} · ${tmTxt(r.tm)} · ${r.rk ? 'Ranked' : 'Casual'}</span></span><button class="p" onclick="Net.join('${r.code}')">Join</button></div>`).join('');
  $('#s-rooms').innerHTML = `<button class="back" onclick="show('online')">‹ Back</button><h2>Public rooms</h2><div class="rl">${rows || '<div class="card"><p>No open rooms right now.</p><p class="mu">Create a private room and send the code to a friend, or try Quick play.</p></div>'}</div>`;
}
function openRooms() { renderRooms(); show('rooms'); if (Net.lobby) Net.lobby.send({ t: 'list' }); }
function joinCode() {
  const c = $('#code').value.trim().toUpperCase();
  if (!/^HEX-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) return toast('Codes look like HEX-K7QP-92XM');
  Net.join(c);
}

/* ---- the room ---- */
const seatCard = (s, color) => `<div class="slot"><span class="pav2">${s ? avSvg(s.av) : '?'}</span><b>${s ? esc(s.name) : 'Waiting…'}</b><span class="mu">${dt(color == 'Red' ? '--r' : '--b')}${color}${s && s.kind == 'google' ? ' · ' + s.rating : ''}</span><span class="rdy">${s ? (s.online ? (s.ready ? 'Ready' : 'Not ready') : 'Disconnected') : ''}</span></div>`;
function setRoom(k, v) {
  const r = RS.room, s = { ...r.s }; let pub = r.public, rk = r.rk;
  if (k == 'pub') pub = v; else if (k == 'rk') rk = v; else s[k] = v;
  Net.send({ t: 'settings', s, public: pub, rk });
}
function paintRoom() {
  if (!RS) return;
  const { room: r, you } = RS, host = you.seat === 0, me = r.seats[you.seat], typing = document.activeElement && document.activeElement.id == 'msg';
  const bothGoogle = r.seats[1] && r.seats.every(s => s.kind == 'google');
  const settings = host ? `${fr('Board', stp('setRoom', r.s, 'n', SIZES, v => v + ' × ' + v))}${fr('Turn timer', stp('setRoom', r.s, 'tm', TIMES, tf))}${fr('Visibility', seg('setRoom', { pub: r.public }, 'pub', [[0, 'Private'], [1, 'Public']]))}${bothGoogle ? fr('Mode', seg('setRoom', { rk: r.rk }, 'rk', [[0, 'Casual'], [1, 'Ranked']])) : '<span class="mu">Ranked games need two signed-in players.</span>'}<label><input type="checkbox" ${r.s.swp ? 'checked' : ''} onchange="setRoom('swp',+this.checked)"> Swap rule</label>`
    : `<p>${r.s.n} × ${r.s.n} · ${tmTxt(r.s.tm)} · swap ${r.s.swp ? 'on' : 'off'} · ${r.rk ? 'ranked' : 'casual'} · ${r.public ? 'public' : 'private'}</p>`;
  const action = host ? `<button class="p big" onclick="Net.send({t:'start'})" ${r.seats[1] && r.seats[1].ready ? '' : 'disabled'}>Start game</button>` : me ? `<button class="p big" onclick="Net.send({t:'ready',v:${!me.ready}})">${me.ready ? 'Not ready' : "I'm ready"}</button>` : '';
  $('#s-room').innerHTML = `<div class="rh"><h2>Room</h2><button class="pill" onclick="copyCode()">${r.code} · copy</button><span class="pill">${r.spec} watching</span></div><div class="slots">${seatCard(r.seats[0], 'Red')}${seatCard(r.seats[1], 'Blue')}</div><details class="card" open><summary>Game settings</summary>${settings}</details><div id="cslot"></div><div class="row">${action}<button onclick="shareRoom()">Invite</button><button onclick="show('online')">Leave</button>${host && r.seats[1] ? `<button class="danger" onclick="Net.send({t:'kick'})">Remove ${esc(r.seats[1].name)}</button>` : ''}</div>`;
  $('#cslot').append(chatEl());
  if (typing) $('#msg').focus();
}
function copyCode() { try { navigator.clipboard.writeText(RS.room.code); toast('Code copied'); } catch { toast(RS.room.code); } }
function shareRoom() {
  const url = location.origin + '/?room=' + RS.room.code;
  if (navigator.share) navigator.share({ title: 'Play Hex with me', text: 'Join my Hex room', url }).catch(() => { });
  else { try { navigator.clipboard.writeText(url); toast('Invite link copied'); } catch { toast(url); } }
}
