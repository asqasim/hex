/* Game flow: start, turns, timer, undo, win handling and the head-to-head session score. */
let TI;                        // turn-timer interval
let SESS={w:[0,0],n:0};        // wins per player and games played in the current head-to-head session
const human=()=>G.mode=='online'?!G.over&&G.turn===G.me:!G.over&&(!G.ai||G.turn!=G.ai);
const idn=c=>c==1?(G.cfg.flip?1:0):(G.cfg.flip?0:1);   // which of the two players is behind a colour
const TUT=['You are Red: link the two red edges. Tap a cell to start.','Blue wants to join the blue edges and is in your way. Build around it.','Stones only need to touch neighbouring cells. Keep going.','Close the gap: any unbroken chain top to bottom wins.'];

/* cfg: {mode,n,time,swap,lvl,ai,names[,tut,flip,keep]}. ai = colour played by the computer (0 = none). */
function startGame(c){
  if(!c.keep)SESS={w:[0,0],n:0};
  clearInterval(TI);TI=setInterval(tick,250);
  G={cfg:c,...c,time:c.time||0,clk:[(c.time||0)*1000,(c.time||0)*1000],clkAt:Date.now(),cells:new Uint8Array(c.n*c.n),turn:1,mv:[],sw:false,over:0,path:[],last:-1};
  show('game');render();aiMove();portraitHint()
}
/* Phones play in landscape for real: go fullscreen and lock the orientation, so the browser itself turns the game and
   every dialog, keyboard and system bar follows. This needs a tap (startGame runs from one; for online games the first tap
   on the board does it). Where the browser cannot lock the orientation (iPhone Safari), the CSS fallback in game.css
   rotates the game instead (body.rot, see ui/viewport.js). */
const phone=()=>matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<=700;
function portraitHint(){
  if(!phone()||innerWidth>innerHeight||(screen.orientation&&/landscape/.test(screen.orientation.type)))return;
  try{const d=document.documentElement,lock=()=>screen.orientation.lock('landscape');
    (document.fullscreenElement?Promise.resolve():d.requestFullscreen({navigationUI:'hide'})).then(lock).then(()=>setTimeout(fit,200)).catch(()=>{})}catch{}
}
function unlockTurn(){try{screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock()}catch{}}
document.addEventListener('pointerdown',e=>{if(G&&$('#s-game').classList.contains('on')&&VP.rot&&e.target.closest&&e.target.closest('#gb'))portraitHint()},{capture:true});

/* Online games dock the room chat in the right-hand column when there is room for it (wide landscape screens);
   on phones and small windows the chat stays a button that opens a drawer. Returns true when the chat is docked. */
