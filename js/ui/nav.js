/* Screen navigation and the top bar (back button + player nameplate). */
let CUR='home';
const BK={setup:'home',online:'home',rooms:'online',room:'online',how:'home',settings:'home',profile:'home',stats:'profile',board:'online',friends:'online',replay:'stats',admin:'settings',quit:'home'}; // where Back goes
const lvl=()=>1+Math.floor(ST.length/3);
const soon=()=>toast('Coming soon');
/* Name chip with the level hexagon attached. */
function np(){$('#np').innerHTML=`<button class="npb" onclick="show('profile')" aria-label="Profile"><span class="nm"></span><svg viewBox="0 0 40 46" class="lv"><polygon points="20,3 37,12.5 37,33.5 20,43 3,33.5 3,12.5" fill="#ffd23f" stroke="#1c1233" stroke-width="3" stroke-linejoin="round"/><text x="20" y="29" text-anchor="middle" font-size="17" fill="#1c1233" font-family="Sora,sans-serif">${lvl()}</text></svg></button>`;$('#np .nm').textContent=S.name}
/* Shows screen `id` (section #s-id) and runs its renderer, if it has one. */
function show(id){
  CUR=id;if(Net.room&&id!='room'&&id!='game')Net.leave();if(Net.searching&&id!='online')Net.cancelQuick();$('#bk').style.visibility=id=='home'||id=='game'?'hidden':'visible';np();
  if(id!='game'&&document.fullscreenElement){try{document.exitFullscreen()}catch{}}
  document.body.classList.toggle('ing',id=='game');
  document.querySelectorAll('.scr').forEach(e=>e.classList.toggle('on',e.id=='s-'+id));scrollTo(0,0);
  ({home,online:onl,room:paintRoom,stats,profile,settings,board,admin}[id]||(()=>{}))()
}
const back=()=>show(BK[CUR]||'home');
