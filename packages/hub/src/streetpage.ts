/**
 * The street view's page (street.ts): the approved design's markup and CSS (design/day-night, NOTES.md), one city's data inline, and
 * the scene script (streetscene.ts) as its own cached file, which only this page loads.
 */
import { streetScene } from "./streetscene";
import { oldBuildings } from "./oldcity";
import type { StreetData } from "./street";
import { ogTags } from "./cards";

const esc = (s: string) => s.replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]!));
const safeJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const CSS = String.raw`:root{--ink:#f4efe6;--dim:#c3c8d4;--panel:rgba(10,14,24,.8);--line:rgba(244,239,230,.14);--acc:#ffb057;--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;--sans:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--serif:"Iowan Old Style",Georgia,"Times New Roman",serif}
body[data-ph=battle]{--acc:#8fd3ff}
*{box-sizing:border-box;margin:0}
html,body{height:100%;background:#0a0e18;color:var(--ink);font:14px/1.4 var(--sans);overflow:hidden;-webkit-text-size-adjust:100%}
#c{position:fixed;inset:0;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges;display:block}
#hud{position:fixed;inset:0;pointer-events:none;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
#hud>*{position:absolute;pointer-events:auto}
#clock,#crew,#bar,#stills,#tally,#feed p:not(:empty){background:var(--panel);border:1px solid var(--line);border-radius:12px}
#clock{left:16px;top:16px;padding:12px 16px 12px;min-width:212px}
#clock .row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ph{display:inline-flex;align-items:center;gap:8px;font-size:15px;color:var(--acc)}
.ph b{font-weight:600}
.dot{width:8px;height:8px;border-radius:50%;background:var(--acc)}
.tag{font:12px var(--mono);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:2px 6px}
.time{font:500 48px/1 var(--mono);font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin:8px 0 6px}
.time small{font:500 14px var(--mono);color:var(--dim);margin-left:6px;letter-spacing:0}
.meta{display:flex;flex-direction:column;gap:2px;font-size:13px;color:var(--dim)}
#nx{color:var(--ink)}
#crew{right:16px;top:16px;padding:10px 14px 12px;max-width:300px}
#crew h2{font-size:12px;font-weight:500;color:var(--dim);margin-bottom:6px}
#crew ul{list-style:none;padding:0;display:grid;gap:4px}
#crew li{display:grid;grid-template-columns:16px 58px 1fr;gap:8px;align-items:center;font-size:13px}
#crew svg{width:16px;height:16px;fill:none;stroke:var(--acc);stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round}
#crew b{font-weight:600}
#crew span{color:var(--dim)}
#feed{left:16px;bottom:84px;display:flex;flex-direction:column;gap:6px;align-items:flex-start;max-width:min(560px,calc(100% - 32px));pointer-events:none}
#feed p{padding:7px 12px;font:13px/1.35 var(--mono);border-radius:8px}
#cap0{color:var(--ink);border-left:3px solid var(--acc)!important}
#cap1{color:var(--dim);opacity:.85}
#tally{padding:5px 10px;font:12px var(--mono);color:var(--acc);border-radius:8px}
#bar{left:50%;bottom:16px;transform:translateX(-50%);width:min(900px,calc(100% - 32px));display:grid;grid-template-columns:auto 44px 1fr auto;gap:8px;align-items:center;padding:6px}
button{font:500 14px var(--sans);color:var(--ink);background:rgba(244,239,230,.08);border:1px solid var(--line);border-radius:8px;min-height:44px;min-width:44px;padding:0 14px;cursor:pointer;transition:background .15s,border-color .15s}
button:hover{background:rgba(244,239,230,.16)}
button:focus-visible,#scrub:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
button.on{border-color:var(--acc);color:var(--acc)}
#bPlay{padding:0;display:grid;place-items:center}
#bPlay svg{width:16px;height:16px;fill:var(--ink)}
#scrub{height:44px;position:relative;cursor:pointer;touch-action:none;margin:0 6px;border-radius:8px}
#trk{position:absolute;left:0;right:0;top:14px;height:4px;border-radius:2px;background:rgba(255,176,87,.38)}
#band{position:absolute;top:0;height:4px;background:rgba(143,211,255,.42)}
#fill{position:absolute;left:0;top:0;height:4px;border-radius:2px;background:var(--ink)}
#knob{position:absolute;top:-5px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 3px rgba(10,14,24,.8)}
#ticks{position:absolute;left:0;right:0;top:22px;height:20px}
#ticks i{position:absolute;top:0;width:1px;height:5px;background:var(--dim)}
#ticks span{position:absolute;top:6px;transform:translateX(-50%);font:11px var(--mono);color:var(--dim)}
#paper{left:50%;top:46%;transform:translate(-50%,-50%) rotate(-1.2deg);width:min(430px,calc(100% - 40px));background:#f3ecdc;color:#1b1a17;border-radius:3px;padding:18px 22px 14px;font-family:var(--serif);box-shadow:0 18px 50px rgba(0,0,0,.5);opacity:0;transition:opacity .45s,transform .45s cubic-bezier(.2,.9,.3,1)}
#paper.on{opacity:1}
.frz #paper{transition:none}
#paper:not(.on){transform:translate(-50%,-42%) rotate(-3deg)}
#paper header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #1b1a17;padding-bottom:6px;margin-bottom:10px}
#paper header b{font-size:24px;font-weight:700;letter-spacing:-.01em}
#paper header span{font:12px var(--mono);color:#4a463d}
#paper ol{list-style:none;padding:0;display:grid;gap:8px;font-size:16px;line-height:1.4}
#paper li{padding-left:14px;position:relative}
#paper li:before{content:"";position:absolute;left:0;top:.55em;width:6px;height:6px;background:#1b1a17}
#paper footer{margin-top:12px;padding-top:6px;border-top:1px solid #b9b09a;font:11px var(--mono);color:#4a463d}
#stills{left:50%;top:14px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:4px 6px;font-size:13px}
[hidden]{display:none!important}
@media (max-width:700px){
 #clock{left:10px;top:10px;right:10px;padding:8px 12px;display:grid;grid-template-columns:auto 1fr;grid-template-areas:"t r" "t m";column-gap:14px;align-items:center;min-width:0}
 #clock .row{grid-area:r}
 .time{grid-area:t;font-size:38px;margin:0}
 .time small{font-size:12px;margin-left:4px}
 .meta{grid-area:m;font-size:12px}
 #clock .row{white-space:nowrap;gap:6px}#phT{font-size:13px}#tag{font-size:10px;padding:1px 5px}
 #crew{left:10px;right:10px;top:92px;max-width:none;padding:6px 12px 8px}
 #crew h2{font-size:11px;margin-bottom:3px}
 #crew ul{grid-template-columns:repeat(3,1fr);gap:8px}
 #crew li{grid-template-columns:14px 1fr;gap:2px 5px;font-size:12px;align-items:start}
 #crew li span{grid-column:1/3;font-size:11px;line-height:1.25}
 #crew svg{width:14px;height:14px;margin-top:1px}
 #bar{bottom:10px;width:calc(100% - 20px);grid-template-columns:44px 1fr 1fr;grid-template-areas:"s s s" "p a b";gap:4px 6px;padding:6px 8px 8px}
 #scrub{grid-area:s;margin:0 8px}
 #bPlay{grid-area:p}#bBuild{grid-area:a}#bBattle{grid-area:b}
 button{padding:0 8px;font-size:13px}
 #feed{left:10px;bottom:124px;max-width:calc(100% - 20px)}
 #feed p{font-size:11.5px;padding:6px 9px}
 #stills{top:150px}
 #paper{top:44%;padding:14px 16px 12px}
 #paper header b{font-size:20px}
 #paper ol{font-size:14.5px}
}
@media (max-width:700px) and (max-height:700px){#crew:not(.land) h2{display:none}#feed{bottom:118px}}
@media (prefers-reduced-motion:reduce){#paper,button{transition:none}}

#cap0:empty,#cap1:empty{display:none}
/* a public land has no crew: only its label */
#crew.land ul{display:none}#crew.land h2{margin:0;font-size:13px;color:var(--ink)}
/* stills have no play button; a land has no battle button */
@media (min-width:701px){.rm #bar{grid-template-columns:auto 1fr auto}}
@media (max-width:700px){.rm #bar{grid-template-areas:"s s s" "a a b";grid-template-columns:1fr 0 1fr}#bar:has(#bBattle[hidden]){grid-template-areas:"s s s" "p a a"}.rm #bar:has(#bBattle[hidden]){grid-template-areas:"s s s" "a a a"}}
/* the way back */
#ways{left:16px;top:172px;display:flex;gap:8px}
#ways a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:12px;background:var(--panel);border:1px solid var(--line);color:var(--ink);font:500 14px var(--sans);text-decoration:none;white-space:nowrap}
#ways a:hover{border-color:var(--acc)}#ways a:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
@media (max-width:700px){#ways{left:10px;top:92px;gap:6px}#ways a{font-size:13px;padding:0 12px}#crew{top:142px}#stills{top:auto;bottom:124px;white-space:nowrap}.rm #feed{bottom:184px}
 #ways:has(#pickl){flex-wrap:wrap;right:10px}#hud:has(#pickl) #crew{top:192px}}
@media (min-width:701px) and (max-width:900px){#ways:has(#pickl){flex-wrap:wrap;max-width:calc(100% - 372px)}}
`;
const HUD = String.raw`  <section id="clock" aria-label="City clock">
    <div class="row">
      <span id="ph" class="ph"><i class="dot"></i><b id="phT">Build day</b></span>
      <span id="tag" class="tag">time-lapse</span>
    </div>
    <div class="time"><span id="tm">08:00</span><small>PT</small></div>
    <div class="meta"><span id="dt"></span><span id="nx"></span></div>
  </section>
  <section id="crew" aria-label="Crew">
    <h2 id="crewH">Caldera's crew</h2>
    <ul>
      <li><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14V6l4-3v11M6 14V8h8v6M1 14h14M9 10h1M12 10h1M9 12h1M12 12h1M4 7v1M4 10v1"/></svg><b>Mayor</b><span id="cr0"></span></li>
      <li><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 13.5 4v4c0 3.2-2.3 5.4-5.5 6.5C4.8 13.400 2.5 11.2 2.500 8V4z"/></svg><b>General</b><span id="cr1"></span></li>
      <li><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="4.500" cy="10" r="3"/><circle cx="11.500" cy="10" r="3"/><path d="M4.500 7 6 3h1M11.500 7 10 3H9M7.500 10h1"/></svg><b>Scout</b><span id="cr2"></span></li>
    </ul>
  </section>
  <section id="paper" aria-live="polite" hidden>
    <header><b id="ppH"></b><span id="ppD"></span></header>
    <ol id="ppL"></ol>
    <footer id="ppF"></footer>
  </section>
  <section id="feed">
    <div id="tally" hidden></div>
    <p id="cap0" aria-live="polite"></p>
    <p id="cap1" aria-hidden="true"></p>
  </section>
  <nav id="bar" aria-label="Film controls">
    <button id="bBuild" type="button">Today's build</button>
    <button id="bPlay" type="button" aria-label="Pause"><svg viewBox="0 0 16 16" aria-hidden="true"><path id="bPlayI" d="M4 3h3v10H4zM9 3h3v10H9z"/></svg></button>
    <div id="scrub" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="0" aria-valuemax="72" aria-valuenow="0">
      <div id="trk"><i id="band"></i><i id="fill"></i><i id="knob"></i></div>
      <div id="ticks" aria-hidden="true"></div>
    </div>
    <button id="bBattle" type="button">Last night's battle</button>
  </nav>
  <nav id="stills" aria-label="Still frames" hidden>
    <button id="sPrev" type="button" aria-label="Previous still">&#8249;</button>
    <span id="sLab"></span>
    <button id="sNext" type="button" aria-label="Next still">&#8250;</button>
  </nav>`;

