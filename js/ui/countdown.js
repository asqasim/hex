/* 3, 2, 1, GO over the board before a game starts. Moves and clocks wait until GO.
   countdown(ms, line, done): ms = time left before play starts (online games get it from the server). */
let CDT = [], CDON = false;
const CD_MS = 3000;
const cdActive = () => CDON;
function cdStop() { CDT.forEach(clearTimeout); CDT = []; CDON = false; const e = $('#cd'); e.hidden = true; e.innerHTML = ''; }
function countdown(ms, line, done) {
  cdStop();
  if (!(ms > 0)) return;
  const el = $('#cd'), at = (t, f) => CDT.push(setTimeout(f, t));
  const paint = (txt, k) => {
    el.dataset.k = k;
    el.innerHTML = '<i class="ring"></i><b class="num"></b><span class="line"></span>';   // rebuilt each beat so the animation replays
    el.querySelector('.num').textContent = txt; el.querySelector('.line').textContent = line;
    tone(k === 'go' ? 880 : 440, k === 'go' ? .35 : .12, 'triangle', 1, .3);
  };
  CDON = true; el.hidden = false;
  const first = Math.min(3, Math.ceil(ms / 1000));
  paint(first, first);
  for (let n = first - 1; n > 0; n--) at(ms - n * 1000, () => paint(n, n));
  at(ms, () => { CDON = false; paint('GO!', 'go'); done(); });
  at(ms + 800, cdStop);
}
