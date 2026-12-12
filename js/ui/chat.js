/* Room chat UI. Messages arrive from the server already filtered and rate limited.
   The same element moves between the room screen and the in-game drawer. */
let CH, UN = 0, MSGS = []; const muted = new Set();   // MSGS keeps messages that arrive before the chat box is on screen
function chatEl() {
  if (CH) return CH;
  CH = document.createElement('div'); CH.className = 'chatc';
  CH.innerHTML = '<div class="msgs" id="chat"></div><div id="rep" class="rp"></div><div class="cmp"><input id="msg" maxlength="300" placeholder="Message" autocomplete="off" enterkeyhint="send" onkeydown="if(event.key==\'Enter\')send()"><button class="p" onclick="send()" aria-label="Send">' + I.send + '</button></div>';
  MSGS.forEach(m => drawMsg(m, false));
  return CH;
}
function chatReset() { MSGS = []; if (CH) CH.querySelector('#chat').innerHTML = ''; }
function say(m) {
  if (muted.has(m.uid)) return;
  MSGS.push(m); if (MSGS.length > 60) MSGS.shift();
  if (CH) drawMsg(m, true);
}
function drawMsg(m, live) {
  const box = CH.querySelector('#chat'), me = API.user && m.uid === API.user.id, d = document.createElement('div');
  d.className = 'b' + (me ? ' me' : '');
  d.innerHTML = (me ? '' : '<small class="who"></small>') + (m.reply ? '<q></q>' : '') + '<span class="tx"></span><small class="ts"></small><div class="act"></div>';
  if (!me) { const w = d.querySelector('.who'); w.textContent = m.name; w.dataset.uid = m.uid; w.title = 'View profile'; w.insertAdjacentHTML('beforeend', flag(m.cc)); }
  if (m.reply) d.querySelector('q').textContent = m.reply;
  d.querySelector('.tx').textContent = m.text;
  d.querySelector('.ts').textContent = new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const ac = d.querySelector('.act'), A = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = e => { e.stopPropagation(); f(); d.classList.remove('sel'); }; ac.append(b); };
  A('Reply', () => setRep(m.name, m.text));
  if (!me) { A('Report', () => reportUser(m)); A('Mute', () => { muted.add(m.uid); toast(m.name + ' muted'); }); }
  d.onclick = () => d.classList.toggle('sel');
  box.append(d); box.scrollTop = 1e9;
  if (live && !me && !$('#gs').classList.contains('on') && $('#s-game').classList.contains('on') && !$('#s-game').classList.contains('wchat')) { UN++; $('#un').textContent = UN; }
}
function reportUser(m) { API.call('POST', '/api/report', { target: m.uid, room: RS && RS.room.code, reason: 'chat' }).then(() => toast('Report sent. Thank you.')).catch(e => toast(e.message)); }
function setRep(w, t) { reply = w + ': ' + t.slice(0, 60); $('#rep').innerHTML = '<span></span><button aria-label="Cancel reply">✕</button>'; $('#rep span').textContent = 'Replying to ' + reply; $('#rep button').onclick = () => { reply = null; $('#rep').innerHTML = ''; }; $('#msg').focus(); }
function send() { const t = $('#msg').value.trim(); if (!t) return; Net.send({ t: 'chat', text: t, reply }); reply = null; $('#rep').innerHTML = ''; $('#msg').value = ''; }
function sheet() { const g = $('#gs'); if (!g.classList.contains('on')) { $('#gslot').append(chatEl()); $('#gm').classList.remove('on'); } g.classList.toggle('on'); UN = 0; $('#un').textContent = ''; if (g.classList.contains('on')) { const m = $('#chat'); if (m) m.scrollTop = 1e9; } }
