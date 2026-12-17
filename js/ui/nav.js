/* Screen navigation and the top bar (back button + player nameplate). */
let CUR='home';
const BK={setup:'home',online:'home',how:'home',stats:'home',board:'online',replay:'stats',admin:'home'}; // where Back goes
const lvl=()=>{const m=mine();return lvInfo(m.g,m.w).n};
const soon=()=>toast('Coming soon');
/* Name chip with the level hexagon attached. */
function np(){$('#np').innerHTML=`<button class="npb" onclick="pf('me')" aria-label="Your profile"><span class="nm"></span><span class="lv">Lv ${lvl()}</span></button>`;$('#np .nm').textContent=S.name}
/* Shows screen `id` (section #s-id) and runs its renderer, if it has one. */
function show(id){
  if(id!==CUR)closeAll();if(id!='game'){cdStop();closeResult()}
  CUR=id;if(Net.room&&id!='online'&&id!='game')Net.leave();if(Net.searching&&id!='online')Net.cancelQuick();$('#bk').style.visibility=id=='home'||id=='game'?'hidden':'visible';np();
  if(id!='game'&&!phone()){unlockTurn();if(document.fullscreenElement){try{document.exitFullscreen()}catch{}}}
  document.body.classList.toggle('ing',id=='game');fit();
  document.querySelectorAll('.scr').forEach(e=>e.classList.toggle('on',e.id=='s-'+id));scrollTo(0,0);
  ({home,online:onl,stats,board,admin}[id]||(()=>{}))();if(modalOpen('set'))settings()
}
const back=()=>{if(CUR=='online'&&inLobbyRoom())return leaveRoom();show(BK[CUR]||'home')};
