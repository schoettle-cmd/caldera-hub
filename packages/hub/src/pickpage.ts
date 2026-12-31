// @ts-nocheck
/**
 * The page of "pick the winner" (pick.ts decides what it may show). One full-screen scene and four panels: pick, film, result, share.
 * Ported from the approved design in caldera-studio/design/pick-winner; change the look only with a new design.
 * The script is one cached file for all duels; the data of the duel is in the page.
 */
import { pickScene } from "./pickscene";
import type { PickData, Side } from "./pick";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** the title and the description of the link: the question, both cities and the day. Never the result */
export const pickTitle = (d: PickData) => `Which city took less damage? @${d.a.h} vs @${d.b.h}`;
export const pickDesc = (d: PickData) => `A real battle from ${d.dateShort}. Pick one, then watch ${d.film} seconds`;

const CSS = `:root{--ink:#f4efe6;--dim:#c3c8d4;--panel:rgba(10,14,24,.8);--line:rgba(244,239,230,.14);--acc:#8fd3ff;--onacc:#0a0e18;--btn:rgba(244,239,230,.08);--btnh:rgba(244,239,230,.16);
 --mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;--sans:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--ca:#e9a820;--cb:#2e86de}
html[data-theme=light]{--ink:#1b1a17;--dim:#4f5665;--panel:rgba(250,247,240,.93);--line:rgba(27,26,23,.18);--acc:#0b5c8f;--onacc:#fff;--btn:rgba(27,26,23,.06);--btnh:rgba(27,26,23,.12)}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#0a0e18;color:var(--ink);font:15px/1.45 var(--sans);overflow:hidden;-webkit-text-size-adjust:100%}
#c{position:fixed;left:0;top:0;image-rendering:pixelated;image-rendering:crisp-edges}
#hud{position:fixed;inset:0;pointer-events:none}
#hud>*{pointer-events:auto}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
h1,h2,p{margin:0}
b{font-weight:600}
.sw{display:inline-block;width:10px;height:10px;border-radius:2px;background:var(--ca);margin-right:8px;flex:none}
[data-k=b] .sw,.sw.b{background:var(--cb)}
.btn{font:500 14px var(--sans);color:var(--ink);background:var(--btn);border:1px solid var(--line);border-radius:8px;min-height:44px;padding:0 16px;cursor:pointer;transition:background .15s}
.btn:hover{background:var(--btnh)}
.btn.pri{background:var(--acc);color:var(--onacc);border-color:transparent;font-weight:600;width:100%}
.btn.pri:hover{filter:brightness(1.08)}
button:focus-visible,a:focus-visible,select:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
/* top */
#top{position:absolute;left:16px;right:16px;top:max(12px,env(safe-area-inset-top));display:flex;align-items:center;justify-content:space-between;gap:12px;height:28px;pointer-events:none}
.wm{font:600 13px var(--mono);color:#f4efe6;text-shadow:0 1px 2px #000}
.when{font:12px var(--mono);color:#dfe4ee;background:rgba(10,14,24,.72);border:1px solid rgba(244,239,230,.14);border-radius:6px;padding:3px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* first screen */
#ask{position:absolute;left:50%;top:56px;transform:translateX(-50%);width:min(560px,calc(100% - 32px));padding:16px 20px;text-align:center}
#ask h1{font:600 24px/1.2 var(--sans);letter-spacing:-.01em}
#ask .sub{color:var(--dim);margin-top:6px;font-size:14px}
.friend{display:inline-flex;align-items:center;font:13px var(--mono);margin-bottom:8px;gap:0}
#picks{position:absolute;left:0;right:0;bottom:64px;height:0}
.pick{position:absolute;bottom:0;transform:translateX(-50%);width:220px;min-height:68px;display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:12px 14px 12px;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--ca);border-radius:12px;cursor:pointer;font:14px var(--sans);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:background .15s,transform .15s}
.pick[data-k=b]{border-top-color:var(--cb)}
.pick:hover{background:color-mix(in srgb,var(--panel) 82%,var(--ink))}
.pick:active{transform:translateX(-50%) translateY(1px)}
.pick b{display:flex;align-items:center;font:600 15px var(--mono);margin-bottom:4px;max-width:100%}
.pick .pl{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pick .fact{color:var(--dim);font:13px var(--mono);font-variant-numeric:tabular-nums}
.pick .tag{position:absolute;left:10px;top:-24px;font:11px var(--mono);background:#f4efe6;color:#0a0e18;border-radius:6px;padding:2px 6px}
html[data-theme=light] .pick .tag{background:#1b1a17;color:#f4efe6;box-shadow:0 0 0 1px #f4efe6}
#truth{position:absolute;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);bottom:max(16px,env(safe-area-inset-bottom));text-align:center;font:12px var(--mono);color:#dfe4ee;background:rgba(10,14,24,.78);border-radius:6px;padding:3px 8px}
/* alternative first screen: the cities are the buttons */
body[data-state=alt] #ask{padding:12px 16px}
body[data-state=alt] #ask .sub{display:none}
body[data-state=alt] .pick{background:transparent;border:1px dashed rgba(244,239,230,.55);border-top:1px dashed rgba(244,239,230,.55);backdrop-filter:none;-webkit-backdrop-filter:none;justify-content:flex-start;align-items:center;color:#f4efe6;padding:0}
body[data-state=alt] .pick b{background:rgba(10,14,24,.82);border-radius:6px;padding:6px 10px;margin-top:-18px;border-top:3px solid var(--ca)}
body[data-state=alt] .pick[data-k=b] b{border-top-color:var(--cb)}
body[data-state=alt] .pick .fact{display:none}
body[data-state=alt] .pick:hover{background:rgba(244,239,230,.06)}
/* film */
#film{position:absolute;left:50%;transform:translateX(-50%);bottom:max(20px,env(safe-area-inset-bottom));width:min(560px,calc(100% - 32px));padding:12px 16px}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.yp{font:13px var(--mono);color:var(--dim);display:flex;align-items:center;gap:8px}
.yp b{color:var(--ink);display:inline-flex;align-items:center}
.cnt{font:12px var(--mono);color:var(--dim);font-variant-numeric:tabular-nums}
.cap{font:14px var(--sans);margin:8px 0 10px;min-height:20px}
.bar{position:relative;height:4px;background:var(--btnh);border-radius:2px}
.bar i{position:absolute;left:0;top:0;bottom:0;background:var(--acc);border-radius:2px;width:0}
.bar s{position:absolute;top:-3px;width:2px;height:10px;background:var(--dim);border-radius:1px}
.acts{margin-top:10px}
.note{font:12px var(--mono);color:var(--dim)}
.acts .btn{margin-left:8px}
.acts .note{flex:1}
/* result */
#res{position:absolute;left:50%;transform:translateX(-50%);bottom:max(20px,env(safe-area-inset-bottom));width:min(480px,calc(100% - 32px));padding:16px 20px}
#res h2{font:600 22px/1.2 var(--sans);letter-spacing:-.01em;margin:6px 0 12px}
.dm{display:grid;grid-template-columns:minmax(0,132px) 1fr 64px;align-items:center;gap:12px;height:28px;font:13px var(--mono)}
.dm .h{display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dm .tr{height:6px;background:var(--btnh);border-radius:3px;position:relative}
.dm .tr i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:var(--dim);min-width:2px}
.dm .v{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.meta{font:12px/1.5 var(--mono);color:var(--dim)}
#why{margin:-6px 0 12px;font-size:14px;overflow-wrap:anywhere}
#rmeta{margin:8px 0 12px}
.hint{text-align:center;margin-top:8px}
.nextstep{display:flex;align-items:center;justify-content:center;min-height:44px;margin:4px -8px -8px;color:var(--ink);font:14px var(--sans);text-decoration:underline;text-decoration-color:var(--dim);text-underline-offset:3px;border-radius:8px}
.nextstep:hover{text-decoration-color:var(--ink)}
/* which blocks show */
#ask,#picks,#truth,#film,#res{display:none}
body[data-mode=first] #ask,body[data-mode=first] #picks,body[data-mode=first] #truth{display:block}
body[data-mode=film] #film{display:block}
body[data-mode=res] #res{display:block}
@media (max-width:700px){
 :root{--panel:rgba(10,14,24,.94)}html[data-theme=light]{--panel:rgba(250,247,240,.97)}
 #ask{top:48px;padding:12px 16px}
 #ask h1{font-size:21px}
 #ask .sub{font-size:13px}
 #picks{bottom:52px}
 .pick{padding:10px 12px;min-height:64px}
 .pick b{font-size:14px}
 .pick .pl{white-space:normal;overflow-wrap:anywhere;line-height:1.2}
 #truth{font-size:11px;bottom:max(12px,env(safe-area-inset-bottom))}
 #film,#res{bottom:max(12px,env(safe-area-inset-bottom));width:calc(100% - 24px)}
 #res{padding:14px 16px}
 #res h2{font-size:20px}
 .dm{grid-template-columns:minmax(0,118px) 1fr 60px;gap:8px}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
[hidden]{display:none!important}
@media (max-width:700px){.acts{flex-wrap:wrap}.acts .note{flex:1 0 100%;margin-bottom:8px}.acts .note:empty{display:none}}
.acts{justify-content:flex-end}`;

