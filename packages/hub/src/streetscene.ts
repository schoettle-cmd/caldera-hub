// @ts-nocheck
/**
 * The scene of the street view (C3, tag cal-day-night-v1): one city as an animated street, drawn on a canvas.
 * Ported from the approved design in caldera-studio/design/day-night/tools/src (Fable, 2026-12-29); keep the look, change it only with a new design.
 * It runs in the browser as its own file (streetpage.ts puts it on the server as text), loaded only on the street page.
 * DATA is what street.ts sends: real events with their PT hour, no secret and no private name. The picture is a pure function of the film time t.
 */
/* eslint-disable */
export function streetScene(DATA: any, oldBuildings: (handle: string) => [string, number, number, number][]) {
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
function mk(w,h){const c=document.createElement('canvas');c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);const x=c.getContext('2d');x.imageSmoothingEnabled=false;return[c,x]}
// piecewise-linear keys [[t,v],...]
function kfl(k,t){if(t<=k[0][0])return k[0][1];for(let i=1;i<k.length;i++)if(t<k[i][0]){const a=k[i-1],b=k[i];return a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0])}return k[k.length-1][1]}
const kfs=(k,t,d)=>(kfl(k,t-d)+kfl(k,t-d/2)+kfl(k,t)+kfl(k,t+d/2)+kfl(k,t+d))/5;

// ================= time model =================
// Film time t (seconds, 0..LEN) maps to city clock h (hours after 08:00 PT of the build day, 0..24; the server sends h).
// "build" is one build day (36 s, shorter while the day still runs); "battle" is the day and the night after it (72 s).
const BT=DATA.v==='battle',LIVE=!BT&&!!DATA.live,HN=LIVE?clamp(DATA.hEnd,.05,12):BT?24:12;
const TN=LIVE?(HN<=1?1.5*HN:1.5+29.5*(HN-1)/11):31;          // the film second where the build stops
const LEN=BT?72:LIVE?TN+6:36, T=LEN, BEND=LIVE?TN+2.2:33.2;
const T_AM=66;   // battle film: 08:00 PT, the result
const SEG=LIVE?(HN<=1?[[0,TN,0,HN],[TN,TN+6,HN,HN]]:[[0,1.5,0,1],[1.5,TN,1,HN],[TN,TN+6,HN,HN]])
 :!BT?[[0,1.5,0,1],[1.5,31,1,12],[31,36,12,12]]:[[0,1.5,0,1],[1.5,31,1,12],[31,36,12,12.05],[36,46.1,12.05,12.55],[46.1,55.5,12.55,12.5667],[55.5,59.5,12.5667,12.6667],[59.5,64,12.6667,22],[64,T_AM,22,24],[T_AM,72,24,24]];   // the clock is at 08:00 from the morning paper on, and holds there, so the result can be read
function hOf(t){for(const s of SEG)if(t<=s[1])return s[2]+(s[3]-s[2])*(t-s[0])/(s[1]-s[0]);return HN}
function tOf(h){for(const s of SEG)if(h<=s[3])return s[3]===s[2]?s[0]:s[0]+(s[1]-s[0])*Math.max(0,h-s[2])/(s[3]-s[2]);return T}
const pad2=n=>(n<10?'0':'')+n;
function clockStr(h){const m=Math.floor(((h+8)%24)*60+1e-6);return pad2(Math.floor(m/60)%24)+':'+pad2(m%60)}
const pct=f=>{const p=f*100;return p>=1?p.toFixed(1):p.toFixed(2)};
const dateStr=off=>DATA.d[off?1:0];
const strSeed=s=>{let a=2166136261;for(let i=0;i<s.length;i++)a=Math.imul(a^s.charCodeAt(i),16777619);return (a>>>0)%9973+5};

// ================= story from the data =================
const byH=(a,b)=>a.h-b.h;
const dayEv=DATA.ev.filter(e=>e.h>=0&&e.h<12).sort(byH), nightEv=DATA.ev.filter(e=>e.h>=12&&e.h<24).sort(byH);
const floorsFor=n=>Math.max(1,Math.round(n/2)), FMAX=26;      // the film's scale: 2 commits = 1 floor, at least 1 per event; a very busy site is scaled to fit
const siteMap=new Map();
for(const e of dayEv){if(e.k!=='p'&&e.k!=='c'&&e.k!=='r')continue;const key=e.k+':'+e.s;
 if(!siteMap.has(key))siteMap.set(key,{kind:e.k,name:e.k==='p'?null:e.s,key,evs:[],n:0,c:0});
 const s=siteMap.get(key),t=tOf(e.h),add=e.k==='r'?5:floorsFor(e.n),l=s.evs[s.evs.length-1];
 if(l&&e.k!=='r'&&t-l.t<1.3)l.add+=add;else if(!(l&&e.k==='r'))s.evs.push({h:e.h,t,n:e.n,add});
 s.n+=e.n;s.c++}
const SITES=[...siteMap.values()];
for(const s of SITES){const sum=s.evs.reduce((a,e)=>a+e.add,0);if(sum>FMAX){s.fit=1;for(const e of s.evs)e.add*=FMAX/sum}}
const privSites=SITES.filter(s=>s.kind==='p').sort((a,b)=>b.n-a.n), pubSites=SITES.filter(s=>s.kind==='c').sort((a,b)=>b.n-a.n), prSites=SITES.filter(s=>s.kind==='r');
const agentDay=dayEv.filter(e=>e.k==='a').map(e=>({h:e.h,t:tOf(e.h)}));
// battle
const SHOTS=(BT?DATA.shots:[]).slice().sort(byH).map(s=>({...s,held:!s.out&&s.sh>0&&s.f<.01}));
const OUT=SHOTS.filter(s=>s.out), INC=SHOTS.filter(s=>!s.out);
const BIG=OUT.reduce((a,b)=>b.f>0&&(!a||b.f>a.f)?b:a,null);   // the chase and the big hit; none if nothing we sent did damage
const T_BIG=BIG?46.1:1e9,T_HIT=BIG?52.3:1e9;
if(BT){const hs=SHOTS.map(s=>s.h),hEnd=clamp(Math.max(12.1,...hs)+1/60,12.1,21.9);
 if(BIG){const hBig=clamp(BIG.h,12,21.9);   // the clock stands at the hit's own time through the chase, as its captions say
  SEG[2][3]=SEG[3][2]=Math.min(12.05,hBig);SEG[3][3]=SEG[4][2]=SEG[4][3]=SEG[5][2]=hBig;SEG[5][3]=SEG[6][2]=Math.max(hBig+1/60,hEnd)}
 else SEG.splice(3,4,[36,59.5,12.05,hEnd],[59.5,64,hEnd,22]);
 // film times: the clock's, in order, with a small gap so no two start together; the big one is pinned to the chase
 const put=(L,a,b)=>{const g=L.length>1?Math.min(.42,(b-a)/(L.length-1)):0;L.forEach((s,i)=>{s.t=clamp(tOf(s.h),a+g*i,b-g*(L.length-1-i));if(i&&s.t<L[i-1].t+g)s.t=L[i-1].t+g})};
 if(BIG){const i=SHOTS.indexOf(BIG);put(SHOTS.slice(0,i),36.6,44.4);BIG.t=T_BIG;put(SHOTS.slice(i+1),55.9,62)}else put(SHOTS,36.6,61)}
const SHIELD=INC.reduce((a,s)=>Math.max(a,s.sh||0),0), HELD=INC.filter(s=>s.held).length;
const rivals=[...new Set(SHOTS.map(s=>s.who))];
const WNAME={shell:'Shell',rocket:'Rocket',tactical:'Tactical missile',cruise:'Cruise missile'};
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
 if(o.sign){const tw=o.sign.length*4+3;x.fillStyle='#14202b';x.fillRect((w-tw)>>1,H-fh-7,tw,7);txt(x,o.sign,((w-tw)>>1)+2,H-fh-6,'#ffd27a');for(const q of[lx,lfx])q.clearRect((w-tw)>>1,H-fh-7,tw,7);txt(lx,o.sign,((w-tw)>>1)+2,H-fh-6,'#ffe9b0')}
 const tb=boxes[boxes.length-1],cap=genCap(style,tb[1],P);
 return{c,lit,few,frame,cap:cap.c,beacon:cap.beacon,capX:tb[0],f0:boxes[0][3],W,H,w,floors,fh,style,P}}
// ---- small props ----
function genTree(seed){const r=rng(seed),[c,x]=mk(16,20),g=[['#2f6b3f','#3f8a4f','#62ad62'],['#3a6f2f','#5a9440','#8cc05a'],['#b0527a','#d27a9c','#f0b0c4']][seed%3];
 x.fillStyle='#4a3424';x.fillRect(7,12,2,8);for(let i=0;i<26;i++){const a=r()*TAU,d=r()*5.5,px=8+Math.cos(a)*d,py=7+Math.sin(a)*d*.8;x.fillStyle=g[py<5?2:py<9?1:0];x.fillRect(px-2|0,py-2|0,4,3)}return c}
function genCar(seed){const r=rng(seed),kind=seed%7===0?2:seed%4===0?1:0,L=kind===2?26:kind===1?17:13,Hh=kind?9:6,[c,x]=mk(L,Hh);
 const col=['#d9534f','#f2c14e','#4a90d9','#f4f1ea','#3a3f4a','#58b28a','#e07b39','#8e6bbf'][Math.floor(r()*8)];
 if(kind===2){x.fillStyle=col;x.fillRect(0,0,L,7);x.fillStyle='#1c2c3c';for(let i=2;i<L-3;i+=4)x.fillRect(i,1,3,3);x.fillStyle='#f4f1ea';x.fillRect(0,5,L,1)}
 else if(kind===1){x.fillStyle='#e9e4d8';x.fillRect(0,0,11,7);x.fillStyle=col;x.fillRect(11,2,6,5);x.fillStyle='#1c2c3c';x.fillRect(13,3,3,2)}
 else{x.fillStyle=col;x.fillRect(3,0,7,2);x.fillRect(0,2,L,3);x.fillStyle='#1c2c3c';x.fillRect(4,1,2,1);x.fillRect(7,1,2,1);x.fillStyle='rgba(255,255,255,.3)';x.fillRect(0,2,L,1)}
 x.fillStyle='#15161a';x.fillRect(2,Hh-2,3,2);x.fillRect(L-5,Hh-2,3,2);return c}
function genCloud(seed){const r=rng(seed),W=70+seed%3*24,[c,x]=mk(W,26);x.fillStyle='#fff';for(let i=0;i<9;i++){const q=r(),rad=5+r()*7,px=rad*1.5+1+q*(W-rad*3-2);x.beginPath();x.ellipse(px,18-rad*.5,rad*1.5,rad,0,0,TAU);x.fill()}x.clearRect(0,20,W,6);return c}
function genFar(seed,pal){const r=rng(seed),W=512,H=96,[c,x]=mk(W,H),[l,lx]=mk(W,H);let px=0;
 while(px<W){const w=8+Math.floor(r()*16),h=14+Math.floor(r()*r()*76);x.fillStyle=pal[Math.floor(r()*pal.length)];x.fillRect(px,H-h,w,h);x.fillStyle='rgba(255,255,255,.12)';x.fillRect(px,H-h,2,h);x.fillStyle='rgba(0,0,20,.14)';x.fillRect(px+w-3,H-h,3,h);
  for(let y=H-h+3;y<H-2;y+=3)for(let i=px+2;i<px+w-2;i+=2){const v=r();if(v<.3){x.fillStyle='rgba(20,30,60,.3)';x.fillRect(i,y,1,2)}if(v<.16){lx.fillStyle=v<.12?'#ffd98a':'#bfe4ff';lx.fillRect(i,y,1,1)}}
  px+=w+Math.floor(r()*3)-1}return{c,l,W,H}}
function genRidge(){const W=1024,H=150,[c,x]=mk(W,H);for(let i=0;i<W;i++){const a=i/W*TAU,h=46+22*Math.sin(a*2+1)+14*Math.sin(a*5+2)+7*Math.sin(a*13)+4*Math.sin(a*29+1);x.fillStyle='#6f86a6';x.fillRect(i,H-h,1,h);x.fillStyle='#8aa0bd';x.fillRect(i,H-h,1,3+4*Math.abs(Math.sin(a*9)))}
 return c}
function genCaldera(){const W=420,H=190,[c,x]=mk(W,H);for(let i=0;i<W;i++){const u=i/W,d=Math.abs(u-.5)*2;let h=d<.16?150-22*(1-d/.16)*(1-d/.16)+6*Math.sin(i*.5):150*Math.pow(1-(d-.16)/.84,1.35);h+=3*Math.sin(i*.21)+2*Math.sin(i*.63);x.fillStyle=u<.5?'#5d7396':'#7d93b4';x.fillRect(i,H-h,1,h);if(h>96){x.fillStyle=u<.5?'#b9c7dc':'#e6edf6';x.fillRect(i,H-h,1,Math.min(h-96,10+6*Math.sin(i*.4)))}}
 return c}
const SPR={trees:[1,2,3,4,5,6].map(genTree),cars:[...Array(12)].map((_,i)=>genCar(i+3)),clouds:[1,2,3,4,5].map(genCloud),
 far:genFar(5,['#5f7391','#6c809c','#566a88','#7386a2']),farR:genFar(9,['#5e5a86','#6d6893','#52507a']),ridge:genRidge(),caldera:genCaldera()};
