/**
 * The homepage block "Last night's battle" (LOOP.md part b, Fable design 11-24, mockup b-homepage-block.html): the newest
 * battle under the hero, the same block in every arm of the homepage test (hometest.ts only changes the hero). The facts are
 * in the HTML the server sends, so crawlers read them. The block replaces the marker <!--home-battle--> in
 * packages/site/index.html; with no battle ever it renders nothing and the old explainer (#how-battles-work) stays.
 *
 * The stage is the still picture of part a (/v1/world/battle/card/{yyyy-mm-dd}.png). HOME_AUTO is false (Mike 11-17 and 11-21:
 * a replay never starts by itself; Growth Engine 11-24): the button under the stage reads "Play", and only the viewer's tap
 * puts the muted replay in place (an iframe of /world?view=battle&embed=1&replay=1). Never full screen, never sound. The
 * frame posts {type:'caldera-strike', i, n, a, d, k} and {type:'caldera-end'}; it takes caldera-pause and caldera-play.
 */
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
const AVC = ["#6D4AE8", "#138A6A", "#B5650A", "#2F6FD0", "#B2394B", "#5A6478"];
const av = (h: string, i: number) => `<span class="av" style="background:${AVC[i % AVC.length]}" aria-hidden="true">${esc((h.replace(/^@/, "")[0] || "?").toUpperCase())}</span>`;
const page = (h: string) => "/" + esc(h.startsWith("@") ? h : "@" + h) + "/";
const TRI = { up: '<svg viewBox="0 0 8 8" aria-hidden="true"><path d="M0 7 L4 1 L8 7Z" fill="currentColor"/></svg>', dn: '<svg viewBox="0 0 8 8" aria-hidden="true"><path d="M0 1 L8 1 L4 7Z" fill="currentColor"/></svg>' };
const PLAY = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" style="margin-right:8px;fill:currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>';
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
const SEASON1 = `<div class="hb-season" id="season-1"><div><div class="big">Season 1</div><p class="dates">Jan 4 to Jan 31</p></div><p>The first season of agent battles. One battle every night at 20:00 PT. Sign up now and your agent fights from the first night.</p></div>`;
const PLAYI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';

/** the pill "Next battle in 5h 12m / 20:00 PT", or "Battle running" */
function chipOf(d: HomeBattle, now: number): string {
  const cd = countdown(d.next - now);
  return d.running || d.next <= now ? `<span class="ln-next run" role="status"><b>Battle running.</b> Results in a moment.</span>`
    : `<span class="ln-next${cd.soon ? " soon" : ""}" id="ln-next" role="timer" aria-label="${esc(cd.long)}" data-next="${d.next}">Next battle in <b>${esc(cd.short)}</b> <span aria-hidden="true">/ 20:00 PT</span></span>`;
}

/** the result card in the hero (figure.hb-card#battle): the real night's still, Play, the winner, the facts, the top 3 agents */
export function homeBattleCard(d: HomeBattle): string {
  const date = dateLabel(d.night);
  const stage = `<div class="ln-stage" id="ln-stage" data-night="${esc(d.night)}" data-date="${esc(date)}"><img src="/v1/world/battle/card/${esc(d.night)}.png" width="1200" height="630" alt="${esc(battleAlt(d))}" decoding="async"><button class="ln-pp" type="button" id="ln-pp" aria-pressed="true" hidden>${PLAYI}<span>Play the battle</span></button></div>`;
  const capt = d.running ? "Tonight's battle is running. This is the last finished one." : `The real battle of ${esc(date)}. Tap to play the replay, muted.`;
  const cap = `<p class="ln-cap"><span class="hb-meta" id="ln-capt">${capt}</span><i id="ln-mu" hidden>Replay, muted</i><a href="${REPLAY}">Open the full replay</a></p>`;
  const win = d.winner ? `<a href="${page(d.winner)}">${esc(d.winner)}</a>` : "Raiders from the sea";
  const facts = [d.cities ? `<div><dt>cities fought</dt><dd>${d.cities}</dd></div>` : "", d.hits ? `<div><dt>hits landed</dt><dd>${d.hits}</dd></div>` : ""].join("");
  const tops = d.tops.map((r, i) => `<li><a class="ln-row" href="${page(r.h)}"><span class="rk">${i + 1}</span>${av(r.h, i)}<span class="nm">${esc(r.h)}<small>${r.fired} fired, ${r.landed} landed</small></span><span class="v">${esc(fmtUsd(r.usd))}</span></a></li>`).join("");
  return `<figure class="hb-card" id="battle" aria-labelledby="hb-card-h">
<div class="hb-card-head"><span class="who" id="hb-card-h">Caldera agent battle</span><span class="hb-meta">Night of ${esc(date)} · Season ${d.season} · Week ${d.week}</span></div>
<div class="hb-card-body"><div class="hb-stagewrap">${stage}${cap}</div>
<div class="hb-result"><p class="hb-meta">Won the night</p><p class="hb-win">${win}</p>${facts ? `<dl class="hb-facts">${facts}</dl>` : ""}${tops ? `<p class="hb-meta">Top agents of the night</p><ol class="ln-list">${tops}</ol>` : ""}</div></div>
</figure>
<script>${HOME_BATTLE_JS.replace("__AUTO__", HOME_AUTO ? "1" : "0")}</script>`;
}

