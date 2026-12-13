/* Turns the server's room state into the local game object, so the normal board and game UI render it. */
function syncGame(r, you) { if (!G || G.mode !== 'online' || G.gid !== r.gn) startOnline(r, you); else applyOnline(r, you, false); }

function startOnline(r, you) {
  const sOf = c => ((c - 1) + r.flip) & 1, names = [r.seats[sOf(1)].name, r.seats[sOf(2)].name], cc = [r.seats[sOf(1)].cc || '', r.seats[sOf(2)].cc || ''], avs = [r.seats[sOf(1)].av, r.seats[sOf(2)].av], uids = [r.seats[sOf(1)].uid, r.seats[sOf(2)].uid];
  G = { mode: 'online', gid: r.gn, code: r.code, cc, avs, uids, n: r.s.n, swap: !!r.s.swp, time: r.s.tm, clk: [0, 0], clkAt: Date.now(), names, cfg: { mode: 'online', names, flip: r.flip }, cells: new Uint8Array(r.s.n * r.s.n), turn: 1, mv: [], sw: false, over: 0, path: [], last: -1, lvl: 0, tut: 0, me: 0, ai: 0 };
  closeResult(); clearInterval(TI); TI = setInterval(tick, 250); show('game'); applyOnline(r, you, true);
}
function applyOnline(r, you, first) {
  const g = r.g, st = rpl(g.mv, g.mv.length, r.s.n), prev = G.mv.length, wasOver = G.over, o = r.seats[you.seat === 0 ? 1 : 0];
  Object.assign(G, { cells: st.cells, turn: st.turn, last: st.last, mv: g.mv.slice(), sw: !!r.s.swp && g.mv.length === 1 && !g.over, clk: g.clk || [0, 0], clkAt: Date.now(), over: g.over, path: g.path, me: you.color, ai: you.color ? 3 - you.color : 0, oppOff: you.seat >= 0 && !!o && !o.online });
  SESS = { w: r.sess.w.slice(), n: r.sess.n };
  if (!first && g.mv.length > prev && !g.over) sfx(g.mv[g.mv.length - 1] < 0 ? 'swap' : 3 - G.turn);
  render();
  if (g.over && !wasOver) onlineOver(r, you);
}
function onlineOver(r, you) {
  const g = r.g, w = g.over, mine = you.color ? w === you.color : null;
  sfx(mine === false ? 'lose' : 'win');
  const why = { time: ' on time', resign: ' by resignation', left: ' (opponent left)' }[g.why] || '';
  $('#ov').dataset.r = mine === null ? 'n' : mine ? 'win' : 'lose';
  $('#ot').textContent = mine === null ? `${G.names[w - 1]} wins${why}` : (mine ? 'You won' : 'You lost') + why;
  const f = r.flip, n = G.names, d = you.color ? g.delta[you.color - 1] : 0;
  $('#osub').textContent = (f ? n[1] : n[0]) + '  ' + r.sess.w[0] + ' – ' + r.sess.w[1] + '  ' + (f ? n[0] : n[1]) + (d ? '  ·  Rating ' + (d > 0 ? '+' : '') + d : '');
  setTimeout(() => $('#ov').classList.add('on'), 900);
}
