/* Multiplayer screen: tabs (Lobbies / Friends / Leaderboard). All data comes from the server (js/net).
   Lobbies is a two-pane view: the room list on the left, and on the right one panel that holds everything you do
   (menu -> create form / searching / joining -> your room with its chat). Switching panels never leaves the screen,
   so the list of other rooms stays visible. Only when the game starts does the screen change (full-screen game). */
const tmTxt = t => t ? t + 's timer' : 'no timer';
let RC = { pub: 1, n: 11, tm: 0, swp: 1, rk: 0, ...LS.get('rc', {}) };      // rules last used in the Create Room dialog
const canRank = () => !!(API.ok && API.user && API.user.kind !== 'guest');
const MPTABS = [['lobbies', 'Lobbies'], ['friends', 'Friends'], ['board', 'Leaderboard']];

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
const netText = () => Net.live ? 'Connected' + (Sock.wsOk === false ? ' (compatibility mode)' : '') : Net.lobby ? 'Connecting to the lobby…' : 'Lobby not connected';
function mpTab(t) { Net.tab = t; Net.dlg = false; onl(); }
function mpSel(c) { Net.sel = c; document.querySelectorAll('#s-online tr[data-c]').forEach(r => r.classList.toggle('sel', r.dataset.c === c)); }
/* Opening a room from the list closes the one you are in first, so you can look around and move at any time. */
function mpOpen(c) {
  if (Net.busy || Net.joining || (RS && RS.room.code === c)) return;
  if (Net.room) Net.leave();
  Net.note = ''; Net.join(c);
}
/* Create Room form (shown in the right-hand panel). `on` opens or closes it; `pub` presets public/private. */
function mpForm(on, pub) {
  if (on && Net.searching) Net.cancelQuick();
  if (pub !== undefined) RC.pub = pub;
  Net.note = ''; Net.dlg = on; onl();
  if (on) { const f = $('#rc-n'); if (f) f.focus(); }
}
function rcSet(k, v) { RC[k] = v; LS.set('rc', RC); }
function rcCreate() { LS.set('rc', RC); Net.create(RC.pub, RC); }
/* Closes your room (host) or leaves it (guest) and returns the panel to the menu. */
function roomLeave() { Net.leave(); Net.refresh(true); }
const inLobbyRoom = () => !!(Net.room && RS && RS.room.phase === 'lobby');

/* The Create Room form: visibility and every rule are chosen here; nothing is created until Create is pressed. */
function createForm() {
  const o = (list, cur, fmt) => list.map(v => `<option value="${v}" ${v == cur ? 'selected' : ''}>${fmt(v)}</option>`).join(''), rank = canRank();
  return `<div class="mp-form" role="group" aria-label="Create Room">
    <div class="mp-dt"><b>Create Room</b></div>
    <div class="mp-db">
      <fieldset><legend>Visibility</legend>
        <label><input type="radio" name="rcv" ${RC.pub ? 'checked' : ''} onchange="rcSet('pub',1)"> <span><b>Public</b> – listed in the lobby, anyone can join or watch</span></label>
        <label><input type="radio" name="rcv" ${RC.pub ? '' : 'checked'} onchange="rcSet('pub',0)"> <span><b>Private</b> – only people with the code or link</span></label>
      </fieldset>
      <fieldset><legend>Game rules</legend>
        <div class="mp-fr"><label for="rc-n">Board size</label><select id="rc-n" onchange="rcSet('n',+this.value)">${o(SIZES, RC.n, v => v + ' × ' + v)}</select></div>
        <div class="mp-fr"><label for="rc-tm">Turn timer</label><select id="rc-tm" onchange="rcSet('tm',+this.value)">${o(TIMES, RC.tm, v => v ? v + ' seconds' : 'No timer')}</select></div>
        <div class="mp-fr"><label for="rc-sw">Swap rule</label><label class="mp-chk"><input id="rc-sw" type="checkbox" ${RC.swp ? 'checked' : ''} onchange="rcSet('swp',this.checked?1:0)"> Second player may swap after the first move</label></div>
        <div class="mp-fr"><label for="rc-rk">Mode</label><select id="rc-rk" ${rank ? '' : 'disabled'} onchange="rcSet('rk',+this.value)"><option value="0">Casual</option><option value="1" ${rank && RC.rk ? 'selected' : ''}>Ranked (counts for rating)</option></select></div>
        ${rank ? '' : '<p class="mu">Sign in to play ranked games.</p>'}
      </fieldset>
    </div>
    <div class="mp-df"><button class="p" onclick="rcCreate()">Create</button><button onclick="mpForm(false)">Cancel</button></div>
  </div>`;
}
document.addEventListener('keydown', e => {
  if (CUR !== 'online' || !Net.dlg) return;
  if (e.key === 'Escape') mpForm(false);
  else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); rcCreate(); }
});