function placeChat(){
  const inl=G.mode=='online'&&!VP.rot&&innerWidth>=900&&VP.h>=500&&innerWidth>VP.h;
  $('#s-game').classList.toggle('wchat',inl);
  if(inl){const s=$('#gchat'),c=chatEl();if(c.parentNode!==s){s.append(c);c.querySelector('#chat').scrollTop=1e9}$('#gs').classList.remove('on');UN=0;$('#un').textContent=''}
  return inl
}
function render(){
  $('#bsvg').innerHTML=svgBoard(G.n,G.cells,G.path,G.last,human());
  const svg=$('#bsvg svg'),vb=svg.viewBox.baseVal;$('#s-game').style.setProperty('--ar',(vb.width/vb.height).toFixed(4));
  svg.style.setProperty('--turn',G.turn==1?'var(--r)':'var(--b)');svg.dataset.turn=G.over?0:G.turn; // board edge of the idle player fades
  const on=G.mode=='online',mine=human()&&!G.over;
  /* Top bar: both players, a quiet "vs" (the session score once a game has been played), the active player underlined. */
  $('#gvs').textContent=SESS.n?SESS.w[idn(1)]+' – '+SESS.w[idn(2)]:'vs';
  [1,2].forEach(p=>{const e=$('#pl'+p),c=p==1?'--r':'--b',act=!G.over&&G.turn==p,ai=G.mode=='ai'&&G.ai==p,av=ai?aiAv(G.lvl):on&&G.avs?avSvg(G.avs[p-1],G.names[p-1]):G.mode=='ai'?avSvg(S.av,G.names[p-1]):'',
      tag=ai?AIA[G.lvl].lvl:!on?'':G.me==p?'you':G.me&&G.oppOff?'offline':'';
    e.classList.toggle('on',act);e.style.setProperty('--c','var('+c+')');
    e.dataset.uid=on&&G.uids?G.uids[p-1]:'';e.innerHTML=`${av}<span class="nm"><b></b>${flag(G.cc&&G.cc[p-1])}${tag?`<small${tag=='offline'?' class="bad"':''}>${tag}</small>`:''}</span><span class="tm"></span>`;
    e.querySelector('b').textContent=G.names[p-1]});
  moves();clk();stat(on,mine);
  $('#ub').hidden=on||!!G.over;const inl=placeChat();$('#cb').hidden=!on||inl;$('#rb').hidden=!on;
  document.title=!G.over&&human()&&document.hidden?'● Your move · Hex':'Hex'
}
/* Recent moves, newest first. Cells are named like a chess square (column letter + row number); a swap shows as "Swap".
   Colours follow the game: moves alternate, a swap is made by Blue and Red moves next. */
function moves(){
  const n=G.n,mv=G.mv,rows=[];let t=1;
  mv.forEach((m,k)=>{if(m<0){rows.push([k+1,2,'Swap']);t=1}else{rows.push([k+1,t,String.fromCharCode(65+m%n)+((m/n|0)+1)]);t=3-t}});
  $('#mvc').textContent=mv.length||'';
  $('#mvl').innerHTML=rows.length?rows.reverse().slice(0,60).map((r,i)=>`<li${i?'':' class="new"'} style="--c:var(${r[1]==1?'--r':'--b'})"><span class="n">${r[0]}</span><i></i><span>${r[2]}</span></li>`).join(''):'<li class="empty">No moves yet</li>';
  $('#mvl').scrollTop=0
}
/* The turn indicator: one short line that rises into place whenever it changes ("Your turn", "Waiting", "Your turn" + Swap). */
function stat(on,mine){
  const el=$('#gstat');if(G.over){el.hidden=true;el.dataset.k='';return}
  const sw=G.sw&&mine,nm=G.names[G.turn-1],
    t=G.tut&&mine?TUT[Math.min(G.mv.length>>1,3)]:on&&G.me?(mine?'Your turn':G.oppOff?'Opponent disconnected':'Waiting'):G.ai?(mine?'Your turn':'Waiting'):nm+'\u2019s turn',
    k=t+'|'+sw+'|'+G.turn;
  if(el.dataset.k===k&&!el.hidden)return;el.dataset.k=k;
  el.innerHTML='<i class="d"></i><span></span>'+(sw?'<button id="swb" class="p" onclick="swap()">Swap</button>':'');
  el.querySelector('span').textContent=t;el.style.setProperty('--c',G.turn==1?'var(--r)':'var(--b)');el.classList.toggle('mine',mine);
  el.hidden=false;el.classList.remove('up');void el.offsetWidth;el.classList.add('up')
}
document.addEventListener('click',e=>{const t=e.target;if(!G||!t.dataset||t.dataset.i==null||!$('#s-game').classList.contains('on')||!human())return;place(+t.dataset.i)});
function place(i){if(G.mode=='online'){if(human()&&!Net.send({t:'move',i}))toast('Reconnecting… try your move again in a moment');return}if(G.over||G.cells[i])return;chg();if(G.time&&G.clk[G.turn-1]<=0)return end(3-G.turn);G.cells[i]=G.turn;G.mv.push(i);G.last=i;G.sw=false;sfx(G.turn);
if(dist(G.cells,G.n,G.turn)==0)return end(G.turn);if(G.swap&&G.mv.length==1)G.sw=true;G.turn=3-G.turn;render();aiMove()}
function swap(){if(G.mode=='online'){Net.send({t:'swap'});return}chg();if(G.time&&G.clk[G.turn-1]<=0)return end(3-G.turn);const n=G.n,i=G.mv[0],j=(i%n)*n+(i/n|0);G.cells[i]=0;G.cells[j]=2;G.mv.push(-1);G.last=j;G.sw=false;G.turn=1;sfx('swap');render();aiMove()}
function aiMove(){if(G.mode=='online')return;const g=G;if(G.over||!G.ai||G.turn!=G.ai)return;if(G.sw){const n=G.n,i=G.mv[0],m=(n-1)/2;if(Math.max(Math.abs((i/n|0)-m),Math.abs(i%n-m))<=n/4)return setTimeout(()=>G===g&&swap(),600)}
setTimeout(()=>{if(G===g&&!G.over&&G.turn==G.ai){if(G.lvl==3)expert(g);else place(pick(G.ai,G.lvl))}},450)}