// ================= world: one block, a sea, the rival's shore =================
const WL=40;                       // waterline (world y). Street strip is y 0..40.
const LOTS=[],repo=n=>n?String(n).split('/').pop():'a repository';
{ // left to right. 'o' = building that stood before today (decoration). Numbers = private sites by size rank.
 const order=['o',7,4,'H2','o',1,8,3,'H0','o','R0',0,5,9,'R1','o',2,'H1',6,10,'R2','o'];
 const oldDef=oldBuildings(DATA.handle);let oi=0,x=0;
 for(const k of order){let L;
  if(k==='o'){const d=oldDef[oi++];L={kind:'old',style:d[0],w:d[1],floors:d[2],base:d[2],seed:d[3]}}
  else if(k[0]==='H'){const s=pubSites[+k[1]];if(!s)continue;L={kind:'hub',style:'hub',w:58,base:16,floors:16+Math.round(s.evs.reduce((a,e)=>a+e.add,0)),site:s}}
  else if(k[0]==='R'){const s=prSites[+k[1]];if(!s)continue;L={kind:'pr',style:'civic',w:62,base:0,floors:5,site:s,sign:repo(s.name||'').slice(0,13)}}
  else{const s=privSites[k];if(!s)continue;const fl=Math.round(s.evs.reduce((a,e)=>a+e.add,0)),house=fl<=1;
   L={kind:'priv',rank:k,style:house?'house':['glass','deco','glass','brick','brutal','brick','deco'][k%7],w:house?26:fl>=14?58:fl>=7?48:40,base:0,floors:fl,site:s,house}}
  L.x=x;L.i=LOTS.length;if(L.site)L.seed=strSeed(DATA.handle+L.site.key);x+=L.w+SD+(k==='o'?4:5);
  L.b=genB(L.seed,L.style,L.w,L.floors,{sign:L.sign,fh:L.house?11:FH,noShop:L.house});
  if(L.house){const g=L.b.c.getContext('2d');g.fillStyle=L.b.P[5];g.fillRect((L.w>>1)-2,L.b.H-7,4,7);g.fillStyle='#f3e3c8';g.fillRect((L.w>>1)+1,L.b.H-4,1,1)}
  L.h=L.floors*L.b.fh;LOTS.push(L)}
}
const BW=LOTS[LOTS.length-1].x+LOTS[LOTS.length-1].w+SD,BC=BW/2,VW=Math.max(BW,520);
// build timeline of each lot, in film seconds: ground, frame, facade, cap, lights
for(const L of LOTS){if(!L.site){L.t0=-99;L.done=-99;continue}
 const ev=L.site.evs;let f=L.base,te=0;const keys=[[ev[0].t,f]];L.t0=ev[0].t;
 ev.forEach((e,i)=>{let s=Math.max(e.t+(i?.2:L.base?.3:1.4),te),d=clamp(.9+.16*e.add,1.2,4.5);const nx=ev[i+1];if(nx)d=Math.min(d,Math.max(.9,nx.t-s-.1));if(s+d>BEND)d=Math.max(.5,BEND-s);keys.push([s,f]);f+=e.add;keys.push([s+d,f]);te=s+d});
 L.keys=keys;keys[keys.length-1][1]=L.floors;L.done=te+1.4}
const frameF=(L,t)=>L.site?kfl(L.keys,t):L.floors,facF=(L,t)=>L.site?Math.max(L.base,kfl(L.keys,t-1.4)):L.floors;
const hubL=LOTS.find(l=>l.kind==='hub'),prL=LOTS.find(l=>l.kind==='pr');
const nthSite=i=>LOTS.filter(l=>l.site)[i],hubV=hubL||nthSite(0)||LOTS[LOTS.length>>1],prV=prL||nthSite(1)||nthSite(0)||LOTS[LOTS.length-2]||LOTS[0];
const PADS=[LOTS.find(l=>l.rank===1)||nthSite(1)||LOTS[0],hubL||LOTS[0],LOTS.find(l=>l.rank===0)||nthSite(0)||LOTS[LOTS.length>>1]];
const padPos=i=>{const L=PADS[i]||PADS[0];return[L.x+14,-L.h-10]};
const cx=l=>l.x+l.w/2;
// back row (parallax .7) and far layers are older city: decoration
const PXB=.7,bxw=(wx,p)=>BC+(wx-BC)*p;
const BACK=[];{const r=rng(77);let x=-420;while(x<BW+520){const st=['glass','brick','deco','brutal','glass','deco'][Math.floor(r()*6)],w=34+Math.floor(r()*26),fl=7+Math.floor(r()*r()*20);BACK.push({x,b:genB(900+BACK.length,st,w,fl,{noShop:1})});x+=w+SD+Math.floor(r()*10)-2}}
// rival shore
const RX0=2950,RX1=3760,RIV=[];let RT=null;
{const r=rng(31);let x=RX0+6;while(x<RX1-50){const tower=!RT&&x>3270,w=tower?60:36+Math.floor(r()*22),fl=tower?clamp(BIG&&BIG.floors||14,6,40):5+Math.floor(r()*14);
  const o={x,w,floors:fl,h:fl*FH,b:genB(500+RIV.length,'rival',w,fl),tower,dark:hash(RIV.length*5.3)<.34};if(tower)RT=o;RIV.push(o);x+=w+SD+4}
 const rb=rng(41);x=bxw(RX0-200,PXB);while(x<bxw(RX1+300,PXB)){const w=34+Math.floor(rb()*24);BACK.push({x,b:genB(700+BACK.length,'rival',w,6+Math.floor(rb()*16),{noShop:1}),riv:1});x+=w+SD+2}}
const HITY=-RT.h*(1-clamp(BIG?BIG.f:.34,.08,.92)),HITX=RT.x+4,BREAK=!!BIG&&BIG.f>=.15;   // the cut takes the share the shot really took; under 15% nothing breaks off: a small fire on the face
// the big shot: one continuous flight from the roof pad to the rival's tower
function bigPos(t){const p=padPos(BIG.pad),f=tt=>[kfs([[T_BIG,p[0]],[47.6,p[0]+420],[50.6,RT.x-430],[51.2,RT.x-150],[T_HIT,HITX]],tt,.25),kfs([[T_BIG,p[1]],[46.9,p[1]-150],[47.8,-330],[49.6,-160],[50.6,-78],[51.2,-112],[T_HIT,HITY]],tt,.3)];
 const a=f(t),b=f(t+.03);return[a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0])]}
// shield dome and the small fires
const DOME={x:BC,rx:BW*.6,ry:380};
const oldL=LOTS.filter(l=>l.kind==='old');
const FIRES=INC.map((s,i)=>{const L=oldL[[1,3,0,4,2][i%5]%oldL.length],a=lerp(.28,.62,hash(i*3.7+1))*Math.PI;
 return{s,L,px:DOME.x+Math.cos(a)*DOME.rx,py:WL-Math.sin(a)*DOME.ry,fx:L.x+8+hash(i)*(L.w-16),fy:-L.h-4,burn:s.f>0,tFix:65+i*Math.min(.9,4.5/INC.length)}});
// ================= camera =================
const CAM=(()=>{const hero=PADS[2],lp=PADS[0],f0=FIRES[0]?FIRES[0].fx:BC,hy=Math.min(-40,-(hubV.base||hubV.floors)*FH*.72);
 const day=[
 {t:0,x:BC-150,y:-92,w:500},{t:2.6,x:BC,y:14,w:VW*.95},{t:6.4,x:BC+30,y:14,w:VW*.9},
 {t:7.5,x:cx(hubV),y:hubL?-96:hy,w:360},{t:9.6,x:cx(hubV),y:hubL?-112:hy-12,w:330},
 {t:10.8,x:BC,y:12,w:VW},{t:12.6,x:BC-40,y:12,w:VW*.96},
 {t:13,x:BC-Math.min(300,BW*.3),y:4,w:500,cut:1},{t:16.2,x:BC+120,y:4,w:500},
 {t:16.3,x:cx(prV),y:-8,w:290,cut:1},{t:18.4,x:cx(prV)+10,y:-14,w:260},
 {t:18.5,x:cx(hero)+10,y:2,w:330,cut:1},{t:22,x:cx(hero)+10,y:Math.min(2,-hero.h+70),w:330},
 {t:26,x:BC,y:14,w:VW*1.02},{t:31,x:BC+50,y:10,w:VW*.9},{t:36,x:BC,y:0,w:VW}];
 if(LIVE){const d=day.filter(k=>k.t<TN-1);while(d.length>1&&d[d.length-1].w<VW*.8)d.pop();if(!d.length)d.push(day[0]);const l=d[d.length-1];
  if(TN>9&&l.t<TN-4)d.push({t:Math.max(l.t+.05,TN-3),x:l.x,y:l.y,w:l.w});return[...d,{t:TN+.8,x:BC+30,y:12,w:VW},{t:LEN,x:BC,y:4,w:VW*.94}]}
 if(!BT)return day;
 const c=BIG?[{t:44.05,x:BC+80,y:-30,w:VW*1.1,cut:1},{t:T_BIG,x:BC+100,y:-40,w:VW*1.05}]:[{t:44.05,x:BC+80,y:-30,w:VW*1.1,cut:1},{t:50,x:BC-20,y:-60,w:VW*1.02}];
 const pad=OUT.length?[{t:36.05,x:cx(hero),y:-hero.h+40,w:340,cut:1},{t:38,x:cx(hero)+30,y:-hero.h+20,w:380},
 {t:38.05,x:BC+60,y:-40,w:VW*1.12,cut:1},{t:41.8,x:BC+20,y:-50,w:VW*1.05},
 {t:41.85,x:cx(lp)+40,y:-lp.h+50,w:420,cut:1},{t:44,x:cx(lp)+80,y:-lp.h+30,w:460}]:[{t:40,x:BC+60,y:-50,w:VW*1.12},{t:44,x:BC+80,y:-40,w:VW*1.1}];
 return[...day,...pad,...c,{t:55.5,x:BC,y:-20,w:VW*1.1,cut:1},{t:59.5,x:BC,y:-40,w:VW},{t:64,x:BC,y:-60,w:VW*1.08},
 {t:64.05,x:f0-30,y:6,w:FIRES.length?420:VW,cut:1},{t:67.5,x:f0+50,y:2,w:FIRES.length?460:VW},{t:72,x:BC,y:14,w:VW*.98}]})();
function camAt(t,asp){const pf=clamp(.3+.467*asp,.5,1);let c;
 if(t>=T_BIG&&t<55.5){const m=bigPos(Math.min(t,T_HIT)),u=sm(T_HIT-.9,T_HIT+1.2,t),w=lerp(460,560,sm(T_HIT,55.5,t))*lerp(1,.86,sm(51,T_HIT,t))*pf,vert=w/asp;
  c={x:lerp(m[0]+70*pf,RT.x+34,u),y:lerp(m[1],HITY-10,u)+vert*lerp(.2,.26,u),w,chase:1}}
 else{let i=0;while(i<CAM.length-2&&CAM[i+1].t<=t)i++;const a=CAM[i],b=CAM[i+1];
  if(b.cut)c={x:a.x,y:a.y,w:a.w};else{const u=eio(clamp((t-a.t)/(b.t-a.t),0,1));c={x:lerp(a.x,b.x,u),y:lerp(a.y,b.y,u),w:lerp(a.w,b.w,u)}}
  const w0=c.w;c.w*=pf;c.x+=Math.sin(t*.33+1)*(w0-c.w)*.34}
 return c}
// ================= captions and the two papers: every number is counted from the data =================
const CAPS=[];
const pl=(n,w)=>n+' '+(n===1?w:/(ch|sh)$/.test(w)?w+'es':w+'s');
const ISL=!!DATA.land,CN=ISL?'public push':'public commit';
const addCap=(t,s,d,hit)=>CAPS.push({t,s,d,hit});
function groupEv(list,night){const out=[];
 for(const e of list){const key=e.k+(e.x||'')+(e.k==='p'||e.k==='a'?'':':'+e.s),g=out.find(g=>g.key===key&&e.h-g.h1<.5);
  if(g){g.n+=e.n;g.c++;g.h1=e.h;g.sites.add(e.s);g.fl+=floorsFor(e.n)}else out.push({key,k:e.k,x:e.x,s:e.s,n:e.n,c:1,h:e.h,h1:e.h,fl:floorsFor(e.n),sites:new Set([e.s])})}
 for(const g of out){const ck=clockStr(g.h),S=siteMap.get(g.k+':'+g.s);let s;
  if(g.k==='p'){const fresh=!night&&[...g.sites].every(id=>{const S=siteMap.get('p:'+id);return S&&S.evs.length&&Math.abs(S.evs[0].h-g.h)<.51&&S.evs[0].h>=g.h-1e-6});
   s=ck+' · '+pl(g.sites.size,'private site')+(fresh?(g.sites.size===1?' breaks ground':' break ground'):' at work')+' · '+pl(g.n,'commit')+' of private work'}
  else if(g.k==='c')s=ck+' · '+repo(g.s)+' · '+pl(g.n,CN)+(night||!S||S.fit||!LOTS.some(l=>l.site===S)?'':' · '+pl(g.fl,'new floor'));
  else if(g.k==='r')s=ck+' · '+(g.n===1?'Pull request':g.n+' pull requests')+' merged into '+(g.s||'a repository')+(night||g.n>1||!S||S.evs[0].h!==g.h||!LOTS.some(l=>l.site===S)?'':' · a new building');
  else if(g.k==='a')s=ck+' · '+pl(g.n,'agent event');
  else s=ck+' · '+(g.n>1&&g.x!=='newrepo'?{rel:g.n+' new releases in ',ci_green:'CI passed '+g.n+' times in ',ci_red:'CI failed '+g.n+' times in ',issue:g.n+' issues closed in '}:{rel:'New release in ',ci_green:'CI passed in ',ci_red:'CI failed in ',newrepo:'New repository: ',issue:'Issue closed in '})[g.x]+(g.s||'a repository');
  if(night&&g.k!=='a'&&g.k!=='x')s+=' · queued for the next build day';
  addCap(tOf(g.h)+(night?0:.05),s,night?1.6:3.4)}}
groupEv(dayEv,false);if(BT)groupEv(nightEv,true);
const NOTHING=LIVE?'Nothing built yet today.':'A quiet day. Nothing built.';
if(!dayEv.length)addCap(0,NOTHING,(BT?31:LEN)-1.2);
for(const s of SHOTS){const ck=clockStr(s.h),w=WNAME[s.w]||'Shot';
 if(s.out){if(s!==BIG)addCap(s.t+2,s.f>0?ck+' · '+w+' hits @'+s.who+' · '+pct(s.f)+'% of the tower':ck+' · '+w+' at @'+s.who+' · no damage',2.6,1)}
 else addCap(s.t,s.held?ck+' · '+w+' from @'+s.who+' · shield held · '+pct(s.f)+'% damage':s.f>0?ck+' · '+w+' from @'+s.who+' hits · '+pct(s.f)+'% of the tower':ck+' · '+w+' from @'+s.who+' · no damage',2.6)}
if(BIG){const ck=clockStr(BIG.h),w=WNAME[BIG.w]||'Shot';addCap(T_BIG+.3,ck+' · '+w+' away · target @'+BIG.who,3);addCap(T_HIT+.5,ck+' · '+w+' hits @'+BIG.who+' · '+pct(BIG.f)+'% of the tower',3,1)}
CAPS.sort((a,b)=>a.t-b.t);
const sum=(L,f)=>L.reduce((a,s)=>a+f(s),0),privCommits=sum(privSites,s=>s.n),prN=sum(prSites,s=>s.n);
// the paper leads with the repo that did the most: merges first, then pushes
const LEAD=[...new Set([...prSites,...pubSites].map(s=>s.name))].map(name=>({name,m:sum(prSites,s=>s.name===name?s.n:0),p:sum(pubSites,s=>s.name===name?s.n:0)})).sort((a,b)=>b.m-a.m||b.p-a.p);
const hubOf=o=>LOTS.find(l=>l.kind==='hub'&&l.site.name===o.name),leadO=LEAD[0],leadL=leadO&&hubOf(leadO),nextO=LEAD.find(hubOf),newsL=nextO&&hubOf(nextO);
const newsP=newsL?repo(newsL.site.name)+' gained '+pl(newsL.floors-newsL.base,'floor')+' from '+pl(newsL.site.n,CN)+'.':'';
const newsM=prN===1?'1 pull request merged into '+prSites[0].name+(prL?': one new building.':'.'):!prN?'':leadL?prN+' pull requests merged.':leadO.m===prN?prN+' pull requests merged into '+leadO.name+'.':prN+' pull requests merged, '+leadO.m+' of them into '+leadO.name+'.';
const PAPER_EVE={head:'Evening paper',date:dateStr(0),lines:[
 privSites.length?pl(privCommits,'commit')+' of private work went up across '+pl(privSites.length,'site')+'.':'',
 ...(leadL?[newsP,newsM]:[newsM,newsP])].filter(Boolean)};
