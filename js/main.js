document.querySelectorAll('[data-ic]').forEach(e => { e.outerHTML = I[e.dataset.ic]; });   // icons in the static HTML
/* Boot: show the home screen, then connect to the server in the background (offline modes never wait for it). */
show('home');
const invite = new URLSearchParams(location.search).get('room');   // invite link: /?room=K7QP92
if (invite) { history.replaceState(null, '', location.pathname); Net.pend = invite.trim().toUpperCase(); }
API.boot().then(ok => {
  np(); refreshHome();
  if (ok) Net.start();
  else if (Net.pend) toast('Joining a room needs a connection. Trying again…');
});
