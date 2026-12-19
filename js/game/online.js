/* Turns the server's room state into the local game object, so the normal board and game UI render it. */
function syncGame(r, you) { if (!G || G.mode !== 'online' || G.gid !== r.gn) startOnline(r, you); else applyOnline(r, you, false); }

function startOnline(r, you) {
  const sOf = c => ((c - 1) + r.flip) & 1, names = [r.seats[sOf(1)].name, r.seats[sOf(2)].name], cc = [r.seats[sOf(1)].cc || '', r.seats[sOf(2)].cc || ''], avs = [r.seats[sOf(1)].av, r.seats[sOf(2)].av], uids = [r.seats[sOf(1)].uid, r.seats[sOf(2)].uid];
  G = { mode: 'online', gid: r.gn, code: r.code, cc, avs, uids, n: r.s.n, swap: !!r.s.swp, time: r.s.tm, clk: [0, 0], clkAt: Date.now(), names, cfg: { mode: 'online', names, flip: r.flip }, cells: new Uint8Array(r.s.n * r.s.n), turn: 1, mv: [], sw: false, over: 0, path: [], last: -1, lvl: 0, tut: 0, me: 0, ai: 0 };
  closeResult(); closeSheets(); clearInterval(TI); TI = setInterval(tick, 250); show('game');
  if (!r.g.over) kickoff(r.g.cd);
  applyOnline(r, you, true);
}
function applyOnline(r, you, first) {
  const g = r.g, st = rpl(g.mv, g.mv.length, r.s.n), prev = G.mv.length, wasOver = G.over, o = r.seats[you.seat === 0 ? 1 : 0];
  Object.assign(G, { cells: st.cells, turn: st.turn, last: st.last, mv: g.mv.slice(), sw: !!r.s.swp && g.mv.length === 1 && !g.over, clk: g.clk || [0, 0], clkAt: Date.now() + (g.cd || 0), over: g.over, path: g.path, me: you.color, ai: you.color ? 3 - you.color : 0, oppOff: you.seat >= 0 && !!o && !o.online });
  SESS = { w: r.sess.w.slice(), n: r.sess.n };
  if (!first && g.mv.length > prev && !g.over) sfx(g.mv[g.mv.length - 1] < 0 ? 'swap' : 3 - G.turn);
  render();
  if (g.over && !wasOver) { cdStop(); onlineOver(r, you); }
  else if (g.over) {                                  // after the game: rematch requests and who is still here
    const asked = you.seat >= 0 && !!(r.rm && r.rm[1 - you.seat]);
    if (asked && !G.oppAsked) { sfx('swap'); if (S.hap) try { navigator.vibrate([20, 60, 20]); } catch { } if (!$('#ov').classList.contains('on')) openResult(); }
    G.oppAsked = asked; paintOver();
  }
}
function onlineOver(r, you) {
  const g = r.g, w = g.over, mine = you.color ? w === you.color : null;
  sfx(mine === false ? 'lose' : 'win');
  const why = { time: 'Time ran out', resign: 'By resignation', left: 'A player left the game' }[g.why] || '';
  const d = you.color ? g.delta[you.color - 1] : 0;
  G.res = { tone: mine === null ? 'n' : mine ? 'win' : 'lose',
    title: mine === null ? `${G.names[w - 1]} wins` : mine ? 'You won' : 'You lost',
    sub: (why.trim() || `${w === 1 ? 'Red' : 'Blue'} connected both sides`) + (d ? `, rating ${d > 0 ? '+' : ''}${d}` : '') };
  render(); showResult();
}
