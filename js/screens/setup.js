/* Game setup screen shared by VS Computer and Pass and Play. */
const SIZES=[7,9,11,13,14,19],TIMES=[0,60,180,300,600,900,1800],tf=v=>v?v/60+' min':'Off';   // time control: each player's total time, in seconds
const SU={n:11,lvl:1,side:0,tm:0,swp:1,p1:'Player 1',p2:'Player 2',...LS.get('su',{})}; // last used setup
function su(k,v){SU[k]=v;LS.set('su',SU);paintSetup()}
function setup(m){mode=m;paintSetup();show('setup')}
const SZL={7:'Tiny',9:'Small',11:'Classic',13:'Large',14:'Pro',19:'Huge'};
/* A row of tap-able tiles (one is always chosen), used for board size, time and the create-room form. */
const opts=(label,items,cur,fn,cols)=>`<div class="opts" style="--cols:${cols}" role="radiogroup" aria-label="${label}">${items.map(([v,big,small])=>`<button role="radio" aria-checked="${v==cur}" class="opt" onclick="${fn}(${v})"><b>${big}</b>${small?`<small>${small}</small>`:''}</button>`).join('')}</div>`;
/* One value out of an ordered list, changed with - and +: board size and time use this instead of a button per value. */
const stepper=(label,list,cur,fn,fmt,sub)=>{const i=Math.max(0,list.indexOf(+cur)),b=(v,sg,t)=>`<button class="stp-b" aria-label="${t}" ${v===undefined?'disabled':''} onclick="${fn}(${v})">${sg}</button>`;
return `<div class="stp" role="group" aria-label="${label}">${b(list[i-1],'\u2212','Decrease '+label.toLowerCase())}<div class="stp-v" aria-live="polite"><b>${fmt(list[i])}</b><small>${sub(list[i])}</small></div>${b(list[i+1],'+','Increase '+label.toLowerCase())}</div>`};
const sizeStep=(cur,fn)=>stepper('Board size',SIZES,cur,fn,v=>v+'\u00d7'+v,v=>SZL[v]);
const timeStep=(cur,fn)=>stepper('Time per player',TIMES,cur,fn,v=>v?v/60+' min':'No timer',v=>v?'per player':'unlimited');
const rulesRow=(n,tm,fnN,fnT)=>`<div class="duo"><div><h3>Board size</h3>${sizeStep(n,fnN)}</div><div><h3>Time per player</h3>${timeStep(tm,fnT)}</div></div>`;
const swapSwitch=(on,fn)=>`<button class="sw" role="switch" aria-checked="${!!on}" onclick="${fn}"><span><b>Swap rule</b><small>The second player may swap sides after the first move</small></span><i></i></button>`;
function paintSetup(){const ai=mode=='ai';
if(!SIZES.includes(SU.n))SU.n=11;if(!TIMES.includes(SU.tm))SU.tm=0;if(!(SU.lvl>=0&&SU.lvl<=3))SU.lvl=1;
const keep=$('#s-setup .sf'),top=keep?keep.scrollTop:0;
$('#s-setup').innerHTML=`<div class="setup"><div id="spb">${svgBoard(SU.n,new Uint8Array(SU.n*SU.n),[],-1,false)}</div><div class="sf card"><h2>${ai?'Vs computer':'Pass and play'}</h2>
${ai?`<section><h3>Opponent</h3><div class="ais" role="radiogroup" aria-label="Difficulty">${AIA.map((a,i)=>`<button role="radio" aria-checked="${SU.lvl==i}" class="${SU.lvl==i?'p':''}" onclick="su('lvl',${i})">${aiAv(i)}<span>${a.name}</span><small>${a.lvl}</small></button>`).join('')}</div></section>
<section><h3>You play</h3><div class="side" role="radiogroup" aria-label="You play">${[[1,'sd-r','Red','plays first'],[2,'sd-b','Blue','plays second'],[0,'sd-x','Random','']].map(([v,c,t,s])=>`<button role="radio" aria-checked="${+SU.side==v}" class="${c}" onclick="su('side',${v})"><span>${t}</span>${s?`<small>${s}</small>`:''}</button>`).join('')}</div></section>`
:`<section><h3>Players</h3><div class="stack2"><input aria-label="Red player" placeholder="Red player" maxlength="20" value="${esc(SU.p1)}" oninput="SU.p1=this.value"><input aria-label="Blue player" placeholder="Blue player" maxlength="20" value="${esc(SU.p2)}" oninput="SU.p2=this.value"></div></section>`}
<section class="rules-s">${rulesRow(SU.n,SU.tm,"su.bind(0,'n')","su.bind(0,'tm')")}${swapSwitch(SU.swp,"su('swp',+!SU.swp)")}</section>
<div class="sf-go"><button class="g3d p go" onclick="goSetup()">Start game</button></div></div></div>`;
if(top)$('#s-setup .sf').scrollTop=top}
function goSetup(){LS.set('su',SU);const hs=+SU.side||1+(Math.random()<.5);startGame({mode,n:SU.n,time:SU.tm,swap:!!SU.swp,lvl:SU.lvl,ai:mode=='ai'?3-hs:0,names:mode=='ai'?(hs==1?[S.name,AIA[SU.lvl].name]:[AIA[SU.lvl].name,S.name]):[SU.p1||'Player 1',SU.p2||'Player 2']})}
