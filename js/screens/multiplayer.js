/* Multiplayer screen. All data comes from the server (js/net).
   One window with browser-style tabs (Lobbies, Leaderboard), a footer with Join by code and + New room, and the Create Room form
   in place of the tab content. Joining or creating a room swaps the window for the room screen. Chat and settings are closed panels. */
const tmTxt = t => t ? t / 60 + ' min each' : 'no clock';
let RC = { pub: 1, n: 11, tm: 0, swp: 1, rk: 0, ...LS.get('rc', {}) };      // rules last used in the Create Room dialog
if (!TIMES.includes(RC.tm)) RC.tm = 0;                                       // older saved values (seconds per move) no longer exist
const canRank = () => !!(API.ok && API.user && API.user.kind !== 'guest');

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
  DIAG = ''; modal('conn', 'Connection test', '<div id="diag" class="mp-diag" role="status"></div>');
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
function showDiag() { const d = $('#diag'); if (d && DIAG) d.innerHTML = DIAG + `<div class="row" style="margin-top:.8rem"><button class="g3d" onclick="diagnose()">Test again</button><button class="g3d" onclick="try{navigator.clipboard.writeText(DIAGT);toast('Report copied')}catch{toast('Could not copy')}">Copy report</button></div>`; }
/* Switches the window's tab. */
function mpTab(t) { Net.tab = t; Net.dlg = false; Net.note = ''; onl(); }
function mpSel(c) { Net.sel = c; document.querySelectorAll('#rooms [data-c]').forEach(r => r.classList.toggle('sel', r.dataset.c === c)); }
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
  const open = r.phase === 'lobby' && r.players < 2, key = r.code || r.id, cls = open ? 'flat go' : 'flat', label = open ? 'Join' : 'Watch';
  if (isMine(r)) return '<button class="flat" disabled>Current</button>';
  if (r.priv) return Net.ask === r.id
    ? `<span class="ask"><input id="ask" maxlength="8" placeholder="Code" autocomplete="off" autocapitalize="characters" onclick="event.stopPropagation()" onkeydown="if(event.key=='Enter')askGo()"><button class="flat go" onclick="event.stopPropagation();askGo()">Go</button></span>`
    : `<button class="${cls}" onclick="event.stopPropagation();mpAsk('${r.id}')">${label}</button>`;
  return `<button class="${cls}" onclick="event.stopPropagation();goRoom('${key}')">${label}</button>`;
}
/* The lobbies window: opens from the room screen and from inside a game, so you can look around without leaving. It is the same
   list as the Lobbies tab (same columns, same Join / Watch / private-code behaviour), in a window of its own. */