/* One row per public room. A waiting room offers Join; a game in progress (or a full room) offers Watch. Your own room is marked. */
function roomRows() {
  if (!Net.rooms.length) return `<tr><td colspan="8" class="mp-empty">No public rooms right now. Create one on the right, or try <b>Quick Play</b>.</td></tr>`;
  return Net.rooms.map(r => {
    const open = r.phase === 'lobby' && r.players < 2, mine = !!(RS && RS.room.code === r.code);
    return `<tr data-c="${r.code}" class="${Net.sel === r.code ? 'sel' : ''}" onclick="mpSel('${r.code}')" ondblclick="mpOpen('${r.code}')">
      <td>${esc(r.host || '?')}</td><td>${r.n} × ${r.n}</td><td>${tf(r.tm)}</td><td class="hm">${r.swp ? 'Yes' : 'No'}</td><td class="hm">${r.rk ? 'Ranked' : 'Casual'}</td><td>${r.players}/2${r.spec ? ' +' + r.spec : ''}</td><td class="hm">${open ? 'Waiting' : r.phase === 'play' ? 'Playing' : 'Full'}</td>
      <td class="mp-act">${mine ? '<button disabled>Your room</button>' : `<button ${open ? 'class="p"' : ''} onclick="event.stopPropagation();mpOpen('${r.code}')">${open ? 'Join' : 'Watch'}</button>`}</td></tr>`;
  }).join('');
}
const qTxt = () => `${Math.floor((Date.now() - Net.qAt) / 1000)} s · ${Net.online} online${Net.queued > 1 ? ' · ' + Net.queued + ' searching' : ''}`;
const quickTxt = () => 'Quick Play (' + Math.max(0, Net.online - 1) + ' available)';

