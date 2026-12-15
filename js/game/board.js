/* Renders the board as SVG: a wooden plate cut to the playable shape (raster, clipped along the outer cells), carved hex cells,
   coloured border lines with clean mitred corners, and lacquer pieces (raster).
   Cells stay plain polygons (data-i) so taps and hover work on them; pieces and markers ignore the pointer. */
const PUCK = 48;
let BID = 0;       // each drawn board needs its own clip id: a hidden board with the same id would break the visible one   // piece image size in board units (the image holds the hexagon plus its shadow)
function svgBoard(n,cells,path=[],last=-1,act=false){
  const s=20,w=Math.sqrt(3)*s,clip='bk'+(++BID),
    pos=i=>[w*(i%n+(i/n|0)/2),1.5*s*(i/n|0)],
    cr=(x,y,a)=>[x+s*Math.cos(a*Math.PI/180),y+s*Math.sin(a*Math.PI/180)],
    f=v=>v.toFixed(1),
    P2=p=>f(p[0])+','+f(p[1]),
    pts=a=>a.map(P2).join(' '),
    V=(i,A)=>A.map(a=>cr(...pos(i),a)),
    P=new Set(path),won=path.length>0,HEX=[30,90,150,210,270,330];
  let g='',h='',pcs='';
  for(let i=0;i<n*n;i++){
    const[x,y]=pos(i),p=pts(V(i,HEX));
    g+=`<polygon class="cg" transform="translate(.6 .8)" points="${p}"/>`;
    h+=`<polygon data-i="${i}" data-x="${f(x)}" data-y="${f(y)}" class="c${cells[i]?' v'+cells[i]:''}" points="${p}"/>`;
    if(cells[i])pcs+=`<image class="pc${P.has(i)?' w':''}${i===last&&S.last&&!won?' lm':''}" href="img/puck-${cells[i]==1?'r':'b'}.png?v=2" x="${f(x-PUCK/2)}" y="${f(y-PUCK/2)}" width="${PUCK}" height="${PUCK}"/>`
  }
  /* The four sides, each a zigzag along the outer cells, A = top-left, B = top-right, C = bottom-left, D = bottom-right corner.
     Top (A to B) and bottom (C to D) belong to Red; left (A to C) and right (B to D) to Blue. Duplicate points are dropped. */
  const dd=a=>a.filter((p,i)=>!i||Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>.01);
  let T=[],R=[],Bt=[],L=[];
  for(let k=0;k<n;k++){
    T.push(...V(k,[210,270,330]));
    R.push(...V(k*n+n-1,k?[270,330,30]:[330,30]));
    Bt.push(...V((n-1)*n+k,[150,90,30]));
    L.push(...V(k*n,k<n-1?[210,150,90]:[210,150]))
  }
  T=dd(T);R=dd(R);Bt=dd(Bt);L=dd(L);
  const outline=dd([...T,...R,...Bt.slice().reverse(),...L.slice().reverse()]);
  /* Mitred corner: the two strips of width 2*hw meet at C; the wedge between their square ends is filled and split along the
     diagonal, one half in each side's colour. u and v point away from C along each side; I is a cell centre inside the board. */
  const unit=(a,b)=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]);return[(b[0]-a[0])/d,(b[1]-a[1])/d]},
    wedge=(C,a,b,I,hw,c1,c2)=>{
      const u=unit(C,a),v=unit(C,b),
        nm=d=>{let q=[-d[1],d[0]];return q[0]*(I[0]-C[0])+q[1]*(I[1]-C[1])>0?[-q[0],-q[1]]:q},
        n1=nm(u),n2=nm(v),r=[(n2[0]-n1[0])*hw,(n2[1]-n1[1])*hw],det=-u[0]*v[1]+u[1]*v[0],
        t=(-r[0]*v[1]+r[1]*v[0])/det,
        M=[C[0]+n1[0]*hw+t*u[0],C[1]+n1[1]*hw+t*u[1]],
        A1=[C[0]+n1[0]*hw,C[1]+n1[1]*hw],A2=[C[0]+n2[0]*hw,C[1]+n2[1]*hw];
      return`<polygon class="${c1}" points="${pts([C,A1,M])}"/><polygon class="${c2}" points="${pts([C,M,A2])}"/>`},
    last2=a=>a[a.length-2],
    corners=hw=>(c1,c2)=>[
      wedge(T[0],T[1],L[1],pos(0),hw,c1[0],c2[0]),
      wedge(T[T.length-1],last2(T),R[1],pos(n-1),hw,c1[0],c2[0]),
      wedge(L[L.length-1],last2(L),Bt[1],pos((n-1)*n),hw,c2[0],c1[0]),
      wedge(Bt[Bt.length-1],last2(Bt),last2(R),pos(n*n-1),hw,c1[0],c2[0])].join(''),
    sides=(c)=>[['er',T],['eb',R],['er',Bt],['eb',L]].map(([k,a])=>`<polyline class="${c||k}" points="${pts(a)}"/>`).join(''),
    shadow=sides('es')+corners(3.5)(['es'],['es']),
    colour=sides()+corners(2.3)(['er-f'],['eb-f']),
    shine=['er','eb','er','eb'].map((k,i)=>`<polyline class="el" transform="translate(-.5 -.6)" points="${pts([T,R,Bt,L][i])}"/>`).join('');
  let fx='';
  if(won)fx=`<polyline class="wl" pathLength="1" points="${path.map(i=>P2(pos(i))).join(' ')}"/>`;
  else if(last>=0&&cells[last]&&S.last){const p=pos(last);fx=`<polygon class="lmk v${cells[last]}" points="${pts(HEX.map(a=>cr(p[0],p[1],a)).map(q=>[p[0]+(q[0]-p[0])*.64,p[1]+(q[1]-p[1])*.64]))}"/>`}
  const pad=7,mx=-w/2-pad,my=-s-pad,bw=w*(n-1)*1.5+w+2*pad,bh=1.5*s*(n-1)+2*s+2*pad;
  return`<svg class="bd${act?' mine':''}${won?' won':''}" viewBox="${f(mx)} ${f(my)} ${f(bw)} ${f(bh)}"><defs><clipPath id="${clip}"><polygon points="${pts(outline)}"/></clipPath></defs><polygon class="rim" points="${pts(outline)}"/><image href="img/wood.jpg" clip-path="url(#${clip})" x="${f(mx)}" y="${f(my)}" width="${f(bw)}" height="${f(bh)}" preserveAspectRatio="xMidYMid slice"/>${g}${h}${shadow}${colour}${shine}${pcs}${fx}${act?`<image class="ghost" display="none" width="${PUCK}" height="${PUCK}"/>`:''}</svg>`
}
