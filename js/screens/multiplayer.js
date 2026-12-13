/* Multiplayer screen: tabs (Lobbies / Leaderboard). All data comes from the server (js/net).
   Lobbies is a two-pane view: the room list on the left, and on the right one panel that holds everything you do
   (menu -> create form / searching / joining -> your room with its chat). Switching panels never leaves the screen,
   so the list of other rooms stays visible. Only when the game starts does the screen change (full-screen game). */
const tmTxt = t => t ? t / 60 + ' min each' : 'no clock';
let RC = { pub: 1, n: 11, tm: 0, swp: 1, rk: 0, ...LS.get('rc', {}) };      // rules last used in the Create Room dialog
if (!TIMES.includes(RC.tm)) RC.tm = 0;                                       // older saved values (seconds per move) no longer exist
const canRank = () => !!(API.ok && API.user && API.user.kind !== 'guest');
const MPTABS = [['lobbies', 'Lobbies'], ['board', 'Leaderboard']];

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
  DIAG = rows.map(([k, t]) => k === null ? `<div style="margin-top:.4rem"><b>${esc(t)}</b></div>` : `<div><b style="color:var(${k ? '--ok' : '--bad'})">${k ? 'OK' : 'Failed'}</b> ${esc(t)}</div>`).join('');
  DIAGT = rows.map(([k, t]) => (k === null ? '' : k ? '[ok] ' : '[FAIL] ') + t).join('\n') + '\n' + navigator.userAgent + '\n' + location.host;
  showDiag();
}
function showDiag() { const d = $('#diag'); if (d && DIAG) d.innerHTML = DIAG + `<div class="row" style="margin-top:.5rem"><button onclick="try{navigator.clipboard.writeText(DIAGT);toast('Report copied')}catch{toast('Could not copy')}">Copy report</button></div>`; }
const netText = () => Net.live ? 'Connected' + (Sock.wsOk === false ? ' (compatibility mode)' : '') : Net.lobby ? 'Connecting to the lobby…' : 'Lobby not connected';
/* Switching tabs swaps only the left panel. The Play panel (create room, quick play, join by code, your room) stays exactly as it is. */
function mpTab(t) {
  Net.tab = t;
  document.querySelectorAll('#s-online .mp-tabs button').forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  const m = $('#mp-main'); if (m) m.innerHTML = t === 'board' ? boardPanel() : lobbyList();
  if (t === 'board') board('m');
}
function mpSel(c) { Net.sel = c; document.querySelectorAll('#s-online tr[data-c], #rooms tr[data-c]').forEach(r => r.classList.toggle('sel', r.dataset.c === c)); }
const normCode = v => String(v || '').trim().toUpperCase().replace(/[\s-]/g, '');
const CODE_OK = /^[A-HJ-NP-Z2-9]{6}$/;
/* Join a room by its code from anywhere (list, drawer, code box). Leaving a room you are in is part of it; leaving a game
   you are playing counts as a forfeit, so that asks first. */
function goRoom(c) {
  if (Net.busy || Net.joining || (RS && RS.room.code === c)) return;
  const go = () => {
    if (Net.room) Net.leave();
    if (G && G.mode === 'online') { G = null; closeResult(); }
    Net.note = ''; Net.ask = ''; roomsDrawer(false);
    if (CUR !== 'online') show('online');
    Net.join(c);
  };
  if (G && G.mode === 'online' && CUR === 'game' && G.me && !G.over) ask('Leave this game and join another room?', 'Leaving counts as a loss.', 'Leave and join', go, true);
  else go();
}
const mpOpen = goRoom;
/* A private room is listed with a lock; its Join asks for the 6-character code first. */
const askEl = () => document.querySelector('#rooms.on #ask') || $('#ask');
function mpAsk(id) { Net.ask = id; mpLive(true); const f = askEl(); if (f) f.focus(); }
function askGo() { const c = normCode(askEl().value); if (!CODE_OK.test(c)) return toast('Codes are 6 letters or digits'); goRoom(c); }
const isMine = r => !!RS && (r.code ? r.code === RS.room.code : !RS.room.public && r.host === (RS.room.seats[0] || {}).name && r.n === RS.room.s.n);
function rowAct(r) {
  const open = r.phase === 'lobby' && r.players < 2, key = r.code || r.id;
  if (isMine(r)) return '<button disabled>Current</button>';
  if (r.priv) return Net.ask === r.id ? `<span class="ask"><input id="ask" maxlength="8" placeholder="Code" autocomplete="off" autocapitalize="characters" onclick="event.stopPropagation()" onkeydown="if(event.key=='Enter')askGo()"><button class="p" onclick="event.stopPropagation();askGo()">Go</button></span>` : `<button ${open ? 'class="p"' : ''} onclick="event.stopPropagation();mpAsk('${r.id}')">${I.lock}${open ? 'Join' : 'Watch'}</button>`;
  return `<button ${open ? 'class="p"' : ''} onclick="event.stopPropagation();goRoom('${key}')">${open ? 'Join' : 'Watch'}</button>`;
}
/* The lobbies window: opens from the room screen and from inside a game, so you can look around without leaving. It is the same
   list as the Lobbies tab (same columns, same Join / Watch / private-code behaviour), in a window of its own. */