if(!PAPER_EVE.lines.length)PAPER_EVE.lines.push(dayEv.length?'No new building today.':NOTHING);
const maxInc=INC.reduce((a,s)=>Math.max(a,s.f),0),others=BIG?OUT.filter(s=>s!==BIG&&s.f>0).sort((a,b)=>b.f-a.f).filter((s,i,A)=>A.findIndex(q=>q.who===s.who)===i).filter(s=>s.who!==BIG.who).slice(0,3):[];
const inN=INC.length&&INC.every(s=>s.w==='rocket')?'rocket':'shot';
const PAPER_MORN={head:'Morning paper',date:dateStr(1),lines:[
 !OUT.length?'No launches from @'+DATA.handle+"'s block.":pl(OUT.length,'launch')+' from @'+DATA.handle+"'s block. "+(BIG?'Biggest hit: a '+(WNAME[BIG.w]||'shot').toLowerCase()+' took '+pct(BIG.f)+'% of a tower in @'+BIG.who+"'s city.":'No damage done.'),
 !INC.length?(DATA.omit?'':'No shots came in.'):pl(INC.length,inN)+' came in. '+(HELD===INC.length?'The '+Math.round(SHIELD*100)+'% shield held each '+(maxInc<.001?'under 0.1%':'to '+pct(maxInc)+'% or less')+'.':maxInc>0?'Largest: '+pct(maxInc)+'% of a tower.':'No damage done.'),
 others.length?'Also hit, largest per city: '+others.map(s=>'@'+s.who+' '+pct(s.f)+'%').join(', ')+'.':'',
 DATA.omit?pl(DATA.omit,'more shot')+' not shown here.':''].filter(Boolean)};
const CREW={day:['built on '+pl(SITES.length,'site'),'on watch','on watch'],
 night:BT?['crews rest',pl(OUT.length,'launch')+(HELD?', shield held '+HELD:''),'found '+pl(rivals.length,'rival')]:['crews rest','on watch','on watch']};
// ================= renderer: sky, far city, the block, the street =================
const cv=document.getElementById('c'),ctx=cv.getContext('2d',{alpha:false});
const [LAc,LA]=mk(2,2);
const QS=new URLSearchParams(location.search);
let Wb=2,Hb=2,lite=QS.get('lite')==='1',AN=.66,Z=1,TX=0,TY=0,camC={x:0,y:0,w:1000},shx=0,shy=0,XL=0,XR=0;
const EM=[];                                   // glow queue: [x,y,r,col,a] in world units
function resize(){const cw=innerWidth,ch=innerHeight,dpr=window.devicePixelRatio||1;let s=cw<700?Math.min(dpr,1.5):1;if(lite)s*=.66;
 const mp=cw*ch*s*s,cap=lite?5.5e5:1.3e6;if(mp>cap)s*=Math.sqrt(cap/mp);
 Wb=Math.max(2,cw*s|0);Hb=Math.max(2,ch*s|0);cv.width=Wb;cv.height=Hb;LAc.width=Wb;LAc.height=Hb;ctx.imageSmoothingEnabled=false;LA.imageSmoothingEnabled=false;
 AN=cw<700?.6:.66}
const SKN=[[8,10,28],[16,22,52],[38,44,84],.62,[20,40,120],.12,1];
const SKY=[[0,...SKN],[5.5,...SKN],[6.6,[58,62,120],[214,128,140],[255,196,140],.28,[255,140,150],.16,.2],
 [7.6,[92,160,224],[160,206,240],[232,238,230],.03,[255,220,170],.08,0],[10,[64,146,226],[132,196,244],[214,236,248],0,[255,255,255],0,0],
 [16.5,[64,146,226],[132,196,244],[214,236,248],0,[255,255,255],0,0],[18.4,[70,120,200],[240,180,120],[255,214,140],.08,[255,150,50],.2,0],
 [19.6,[50,50,120],[232,96,80],[255,170,80],.26,[255,90,60],.22,.1],[20.15,[20,22,64],[92,50,110],[226,110,90],.5,[60,50,140],.15,.5],[21,...SKN],[24.01,...SKN]];
function skyAt(hc){let i=0;while(i<SKY.length-2&&SKY[i+1][0]<=hc)i++;const a=SKY[i],b=SKY[i+1],u=sm(a[0],b[0],hc);
 return{top:mix3(a[1],b[1],u),mid:mix3(a[2],b[2],u),bot:mix3(a[3],b[3],u),dark:lerp(a[4],b[4],u),tint:mix3(a[5],b[5],u),ta:lerp(a[6],b[6],u),stars:lerp(a[7],b[7],u)}}
const GC={};function glowS(col){if(!GC[col]){const[c,x]=mk(48,48),g=x.createRadialGradient(24,24,0,24,24,24);g.addColorStop(0,col);g.addColorStop(.3,col+'99');g.addColorStop(.65,col+'2e');g.addColorStop(1,col+'00');x.fillStyle=g;x.fillRect(0,0,48,48);GC[col]=c}return GC[col]}
function G(c,x,y,r,col,a){if(a<=.01||r<=0)return;c.globalAlpha=Math.min(1,a);c.globalCompositeOperation='lighter';c.imageSmoothingEnabled=true;c.drawImage(glowS(col),x-r,y-r,r*2,r*2);c.imageSmoothingEnabled=false;c.globalCompositeOperation='source-over';c.globalAlpha=1}
const PBC={};
function P(c,x,y,r,col,a){if(a<=.01)return;c.globalAlpha=Math.min(1,a);c.fillStyle=col;if(r<1.6)c.fillRect(x-r,y-r,r*2,r*2);else{const ri=Math.min(48,Math.round(r)),k=col+ri;let b=PBC[k];if(!b){const m=mk(ri*2+1,ri*2+1);m[1].fillStyle=col;for(let yy=-ri;yy<=ri;yy++){const w=Math.floor(Math.sqrt(ri*ri-yy*yy+ri*.8));m[1].fillRect(ri-w,yy+ri,w*2+1,1)}b=PBC[k]=m[0]}const sc=r/ri;c.imageSmoothingEnabled=false;if(sc>1.05)c.drawImage(b,Math.round(x-r),Math.round(y-r),Math.round(r*2+1),Math.round(r*2+1));else c.drawImage(b,Math.round(x-ri),Math.round(y-ri))}c.globalAlpha=1}
function TF(c,p){c.setTransform(Z,0,0,Z,Math.round(Wb/2-(BC+(camC.x-BC)*p)*Z)+shx,Math.round(AN*Hb-camC.y*p*Z)+shy)}
const ID=c=>c.setTransform(1,0,0,1,0,0);
function atop(c,col){c.globalCompositeOperation='source-atop';c.fillStyle=col;c.fillRect(0,0,Wb,Hb);c.globalCompositeOperation='source-over'}
function blit(){ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(LAc,0,0)}
const LAND=[[-1700,BW+70],[RX0-60,RX1+1200]];
const litLevel=hc=>hc>=12?sm(17.4,19.9,hc):1-sm(6.1,7.3,hc), fewLevel=hc=>hc>=12?sm(23.2,24,hc):hc<8?1:0;
const rainAt=h=>sm(4.85,5.25,h)*(1-sm(6.0,6.5,h));

function drawSky(S,t,h,hc){ID(ctx);const g=ctx.createLinearGradient(0,0,0,AN*Hb+20);g.addColorStop(0,css(S.top));g.addColorStop(.62,css(S.mid));g.addColorStop(1,css(S.bot));ctx.fillStyle=g;ctx.fillRect(0,0,Wb,Hb);
 const u=Hb/600;
 if(S.stars>.02){const n=lite?70:150;for(let i=0;i<n;i++){const x=((hash(i*1.31)*Wb*1.4+h*26*u-camC.x*.02*Z)%Wb+Wb)%Wb,y=hash(i*2.77)*AN*Hb*.96,tw=.55+.45*Math.sin(t*2.4+i*1.7);ctx.globalAlpha=S.stars*tw*(.35+.65*hash(i*5.1));ctx.fillStyle=hash(i*3.3)<.2?'#bcd8ff':'#fff';const s=hash(i*9.1)<.12?2:1;ctx.fillRect(x|0,y|0,s*Math.ceil(u*.8),s*Math.ceil(u*.8))}ctx.globalAlpha=1}
 const hz=AN*Hb-camC.y*.12*Z;
 if(hc>7.25&&hc<20.2){const a=(hc-7.25)/12.75*Math.PI,x=Wb*(.52+.36*Math.cos(a))-(camC.x-BC)*.03*Z,y=hz-Math.sin(a)*Hb*.5-8*u,low=1-Math.sin(a);
  G(ctx,x,y,(120+160*low)*u,low>.5?'#ffb060':'#fff3c8',.55+.3*low);G(ctx,x,y,34*u,'#fffbe8',1);ctx.fillStyle=low>.6?'#ffe2a8':'#fffdf0';ctx.beginPath();ctx.arc(x,y,11*u,0,TAU);ctx.fill()}
 if(hc>=19.6||hc<7.6){const q=((hc+4)%24)/11.6,x=Wb*(.84-.66*q)-(camC.x-BC)*.02*Z,y=hz-Math.sin(q*Math.PI)*Hb*.46-20*u,a=clamp(S.stars*1.3,0,1);
  G(ctx,x,y,60*u,'#bcd0ff',.35*a);ctx.globalAlpha=a;ctx.fillStyle='#eef2ff';ctx.beginPath();ctx.arc(x,y,9*u,0,TAU);ctx.fill();ctx.fillStyle=css(S.top);ctx.beginPath();ctx.arc(x+4*u,y-2*u,8*u,0,TAU);ctx.fill();ctx.globalAlpha=1}
 // clouds, tinted by the sky
 const rn=rainAt(h),cs=Math.max(1,Math.round(u*1.6));LA.clearRect(0,0,Wb,Hb);ID(LA);const n=lite?6:11;
 for(let i=0;i<n;i++){const extra=i>=6;if(extra&&rn<.05&&i>7)continue;const c=SPR.clouds[i%5],span=Wb+c.width*cs*2,x=((hash(i*4.1)*span+t*(3+4*hash(i))*u-camC.x*.06*Z)%span+span)%span-c.width*cs,y=Hb*(.06+.34*hash(i*6.3))-camC.y*.05*Z;
  LA.globalAlpha=extra?Math.max(rn,.25):1;LA.drawImage(c,x|0,y|0,c.width*cs,c.height*cs)}
 LA.globalAlpha=1;atop(LA,css(mix3(mix3([255,255,255],S.mid,.35+S.dark*.5),[70,78,96],rn*.6),.92));blit();
 return hz}

function drawFar(S,t,hc,hz,la){LA.clearRect(0,0,Wb,Hb);ID(LA);const u=Hb/560,haze=mix3(S.bot,S.mid,.3);
 // mountains and the caldera: sky dressing, drawn in screen space
 let off=((camC.x-BC)*.035*Z)%(1024*u);for(let x=-off-1024*u;x<Wb;x+=1024*u)LA.drawImage(SPR.ridge,x|0,(hz-150*u+18*u)|0,1024*u|0,150*u|0);
 const cx0=Wb*.17-(camC.x-BC)*.06*Z;LA.drawImage(SPR.caldera,(cx0-210*u)|0,(hz-190*u+14*u)|0,420*u|0,190*u|0);
 for(let k=0;k<7;k++){const ph=(t*.05+k/7)%1;P(LA,cx0+ph*70*u+Math.sin(k*2.1+t*.3)*5*u,hz-178*u-ph*70*u,(5+ph*16)*u,'#e9eef5',.5*(1-ph))}
 LA.fillStyle=css(haze);LA.fillRect(0,hz|0,Wb,Hb);atop(LA,css(haze,.56));
 TF(LA,.25);const z=Z,x0=(0-(Wb/2-(BC+(camC.x-BC)*.25)*z))/z,x1=x0+Wb/z;
 for(let k=Math.floor(x0/512);k*512<x1;k++){const f=k>=2?SPR.farR:SPR.far;LA.drawImage(f.c,k*512,-f.H-4)}
 LA.fillStyle=css(mix3(haze,[60,80,110],.3));LA.fillRect(x0,-4,x1-x0,400);ID(LA);atop(LA,css(haze,.42));
 TF(LA,PXB);const b0=(0-(Wb/2-(BC+(camC.x-BC)*PXB)*z))/z,b1=b0+Wb/z,bmax=bxw(BW+150,PXB),vis=[];
 LA.fillStyle='#3f4a44';LA.fillRect(b0,-8,b1-b0,500);
 const RC=[[168,96,78],[196,170,132],[120,128,140],[150,110,96],[96,120,124],[178,150,120]];
 for(let r=0;r<4;r++){const yy=-2+r*12,st=26;for(let k=Math.floor(b0/st)-1;k*st<b1;k++){const h1=hash(k*3.7+r*91),h2=hash(k*9.1+r*17);const x=k*st+(h2*7|0);
  if(h1<.2){LA.fillStyle='#4f7a4c';LA.fillRect(x+4,yy-7,9,6);LA.fillStyle='#3c6040';LA.fillRect(x+5,yy-3,8,3);continue}
  const w=15+h2*14|0,hh=8+h1*14|0,cR=RC[(h2*97|0)%6];
  LA.fillStyle=css(cR);LA.fillRect(x,yy-hh,w,hh);LA.fillStyle=css(mix3(cR,[255,250,235],.45));LA.fillRect(x,yy-hh,w,3);LA.fillStyle=css(mix3(cR,[20,24,40],.45));LA.fillRect(x+w-3,yy-hh+3,3,hh-3);
  LA.fillStyle='rgba(30,36,56,.55)';for(let wy=yy-hh+5;wy<yy-2;wy+=4)for(let wx=x+2;wx<x+w-5;wx+=4)LA.fillRect(wx,wy,2,2);
  if(h1>.75){LA.fillStyle='#5b5148';LA.fillRect(x+3,yy-hh-4,4,4)}}}
 for(const o of BACK){if(o.x>b1||o.x+o.b.W<b0||(!o.riv&&o.x>bmax))continue;LA.drawImage(o.b.c,o.x,-o.b.H-6);LA.drawImage(o.b.cap,o.x+o.b.capX,-o.b.H-6-21);vis.push(o)}
 ID(LA);atop(LA,css(haze,.26));if(S.dark>.01)atop(LA,`rgba(4,6,20,${S.dark*.92})`);if(S.ta>.01)atop(LA,css(S.tint,S.ta));blit();
 if(la>.02){TF(ctx,.25);ctx.globalAlpha=la*.85;for(let k=Math.floor(x0/512);k*512<x1;k++){const f=k>=2?SPR.farR:SPR.far;ctx.drawImage(f.l,k*512,-f.H-4)}
  TF(ctx,PXB);const fw=fewLevel(hc);for(const o of vis){const out=BREAK&&o.riv&&t>T_HIT+.4&&t<56&&hash(o.x)<.4;if(out)continue;if(fw<1){ctx.globalAlpha=la*.8*(1-fw);ctx.drawImage(o.b.lit,o.x,-o.b.H-6)}if(fw>0){ctx.globalAlpha=la*.8*fw;ctx.drawImage(o.b.few,o.x,-o.b.H-6)}}
  ctx.globalAlpha=1}}

