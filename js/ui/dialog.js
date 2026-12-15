/* In-app confirm dialog. Replaces the browser's confirm(), which always opens in the phone's physical orientation
   (sideways to a game played in landscape) and blocks the page.
   ask(title, text, okLabel, onOk, danger): shows Cancel / OK; Escape, a tap outside or Cancel closes it. */
function ask(title, text, ok, fn, danger) {
  const d = $('#dlg');
  d.innerHTML = '<div class="card"><h2></h2><p class="mu"></p><div class="row"><button class="no">Cancel</button><button class="yes"></button></div></div>';
  d.querySelector('h2').textContent = title; d.querySelector('p').textContent = text || ''; d.querySelector('p').hidden = !text;
  const y = d.querySelector('.yes'); y.textContent = ok || 'OK'; y.className = 'yes ' + (danger ? 'dgr' : 'p');
  d.querySelector('.no').onclick = askClose; y.onclick = () => { askClose(); fn(); };
  d.onclick = e => { if (e.target === d) askClose(); };
  d.classList.add('on'); d.querySelector('.no').focus();
}
function askClose() { const d = $('#dlg'); d.classList.remove('on'); d.innerHTML = ''; }
/* Floating window used by every popup (account, settings, leaderboard, connection test). It lives in #gl, so it opens
   over the screen (and turns with a sideways game). Cross, Escape and a tap outside close it, unless `locked`. */
function modal(id, title, html, o = {}) {
  let m = $('#' + id);
  if (!m) { m = document.createElement('div'); m.id = id; m.className = 'ovl'; $('#gl').append(m); }
  const fresh = !m.classList.contains('on');
  m.dataset.locked = o.locked ? '1' : '';
  m.innerHTML = `<div class="card mdl${fresh ? ' new' : ''}" role="dialog" aria-modal="true" aria-label="${title}"><div class="mdl-h"><h2>${title}</h2>${o.locked ? '' : `<button class="ib mdl-x" aria-label="Close" onclick="closeModal('${id}')">${I.x}</button>`}</div>${html}</div>`;
  m.onclick = e => { if (e.target === m && !o.locked) closeModal(id); };
  m.classList.add('on');
}
function closeModal(id) { const m = $('#' + id); if (m) { m.classList.remove('on'); m.innerHTML = ''; } }
const modalOpen = id => !!$('#' + id + '.on');
const closeSheets = () => document.querySelectorAll('.gs.on').forEach(e => e.classList.remove('on'));
/* Leaving a screen closes whatever was floating over it. */
function closeAll() {
  closeSheets(); askClose(); pfClose(); if (Net.rdOpen) roomsDrawer(false);
  document.querySelectorAll('.ovl.on').forEach(m => { if (!m.dataset.locked) closeModal(m.id); });
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const top = [...document.querySelectorAll('.ovl.on')].pop();
  if ($('#dlg').classList.contains('on')) askClose();
  else if ($('#pf').classList.contains('on')) pfClose();
  else if (top) { if (!top.dataset.locked) closeModal(top.id); }
  else if ($('.gs.on')) closeSheets();
  else return;
  e.stopImmediatePropagation();
});