function resign(){if(G.mode=='online'){Net.send({t:'resign'});return}end(3-(G.ai?3-G.ai:G.turn))}
/* Finishes the game: score, stats, level, win line and the result sheet. */
function end(w){
  if(G.over)return;
  SESS.w[idn(w)]++;SESS.n++;
  G.over=w;G.path=winPath(G.cells,G.n,w)||[];sfx(w==G.ai?'lose':'win');
  if(G.mode!='online'){const l0=lvl();ST.push({t:Date.now(),mode:G.mode,n:G.n,lvl:G.lvl,win:G.mode=='ai'?w!=G.ai:null,w,mv:G.mv.slice()});LS.set('st',ST);if(lvl()>l0)toast('Level up! You are now level '+lvl())}
  render();
  $('#ot').textContent=G.ai?(w==G.ai?'You lost':'You won'):`${G.names[w-1]} wins`;$('#ov').dataset.r=G.ai?(w==G.ai?'lose':'win'):'n';
  const f=G.cfg.flip,n=G.cfg.names;$('#osub').textContent=(f?n[1]:n[0])+'  '+SESS.w[0]+' – '+SESS.w[1]+'  '+(f?n[0]:n[1]);
  setTimeout(()=>$('#ov').classList.add('on'),900)
}
const closeResult=()=>$('#ov').classList.remove('on');
/* Rematch swaps sides so players alternate who moves first; the score carries over. */
function rematch(){if(G.mode=='online'){if(RS&&RS.room.seats.every(s=>s&&s.online)){Net.send({t:'rematch'});toast('Waiting for your opponent…')}else toast('Your opponent has left.');return}closeResult();const c=G.cfg,s=!c.tut;startGame({...c,names:s?[c.names[1],c.names[0]]:c.names,ai:s&&c.ai?3-c.ai:c.ai,flip:s?!c.flip:c.flip,keep:1})}
function tut(){mode='ai';startGame({mode:'ai',n:7,time:0,swap:false,lvl:0,ai:2,names:[S.name,'Coach'],tut:1})}

/* Time control, chess style: each player has a bank of G.time seconds that runs only on their own turn. G.clk holds both banks in ms
   as of G.clkAt; the bank of G.turn is the one running. Offline, the game ends when the running bank hits zero; online the server decides
   and the client only shows it. */
