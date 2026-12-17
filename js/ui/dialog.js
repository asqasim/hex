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
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('#dlg').classList.contains('on')) { e.stopImmediatePropagation(); askClose(); }
  else if ($('#pf').classList.contains('on')) { e.stopImmediatePropagation(); pfClose(); }
});