function ground(c,a,b){if(b<=a)return;const w=b-a;c.fillStyle='#667458';c.fillRect(a,-9,w,9);c.fillStyle='#b9b4a8';c.fillRect(a,0,w,7);c.fillStyle='#8f8a80';c.fillRect(a,6,w,1);
 c.fillStyle='#3d4149';c.fillRect(a,7,w,23);c.fillStyle='#4a4e57';c.fillRect(a,7,w,1);c.fillStyle='#d8d2c0';for(let x=Math.ceil(a/14)*14;x<b;x+=14)c.fillRect(x,18,7,1);
 c.fillStyle='#c9c2b2';c.fillRect(a,30,w,6);c.fillStyle='#aaa393';for(let x=Math.ceil(a/9)*9;x<b;x+=9)c.fillRect(x,30,1,6);c.fillStyle='#e4decf';c.fillRect(a,30,w,1);
 c.fillStyle='#5a5f68';c.fillRect(a,36,w,4);c.fillStyle='#454952';c.fillRect(a,38,w,2);c.fillStyle='#6d727c';for(let x=Math.ceil(a/11)*11;x<b;x+=11)c.fillRect(x,36,1,2)}

function drawCrane(c,L,t,h2){const t0=L.t0+1,t1=L.done+2.4;if(t<t0||t>t1||L.house||L.floors<4)return;
 const s=eout(clamp((t-t0)/.9,0,1))*(1-eio(clamp((t-(L.done+1.3))/1.1,0,1))),Hm=Math.round((Math.max(h2,10)+34)*s),mx=L.x+L.w-9;if(Hm<3)return;
 c.fillStyle='#e9a92c';c.fillRect(mx,-Hm,3,Hm);c.fillStyle='#9c6a12';for(let y=2;y<Hm;y+=4)c.fillRect(mx+((y>>2)&1?0:2),-y,1,2);c.fillStyle='#fbd060';c.fillRect(mx,-Hm,1,Hm);
 const a=t*.42+L.i*1.3,co=Math.cos(a),jl=(L.w*.7+14)*co,cj=-13*co,y=-Hm+3;
 c.fillStyle='#e9a92c';c.fillRect(Math.min(mx+1,mx+1+jl),y,Math.abs(jl)+1,2);c.fillRect(Math.min(mx+1,mx+1+cj),y,Math.abs(cj)+1,2);
 c.fillStyle='#9c6a12';for(let k=3;k<Math.abs(jl);k+=4)c.fillRect(mx+1+Math.sign(jl)*k,y+1,1,1);
 c.fillStyle='#59606e';c.fillRect(mx+1+cj-(cj<0?0:2),y+1,3,3);
 c.strokeStyle='#c98f1e';c.lineWidth=.6;c.beginPath();c.moveTo(mx+1.5,-Hm-5);c.lineTo(mx+1+jl*.8,y);c.moveTo(mx+1.5,-Hm-5);c.lineTo(mx+1+cj,y);c.stroke();c.fillStyle='#e9a92c';c.fillRect(mx+1,-Hm-5,1,6);
 c.fillStyle='#f4f1ea';c.fillRect(mx-1,y+2,5,4);c.fillStyle='#22364a';c.fillRect(mx,y+3,3,2);
 if(t<L.done){const tr=mx+1+jl*(.45+.4*Math.sin(t*.8+L.i)),cyc=Math.abs(((t*.36+L.i*.37)%1)*2-1),len=lerp(6,Hm-10,cyc);c.fillStyle='#2b2f38';c.fillRect(tr|0,y+2,1,len);c.fillStyle='#c7654b';c.fillRect((tr|0)-3,y+2+len,7,2);c.fillStyle='#8a4435';c.fillRect((tr|0)-3,y+3+len,7,1)}
 if(S_.dark>.25&&(t*2|0)&1)EM.push([mx+1.5,-Hm-5,5,'#ff4a3a',.9])}

function worker(c,x,y,k,vest){c.fillStyle='#ffd23a';c.fillRect(x,y-6,2,1);c.fillStyle='#e8b894';c.fillRect(x,y-5,2,1);c.fillStyle=vest||'#ff7a1f';c.fillRect(x,y-4,2,2);c.fillStyle='#262b36';if(k&1){c.fillRect(x,y-2,1,2);c.fillRect(x+1,y-2,1,1)}else{c.fillRect(x,y-2,1,1);c.fillRect(x+1,y-2,1,2)}}

let S_=null;
function drawLot(c,L,t){const b=L.b,x0=L.x,fh=b.fh,full=L.w+SD;
 if(!L.site){c.drawImage(b.c,x0,-b.H);c.drawImage(b.cap,x0+b.capX,-L.h-27);return}
 if(t<L.t0&&!L.base){c.fillStyle='#7d6a4e';c.fillRect(x0,-2,full-2,2);c.fillStyle='#8f9b62';for(let i=2;i<full-4;i+=5)c.fillRect(x0+i+(hash(i+L.i)*3|0),-3,2,1);
  c.fillStyle='#f4f1ea';c.fillRect(x0+2,-6,1,4);c.fillRect(x0+L.w-2,-6,1,4);c.fillStyle='#ff7a1f';c.fillRect(x0+2,-6,2,1);c.fillRect(x0+L.w-2,-6,2,1);return}
 const ff=facF(L,t),fr=Math.max(ff,frameF(L,t)),done=ff>=L.floors-1e-3,h1=Math.round(ff*fh),h2=Math.round(fr*fh),work=t<L.done&&t>=L.t0;
 drawCrane(c,L,t,h2);
 if(!L.base){const g=clamp((t-L.t0)/1.4,0,1);c.fillStyle='#7a6248';c.fillRect(x0-1,-3,full,3);
  if(g<1){c.fillStyle='#5c4936';c.fillRect(x0+2,-2,(L.w-4)*sm(0,.6,g),2);const ex=x0+4+(L.w-18)*g,sw=Math.sin(t*5);c.fillStyle='#f2b632';c.fillRect(ex,-8,7,4);c.fillStyle='#22364a';c.fillRect(ex+4,-7,2,2);c.fillStyle='#2b2f38';c.fillRect(ex-1,-4,9,2);
   c.strokeStyle='#f2b632';c.lineWidth=1.2;c.beginPath();c.moveTo(ex+6,-7);c.lineTo(ex+11,-11+sw);c.lineTo(ex+14,-5+sw*2);c.stroke();c.fillStyle='#4a3a2a';c.fillRect(ex+13,-5+sw*2,3,2);
   for(let k=0;k<4;k++){const ph=(t*1.6+k/4)%1;P(c,ex+14+ph*5,-4-ph*9,1+ph*1.6,'#b59d7c',.5*(1-ph))}}
  c.fillStyle='#b9b2a4';c.fillRect(x0,-2,L.w*sm(.45,1,g),2)}
 if(h2>h1)c.drawImage(b.frame,0,b.H-h2,b.W,h2-h1,x0,-h2,b.W,h2-h1);
 if(done)c.drawImage(b.c,x0,-b.H);else if(h1>0){c.drawImage(b.c,0,b.H-h1,b.W,h1,x0,-h1,b.W,h1);if(h2<=h1&&b.f0===b.floors)c.drawImage(b.c,0,0,b.W,SD/2+1,x0,-h1-SD/2-1,b.W,SD/2+1)}
 if(work&&h1>L.base*fh){const nh=Math.min(h1-L.base*fh,2*fh+2);c.fillStyle='rgba(64,168,160,.5)';c.fillRect(x0,-h1,L.w,nh);c.fillStyle='rgba(230,240,235,.55)';for(let i=0;i<L.w;i+=5)c.fillRect(x0+i,-h1,1,nh);c.fillStyle='#d9c9a0';c.fillRect(x0-1,-h1+nh-1,L.w+2,1);c.fillRect(x0-1,-h1+(nh>>1),L.w+2,1)}
 if(work&&t>L.t0+1.2&&fr<L.floors-.02||(work&&h2>h1)){const n=L.house?1:L.w>50?4:3;for(let i=0;i<n;i++){const wx=x0+3+(L.w-8)*(.5+.5*Math.sin(t*(.9+.2*i)+i*2.1+L.i));worker(c,wx|0,-h2,(t*6+i)|0,i===1?'#f4f1ea':0)}
  const k=Math.floor(t*12);if(hash(k*1.7+L.i)<.6){const sx=x0+2+hash(k+L.i*3.1)*(L.w-4),sy=-h2+2+hash(k*2.3)*fh;c.fillStyle='#fff';c.fillRect(sx|0,sy|0,1,1);c.fillStyle='#ffd27a';c.fillRect((sx|0)+1,(sy|0)+1,1,1);c.fillRect((sx|0)-1,(sy|0)+2,1,1);EM.push([sx,sy,7,'#ffe9b0',.85])}}
 // the cap comes down last
 if(L.base&&t<L.t0)c.drawImage(b.cap,x0+b.capX,-L.base*fh-27);
 else if(t>=L.done){const u=clamp((t-L.done)/.9,0,1),off=-44*(1-eout(u));if(u<1){c.fillStyle='#2b2f38';c.fillRect(x0+b.capX+(b.cap.width>>1),-L.h-27+off-30,1,34)}c.drawImage(b.cap,x0+b.capX,-L.h-27+off);
  const p=clamp((t-L.done-.9)/.5,0,1);if(p>0&&p<1){c.globalAlpha=1-p;c.fillStyle='#fff';c.fillRect(x0-2-p*6,-2,full+4+p*12,1);c.globalAlpha=1;for(let k=0;k<6;k++)P(c,x0+hash(k+L.i)*full+(k<3?-1:1)*p*8,-1-p*5,1.2+p*2,'#d8d0c0',.5*(1-p))}}}

function lotLight(L,t,la,fw){const b=L.b;if(!L.site){dl(b,L.x,-b.H,la,fw,0,b.H);return}
 if(L.base&&t<L.done+.9){const hb=L.base*b.fh;dl(b,L.x,-b.H,la,fw,b.H-hb,hb);return}
 const u=(t-L.done-.9)/1.2;if(u<=0)return;
 if(u<1){const hh=Math.round(b.H*u);dl(b,L.x,-b.H,1,0,b.H-hh,hh);ctx.fillStyle='#fff7d6';ctx.globalAlpha=.8;ctx.fillRect(L.x,-hh,L.w,1);ctx.globalAlpha=1;return}
 dl(b,L.x,-b.H,Math.max(la,.9*(1-sm(L.done+2.1,L.done+5,t))),la>.5?fw:0,0,b.H)}
function dl(b,x,y,a,fw,sy,sh){if(a<=.02||sh<=0)return;if(fw<1){ctx.globalAlpha=a*(1-fw);ctx.drawImage(b.lit,0,sy,b.W,sh,x,y+sy,b.W,sh)}if(fw>0){ctx.globalAlpha=a*fw;ctx.drawImage(b.few,0,sy,b.W,sh,x,y+sy,b.W,sh)}ctx.globalAlpha=1}

// rival shore, and the slow-motion fall of the tower top
function drawRival(c,t){for(const o of RIV){if(o.x>XR||o.x+o.b.W<XL)continue;const b=o.b;
  if(!o.tower||!BREAK||t<T_HIT||t>56){c.drawImage(b.c,o.x,-b.H);c.drawImage(b.cap,o.x+b.capX,-o.h-27);continue}
  const tau=t-T_HIT,topH=Math.round(b.H+HITY),tc=Math.max(0,tau-.25),ang=.5*eio(clamp(tc/3.4,0,1))+.05*tc,dx=tc*tc*3.2,dy=tc*tc*8.5,hx=o.x+o.w*.62;
  c.drawImage(b.c,0,topH,b.W,b.H-topH,o.x,HITY,b.W,b.H-topH);
  c.fillStyle='#15131a';for(let i=0;i<o.w+SD;i+=3)c.fillRect(o.x+i,HITY-1-(hash(i)*5|0),3,6);
  c.save();c.translate(hx+dx,HITY+dy);c.rotate(ang);c.drawImage(b.c,0,0,b.W,topH,o.x-hx,-topH,b.W,topH);c.drawImage(b.cap,o.x-hx+b.capX,-topH-26+SD/2);c.fillStyle='#15131a';for(let i=0;i<o.w;i+=3)c.fillRect(o.x-hx+i,-3-(hash(i+9)*4|0),3,4);c.restore()}}
function rivalLight(t,la,fw){for(const o of RIV){if(o.x>XR||o.x+o.b.W<XL)continue;const b=o.b,tau=t-T_HIT,dly=.25+Math.abs(o.x-RT.x)*.0035;
  if(BREAK&&o.tower&&tau>0&&t<56){const topH=Math.round(b.H+HITY),fl=tau<.5?(hash(Math.floor(t*30))<.5?1:0):0;dl(b,o.x,-b.H,la*fl,fw,topH,b.H-topH);continue}
  let a=la;if(BREAK&&o.dark&&tau>dly&&t<56)a*=tau<dly+.5?(hash(Math.floor(t*24)+o.x)<.4?1:.1):0.04;dl(b,o.x,-b.H,a,fw,0,b.H);
  if(b.beacon&&((t*1.5+o.x)|0)&1&&S_.dark>.3)EM.push([o.x+b.capX+b.beacon[0],-o.h-1-b.beacon[1],5,'#ff4a3a',.9])}}