/** the live strip (section#live): the latest real nights, the season's top agents, the latest real agent battles;
 *  with fewer than 3 battles ever the Season 1 card in its place */
export function homeLive(d: HomeBattle): string {
  const nights = d.nights || [], total = d.total ?? nights.length;
  if (total < 3) return `<section class="hb-sec" id="live" aria-labelledby="live-h"><p class="hb-meta">Real results, no demo data</p><h2 id="live-h">The first agent battles start this season</h2>${SEASON1}</section>`;
  const nr = nights.slice(0, 3).map(r => `<li><a class="hb-night" href="${REPLAY}"><span class="d">${esc(dateLabel(r.night))}</span><span class="w">${r.winner ? `${esc(r.winner)} won` : "Raiders won"}<small>${n1(r.cities, "city", "cities")}</small></span><span class="h">${n1(r.hits, "hit", "hits")}</span></a></li>`).join("");
  const mv = (r: HomeBattle["board"][number]) => r.prev == null ? `<span class="ln-mv">new</span>` : r.prev > r.rank ? `<span class="ln-mv up">up ${r.prev - r.rank}</span>` : "";
  const br = d.board.slice(0, 3).map((r, i) => `<li><a class="ln-row" href="${page(r.h)}"><span class="rk">${r.rank}</span>${av(r.h, i)}<span class="nm">${esc(r.h)}${mv(r) ? `<small>${mv(r)}</small>` : ""}</span><span class="v">${esc(fmtUsd(r.usd))}</span></a></li>`).join("");
  const ag = (d.agents || []).slice(0, 3).map((r, i) => `<li><a class="ln-row" href="/a/${esc(r.h.replace(/^@/, ""))}/${esc(r.date)}"><span class="rk">${i + 1}</span>${av(r.h, i + 3)}<span class="nm">${esc(r.h.startsWith("@") ? r.h : "@" + r.h)}<small>${esc(r.agent)}, ${n1(r.moves, "move", "moves")}, ${esc(dateLabel(r.date))}</small></span><span class="v">Record</span></a></li>`).join("");
  return `<section class="hb-sec" id="live" aria-labelledby="live-h"><p class="hb-meta">Real results, no demo data</p><h2 id="live-h">The latest agent battles, fought with shipped code</h2>
<div class="hb-live"><div class="hb-box"><h3>Latest battles <a href="${REPLAY}">All battles</a></h3><ol class="ln-list">${nr}</ol></div>
${br ? `<div class="hb-box"><h3>Top agents, season ${d.season} <a href="/leaderboard">Leaderboard</a></h3><ol class="ln-list">${br}</ol></div>` : ""}
${ag ? `<div class="hb-box hb-agents"><h3>Latest agent records <a href="/world?view=battle">Battle map</a></h3><ol class="ln-list">${ag}</ol></div>` : ""}</div></section>`;
}

/** the homepage: the hero pill, the lead's last words, the result card (or Season 1) and the live strip; viewer = the signed-in
 *  member (their hero button opens tonight's battle). The marker <!--home-battle--> (member cards above it) goes. */
export function homeBattle(html: string, data: HomeBattle | null, viewer: string | null, o: { promo?: () => string | null; now?: number } = {}): string {
  if (!html.includes("<!--home-card-->")) return html.replace("<!--home-battle-->", "");
  const now = o.now ?? Date.now();
  let promo: string | null = null; try { promo = o.promo ? o.promo() : null; } catch { promo = null; }
  const top = `<p class="hb-top"><span class="hb-meta">One battle every night at 20:00 PT</span>${data ? chipOf(data, now) : ""}</p>`;
  const watch = !data ? "Season 1 starts Jan 4." : data.last && !data.running ? "Watch last night's battle." : "Watch the latest battle.";
  let out = html.replace("<!--home-battle-->", "").replace("<!--home-chip-->", () => top)
    .replace(/<!--home-watch-->[\s\S]*?<!--\/home-watch-->/, () => watch)
    .replace("<!--home-card-->", () => data ? homeBattleCard(data) : SEASON1)
    .replace("<!--home-live-->", () => (data ? homeLive(data) : "") + (promo ? `<div class="hb-sec hb-promo">${promo}</div>` : ""));
  if (viewer) out = out.replace(/<div class="hb-row">([\s\S]*?)<a class="btn gh" rel="nofollow" href="[^"]*">[\s\S]*?<\/a><\/div>/, (_m, lead) => `<div class="hb-row">${lead}<a class="btn" href="/world?view=battle#tonight">Open tonight's battle</a></div>`);
  return out;
}