/* ---- the right-hand panel: always exactly one of these ---- */
function menuPane() {
  return `${Net.note ? `<div class="mp-msg"><span>${esc(Net.note)}</span><button onclick="Net.note='';Net.refresh(true)">Dismiss</button></div>` : ''}
  <fieldset><legend>Create a room</legend><p class="mu">Choose public or private and set the rules first. Your room stays here while you browse the others.</p><button class="p big" onclick="mpForm(true)">Create Room…</button></fieldset>
  <fieldset><legend>Quick Play</legend><p class="mu">Get matched with the next player who is searching.</p>${canRank() ? `<label class="chk"><input type="checkbox" ${Net.rk ? 'checked' : ''} onchange="Net.rk=this.checked"> Ranked</label>` : ''}<button id="qp" class="big" ${Net.live ? '' : 'disabled'} onclick="Net.quick()">${quickTxt()}</button></fieldset>
  <fieldset><legend>Join by code</legend><div class="mp-fr"><input id="code" placeholder="HEX-XXXX-XXXX" maxlength="14" autocapitalize="characters" autocomplete="off" value="${esc(Net.code || '')}" onkeydown="if(event.key=='Enter')joinCode()"><button onclick="joinCode()">Join</button></div></fieldset>`;
}
function searchPane() {
  const late = Date.now() - Net.qAt >= 20000;
  return `<fieldset><legend>Quick Play</legend><p><b>Finding a player…</b></p><p class="mu" id="qel">${qTxt()}</p><button onclick="Net.cancelQuick()">Stop searching</button></fieldset>${late ? `<fieldset><legend>No opponent yet</legend><p class="mu">You can keep waiting, or:</p><div class="stack2"><button onclick="mpForm(true,1)">Open a public room…</button><button onclick="setup('ai')">Play the computer</button></div></fieldset>` : ''}`;
}
/* One player row: avatar, name, colour, and a clear state chip (Host / Ready / Not ready / Offline). An empty seat invites someone in. */
function seatRow(s, color, i, host) {
  if (!s) return `<div class="seat empty"><span class="pav2">?</span><span class="sn"><b>Waiting for an opponent<i class="dots" aria-hidden="true"></i></b><small>${dt(color == 'Red' ? '--r' : '--b')}${color}</small></span></div>`;
  const st = i === 0 ? ['Host', 'host'] : !s.online ? ['Offline', 'off'] : s.ready ? ['✓ Ready', 'rd'] : ['Not ready', 'nr'];
  return `<div class="seat ${st[1]}"><span class="pav2">${avSvg(s.av)}</span><span class="sn"><b>${esc(s.name)}</b><small>${dt(color == 'Red' ? '--r' : '--b')}${color}${s.kind != 'guest' ? ' · ' + s.rating : ''}</small></span><span class="chip ${st[1]}">${st[0]}</span>${host && i === 1 ? `<button class="x" title="Remove ${esc(s.name)} from the room" aria-label="Remove ${esc(s.name)}" onclick="Net.send({t:'kick'})">×</button>` : ''}</div>`;
}
function setRoom(k, v) {
  const r = RS.room, s = { ...r.s }; let pub = r.public, rk = r.rk;
  if (k == 'pub') pub = v; else if (k == 'rk') rk = v; else s[k] = v;
  Net.send({ t: 'settings', s, public: pub, rk });
}
/* Your room, packed into one column: players, one primary action, every rule visible at once, then the chat. */
function roomPane() {
  const { room: r, you } = RS, host = you.seat === 0, me = r.seats[you.seat], o = r.seats[1];
  const bothGoogle = o && r.seats.every(x => x.kind != 'guest'), waiting = !o;
  const opts = (list, cur, fmt) => list.map(v => `<option value="${v}" ${v == cur ? 'selected' : ''}>${fmt(v)}</option>`).join('');
  const rules = host ? `<div class="rs">
      <label class="rf"><span>Board size</span><select onchange="setRoom('n',+this.value)">${opts(SIZES, r.s.n, v => v + ' × ' + v)}</select></label>
      <label class="rf"><span>Turn timer</span><select onchange="setRoom('tm',+this.value)">${opts(TIMES, r.s.tm, tf)}</select></label>
      <div class="rf"><span>Visibility</span>${seg('setRoom', { pub: r.public }, 'pub', [[0, 'Private'], [1, 'Public']])}</div>
      <label class="rf"><span>Mode</span><select ${bothGoogle ? '' : 'disabled title="Ranked games need two signed-in players"'} onchange="setRoom('rk',+this.value)"><option value="0">Casual</option><option value="1" ${r.rk ? 'selected' : ''}>Ranked</option></select></label>
      <label class="rf chk"><input type="checkbox" ${r.s.swp ? 'checked' : ''} onchange="setRoom('swp',+this.checked)"> Swap rule: the second player may swap after the first move</label>
    </div>`
    : `<div class="chips"><span class="chip">${r.s.n} × ${r.s.n}</span><span class="chip">${tmTxt(r.s.tm)}</span><span class="chip">Swap ${r.s.swp ? 'on' : 'off'}</span><span class="chip">${r.rk ? 'Ranked' : 'Casual'}</span><span class="chip">${r.public ? 'Public' : 'Private'}</span></div>`;
  const ready = o && o.ready && o.online;
  const hint = host ? (waiting ? 'Start unlocks when an opponent joins and is ready.' : !o.online ? o.name + ' lost connection…' : !o.ready ? 'Waiting for ' + o.name + ' to press Ready.' : 'Both players are ready.') : me ? (me.ready ? 'Waiting for the host to start…' : 'Press Ready when you are.') : 'You are watching this room.';
  const main = host ? `<button class="p big" onclick="Net.send({t:'start'})" ${ready ? '' : 'disabled'}>Start game</button>` : me ? `<button class="p big" onclick="Net.send({t:'ready',v:${!me.ready}})">${me.ready ? 'Not ready' : "I'm ready"}</button>` : '';
  return `<div class="rh"><b class="rt">${host ? 'Your room' : 'Room'}</b><span class="chip">${r.public ? 'Public' : 'Private'}</span><span class="chip">${r.spec} watching</span>${waiting ? '' : `<button class="pill" onclick="copyCode()" title="Copy the room code">${r.code} · copy</button>`}</div>
    <div class="seats">${seatRow(r.seats[0], 'Red', 0, host)}${seatRow(o, 'Blue', 1, host)}</div>
    ${waiting ? `<div class="share"><span class="mu">Room code</span><b>${r.code}</b><div class="row"><button onclick="copyCode()">Copy code</button><button class="p" onclick="shareRoom()">Copy invite link</button></div></div>` : ''}
    <div class="ra">${main}<button onclick="roomLeave()">${host ? 'Close room' : 'Leave room'}</button></div>
    <p class="hint">${hint}</p>
    <div class="rst">Game rules</div>${rules}
    <div id="cslot"></div>`;
}
function sideInner() {
  if (inLobbyRoom()) return roomPane();
  if (Net.busy) return `<fieldset><legend>Create a room</legend><p><b>Creating your room…</b></p></fieldset>`;
  if (Net.joining) return `<fieldset><legend>Joining a room</legend><p><b>Looking for room ${esc(Net.joining)}…</b></p><p class="mu">Opening a live connection to the room.</p><button onclick="Net.leave(true);Net.refresh(true)">Cancel</button></fieldset>`;
  if (Net.searching) return searchPane();
  if (Net.dlg) return createForm();
  return menuPane();
}
/* After the panel is rebuilt: put the (single, shared) chat back into the room panel and restore what the player was typing. */
function mountChat(typing) {
  const s = $('#cslot'); if (!s) return;
  s.append(chatEl()); CH.querySelector('#chat').scrollTop = 1e9;
  if (typing && $('#msg')) $('#msg').focus();
}
function searchTimer() {
  clearInterval(Net.qt);
  if (!Net.searching) return;
  Net.qt = setInterval(() => {
    if (!Net.searching || CUR !== 'online') return clearInterval(Net.qt);
    const q = $('#qel'); if (q) q.textContent = qTxt();
    if (Math.floor((Date.now() - Net.qAt) / 1000) === 20) paintSide();       // show the "no opponent yet" options
  }, 1000);
}
/* Rebuilds only the right-hand panel (the list and its scroll position are left alone). */
function paintSide() {
  const el = $('#mp-side'); if (!el) return;
  const keep = $('#code'), typed = keep ? keep.value : '', focused = keep && document.activeElement === keep, typing = document.activeElement && document.activeElement.id === 'msg';
  el.innerHTML = sideInner(); mountChat(typing);
  if (typed && $('#code')) $('#code').value = typed;
  if (focused && $('#code')) $('#code').focus();
  searchTimer();
}
const roomTab = () => 'Lobbies (' + Net.rooms.length + ')' + (inLobbyRoom() ? ' ●' : '');
const footCount = () => `${Net.rooms.length} ${Net.rooms.length == 1 ? 'room' : 'rooms'} · ${Net.online} online · ${Net.queued} searching`;
/* Live numbers changed (rooms, players online): update the list, tab, status bar and Quick Play label in place. */
function mpLive() {
  const tb = $('#s-online .mp-list tbody'); if (tb) tb.innerHTML = roomRows();
  const t = $('#mp-lt'); if (t) t.textContent = roomTab();
  const f = $('#mp-cnt'); if (f) f.textContent = footCount();
  const q = $('#qp'); if (q) q.textContent = quickTxt();
}

