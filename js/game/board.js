/* Renders the board as SVG. A stone is simply a filled cell (class v1 / v2). */
function svgBoard(n,cells,path=[],last=-1,act=false){
  const s=20,w=Math.sqrt(3)*s,
    pos=i=>[w*(i%n+(i/n|0)/2),1.5*s*(i/n|0)],
    cr=(x,y,a)=>[x+s*Math.cos(a*Math.PI/180),y+s*Math.sin(a*Math.PI/180)].map(v=>v.toFixed(1)).join(','),
    pt=(x,y,A)=>A.map(a=>cr(x,y,a)).join(' '),
    P=new Set(path),won=path.length>0;
  let h='',T='',B='',L='',Rg='',fx='';
  for(let i=0;i<n*n;i++){const[x,y]=pos(i);h+=`<polygon data-i="${i}" class="c${cells[i]?' v'+cells[i]:''}${P.has(i)?' w':''}" points="${pt(x,y,[30,90,150,210,270,330])}"/>`}
  for(let k=0;k<n;k++){let[x,y]=pos(k);T+=pt(x,y,[210,270,330])+' ';[x,y]=pos((n-1)*n+k);B+=pt(x,y,[150,90,30])+' ';[x,y]=pos(k*n);L+=pt(x,y,[210,150,90])+' ';[x,y]=pos(k*n+n-1);Rg+=pt(x,y,[270,330,30])+' '}
  if(won)fx=`<polyline class="wl" pathLength="1" points="${path.map(i=>pos(i).map(v=>v.toFixed(1)).join(',')).join(' ')}"/>`;
  else if(last>=0&&S.last){const[x,y]=pos(last);fx=`<circle cx="${x}" cy="${y}" r="3.5" fill="#fff" opacity=".9" pointer-events="none"/>`}
  const bw=w*(n-1)*1.5+w+16,bh=1.5*s*(n-1)+2*s+16,mx=-w/2-8,my=-s-8;
  return`<svg class="bd${act?' act':''}${won?' won':''}" viewBox="${mx} ${my} ${bw} ${bh}"><rect class="plate" x="${mx}" y="${my}" width="${bw}" height="${bh}"/>${h}<polyline class="er" points="${T}"/><polyline class="er" points="${B}"/><polyline class="eb" points="${L}"/><polyline class="eb" points="${Rg}"/>${fx}</svg>`
}