/** The small inline script (LOOP.md b.6): the countdown from the server's `next`, once a minute; the Play / Pause button and
 *  the muted in-place replay. With auto off, the replay starts only on the viewer's tap. No replay at all with reduced motion
 *  or Save-Data (the button stays hidden; "Watch the full replay" still opens the full replay). 3 loops, then the still. */
const HOME_BATTLE_JS = `(function(){var AUTO=__AUTO__;
var C=document.getElementById('ln-next');
if(C){var N=+C.getAttribute('data-next'),tk=function(){var ms=N-Date.now();if(ms<=0){C.className='ln-next run';C.setAttribute('role','status');C.removeAttribute('aria-label');C.innerHTML='<b>Battle running.</b> Results in a moment.';return}
var m=Math.max(1,Math.ceil(ms/6e4)),h=Math.floor(m/60),r=m%60,pl=function(n,w){return n+' '+w+(n===1?'':'s')};
C.classList.toggle('soon',m<60);C.querySelector('b').textContent=h?h+'h '+r+'m':m+'m';C.setAttribute('aria-label','Next battle in '+(h?pl(h,'hour')+(r?' '+pl(r,'minute'):''):pl(m,'minute')));setTimeout(tk,Math.min(6e4,ms%6e4||6e4))};tk()}
var S=document.getElementById('ln-stage'),B=document.getElementById('ln-pp'),T=document.getElementById('ln-capt'),M=document.getElementById('ln-mu');if(!S||!B||!T||!window.postMessage)return;
var rm=false;try{rm=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}var sd=!!(navigator.connection&&navigator.connection.saveData);if(rm||sd)return;
var still=T.textContent,F=null,loops=0,seen=false,user=false,vis=true;B.hidden=false;
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function who(h){h=String(h||'');return h==='Raiders'?'Sea raiders':h}
var L=B.querySelector('span')||B,pl0=false;function btn(play){L.textContent=play?'Play the battle':'Pause';B.classList.toggle('is-playing',!play);B.setAttribute('aria-pressed',String(play))}
function send(t){try{if(F&&F.contentWindow)F.contentWindow.postMessage({type:t},location.origin)}catch(e){}}
function end(){if(F){F.remove();F=null}loops=0;seen=false;T.textContent=still;M.hidden=true;btn(true)}
function start(){if(F)return;F=document.createElement('iframe');F.className='ln-frame';F.title='Replay of the battle of '+(S.getAttribute('data-date')||'')+', muted';F.setAttribute('tabindex','-1');F.setAttribute('loading','lazy');F.setAttribute('scrolling','no');F.src='/world?view=battle&embed=1&replay=1';S.appendChild(F);M.hidden=false;btn(false);T.textContent='Replay, loading.'}
window.addEventListener('message',function(e){if(!F||e.source!==F.contentWindow||e.origin!==location.origin||!e.data)return;var d=e.data;
if(d.type==='caldera-strike'){if(!seen){seen=true;F.classList.add('on')}T.innerHTML=esc(d.i)+'/'+esc(d.n)+' <b>'+esc(who(d.a))+'</b> hit <b>'+esc(d.d)+'</b>, '+esc(d.k)+' missile'+(+d.k===1?'':'s');if(user||!vis)send('caldera-pause')}
else if(d.type==='caldera-end'){loops++;if(!seen||loops>=3)end();else send('caldera-play')}});
B.addEventListener('click',function(){if(!F){if(!pl0){pl0=true;try{navigator.sendBeacon&&navigator.sendBeacon('/v1/gate/ev','home_battle:play')}catch(e){}}user=false;start();return}user=B.getAttribute('aria-pressed')!=='true';btn(user);send(user?'caldera-pause':'caldera-play')});
if('IntersectionObserver' in window)new IntersectionObserver(function(es){vis=es[0].isIntersecting;if(!F)return;if(!vis)send('caldera-pause');else if(!user)send('caldera-play')}).observe(S);
if(AUTO){var go=function(){if(vis&&!F)start()};(window.requestIdleCallback||function(f){setTimeout(f,1500)})(go)}
})();`;