/** The crew's panel (crew.ts, design/crews): for a member's city when the crews are on. Every other page keeps HUD and CSS as they are. */
const CREW_CSS = String.raw`:root{--btn:rgba(244,239,230,.08);--btnh:rgba(244,239,230,.16);--panel2:#0a0e18}
html[data-theme=light]{--ink:#1b1a17;--dim:#4f5665;--panel:rgba(250,247,240,.93);--line:rgba(27,26,23,.18);--acc:#8a4a00;--btn:rgba(27,26,23,.06);--btnh:rgba(27,26,23,.12);--panel2:#faf7f0}
html[data-theme=light] body[data-ph=battle]{--acc:#0b5c8f}
html[data-theme=light] #knob{box-shadow:0 0 0 3px rgba(250,247,240,.9)}
html[data-theme=light] #trk{background:rgba(138,74,0,.4)}html[data-theme=light] #band{background:rgba(11,92,143,.45)}
button{background:var(--btn)}button:hover{background:var(--btnh)}
[hidden]{display:none!important}
#crew{width:324px;max-width:none;padding:12px 14px 6px}
#crew header{display:flex;align-items:center;justify-content:space-between;gap:8px}
#crew h2{margin:0;font-size:12px;color:var(--dim)}
#crew span{color:inherit}
#plan{margin:8px 0 10px;padding-left:10px;border-left:3px solid var(--acc)}
#plK{font:12px var(--mono);color:var(--acc)!important}
#plL,#plW,#cast li>span{overflow-wrap:anywhere}
#plL{font-size:17px;line-height:1.25;font-weight:600;margin:2px 0 3px;text-wrap:balance}
#plW{font-size:12.5px;line-height:1.4;color:var(--dim)}
#crew #cast{gap:6px}
#crew #cast li{grid-template-columns:28px 1fr;gap:0 10px;align-items:center;font-size:13px;min-height:40px}
#cast canvas{width:28px;height:40px;grid-row:1/3;image-rendering:pixelated;image-rendering:crisp-edges}
#cast b{align-self:end;display:flex;align-items:center;gap:8px}
#cast li>span{align-self:start;color:var(--dim)!important;font-size:12.5px;line-height:1.3}
#cast li.off b,#cast li.off>span{opacity:.6}
#cast em{font:normal 11px var(--mono);color:var(--acc);display:inline-flex;align-items:center;gap:3px}
#cast em svg{width:8px;height:8px;stroke:var(--acc);stroke-width:1.2;fill:var(--acc)}
#crewF{margin-top:10px;border-top:1px solid var(--line);padding-top:8px;display:grid;gap:4px;font-size:12.5px}
#crewF>div{display:grid;grid-template-columns:38px 1fr;gap:10px;align-items:baseline}
#crewF dt{color:var(--dim);font-size:12px}
#crewF dd{display:flex;flex-wrap:wrap;gap:0 6px;align-items:baseline}
#crewF b{font-weight:600}
#rvS{font:600 13px var(--mono);font-variant-numeric:tabular-nums;color:var(--ink)!important}
#crewF small{font-size:11.5px;color:var(--dim);flex-basis:100%}
#crewT{display:none}
#crewL{display:flex;justify-content:flex-end;margin-top:4px}
#crewL a{display:inline-flex;align-items:center;min-height:44px;font-size:13px;color:var(--ink);text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--dim)}
#crewL a:hover{text-decoration-color:var(--ink)}#crewL a:focus-visible,#crewT:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.ftag{background:var(--panel);border:1px solid var(--line);font:11px var(--mono);padding:1px 6px;border-radius:6px;transform:translate(-50%,-100%);pointer-events:none!important;white-space:nowrap;left:0;top:0}
/* phone: one line (who leads, and the open question); a tap opens the panel */
@media (max-width:700px){
 #crew{left:10px;right:10px;width:auto;padding:0 12px;top:142px}
 #crew.open{padding-bottom:2px;background:var(--panel2);z-index:3}
 #crewT{display:grid;grid-template-columns:1fr 12px;align-items:center;gap:0 10px;width:100%;min-height:52px;padding:5px 0;background:none;border:0;text-align:left;color:var(--ink);font:13px/1.3 var(--sans)}
 #crewT:hover{background:none}
 #crewT1{font:11px var(--mono);color:var(--acc)!important;grid-row:1}#crewT2{grid-row:2;grid-column:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 #crewT svg{grid-column:2;grid-row:1/3;width:12px;height:12px;stroke:var(--dim);stroke-width:1.5;fill:none;stroke-linecap:round;stroke-linejoin:round}
 #crew.open #crewT svg{transform:rotate(180deg)}#crew.open #crewT1{grid-row:1/3}
 #crew:not(.open) #crewB,#crew.open #crewT2,body.crewo #paper{display:none}
 #crew.open #crewH{display:block}
 #crew #cast{grid-template-columns:repeat(3,1fr);gap:6px}
 #crew #cast li{grid-template:auto 1fr/21px 1fr;gap:0 6px;font-size:12px;align-items:start;min-height:30px}
 #cast canvas{width:21px;height:30px}
 #cast b{align-self:start;gap:4px;white-space:nowrap}
 #cast li>span{grid-column:2;grid-row:2;font-size:11.5px;line-height:1.25}
 #plan{margin:2px 0 8px;padding-left:8px}#plK{font-size:11px}#plL{font-size:16px}
 #crewF small{flex-basis:auto}
}
`;
const CREW_HUD = `  <div id="tg0" class="ftag" aria-hidden="true" hidden>Mayor</div><div id="tg1" class="ftag" aria-hidden="true" hidden>General</div><div id="tg2" class="ftag" aria-hidden="true" hidden>Scout</div>
  <section id="crew" aria-label="Crew">
    <button id="crewT" type="button" aria-expanded="false" aria-controls="crewB"><span id="crewT1"></span><span id="crewT2"></span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg></button>
    <div id="crewB">
    <header><h2 id="crewH"></h2></header>
    <div id="plan" aria-live="polite"><span id="plK"></span><p id="plL"></p><p id="plW"></p></div>
    <ul id="cast">
      <li id="li0"><canvas id="pc0" width="56" height="80" aria-hidden="true"></canvas><b>Mayor<em id="ld0" hidden><svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1 0v8M1 .5h6l-2 2 2 2H1"/></svg>leads</em></b><span id="cr0"></span></li>
      <li id="li1"><canvas id="pc1" width="56" height="80" aria-hidden="true"></canvas><b>General<em id="ld1" hidden><svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1 0v8M1 .5h6l-2 2 2 2H1"/></svg>leads</em></b><span id="cr1"></span></li>
      <li id="li2"><canvas id="pc2" width="56" height="80" aria-hidden="true"></canvas><b>Scout<em id="ld2" hidden><svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1 0v8M1 .5h6l-2 2 2 2H1"/></svg>leads</em></b><span id="cr2"></span></li>
    </ul>
    <dl id="crewF">
      <div id="rv" hidden><dt>Rival</dt><dd><b id="rvA"></b><span id="rvS"></span><b id="rvB"></b><small id="rvT"></small></dd></div>
      <div id="ti" hidden><dt>Title</dt><dd><b id="tiN"></b><small id="tiW"></small></dd></div>
    </dl>
    <nav id="crewL" aria-label="Crew links"><a id="lCmd" href="/world?view=battle">Take command</a></nav>
    </div>
  </section>
`;
const crewHud = (off: boolean) => {
  const a = HUD.indexOf('  <section id="crew"'), b = HUD.indexOf('  <section id="paper"');
  return HUD.slice(0, a) + (off ? CREW_HUD.replace("Take command", "Turn battles on") : CREW_HUD) + HUD.slice(b);
};
/** light or dark as the reader's device says; ?theme= for our own pictures */
const THEME_JS = "(function(){var q=/[?&]theme=(light|dark)/.exec(location.search);document.documentElement.dataset.theme=q?q[1]:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'})();";

