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
function home(){
  $('#s-home').innerHTML=`<div class="home"><nav class="menu"><h1>HEX</h1><button class="g3d p" onclick="show('online')">${I.globe}<span>Play online</span><small id="onl"></small></button><button class="g3d blue" onclick="setup('ai')">${I.cpu}<span>Vs computer</span></button><button class="g3d red" onclick="setup('local')">${I.two}<span>Pass and play</span></button><button class="g3d" onclick="show('how')">${I.help}<span>How to play</span></button><button class="g3d" onclick="settings()">${I.gear}<span>Settings</span></button></nav><div class="art"><div id="demo"></div></div><div class="hfoot"><div class="links"><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a></div></div></div>`;
  demo();refreshHome()
}
