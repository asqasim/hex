/* Boot: show the home screen. */
show('home');
API.boot().then(() => {
  np(); refreshHome();
  if (!API.ok) return;
  Net.connectLobby();
  const room = new URLSearchParams(location.search).get('room');   // invite link: /?room=HEX-XXXX-XXXX
  if (room) { history.replaceState(null, '', location.pathname); Net.join(room.toUpperCase()); }
});
