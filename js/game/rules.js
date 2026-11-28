/* Hex rules: connection distance, winning path and move-list replay.
   Cells are indexed row*n+col. Player 1 (red) joins top to bottom, player 2 (blue) left to right. */
const N6=[[0,1],[0,-1],[1,0],[-1,0],[-1,1],[1,-1]]; // neighbours of a cell

/* Fewest empty cells player p still needs to connect their edges (0 = already won). */
function dist(c,n,p){const d=new Int32Array(n*n).fill(1e9),B=[],q=3-p,push=(i,v)=>{if(v<d[i]){d[i]=v;(B[v]||(B[v]=[])).push(i)}};
for(let k=0;k<n;k++){const i=p==1?k:k*n;if(c[i]!=q)push(i,c[i]==p?0:1)}
for(let v=0;v<B.length;v++){const l=B[v];if(!l)continue;for(let j=0;j<l.length;j++){const i=l[j];if(d[i]!==v)continue;const r=i/n|0,cc=i%n;if((p==1?r:cc)==n-1)return v;
for(const[a,b]of N6){const R=r+a,C=cc+b;if(R<0||C<0||R>=n||C>=n)continue;const k=R*n+C;if(c[k]!=q)push(k,v+(c[k]==p?0:1))}}}return 1e9}

/* Chain of cells connecting p's edges, or null. */
function winPath(c,n,p){const par=new Int32Array(n*n).fill(-2),Q=[];for(let k=0;k<n;k++){const i=p==1?k:k*n;if(c[i]==p){par[i]=-1;Q.push(i)}}
for(let h=0;h<Q.length;h++){const i=Q[h],r=i/n|0,cc=i%n;if((p==1?r:cc)==n-1){const P=[];for(let x=i;x>=0;x=par[x])P.push(x);return P}
for(const[a,b]of N6){const R=r+a,C=cc+b;if(R<0||C<0||R>=n||C>=n)continue;const k=R*n+C;if(c[k]==p&&par[k]==-2){par[k]=i;Q.push(k)}}}return null}

/* Board state after the first k entries of a move list (-1 marks a swap). */
function rpl(mv,k,n){const c=new Uint8Array(n*n);let t=1,last=-1;for(let x=0;x<k;x++){const m=mv[x];if(m<0){const i=mv[0],j=(i%n)*n+(i/n|0);c[i]=0;c[j]=2;t=1;last=j}else{c[m]=t;last=m;t=3-t}}return{cells:c,turn:t,last}}

/* The server reuses these rules, so the browser and the server always agree. */
if(typeof module!=='undefined')module.exports={N6,dist,winPath,rpl};