function roomsDrawer(on) {
  const d = $('#rooms'); Net.rdOpen = on; d.classList.toggle('on', on);
  if (on) { if (!Net.lobby) Net.connectLobby(); Net.ask = ''; d.onclick = e => { if (e.target === d) roomsDrawer(false); }; d.innerHTML = lobbyWindow(); }
  else d.innerHTML = '';
}
function lobbyWindow() {
  return `<div class="card lob" role="dialog" aria-label="Lobbies">
    <div class="lob-h"><b>Lobbies</b><span class="cnt" id="lob-n">${Net.rooms.length}</span><span class="sp"></span><button class="ib flat" onclick="roomsDrawer(false)" aria-label="Close lobbies">${I.x}</button></div>
    <ul class="rm-list">${roomRows()}</ul>
    <div class="lob-f"><label for="dcode">Join by code</label><span class="jc"><input id="dcode" maxlength="8" autocapitalize="characters" autocomplete="off" aria-label="Room code" onkeydown="if(event.key=='Enter')drawerGo()"><button class="flat go" onclick="drawerGo()">Join</button></span></div></div>`;
}
/* Live update: only the rooms and the count change, so scrolling and whatever is typed stay put. */
function drawRooms() {
  const d = $('#rooms'); if (!d.classList.contains('on')) return;
  const tb = d.querySelector('.rm-list'); if (!tb) { d.innerHTML = lobbyWindow(); return; }
  if (!Net.ask) tb.innerHTML = roomRows();
  const n = $('#lob-n'); if (n) n.textContent = Net.rooms.length;
}
function drawerGo() { const c = normCode($('#dcode').value); if (!CODE_OK.test(c)) return toast('Codes are 6 letters or digits'); goRoom(c); }
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (Net.rdOpen) roomsDrawer(false); else if (Net.setOpen && CUR === 'online') { Net.setOpen = false; paintSide(); }
});
/* Create Room form (shown in the right-hand panel). `on` opens or closes it; `pub` presets public/private. */
function mpForm(on, pub) {
  if (pub !== undefined) RC.pub = pub;
  Net.note = ''; Net.dlg = on; onl();
  
}
function rcSet(k, v) { RC[k] = v; LS.set('rc', RC); }
function rcPick(k, v) { rcSet(k, v); onl(); }
function rcCreate() { if (!canRank()) RC.rk = 0; LS.set('rc', RC); Net.create(RC.pub, RC); }
/* Closes your room (host) or leaves it (guest) and returns the panel to the menu. */
function roomLeave() { Net.setOpen = false; Net.leave(); Net.refresh(true); }
/* Back (and the exit icon) in a waiting room: leave it and land on the lobbies. A host with a guest inside is asked first, since leaving closes the room. */
function leaveRoom() {
  const host = RS.you.seat === 0, o = RS.room.seats[1];
  if (host && o) ask('Close this room?', o.name + ' will be removed from it.', 'Close room', roomLeave, true); else roomLeave();
}
const inLobbyRoom = () => !!(Net.room && RS && RS.room.phase === 'lobby');

/* The Create Room form: visibility and every rule are chosen here; nothing is created until Create is pressed. */
function createForm() {
  const rank = canRank();
  return `<div class="mp-form" role="group" aria-label="Create room">
    <div class="mp-fr"><span class="lb">Visibility</span>${seg('rcPick', RC, 'pub', [[1, 'Public'], [0, 'Private']])}<small class="mu">${RC.pub ? 'Listed. Anyone can join.' : 'Listed with a lock. Joining needs the code.'}</small></div>
    <div class="mp-fr"><span class="lb">Board size</span>${sizeOpts(RC.n, "rcPick.bind(0,'n')")}</div>
    <div class="mp-fr"><span class="lb">Time per player</span>${timeOpts(RC.tm, "rcPick.bind(0,'tm')")}</div>
    ${rank ? `<div class="mp-fr"><span class="lb">Mode</span>${seg('rcPick', RC, 'rk', [[0, 'Casual'], [1, 'Ranked']])}</div>` : ''}
    ${swapSwitch(RC.swp, "rcPick('swp',+!RC.swp)")}
    <div class="mp-df"><button class="g3d p" onclick="rcCreate()">Create room</button><button class="flat" onclick="mpForm(false)">Cancel</button></div>
  </div>`;
}
document.addEventListener('keydown', e => {
  if (CUR !== 'online' || !Net.dlg) return;
  if (e.key === 'Escape') mpForm(false);
  else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); rcCreate(); }
});

/* One row per listed room (public and private), as a plain table: Host, Board, Time, Mode, Players, action.
   A waiting room offers Join; a game in progress (or a full room) offers Watch. */
