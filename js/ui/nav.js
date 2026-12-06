/* Screen navigation and the top bar (back button + player nameplate). */
let CUR='home';
const BK={setup:'home',online:'home',room:'online',how:'home',settings:'home',profile:'home',stats:'profile',board:'online',friends:'online',replay:'stats',admin:'settings',quit:'home'}; // where Back goes
const lvl=()=>1+Math.floor(ST.length/3);
const soon=()=>toast('Coming soon');
/* Name chip with the level hexagon attached. */
function np(){$('#np').innerHTML=`<button class="npb" onclick="show('profile')" aria-label="Profile"><span class="nm"></span><span class="lv">Lv ${lvl()}</span></button>`;$('#np .nm').textContent=S.name}
/* Shows screen `id` (section #s-id) and runs its renderer, if it has one. */
function show(id){
  CUR=id;if(Net.room&&id!='room'&&id!='game')Net.leave();if(Net.searching&&id!='online')Net.cancelQuick();$('#bk').style.visibility=id=='home'||id=='game'?'hidden':'visible';np();
  if(id!='game'&&document.fullscreenElement){try{document.exitFullscreen()}catch{}}
  document.body.classList.toggle('ing',id=='game');
  document.querySelectorAll('.scr').forEach(e=>e.classList.toggle('on',e.id=='s-'+id));scrollTo(0,0);
  ({home,online:onl,room:paintRoom,stats,profile,settings,board,admin}[id]||(()=>{}))()
}
const back=()=>show(BK[CUR]||'home');
