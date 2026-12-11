/* Sound effects (Web Audio) and vibration. A placed piece is a short wooden knock: a noise tick plus a low body tone. */
let ac;
function ctx(){ac=ac||new AudioContext();if(ac.state=='suspended')ac.resume();return ac}
function tone(f,d,t='sine',s=1,v=.2){if(!S.sfx)return;try{const c=ctx(),o=c.createOscillator(),g=c.createGain(),n=c.currentTime;o.type=t;o.frequency.setValueAtTime(f,n);o.frequency.exponentialRampToValueAtTime(Math.max(30,f*s),n+d);g.gain.setValueAtTime(S.vol*v,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);o.connect(g).connect(c.destination);o.start();o.stop(n+d)}catch{}}
function knock(f){if(!S.sfx)return;try{const c=ctx(),n=c.currentTime,len=Math.floor(c.sampleRate*.05),b=c.createBuffer(1,len,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3);const s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=b;fl.type='bandpass';fl.frequency.value=f*5;fl.Q.value=.8;g.gain.value=S.vol*.5;s.connect(fl).connect(g).connect(c.destination);s.start(n);tone(f,.09,'triangle',.55,.35)}catch{}}
const SND={f:[190,230]};
/* k: 1 or 2 = a piece placed by that player; 'win' | 'lose' | 'swap' = short jingles. */
function sfx(k){
  if(S.hap&&(k===1||k===2)){try{navigator.vibrate(12)}catch{}}
  if(k===1||k===2)knock(SND.f[k-1]);
  else{const q=k=='win'?[1,1.25,1.5,2]:k=='lose'?[1,.84,.7,.56]:[1.5,1];q.forEach((m,i)=>setTimeout(()=>tone(330*m,.22,'triangle'),i*120))}
}