const lobbyHead = '<thead><tr><th>Host<th>Board<th>Time<th class="hm">Mode<th>Players<th class="mp-act"></tr></thead>';
const lobbyList = () => `<div class="mp-list"><table>${lobbyHead}<tbody>${roomRows()}</tbody></table></div>`;
function roomsDrawer(on) {
  const d = $('#rooms'); Net.rdOpen = on; d.classList.toggle('on', on);
  if (on) { if (!Net.lobby) Net.connectLobby(); Net.ask = ''; d.onclick = e => { if (e.target === d) roomsDrawer(false); }; d.innerHTML = lobbyWindow(); }
  else d.innerHTML = '';
}
function lobbyWindow() {
  return `<div class="card lob" role="dialog" aria-label="Lobbies">
    <div class="lob-h"><b>Lobbies</b><span class="mu" id="lob-n">${Net.rooms.length} open</span><button class="ib" onclick="roomsDrawer(false)" title="Close" aria-label="Close">${I.x}</button></div>
    <div class="mp-list lob-l"><table>${lobbyHead}<tbody>${roomRows()}</tbody></table></div>
    <div class="lob-f"><span class="lb">Join by code</span><input id="dcode" placeholder="Code" maxlength="8" autocapitalize="characters" autocomplete="off" onkeydown="if(event.key=='Enter')drawerGo()"><button class="p" onclick="drawerGo()">Join</button></div></div>`;
}
/* Live update: only the rows and the count change, so scrolling and whatever is typed stay put. */
function drawRooms() {
  const d = $('#rooms'); if (!d.classList.contains('on')) return;
  const tb = d.querySelector('tbody'); if (!tb) { d.innerHTML = lobbyWindow(); return; }
  if (!Net.ask) tb.innerHTML = roomRows();
  const n = $('#lob-n'); if (n) n.textContent = Net.rooms.length + ' open';
}
function drawerGo() { const c = normCode($('#dcode').value); if (!CODE_OK.test(c)) return toast('Codes are 6 letters or digits'); goRoom(c); }
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (Net.rdOpen) roomsDrawer(false); else if (Net.setOpen && CUR === 'online') { Net.setOpen = false; paintSide(); }
});
/* Create Room form (shown in the right-hand panel). `on` opens or closes it; `pub` presets public/private. */
function mpForm(on, pub) {
  if (on && Net.searching) Net.cancelQuick();
  if (pub !== undefined) RC.pub = pub;
  Net.note = ''; Net.dlg = on; onl();
  if (on) { const f = $('#rc-n'); if (f) f.focus(); }
}
function rcSet(k, v) { RC[k] = v; LS.set('rc', RC); }
function rcPick(k, v) { rcSet(k, v); onl(); }
function rcCreate() { if (!canRank()) RC.rk = 0; LS.set('rc', RC); Net.create(RC.pub, RC); }
/* Closes your room (host) or leaves it (guest) and returns the panel to the menu. */
function roomLeave() { Net.leave(); Net.tab = 'lobbies'; Net.refresh(true); }
/* Back (and the exit icon) in a waiting room: leave it and land on the lobbies. A host with a guest inside is asked first, since leaving closes the room. */
function leaveRoom() {
  const host = RS.you.seat === 0, o = RS.room.seats[1];
  if (host && o) ask('Close this room?', o.name + ' will be removed from it.', 'Close room', roomLeave, true); else roomLeave();
}
const inLobbyRoom = () => !!(Net.room && RS && RS.room.phase === 'lobby');