function drawMain(S,t,h,hc,la){const fw=fewLevel(hc);LA.clearRect(0,0,Wb,Hb);TF(LA,1);const c=LA;
 for(const[a,b]of LAND)ground(c,Math.max(a,XL-2),Math.min(b,XR+2));
 // sun shadows on the street, all in one path
 const sa=(hc-7.25)/12.75*Math.PI,sun=hc>7.25&&hc<20?Math.sin(sa):0;
 if(sun>.02&&S.dark<.4){c.fillStyle=`rgba(10,14,40,${.34*sm(0,.22,sun)*(1-rainAt(h)*.7)})`;c.beginPath();const k=-Math.cos(sa)/Math.max(sun,.22);
  for(const L of LOTS){const hh=(L.site?Math.max(L.base,frameF(L,t)):L.floors)*L.b.fh;if(hh<2||L.x>XR+200||L.x<XL-200)continue;const dx=clamp(k*hh*.5,-150,150),x0=L.x,x1=L.x+L.w+SD;c.moveTo(x0,0);c.lineTo(x1,0);c.lineTo(x1+dx,40);c.lineTo(x0+dx,40);c.closePath()}c.fill()}
 for(const L of LOTS){if(L.x>XR+70||L.x+L.w+80<XL)continue;drawLot(c,L,t)}
 drawRival(c,t);drawPads(c,t);
 // side faces turn with the sun
 const sh=sun>0?lerp(.04,.4,sm(.15,.85,(1-Math.cos(sa))/2)):.22;c.globalCompositeOperation='source-atop';c.fillStyle=`rgba(8,10,36,${sh})`;
 for(const L of LOTS){if(L.x>XR||L.x+L.w+SD<XL)continue;c.fillRect(L.x+L.w,-L.h-40,SD+1,L.h+40)}
 for(const o of RIV){if(o.x>XR||o.x+o.w+SD<XL)continue;c.fillRect(o.x+o.w,-o.h-40,SD+1,o.h+40)}
 if(sun>0&&sh<.2){c.fillStyle=`rgba(255,214,150,${(.2-sh)*.9})`;for(const L of LOTS)c.fillRect(L.x+L.w,-L.h-40,SD+1,L.h+40)}
 c.globalCompositeOperation='source-over';ID(c);
 const rn=rainAt(h);if(rn>.01)atop(c,`rgba(40,52,74,${rn*.3})`);if(S.dark>.01)atop(c,`rgba(4,6,20,${S.dark})`);if(S.ta>.01)atop(c,css(S.tint,S.ta));blit();
 TF(ctx,1);for(const L of LOTS){if(L.x>XR||L.x+L.w+SD<XL)continue;lotLight(L,t,la,fw);
  if(L.b.beacon&&S.dark>.3&&(!L.site||t>L.done+.9||t<L.t0)&&((t*1.4+L.i)|0)&1)EM.push([L.x+L.b.capX+L.b.beacon[0],-(L.site&&t<L.t0?L.base*L.b.fh:L.h)-1-L.b.beacon[1],5,'#ff4a3a',.9])}
 rivalLight(t,la,fw);flushEM()}
function flushEM(){for(const e of EM)G(ctx,e[0],e[1],e[2],e[3],e[4]);EM.length=0}

// ---------------- street life: decoration only ----------------
const VAN=SPR.cars.filter(c=>c.width===17)[0]||SPR.cars[0];
// a tree in front of a sign steps to the sign's nearer end; no room there: no tree
const SIGNS=LOTS.filter(l=>l.sign).map(l=>{const tw=l.sign.length*4+3,a=l.x+((l.w-tw)>>1);return[a-9,a+tw+9]});
function treeX(x){const on=v=>SIGNS.find(s=>v>s[0]&&v<s[1]),s=on(x);if(!s)return x;const near=x-s[0]<s[1]-x?s:[s[1],s[0]];return near.find(v=>!on(v))??null}
function drawStreet(S,t,h,hc,la){LA.clearRect(0,0,Wb,Hb);TF(LA,1);const c=LA,night=S.dark>.3,battle=h>11.9&&h<22;
 // site fences and parked crew vans
 for(const L of LOTS){if(!L.site||L.x>XR||L.x+L.w+SD<XL)continue;if(t>=L.t0&&t<L.done+.6&&!L.base){for(let i=0;i<L.w+SD-2;i+=4){c.fillStyle=(i>>2)&1?'#f4f1ea':'#ff7a1f';c.fillRect(L.x+i,-4,4,3)}c.fillStyle='#59606e';for(let i=0;i<L.w+SD;i+=8)c.fillRect(L.x+i,-5,1,5);
   c.drawImage(VAN,L.x+L.w-12,9-VAN.height)}
  else if(t>=L.t0&&t<L.done&&L.base)c.drawImage(VAN,L.x+6,9-VAN.height)}
 // trees and lamps
 for(let x=Math.max(-1680,Math.ceil((XL-66)/46)*46);x<XR+66;x+=46){if(x>BW+50&&x<RX0-40)continue;const k=Math.abs(Math.round(x/46)),tx=treeX(x);if(tx!==null)c.drawImage(SPR.trees[k%6],tx-8,7-20)}
 for(let x=Math.max(-1680,Math.ceil((XL-20)/72)*72);x<XR+20;x+=72){if(x>BW+50&&x<RX0-40)continue;c.fillStyle='#2e333d';c.fillRect(x,19,1,13);c.fillRect(x-2,19,5,1);c.fillStyle=la>.3?'#fff0c0':'#c9d3d8';c.fillRect(x-2,20,2,1);c.fillRect(x+1,20,2,1);
  if(la>.05){EM.push([x,22,13,'#ffd9a0',la*.75]);EM.push([x,31,10,'#ffd9a0',la*.3])}}
 // traffic
 const dens=(.3+.7*sm(0,1.6,h))*(1-sm(11.45,11.85,h))+.55*sm(23.2,23.9,h),NC=lite?9:18,span=BW+520;
 for(let i=0;i<NC;i++){if(hash(i*2.9+.3)>dens)continue;const lane=i&1,dir=lane?-1:1,sp=26+hash(i*1.3)*22,spr=SPR.cars[i%12],x=((hash(i*7.1)*span+dir*sp*t)%span+span)%span-260,y=lane?28:19;if(x>XR+30||x<XL-30)continue;
  if(dir>0)c.drawImage(spr,x|0,y-spr.height);else{c.save();c.translate((x|0)+spr.width,y-spr.height);c.scale(-1,1);c.drawImage(spr,0,0);c.restore()}
  if(la>.2){const fx=dir>0?x+spr.width:x;EM.push([fx+dir*5,y-2,8,'#fff2c4',la*.7]);EM.push([dir>0?x:x+spr.width,y-2,3,'#ff3b30',la*.8])}}
 // people: all indoors before the first launch
 const pa=(1-sm(11.5,11.85,h))*(.4+.6*sm(0,1,h))+sm(23.3,23.9,h)*.6,NP=lite?24:54;
 for(let i=0;i<NP;i++){if(hash(i*9.1+.7)>pa)continue;const q=i%3===0,dir=hash(i*3.3)<.5?-1:1,sp=4+hash(i*1.9)*5,x=((hash(i*7.7)*span+dir*sp*t)%span+span)%span-260,y=q?35:5;if(x>XR||x<XL)continue;const k=(t*sp*.6+i)|0;
  c.fillStyle=['#e8b894','#c98e6a','#8a5a3c','#f0c8a8'][i%4];c.fillRect(x|0,y-6,2,2);c.fillStyle=['#d9534f','#4a90d9','#f2c14e','#58b28a','#f4f1ea','#8e6bbf','#33384a'][i%7];c.fillRect(x|0,y-4,2,3);c.fillStyle='#22262f';if(k&1){c.fillRect(x|0,y-1,1,1)}else c.fillRect((x|0)+1,y-1,1,1);c.fillRect(x|0,y-2,2,1);
  if(rainAt(h)>.5&&i%2){c.fillStyle=['#d9534f','#f2c14e','#4a90d9'][i%3];c.fillRect((x|0)-2,y-9,6,1);c.fillRect((x|0)-1,y-10,4,1)}}
 // dawn repair crews at the small fires
 for(const f of FIRES){const u=t-f.tFix;if(u<-2.6||u>2.4||f.L.x>XR||f.L.x+90<XL)continue;const tx=f.L.x+4;c.fillStyle='#f2b632';c.fillRect(tx,2,15,6);c.fillStyle='#f4f1ea';c.fillRect(tx+10,0,6,5);c.fillStyle='#22364a';c.fillRect(tx+12,1,3,2);c.fillStyle='#15161a';c.fillRect(tx+2,7,3,2);c.fillRect(tx+11,7,3,2);
  if((t*3|0)&1)EM.push([tx+12,-1,6,'#ffb020',.9]);worker(c,(f.fx-4+Math.sin(t*1.4)*2)|0,f.fy+4,(t*5)|0);worker(c,(f.fx+3)|0,f.fy+4,(t*5+1)|0,'#f4f1ea')}
 ID(c);const rn=rainAt(h);if(rn>.01)atop(c,`rgba(40,52,74,${rn*.3})`);if(S.dark>.01)atop(c,`rgba(4,6,20,${S.dark*.92})`);if(S.ta>.01)atop(c,css(S.tint,S.ta));blit();TF(ctx,1);flushEM()}
// ================= battle, water, weather, and the frame =================
const WCOL={shell:'#FFD24A',rocket:'#9FD8FF',tactical:'#FF7A1F',cruise:'#B9A6FF'};
OUT.forEach((s,i)=>{s.pad=s===BIG?(PADS[BIG.lot]?BIG.lot:0):i%3});
const padUp=t=>eio(clamp((t-32.5)/2.5,0,1))*(1-eio(clamp((t-60)/2.5,0,1)));
function drawPads(c,t){if(!OUT.length)return;const u=padUp(t);if(u<=.01)return;
 for(let i=0;i<3;i++){const L=PADS[i],x=L.x+6,y=-L.h,r=Math.round(10*u);
  c.fillStyle='#2b303b';c.fillRect(x-1,y-2,18,2);c.fillStyle='#59606e';c.fillRect(x,y-3,16,1);
  c.fillStyle='#3a4150';c.fillRect(x+3,y-2-r*.5,3,r*.5);c.fillRect(x+10,y-2-r*.3,2,r*.3);
  if(u>.5){const k=(u-.5)*2;c.save();c.translate(x+5,y-2-r*.5);c.rotate(-.5*k);c.fillStyle='#8791a3';c.fillRect(-4,-4,13,4);c.fillStyle='#c8d0dc';c.fillRect(-4,-4,13,1);c.fillStyle='#15171c';c.fillRect(8,-3,2,2);c.fillStyle='#ffb020';c.fillRect(-4,-1,3,1);c.restore()}
  if(((t*3+i)|0)&1)EM.push([x+16,y-4,6,'#ffb020',u*.9])}}
function rocket(x,y,a,col,big){const c=ctx;c.save();c.translate(x,y);c.rotate(a);
 if(big){c.fillStyle='#e8ecf4';c.fillRect(-8,-1.5,14,3);c.fillStyle='#aeb6c6';c.fillRect(-8,.5,14,1);c.fillStyle=col;c.fillRect(6,-1,2,2);c.fillRect(8,-.5,1,1);c.fillStyle='#7c869a';c.fillRect(-2,-5,3,10);c.fillRect(-8,-3,2,6);c.fillStyle='#fff';c.fillRect(-11,-1,3,2)}
 else{c.fillStyle='#e8ecf4';c.fillRect(-4,-1,7,2);c.fillStyle=col;c.fillRect(3,-1,2,2);c.fillStyle='#7c869a';c.fillRect(-5,-2,2,4);c.fillStyle='#fff';c.fillRect(-7,-.5,2,1)}
 c.restore();const bx=x-Math.cos(a)*(big?11:6),by=y-Math.sin(a)*(big?11:6);G(c,bx,by,big?16:10,'#ffb060',.95);G(c,bx,by,big?7:4,'#ffffff',.9)}
const bez=(p,u)=>{const v=1-u,x1=p[0]+150,y1=p[1]-420,x2=p[0]+900,y2=p[1]-520;return[v*v*p[0]+2*v*u*x1+u*u*x2,v*v*p[1]+2*v*u*y1+u*u*y2]};
function puff(x,y,r,a,night){P(ctx,x,y,r,night?'#8a93a8':'#e6e9ee',a)}

// the small fire a hit leaves: k0 is its strength, out how far it is put out, soot the mark on the wall
function smallFire(c,x,y,t,k0,out,soot){c.fillStyle='rgba(12,10,14,.6)';c.globalAlpha=soot;c.fillRect(x-4,y+3,9,2);c.globalAlpha=1;
   for(let k=0;k<5;k++){const ph=(t*1.3+k/5)%1;P(c,x+ph*7+Math.sin(k*4+t)*1.5,y-4-ph*26,1.5+ph*4,out>0?'#e8edf2':'#3a363e',(out>0?.6*(1-out*.6):.5*k0)*(1-ph))}
   if(k0>.02){for(let k=0;k<5;k++){const ph=(t*2.3+k/5)%1;P(c,x+Math.sin(k*9+t*6)*2,y+3-ph*7,2.2-ph*1.7,ph<.4?'#ffd24a':'#ff7a1f',k0*(1-ph))}G(c,x,y,14,'#ff8a3a',.7*k0*(.8+.2*Math.sin(t*23+x)))}}
