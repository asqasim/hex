/* Multiplayer screens: the tabbed lobby (Lobbies / Friends / Leaderboard) and the room itself. All data comes from the server (js/net).
   The lobby is built like a classic game browser: title bar, tabs, toolbar, list view and status bar. */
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
function mpOpen(c) { if (!Net.busy && !Net.joining) Net.join(c); }
function mpDlg(on, pub) { if (pub !== undefined) RC.pub = pub; Net.dlg = on; onl(); if (on) { const f = $('#rc-n'); if (f) f.focus(); } }
function rcSet(k, v) { RC[k] = v; LS.set('rc', RC); }
function rcCreate() { LS.set('rc', RC); Net.create(RC.pub, RC); }

/* The Create Room dialog: every rule is chosen here; nothing is created until Create is pressed. */
function createDlg() {
  const o = (list, cur, fmt) => list.map(v => `<option value="${v}" ${v == cur ? 'selected' : ''}>${fmt(v)}</option>`).join(''), rank = canRank();
  return `<div class="mp-ov" onmousedown="if(event.target===this)mpDlg(false)"><div class="mp-dlg" role="dialog" aria-label="Create Room">
    <div class="mp-dt"><b>Create Room</b><button class="x" aria-label="Close" onclick="mpDlg(false)">×</button></div>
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
    <div class="mp-df"><button class="p" onclick="rcCreate()">Create</button><button onclick="mpDlg(false)">Cancel</button></div>
  </div></div>`;
}
document.addEventListener('keydown', e => {
  if (CUR !== 'online' || !Net.dlg) return;
  if (e.key === 'Escape') mpDlg(false);
  else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); rcCreate(); }
});

