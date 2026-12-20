/* Home screen: game menu, self-playing demo board, live online count. */
/* Live count from the server, or the connection state. */
const refreshHome=()=>{const o=$('#onl');if(o)o.textContent=API.state=='ok'?Net.online+(Net.online==1?' player online':' players online'):API.state=='offline'?'Offline':'…'};
let DM;
/* Random moves on a small board, restarted after each win. */
function demo(){
  clearInterval(DM);const n=7;let c=new Uint8Array(n*n),t=1,path=[],k=-1,w=0;
  const draw=()=>{$('#demo').innerHTML=svgBoard(n,c,path,k)};draw();
  DM=setInterval(()=>{if(!$('#s-home').classList.contains('on'))return;if(path.length){if(++w>9){c=new Uint8Array(n*n);path=[];t=1;w=0;k=-1;draw()}return}const e=[];c.forEach((v,i)=>v||e.push(i));k=e[Math.random()*e.length|0];c[k]=t;if(dist(c,n,t)==0)path=winPath(c,n,t)||[];t=3-t;draw()},420)
}
/* Play online opens the Multiplayer window on its Lobbies tab: the open rooms are visible at once. */
function openOnline(){Net.tab='lobbies';show('online')}
const person=c=>`<i class="pp" style="--c:${c}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4.2"/><path d="M3.8 21a8.2 8.2 0 0 1 16.4 0z"/></svg></i>`;
/* A few players' faces on the online button, a different handful each time the menu is drawn. */
const faces=()=>{const p=[];while(p.length<5){const i=AV[Math.random()*AV.length|0];if(!p.includes(i))p.push(i)}return p.map(i=>avSvg(i)).join('')};
function home(){
  $('#s-home').innerHTML=`<div class="home">
    <div class="htop"><button class="round" onclick="settings()" aria-label="Settings">${I.gear}</button><button class="round" onclick="show('how')" aria-label="How to play">${I.help}</button></div>
    <div class="lead"><h1 class="logo">HEX</h1><p class="tag">Connect your two sides first.</p>
      <button class="hero" onclick="openOnline()"><span class="hl"><b>Play online</b><small id="onl"></small></span><span class="stack">${faces()}</span></button>
      <div class="pair">
        <button class="card2 c-ai" onclick="setup('ai')"><span class="stack">${[0,1,2,3].map(aiAv).join('')}</span><b>Vs computer</b></button>
        <button class="card2 c-loc" onclick="setup('local')"><span class="stack">${person('#e0303f')}${person('#1f86e6')}</span><b>Pass &amp; play</b></button>
      </div></div>
    <div class="art"><div id="demo"></div></div>
    <div class="hfoot"><div class="links"><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a></div></div></div>`;
  demo();refreshHome()
}