/** street_view, street_watch20, street_watch60: visible time only, one of each a page view (the same clock as WATCH_JS in worldwatch.ts).
 *  With a crew: panel seen, plan read (on a phone the plan is behind a tap), its link, and 60 seconds with the plan seen.
 *  Our own picture runs (t, freeze, lite, rm in the address) send nothing. */
export const STREET_WATCH_JS = `(function(){if(/[?&](t|freeze|lite|rm)=/.test(location.search))return;var d=document,sum=0,last=0,iv,sent={};
function ev(e){if(sent[e])return;sent[e]=1;try{fetch('/v1/gate/ev',{method:'POST',headers:{'content-type':'text/plain'},body:'street_'+e,keepalive:true}).catch(function(){})}catch(x){}}
function crew(){var c=window.CREWNOW;if(!c)return;ev('crew_panel_seen');if(c.open){ev('crew_plan_seen');ev('crew_plan_seen_'+c.st)}}
if(window.STREET&&window.STREET.crew)d.getElementById('lCmd').addEventListener('click',function(){ev('crew_take_command_tap')});
function step(){var n=performance.now();if(last)sum+=Math.min(n-last,3000);last=d.visibilityState==='visible'?n:0;if(last){ev('view');crew()}if(sum>=20000)ev('watch20');if(sum>=60000){ev('watch60');if(sent.crew_plan_seen)ev('crew_watch60');clearInterval(iv);d.removeEventListener('visibilitychange',step)}}
iv=setInterval(step,1000);d.addEventListener('visibilitychange',step);step()})();`;