/* One row per public room. A waiting room offers Join; a game in progress (or a full room) offers Watch. */
function roomRows() {
  if (!Net.rooms.length) return `<tr><td colspan="8" class="mp-empty">No public rooms right now. Press <b>Create Room…</b> to open one, or try <b>Quick Play</b>.</td></tr>`;
  return Net.rooms.map(r => {
    const open = r.phase === 'lobby' && r.players < 2;
    return `<tr data-c="${r.code}" class="${Net.sel === r.code ? 'sel' : ''}" onclick="mpSel('${r.code}')" ondblclick="mpOpen('${r.code}')">
      <td>${esc(r.host || '?')}</td><td>${r.n} × ${r.n}</td><td>${tf(r.tm)}</td><td class="hm">${r.swp ? 'Yes' : 'No'}</td><td class="hm">${r.rk ? 'Ranked' : 'Casual'}</td><td>${r.players}/2${r.spec ? ' +' + r.spec : ''}</td><td class="hm">${open ? 'Waiting' : r.phase === 'play' ? 'Playing' : 'Full'}</td>
      <td class="mp-act"><button ${open ? 'class="p"' : ''} onclick="event.stopPropagation();mpOpen('${r.code}')">${open ? 'Join' : 'Watch'}</button></td></tr>`;
  }).join('');
}
const qTxt = () => `${Math.floor((Date.now() - Net.qAt) / 1000)} s · ${Net.online} online${Net.queued > 1 ? ' · ' + Net.queued + ' searching' : ''}`;
/* The yellow message line above the toolbar: creating, joining or searching. */
function mpBanner() {
  if (Net.busy) return `<div class="mp-msg"><span>Creating your room…</span></div>`;
  if (Net.joining) return `<div class="mp-msg"><span>Joining room ${esc(Net.joining)}…</span><button onclick="Net.leave(true);Net.refresh(true)">Cancel</button></div>`;
  if (Net.searching) {
    const late = Date.now() - Net.qAt >= 20000;
    return `<div class="mp-msg"><span>Searching for an opponent… <span id="qel">${qTxt()}</span></span><button onclick="Net.cancelQuick()">Cancel</button></div>${late ? `<div class="mp-msg"><span>No opponent yet. You can wait, or:</span><button onclick="mpDlg(true,1)">Open a public room…</button><button onclick="setup('ai')">Play the computer</button></div>` : ''}`;
  }
  return '';
}
function lobbiesPanel() {
  const idle = !Net.busy && !Net.joining, others = Math.max(0, Net.online - 1);
  return `${mpBanner()}<div class="mp-bar">
    <button class="p" ${idle ? '' : 'disabled'} onclick="mpDlg(true)">Create Room…</button>
    <button ${idle && (Net.live || Net.searching) ? '' : 'disabled'} onclick="Net.quick()">${Net.searching ? 'Stop searching' : 'Quick Play (' + others + ' available)'}</button>
    ${canRank() ? `<label class="chk"><input type="checkbox" ${Net.rk ? 'checked' : ''} onchange="Net.rk=this.checked"> Ranked</label>` : ''}
    <span class="sp"></span>
    <label for="code">Join by code:</label><input id="code" placeholder="HEX-XXXX-XXXX" size="14" maxlength="14" autocapitalize="characters" autocomplete="off" onkeydown="if(event.key=='Enter')joinCode()"><button ${idle ? '' : 'disabled'} onclick="joinCode()">Join</button>
  </div>
  <div class="mp-list"><table><thead><tr><th>Host<th>Board<th>Timer<th class="hm">Swap<th class="hm">Mode<th>Players<th class="hm">Status<th class="mp-act"><button title="Refresh the list" onclick="if(Net.lobby)Net.lobby.send({t:'list'})">Refresh</button></tr></thead><tbody>${roomRows()}</tbody></table></div>`;
}
function friendsPanel() {
  return `<div class="mp-pad"><fieldset><legend>Friends list</legend><p>A friends list is not available yet.</p></fieldset>
    <fieldset><legend>Play with a friend now</legend><ol><li>Press <b>Create Room…</b> and choose <b>Private</b>.</li><li>In the room, use <b>Invite</b> to share the link, or send the room code.</li><li>Your friend opens the link, or types the code under <b>Join by code</b>.</li></ol>
    <button class="p" onclick="mpTab('lobbies');mpDlg(true,0)">Create private room…</button></fieldset></div>`;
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
  const body = Net.tab === 'friends' ? friendsPanel() : Net.tab === 'board' ? boardPanel() : lobbiesPanel(), rooms = Net.rooms.length;
  el.innerHTML = `<div class="mp">
    <div class="mp-title"><b>Multiplayer</b><span>${Net.live ? '●' : '○'} ${esc(netText())}</span></div>
    <div class="mp-tabs" role="tablist">${MPTABS.map(([k, t]) => `<button role="tab" class="${Net.tab === k ? 'on' : ''}" aria-selected="${Net.tab === k}" onclick="mpTab('${k}')">${t}${k === 'lobbies' ? ' (' + rooms + ')' : ''}</button>`).join('')}</div>
    <div class="mp-panel">${body}</div>
    <div class="mp-foot"><span>${rooms} ${rooms == 1 ? 'room' : 'rooms'} · ${Net.online} online · ${Net.queued} searching</span><span>${Net.lobby ? '' : '<a href="#" onclick="Net.connectLobby();Net.refresh(true);return false">Reconnect</a> · '}<a href="#" onclick="diagnose();return false">Test connection</a></span></div>
    <div id="diag" class="mp-diag"></div>
  </div>${Net.dlg ? createDlg() : ''}`;
  if (typed && $('#code')) $('#code').value = typed;
  if (focused && $('#code')) $('#code').focus();
  showDiag();
  if (Net.tab === 'board') board('m');
  if (Net.searching) Net.qt = setInterval(() => {
    if (!Net.searching || CUR !== 'online') return clearInterval(Net.qt);
    const q = $('#qel'); if (q) q.textContent = qTxt();
    if (Math.floor((Date.now() - Net.qAt) / 1000) === 20) onl();       // show the "no opponent yet" options
  }, 1000);
}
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
