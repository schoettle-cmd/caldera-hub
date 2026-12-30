// @ts-nocheck
/**
 * The scene of "pick the winner": two cities and the shots between them (Studio order cal-product-pick-winner-v1).
 * Ported from the approved design in caldera-studio/design/pick-winner/tools/src; change the look only with a new design.
 * The picture is a pure function of the film time t. It runs in two places: in the browser on a canvas (pickpage.ts ships it as
 * text) and on the server on a small software canvas for the link picture (pickcard.ts). mk(w, h) makes a canvas for each.
 * DATA is what pick.ts sends: building sizes with no names, and the shots that are public.
 */
/* eslint-disable */
export function pickScene(DATA, mk) {
'use strict';
const TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const sm=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const eio=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const eout=x=>1-Math.pow(1-x,3);
const eback=x=>{const c=1.70158;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const mix3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const css=(c,a)=>a===undefined?`rgb(${c[0]|0},${c[1]|0},${c[2]|0})`:`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
// ================= sprites: all art is drawn by code at load, then blitted =================
const FH=8,SD=8;
const F3={A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',H:'55755',I:'72227',J:'11152',K:'55655',L:'44447',M:'57755',N:'65555',O:'25552',P:'65644',Q:'25563',R:'65655',S:'34216',T:'72222',U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247','-':'00700','.':'00002','0':'75557','1':'26227','2':'61247','3':'61216','4':'55711','5':'74616','6':'34757','7':'71222','8':'75757','9':'75716'};
function txt(x,s,px,py,col){x.fillStyle=col;let cx=px;for(const ch of s.toUpperCase()){const g=F3[ch];if(g)for(let r=0;r<5;r++){const v=+g[r];for(let b=0;b<3;b++)if(v&(4>>b))x.fillRect(cx+b,py+r,1,1)}cx+=4}return cx-px}
const PAL={ // wall, wall dark, trim, glass, glass 2, roof
 glass:[['#5d8fb0','#3f6f93','#cfe6f2','#8ec3de','#6aa6c8','#4a5560'],['#4fa39a','#35807a','#d5efe8','#8fd6cb','#62b5aa','#4a5560'],['#7f8fc4','#5f6fa6','#dfe4f7','#aebbe8','#8898d0','#50556a'],['#c58f5a','#9c6c3f','#f3dfc2','#e9c08a','#cfa06a','#5a5048']],
 brick:[['#b5654a','#8f4a36','#e8d2b0','#33485e','#4b6682','#5a4a44'],['#c98a4e','#a06a38','#f0dcb4','#2f4459','#48627d','#5d5048'],['#9c5a5f','#7b4348','#e6cfc4','#31465c','#4a6480','#55484a']],
 deco:[['#d9c7a0','#b6a37c','#f4ead0','#3a5068','#577592','#6d6558'],['#c9b5b0','#a59089','#efe2dc','#394e66','#56728f','#665d5a'],['#a9c2b4','#86a092','#e2efe6','#37505f','#557488','#5a6660']],
 brutal:[['#9a9a94','#7b7b76','#c4c4bc','#27384a','#3f566d','#5b5b58'],['#a89c8c','#887d6f','#cfc5b5','#2a3a4b','#42586e','#5f584f']],
 hub:[['#1f4d57','#163a43','#ff8a3c','#3f93a0','#2c7480','#12303a']],
 civic:[['#e6dfd0','#c3bba9','#ffffff','#3b5169','#5a7896','#7a8a80']],
 house:[['#d98b5f','#b56e47','#f3e3c8','#34495f','#4d6985','#7c3f33'],['#7fae8a','#5f8e6b','#eef3dc','#34495f','#4d6985','#4f5a66'],['#d8c06a','#b59d4c','#fbf3d2','#34495f','#4d6985','#6a4a3a'],['#8aa6cf','#6a86b0','#eef2fb','#34495f','#4d6985','#3f4a5c']],
 rival:[['#6a5a8c','#4d4070','#d8ccf2','#9a86d6','#7a66b8','#3c3450'],['#7a4f78','#5c3a5c','#f0d0ea','#c08ad0','#9a68ac','#40304a'],['#4f5f8f','#3a4770','#ccd6f5','#8b9be0','#6a7ac0','#333a55']]};
function floorArt(x,P,style,bx,bw,y,fh,k,ground,r,wins,seed){
 if(ground){x.fillStyle=P[1];x.fillRect(bx,y,bw,fh);x.fillStyle='#1d2a38';x.fillRect(bx+2,y+2,bw-4,fh-2);
  const aw=['#d9534f','#3f8f6f','#e0a23a','#4a7fc0','#b05fa8'][Math.floor(r()*5)];
  for(let i=bx+1;i<bx+bw-1;i++){x.fillStyle=(i>>1)&1?aw:'#f2ead8';x.fillRect(i,y+1,1,2)}
  const dx=bx+3+Math.floor(r()*Math.max(1,bw-9));x.fillStyle=P[2];x.fillRect(dx,y+3,3,fh-3);x.fillStyle='#0f1820';x.fillRect(dx+1,y+4,1,fh-4);
  wins.push([bx+2,y+3,bw-4,fh-4,2]);return}
 if(style==='glass'||style==='hub'||style==='rival'){
  x.fillStyle=P[1];x.fillRect(bx,y,bw,1);
  for(let i=bx+1;i<bx+bw-1;i+=4){x.fillStyle=hash(i*.37+k*1.3+seed)<.5+.35*Math.sin((i+k*2.5)*.12+seed)?P[3]:P[4];x.fillRect(i,y+1,3,fh-1);x.fillStyle='rgba(255,255,255,.22)';x.fillRect(i,y+1,3,1);wins.push([i,y+2,3,fh-3,0])}
  if(style==='hub'){if(k%4==3){x.fillStyle=P[2];x.fillRect(bx,y,bw,1)}x.fillStyle=P[2];x.fillRect(bx+(bw>>1)-1,y,1,fh)}
  if(style==='rival'&&k%5==4){x.fillStyle=P[2];x.fillRect(bx,y,bw,1)}
  return}
 if(style==='brick'||style==='house'){
  for(let i=0;i<bw*fh/6;i++){x.fillStyle=r()<.5?P[1]:'rgba(255,255,255,.10)';x.fillRect(bx+Math.floor(r()*(bw-1)),y+Math.floor(r()*fh),2,1)}
  for(let i=bx+2;i<bx+bw-4;i+=6){x.fillStyle=P[3];x.fillRect(i,y+2,3,4);x.fillStyle=P[4];x.fillRect(i,y+2,3,1);x.fillStyle=P[2];x.fillRect(i-1,y+6,5,1);wins.push([i,y+2,3,4,1])}
  return}
 if(style==='deco'||style==='civic'){
  for(let i=bx;i<bx+bw;i+=5){x.fillStyle=P[2];x.fillRect(i,y,1,fh);x.fillStyle=P[1];x.fillRect(i+1,y,1,fh)}
  for(let i=bx+2;i<bx+bw-3;i+=5){x.fillStyle=P[3];x.fillRect(i,y+1,3,fh-2);x.fillStyle=P[4];x.fillRect(i,y+1,3,1);wins.push([i,y+1,3,fh-2,1])}
  return}
 x.fillStyle=P[2];x.fillRect(bx,y,bw,1);x.fillStyle=P[1];x.fillRect(bx,y+fh-1,bw,1);x.fillStyle=P[3];x.fillRect(bx+2,y+2,bw-4,3);
 for(let i=bx+2;i<bx+bw-6;i+=7){x.fillStyle=P[0];x.fillRect(i+5,y+2,2,3);wins.push([i,y+2,5,3,0])}
}
function genCap(style,w,P){const B=26,[c,x]=mk(w+SD,B);
 const R=(a,b,ww,hh,col)=>{x.fillStyle=col;x.fillRect(a|0,B-b-hh,Math.max(1,ww|0),hh)};let beacon=null;const m=w>>1;
 if(style==='hub'){R(4,0,w-8,3,P[1]);R(2,3,w-4,2,P[2]);R(8,5,w-16,4,P[0]);R(6,9,w-12,1,P[2]);R(m-1,10,2,14,'#c9d3d8');beacon=[m,25]}
 else if(style==='deco'||style==='rival'){for(let i=0;i<6;i++)R(m-6+i,i*2,12-2*i,2,i&1?P[2]:P[0]);R(m,12,1,12,P[2]);beacon=[m,25]}
 else if(style==='brick'){R(5,0,1,4,'#3a3030');R(11,0,1,4,'#3a3030');R(3,4,11,7,'#8a5a3c');R(3,6,11,1,'#5e3c28');R(4,11,9,1,'#6b4630');R(6,12,5,1,'#6b4630');R(w-12,0,6,3,'#777')}
 else if(style==='brutal'){R(4,0,12,5,P[1]);R(w-14,0,8,3,P[1]);R(w-11,3,1,8,'#bbb');R(w-13,10,5,1,'#ddd')}
 else if(style==='civic'){for(let i=0;i<7;i++)R(2+i*3,i,w-4-i*6,1,P[i?0:2]);R(m,7,1,10,'#ccc');R(m+1,13,5,3,'#ff8a3c')}
 else if(style==='house'){const n=(w/2|0)+1;for(let i=0;i<n;i++)R(i-1,Math.floor(i*.7),w+2-2*i,1,i%3?P[5]:'rgba(0,0,0,.25)');for(let i=0;i<n;i++)R(i-1,Math.floor(i*.7),w+2-2*i,1,'rgba(0,0,0,0)');R(w-9,3,3,7,P[1])}
 else{R(6,0,w-16,4,P[5]);R(8,4,6,2,'#9aa');R(w-9,0,1,16,'#c9d3d8');R(w-10,8,3,1,'#c9d3d8');beacon=[w-9,17]}
 return{c,beacon}}
function genB(seed,style,w,floors,o={}){
 const r=rng(seed*7919+13),pl=PAL[o.pal||style],P=pl[Math.floor(r()*pl.length)],fh=o.fh||FH,boxes=[];
 if((style==='deco'||style==='rival')&&floors>=9){const a=Math.round(floors*.6),b=Math.round(floors*.85);boxes.push([0,w,0,a],[4,w-8,a,b],[8,w-16,b,floors])}
 else if(style==='glass'&&floors>=12&&r()<.7){const a=Math.round(floors*.75);boxes.push([0,w,0,a],[0,w-10,a,floors])}
 else boxes.push([0,w,0,floors]);
 const W=w+SD,H=floors*fh+SD/2+1,[c,x]=mk(W,H),[lit,lx]=mk(W,H),[few,lfx]=mk(W,H),[frame,fx]=mk(W,H),wins=[];
 for(const[bx,bw,f0,f1]of boxes){const yT=H-f1*fh,hh=(f1-f0)*fh;
  for(let i=0;i<SD;i++){x.fillStyle=P[1];x.fillRect(bx+bw+i,yT-((i+1)>>1),1,hh)}
  for(let k=f0;k<f1;k++){x.fillStyle='rgba(10,20,35,.55)';for(const i of[2,5])x.fillRect(bx+bw+i,H-(k+1)*fh+2-((i+1)>>1),1,fh-4)}
  for(let j=0;j<SD/2;j++){x.fillStyle=j==SD/2-1?P[2]:P[5];x.fillRect(bx+j*2+1,yT-j-1,bw,1)}
  x.fillStyle=P[0];x.fillRect(bx,yT,bw,hh);
  for(let k=f0;k<f1;k++)floorArt(x,P,style,bx,bw,H-(k+1)*fh,fh,k,k===0&&!o.noShop,r,wins,seed);
  x.fillStyle='rgba(255,255,255,.18)';x.fillRect(bx,yT,1,hh);x.fillStyle=P[2];x.fillRect(bx,yT,bw,1);
  // steel frame for the build stage
  fx.fillStyle='#5c2f28';for(let i=bx+3;i<bx+bw+SD;i+=6)fx.fillRect(i,yT-3,1,hh+3);
  for(let k=f0;k<f1;k++){const y=H-(k+1)*fh;fx.fillStyle='#b9b2a4';fx.fillRect(bx,y+fh-1,bw+2,1);fx.fillStyle='#a8533f';fx.fillRect(bx,y,bw,1);
   if((k+seed)%3==0)for(let i=0;i<fh;i++){fx.fillStyle='#8a4435';fx.fillRect(bx+2+i,y+i,1,1);fx.fillRect(bx+bw-3-i,y+i,1,1)}}
  fx.fillStyle='#c7654b';for(let i=bx;i<bx+bw;i+=6)fx.fillRect(i,yT,1,hh);fx.fillRect(bx+bw-1,yT,1,hh)}
 for(const[a,b,ww,hh,kind]of wins){const v=hash(a*3.1+b*7.7+seed),v2=hash(a*1.7+b*2.3+seed*3);
  const col=kind===2?'#ffd27a':v2<.7?'#ffd98a':v2<.88?'#fff0c0':'#a8dcff';
  if(kind===2||v<.68){lx.fillStyle=col;lx.fillRect(a,b,ww,hh)}
  if(kind===2||v<.2){lfx.fillStyle=col;lfx.fillRect(a,b,ww,hh)}}
 if(o.sign){const tw=o.sign.length*4+3;x.fillStyle='#14202b';x.fillRect((w-tw)>>1,H-fh-7,tw,7);txt(x,o.sign,((w-tw)>>1)+2,H-fh-6,'#ffd27a');lx.fillStyle='#ffd27a';txt(lx,o.sign,((w-tw)>>1)+2,H-fh-6,'#ffe9b0')}
 const tb=boxes[boxes.length-1],cap=genCap(style,tb[1],P);
 return{c,lit,few,frame,cap:cap.c,beacon:cap.beacon,capX:tb[0],f0:boxes[0][3],W,H,w,floors,fh,style,P}}
function genFar(seed,pal){const r=rng(seed),W=512,H=96,[c,x]=mk(W,H),[l,lx]=mk(W,H);let px=0;
 while(px<W){const w=8+Math.floor(r()*16),h=14+Math.floor(r()*r()*76);x.fillStyle=pal[Math.floor(r()*pal.length)];x.fillRect(px,H-h,w,h);x.fillStyle='rgba(255,255,255,.12)';x.fillRect(px,H-h,2,h);x.fillStyle='rgba(0,0,20,.14)';x.fillRect(px+w-3,H-h,3,h);
  for(let y=H-h+3;y<H-2;y+=3)for(let i=px+2;i<px+w-2;i+=2){const v=r();if(v<.3){x.fillStyle='rgba(20,30,60,.3)';x.fillRect(i,y,1,2)}if(v<.16){lx.fillStyle=v<.12?'#ffd98a':'#bfe4ff';lx.fillRect(i,y,1,1)}}
  px+=w+Math.floor(r()*3)-1}return{c,l,W,H}}
function genRidge(){const W=1024,H=150,[c,x]=mk(W,H);for(let i=0;i<W;i++){const a=i/W*TAU,h=46+22*Math.sin(a*2+1)+14*Math.sin(a*5+2)+7*Math.sin(a*13)+4*Math.sin(a*29+1);x.fillStyle='#6f86a6';x.fillRect(i,H-h,1,h);x.fillStyle='#8aa0bd';x.fillRect(i,H-h,1,3+4*Math.abs(Math.sin(a*9)))}
 return c}
const SPR={far:genFar(5,['#5f7391','#6c809c','#566a88','#7386a2']),ridge:genRidge()};
const FHT=6,TOWER=31*FHT+27,FILM=DATA.film,T_FIRST=8,T_DAWN=FILM-8;
const WCOL={shell:'#FFD24A',rocket:'#9FD8FF',tactical:'#FF7A1F',cruise:'#B9A6FF'};
const SKN=[[8,10,28],[16,22,52],[38,44,84]],SKD=[[46,60,108],[132,120,160],[246,182,140]];
const CITY={a:{col:DATA.a.col,b:DATA.a.b.map(d=>({...d}))},b:{col:DATA.b.col,b:DATA.b.b.map(d=>({...d}))}};
function variant(b,dark,litA,d){const CH=b.floors*b.fh+27,[c,x]=mk(b.W,CH),[l,lx]=mk(b.W,CH);
 x.drawImage(b.c,0,22);if(!(d&&d.brk))x.drawImage(b.cap,b.capX,0);lx.drawImage(b.lit,0,22);
 if(d){const r=rng(b.W*31+b.floors);
  if(d.brk)for(let i=0;i<b.W;i++){const cut=27+Math.round((d.brk+(hash(i*.37)-.5)*1.7+(i/b.W-.5)*1.6)*b.fh);x.clearRect(i,0,1,cut);lx.clearRect(i,0,1,cut+b.fh*2)}
  for(const[ff,sz]of d.scorch||[]){const yy=27+(1-ff)*b.floors*b.fh,xx=b.w*(.25+.45*r());x.globalCompositeOperation='source-atop';
   for(let k=0;k<sz*7;k++){const a=r()*TAU,q=r()*sz;x.fillStyle=k%3?'rgba(14,10,14,.85)':'rgba(60,34,24,.8)';x.fillRect(xx+Math.cos(a)*q*1.7|0,yy+Math.sin(a)*q|0,1+r()*3|0,1+r()*2|0)}
   x.globalCompositeOperation='source-over';lx.clearRect(xx-sz*1.9|0,yy-sz*1.2|0,sz*3.8|0,sz*2.4|0)}}
 x.globalCompositeOperation='source-atop';x.fillStyle=`rgba(4,6,20,${dark})`;x.fillRect(0,0,b.W,CH);x.fillStyle='rgba(20,40,120,.12)';x.fillRect(0,0,b.W,CH);
 x.globalCompositeOperation='source-over';x.globalAlpha=litA;x.drawImage(l,0,0);x.globalAlpha=1;return c}
// shots on the film clock
const NS=DATA.shots.length,SLOT=(T_DAWN-T_FIRST)/Math.max(1,NS);
const SH=DATA.shots.map((s,i)=>{const src=CITY[s.from],tk=s.from==='a'?'b':'a',tg=CITY[tk];
 return{...s,i,tk,st:T_FIRST+i*SLOT,dur:Math.min(SLOT-3.5,s.w==='cruise'?5.6:4.2),L:src.b.find(d=>d.launch),X:tg.b[s.tw]||tg.b[0]}});
for(const s of SH){s.tI=s.st+s.dur;if(!s.hit)continue;s.X.hitT=Math.min(s.X.hitT??1e9,s.tI);s.X.f=(s.X.f||0)+s.f}
for(const k of['a','b']){
 for(const d of CITY[k].b){const b=d.g=genB(d.seed,d.st,d.w,d.fl,{fh:FHT,noShop:!!d.back}),dk=d.back?.18:0;d.h=d.fl*FHT;
  d.n0=variant(b,.6+dk,.95);d.d0=variant(b,.2+dk,.22);
  if(d.f){const dm={brk:d.f>=.15?Math.max(1,Math.round(Math.min(.6,d.f)*d.fl)):0,scorch:d.f>=.04?[[.9,5],[.78,4],[.6,3]]:[[.9,1.2]]};d.n1=variant(b,.6,.95,dm);d.d1=variant(b,.2,.22,dm);d.brk=dm.brk}}}
const FAR=(()=>{const o=[];for(const[dark,la]of[[.74,.55],[.34,.1]]){const[c,x]=mk(512,96);x.drawImage(SPR.ridge,200,0,512,150,0,26,512,70);x.drawImage(SPR.far.c,0,0,512,96,0,50,512,46);
  x.globalCompositeOperation='source-atop';x.fillStyle=`rgba(6,8,26,${dark})`;x.fillRect(0,0,512,96);x.globalCompositeOperation='source-over';x.globalAlpha=la;x.drawImage(SPR.far.l,0,0,512,96,0,50,512,46);x.globalAlpha=1;o.push(c)}return o})();
const GLOW={};function G(c,x,y,r,col,a){if(r<=0||a<=0)return;let g=GLOW[col];if(!g){const[gc,gx]=mk(32,32),rg=gx.createRadialGradient(16,16,0,16,16,16);rg.addColorStop(0,col);rg.addColorStop(1,'rgba(0,0,0,0)');gx.fillStyle=rg;gx.fillRect(0,0,32,32);g=GLOW[col]=gc}
 c.save();c.globalCompositeOperation='lighter';c.globalAlpha=Math.min(1,a);c.imageSmoothingEnabled=true;c.drawImage(g,x-r,y-r,r*2,r*2);c.restore()}
function P(c,x,y,r,col,a){if(a<=0)return;c.globalAlpha=Math.min(1,a);c.fillStyle=col;x|=0;y|=0;r=Math.max(1,r|0);for(let j=-r;j<=r;j++){const w=Math.round(Math.sqrt(r*r-j*j+.6));c.fillRect(x-w,y+j,w*2+1,1)}c.globalAlpha=1}
const bez=(a,k,b,u)=>{const v=1-u;return{x:v*v*a.x+2*v*u*k.x+u*u*b.x,y:v*v*a.y+2*v*u*k.y+u*u*b.y,ang:Math.atan2(2*v*(k.y-a.y)+2*u*(b.y-k.y),2*v*(k.x-a.x)+2*u*(b.x-k.x))}};
function rocket(c,p,col,big){c.save();c.translate(Math.round(p.x),Math.round(p.y));c.rotate(p.ang);const n=big?2:0;
 c.fillStyle='#7c869a';c.fillRect(-5-n,-2,2,5);c.fillStyle='#e8ecf4';c.fillRect(-4-n,-1,7+n,3);c.fillStyle=col;c.fillRect(3,-1,2,3);c.restore();
 G(c,p.x-Math.cos(p.ang)*(7+n),p.y-Math.sin(p.ang)*(7+n),6+n,'#ffb060',.95)}
// a shell is a small round ball: no flame, no smoke
function shell(c,p){P(c,p.x,p.y,2,WCOL.shell,1)}
function trail(c,a,k,b,u,now){for(let j=1;j<26;j++){const uj=u-j*.016;if(uj<0)break;const q=bez(a,k,b,uj);P(c,q.x+Math.sin(j*1.7+now*3)*.8,q.y+j*.12,j>10?2:1,j<4?'#ffd9a0':'#b9bfce',.55*(1-j/26))}}
function domeHit(c,x,y,age,col){if(age<0||age>.9)return;const k=1-age/.9;G(c,x,y,22*k+6,col||'#bff2ff',.9*k);G(c,x,y,8,'#ffffff',k);for(let j=0;j<8;j++){const a=j/8*TAU+1;P(c,x+Math.cos(a)*age*26,y+Math.sin(a)*age*18,1,'#bff2ff',k)}}
function geom(R){const pos=(k,d)=>({x:(k==='a'?R.CA:R.CB)+d.x+(d.w>>1),top:R.GY-d.h});R.ry=TOWER+12;
 R.dome=(k,deg,dir)=>{const C=k==='a'?R.CA:R.CB,a=deg*Math.PI/180;return{x:C+dir*R.RX*Math.cos(a),y:R.GY-R.ry*Math.sin(a)}};
 R.path=s=>{const l=pos(s.from,s.L),x=pos(s.tk,s.X),a={x:l.x,y:l.top-3},b={x:x.x,y:x.top+Math.max(s.X.h*.12,s.X.brk?s.X.brk*FHT+3:0)},arc=s.w==='cruise'?46:96;
  return{a,b,k:{x:(a.x+b.x)/2,y:Math.max(18,Math.min(a.y,b.y)-arc)}}};
 R.pos=pos}
function drawScene(R,t,mode,now){const c=R.c,{W,H,GY,CA,CB,RX}=R;geom(R);
 const dn=mode==='res'?1:mode==='film'?sm(T_DAWN,FILM-1.5,t):0,up=mode==='film'?sm(1,5,t):1;
 // sky
 const g=c.createLinearGradient(0,0,0,GY);for(let i=0;i<3;i++)g.addColorStop(i/2,css(mix3(SKN[i],SKD[i],dn)));c.fillStyle=g;c.fillRect(0,0,W,GY+6);
 for(let i=0;i<Math.min(140,W*.3);i++){const a=(.35+.65*hash(i*3.1))*(.65+.35*Math.sin(now*1.3+i*2.1))*(1-dn);if(a>.02){c.globalAlpha=a;c.fillStyle=i%7?'#ffffff':'#bfd8ff';c.fillRect(hash(i+.3)*W|0,hash(i*1.7+.9)*GY*.86|0,1,1)}}c.globalAlpha=1;
 for(let x=((W-512)>>1)-512;x<W;x+=512){c.drawImage(FAR[0],x,GY-96);if(dn>0){c.globalAlpha=dn;c.drawImage(FAR[1],x,GY-96);c.globalAlpha=1}}
 // islands + cities
 for(const k of['a','b']){const C=k==='a'?CA:CB,ct=CITY[k];
  for(const d of ct.b){const hit=d.f&&((mode==='res')||(mode==='film'&&t>=d.hitT)),x=C+d.x,y=GY-d.h-27;c.drawImage(hit?d.n1:d.n0,x,y);if(dn>0){c.globalAlpha=dn;c.drawImage(hit?d.d1:d.d0,x,y);c.globalAlpha=1}
   if(d.g.beacon&&!(hit&&d.brk)&&!d.back){const bx=x+d.g.capX+d.g.beacon[0],by=GY-d.h-d.g.beacon[1]-1;if(!d.launch&&d.fl>20){c.fillStyle=ct.col;c.fillRect(bx+1,by,5,3);c.fillRect(bx+1,by+3,3,1)}
    if(Math.sin(now*2.2+C)>.2)G(c,bx+.5,by,4,'#ff5a4a',.9*(1-dn))}}
  if(k==='a'){c.fillStyle=css(mix3([10,14,34],[96,92,128],dn));c.fillRect(0,GY,W,6)}
  c.fillStyle=css(mix3([30,37,54],[92,98,120],dn));c.fillRect(C-RX+1,GY,RX*2-2,6);c.fillStyle=css(mix3([74,86,112],[160,164,180],dn));c.fillRect(C-RX+1,GY,RX*2-2,1);
  c.fillStyle=ct.col;c.fillRect(C-RX+1,GY+2,RX*2-2,2);
  for(let i=-RX+6;i<RX-4;i+=13){c.fillStyle='#161b28';c.fillRect(C+i,GY+6,2,5)}}
 // shields
 const sa=(1-dn)*up;if(sa>.01)for(const k of['a','b']){const C=k==='a'?CA:CB,s=(DATA[k].shield||0)/100;if(s<=0)continue;c.save();c.beginPath();c.ellipse(C+.5,GY,RX,R.ry,0,Math.PI,TAU);
  const rg=c.createLinearGradient(0,GY-R.ry,0,GY);rg.addColorStop(0,`rgba(159,232,255,${.16*s*sa})`);rg.addColorStop(1,'rgba(159,232,255,0)');c.fillStyle=rg;c.fill();
  c.setLineDash(s>=.9?[]:[Math.max(2,Math.round(s*10)),Math.max(1,Math.round((1-s)*10))]);c.lineDashOffset=-now*3;c.strokeStyle='#9fe8ff';c.globalAlpha=sa*(.14+(.5+.06*Math.sin(now*1.7+C))*s);c.lineWidth=1;c.stroke();c.restore()}
 // first screen: one rocket each way, only when both cities fired a rocket that night
 if(mode==='first'&&DATA.teaser){const ph=now%9;for(const k of['a','b']){const o=k==='a'?'b':'a',dir=k==='a'?1:-1,l=R.pos(k,CITY[k].b.find(d=>d.launch)),a={x:l.x,y:l.top-3},b=R.dome(o,58,-dir),kk={x:(a.x+b.x)/2,y:Math.min(a.y,b.y)-60},u=(ph-1)/4.2;
   if(u>0&&u<1){const e=u*u*(3-2*u)*.4+u*.6,p=bez(a,kk,b,e);trail(c,a,kk,b,e,now);rocket(c,p,WCOL.rocket);if(u<.14)G(c,a.x,a.y,14*(1-u/.14),'#ffb060',.8)}
   if(DATA[o].shield>0)domeHit(c,b.x,b.y,ph-5.2)}}
 // the film: real shots in real order
 if(mode==='film'||mode==='res')for(const s of SH){const p=R.path(s),u=(t-s.st)/s.dur,col=WCOL[s.w]||WCOL.rocket,age=t-s.tI,big=s.w==='cruise'||s.w==='tactical';
  if(u>=0&&u<1&&mode==='film'){let us=.5;for(;us<1;us+=.02){const z=bez(p.a,p.k,p.b,us),C=s.tk==='a'?CA:CB;if(((z.x-C)/RX)**2+((GY-z.y)/R.ry)**2<1)break}
   const e=u*u*.5+u*.5,q=bez(p.a,p.k,p.b,e);
   // a shield is hit when the city has one, or when the row says that it stopped the shot and no value is stored; else the shot flies on
   const sh=DATA[s.tk].shield,dome=sh>0||(sh===null&&s.stop),ball=s.w==='shell';
   if(s.hit||e<(dome||s.stop?us:1)){if(ball)shell(c,q);else{trail(c,p.a,p.k,p.b,e,now);rocket(c,q,col,big)}}if(u<.12)G(c,p.a.x,p.a.y,(ball?8:16)*(1-u/.12),ball?col:'#ffb060',.85);
   const es=(-.5+Math.sqrt(.25+2*us))/1,z=bez(p.a,p.k,p.b,us);if(dome)domeHit(c,z.x,z.y,(u-es)*s.dur)}
  if(age>=0&&s.hit){const hx=p.b.x,hy=p.b.y;
   if(age<1.7&&mode==='film'){const k=1-age/1.7,r=(big?20:13)*(.4+.6*eout(Math.min(1,age/.35)));G(c,hx,hy,r*2.4,'#ff7a1f',.9*k);G(c,hx,hy,r*1.4,'#ffd24a',k);G(c,hx,hy,r*.7,'#ffffff',k);P(c,hx,hy,r*.5*k,'#ffd24a',k);
    for(let j=0;j<12;j++){const a=j/12*TAU+s.i,d=age*(18+hash(j+s.i)*22);P(c,hx+Math.cos(a)*d,hy+Math.sin(a)*d*.7+age*age*9,1,j%2?'#ffb060':'#fff1c0',k)}}
   // smoke: the same size for every hit, so the film does not give the end away
   const grow=sm(0,2.6,age),sA=.94*(1-.9*dn);for(let j=0;j<13;j++){const hh=hash(s.i*9.1+j*2.3),yy=hy+8-j*4.3*grow-((now*2.2+hh*9)%4),xx=hx+(hh-.5)*(12+j*1.6)+Math.sin(now*.7+j)*1.5+j*.5*dn*6;
    P(c,xx,yy,(3.5+hh*4.5)*grow,j%3?'#2c2832':'#3b3644',sA)}
   if(mode==='film'&&dn<1){const fl=.6+.4*Math.sin(now*17+s.i*3);G(c,hx,hy+4,7*fl,'#ff8a3a',.8*(1-dn));P(c,hx+Math.sin(now*9)*1.5,hy+4,1,'#ffd24a',(1-dn)*fl)}}}
 // water
 const y0=GY+6,wg=c.createLinearGradient(0,y0,0,H);wg.addColorStop(0,css(mix3([10,14,34],[96,92,128],dn)));wg.addColorStop(1,css(mix3([5,7,18],[40,46,82],dn)));c.fillStyle=wg;c.fillRect(0,y0,W,H-y0);
 for(let d=0;y0+d<H;d++){const sy=GY-1-d*1.7;if(sy<0)break;c.globalAlpha=.4*Math.max(0,1-d/110);c.drawImage(R.cv,0,sy|0,W,1,Math.round(Math.sin(now*1.6+d*.5)*(.5+d*.04)),y0+d,W,1)}c.globalAlpha=1;
 for(let i=0;i<W*.12;i++){const yy=y0+2+(hash(i*2.9)*(H-y0-3)|0),xx=(hash(i*5.3)*W+now*(2+hash(i)*3))%W|0;c.fillStyle=`rgba(190,210,255,${.05+.07*hash(i*7.7)})`;c.fillRect(xx,yy,3+hash(i)*5|0,1)}
}

return{SH,NS,SLOT,FILM,T_FIRST,T_DAWN,TOWER,drawScene,clamp};
}