/* The Create Room form: visibility and every rule are chosen here; nothing is created until Create is pressed. */
function createForm() {
  const o = (list, cur, fmt) => list.map(v => `<option value="${v}" ${v == cur ? 'selected' : ''}>${fmt(v)}</option>`).join(''), rank = canRank();
  return `<div class="mp-form" role="group" aria-label="Create room">
    <div class="mp-fr"><span>Visibility</span>${seg('rcPick', RC, 'pub', [[1, 'Public'], [0, 'Private']])}<small class="mu">${RC.pub ? 'Listed. Anyone can join.' : 'Listed with a lock. Joining needs the code.'}</small></div>
    <div class="g2s">
      <div class="mp-fr"><label for="rc-n" class="lb">Board</label><select id="rc-n" onchange="rcSet('n',+this.value)">${o(SIZES, RC.n, v => v + ' × ' + v)}</select></div>
      <div class="mp-fr"><label for="rc-tm" class="lb">Time control</label><select id="rc-tm" onchange="rcSet('tm',+this.value)">${o(TIMES, RC.tm, tf)}</select></div>
    </div>
    ${rank ? `<div class="mp-fr"><label for="rc-rk" class="lb">Mode</label><select id="rc-rk" onchange="rcSet('rk',+this.value)"><option value="0">Casual</option><option value="1" ${RC.rk ? 'selected' : ''}>Ranked</option></select></div>` : ''}
    <label class="chk"><input id="rc-sw" type="checkbox" ${RC.swp ? 'checked' : ''} onchange="rcSet('swp',this.checked?1:0)"> Swap rule</label>
    <div class="mp-df"><button class="p" onclick="rcCreate()">Create</button><button onclick="mpForm(false)">Cancel</button></div>
  </div>`;
}
document.addEventListener('keydown', e => {
  if (CUR !== 'online' || !Net.dlg) return;
  if (e.key === 'Escape') mpForm(false);
  else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); rcCreate(); }
});

/* One row per listed room (public and private). A waiting room offers Join; a game in progress (or a full room) offers Watch. */
function roomRows() {
  if (!Net.rooms.length) return `<tr><td colspan="6" class="mp-empty">No open rooms</td></tr>`;
  return Net.rooms.map(r => {
    const key = r.code || r.id;
    return `<tr data-c="${key}" class="${Net.sel === key ? 'sel' : ''}" onclick="mpSel('${key}')" ondblclick="${r.priv ? `mpAsk('${r.id}')` : `goRoom('${key}')`}">
      <td>${esc(r.host || '?')}${flag(r.hcc)}${r.priv ? `<span class="lk" title="Private: needs the room code">${I.lock}</span>` : ''}</td><td>${r.n} × ${r.n}</td><td>${tf(r.tm)}</td><td class="hm">${r.rk ? 'Ranked' : 'Casual'}</td><td>${r.players}/2${r.spec ? ' +' + r.spec : ''}</td>
      <td class="mp-act">${rowAct(r)}</td></tr>`;
  }).join('');
}
const qTxt = () => `${Math.floor((Date.now() - Net.qAt) / 1000)} s · ${Net.online} online${Net.queued > 1 ? ' · ' + Net.queued + ' searching' : ''}`;
const quickTxt = () => 'Quick Play (' + Math.max(0, Net.online - 1) + ' available)';

/* ---- the right-hand panel: always exactly one of these ---- */
function menuPane() {
  return `${Net.note ? `<div class="mp-msg"><span>${esc(Net.note)}</span><button onclick="Net.note='';Net.refresh(true)">Dismiss</button></div>` : ''}
  <div class="mp-blk"><button class="p big" onclick="mpForm(true)">Create room</button></div>
  <div class="mp-blk"><div class="row"><button id="qp" class="big" ${Net.live ? '' : 'disabled'} onclick="Net.quick()">${quickTxt()}</button></div>${canRank() ? `<label class="chk"><input type="checkbox" ${Net.rk ? 'checked' : ''} onchange="Net.rk=this.checked"> Ranked</label>` : ''}</div>
  <div class="mp-blk"><span class="lb">Join by code</span><div class="row"><input id="code" placeholder="Code" maxlength="8" autocapitalize="characters" autocomplete="off" value="${esc(Net.code || '')}" onkeydown="if(event.key=='Enter')joinCode()"><button onclick="joinCode()">Join</button></div></div>`;
}
function searchPane() {
  const late = Date.now() - Net.qAt >= 20000;
  return `<div class="mp-blk"><b>Finding a player…</b><span class="mu" id="qel">${qTxt()}</span><button onclick="Net.cancelQuick()">Stop searching</button></div>${late ? `<div class="mp-blk"><span class="lb">No opponent yet</span><button onclick="mpForm(true,1)">Open a public room…</button><button onclick="setup('ai')">Play the computer</button></div>` : ''}`;
}
/* One player: avatar, name with country flag and a quiet rating; a status word (Host / Ready / Not ready / Offline) on the right.
   The player's colour is just the underline. An empty seat invites someone in. */
