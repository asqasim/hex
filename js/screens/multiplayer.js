/* Multiplayer screens: lobby menu, public rooms and the room itself. All data comes from the server (js/net). */
const tmTxt = t => t ? t + 's timer' : 'no timer';

/* ---- connection test: tells the player (and us) exactly which step is broken ---- */
let DIAG = '', DIAGT = '';
const wsProbe = (path, ms = 8000) => new Promise(res => {
  const t0 = Date.now(); let done = false, ws;
  const end = (ok, msg) => { if (done) return; done = true; clearTimeout(tm); try { ws && ws.close(); } catch { } res({ ok, msg, ms: Date.now() - t0 }); };
  const tm = setTimeout(() => end(false, 'no answer after ' + ms / 1000 + ' s'), ms);
  try {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + path);
    ws.onmessage = () => end(true, 'connected');
    ws.onerror = () => end(false, 'the connection was refused or blocked');
    ws.onclose = e => end(false, 'closed at once (code ' + e.code + ')');
  } catch (e) { end(false, e.message); }
});
async function diagnose() {
  const rows = [], put = (ok, t) => { rows.push([ok, t]); paintDiag(rows); };
  put(null, 'Testing…'); rows.length = 0;
  let health = null;
  try {
    const t0 = Date.now(), r = await fetch('/api/health', { cache: 'no-store' }); health = await r.json();
    const bad = Object.entries(health.checks || {}).filter(([, v]) => !v.ok).map(([k, v]) => k + ': ' + v.error);
    put(health.ok, 'Game server: ' + (health.ok ? 'working (' + (Date.now() - t0) + ' ms)' : 'problem (' + bad.join('; ') + ')'));
    (health.notes || []).forEach(n => put(false, n));
  } catch (e) { put(false, 'Game server: cannot be reached (' + e.message + ')'); }
  const ws = await wsProbe('/ws/ping');
  put(ws.ok, 'Live connection (WebSocket): ' + (ws.ok ? 'working (' + ws.ms + ' ms)' : ws.msg));
  let http = false;
  try { const t0 = Date.now(), r = await fetch('/rt/ping', { method: 'POST', cache: 'no-store' }); http = r.ok; if (http) put(true, 'Compatibility connection (HTTPS): working (' + (Date.now() - t0) + ' ms)'); else put(false, 'Compatibility connection (HTTPS): status ' + r.status); }
  catch (e) { put(false, 'Compatibility connection (HTTPS): ' + e.message); }
  put(API.ok, 'Your session: ' + (API.ok ? 'signed in as ' + API.user.name : 'not signed in (' + (API.err || 'unknown reason') + ')'));
  put(Net.live, 'Lobby connection: ' + (Net.live ? 'live' : Net.lobby ? 'still connecting' : 'not connected'));
  put(navigator.onLine, 'Browser says you are ' + (navigator.onLine ? 'online' : 'offline'));
  let tip = 'Everything looks fine.';
  if (!health || !health.ok) tip = 'The game server itself has a problem. Please try again in a few minutes.';
  else if (!ws.ok && http) tip = 'Your network blocks live (WebSocket) connections, so the game uses its compatibility mode instead. Everything works, with slightly slower updates.';
  else if (!ws.ok) tip = 'Your network or browser is blocking live connections. Try another network (mobile data or a different Wi-Fi), turn off any VPN, proxy or ad blocker for this site, or try another browser.';
  else if (!API.ok) tip = 'The server is fine but your session did not start. Press "Try again".';
  else if (!Net.live) tip = 'Press "Reconnect" below. If it keeps failing, copy this report and send it to the developer.';
  put(null, tip);
}
function paintDiag(rows) {
  DIAG = rows.map(([k, t]) => k === null ? `<div style="margin-top:.4rem"><b>${esc(t)}</b></div>` : `<div>${k ? '✅' : '❌'} ${esc(t)}</div>`).join('');
  DIAGT = rows.map(([k, t]) => (k === null ? '' : k ? '[ok] ' : '[FAIL] ') + t).join('\n') + '\n' + navigator.userAgent + '\n' + location.host;
  showDiag();
}
function showDiag() { const d = $('#diag'); if (d && DIAG) d.innerHTML = DIAG + `<div class="row" style="margin-top:.5rem"><button onclick="try{navigator.clipboard.writeText(DIAGT);toast('Report copied')}catch{toast('Could not copy')}">Copy report</button></div>`; }
const netFoot = () => `<div class="card" style="max-width:480px;margin-top:1.2rem"><p class="mu" style="margin:0">${Net.live ? '● Connected to the lobby' + (Sock.wsOk === false ? ' (compatibility mode)' : '') : Net.lobby ? '● Connecting to the lobby…' : '● Lobby not connected'}</p><div class="row" style="margin-top:.6rem"><button onclick="diagnose()">Test connection</button>${Net.lobby ? '' : '<button class="p" onclick="Net.connectLobby();Net.refresh(true)">Reconnect</button>'}</div><div id="diag" class="mu" style="margin-top:.6rem"></div></div>`;