const BODY = `<canvas id="c" role="img" aria-label="Two pixel cities at night across a strip of water"></canvas>
<main id="hud">
 <header id="top">
  <span class="wm">Caldera</span>
  <span class="when" id="when"></span>
 </header>

 <section id="ask" class="panel" aria-live="polite">
  <p class="friend" id="friend" hidden><i class="sw" id="fsw"></i><span id="ftxt"></span></p>
  <h1 id="q">Which city took less damage?</h1>
  <p class="sub" id="sub"></p>
 </section>

 <div id="picks" role="group" aria-label="Pick a city">
  <button class="pick" id="pa" data-k="a"><span class="tag" hidden>Friend's pick</span><b><i class="sw"></i><span class="pl"></span></b><span class="fact f1"></span><span class="fact f2"></span></button>
  <button class="pick" id="pb" data-k="b"><span class="tag" hidden>Friend's pick</span><b><i class="sw"></i><span class="pl"></span></b><span class="fact f1"></span><span class="fact f2"></span></button>
 </div>
 <p id="truth"></p>

 <section id="film" class="panel">
  <div class="row"><span class="yp">Your pick <b id="yp1"></b></span><span class="cnt" id="cnt"></span></div>
  <p class="cap" id="cap" aria-live="polite"></p>
  <div class="bar" id="bar" aria-hidden="true"><i id="fill"></i></div>
  <div class="row acts"><span class="note" id="fnote"></span><button class="btn" id="next" hidden>Next shot</button><button class="btn" id="skip">Skip to result</button></div>
 </section>

 <section id="res" class="panel" aria-live="polite">
  <p class="yp">Your pick <b id="yp2"></b></p>
  <h2 id="rh"></h2>
  <p id="why" hidden></p>
  <div class="dm" id="dma"><span class="h"></span><span class="tr"><i></i></span><span class="v"></span></div>
  <div class="dm" id="dmb"><span class="h"></span><span class="tr"><i></i></span><span class="v"></span></div>
  <p class="meta" id="rmeta"></p>
  <button class="btn pri" id="share">Send this battle to a friend</button>
  <p class="meta hint" id="hint">Your friend sees your pick, not the result</p>
  <a class="nextstep" id="own" href="/">Make your own city from your GitHub work</a>
 </section>

</main>`;