let js = "";
export const streetScript = () => js ||= `(${streetScene.toString()})(window.STREET,${oldBuildings.toString()});`;

export function streetPage(d: StreetData, o: { city: string; js: string; hub: string; pick?: boolean }): string {
  const t = `@${d.handle}: ${d.v === "battle" ? d.battleLabel.replace(/^L/, "l") : "the build day"} on Caldera`;
  // link preview (cal-growth-street-link-v1): this city's own card, as on its city page. A public GitHub city is never called a member.
  const og = ogTags({ url: `${o.hub}/street/${d.land ? "" : "@"}${d.handle}`, image: `${o.hub}${d.land ? `/gh/${d.handle}` : `/@${d.handle}`}/card.png`, title: t,
    description: d.land ? "A city drawn from public GitHub activity. Built by day, defended at night." : "A city that grows with real work. Built by day, defended at night." });
  return `<!doctype html><html lang="en"${d.crew ? ' data-theme="dark"' : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="dark">
<title>${esc(t)}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="preload" as="script" href="${esc(o.js)}">${og}
<style>${CSS}${d.crew ? CREW_CSS : ""}</style>${d.crew ? `<script>${THEME_JS}</script>` : ""}</head><body data-ph="${d.v === "battle" ? "battle" : "build"}">
<canvas id="c" role="img" aria-label="A pixel city block, built by day and defended at night"></canvas>
<main id="hud">
${d.crew ? crewHud(!!d.crew.off) : HUD}
  <nav id="ways" aria-label="Back"><a href="/world">World map</a><a href="${esc(o.city)}">@${esc(d.handle)}'s city</a>${o.pick ? '<a id="pickl" href="/pick?ref=street">Pick the winner of a real battle</a>' : ""}</nav>
</main>
<script>window.STREET=${safeJson(d)}</script><script src="${esc(o.js)}"></script><script>${STREET_WATCH_JS}</script></body></html>`;
}

