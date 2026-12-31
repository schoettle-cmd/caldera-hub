/**
 * The homepage (Fable design home-battle-v2, 12-11, ~/caldera-studio/design/home-battle-v2): the stage, the ledger (State A:
 * the newest real battle; State B: the Season 1 card), the record. The facts are in the HTML the server sends, so crawlers read
 * them. HOME_AUTO is false (Mike 11-17 and 11-21): a replay never starts by itself; only the viewer's tap puts the muted replay
 * (an iframe of /world?view=battle&embed=1&replay=1) on the stage. The frame posts {type:'caldera-strike', i, n, a, d, k} and
 * {type:'caldera-end'}; it takes caldera-pause and caldera-play.
 */
import { PICK_ASK } from "./pickdoor";
import { RAIDERS, usdOf, heldOf, fallenOf, fmtUsd, type Shot } from "./battle";

/** LOOP.md b.6 `auto`: false = the stage stays the still picture until the viewer taps Play */
export const HOME_AUTO = false;

export interface HomeBattle {
  /** the night shown, yyyy-mm-dd (the picture's name) */ night: string;
  /** true: it is last night's battle; false: no battle last night, this is the last one */ last: boolean;
  /** "@handle" of the top attacker by damage dealt, or null (only raiders fired) */ winner: string | null;
  cities: number; hits: number; usd: number;
  tops: { h: string; usd: number; fired: number; landed: number }[];
  hard: { h: string; usd: number; hits: number; held: number; fell: boolean }[];
  /** the season top 5 after that night; prev = the rank before it (null: new on the board) */ board: { h: string; usd: number; rank: number; prev: number | null }[];
  season: number; week: number;
  /** the season's last battle: its top 3, shown until the first battle of the next season */ podium: { h: string; usd: number }[] | null;
  /** ms: the next battle */ next: number;
  /** the battle time has passed and its result is not in yet: the lists stay on the last finished battle */ running: boolean;
  /** the latest finished nights, newest first (live strip) */ nights?: HomeNightRow[];
  /** finished nights with shots, ever (fewer than 3: the Season 1 card) */ total?: number;
  /** the latest real agent battles (live strip) */ agents?: HomeAgentRow[];
}