/* ---- tabs ---- */
function lobbiesPanel() {
  return `<div class="mp-split"><div class="mp-main"><div class="mp-list"><table><thead><tr><th>Host<th>Board<th>Timer<th class="hm">Swap<th class="hm">Mode<th>Players<th class="hm">Status<th class="mp-act"><button title="Refresh the list" onclick="if(Net.lobby)Net.lobby.send({t:'list'})">Refresh</button></tr></thead><tbody>${roomRows()}</tbody></table></div></div>
  <aside class="mp-side" id="mp-side" aria-label="Play">${sideInner()}</aside></div>`;
}
function friendsPanel() {
  const here = inLobbyRoom();
  return `<div class="mp-pad"><fieldset><legend>Friends list</legend><p>A friends list is not available yet.</p></fieldset>
    <fieldset><legend>Play with a friend now</legend><ol><li>Press <b>Create Room…</b> and choose <b>Private</b>.</li><li>In the room, use <b>Invite</b> to share the link, or send the room code.</li><li>Your friend opens the link, or types the code under <b>Join by code</b>.</li></ol>
    ${here ? `<button class="p" onclick="mpTab('lobbies')">Go to your room</button>` : `<button class="p" onclick="mpTab('lobbies');mpForm(true,0)">Create private room…</button>`}</fieldset></div>`;
}
const boardPanel = () => `<div class="mp-pad"><div class="mp-sub" id="mlt"></div><div class="mp-list"><table id="mlb"></table></div></div>`;