function pickApp(DATA, pickScene) {
const $=id=>document.getElementById(id),BODY=document.body,RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const mk=(w,h)=>{const c=document.createElement("canvas");c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);const x=c.getContext("2d");x.imageSmoothingEnabled=false;return[c,x]};
const {SH,NS,SLOT,FILM,T_FIRST,T_DAWN,TOWER,drawScene,clamp}=pickScene(DATA,mk);
document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';
const WNAME={cruise:'a cruise missile',rocket:'a rocket',shell:'a shell',tactical:'a tactical missile'};
const at=k=>'@'+DATA[k].h,cut=h=>h.length>20?h.slice(0,19)+'...':h,pct=v=>v.toFixed(2)+'%';
const ev=n=>{try{fetch('/v1/gate/ev',{method:'POST',headers:{'content-type':'text/plain'},body:n,keepalive:true}).catch(()=>{})}catch(e){}};
let st='first',mode='first',pick=null,fpick=DATA.friend,T=0,playing=false,still=0,copied=false,gyT=0,fpsT=0,fpsN=0;
const cv=$('c'),R={c:cv.getContext('2d'),cv};let S=2;
const sw=k=>'<i class="sw '+k+'"></i>';
function fill(){
 $('when').textContent='Real battle of '+DATA.dateShort+'. It is over';
 const fr=$('friend');fr.hidden=!(fpick||DATA.older);
 if(fpick){$('fsw').className='sw '+fpick;$('ftxt').textContent='Your friend picked @'+cut(DATA[fpick].h)}
 else if(DATA.older){$('fsw').style.display='none';$('ftxt').textContent='No duel last night. This one is from '+DATA.dateShort}
 $('q').textContent=st==='alt'?'Tap the city that held up better':'Which city took less damage?';
 $('sub').textContent=fpick?'Do you agree? Pick one, then watch what happened':'They fired at each other that night. Pick one, then watch what happened';
 for(const k of['a','b']){const b=$('p'+k),c=DATA[k],F=c.floors?'Tower: '+c.floors+' floors':'',P=c.shield===null?'':'Shield: '+c.shield+'%';b.querySelector('.pl').textContent=(st==='alt'?'':'Pick ')+'@'+cut(c.h);b.setAttribute('aria-label','Pick '+at(k)+(F?'. '+F:'')+(P?'. '+P:'')+(fpick===k?'. Your friend\'s pick':''));
  for(const[q,v]of[['.f1',F],['.f2',P]]){const e=b.querySelector(q);e.textContent=v;e.hidden=!v}b.querySelector('.tag').hidden=fpick!==k}
 $('truth').textContent='The battle is over. Your pick does not change it';
 const yp=pick?sw(pick)+at(pick):'';$('yp1').innerHTML=yp;$('yp2').innerHTML=yp;
 // film
 const bar=$('bar');if(!bar.dataset.t){bar.dataset.t=1;for(const s of SH){const i=document.createElement('s');i.style.left=s.st/FILM*100+'%';bar.appendChild(i)}}
 $('next').hidden=st!=='stills';$('fnote').textContent=st!=='stills'?'':RM?'Motion is off. Stills only':'Showing stills';
 // result
 if(mode==='res'){const d=DATA.res,win=d.win,near=d.near,mx=Math.max(d.a,d.b)*1.15||1;
  $('rh').textContent=!win?'A tie. Both cities lost the same share':near?'Very close. '+at(win)+' took a little less damage':pick===win?'Good call. '+at(win)+' took less damage':at(win)+' took less damage';
  for(const k of['a','b']){const r=$('dm'+k);r.querySelector('.h').innerHTML=sw(k)+at(k);r.querySelector('.tr i').style.width=d[k]/mx*100+'%';r.querySelector('.v').textContent=pct(d[k])}
  $('why').textContent=DATA.why||'';$('why').hidden=!DATA.why;
  $('rmeta').textContent='Share of a tower each city lost to the other city\u2019s hits. Real battle, night of '+DATA.dateLong;
  $('share').textContent=copied?'Link copied':'Send this battle to a friend';$('hint').textContent=copied?'Paste it in a chat. Your friend sees your pick, not the result':'Your friend sees your pick, not the result'}
}
const stillT=i=>i>=NS?FILM:SH[i].tI+.45;
function setState(s){st=s;mode=s==='first'||s==='alt'?'first':s==='film'||s==='stills'?'film':'res';
 if(s==='film'){T=0;fpsT=fpsN=0;playing=true}if(s==='stills'){still=0;T=stillT(0);playing=false}if(mode==='res')T=FILM;
 BODY.dataset.state=s;BODY.dataset.mode=mode;fill();layout(true)}