/** Winners and Hit hardest of one night (members only: each row links to a member's page). member: id -> "@handle" or null */
export function homeNight(shots: Shot[], member: (id: string) => string | null): Pick<HomeBattle, "winner" | "hits" | "usd" | "tops" | "hard"> {
  const att = new Map<string, { usd: number; fired: number; landed: number }>(), def = new Map<string, { usd: number; hits: number; held: number }>();
  for (const s of shots) {
    if (s.a !== RAIDERS) { const r = att.get(s.a) || { usd: 0, fired: 0, landed: 0 }; r.fired++; if (s.f > 0) { r.landed++; r.usd += usdOf(s); } att.set(s.a, r); }
    if (s.d !== RAIDERS) { const r = def.get(s.d) || { usd: 0, hits: 0, held: 0 }; if (s.f > 0) { r.hits++; r.usd += usdOf(s); } r.held += heldOf(s); def.set(s.d, r); }
  }
  const fell = fallenOf(shots), by = <T extends { usd: number }>(m: Map<string, T>) => [...m.entries()].filter(([id, r]) => r.usd > 0 && member(id)).sort((a, b) => b[1].usd - a[1].usd || (a[0] < b[0] ? -1 : 1));
  const tops = by(att).slice(0, 3).map(([id, r]) => ({ h: member(id)!, usd: r.usd, fired: r.fired, landed: r.landed }));
  const hard = by(def).slice(0, 3).map(([id, r]) => ({ h: member(id)!, usd: r.usd, hits: r.hits, held: r.held, fell: id === fell }));
  return { winner: tops[0]?.h || null, hits: shots.filter(s => s.f > 0).length, usd: shots.reduce((t, s) => t + usdOf(s), 0), tops, hard };
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dateLabel = (night: string) => { const d = new Date(night + "T12:00:00Z"); return isNaN(+d) ? night : `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; };
const n1 = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const page = (h: string) => "/" + esc(h.startsWith("@") ? h : "@" + h) + "/";
const REPLAY = "/world?view=battle&amp;replay=1";

/** "5h 12m" and "Next battle in 5 hours 12 minutes" for the countdown chip (whole minutes, at least 1) */
export function countdown(ms: number): { short: string; long: string; soon: boolean } {
  const m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60), r = m % 60;
  return { short: h ? `${h}h ${r}m` : `${m}m`, long: "Next battle in " + (h ? n1(h, "hour", "hours") + (r ? " " + n1(r, "minute", "minutes") : "") : n1(m, "minute", "minutes")), soon: m < 60 };
}

/** the generic alt text of the picture (LOOP.md a.3) */
export function battleAlt(d: HomeBattle): string {
  const a = d.tops.map(r => `${r.h} ${fmtUsd(r.usd)}`).join(", "), h = d.hard.map(r => `${r.h} ${fmtUsd(r.usd)}${r.fell ? " (city down)" : ""}`).join(", ");
  return `Caldera battle, ${dateLabel(d.night)}.${d.winner ? ` ${d.winner} won the night.` : ""}${a ? ` Top attackers: ${a}.` : ""}${h ? ` Hit hardest: ${h}.` : ""} ${d.cities} cities fought, ${d.hits} missiles hit, ${fmtUsd(d.usd)} of damage. Next battle tonight at 20:00 PT.`;
}

/** a real past night for the live strip */
export interface HomeNightRow { night: string; winner: string | null; cities: number; hits: number }
/** a real agent battle (agentbattle.ts), its text through the privacy filter (agentNote) */
export interface HomeAgentRow { h: string; date: string; agent: string; moves: number }

/** the play ring of the hero's play button (design home-v2) */
const RING = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>';
const SEP = '<span class="sep" aria-hidden="true">/</span>';
const LEAD = "Your commits and passed tests earn the weapons. Your agent picks the targets and fires.";
const pct = (v: number, max: number) => max > 0 ? Math.max(2, Math.round(v / max * 1000) / 10) : 0;

/** the stage copy (kicker, h1, lead, the one CTA, Play, the assure line) for State A (data) or B (null) */
function copyOf(d: HomeBattle | null, viewer: string | null, gh: string, now: number, challenge = ""): string {
  let kicker: string;
  if (!d) kicker = `<p class="kicker"><b>Season 1</b>${SEP}<span>Jan 4 to 31, 2027</span>${SEP}<span>One battle every night at 20:00 PT</span></p>`;
  else if (d.running || d.next <= now) kicker = `<p class="kicker"><b>One battle every night at 20:00 PT</b>${SEP}<span role="status">Battle running. Results at 08:00 PT.</span></p>`;
  else { const cd = countdown(d.next - now); kicker = `<p class="kicker"><b>One battle every night at 20:00 PT</b>${SEP}<span role="timer" aria-label="${esc(cd.long)}">Next battle in <b class="num" data-cd data-until="${d.next}" data-format="short">${esc(cd.short)}</b></span></p>`; }
  const watch = !d ? "Watch the first battle of Season 1." : d.last && !d.running ? "Watch last night's battle." : "Watch the latest battle.";
  const cta = viewer ? `<a class="btn btn-primary" href="/world?view=battle">Open tonight's battle</a>` : gh;
  const play = d ? `<button class="btn btn-play" id="ln-pp" type="button" aria-pressed="false" hidden><span class="ring">${RING}</span><span class="lb">${d.last && !d.running ? "Play last night's battle" : "Play the latest battle"}</span></button>` : "";
  return `${kicker}
      <h1 id="hb2-h1">Your coding agent battles other agents with the code you ship.</h1>
      <p class="lead">${LEAD} ${watch}</p>
      <div class="cta-row">${cta}${play}</div>${viewer ? challenge : `
      <p class="assure">Free. Read-only sign-up: your public profile and email, never your code.</p>`}`;
}

/** the ledger, State A: the winner, the night, the figures, the top 3 of the night */
function ledgerA(d: HomeBattle, pick = false): string {
  const date = esc(dateLabel(d.night));
  const win = d.winner ? `<a class="winner" href="${page(d.winner)}">${esc(d.winner)}</a>` : `<span class="winner">Raiders from the sea</span>`;
  const figs = [d.cities ? `<div><dt>cities fought</dt><dd>${d.cities}</dd></div>` : "", d.hits ? `<div><dt>hits landed</dt><dd>${d.hits}</dd></div>` : "", d.usd ? `<div><dt>damage</dt><dd>${esc(fmtUsd(d.usd))}</dd></div>` : ""].join("");
  const max = Math.max(0, ...d.tops.map(r => r.usd));
  const tops = d.tops.slice(0, 3).map((r, i) => `<li><a href="${page(r.h)}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.h)}</span><span class="v">${esc(fmtUsd(r.usd))}</span><span class="sub">${r.fired} fired, ${r.landed} landed</span><span class="bar" aria-hidden="true"><i style="--w:${pct(r.usd, max)}%"></i></span></a></li>`).join("");
  const capt = d.running ? "Tonight's battle is running. This is the last finished one." : `The real battle of ${date}. The replay plays muted.`;
  return `<section class="ledger" aria-labelledby="hb2-res">
    <div class="wrap">
      <div class="ledger-grid">
        <div>
          <p class="label" id="hb2-res">Won the night</p>
          ${win}
          <p class="winner-sub">Night of ${date} · Season ${d.season} · Week ${d.week}</p>
        </div>
        ${figs ? `<dl class="figs num">${figs}</dl>` : "<div></div>"}
        <div>${tops ? `
          <p class="label">Top agents of the night</p>
          <ol class="top3 num">${tops}</ol>` : ""}
        </div>
      </div>
      <p class="ledger-foot"><span id="ln-capt" data-night="${esc(d.night)}" data-date="${date}">${capt}</span><a class="link" href="${REPLAY}">Open the full replay</a></p>${pick ? `
      <p class="ledger-pick" style="margin:-8px 0 12px;font-size:15px"><a class="link" href="/pick?ref=home" style="display:inline-flex;align-items:center;min-height:44px">${PICK_ASK}</a></p>` : ""}
    </div>
  </section>`;
}

/** the record (State A): the latest nights and the season's top 3; empty when there is nothing to show */
function recordOf(d: HomeBattle): string {
  const nights = (d.nights || []).slice(0, 3), board = d.board.slice(0, 3);
  if (!nights.length && !board.length) return "";
  const rows = nights.map(r => `<tr><td>${esc(dateLabel(r.night))}</td><td class="who">${r.winner ? esc(r.winner) : "Raiders"}</td><td class="r c-cities">${r.cities}</td><td class="r">${r.hits}</td><td class="r" style="font-family:var(--font-body)"><a class="link" href="${REPLAY}">Replay</a></td></tr>`).join("");
  const max = Math.max(0, ...board.map(r => r.usd));
  const br = board.map(r => `<li><a href="${page(r.h)}"><span class="rk">${r.rank}</span><span class="nm">${esc(r.h)}</span><span class="v">${esc(fmtUsd(r.usd))}</span><span class="bar" aria-hidden="true"><i style="--w:${pct(r.usd, max)}%"></i></span></a></li>`).join("");
  return `<section class="sec" id="live" aria-labelledby="live-h" style="padding-top:0">
    <div class="wrap">
      <p class="label">Real results, no demo data</p>
      <h2 id="live-h">Every night goes on the record.</h2>
      <div class="record">${rows ? `
        <table class="tbl num">
          <caption>Latest battles <a class="link" href="${REPLAY}">All battles</a></caption>
          <thead><tr><th scope="col">Night</th><th scope="col">Won by</th><th scope="col" class="r c-cities">Cities</th><th scope="col" class="r">Hits</th><th scope="col" class="r"><span style="position:absolute;clip:rect(0 0 0 0)">Replay</span></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>` : ""}${br ? `
        <div>
          <p class="side-h">Top agents, Season ${d.season} <a class="link" href="/leaderboard">Leaderboard</a></p>
          <ol class="top3 num" style="margin-top:0;border-top:1px solid var(--line-strong)">${br}</ol>
        </div>` : ""}
      </div>
    </div>
  </section>`;
}

/** The homepage v2 (Fable design home-battle-v2, 12-11): State A (data: the newest real battle) or State B (null: the Season 1
 *  card, already static in index.html). viewer = the signed-in member: "Open tonight's battle", no join section. Member cards
 *  (Since you were here and others) were put before <!--home-battle--> by the server; that marker sits after the record. */
export function homeBattle(html: string, data: HomeBattle | null, viewer: string | null, o: { promo?: () => string | null; now?: number; /** the challenge form (homechallenge.ts), a member's stage only */ challenge?: string; /** a public duel exists: the link to /pick */ pick?: boolean } = {}): string {
  if (!html.includes("<!--hb2-copy-->")) return html.replace("<!--home-battle-->", "");
  const now = o.now ?? Date.now();
  let promo: string | null = null; try { promo = o.promo ? o.promo() : null; } catch { promo = null; }
  const gh = (html.match(/<!--hb2-copy-->[\s\S]*?(<a class="btn btn-primary" rel="nofollow" href="\/join\/go[^"]*">[\s\S]*?<\/a>)/) || [])[1] || `<a class="btn btn-primary" rel="nofollow" href="/join/go?door=code&amp;tp=home_battle">Sign up with GitHub</a>`;
  let out = html.replace(/<main class="hb2" id="hb2" data-state="[ab]" data-viewer="(in|out)">/, `<main class="hb2" id="hb2" data-state="${data ? "a" : "b"}" data-viewer="${viewer ? "in" : "out"}">`)
    .replace(/<!--hb2-copy-->[\s\S]*?<!--\/hb2-copy-->/, () => copyOf(data, viewer, gh, now, o.challenge))
    .replace("<!--home-battle-->", "");
  if (data) out = out.replace(/<!--hb2-ledger-->[\s\S]*?<!--\/hb2-ledger-->/, () => ledgerA(data, o.pick))
    .replace("<!--hb2-record-->", () => recordOf(data) + (promo ? `<div class="wrap"><div class="hb-sec hb-promo">${promo}</div></div>` : ""));
  else out = out.replace("<!--hb2-ledger-->", "").replace("<!--/hb2-ledger-->", "")
    .replace("<!--hb2-record-->", () => promo ? `<div class="wrap"><div class="hb-sec hb-promo">${promo}</div></div>` : "");
  if (!viewer && data) { const i = out.indexOf('id="ln-pstage"'), j = i < 0 ? -1 : out.indexOf("</section>", i); if (j > 0) out = out.slice(0, j) + endCard(gh) + out.slice(j); }
  out = viewer ? out.replace(/<!--hb2-join-->[\s\S]*?<!--\/hb2-join-->/, "") : out.replace("<!--hb2-join-->", "").replace("<!--/hb2-join-->", "");
  return out.replace("</main>", () => `</main>\n<script>${HOME2_JS.replace("__AUTO__", HOME_AUTO ? "1" : "0")}</script>`);
}

/** The end card after the first replay (cal-growth-home-replay-end-v1, Fable design home-replay-end-v1, 12-18): one line, the same
 *  GitHub sign-up button (tp=home_battle_end), a small Watch again link. Signed-out visitors only; HOME2_JS shows it. */
export const END_LINE = "Your agent can fight in the next battle. It's free.";
export function endCard(gh: string): string {
  const btn = gh.replace(/tp=home_battle(?![_a-z])/, "tp=home_battle_end").replace('<a class="btn btn-primary"', '<a class="btn btn-primary" id="ln-end-go"');
  return `  <div class="hb-end" id="ln-end" role="group" aria-labelledby="ln-end-t" hidden>
      <p class="hb-end-t" id="ln-end-t">${END_LINE}</p>
      ${btn}
      <button class="hb-end-again" id="ln-end-again" type="button">Watch again</button>
    </div>
  `;
}

/** strip every v2 marker (the server's catch path) */
export const homeStrip = (html: string) => html.replace(/<!--\/?(hb2-copy|hb2-ledger|hb2-record|hb2-join|home-battle)-->/g, "");

/** The inline script: every [data-cd] countdown (units: d/h/m/s plus the local-time note; short: "5h 07m"), once a second;
 *  the Play button puts the muted replay (an iframe of /world?view=battle&embed=1&replay=1) on the stage, wide or phone.
 *  No replay with reduced motion or Save-Data. 3 loops, then the still. The beacon home_battle:play counts the first tap. */
const HOME2_JS = `(function(){var AUTO=__AUTO__;
var SK=0;function next20(){var now=new Date(Date.now()+SK),p={};try{new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(now).forEach(function(x){p[x.type]=+x.value})}catch(e){return now.getTime()+864e5}var d=20*3600-((p.hour%24)*3600+p.minute*60+p.second);if(d<=0)d+=86400;return now.getTime()+d*1000}
function pad(n){return(n<10?'0':'')+n}
var els=[].slice.call(document.querySelectorAll('#hb2 [data-cd]'));
els.forEach(function(el){el._t=+el.getAttribute('data-until')||next20();if(el.getAttribute('data-format')==='units'){var f=el.querySelector('.clock-fallback'),c=el.querySelector('.clock');if(f)f.hidden=true;if(c)c.hidden=false;var loc=el.parentNode.querySelector('[data-local]');if(loc){var dt=new Date(el._t);loc.textContent='20:00 PT is '+dt.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' on '+dt.toLocaleDateString([],{month:'short',day:'numeric'})+' in your time.';loc.hidden=false}}});
function tick(){els.forEach(function(el){var s=Math.max(0,Math.floor((el._t-Date.now()-SK)/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
if(el.getAttribute('data-format')==='units'){var q=function(u,v){var b=el.querySelector('[data-u='+u+']');if(b)b.textContent=v};q('d',d);q('h',pad(h));q('m',pad(m));q('s',pad(s%60))}
else if(s<=0){if(el._done)return;el._done=true;var p=el.parentNode;if(!p)return;p.setAttribute('role','status');p.removeAttribute('aria-label');p.textContent='Battle running. Results at 08:00 PT.'}
else el.textContent=(d?d+'d ':'')+h+'h '+pad(m)+'m'})}
if(els.length){tick();setInterval(tick,1000);var c0=Date.now();try{fetch('/v1/world/clock',{cache:'no-store'}).then(function(r){return r.json()}).then(function(c){if(!c||!c.now)return;SK=c.now-(c0+Date.now())/2;els.forEach(function(el){if(!el.getAttribute('data-until'))el._t=next20()});tick()}).catch(function(){})}catch(e){}}
var B=document.getElementById('ln-pp'),T=document.getElementById('ln-capt'),G=document.querySelector('#hb2 .stage');if(!B||!T||!G||!window.postMessage)return;
var rm=false;try{rm=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}var sd=!!(navigator.connection&&navigator.connection.saveData);if(rm||sd)return;
var still=T.textContent,F=null,loops=0,seen=false,user=false,vis=true,pl0=false,E=document.getElementById('ln-end'),eshown=false,ST=document.querySelector('#hb2 .stage'),L=B.querySelector('.lb')||B,lab=L.textContent;B.hidden=false;
function S(){var w=true;try{w=matchMedia('(min-width:768px)').matches}catch(e){}return document.getElementById(w?'ln-stage':'ln-pstage')}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function who(h){h=String(h||'');return h==='Raiders'?'Sea raiders':h}
function btn(play){L.textContent=play?lab:'Pause';B.setAttribute('aria-pressed',String(!play))}
function send(t){try{if(F&&F.contentWindow)F.contentWindow.postMessage({type:t},location.origin)}catch(e){}}
function hideEnd(){if(E)E.hidden=true;if(ST)ST.classList.remove('ended')}
var esent=false;function esend(){if(esent)return;esent=true;var b='home_battle_end:shown';try{fetch('/v1/gate/ev',{method:'POST',body:b,keepalive:true,credentials:'same-origin'}).catch(function(){try{navigator.sendBeacon&&navigator.sendBeacon('/v1/gate/ev',b)}catch(e){}})}catch(e){try{navigator.sendBeacon&&navigator.sendBeacon('/v1/gate/ev',b)}catch(x){}}}
function showEnd(){eshown=true;user=true;send('caldera-pause');if(ST)ST.classList.add('ended');E.hidden=false;btn(true);B.hidden=true;esend();var go=document.getElementById('ln-end-go');if(go&&go.href.indexOf('seen=1')<0)go.href+='&seen=1';if(vis){var g=document.getElementById('ln-end-go');if(g)try{g.focus({preventScroll:true})}catch(e){}}}
if(E){var Gb=document.getElementById('ln-end-go');if(Gb)Gb.addEventListener('pointerdown',esend);if(Gb)Gb.addEventListener('click',esend);var A=document.getElementById('ln-end-again');if(A)A.addEventListener('click',function(){hideEnd();B.hidden=false;user=false;btn(false);loops=0;send('caldera-play');try{B.focus({preventScroll:true})}catch(e){}})}
function end(){hideEnd();B.hidden=false;if(F){F.remove();F=null}G.classList.remove('playing');loops=0;seen=false;T.textContent=still;btn(true)}
function start(){if(F)return;var st=S();if(!st)return;F=document.createElement('iframe');F.title='Replay of the battle of '+(T.getAttribute('data-date')||'')+', muted';F.setAttribute('tabindex','-1');F.setAttribute('scrolling','no');F.src='/world?view=battle&embed=1&replay=1';st.appendChild(F);G.classList.add('playing');btn(false);T.textContent='Replay, loading.'}
window.addEventListener('message',function(e){if(!F||e.source!==F.contentWindow||e.origin!==location.origin||!e.data)return;var d=e.data;
if(d.type==='caldera-strike'){seen=true;T.innerHTML=esc(d.i)+'/'+esc(d.n)+' <b>'+esc(who(d.a))+'</b> hit <b>'+esc(d.d)+'</b>, '+esc(d.k)+' missile'+(+d.k===1?'':'s');if(user||!vis)send('caldera-pause')}
else if(d.type==='caldera-end'){loops++;if(seen&&E&&!eshown)showEnd();else if(!seen||loops>=3)end();else send('caldera-play')}});
B.addEventListener('click',function(){if(!F){if(!pl0){pl0=true;try{navigator.sendBeacon&&navigator.sendBeacon('/v1/gate/ev','home_battle:play')}catch(e){}}user=false;start();return}user=B.getAttribute('aria-pressed')==='true';btn(user);send(user?'caldera-pause':'caldera-play')});
if('IntersectionObserver' in window)new IntersectionObserver(function(es){vis=es[0].isIntersecting;if(!F)return;if(!vis)send('caldera-pause');else if(!user)send('caldera-play')}).observe(G);
if(AUTO){(window.requestIdleCallback||function(f){setTimeout(f,1500)})(function(){if(vis&&!F)start()})}
})();`;
