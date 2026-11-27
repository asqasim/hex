/* Sound effects (Web Audio) and vibration. */
let ac;
function tone(f,d,t='sine',s=1){if(!S.sfx)return;try{ac=ac||new AudioContext();const o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime;o.type=t;o.frequency.setValueAtTime(f,n);o.frequency.exponentialRampToValueAtTime(f*s,n+d);g.gain.setValueAtTime(S.vol*.2,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);o.connect(g).connect(ac.destination);o.start();o.stop(n+d)}catch{}}
const SND={t:'sine',f:[420,560],s:1.4,d:.12};
/* k: 1 or 2 = a stone placed by that player; 'win' | 'lose' | 'swap' = short jingles. */
function sfx(k){
  if(S.hap&&(k===1||k===2)){try{navigator.vibrate(12)}catch{}}
  if(k===1||k===2)tone(SND.f[k-1],SND.d,SND.t,SND.s);
  else{const q=k=='win'?[1,1.25,1.5,2]:k=='lose'?[1,.84,.7,.56]:[1.5,1];q.forEach((m,i)=>setTimeout(()=>tone(SND.f[0]*m,.18,SND.t),i*120))}
}
