/* Game flow: start, turns, timer, undo, win handling and the head-to-head session score. */
let TI;                        // turn-timer interval
let SESS={w:[0,0],n:0};        // wins per player and games played in the current head-to-head session
const human=()=>G.mode=='online'?!G.over&&G.turn===G.me:!G.over&&(!G.ai||G.turn!=G.ai);
const idn=c=>c==1?(G.cfg.flip?1:0):(G.cfg.flip?0:1);   // which of the two players is behind a colour
const TUT=['You are Red: link the two red edges. Tap a cell to start.','Blue wants to join the blue edges and is in your way. Build around it.','Stones only need to touch neighbouring cells. Keep going.','Close the gap: any unbroken chain top to bottom wins.'];

/* cfg: {mode,n,time,swap,lvl,ai,names[,tut,flip,keep]}. ai = colour played by the computer (0 = none). */
function startGame(c){
  if(!c.keep)SESS={w:[0,0],n:0};
  clearInterval(TI);TI=setInterval(tick,1000);
  G={cfg:c,...c,left:c.time||0,time:c.time||0,cells:new Uint8Array(c.n*c.n),turn:1,mv:[],sw:false,over:0,path:[],last:-1};
  show('game');render();aiMove();portraitHint()
}
/* Phones are happiest in landscape: ask for it, or just suggest it. */
function portraitHint(){try{if(matchMedia('(orientation:portrait) and (max-width:700px)').matches){toast('Tip: turn your phone sideways for the best view');document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape')).catch(()=>{})}}catch{}}

/* Online games dock the room chat in the right-hand column when there is room for it (wide landscape screens);
   on phones and small windows the chat stays a button that opens a drawer. Returns true when the chat is docked. */
function placeChat(){
  const inl=G.mode=='online'&&matchMedia('(min-width:900px) and (min-height:500px) and (orientation:landscape)').matches;
  $('#s-game').classList.toggle('wchat',inl);
  if(inl){const s=$('#gchat'),c=chatEl();if(c.parentNode!==s){s.append(c);c.querySelector('#chat').scrollTop=1e9}$('#gs').classList.remove('on');UN=0;$('#un').textContent=''}
  return inl
}
function render(){
  $('#gb').innerHTML=svgBoard(G.n,G.cells,G.path,G.last,human());
  const svg=$('#gb svg');svg.style.setProperty('--turn',G.turn==1?'var(--r)':'var(--b)');svg.dataset.turn=G.over?0:G.turn; // board edge of the idle player fades
  const on=G.mode=='online',mine=human()&&!G.over;
  $('#gh').innerHTML=`<b>Game ${SESS.n+(G.over?0:1)}</b><span>${G.n} × ${G.n}${G.time?' · '+G.time+'s timer':''}${on?' · online':''}</span>`;
  [1,2].forEach(p=>{const e=$('#pl'+p),c=p==1?'--r':'--b',act=!G.over&&G.turn==p;e.classList.toggle('on',act);e.style.setProperty('--c','var('+c+')');
    e.innerHTML=`<span class="dot" style="background:var(${c})"></span><span class="pn"><b></b><small></small></span><span class="tm"></span><span class="sc">${SESS.w[idn(p)]}</span>`;
    e.querySelector('b').textContent=G.names[p-1];
    e.querySelector('small').textContent=!on?'':G.me==p?'You':G.me&&G.oppOff?'Disconnected':G.me?'':p==1?'Red':'Blue'});
  clk();
  const gst=$('.gst');gst.classList.toggle('mine',mine);gst.classList.toggle('done',!!G.over);gst.style.setProperty('--c',G.over?'var(--hi)':G.turn==1?'var(--r)':'var(--b)');
  $('#status').textContent=G.over?`${G.names[G.over-1]} wins`:G.sw&&mine?'Swap available: take over the first move or play on.':on&&G.me?(mine?'Your move':`Waiting for ${G.names[G.turn-1]}`):`${G.names[G.turn-1]} to move`;
  if(on&&G.oppOff&&!G.over)$('#status').textContent+=' (opponent disconnected)';
  if(G.tut&&!G.over&&mine)$('#status').textContent=TUT[Math.min(G.mv.length>>1,3)];
  $('#swb').hidden=!(G.sw&&mine);$('#ub').hidden=on||!!G.over;const inl=placeChat();$('#cb').hidden=!on||inl;$('#rsb').hidden=!on||!!G.over||!G.me;$('#rb').hidden=!on;
  $('#mvs').textContent=G.last>=0?`Last move: ${G.cells[G.last]==1?'Red':'Blue'} ${String.fromCharCode(65+G.last%G.n)}${(G.last/G.n|0)+1}`:'No moves yet';
  document.title=!G.over&&human()&&document.hidden?'● Your move · Hex':'Hex'
}
document.addEventListener('click',e=>{const t=e.target;if(!G||!t.dataset||t.dataset.i==null||!$('#s-game').classList.contains('on')||!human())return;place(+t.dataset.i)});
function place(i){if(G.mode=='online'){if(human()&&!Net.send({t:'move',i}))toast('Reconnecting… try your move again in a moment');return}if(G.over||G.cells[i])return;G.cells[i]=G.turn;G.mv.push(i);G.last=i;G.sw=false;G.left=G.time;sfx(G.turn);
if(dist(G.cells,G.n,G.turn)==0)return end(G.turn);if(G.swap&&G.mv.length==1)G.sw=true;G.turn=3-G.turn;render();aiMove()}
function swap(){if(G.mode=='online'){Net.send({t:'swap'});return}const n=G.n,i=G.mv[0],j=(i%n)*n+(i/n|0);G.cells[i]=0;G.cells[j]=2;G.mv.push(-1);G.last=j;G.left=G.time;G.sw=false;G.turn=1;sfx('swap');render();aiMove()}
function aiMove(){if(G.mode=='online')return;const g=G;if(G.over||!G.ai||G.turn!=G.ai)return;if(G.sw){const n=G.n,i=G.mv[0],m=(n-1)/2;if(Math.max(Math.abs((i/n|0)-m),Math.abs(i%n-m))<=n/4)return setTimeout(()=>G===g&&swap(),600)}
setTimeout(()=>{if(G===g&&!G.over&&G.turn==G.ai){if(G.lvl==3)expert(g);else place(pick(G.ai,G.lvl))}},450)}

function resign(){if(G.mode=='online'){Net.send({t:'resign'});return}end(3-(G.ai?3-G.ai:G.turn))}
/* Finishes the game: score, stats, achievements, win line and the result sheet. */
function end(w){
  if(G.over)return;
  SESS.w[idn(w)]++;SESS.n++;
  G.over=w;G.path=winPath(G.cells,G.n,w)||[];sfx(w==G.ai?'lose':'win');
  if(G.mode!='online'){const b0=ACH.filter(a=>a[1]()).length;ST.push({t:Date.now(),mode:G.mode,n:G.n,lvl:G.lvl,win:G.mode=='ai'?w!=G.ai:null,w,mv:G.mv.slice()});LS.set('st',ST);if(ACH.filter(a=>a[1]()).length>b0)toast('Achievement unlocked!')}
  render();
  $('#ot').textContent=G.ai?(w==G.ai?'You lost':'You won'):`${G.names[w-1]} wins`;
  const f=G.cfg.flip,n=G.cfg.names;$('#osub').textContent=(f?n[1]:n[0])+'  '+SESS.w[0]+' – '+SESS.w[1]+'  '+(f?n[0]:n[1]);
  setTimeout(()=>$('#ov').classList.add('on'),900)
}
const closeResult=()=>$('#ov').classList.remove('on');
/* Rematch swaps sides so players alternate who moves first; the score carries over. */
function rematch(){if(G.mode=='online'){if(RS&&RS.room.seats.every(s=>s&&s.online)){Net.send({t:'rematch'});toast('Waiting for your opponent…')}else toast('Your opponent has left.');return}closeResult();const c=G.cfg,s=!c.tut;startGame({...c,names:s?[c.names[1],c.names[0]]:c.names,ai:s&&c.ai?3-c.ai:c.ai,flip:s?!c.flip:c.flip,keep:1})}
function tut(){mode='ai';startGame({mode:'ai',n:7,time:0,swap:false,lvl:0,ai:2,names:[S.name,'Coach'],tut:1})}

function tick(){if(G&&G.mode=='online'){if(!G.over&&G.time&&G.left>0&&$('#s-game').classList.contains('on')){G.left--;clk()}return}if(!G||G.over||!G.time||!$('#s-game').classList.contains('on')||!human())return;if(--G.left<=0)return end(3-G.turn);clk()}
function clk(){[1,2].forEach(p=>{const t=$('#pl'+p+' .tm');if(!t)return;const a=!!G.time&&!G.over&&G.turn==p;t.textContent=a?G.left+'s':'';t.classList.toggle('low',a&&G.left<=10)})}
function undo(){if(G.over||G.mode=='online'||!G.mv.length)return;let k=G.mv.length-1;if(G.ai&&k>0&&rpl(G.mv,k,G.n).turn==G.ai)k--;G.mv=G.mv.slice(0,k);const s=rpl(G.mv,k,G.n);G.cells=s.cells;G.turn=s.turn;G.last=s.last;G.sw=G.swap&&k==1;G.left=G.time;render();aiMove()}
function gmenu(){$('#gm').classList.toggle('on')}
function leave(){if(G&&G.mode=='online'){if(!G.over&&!confirm('Leave this game? You will lose it.'))return;Net.leave()}$('#gs').classList.remove('on');$('#gm').classList.remove('on');show('home')}
addEventListener('visibilitychange',()=>{if(!document.hidden)document.title='Hex'});
addEventListener('resize',()=>{if(G&&$('#s-game').classList.contains('on'))render()});

/* A translucent piece follows the pointer over the empty cells you may play. */
(()=>{const gb=$('#gb'),off=g=>g&&g.setAttribute('display','none');
gb.addEventListener('mousemove',e=>{const g=gb.querySelector('.ghost');if(!g)return;const t=e.target;
  if(G&&t.dataset&&t.dataset.i!=null&&!G.cells[+t.dataset.i]&&human()){g.setAttribute('href','img/puck-'+(G.turn==1?'r':'b')+'.png');g.setAttribute('x',(+t.dataset.x-PUCK/2).toFixed(1));g.setAttribute('y',(+t.dataset.y-PUCK/2).toFixed(1));g.removeAttribute('display')}else off(g)});
gb.addEventListener('mouseleave',()=>off(gb.querySelector('.ghost')))})();
