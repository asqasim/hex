/* Home screen: game menu, self-playing demo board, live online count. */
/* Live count from the server, or the connection state. */
const refreshHome=()=>{const o=$('#onl');if(o)o.textContent=API.state=='ok'?Net.online+(Net.online==1?' player online':' players online'):API.state=='offline'?'Offline mode':'Connecting…'};
let DM;
/* Random moves on a small board, restarted after each win. */
function demo(){
  clearInterval(DM);const n=7;let c=new Uint8Array(n*n),t=1,path=[],k=-1,w=0;
  const draw=()=>{$('#demo').innerHTML=svgBoard(n,c,path,k)};draw();
  DM=setInterval(()=>{if(!$('#s-home').classList.contains('on'))return;if(path.length){if(++w>9){c=new Uint8Array(n*n);path=[];t=1;w=0;k=-1;draw()}return}const e=[];c.forEach((v,i)=>v||e.push(i));k=e[Math.random()*e.length|0];c[k]=t;if(dist(c,n,t)==0)path=winPath(c,n,t)||[];t=3-t;draw()},420)
}
function home(){
  $('#s-home').innerHTML=`<div class="home"><div class="art"><h1>HEX</h1><div id="demo"></div></div><nav class="menu"><button onclick="setup('local')">${I.pp}Pass and Play</button><button onclick="setup('ai')">${I.cpu}VS Computer</button><button onclick="show('online')">${I.globe}<span>Multiplayer<small id="onl"></small></span></button><button onclick="show('how')">${I.help}Help and Rules</button><button onclick="show('settings')">${I.gear}Settings</button><button onclick="if(confirm('Quit Hex?'))show('quit')">${I.exit}Quit</button></nav><div class="hfoot"><button class="dc" onclick="soon()">${I.chat} Join Discord</button><div class="links"><a href="privacy.html">Privacy policy</a><a href="terms.html">Terms</a><a onclick="soon()">Credits</a><a onclick="soon()">Contact</a></div></div></div>`;
  demo();refreshHome()
}