function drawBattle(S,t,h,hz){TF(ctx,1);const c=ctx,bat=sm(35,36,t)*(1-sm(59.5,61.5,t));
 // outgoing
 for(const s of OUT){if(s===BIG)continue;const u=(t-s.t)/1.7;if(u<0||u>2)continue;const p=padPos(s.pad),col=WCOL[s.w];
  if(u<.2){G(c,p[0],p[1],26*(1-u*4),'#ffd9a0',1-u*4);G(c,p[0],p[1],60*(1-u*4),col,.5*(1-u*4))}
  const fade=u>1?1-(u-1):1;for(let k=1;k<18;k++){const uk=Math.min(u,1.05)-k*.03-(u>1?0:0);if(uk<0)break;const q=bez(p,uk*uk*.6+uk*.4),age=u-uk;puff(q[0]+Math.sin(k*7.1)*1.5*age*6,q[1]-age*5,1.4+age*7,.42*fade*(1-k/18))}
  for(let k=0;k<5;k++){const ph=clamp(u*3-k*.1,0,1);if(u<.6)puff(p[0]-4-ph*12-k*2,p[1]+6-ph*3,2+ph*4,.4*(1-ph))}
  if(u<=1){const e=u*u*.6+u*.4,q=bez(p,e),q2=bez(p,e+.01);rocket(q[0],q[1],Math.atan2(q2[1]-q[1],q2[0]-q[0]),col,s.w==='cruise')}}
 // far flashes on the horizon where the hits land (off screen, to the east)
 ID(c);for(const s of OUT){if(s===BIG||!(s.f>0))continue;const u=(t-s.t-2)/1.1;if(u<0||u>1)continue;const k=(1-u)*(1-u),r=(34+120*Math.min(1,s.f*6))*Hb/600*(.85+.15*Math.sin(t*41));G(c,Wb*(.9+.08*hash(s.t)),hz-6,r*(.6+u*.5),WCOL[s.w],.8*k);G(c,Wb*(.9+.08*hash(s.t)),hz-6,r*.14,'#fff1d0',.7*k)}
 TF(c,1);
 // the cruise missile and its slow-motion hit
 if(t>=T_BIG&&t<59){const tau=t-T_HIT;
  if(t<T_BIG+.5){const p=padPos(BIG.pad),u=(t-T_BIG)*2;G(c,p[0],p[1],34*(1-u),'#ffd9a0',1-u);G(c,p[0],p[1],90*(1-u),WCOL.cruise,.5*(1-u))}
  const tend=Math.min(t,T_HIT),n=lite?28:46;for(let k=1;k<n;k++){const tk=tend-k*.085;if(tk<T_BIG)break;const q=bigPos(tk),age=t-tk,a=.5*(1-age/5.2);if(a<=0)break;puff(q[0]+Math.sin(k*5.3)*age*1.2,q[1]-age*2.2,1.6+age*2.6,a)}
  if(tau<0){const q=bigPos(t);rocket(q[0],q[1],q[2],WCOL.cruise,1)}
  else if(!BREAK){const u=tau*2;if(u<1){G(c,HITX,HITY,34*(1-u),'#ffd9a0',1-u);G(c,HITX,HITY,18*(1-u),'#ffffff',1-u)}smallFire(c,HITX,HITY,t,sm(0,.8,tau),0,1)}
  else{const ix=HITX+2,iy=HITY;
   // fireball, slow
   const fb=clamp(tau/2.6,0,1),r=12+70*eout(fb);if(fb<1){G(c,ix,iy,r*2.2,'#ff7a1f',.85*(1-fb));G(c,ix,iy,r*1.2,'#ffd24a',1-fb);G(c,ix,iy,r*.6,'#ffffff',1-fb*1.2)}
   for(let k=0;k<14;k++){const a=k*2.4,d=eout(clamp(tau/3,0,1))*(18+hash(k)*34),pr=(5+hash(k*3)*8)*(1-.5*clamp(tau/3.2,0,1));P(c,ix+Math.cos(a)*d,iy+Math.sin(a)*d*.7-tau*4,pr,k%3?'#ff8a2a':'#ffd24a',clamp(1.1-tau/2.4,0,1));if(tau>.5)P(c,ix+Math.cos(a)*d*1.1,iy+Math.sin(a)*d*.7-tau*7,pr*1.2,'#2a2630',clamp((tau-.5)/1.5,0,.75)*clamp(1-(tau-4)/2,0,1))}
   // shock ring
   const sr=clamp(tau/1.15,0,1);if(sr<1){const R=8+120*eout(sr),n=70;c.globalAlpha=.9*(1-sr);for(let k=0;k<n;k++){if(hash(k*5.3)<sr*.7)continue;const a=k/n*TAU,q=1+hash(k*2.1)*.08;c.fillStyle=k%3?'#ffe9b8':'#ffb057';const d=sr<.4?3:2;c.fillRect(Math.round(ix+Math.cos(a)*R*q),Math.round(iy+Math.sin(a)*R*q*.5),d,d)}c.globalAlpha=1}
   // debris: slabs and glass, slow fall
   const nd=lite?26:60;for(let k=0;k<nd;k++){const a=-Math.PI*hash(k*1.9)*1.1+.1,v=18+hash(k*4.3)*52,x=ix+Math.cos(a)*v*tau+hash(k)*20-6,y=iy+Math.sin(a)*v*tau+6.5*tau*tau+hash(k*7)*14;if(y>2)continue;
    c.save();c.translate(x,y);c.rotate(tau*(1+hash(k)*3)+k);c.fillStyle=k%4===0?'#bfe6ff':k%4===1?'#3a3f4c':k%4===2?'#6c7384':'#ffb060';const sz=1+hash(k*2.2)*2.6;c.fillRect(-sz/2,-sz/3,sz,sz*.66);c.restore();if(k%4===3)EM.push([x,y,4,'#ff9a3a',.8])}
   // smoke column from the stump
   for(let k=0;k<(lite?10:20);k++){const ph=((t*.16+k/20)%1),a=clamp(tau/1.2,0,1)*.6*(1-ph);P(c,ix+RT.w*.4+Math.sin(k*3.1+t*.5)*6+ph*34,iy-4-ph*150,5+ph*20,'#2c2832',a)}
   for(let k=0;k<6;k++){const ph=(t*1.5+k/6)%1;P(c,ix+4+hash(k)*(RT.w-6),iy-ph*9,2.5-ph*2,ph<.4?'#ffd24a':'#ff7a1f',clamp(tau,0,1)*(1-ph))}
   G(c,ix+RT.w*.4,iy-4,36,'#ff7a1f',.55*clamp(tau,0,1)*(.8+.2*Math.sin(t*17)))}
  flushEM()}
 // shield dome
 if(bat>.01&&SHIELD>0){const D=DOME,up=clamp((t-35.2)/1.3,0,1);c.lineWidth=1.2;c.strokeStyle='#9fe8ff';c.globalAlpha=.06*bat+.5*bat*(up<1?Math.sin(up*Math.PI):0);c.beginPath();c.ellipse(D.x,WL,D.rx,D.ry,0,Math.PI,TAU);c.stroke();
  if(up<1){c.globalAlpha=.5;c.lineWidth=2;const a0=Math.PI*(1.5-up*.5),a1=Math.PI*(1.5+up*.5);c.beginPath();c.ellipse(D.x,WL,D.rx,D.ry,0,a0-.06,a0);c.stroke();c.beginPath();c.ellipse(D.x,WL,D.rx,D.ry,0,a1,a1+.06);c.stroke()}
  c.globalAlpha=1}
 // incoming small rockets: the shield takes them
 for(const f of FIRES){const s=f.s,u=(t-s.t+1.5)/1.5,col='#ff6a5a';
  if(u>0&&u<1){const x=f.px+700*(1-u),y=f.py-380*(1-u);for(let k=1;k<10;k++){const uk=u-k*.02;if(uk<0)break;puff(f.px+700*(1-uk),f.py-380*(1-uk)-k*.3,1+k*.25,.35*(1-k/10))}rocket(x,y,Math.atan2(380,-700),col,0)}
  const v=(t-s.t)/1.3;if(v>=0&&v<1&&s.sh>0){const th=TAU-Math.atan2(WL-f.py,(f.px-DOME.x)*DOME.ry/DOME.rx),da=.03+v*.32;c.strokeStyle='#bff2ff';c.lineWidth=3*(1-v)+.6;c.globalAlpha=1-v;
   const a=Math.atan2((WL-f.py)/DOME.ry,(f.px-DOME.x)/DOME.rx);c.beginPath();c.ellipse(DOME.x,WL,DOME.rx,DOME.ry,0,TAU-a-da,TAU-a+da);c.stroke();c.globalAlpha=(1-v)*.5;c.lineWidth=1;c.beginPath();c.ellipse(DOME.x,WL,DOME.rx,DOME.ry,0,TAU-a-da*2.4,TAU-a+da*2.4);c.stroke();c.globalAlpha=1;
   G(c,f.px,f.py,54*(1-v*.5),'#9fe8ff',1-v);G(c,f.px,f.py,18*(1-v),'#ffffff',1-v);
   // one ember gets through and falls to an old roof
   const e=clamp((t-s.t)/1.2,0,1);P(c,lerp(f.px,f.fx,e),lerp(f.py,f.fy,e*e),1.2,'#ffb060',1);G(c,lerp(f.px,f.fx,e),lerp(f.py,f.fy,e*e),6,'#ff8a3a',.9)}
  else if(v>=(s.sh>0?.92:0)&&t<s.t+1.2){const e=clamp((t-s.t)/1.2,0,1);P(c,lerp(f.px,f.fx,e),lerp(f.py,f.fy,e*e),1.2,'#ffb060',1)}
  // the small fire, until the repair crew at dawn
  const on=t-(s.t+1.2);if(on>0&&f.burn&&t<f.tFix+2.2){const out=clamp((t-f.tFix)/1.2,0,1),k0=sm(0,.8,on)*(1-out);
   smallFire(c,f.fx,f.fy,t,k0,out,1-clamp((t-f.tFix-1)/1.2,0,1))}}
 // the repair crew at dawn: a hanging platform comes down from the roof, two workers, then it leaves
 for(const f of FIRES){const a=sm(f.tFix-2.4,f.tFix-1.2,t)*(1-sm(70.4,71.4,t));if(a<.01)continue;const top=-f.L.h,py=Math.round(lerp(top,f.fy+6,eout(a)));
  c.fillStyle='#1c2028';c.fillRect(f.fx-6,top,1,py-top);c.fillRect(f.fx+6,top,1,py-top);c.fillStyle='#e0a83a';c.fillRect(f.fx-7,py,15,1);c.fillStyle='#8a6a2a';c.fillRect(f.fx-7,py-3,1,3);c.fillRect(f.fx+7,py-3,1,3);c.fillRect(f.fx-7,py-3,15,1);
  if(a>.9){worker(c,f.fx-4,py,(t*4|0),'#ff7a1f');worker(c,f.fx+2,py,(t*4|0)+1,'#f2f2f2');
   if(t<f.tFix+1.2)for(let k=0;k<6;k++){const ph=(t*3+k/6)%1;P(c,f.fx-2+ph*3,py-5-ph*4+ph*ph*5,.8,'#bfe6ff',.9*(1-ph))}
   else if(((t*5|0)&3)===0)G(c,f.fx+3,py-3,4,'#bfe6ff',.9)}}
 // courier drone for each agent event of the day
 for(const a of agentDay){const u=(t-a.t+1.6)/3.6;if(u<0||u>1)continue;const L=LOTS.find(l=>l.kind==='priv')||LOTS[0],tx=L.x+L.w/2,x=lerp(tx-420,tx,eout(clamp(u*1.6,0,1)))+(u>.7?(u-.7)*900:0),y=-170+Math.sin(u*9)*5+eio(clamp(u*1.6,0,1))*40-(u>.7?(u-.7)*300:0);
  c.fillStyle='#2b303b';c.fillRect(x-3,y,6,2);c.fillRect(x-6,y-1,3,1);c.fillRect(x+3,y-1,3,1);c.fillStyle='#c8d0dc';c.fillRect(x-7+((t*30|0)&1),y-2,4,1);c.fillRect(x+3-((t*30|0)&1),y-2,4,1);c.fillStyle='#7fe0ff';c.fillRect(x-1,y+2,2,1);if(u<.7){c.fillStyle='#c7654b';c.fillRect(x-1,y+3,3,2)}G(c,x,y+2,5,'#7fe0ff',.8)}
 // birds by day: decoration
 if(S.dark<.2&&h<11){for(let i=0;i<7;i++){const x=((BW*.2+i*9+t*14+hash(i)*30)%(BW+500))-200,y=-230+Math.sin(t*.7+i)*8+i%3*5,fl=((t*5+i)|0)&1;c.fillStyle='rgba(30,34,48,.8)';c.fillRect(x,y,1,1);c.fillRect(x-1,y-(fl?1:-0),1,1);c.fillRect(x+1,y-(fl?1:-0),1,1)}}}

function drawSea(S,hz){ID(ctx);const y0=Math.round(AN*Hb+(-4-camC.y*.25)*Z)+shy,base=mix3(mix3([34,96,146],S.mid,.28),[6,9,28],S.dark*.86),g=ctx.createLinearGradient(0,y0,0,y0+Hb*.3);
 g.addColorStop(0,css(mix3(base,S.bot,.5)));g.addColorStop(1,css(base));ctx.fillStyle=g;ctx.fillRect(0,y0,Wb,Hb-y0)}
function drawWater(S,t,h){const yw=Math.round(AN*Hb+(WL-camC.y)*Z)+shy;if(yw>=Hb)return;
 ID(LA);LA.globalCompositeOperation='copy';LA.drawImage(cv,0,0);LA.globalCompositeOperation='source-over';ID(ctx);
 const base=mix3(mix3([30,88,138],S.mid,.3),[5,8,26],S.dark*.88);ctx.fillStyle=css(base);ctx.fillRect(0,yw,Wb,Hb-yw);
 const st=lite?3:2;ctx.globalAlpha=.56;for(let y=yw;y<Hb;y+=st){const d=y-yw,sy=yw-2-d*1.35;if(sy<0)break;const wob=Math.sin(d*.31+t*2.3)*(1+d*.035)*Math.max(1,Z*.7);ctx.drawImage(LAc,0,sy|0,Wb,st,wob|0,y,Wb,st)}
 ctx.globalAlpha=1;const g=ctx.createLinearGradient(0,yw,0,Hb);g.addColorStop(0,css(base,.05));g.addColorStop(1,css(mix3(base,[2,4,14],.5),.7));ctx.fillStyle=g;ctx.fillRect(0,yw,Wb,Hb-yw);
 ctx.fillStyle='rgba(255,255,255,.35)';ctx.fillRect(0,yw,Wb,1);
 const n=lite?30:70,br=(1-S.dark*.7);for(let i=0;i<n;i++){const k=Math.sin(t*2.2+i*1.9);if(k<.5)continue;const d=hash(i*3.1)*hash(i*1.7)*(Hb-yw),x=((hash(i*5.3)*Wb+t*6)%Wb);ctx.globalAlpha=(k-.5)*.7*br;ctx.fillStyle='#fff';ctx.fillRect(x|0,(yw+3+d)|0,2+((i%3)*2),1)}
 ctx.globalAlpha=1;
 // boats: decoration, in harbour before the battle
 const ba=(1-sm(11.2,11.7,h))+sm(23.4,23.95,h);if(ba>.02){TF(ctx,1);ctx.globalAlpha=Math.min(1,ba);for(let i=0;i<4;i++){const span=BW+900,x=((hash(i*8.3)*span+(i&1?-1:1)*t*(5+i*2))%span+span)%span-300,y=WL+10+i*9+Math.sin(t*1.7+i)*.8;if(x<XL-20||x>XR+20)continue;
   ctx.fillStyle=i&1?'#f4f1ea':'#d9534f';ctx.fillRect(x,y,14,3);ctx.fillStyle='#22262f';ctx.fillRect(x+1,y+3,12,1);ctx.fillStyle='#f4f1ea';if(i&1){ctx.fillRect(x+7,y-10,1,10);ctx.beginPath();ctx.moveTo(x+8,y-10);ctx.lineTo(x+14,y-1);ctx.lineTo(x+8,y-1);ctx.fill()}else{ctx.fillRect(x+4,y-4,6,4);ctx.fillStyle='#22364a';ctx.fillRect(x+5,y-3,4,2)}
   if(S.dark>.3)G(ctx,x+7,y-3,7,'#ffd9a0',.8)}ctx.globalAlpha=1}}

