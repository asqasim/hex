/* Small HTML builders shared by the setup and room screens. */
const seg=(cb,o,k,opts)=>`<div class="seg">${opts.map(([v,t])=>`<button class="${o[k]==v?'p':''}" onclick="${cb}('${k}',${v})">${t}</button>`).join('')}</div>`; // segmented choice
const fr=(t,h)=>`<div class="fr"><span class="mu">${t}</span>${h}</div>`;   // labelled row
const dt=c=>`<i class="dot" style="background:var(${c});display:inline-block;margin-right:.3rem"></i>`; // colour dot
const opt=(ic,t,s,f)=>`<button class="opt" onclick="${f}"><span class="ic">${ic}</span><span><b>${t}</b><small>${s}</small></span><span class="ch">›</span></button>`; // big list option
/* Minus / value / plus stepper; cb(key,newValue) is called by the buttons. */
const stp=(cb,o,k,list,fmt)=>{const i=Math.max(0,list.indexOf(o[k])),dn=list[Math.max(0,i-1)],up=list[Math.min(list.length-1,i+1)];return`<div class="stp"><button aria-label="Decrease" ${i==0?'disabled':''} onclick="${cb}('${k}',${dn})">\u2212</button><b>${fmt(list[i])}</b><button aria-label="Increase" ${i==list.length-1?'disabled':''} onclick="${cb}('${k}',${up})">+</button></div>`};