function onl() {
  const el = $('#s-online'); clearInterval(Net.qt);
  if (!API.ok) {
    const why = API.banned || (API.state === 'connecting' ? 'Connecting to the server…' : 'Multiplayer needs a connection to the Hex server.');
    el.innerHTML = `<h2>Multiplayer</h2><div class="card" style="max-width:480px"><p>${esc(why)}</p>${API.err && !API.banned && API.state !== 'connecting' ? `<p class="mu">${esc(API.err)}</p>` : ''}<p class="mu">The offline modes still work.</p><div class="row">${API.banned ? '' : '<button class="p" onclick="API.tries=0;API.retry()">Try again</button>'}<button onclick="diagnose()">Test connection</button><button onclick="show(\'home\')">Back to menu</button></div><div id="diag" class="mu" style="margin-top:.6rem"></div></div>`;
    showDiag();
    return;
  }
  if (!Net.lobby) Net.connectLobby();
  const keep = $('#code'), typed = keep ? keep.value : '', focused = keep && document.activeElement === keep;   // keep what the player is typing when the screen refreshes
  let body;
  if (Net.busy || Net.joining) {
    body = `<div class="card" style="max-width:480px"><h3>${Net.busy ? 'Creating your room…' : 'Joining room ' + esc(Net.joining) + '…'}</h3><p class="mu">This takes a few seconds.</p><div class="row"><button onclick="Net.leave(true);Net.busy=false;Net.refresh(true)">Cancel</button></div></div>`;
  } else if (Net.searching) {
    const t = Math.floor((Date.now() - Net.qAt) / 1000), late = t >= 20;
    body = `<div class="card" style="max-width:480px"><h3>Searching for an opponent…</h3><p class="mu" id="qel">${qTxt()}</p>${late
      ? `<p>No one has joined yet. While you wait you can:</p><div class="stack2">${opt(I.users, 'Open a public room', 'Anyone can join from the room list', 'Net.create(1)')}${opt(I.cpu, 'Play the computer', 'This stops the search', "setup('ai')")}</div>`
      : '<p class="mu">Most matches are found within a minute.</p>'}<div class="row" style="margin-top:.8rem"><button onclick="Net.cancelQuick()">Cancel search</button></div></div>`;
    Net.qt = setInterval(() => {
      if (!Net.searching || CUR !== 'online') return clearInterval(Net.qt);
      const q = $('#qel'); if (q) q.textContent = qTxt();
      if (Math.floor((Date.now() - Net.qAt) / 1000) === 20) onl();
    }, 1000);
  } else {
    const n = Net.rooms.length;
    body = `${opt(I.bolt, 'Quick play', 'Find an opponent at your level', 'Net.quick()')}${S.signed ? `<label><input type="checkbox" ${Net.rk ? 'checked' : ''} onchange="Net.rk=this.checked"> Ranked (counts for your rating)</label>` : ''}${opt(I.plus, 'Create private room', 'Get a code to share with friends', 'Net.create(0)')}${opt(I.users, 'Create public room', 'Listed so anyone can join', 'Net.create(1)')}${opt(I.users, 'Join public room', n + (n === 1 ? ' room' : ' rooms') + ' available', 'openRooms()')}<h3 style="margin-top:1.4rem">Have a code?</h3><div class="cmp"><input id="code" placeholder="Enter room code" autocapitalize="characters" onkeydown="if(event.key=='Enter')joinCode()"><button class="p" onclick="joinCode()">Join</button></div><div class="row" style="margin-top:1.2rem"><button onclick="show('board')">${I.cup}Leaderboard</button></div>`;
  }
  el.innerHTML = `<h2>Multiplayer</h2>${body}${netFoot()}`;
  if (typed && $('#code')) $('#code').value = typed;
  if (focused && $('#code')) $('#code').focus();
  showDiag();
}
const qTxt = () => `${Math.floor((Date.now() - Net.qAt) / 1000)} s · ${Net.online} online${Net.queued > 1 ? ' · ' + Net.queued + ' searching' : ''}`;
function renderRooms() {
  const rows = Net.rooms.map(r => `<div class="slot"><span class="pav2">${esc(r.host[0].toUpperCase())}</span><span><b>${esc(r.host)}</b><br><span class="mu">${r.n} × ${r.n} · ${tmTxt(r.tm)} · ${r.rk ? 'Ranked' : 'Casual'}</span></span><button class="p" onclick="Net.join('${r.code}')">Join</button></div>`).join('');
  $('#s-rooms').innerHTML = `<button class="back" onclick="show('online')">‹ Back</button><h2>Public rooms</h2><div class="rl">${rows || '<div class="card"><p>No open rooms right now.</p><p class="mu">Create a private room and send the code to a friend, or try Quick play.</p></div>'}</div>`;
}
function openRooms() { renderRooms(); show('rooms'); if (Net.lobby) Net.lobby.send({ t: 'list' }); }
function joinCode() {
  const c = $('#code').value.trim().toUpperCase().replace(/\s+/g, '');
  if (!/^HEX-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) return toast('Codes look like HEX-K7QP-92XM');
  Net.join(c);
}