/** /world: a city's card gets a way to its street, when that city has one now (the list is asked for once a minute at most). */
export const STREET_CARD_JS = String.raw`(function(){var cd=document.getElementById('card');if(!cd||window.CALDERA_EMBED)return;var L=null,at=0,busy=false;
function list(f){if(L&&Date.now()-at<60000)return f();if(busy)return;busy=true;fetch('/v1/streets').then(function(r){return r.json()}).then(function(j){L={};(j.m||[]).forEach(function(h){L['@'+h.toLowerCase()]='@'+h});(j.l||[]).forEach(function(l){L[l.toLowerCase()]=l});at=Date.now();busy=false;f()}).catch(function(){busy=false})}
function add(){if(cd.hidden||cd.querySelector('.w-street'))return;var a=null,k='',as=cd.querySelectorAll('a[href]');for(var i=0;i<as.length&&!a;i++){var m=/\/(@[A-Za-z0-9_-]+)\/city\.html/.exec(as[i].getAttribute('href'))||/\/(?:gh|claim)\/([A-Za-z0-9-]+)\/?(?:[?#]|$)/.exec(as[i].getAttribute('href'));if(m){a=as[i];k=m[1]}}
if(!a)return;list(function(){var who=L[k.toLowerCase()];if(!who||!a.isConnected||cd.querySelector('.w-street'))return;var p=document.createElement('p'),b=document.createElement('a');p.className='w-street';p.style.margin='4px 0 0';b.style.cssText='display:inline-block;padding:8px 0';b.href='/street/'+who;b.textContent='Watch the street view →';p.appendChild(b);var n=cd.querySelector('h3,h2.uc-n');if(n)n.insertAdjacentElement('afterend',p);else(a.closest('p,.uc-btn')||a).insertAdjacentElement('beforebegin',p)})}
new MutationObserver(add).observe(cd,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});add()})();`;