function layout(snap){const vw=innerWidth,vh=innerHeight,phone=vw<=700;S=clamp(Math.floor(Math.min(vh/360,vw/190)*2)/2,1,3);
 const W=Math.ceil(vw/S),H=Math.ceil(vh/S);if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;cv.style.width=W*S+'px';cv.style.height=H*S+'px';R.c.imageSmoothingEnabled=false}
 const sep=phone?W/2:Math.min(W*.42,300);Object.assign(R,{W,H,CA:Math.round(W/2-sep/2),CB:Math.round(W/2+sep/2),RX:Math.min(58,Math.floor(sep/2)-2)});
 const pw=phone?(vw-36)/2:220;for(const[k,C]of[['a',R.CA],['b',R.CB]]){const b=$('p'+k);b.style.cssText='';b.style.width=pw+'px';b.style.left=clamp(C*S,pw/2+12,vw-pw/2-12)+'px'}
 if(st!=='alt'){const h=Math.max($('pa').offsetHeight,$('pb').offsetHeight);for(const k of['a','b'])$('p'+k).style.minHeight=h+'px'}
 const el=st==='alt'?$('truth'):mode==='first'?$('pa'):mode==='film'?$('film'):$('res'),top=el.getBoundingClientRect().top||vh*.8,tb=$('ask').getBoundingClientRect();
 const minTop=(mode==='first'?tb.bottom+8:44)/S;gyT=Math.round(Math.min(H-14,Math.max(top/S-(st==='alt'?12:18),minTop+TOWER)));if(snap||RM||!R.GY)R.GY=gyT;
 if(st==='alt')for(const k of['a','b']){const b=$('p'+k),w=R.RX*2*S-8;b.style.width=w+'px';b.style.left=(k==='a'?R.CA:R.CB)*S+'px';b.style.height=(TOWER+6)*S+'px';b.style.bottom=(vh-gyT*S-$('picks').getBoundingClientRect().top+0)*-1+'px';b.style.bottom=($('picks').getBoundingClientRect().top-gyT*S)+'px'}}