/* ---- the room ---- */
const seatCard = (s, color) => `<div class="slot"><span class="pav2">${s ? avSvg(s.av) : '?'}</span><b>${s ? esc(s.name) : 'Waiting…'}</b><span class="mu">${dt(color == 'Red' ? '--r' : '--b')}${color}${s && s.kind != 'guest' ? ' · ' + s.rating : ''}</span><span class="rdy">${s ? (s.online ? (s.ready ? 'Ready' : 'Not ready') : 'Disconnected') : ''}</span></div>`;
function setRoom(k, v) {
  const r = RS.room, s = { ...r.s }; let pub = r.public, rk = r.rk;
  if (k == 'pub') pub = v; else if (k == 'rk') rk = v; else s[k] = v;
  Net.send({ t: 'settings', s, public: pub, rk });
}
function paintRoom() {
  if (!RS) return;
  const { room: r, you } = RS, host = you.seat === 0, me = r.seats[you.seat], typing = document.activeElement && document.activeElement.id == 'msg';
  const bothGoogle = r.seats[1] && r.seats.every(s => s.kind != 'guest');
  const settings = host ? `${fr('Board', stp('setRoom', r.s, 'n', SIZES, v => v + ' × ' + v))}${fr('Turn timer', stp('setRoom', r.s, 'tm', TIMES, tf))}${fr('Visibility', seg('setRoom', { pub: r.public }, 'pub', [[0, 'Private'], [1, 'Public']]))}${bothGoogle ? fr('Mode', seg('setRoom', { rk: r.rk }, 'rk', [[0, 'Casual'], [1, 'Ranked']])) : '<span class="mu">Ranked games need two signed-in players.</span>'}<label><input type="checkbox" ${r.s.swp ? 'checked' : ''} onchange="setRoom('swp',+this.checked)"> Swap rule</label>`
    : `<p>${r.s.n} × ${r.s.n} · ${tmTxt(r.s.tm)} · swap ${r.s.swp ? 'on' : 'off'} · ${r.rk ? 'ranked' : 'casual'} · ${r.public ? 'public' : 'private'}</p>`;
  const guestReady = r.seats[1] && r.seats[1].ready && r.seats[1].online, hint = host ? (!r.seats[1] ? 'Waiting for an opponent. Share the code or invite link.' : !r.seats[1].online ? r.seats[1].name + ' lost connection…' : !r.seats[1].ready ? 'Waiting for ' + r.seats[1].name + ' to press Ready.' : 'Ready to start.') : (me ? (me.ready ? 'Waiting for the host to start…' : 'Press Ready when you are.') : 'You are watching this room.');
  const action = host ? `<button class="p big" onclick="Net.send({t:'start'})" ${guestReady ? '' : 'disabled'}>Start game</button>` : me ? `<button class="p big" onclick="Net.send({t:'ready',v:${!me.ready}})">${me.ready ? 'Not ready' : "I'm ready"}</button>` : '';
  $('#s-room').innerHTML = `<div class="rh"><h2>Room</h2><button class="pill" onclick="copyCode()">${r.code} · copy</button><span class="pill">${r.spec} watching</span></div><div class="slots">${seatCard(r.seats[0], 'Red')}${seatCard(r.seats[1], 'Blue')}</div><p class="mu">${hint}</p><details class="card" open><summary>Game settings</summary>${settings}</details><div id="cslot"></div><div class="row">${action}<button onclick="shareRoom()">Invite</button><button onclick="show('online')">Leave</button>${host && r.seats[1] ? `<button class="danger" onclick="Net.send({t:'kick'})">Remove ${esc(r.seats[1].name)}</button>` : ''}</div>`;
  $('#cslot').append(chatEl());
  if (typing) $('#msg').focus();
}
function copyCode() { try { navigator.clipboard.writeText(RS.room.code); toast('Code copied'); } catch { toast(RS.room.code); } }
function shareRoom() {
  const url = location.origin + '/?room=' + RS.room.code;
  if (navigator.share) navigator.share({ title: 'Play Hex with me', text: 'Join my Hex room', url }).catch(() => { });
  else { try { navigator.clipboard.writeText(url); toast('Invite link copied'); } catch { toast(url); } }
}
