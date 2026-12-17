/* Home screen: game menu, self-playing demo board, live online count. */
/* Live count from the server, or the connection state. */
const refreshHome=()=>{const o=$('#onl');if(o)o.textContent=API.state=='ok'?Net.online+' online':API.state=='offline'?'Offline':'…'};
let DM;
/* Random moves on a small board, restarted after each win. */
function demo(){
  clearInterval(DM);const n=7;let c=new Uint8Array(n*n),t=1,path=[],k=-1,w=0;
  const draw=()=>{$('#demo').innerHTML=svgBoard(n,c,path,k)};draw();
  DM=setInterval(()=>{if(!$('#s-home').classList.contains('on'))return;if(path.length){if(++w>9){c=new Uint8Array(n*n);path=[];t=1;w=0;k=-1;draw()}return}const e=[];c.forEach((v,i)=>v||e.push(i));k=e[Math.random()*e.length|0];c[k]=t;if(dist(c,n,t)==0)path=winPath(c,n,t)||[];t=3-t;draw()},420)
}
/* Play online goes straight to the open rooms: the Lobbies window opens over the menu. */
function openOnline(){show('online');roomsDrawer(true)}
const person=c=>`<i class="pp" style="--c:${c}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4.2"/><path d="M3.8 21a8.2 8.2 0 0 1 16.4 0z"/></svg></i>`;
/* A few players' faces on the online button, a different handful each time the menu is drawn. */
const faces=()=>{const p=[];while(p.length<5){const i=AV[Math.random()*AV.length|0];if(!p.includes(i))p.push(i)}return p.map(i=>avSvg(i)).join('')};
function home(){
  $('#s-home').innerHTML=`<div class="home"><nav class="menu"><h1>HEX</h1><button class="g3d p" onclick="openOnline()">${I.globe}<span class="lbl">Play online<small id="onl"></small></span><span class="stack">${faces()}</span></button><button class="g3d blue" onclick="setup('ai')">${I.cpu}<span class="lbl">Vs computer</span><span class="stack">${[0,1,2,3].map(aiAv).join('')}</span></button><button class="g3d red" onclick="setup('local')">${I.two}<span class="lbl">Pass and play</span><span class="stack">${person('#d9453c')}${person('#3f86cf')}</span></button><button class="g3d" onclick="show('how')">${I.help}<span>How to play</span></button><button class="g3d" onclick="settings()">${I.gear}<span>Settings</span></button></nav><div class="art"><div id="demo"></div></div><div class="hfoot"><div class="links"><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a></div></div></div>`;
  demo();refreshHome()
}