function hud(){if(mode!=='film')return;let i=SH.findIndex(s=>T<s.st+SLOT);if(i<0)i=NS-1;const s=SH[i];
 const D=DATA.shots[i],all=DATA.total>NS?NS+' of '+DATA.total+' shots':NS===1?'1 shot':NS+' shots',up=DATA.a.shield>0||DATA.b.shield>0;
 $('cnt').textContent=T<T_FIRST?all:T>=T_DAWN?'':'Shot '+(i+1)+' of '+NS+(DATA.total>NS?' ('+all+')':'');
 const cap=T<T_FIRST?'20:00 PT. Night falls'+(up?'. The shields go up':''):T>=T_DAWN?(DATA.clock?'08:00 PT. ':'')+'The smoke clears':D.clock+' PT. '+(T<s.tI?at(D.from)+' fires '+(WNAME[D.w]||'a shot'):D.hit?'A hit on '+at(s.tk):D.stop?'The shield of '+at(s.tk)+' stops it':'No damage to '+at(s.tk));
 if($('cap').textContent!==cap)$('cap').textContent=cap;
 $('fill').style.width=T/FILM*100+'%';const end=st==='stills'&&still>=NS-1;$('skip').hidden=end;if(st==='stills')$('next').textContent=end?'Show result':'Next shot'}
function finish(full){playing=false;if(full)ev('pick_watched');setState('res')}
for(const k of['a','b'])$('p'+k).onclick=()=>{pick=k;ev('pick_made');setState(RM?'stills':'film')};
$('skip').onclick=()=>finish(false);
$('next').onclick=()=>{if(still>=NS-1)return finish(true);still++;T=stillT(still);hud()};
$('share').onclick=async()=>{ev('pick_share_tap');const url=DATA.url+'?p='+pick,text='I picked '+at(pick)+'. Which city do you think took less damage?';
 try{if(navigator.share&&matchMedia('(pointer:coarse)').matches){await navigator.share({title:document.title,text,url});return}await navigator.clipboard.writeText(text+' '+url);copied=true;fill()}catch(e){if(!e||e.name!=='AbortError'){$('hint').textContent=url}}};
addEventListener('resize',()=>layout(true));
let last=0;function frame(ms){const now=RM?3.55:ms/1000,raw=(ms-last)/1000,dt=Math.min(.25,raw);last=ms;
 if(mode==='film'&&playing){T+=dt;if(fpsT<2){fpsT+=Math.min(.25,raw);fpsN++;if(fpsT>=2&&fpsN/fpsT<20)setState('stills')}if(T>=FILM){T=FILM;finish(true)}}
 R.GY+=(gyT-R.GY)*.14;if(Math.abs(gyT-R.GY)<.5)R.GY=gyT;
 hud();const g=R.GY;R.GY=Math.round(g);drawScene(R,T,mode,mode==='film'&&RM?T:now);R.GY=g;requestAnimationFrame(frame)}
// for the design pictures: hold the film at a time
window.pickSeek=t=>{T=t;playing=false};
setState(DATA.alt?'alt':'first');ev('pick_view:'+(new URLSearchParams(location.search).get('ref')||'').slice(0,20));requestAnimationFrame(frame);
}
let js: string | null = null;
export const pickScript = () => js ||= `(${pickApp.toString()})(window.PICK,${pickScene.toString()});`;

export function pickPage(d: PickData, o: { js: string; hub: string; friend: Side | null; alt: boolean }) {
  const url = `${o.hub}/pick/${d.key}`, t = esc(pickTitle(d)), s = esc(pickDesc(d)), data = JSON.stringify({ ...d, url, friend: o.friend, alt: o.alt }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<meta name="robots" content="noindex">
<title>${t}</title>
<meta name="description" content="${s}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Caldera">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${s}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(url)}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${t}">
<meta name="twitter:card" content="summary_large_image">
<style>${CSS}</style>
</head>
<body>
${BODY}
<script>window.PICK=${data}</script>
<script src="${esc(o.js)}"></script>
</body>
</html>`;
}