function drawRain(t,h){const rn=rainAt(h);if(rn<.02)return;ID(ctx);ctx.strokeStyle='rgba(200,220,255,.5)';ctx.lineWidth=Math.max(1,Hb/700);ctx.globalAlpha=rn*.7;ctx.beginPath();const n=lite?70:170,L=Hb*.035;
 for(let i=0;i<n;i++){const sp=1.6+hash(i*2.1),y=((hash(i*3.7)+t*sp)%1)*Hb*1.1-L,x=((hash(i*9.9)*1.2*Wb-y*.25)%Wb+Wb)%Wb;ctx.moveTo(x,y);ctx.lineTo(x-L*.25,y+L)}ctx.stroke();ctx.globalAlpha=1}

let lastT=-1;
function frame(t){t=((t%T)+T)%T;lastT=t;const h=hOf(t),hc=(h+8)%24,S=S_=skyAt(hc);
 camC=camAt(t,Wb/Hb);Z=Wb/camC.w;const tau=t-T_HIT;shx=shy=0;
 if(BREAK&&tau>0&&tau<1.6){const a=(1-tau/1.6)*Hb*.012;shx=Math.round(Math.sin(t*61)*a);shy=Math.round(Math.cos(t*47)*a)}
 XL=camC.x-Wb/2/Z-6;XR=camC.x+Wb/2/Z+6;
 const la=litLevel(hc),hz=drawSky(S,t,h,hc);
 drawFar(S,t,hc,hz,la);drawMain(S,t,h,hc,la);drawStreet(S,t,h,hc,la);drawBattle(S,t,h,hz);if(CR)CR.draw(S,t);drawWater(S,t,h);drawRain(t,h);
 ID(ctx);
 if(BREAK&&tau>0&&tau<.32){ctx.fillStyle=`rgba(255,240,214,${.6*(1-tau/.32)})`;ctx.fillRect(0,0,Wb,Hb)}
 // film bars for the chase
 const lb=sm(T_BIG,T_BIG+.6,t)*(1-sm(55,55.5,t));if(lb>.01){const bh=Math.round(Hb*.07*lb);ctx.fillStyle='#05070c';ctx.fillRect(0,0,Wb,bh);ctx.fillRect(0,Hb-bh,Wb,bh)}
 const fd=sm(T-.45,T,t)*.8;if(fd>.01){ctx.fillStyle=`rgba(8,10,18,${fd})`;ctx.fillRect(0,0,Wb,Hb)}}
// ================= the crew (design/crews, first release): mayor, general and scout, drawn by code, and their panel. One sprite px = U buffer px =================
// Only for a member's city: DATA.crew holds the panel's texts (crew.ts). A public land has no crew.
const CR=!DATA.crew||ISL?null:(()=>{
const VS=DATA.crew.views,OFF=!!DATA.crew.off,seedN=(()=>{let h=2166136261;for(const ch of String(DATA.handle)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0})();
const VAR={col:['#e4572e','#2e86de','#17a398','#c659b5','#e9a820','#6c7ae0'][seedN%6],hat:[(seedN>>3)&1,(seedN>>4)&1,(seedN>>5)&1]};
const CP={o:'#14161d',f:'#f0d9b5',y:'#ffd23a',Y:'#d9a514',w:'#f4efe6',W:'#c9c2b4',n:'#27407a',N:'#182a55',g:'#f2c14e',k:'#22262f',h:'#3f8f5f',H:'#2a6a44',b:'#8a5a3c',s:'#9aa3b5',r:'#ff4a3d',p:'#cfe6ff',P:'#4a90d9',d:'#3a4150'};
const SHC={};function shade(col,k){if(k<=.02)return col;const q=Math.round(k*10),key=col+q;if(!SHC[key]){const n=parseInt(col.slice(1),16),u=q/10*.55,m=(v,t)=>Math.round(v+(t-v)*u);SHC[key]='rgb('+m(n>>16&255,14)+','+m(n>>8&255,22)+','+m(n&255,52)+')'}return SHC[key]}
let _c=null,_k=0;const R=(x,y,w,h,col)=>{_c.fillStyle=shade(CP[col]||col,_k);_c.fillRect(x,y,w,h)};
const legs=(pose,fr,x0,x1,w,col)=>{if(pose==='sit'){R(x0,-3,x1-x0+w+2,2,col);R(x1+w+1,-3,1,3,col)}else if(pose==='walk'){R(x0,-4,w,fr?4:3,col);R(x1,-4,w,fr?3:4,col)}else{R(x0,-4,w,4,col);R(x1,-4,w,4,col)}};
function spMayor(pose,fr){const cc=VAR.col,hv=VAR.hat[0],hc=hv?'w':'y',hs=hv?'W':'Y',sit=pose==='sit';
 legs(pose,fr,-2,1,2,'k');if(sit)_c.translate(0,1);
 R(-3,-9,7,5,'w');R(-3,-5,7,1,'W');for(let i=0;i<5;i++)R(-3+i,-9+i,2,1,cc);            // coat and sash in the city colour
 R(-2,-11,5,2,'f');R(0,-11,1,1,'o');R(2,-11,1,1,'o');
 R(-2,-14,5,1,hc);R(-3,-13,7,1,hc);R(-4,-12,9,1,hs);if(hv)R(-3,-13,7,1,cc);          // wide hard hat
 R(-4,-9,1,4,'W');R(-4,-5,1,1,'f');
 if(pose==='plan'){R(4,-12,1,4,'W');R(1,-17,7,3,'p');R(2,-16,5,1,'P');R(1,-17,1,3,'w');R(7,-17,1,3,'w')}
 else{R(4,-9,1,4,'W');R(4,-5,1,1,'f');R(5,-8,1,5,'p');R(5,-6,1,1,'P')}}
function spGeneral(pose,fr){const cc=VAR.col,hv=VAR.hat[1],sit=pose==='sit',br=pose==='brace';
 if(br){R(-3,-2,2,2,'k');R(2,-2,2,2,'k');_c.translate(0,2)}else if(sit){legs(pose,fr,-2,1,2,'k');_c.translate(0,1)}else{R(-3,-2,2,2,'k');R(2,-2,2,2,'k')}
 R(-3,-9,7,4,'n');if(!sit){R(-4,-5,9,3,'n');R(0,-4,1,2,'N')}else R(-3,-5,7,1,'n');
 R(-3,-6,7,1,'N');R(0,-8,1,1,'g');R(0,-6,1,1,'g');R(-4,-9,2,1,'g');R(3,-9,2,1,'g');                 // belt, buttons, epaulettes
 R(-2,-11,5,2,'f');R(0,-11,1,1,'o');R(2,-11,1,1,'o');
 R(-3,-14,6,1,'n');R(-3,-13,7,1,'n');R(-3,-12,6,1,'g');R(3,-12,3,1,'o');if(hv)R(-1,-15,3,1,'n');R(0,-13,1,1,cc); // peaked cap
 if(br){R(-4,-13,1,4,'n');R(4,-13,1,4,'n');return}
 R(-4,-8,1,3,'n');
 if(pose==='watch'){R(1,-11,4,2,'o');R(5,-11,1,2,'s');R(4,-9,1,2,'n')}
 else R(4,-8,1,3,'n')}
function spScout(pose,fr,lit){const cc=VAR.col,hv=VAR.hat[2],sit=pose==='sit';
 if(sit){legs(pose,fr,-1,1,1,'k');_c.translate(0,1)}else{R(-1,-4,1,4,'k');R(1,-4,1,4,'k');R(-1,-1,2,1,'k');R(1,-1,2,1,'k')}
 R(-5,-9,2,5,'b');R(-5,-9,2,1,'d');R(-5,-17,1,8,'s');R(-5,-18,1,1,lit?'r':'d');                    // pack and antenna
 R(-3,-9,6,5,'h');R(-3,-5,6,1,'H');R(-1,-9,2,1,cc);
 R(0,-14,2,1,'h');R(-1,-13,4,1,'h');R(-2,-12,5,1,'h');R(-3,-11,2,2,'H');R(-1,-11,4,2,'f');R(1,-11,1,1,'o');if(hv)R(-1,-12,4,1,'o'); // pointed hood
 if(pose==='scan'){R(3,-9,1,2,'h');R(2,-11,3,1,'g');R(5,-11+(fr?0:-1),2,1,'g');R(7,-11+(fr?0:-1),1,1,'w')}
 else if(pose==='found'){R(3,-13,1,5,'h');R(3,-14,1,1,'f');R(4,-16,3,2,cc)}
 else R(3,-8,1,3,'h')}
const CSPR=[spMayor,spGeneral,spScout];
function fig(c,i,pose,fr,k,lit){_c=c;_k=k;c.save();CSPR[i](pose,fr,lit);c.restore()}
// the text of the panel at film time t: the film clock decides, so the general leads until 08:00 PT
function view(t){const h=hOf(t);let v=VS[0];for(const x of VS)if(x.h<=h)v=x;return v}
// where the crew stands
const oldL=LOTS.filter(l=>l.kind==='old').sort((a,b)=>Math.abs(cx(a)-BC)-Math.abs(cx(b)-BC))[0],scoutL=hubL?LOTS[hubL.i+1]||LOTS[hubL.i-1]||oldL:oldL,DOOR=hubL?cx(hubL):BC,siteT=LOTS.filter(l=>l.site).map(l=>l.site.evs[0].t);
const T_FOUND=!BT?0:VS.some(v=>v.st==='plan')?tOf(2):null;
// after the hand-over the mayor waits at the hub door, and goes to the first burnt roof with the morning
let segC=null;const segs=()=>segC||(segC=(()=>{const l=[{t:31.6,x:DOOR-16}],out=[];if(BT&&FIRES.length)l.push({t:T_AM,x:FIRES[0].fx-8});let px=mayDayX(31.2);for(const e of l){out.push({t:e.t,x0:px,x1:e.x,d:clamp(Math.abs(e.x-px)/240,.5,2.2)});px=e.x}return out})());
function mayorAt(t){const seg=segs();let s=null;for(const e of seg)if(e.t<=t)s=e;if(!s)return{x:seg[0].x0,mv:0,dir:1};const mv=t<s.t+s.d;return{x:lerp(s.x0,s.x1,eio(clamp((t-s.t)/s.d,0,1))),mv,dir:mv&&s.x1<s.x0?-1:1}}
// by day the mayor keeps to the part of the street on screen: the site nearest the view, else the kerb
function mayTarget(t){const c=camAt(t,Wb/Hb);let best=null,bd=1e9;for(const L of LOTS)if(L.site){const d=Math.abs(cx(L)-5-c.x);if(d<bd){bd=d;best=L}}return best&&bd<c.w*.36?{x:cx(best)-5,L:best}:{x:c.x-c.w*.2,L:null}}
function mayDayX(t){let t0=t-.9;for(const k of CAM)if(k.cut&&k.t<=t&&k.t>t0)t0=k.t;let x=0;for(let i=0;i<7;i++)x+=mayTarget(lerp(t0,t,i/6)).x;return x/7}
function mayorDay(t){const x=mayDayX(t),v=(x-mayDayX(Math.max(0,t-.12)))/.12,L=mayTarget(t).L,cut=CAM.some(k=>k.cut&&k.t<=t&&k.t>t-.13);return{x,mv:!cut&&Math.abs(v)>12,dir:v<0?-1:1,plan:!!L&&L.site.evs.some(e=>t>=e.t&&t<e.t+1.7)}}
// the general's post at night: the hub's roof, or, when the camera of this film does not show that roof (a very tall hub) or the city has no hub, the nearest roof it does show
let postC=null,postA=0;function post(){const asp=Wb/Hb;if(postC&&postA===asp)return postC;postA=asp;const ts=BT?[36,40,44,48,52,56]:[0],top=asp<1?.27:.06;
 const seen=L=>ts.filter(t=>{const c=camAt(t,asp),z=Wb/c.w,x=Wb/2+(postX(L)-c.x)*z,y=AN*Hb+(roofY(L,t)-c.y)*z;return x>Wb*.04&&x<Wb*.96&&y>Hb*top&&y<Hb*.8}).length;
 let best=hubL||null,n=best?seen(best):-1;const from=hubL?cx(hubL):BC;if(n<ts.length/2)for(const L of LOTS.filter(l=>l.kind&&l!==hubL&&l!==scoutL).sort((a,b)=>Math.abs(cx(a)-from)-Math.abs(cx(b)-from))){const k=seen(L);if(k>n){n=k;best=L}}
 return postC=best}
const postX=L=>Wb<Hb?L.x+L.w-12:L.x+12,roofY=(L,t)=>L?Math.min(6,-facF(L,t)*L.b.fh):6;
let UW=1,WTF=0,POS=[null,null,null],POSE=['stand','stand','scan'];   // world px per sprite px; wall time for idle motion
function figs(t){const v=view(t),st=v.st,flip=(Math.floor(WTF/2.6)&1)?-1:1,f2=Math.floor(WTF*3)&1,f4=Math.floor(WTF*6)&1,seat=i=>DOOR+10+i*11*UW;
 const M={x:DOOR-16,y:6,pose:'stand',dir:1,fr:0,a:1},G={x:DOOR+4+12*UW,y:6,pose:'stand',dir:1,fr:0,a:1},Sc={x:scoutL?cx(scoutL):BC+60,y:roofY(scoutL,t),pose:'scan',dir:1,fr:f2,a:1};
 if(t<31.2||LIVE){const d=mayorDay(t);M.x=d.x;if(d.mv){M.pose='walk';M.dir=d.dir;M.fr=f4}else if(d.plan)M.pose='plan'}
 else{const m=mayorAt(t);M.x=m.x;M.dir=m.dir;if(m.mv){M.pose='walk';M.fr=f4}else if(BT&&t>=33.8&&t<T_AM)M.pose='sit'}
 if(st==='plan'||st==='lock')G.pose='watch';
 // the general leads from a roof while the battle runs, until 08:00 PT
 if(st==='battle'){const a=BT?clamp((t-32.5)/.4,0,1)*clamp((T_AM-t)/.4,0,1):1,L=a>0?post():null;if(L){G.x=postX(L);G.y=roofY(L,t);G.a=a;G.pose=BT&&INC.some(s=>t>=s.t-.3&&t<s.t+.75)?'brace':'watch'}}
 if((st==='plan'&&T_FOUND!=null&&t>=T_FOUND&&t<T_FOUND+1.8)||st==='good')Sc.pose='found';
 if(st==='norival'||st==='off'||st==='quiet'||st==='own')Sc.dir=flip;
 if(st==='off'){G.pose='sit';G.x=seat(1)}
 if(st==='quiet'){M.pose='sit';M.x=seat(0);M.dir=1;G.pose='sit';G.x=seat(1)}
 return[M,G,Sc]}
function draw(S,t){const c=ctx,s=Wb/(c.canvas.clientWidth||innerWidth),U=Math.max(Math.round(Z*.85),Math.round(2.2*s),1);UW=U/Z;WTF=RM||FREEZE?t:performance.now()/1000;
 const F=figs(t),k=S.dark*.6,night=S.dark>.4,tx=Math.round(Wb/2-camC.x*Z)+shx,ty=Math.round(AN*Hb-camC.y*Z)+shy,X=x=>Math.round(x*Z+tx),Y=y=>Math.round(y*Z+ty);
 // the lookout and its mast on the scout's roof
 if(scoutL){_c=c;_k=k;c.setTransform(U,0,0,U,X(cx(scoutL)),Y(F[2].y));R(-7,-1,14,1,'d');R(-7,-4,1,3,'s');R(6,-4,1,3,'s');R(-7,-4,14,1,'s');R(8,-22,1,22,'s');R(9,-22,5,3,VAR.col);R(9,-21,5,1,'w');ID(c)}
 POS=[null,null,null];
 F.forEach((f,i)=>{POSE[i]=f.pose;if(f.a<.5)return;const sx=X(f.x),sy=Y(f.y);if(sx<-40||sx>Wb+40)return;
  if(night&&!lite){ID(c);G(c,sx,sy-8*U,13*U,'#ffcf8a',.28)}
  c.setTransform(U*f.dir,0,0,U,sx+(f.dir<0?U:0),sy);fig(c,i,f.pose,f.fr,k*.55,(Math.floor(WTF*2)&1)||f.pose==='found');ID(c);
  POS[i]={x:sx/s,y:(sy-(f.pose==='plan'||f.pose==='found'?20:16)*U)/s,act:RM||f.pose==='plan'||f.pose==='found'||f.pose==='brace'}});
 TF(c,1)}
// portraits in the panel: the same sprites, drawn large
function portrait(cv,i,pose,off){const c=cv.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);c.imageSmoothingEnabled=false;const u=Math.floor(cv.height/20);c.globalAlpha=off?.45:1;c.setTransform(u,0,0,u,Math.round(cv.width/2-u),cv.height-u);fig(c,i,pose,0,0,0);c.globalAlpha=1}
const H={},el=id=>document.getElementById(id),set=(k,v,fn)=>{if(H[k]!==v){H[k]=v;fn(v)}},txt=(id,s)=>set(id,s,v=>{el(id).textContent=v}),hide=(id,h)=>set('h'+id,h,v=>{el(id).hidden=v});
const box=el('crew'),btn=el('crewT'),phone=matchMedia('(max-width:700px)');let open=false,rects=[],rAt=-1e9;
btn.onclick=()=>{open=!open;box.classList.toggle('open',open);document.body.classList.toggle('crewo',open);btn.setAttribute('aria-expanded',String(open));rAt=-1e9;dirty=true};
const NAME=['Mayor leads the day','General leads the night','Scout leads the search'],lau=n=>n+(n===1?' launch':' launches');
// a time keeps its PT, and a handle does not break at a hyphen
const nb=s=>s.replace(/ PT\b/g,'\u00a0PT').replace(/@[\w-]+/g,h=>h.replace(/-/g,'-\u2060'));
function hud(t){const v=view(t),r=v.rival;let w=v.w;
 if(v.count){const o=OUT.filter(s=>s.t<=t).length,n=INC.filter(s=>s.t<=t).length;w=lau(o)+' away. '+(n?pl(n,inN)+' in. ':'')+w}
 txt('plK',nb(v.k));txt('plL',nb(v.l));txt('plW',nb(w));
 txt('crewT1',NAME[v.lead]);txt('crewT2',v.q||v.l);
 const open0=siteT.filter(x=>x<=t).length;
 for(let i=0;i<3;i++){txt('cr'+i,nb(v.rows[i])||(open0?'builds: '+pl(open0,'site')+' open':'waits for the first commit'));hide('ld'+i,v.lead!==i||OFF);
  const off=OFF&&i===1,p=POSE[i]==='walk'?'stand':POSE[i];set('p'+i,p+off,()=>{el('li'+i).classList.toggle('off',off);portrait(el('pc'+i),i,p,off)})}
 hide('rv',!r);if(r){txt('rvA',nb('@'+DATA.handle));txt('rvS',r[1]+' : '+r[2]);txt('rvB',nb('@'+r[0]));txt('rvT',r[3])}
 hide('ti',!v.title);if(v.title){txt('tiN',v.title[0]);txt('tiW',v.title[1])}
 hide('crewF',!r&&!v.title);
 // for the page's own counts (streetpage.ts): the state on screen, and whether the plan is open
 window.CREWNOW={st:v.st,open:open||!phone.matches};
 // role tags: while a figure acts, and on every still
 const n=performance.now();if(n-rAt>400){rAt=n;rects=['crew','clock','bar','feed','ways','stills'].map(id=>el(id).getBoundingClientRect()).filter(q=>q.width)}
 const TP=[];for(let i=0;i<3;i++){const p=POS[i],show=!!p&&p.act&&p.x>30&&p.x<innerWidth-30&&p.y>24&&!rects.some(q=>p.x>q.left-34&&p.x<q.right+34&&p.y>q.top-4&&p.y<q.bottom+22);hide('tg'+i,!show);
  if(show){const x=Math.round(p.x);let y=Math.round(p.y-3);while(TP.some(q=>Math.abs(q[0]-x)<58&&Math.abs(q[1]-y)<17))y-=18;TP.push([x,y]);set('t'+i,'translate('+x+'px,'+y+'px) translate(-50%,-100%)',z=>{el('tg'+i).style.transform=z})}}}
return{draw,hud,off:OFF}})();
// ================= clock, crew, paper, controls, main loop =================
const $=id=>document.getElementById(id);
let playing=false,dirty=true;
const RM=QS.get('rm')==='1'||(QS.get('rm')!=='0'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
const FREEZE=QS.get('freeze')==='1';if(FREEZE)document.documentElement.classList.add('frz');if(RM)document.documentElement.classList.add('rm');
const AT=DATA.handle;
$('crewH').textContent=ISL?'@'+AT+' · from public GitHub activity, not a member':"Caldera's crew for @"+AT.replace(/-/g,'-\u2060');if(ISL)$('crew').classList.add('land');
cv.setAttribute('aria-label','@'+AT+"'s city block in pixel art: "+(BT?'built by day, defended at night. ':'built by day. ')+'Time-lapse of real events.');
const STILLS=BT?[{t:20,l:'Build day'},{t:33.6,l:'Sunset hand-over'},{t:42.6,l:'Battle night'},...(BIG?[{t:T_HIT+.45,l:'Big hit'}]:[]),{t:67,l:'Dawn repair'}]:LIVE?[{t:TN*.5,l:'Build day'},{t:TN+4,l:'Build day'}]:[{t:20,l:'Build day'},{t:33.6,l:'Sunset hand-over'}],S0=BT?2:LIVE?1:0;
let tNow=clamp(QS.get('t')?parseFloat(QS.get('t'))||0:BT?31.2:0,0,T-.01),drag=false,stillI=0;playing=!RM&&!FREEZE;
if(RM&&!QS.get('t'))tNow=STILLS[S0].t;
const HS={};let last=performance.now();
function setTxt(id,s){if(HS[id]!==s){HS[id]=s;$(id).textContent=s}}
function hud(t){const h=hOf(t),build=h<12||ISL||(LIVE&&t<LEN),slow=t>=T_BIG+.3&&t<55.5;
 if(HS.ph!==build){HS.ph=build;document.body.dataset.ph=build?'build':'battle'}
 const am=BT&&h>=24;setTxt('phT',build?'Build day':am?'Morning':'Battle night');setTxt('tm',clockStr(h));setTxt('tag',slow?'slow motion':'time-lapse');
 setTxt('dt',dateStr(h<16?0:1));setTxt('nx',am?'08:00 PT: the next build day starts':ISL?(build?'Build day ends 20:00 PT':'Next: build starts 08:00 PT'):CR&&CR.off?'Battles are off for this city':build?'Next: battle starts 20:00 PT':'Next: build starts 08:00 PT');
 if(CR)CR.hud(t);else{const cr=build?CREW.day:CREW.night;for(let i=0;i<3;i++)setTxt('cr'+i,cr[i])}
 // captions: the real events, as they pass
 let i=-1;for(let k=0;k<CAPS.length&&CAPS[k].t<=t;k++)i=k;
 const c0=i>=0&&t<CAPS[i].t+CAPS[i].d+1.2?CAPS[i].s:'',c1=i>0&&c0&&t<CAPS[i-1].t+CAPS[i-1].d+3?CAPS[i-1].s:'';setTxt('cap0',c0);setTxt('cap1',c1);
 const tl=BT&&t>=35.4&&t<64;if(HS.tl!==tl){HS.tl=tl;$('tally').hidden=!tl}
 if(tl)setTxt('tally','Launches '+OUT.filter(s=>s.t<=t).length+'/'+OUT.length+' · Incoming '+(HELD?INC.filter(s=>s.held&&s.t<=t).length+'/'+INC.length+' held by the shield':INC.filter(s=>s.t<=t).length+'/'+INC.length));
 // the paper at each hand-over
 const pp=!LIVE&&t>=31.3&&t<35.6?PAPER_EVE:BT&&t>=T_AM&&t<71.5?PAPER_MORN:null,pk=pp?pp.head:'';
 if(HS.pp!==pk){HS.pp=pk;const el=$('paper');if(pp){$('ppH').textContent=pp.head;$('ppD').textContent=pp.date;$('ppL').innerHTML='';for(const l of pp.lines){const li=document.createElement('li');li.textContent=l;$('ppL').appendChild(li)}
   $('ppF').textContent='@'+AT+' · real events only · the film is a time-lapse';el.hidden=false;void el.offsetWidth;el.classList.add('on')}else{el.classList.remove('on');setTimeout(()=>{if(!HS.pp)el.hidden=true},500)}}
 // scrubber
 const p=t/T*100;$('fill').style.width=p+'%';$('knob').style.left=p+'%';const sc=$('scrub');sc.setAttribute('aria-valuenow',t.toFixed(1));sc.setAttribute('aria-valuetext',clockStr(h)+' PT, '+(build?'build day':'battle night'))}
// ticks
{const tk=$('ticks');for(const[h,l]of[[0,'08'],[4,'12'],[8,'16'],[12,'20'],[16,''],[20,BT?'':'04'],[24,'08']].filter(k=>k[0]<=HN)){const x=tOf(h)/T*100,i=document.createElement('i');i.style.left=x+'%';tk.appendChild(i);if(l){const s=document.createElement('span');s.textContent=l;s.style.left=clamp(x,1.5,98.5)+'%';tk.appendChild(s)}}
 $('band').hidden=!BT;$('scrub').setAttribute('aria-valuemax',T);$('band').style.left=(31/T*100)+'%';$('band').style.width=((T-31)/T*100)+'%'}
function go(t,play){tNow=clamp(t,0,T-.01);dirty=true;if(play!==undefined&&!RM&&!FREEZE)setPlay(play)}
function setPlay(p){playing=p;$('bPlay').setAttribute('aria-label',p?'Pause':'Play');$('bPlayI').setAttribute('d',p?'M4 3h3v10H4zM9 3h3v10H9z':'M4 2.5v11l9-5.5z');last=performance.now()}
const LK=DATA.links||{};$('bBuild').textContent=DATA.buildLabel||"Today's build";$('bBattle').textContent=DATA.battleLabel||"Last night's battle";$('bBattle').hidden=!BT&&!LK.battle;$(BT?'bBattle':'bBuild').classList.add('on');$(BT?'bBattle':'bBuild').setAttribute('aria-current','page');
$('bBuild').onclick=()=>BT&&LK.build?location.assign(LK.build):RM?still(0):go(0,true);
$('bBattle').onclick=()=>!BT?location.assign(LK.battle):RM?still(2):go(31.2,true);
$('bPlay').onclick=()=>{if(!RM)setPlay(!playing)};
{const sc=$('scrub');let was=false;const at=e=>{const r=$('trk').getBoundingClientRect();go((e.clientX-r.left)/r.width*T)};
 sc.addEventListener('pointerdown',e=>{sc.setPointerCapture(e.pointerId);drag=true;was=playing;at(e)});
 sc.addEventListener('pointermove',e=>{if(drag)at(e)});
 const up=()=>{if(drag){drag=false;last=performance.now()}};sc.addEventListener('pointerup',up);sc.addEventListener('pointercancel',up);
 sc.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:6,PageDown:-6}[e.key];if(d){go((tNow+d+T)%T);e.preventDefault()}else if(e.key==='Home'){go(0);e.preventDefault()}else if(e.key==='End'){go(T-.5);e.preventDefault()}})}