function onl() {
  const el = $('#s-online'); clearInterval(Net.qt);
  if (!API.ok) {
    const why = API.banned || (API.state === 'connecting' ? 'Connecting to the server…' : 'Multiplayer needs a connection to the Hex server.');
    el.innerHTML = `<div class="mp"><div class="mp-title"><b>Multiplayer</b><span class="mu">Offline</span></div><div class="mp-panel mp-pad"><p><b>${esc(why)}</b></p>${API.err && !API.banned && API.state !== 'connecting' ? `<p class="mu">${esc(API.err)}</p>` : ''}<p class="mu">The offline modes still work.</p><div class="row">${API.banned ? '' : '<button class="p" onclick="API.tries=0;API.retry()">Try again</button>'}<button onclick="diagnose()">Test connection</button><button onclick="show('home')">Back to menu</button></div><div id="diag" class="mp-diag"></div></div></div>`;
    showDiag();
    return;
  }
  if (!Net.lobby) Net.connectLobby();
  const keep = $('#code'), typed = keep ? keep.value : '', focused = keep && document.activeElement === keep;   // keep what the player is typing when the screen refreshes
  const typing = document.activeElement && document.activeElement.id === 'msg', ls = $('#s-online .mp-list'), top = ls ? ls.scrollTop : 0;
  const body = Net.tab === 'friends' ? friendsPanel() : Net.tab === 'board' ? boardPanel() : lobbiesPanel();
  el.innerHTML = `<div class="mp">
    <div class="mp-title"><b>Multiplayer</b><span>${Net.live ? '●' : '○'} ${esc(netText())}</span></div>
    <div class="mp-tabs" role="tablist">${MPTABS.map(([k, t]) => `<button role="tab" ${k === 'lobbies' ? 'id="mp-lt"' : ''} class="${Net.tab === k ? 'on' : ''}" aria-selected="${Net.tab === k}" onclick="mpTab('${k}')">${k === 'lobbies' ? roomTab() : t}</button>`).join('')}</div>
    <div class="mp-panel">${body}</div>
    <div class="mp-foot"><span id="mp-cnt">${footCount()}</span><span>${Net.lobby ? '' : '<a href="#" onclick="Net.connectLobby();Net.refresh(true);return false">Reconnect</a> · '}<a href="#" onclick="diagnose();return false">Test connection</a></span></div>
    <div id="diag" class="mp-diag"></div>
  </div>`;
  mountChat(typing);
  if (typed && $('#code')) $('#code').value = typed;
  if (focused && $('#code')) $('#code').focus();
  const nl = $('#s-online .mp-list'); if (nl && top) nl.scrollTop = top;
  showDiag();
  if (Net.tab === 'board') board('m');
  searchTimer();
}
function joinCode() {
  const f = $('#code'), c = f.value.trim().toUpperCase().replace(/\s+/g, '');
  Net.code = f.value.trim();
  if (!/^HEX-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) return toast('Codes look like HEX-K7QP-92XM');
  Net.note = ''; Net.join(c);
}
function copyCode() { try { navigator.clipboard.writeText(RS.room.code); toast('Code copied'); } catch { toast(RS.room.code); } }
function shareRoom() {
  const url = location.origin + '/?room=' + RS.room.code;
  if (navigator.share) navigator.share({ title: 'Play Hex with me', text: 'Join my Hex room', url }).catch(() => { });
  else { try { navigator.clipboard.writeText(url); toast('Invite link copied'); } catch { toast(url); } }
}