function seatRow(s, color, i, host) {
  const c = `style="--c:var(${color == 'Red' ? '--r' : '--b'})"`;
  if (!s) return `<div class="seat empty" ${c}><span class="av ph"></span><span class="sn"><b>Waiting for an opponent<i class="dots" aria-hidden="true"></i></b></span></div>`;
  const st = i === 0 ? ['Host', 'host'] : !s.online ? ['Offline', 'off'] : s.ready ? ['Ready', 'rd'] : ['Not ready', 'nr'];
  return `<div class="seat ${st[1]}" ${c}>${avSvg(s.av)}<span class="sn"><b class="plk" data-uid="${esc(s.uid)}">${esc(s.name)}</b>${flag(s.cc)}<small>${s.kind != 'guest' ? s.rating : 'Guest'}</small></span><span class="stt">${st[0]}</span>${host && i === 1 ? `<button class="x" title="Remove ${esc(s.name)}" aria-label="Remove ${esc(s.name)}" onclick="Net.send({t:'kick'})">×</button>` : ''}</div>`;
}
function setRoom(k, v) {
  const r = RS.room, s = { ...r.s }; let pub = r.public, rk = r.rk;
  if (k == 'pub') pub = v; else if (k == 'rk') rk = v; else s[k] = v;
  Net.send({ t: 'settings', s, public: pub, rk });
}
/* The settings panel opens from the gear. The host edits; everyone else sees the rules. */
function settingsPanel(r, host) {
  const bothGoogle = r.seats[1] && r.seats.every(x => x.kind != 'guest');
  const opts = (list, cur, fmt) => list.map(v => `<option value="${v}" ${v == cur ? 'selected' : ''}>${fmt(v)}</option>`).join('');
  const body = host ? `<div class="rs">
      <div class="rf wide"><span>Visibility</span>${seg('setRoom', { pub: r.public }, 'pub', [[1, 'Public'], [0, 'Private']])}</div>
      <label class="rf"><span>Board</span><select onchange="setRoom('n',+this.value)">${opts(SIZES, r.s.n, v => v + ' × ' + v)}</select></label>
      <label class="rf"><span>Time control</span><select onchange="setRoom('tm',+this.value)">${opts(TIMES, r.s.tm, tf)}</select></label>
      <label class="rf"><span>Mode</span><select ${bothGoogle ? '' : 'disabled title="Ranked games need two signed-in players"'} onchange="setRoom('rk',+this.value)"><option value="0">Casual</option><option value="1" ${r.rk ? 'selected' : ''}>Ranked</option></select></label>
      <label class="rf chk"><input type="checkbox" ${r.s.swp ? 'checked' : ''} onchange="setRoom('swp',+this.checked)"> Swap rule</label>
    </div>`
    : `<div class="chips"><span class="chip">${r.public ? 'Public' : 'Private'}</span><span class="chip">${r.s.n} × ${r.s.n}</span><span class="chip">${tmTxt(r.s.tm)}</span><span class="chip">Swap ${r.s.swp ? 'on' : 'off'}</span><span class="chip">${r.rk ? 'Ranked' : 'Casual'}</span></div>`;
  return `<div class="pop" role="dialog" aria-label="Room settings"><div class="pop-h"><b>Room settings</b><button class="ib" onclick="togSettings()" title="Close" aria-label="Close settings">${I.x}</button></div>${body}</div>`;
}
function togSettings() { Net.setOpen = !Net.setOpen; paintSide(); }
/* The room screen: code and quick actions as icons, both players, one main action, and the chat. */
/* The action bar at the bottom of a room: what is going on (left) and the one thing to press (right).
   The dot shows the state: grey = waiting for someone, amber = waiting for a button, green = good to go, red = a problem. */