// reduced motion: still frames tell the same story
function still(i){stillI=(i+STILLS.length)%STILLS.length;const s=STILLS[stillI];setTxt('sLab','Still '+(stillI+1)+' of '+STILLS.length+' · '+s.l);go(s.t)}
if(RM){$('stills').hidden=false;$('bPlay').hidden=true;$('sPrev').onclick=()=>still(stillI-1);$('sNext').onclick=()=>still(stillI+1);if(!QS.get('t'))still(S0);else setTxt('sLab','Still frame')}
if(FREEZE)setPlay(false);
// loop
let fN=0,fAcc=0,slowN=0,idleAt=0;
const PERF={first:0,fps:0,ms:0,lite:()=>lite,buf:()=>[Wb,Hb]};window.PERF=PERF;
function tick(now){requestAnimationFrame(tick);if(document.hidden)return;const dt=Math.min(.1,(now-last)/1000);last=now;
 if(playing&&!drag){tNow=(tNow+dt)%T;dirty=true}
 if(CR&&!playing&&!RM&&!FREEZE&&now-idleAt>110){idleAt=now;dirty=true}
 if(!dirty)return;dirty=false;const a=performance.now();frame(tNow);hud(tNow);const ms=performance.now()-a;
 if(!PERF.first)PERF.first=Math.round(performance.now());
 if(playing){fN++;fAcc+=dt;if(fAcc>=1){PERF.fps=Math.round(fN/fAcc);PERF.ms=+ms.toFixed(1);
   if(!lite&&QS.get('lite')!=='0'&&PERF.fps<28&&performance.now()>2500){if(++slowN>=2){lite=true;resize()}}else slowN=0;fN=0;fAcc=0}}}
document.addEventListener('visibilitychange',()=>{last=performance.now()});
if(!lite&&QS.get('lite')!=='0'&&((navigator.deviceMemory||8)<4||(navigator.hardwareConcurrency||8)<4))lite=true;
addEventListener('resize',()=>{resize();dirty=true});
window.seek=t=>{setPlay(false);tNow=clamp(t,0,T-.01);frame(tNow);hud(tNow);if(!HS.pp)$('paper').hidden=true;return tNow};
window.bench=(n=120)=>{const a=performance.now();for(let i=0;i<n;i++)frame(i/n*T);return+((performance.now()-a)/n).toFixed(2)};
resize();frame(tNow);hud(tNow);PERF.first=Math.round(performance.now());requestAnimationFrame(tick);
}
