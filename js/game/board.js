/* Renders the board as SVG: a wooden plate (raster), carved hex cells, coloured edges and lacquer pieces (raster).
   Cells stay plain polygons (data-i) so taps and hover work on them; pieces and markers ignore the pointer. */
const PUCK = 48;   // piece image size in board units (the image holds the hexagon plus its shadow)
function svgBoard(n,cells,path=[],last=-1,act=false){
  const s=20,w=Math.sqrt(3)*s,
    pos=i=>[w*(i%n+(i/n|0)/2),1.5*s*(i/n|0)],
    cr=(x,y,a)=>[x+s*Math.cos(a*Math.PI/180),y+s*Math.sin(a*Math.PI/180)].map(v=>v.toFixed(1)).join(','),
    pt=(x,y,A)=>A.map(a=>cr(x,y,a)).join(' '),
    P=new Set(path),won=path.length>0,HEX=[30,90,150,210,270,330];
  let g='',h='',pcs='',T='',B='',L='',Rg='',fx='';
  for(let i=0;i<n*n;i++){
    const[x,y]=pos(i),p=pt(x,y,HEX);
    g+=`<polygon class="cg" transform="translate(.6 .8)" points="${p}"/>`;
    h+=`<polygon data-i="${i}" data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" class="c${cells[i]?' v'+cells[i]:''}" points="${p}"/>`;
    if(cells[i])pcs+=`<image class="pc${P.has(i)?' w':''}${i===last&&S.last&&!won?' lm':''}" href="img/puck-${cells[i]==1?'r':'b'}.png?v=2" x="${(x-PUCK/2).toFixed(1)}" y="${(y-PUCK/2).toFixed(1)}" width="${PUCK}" height="${PUCK}"/>`
  }
  for(let k=0;k<n;k++){let[x,y]=pos(k);T+=pt(x,y,[210,270,330])+' ';[x,y]=pos((n-1)*n+k);B+=pt(x,y,[150,90,30])+' ';[x,y]=pos(k*n);L+=pt(x,y,[210,150,90])+' ';[x,y]=pos(k*n+n-1);Rg+=pt(x,y,[270,330,30])+' '}
  const E=(c,pts)=>`<polyline class="es" points="${pts}"/><polyline class="${c}" points="${pts}"/><polyline class="el" transform="translate(-.5 -.6)" points="${pts}"/>`;
  if(won)fx=`<polyline class="wl" pathLength="1" points="${path.map(i=>pos(i).map(v=>v.toFixed(1)).join(',')).join(' ')}"/>`;
  else if(last>=0&&S.last){const[x,y]=pos(last);fx=`<circle cx="${x}" cy="${y}" r="3" fill="#fff" opacity=".85" pointer-events="none"/>`}
  const bw=w*(n-1)*1.5+w+18,bh=1.5*s*(n-1)+2*s+18,mx=-w/2-9,my=-s-9;
  return`<svg class="bd${act?' mine':''}${won?' won':''}" viewBox="${mx} ${my} ${bw} ${bh}"><image href="img/wood.jpg" x="${mx}" y="${my}" width="${bw}" height="${bh}" preserveAspectRatio="xMidYMid slice"/><rect class="frame" x="${mx+1.5}" y="${my+1.5}" width="${bw-3}" height="${bh-3}"/><rect class="frame2" x="${mx+3.5}" y="${my+3.5}" width="${bw-7}" height="${bh-7}"/>${g}${h}${E('er',T)}${E('er',B)}${E('eb',L)}${E('eb',Rg)}${pcs}${fx}${act?`<image class="ghost" display="none" width="${PUCK}" height="${PUCK}"/>`:''}</svg>`
}