const clkNow=p=>G.time&&!G.over&&G.turn==p?Math.max(0,G.clk[p-1]-(Date.now()-G.clkAt)):G.clk[p-1];
function chg(){if(!G.time)return;const t=Date.now();G.clk[G.turn-1]=clkNow(G.turn);G.clkAt=t}   // charges the side to move, before the turn changes
const mmss=ms=>{const s=Math.ceil(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
function tick(){
  if(!G||G.over||!G.time||!$('#s-game').classList.contains('on'))return;
  clk();if(G.mode!='online'&&clkNow(G.turn)<=0){G.clk[G.turn-1]=0;end(3-G.turn)}
}
function clk(){[1,2].forEach(p=>{const t=$('#pl'+p+' .tm');if(!t)return;if(!G.time){t.textContent='';return}
  const ms=clkNow(p),txt=mmss(ms);if(t.textContent!==txt)t.textContent=txt;
  t.classList.toggle('low',!G.over&&G.turn==p&&ms<=Math.min(30000,Math.max(10000,G.time*100)))})}   // red when under 10% (between 10 and 30 s)
function undo(){if(G.over||G.mode=='online'||!G.mv.length)return;chg();let k=G.mv.length-1;if(G.ai&&k>0&&rpl(G.mv,k,G.n).turn==G.ai)k--;G.mv=G.mv.slice(0,k);const s=rpl(G.mv,k,G.n);G.cells=s.cells;G.turn=s.turn;G.last=s.last;G.sw=G.swap&&k==1;render();aiMove()}
/* Resign: asks first unless the player switched confirmations off in Settings. */
function askResign(){const go=()=>resign();S.cr===false?go():ask('Resign this game?','The game ends and your opponent wins.','Resign',go,true)}
function canResign(){return !!G&&!G.over&&(G.mode!='online'||!!G.me)}
/* Game menu: one place for everything that is not a move. Rebuilt on every open so it always matches the game. */
function gmenu(force){
  const m=$('#gm');if(force===false||(force===undefined&&m.classList.contains('on')))return m.classList.remove('on');
  const sw=(k,t)=>`<button class="sw" role="switch" aria-checked="${!!S[k]}" onclick="S.${k}=!S.${k};sv();gmenu(true)"><span>${t}</span><i></i></button>`;
  m.innerHTML=`<div class="gs-h"><b>Menu</b><button class="ib" onclick="gmenu(false)" aria-label="Close menu">&#10005;</button></div>
    <div class="gm-b"><button class="p big" onclick="gmenu(false)">Resume game</button>
    <div class="gm-g">${sw('sfx','Sound')}${sw('hap','Vibration')}</div>
    ${canResign()?'<button class="danger big" onclick="gmenu(false);askResign()">Resign game</button>':''}
    <button class="big" onclick="gmenu(false);leave()">Leave to main menu</button></div>`;
  m.classList.add('on');$('#gs').classList.remove('on');
}
function leave(){
  const go=()=>{if(G&&G.mode=='online')Net.leave();$('#gs').classList.remove('on');$('#gm').classList.remove('on');show('home')};
  if(G&&G.mode=='online'&&!G.over)ask('Leave this game?','You will lose it.','Leave',go,true);else go()
}
addEventListener('visibilitychange',()=>{if(!document.hidden)document.title='Hex'});
addEventListener('resize',()=>{if(G&&$('#s-game').classList.contains('on'))render()});

/* A translucent piece follows the pointer over the empty cells you may play. */
(()=>{const gb=$('#gb'),off=g=>g&&g.setAttribute('display','none');
gb.addEventListener('mousemove',e=>{const g=gb.querySelector('.ghost');if(!g)return;const t=e.target;
  if(G&&t.dataset&&t.dataset.i!=null&&!G.cells[+t.dataset.i]&&human()){g.setAttribute('href','img/puck-'+(G.turn==1?'r':'b')+'.png?v=2');g.setAttribute('x',(+t.dataset.x-PUCK/2).toFixed(1));g.setAttribute('y',(+t.dataset.y-PUCK/2).toFixed(1));g.removeAttribute('display')}else off(g)});
gb.addEventListener('mouseleave',()=>off(gb.querySelector('.ghost')))})();