const ROOM_HEAD = '<li class="rm rm-hd" aria-hidden="true"><span>Host</span><span>Board</span><span>Time</span><span class="c-m">Mode</span><span>Players</span><span></span></li>';
function roomRows() {
  if (!Net.rooms.length) return `<li class="rm-empty">${Net.got ? 'No open rooms right now.' : 'Loading rooms…'}</li>`;
  return ROOM_HEAD + Net.rooms.map(r => {
    const key = r.code || r.id;
    return `<li class="rm ${Net.sel === key ? 'sel' : ''}" data-c="${key}" onclick="mpSel('${key}')" ondblclick="${r.priv ? `mpAsk('${r.id}')` : `goRoom('${key}')`}">
      <span class="c-h"><span class="hn">${esc(r.host || '?')}</span>${flag(r.hcc)}${r.priv ? `<span class="lk" title="Private: needs the room code">${I.lock}</span>` : ''}</span>
      <span>${r.n}\u00d7${r.n}</span><span>${tf(r.tm)}</span><span class="c-m ${r.rk ? 'rk' : ''}">${r.rk ? 'Ranked' : 'Casual'}</span><span>${r.players}/2${r.spec ? ' +' + r.spec : ''}</span>
      <span class="rm-a">${rowAct(r)}</span></li>`;
  }).join('');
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
  return `<div class="pop-bg" onclick="if(event.target===this)togSettings()"><div class="pop" role="dialog" aria-label="Room settings"><div class="pop-h"><b>Room settings</b><button class="ib" onclick="togSettings()" title="Close" aria-label="Close settings">${I.x}</button></div>${body}</div></div>`;
}
function togSettings() { Net.setOpen = !Net.setOpen; paintSide(); }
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
    btn = `<button class="rv-go g3d p" onclick="Net.send({t:'start'})" ${can ? '' : 'disabled'}>${I.play}<span>Start game</span></button>`;
  } else if (me) {
    if (me.ready) { tone = 'ok'; title = "You're ready"; sub = 'Waiting for the host to start. Tap Ready to cancel.'; }
    else { tone = 'warn'; title = 'Press Ready when you are set'; sub = 'The host starts once you are ready'; }
    btn = `<button class="rv-go g3d ${me.ready ? 'on' : 'p'}" aria-pressed="${!!me.ready}" onclick="Net.send({t:'ready',v:${!me.ready}})">${I.check}<span>${me.ready ? 'Ready' : "I'm ready"}</span></button>`;
  } else title = 'You are watching this room';
  return `<div class="rv-act"><div class="st ${tone}"><i></i><div><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>${btn}</div>`;
}
/* The room screen: code on top, both players, big buttons for the closed panels (chat, lobbies, settings), then the action bar. */
function roomView() {
  const { room: r, you } = RS, host = you.seat === 0, me = r.seats[you.seat], o = r.seats[1], lv = host ? 'Close room' : 'Leave room';
  const ib = (fn, ttl, ic, cls = '') => `<button class="ib ${cls}" onclick="${fn}" title="${ttl}" aria-label="${ttl}">${ic}</button>`;
  const tool = (fn, label, ic, extra = '', aria = label) => `<button class="g3d tile-b" onclick="${fn}" aria-label="${aria}">${ic}<span>${label}</span>${extra}</button>`;
  return `<div class="rv-bar"><button class="codebtn" onclick="copyCode()" title="Copy room code" aria-label="Copy room code ${r.code}"><b>${r.code}</b>${I.copy}</button>${ib('shareRoom()', 'Copy invite link', I.share)}<span class="sp"></span>${r.spec ? `<span class="chip">${r.spec} watching</span>` : ''}${ib('leaveRoom()', lv, I.exit, 'danger')}</div>
    ${Net.setOpen ? settingsPanel(r, host) : ''}
    <div class="seats">${seatRow(r.seats[0], 'Red', 0, host)}<span class="vs">vs</span>${seatRow(o, 'Blue', 1, host)}</div>
    <div class="tiles-b">${tool('sheet()', 'Chat', I.chat, `<b class="unb">${UN || ''}</b>`)}${tool('roomsDrawer(true)', 'Lobbies', I.rooms)}${tool('togSettings()', 'Settings', I.gear, '', 'Room settings')}</div>
    ${roomAction(r, host, me, o)}`;
}
/* The room screen updates in place; anything else rebuilds the window. */
function paintSide() {
  if (inLobbyRoom()) { const rv = $('#rv'); if (!rv) return onl(); rv.innerHTML = roomView(); return; }
  onl();
}
/* Live numbers changed (rooms, players online): update the lists and the tab count in place. */
function mpLive(force) {
  document.querySelectorAll('.rm-list').forEach(l => { if (force || !Net.ask) l.innerHTML = roomRows(); });
  const t = $('#mp-lt'); if (t) t.textContent = Net.rooms.length;
}

