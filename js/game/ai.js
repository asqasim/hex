/* Computer opponents. Levels: 0 easy, 1 medium, 2 hard (two-ply), 3 expert (3-ply search in a Web Worker). */
function pick(p,l){const c=G.cells,n=G.n,e=[],q=3-p,m=(n-1)/2,cap=v=>Math.min(v,99);for(let i=0;i<n*n;i++)if(!c[i])e.push(i);if(!G.mv.length)return(n>>1)*n+(n>>1);
const sc=e.map(i=>{c[i]=p;const o=cap(dist(c,n,q)),f=cap(dist(c,n,p));c[i]=0;return[i,o-f-.05*(Math.abs((i/n|0)-m)+Math.abs(i%n-m))]}).sort((a,b)=>b[1]-a[1]);
if(l==0)return Math.random()<.3?sc[0][0]:e[Math.random()*e.length|0];if(l==1)return sc[Math.floor(Math.random()*Math.min(3,sc.length))][0];
let best=sc[0][0],bv=-1e9;for(const[i]of sc.slice(0,8)){c[i]=p;if(dist(c,n,p)==0){c[i]=0;return i}let w=1e9;for(const j of e){if(j==i)continue;c[j]=q;w=Math.min(w,cap(dist(c,n,q))-cap(dist(c,n,p)));c[j]=0}c[i]=0;if(w>bv){bv=w;best=i}}return best}

/* Expert search runs inside a worker built from expertW so the page never freezes. */
function expertW(){onmessage=e=>{const{c,n,p}=e.data,cells=Uint8Array.from(c),m=(n-1)/2,cap=v=>Math.min(v,99),L=[];for(let i=0;i<n*n;i++)if(!cells[i])L.push(i);
if(L.length==n*n){postMessage((n>>1)*n+(n>>1));return}
const adv=pl=>cap(dist(cells,n,3-pl))-cap(dist(cells,n,pl)),cands=(pl,k)=>{const o=[];for(const i of L){if(cells[i])continue;cells[i]=pl;o.push([i,adv(pl)-.05*(Math.abs((i/n|0)-m)+Math.abs(i%n-m))]);cells[i]=0}return o.sort((a,b)=>b[1]-a[1]).slice(0,k).map(x=>x[0])};
const f=(pl,d,al,be)=>{if(dist(cells,n,3-pl)==0)return -1e3;if(d==0)return adv(pl);let best=-1e9;for(const i of cands(pl,6)){cells[i]=pl;const v=dist(cells,n,pl)==0?1e3:-f(3-pl,d-1,-be,-al);cells[i]=0;if(v>best)best=v;if(v>al)al=v;if(al>=be)break}return best};
let bi=-1,bv=-1e9;for(const i of cands(p,10)){cells[i]=p;const v=dist(cells,n,p)==0?1e3:-f(3-p,2,-1e9,1e9);cells[i]=0;if(v>bv){bv=v;bi=i}}postMessage(bi)}}
function expert(g){const ok=()=>G===g&&!G.over&&G.turn==G.ai;try{const w=new Worker(URL.createObjectURL(new Blob(['const N6='+JSON.stringify(N6)+';'+dist+';('+expertW+')()'],{type:'text/javascript'})));w.onerror=()=>{w.terminate();ok()&&place(pick(G.ai,2))};w.onmessage=e=>{w.terminate();ok()&&place(e.data)};w.postMessage({c:G.cells,n:G.n,p:G.ai})}catch{ok()&&place(pick(G.ai,2))}}
