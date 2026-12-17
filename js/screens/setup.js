/* Game setup screen shared by VS Computer and Pass and Play. */
const SIZES=[7,9,11,13,14,19],TIMES=[0,60,180,300,600,900,1800],tf=v=>v?v/60+' min':'Off';   // time control: each player's total time, in seconds
const SU={n:11,lvl:1,side:0,tm:0,swp:1,p1:'Player 1',p2:'Player 2',...LS.get('su',{})}; // last used setup
function su(k,v){SU[k]=v;LS.set('su',SU);paintSetup()}
function setup(m){mode=m;paintSetup();show('setup')}
function paintSetup(){const ai=mode=='ai',o=(l,c,f)=>l.map(v=>`<option value="${v}" ${v==c?'selected':''}>${f(v)}</option>`).join('');
if(!SIZES.includes(SU.n))SU.n=11;if(!TIMES.includes(SU.tm))SU.tm=0;if(!(SU.lvl>=0&&SU.lvl<=3))SU.lvl=1;
$('#s-setup').innerHTML=`<div class="setup"><div id="spb">${svgBoard(SU.n,new Uint8Array(SU.n*SU.n),[],-1,false)}</div><div class="sf"><h2>${ai?'Vs computer':'Pass and play'}</h2>
<div><span>Board</span><select aria-label="Board size" onchange="su('n',+this.value)">${o(SIZES,SU.n,v=>v+' \u00d7 '+v)}</select></div>
${ai?`<div><span>Difficulty</span><div class="ais" role="radiogroup" aria-label="Difficulty">${AIA.map((a,i)=>`<button role="radio" aria-checked="${SU.lvl==i}" class="${SU.lvl==i?'p':''}" onclick="su('lvl',${i})">${aiAv(i)}<span>${a.name}</span><small>${a.lvl}</small></button>`).join('')}</div></div><div><span>You play</span><div class="side" role="radiogroup" aria-label="You play">${[[1,'sd-r','Red','plays first'],[2,'sd-b','Blue','plays second'],[0,'sd-x','Random','']].map(([v,c,t,s])=>`<button role="radio" aria-checked="${+SU.side==v}" class="${c}" onclick="su('side',${v})"><span>${t}</span>${s?`<small>${s}</small>`:''}</button>`).join('')}</div></div>`:`<div><span>Players</span><div class="stack2"><input aria-label="Red player" placeholder="Red player" value="${esc(SU.p1)}" oninput="SU.p1=this.value"><input aria-label="Blue player" placeholder="Blue player" value="${esc(SU.p2)}" oninput="SU.p2=this.value"></div></div>`}
<div><span>Time control <small class="mu">(per player)</small></span><select aria-label="Time control per player" onchange="su('tm',+this.value)">${o(TIMES,SU.tm,tf)}</select></div>
<label class="chk"><input type="checkbox" ${SU.swp?'checked':''} onchange="SU.swp=+this.checked"> Swap rule</label>
<button class="p big go" onclick="goSetup()">Start game</button></div></div>`}
function goSetup(){LS.set('su',SU);const hs=+SU.side||1+(Math.random()<.5);startGame({mode,n:SU.n,time:SU.tm,swap:!!SU.swp,lvl:SU.lvl,ai:mode=='ai'?3-hs:0,names:mode=='ai'?(hs==1?[S.name,AIA[SU.lvl].name]:[AIA[SU.lvl].name,S.name]):[SU.p1||'Player 1',SU.p2||'Player 2']})}