/* ---- leaderboard tab ---- */
const boardPanel = () => `<div class="mp-pad"><div class="mp-sub" id="mlt"></div><div class="mp-list"><table id="mlb"></table></div></div>`;

/* The Multiplayer window: tab strip, tab content, footer. */
function onl() {
  const el = $('#s-online');
  const test = '<a href="#" onclick="diagnose();return false">Test connection</a>';
  if (!API.ok) {
    const why = API.banned || (API.state === 'connecting' ? 'Connecting to the server…' : 'Multiplayer needs a connection to the Hex server.');
    el.innerHTML = `<div class="mp mpw"><div class="win"><div class="wtabs"><span class="wt on">${I.rooms}<span>Multiplayer</span></span><span class="sp"></span><span class="disc">Disconnected</span></div><div class="wbody"><div class="wmsg"><b>${esc(why)}</b>${API.err && !API.banned && API.state !== 'connecting' ? `<span class="mu">${esc(API.err)}</span>` : ''}<span class="row">${API.banned ? '' : '<button class="flat go" onclick="API.tries=0;API.retry()">Try again</button>'}<button class="flat" onclick="show('home')">Back</button></span></div></div></div><div class="mp-foot">${test}</div></div>`;
    return;
  }
  if (!Net.lobby) Net.connectLobby();
  if (inLobbyRoom()) {
    el.innerHTML = `<div class="mp"><div class="rv" id="rv">${roomView()}</div><div class="mp-foot">${test}</div></div>`;
    return;
  }
  const keep = $('#code'), typed = keep ? keep.value : '', focused = keep && document.activeElement === keep;   // keep what the player is typing when the screen refreshes
  const lob = Net.tab !== 'board', plain = Net.busy || Net.joining || Net.dlg;
  const disc = Net.live ? '' : `<span class="disc">Disconnected${Net.lobby ? '' : ' <a href="#" onclick="Net.connectLobby();Net.refresh(true);return false">Reconnect</a>'}</span>`;
  const tabs = `<div class="wtabs" role="tablist"><button role="tab" class="wt ${lob ? 'on' : ''}" aria-selected="${lob}" onclick="mpTab('lobbies')">${I.rooms}<span>Lobbies</span><em id="mp-lt">${Net.rooms.length}</em></button><button role="tab" class="wt ${lob ? '' : 'on'}" aria-selected="${!lob}" onclick="mpTab('board')">${I.trophy}<span>Leaderboard</span></button><span class="sp"></span>${disc}</div>`;
  const note = Net.note ? `<div class="mp-msg"><span>${esc(Net.note)}</span><button class="flat" onclick="Net.note='';Net.refresh(true)">Dismiss</button></div>` : '';
  let body;
  if (Net.busy) body = `<div class="wmsg"><b>Creating your room…</b></div>`;
  else if (Net.joining) body = `<div class="wmsg"><b>Looking for room ${esc(Net.joining)}…</b><button class="flat" onclick="Net.leave(true);Net.refresh(true)">Cancel</button></div>`;
  else if (Net.dlg) body = createForm();
  else body = note + (lob ? `<ul class="rm-list">${roomRows()}</ul>` : boardPanel());
  const foot = plain ? '' : `<div class="wfoot"><label for="code">Join by code</label><span class="jc"><input id="code" maxlength="8" autocapitalize="characters" autocomplete="off" value="${esc(Net.code || '')}" onkeydown="if(event.key=='Enter')joinCode()"><button class="flat go" onclick="joinCode()">Join</button></span><button class="newroom" onclick="mpForm(true)">+ New room</button></div>`;
  el.innerHTML = `<div class="mp mpw"><div class="win${plain ? ' plain' : ''}">${tabs}<div class="wbody" role="tabpanel">${body}</div>${foot}</div><div class="mp-foot">${test}</div></div>`;
  if (typed && $('#code')) $('#code').value = typed;
  if (focused && $('#code')) $('#code').focus();
  if (!plain && !lob) board('m');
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