function roomAction(r, host, me, o) {
  let tone = 'idle', title = '', sub = '', btn = '';
  if (host) {
    const can = !!(o && o.online && o.ready);
    if (!o) { title = 'Waiting for an opponent'; sub = 'Share the code or the invite link'; }
    else if (!o.online) { tone = 'bad'; title = o.name + ' lost connection'; sub = 'Waiting for them to come back'; }
    else if (!o.ready) { tone = 'warn'; title = 'Waiting for ' + o.name; sub = 'They have not pressed Ready yet'; }
    else { tone = 'ok'; title = 'Both players are ready'; sub = 'Start whenever you like'; }
    btn = `<button class="rv-go p" onclick="Net.send({t:'start'})" ${can ? '' : 'disabled'}>${I.play}<span>Start game</span></button>`;
  } else if (me) {
    if (me.ready) { tone = 'ok'; title = "You're ready"; sub = 'Waiting for the host to start. Tap Ready to cancel.'; }
    else { tone = 'warn'; title = 'Press Ready when you are set'; sub = 'The host starts once you are ready'; }
    btn = `<button class="rv-go ${me.ready ? 'on' : 'p'}" aria-pressed="${!!me.ready}" onclick="Net.send({t:'ready',v:${!me.ready}})">${I.check}<span>${me.ready ? 'Ready' : "I'm ready"}</span></button>`;
  } else title = 'You are watching this room';
  return `<div class="rv-act"><div class="st ${tone}"><i></i><div><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>${btn}</div>`;
}
/* The room screen: code and quick actions as icons, both players, the chat, and the action bar. */
function roomView() {
  const { room: r, you } = RS, host = you.seat === 0, me = r.seats[you.seat], o = r.seats[1], lv = host ? 'Close room' : 'Leave room';
  const ib = (fn, ttl, ic, cls = '', extra = '') => `<button class="ib ${cls}" onclick="${fn}" title="${ttl}" aria-label="${ttl}">${ic}${extra}</button>`;
  return `<div class="rv-bar"><button class="codebtn" onclick="copyCode()" title="Copy room code" aria-label="Copy room code ${r.code}"><b>${r.code}</b>${I.copy}</button>${ib('shareRoom()', 'Copy invite link', I.share)}<span class="sp"></span>${r.spec ? `<span class="chip">${r.spec} watching</span>` : ''}${ib('roomsDrawer(true)', 'Lobbies', I.rooms, '', Net.rooms.length ? `<i class="cnt">${Net.rooms.length}</i>` : '')}${ib('togSettings()', 'Room settings', I.gear, Net.setOpen ? 'on' : '')}${ib('leaveRoom()', lv, I.exit, 'danger')}</div>
    ${Net.setOpen ? settingsPanel(r, host) : ''}
    <div class="seats">${seatRow(r.seats[0], 'Red', 0, host)}<span class="vs">vs</span>${seatRow(o, 'Blue', 1, host)}</div>
    <div id="cslot"></div>
    ${roomAction(r, host, me, o)}`;
}
function sideInner() {
  if (Net.busy) return `<div class="mp-blk"><b>Creating your room…</b></div>`;
  if (Net.joining) return `<div class="mp-blk"><b>Looking for room ${esc(Net.joining)}…</b><button onclick="Net.leave(true);Net.refresh(true)">Cancel</button></div>`;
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
/* Rebuilds only the part that changed: the room screen, or the right-hand panel next to the list (list and scroll position stay). */
function paintSide() {
  const typing = document.activeElement && document.activeElement.id === 'msg', rv = $('#rv');
  if (inLobbyRoom()) { if (!rv) return onl(); rv.innerHTML = roomView(); mountChat(typing); return; }
  if (rv) return onl();
  const el = $('#mp-side'); if (!el) return;
  const keep = $('#code'), typed = keep ? keep.value : '', focused = keep && document.activeElement === keep;
  el.innerHTML = sideInner(); mountChat(false);
  if (typed && $('#code')) $('#code').value = typed;
  if (focused && $('#code')) $('#code').focus();
  searchTimer();
}
const roomTab = () => 'Lobbies (' + Net.rooms.length + ')';
/* Live numbers changed (rooms, players online): update the list, tab and Quick Play label in place. */
function mpLive(force) {
  const tb = $('#s-online .mp-list tbody'); if (tb && (force || !Net.ask)) tb.innerHTML = roomRows();
  const dt = $('#rooms.on tbody'); if (dt && (force || !Net.ask)) dt.innerHTML = roomRows();
  const t = $('#mp-lt'); if (t) t.textContent = roomTab();
  const q = $('#qp'); if (q) q.textContent = quickTxt();
}

/* ---- tabs (left panel only) ---- */
const boardPanel = () => `<div class="mp-pad"><div class="mp-sub" id="mlt"></div><div class="mp-list"><table id="mlb"></table></div></div>`;

function onl() {
  const el = $('#s-online'); clearInterval(Net.qt);
  if (!API.ok) {
    const why = API.banned || (API.state === 'connecting' ? 'Connecting to the server…' : 'Multiplayer needs a connection to the Hex server.');
    el.innerHTML = `<div class="mp"><div class="mp-head"><div class="mp-tabs"><button class="on">Multiplayer</button></div><span class="mp-stat"><i class="off"></i>Offline</span></div><div class="mp-panel"><div class="mp-side" style="max-width:420px"><p><b>${esc(why)}</b></p>${API.err && !API.banned && API.state !== 'connecting' ? `<p class="mu">${esc(API.err)}</p>` : ''}<div class="row">${API.banned ? '' : '<button class="p" onclick="API.tries=0;API.retry()">Try again</button>'}<button onclick="diagnose()">Test connection</button><button onclick="show('home')">Back</button></div><div id="diag" class="mp-diag"></div></div></div></div>`;
    showDiag();
    return;
  }
  if (!Net.lobby) Net.connectLobby();
  const keep = $('#code'), typed = keep ? keep.value : '', focused = keep && document.activeElement === keep;   // keep what the player is typing when the screen refreshes
  const typing = document.activeElement && document.activeElement.id === 'msg', ls = $('#s-online .mp-list'), top = ls ? ls.scrollTop : 0;
  if (inLobbyRoom()) {
    el.innerHTML = `<div class="mp"><div class="rv" id="rv">${roomView()}</div><div class="mp-foot"><a href="#" onclick="diagnose();return false">Test connection</a></div><div id="diag" class="mp-diag"></div></div>`;
    mountChat(typing); showDiag(); return;
  }
  /* Two independent columns: the tabs (Lobbies / Leaderboard) with their content on the left, and the Play panel on the right
     (create room, quick play, join by code, your room). Changing tab never touches the Play panel. */
  el.innerHTML = `<div class="mp">
    <div class="mp-split">
      <section class="mp-main"><div class="mp-tabs" role="tablist">${MPTABS.map(([k, t]) => `<button role="tab" data-t="${k}" ${k === 'lobbies' ? 'id="mp-lt"' : ''} class="${Net.tab === k ? 'on' : ''}" aria-selected="${Net.tab === k}" onclick="mpTab('${k}')">${k === 'lobbies' ? roomTab() : t}</button>`).join('')}</div>
        <div class="mp-panel" id="mp-main">${Net.tab === 'board' ? boardPanel() : lobbyList()}</div></section>
      <aside class="mp-side" aria-label="Play"><div class="mp-sh"><b>Play</b><span class="mp-stat"><i class="${Net.live ? '' : 'off'}"></i>${esc(netText())}</span></div><div id="mp-side">${sideInner()}</div></aside>
    </div>
    <div class="mp-foot">${Net.lobby ? '' : '<a href="#" onclick="Net.connectLobby();Net.refresh(true);return false">Reconnect</a> · '}<a href="#" onclick="diagnose();return false">Test connection</a></div>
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
  const f = $('#code'), c = normCode(f.value);
  Net.code = f.value.trim();
  if (!CODE_OK.test(c)) return toast('Codes are 6 letters or digits');
  goRoom(c);
}
function copyCode() { try { navigator.clipboard.writeText(RS.room.code); toast('Code copied'); } catch { toast(RS.room.code); } }
function shareRoom() {
  const url = location.origin + '/?room=' + RS.room.code;
  if (navigator.share) navigator.share({ title: 'Play Hex with me', text: 'Join my Hex room', url }).catch(() => { });
  else { try { navigator.clipboard.writeText(url); toast('Invite link copied'); } catch { toast(url); } }
}
