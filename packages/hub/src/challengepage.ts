// Challenge links: the public /vs/<handle>/<login> page, its 1200x630 card, and the member's "Challenge @login" button.
// Ported from Fable's design: caldera-studio/design/vs-page.html (VS_CSS, VS_JS, states a/b/c/c2/d, create panel),
// vs-card.svg (before the night) and vs-card-after.svg (after the night). Order: cal-product-challenge-link-v1.
// No free text from users: only handles, GitHub logins ([A-Za-z0-9-]) and numbers are interpolated, and all are escaped.
import { nightWord, type VsView } from "./challenge";
import { toPng } from "./cards";
import { cardFonts } from "./battlecard";
import { CLAIM_CSS } from "./frontierpage";
import { refParam } from "./refcount";

const SITE = "https://caldera.social";

export function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export const money = (n: number) => "$" + Math.max(0, Math.round(n || 0)).toLocaleString("en-US");
const hitsWord = (n: number) => `${n} ${n === 1 ? "hit" : "hits"}`;
const pad = (n: number) => String(n).padStart(2, "0");
function clock(ms: number): string {
  if (!(ms > 0)) return "00:00:00";
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
/** "Dec 9" for the battle's day in Los Angeles */
function dayLabel(ms: number): string {
  try { return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" }).format(new Date(ms)); }
  catch { return new Date(ms - 8 * 3600_000).toISOString().slice(5, 10); }
}

/** the page's words: "tonight" or "tomorrow night" */
const when = (v: VsView) => nightWord(v.battleAt, v.now), cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** the card's and the link preview's words: other sites keep them for days, so a battle that is not tonight is named by its date */
const whenKept = (v: VsView) => when(v) === "tonight" ? "Tonight" : dayLabel(v.battleAt) + ",";
/** the last moment to claim, in Los Angeles time: "Jan 5, 08:12 PT" */
const claimBy = (v: VsView) => `${dayLabel(v.claimBy)}, ${new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(v.claimBy))} PT`;
/** a duel is coming: claimed in time, and both cities are in the battles */
const duel = (v: VsView) => v.state === "before" && v.claimed && !v.out;
const onDay = (v: VsView) => when(v) === "tonight" ? "tonight" : dayLabel(v.battleAt);

// ---------- deterministic skyline (Fable used placeholder bars; this draws them from the tower count) ----------
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Bars across a w x h box, bottoms on the base line. Count follows the towers (3..14). */
function bars(seed: string, towers: number, w: number, h: number, pad: number, minH: number, maxH: number) {
  const r = rng(seed + ":" + towers), n = Math.max(3, Math.min(14, Math.round(towers) || 3));
  const slot = (w - pad * 2) / n, out: { x: number; w: number; h: number }[] = [];
  for (let i = 0; i < n; i++) {
    const bw = slot * (0.62 + r() * 0.3), bh = minH + r() * (maxH - minH);
    out.push({ x: +(pad + i * slot + (slot - bw) / 2).toFixed(1), w: +bw.toFixed(1), h: +bh.toFixed(1) });
  }
  return out;
}
/** Page art: 400x210, the look of Fable's #ph-a / #ph-b symbols */
export const HIT_MARKS = 12, BLOCK_MARKS = 6;
/** one mark per real hit on the back towers (hit i on tower i mod n), at most 12; blocked shots on the dome edge, at most 6 (Fable vs-hits.html) */
function hitMarks(back: { x: number; w: number; h: number }[], hits: number, blocked: number): string {
  const n = back.length, out: string[] = [];
  for (let i = 0; i < Math.min(hits, HIT_MARKS); i++) {
    const b = back[i % n]!, lap = Math.min(3, Math.floor(i / n)), y = 210 - b.h;
    const cx = (b.x + b.w * [0.5, 0.24, 0.76, 0.5][lap]!).toFixed(1), cy = (y + [0, 0, 0, 14][lap]!).toFixed(1);
    out.push(`<g class="vs-hit" style="--i:${i}" transform="translate(${cx} ${cy})${lap > 0 ? " scale(.8)" : ""}"><circle cy="-4" r="13" fill="#FF6A3D" opacity=".2"/><path d="M-8 0h16v3l-3 4-3-3-2 5-3-4-3 2-2-3z" fill="#1E1840"/><path d="M0-17c5 5 7 8 7 11a7 7 0 0 1-14 0c0-3 2-4 3-7 1 2 2 3 3 3 1-2 1-4 1-7z" fill="#FF6A3D"/><path d="M0-8c2 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z" fill="#FFB347"/></g>`);
  }
  const blk: string[] = [];
  for (let j = 0; j < Math.min(blocked, BLOCK_MARKS); j++) {
    const a = [-30, 30, -10, 50, -50, 10][j]!, r = a * Math.PI / 180;
    blk.push(`<g class="vs-blk" style="--i:${j}" transform="translate(${(200 + 172 * Math.sin(r)).toFixed(1)} ${(191 - 166 * Math.cos(r)).toFixed(1)}) rotate(${a})" fill="none" stroke="#3DF2FF" stroke-linecap="round"><path d="M-8 0h16" stroke-width="3.5"/><path d="M0-5v-6M-6-4l-3-5M6-4l3-5" stroke-width="1.6"/></g>`);
  }
  return (out.length ? `<g class="vs-hits">${out.join("")}</g>` : "") + (blk.length ? `<g class="vs-blks">${blk.join("")}</g>` : "");
}
function cityPageSvg(seed: string, towers: number, label: string, marks?: { hits: number; blocked: number }): string {
  const back = bars(seed, towers, 400, 210, 20, 60, 152);
  const front = bars(seed + "/f", Math.max(3, Math.ceil(towers / 2)), 400, 210, 40, 44, 98);
  const g = (bs: typeof back) => bs.map(b => `<rect x="${b.x}" y="${(210 - b.h).toFixed(1)}" width="${b.w}" height="${b.h}"/>`).join("");
  return `<svg role="img" aria-label="${esc(label)}" viewBox="0 0 400 210" preserveAspectRatio="xMidYMid slice"><rect width="400" height="210" fill="#2B2350"/><g fill="#4A3F86">${g(back)}</g><g fill="#6D5BC4">${g(front)}</g><rect y="196" width="400" height="14" fill="#1E1840"/>${marks ? hitMarks(back, marks.hits, marks.blocked) : ""}</svg>`;
}
/** Card art: the 224x118 slot of vs-card.svg */
function cityCardSlot(x: number, y: number, seed: string, towers: number): string {
  const bs = bars(seed, towers, 224, 118, 12, 34, 86);
  return `<rect x="${x}" y="${y}" width="224" height="118" rx="10" fill="#2B2350"/><g fill="#8B6CF6" fill-opacity=".45">${bs.map(b => `<rect x="${(x + b.x).toFixed(1)}" y="${(y + 118 - b.h).toFixed(1)}" width="${b.w}" height="${b.h}"/>`).join("")}</g><rect x="${x}" y="${y}" width="224" height="118" rx="10" fill="none" stroke="#fff" stroke-opacity=".14"/>`;
}

// ---------- page ----------
const VS_CSS = `.vs{--vs-dome:#3DF2FF;container-type:inline-size;background:var(--bg);color:var(--text);font:15px/1.55 var(--font-sans)}
.vs *{box-sizing:border-box}
.vs [hidden]{display:none!important}
.vs-main{max-width:720px;margin:0 auto;padding:22px max(16px,env(safe-area-inset-right,0px)) 32px max(16px,env(safe-area-inset-left,0px))}
.vs-eyebrow{display:inline-flex;align-items:center;gap:6px;font:600 11px/1 var(--font-mono);letter-spacing:.08em;text-transform:uppercase;padding:5px 8px;border-radius:5px;border:1px solid var(--accent);color:var(--accent-text)}
.vs-eyebrow.ok{border-color:var(--ok);color:var(--ok)}
.vs-eyebrow.plain{border-color:var(--line);color:var(--muted)}
.vs-h1{font:600 28px/1.12 var(--font-display);letter-spacing:-.01em;color:var(--strong);margin:12px 0 8px;text-wrap:balance;overflow-wrap:anywhere}
.vs-lede{margin:0 0 16px;max-width:52ch;font-size:16px;color:var(--text)}
.vs-clock{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:2px 12px;margin:0 0 14px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--raised)}
.vs-clock-l{grid-column:1/-1;font-size:13px;color:var(--muted)}
.vs-clock-t{font:600 30px/1.1 var(--font-mono);font-variant-numeric:tabular-nums;color:var(--strong)}
.vs-clock-at{font:500 12px/1.45 var(--font-mono);color:var(--muted);text-align:right}
.vs-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 10px;margin:0 0 18px}
.vs-art{position:relative;aspect-ratio:1200/630;border-radius:10px;overflow:hidden;border:1px solid var(--line);background:#2B2350}
.vs-art.a{grid-area:1/1}.vs-art.b{grid-area:1/2}
.vs-art img,.vs-art svg{display:block;width:100%;height:100%;object-fit:cover}
.vs-art.domed::after{content:"";position:absolute;left:7%;right:7%;top:12%;bottom:-70%;border:2px solid var(--vs-dome);border-radius:50%;background:rgba(61,242,255,.09)}
.vs-x{grid-area:1/1/2/3;place-self:center;z-index:1;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--bg);border:1px solid var(--line);font:600 12px/1 var(--font-mono);color:var(--strong)}
.vs-cap{min-width:0;display:grid;gap:4px;align-content:start;justify-items:start}
.vs-cap.a{grid-area:2/1}.vs-cap.b{grid-area:2/2}
.vs-who{max-width:100%;font:600 15px/1.25 var(--font-sans);color:var(--strong);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vs-role{font-size:13px;line-height:1.35;color:var(--muted)}
.vs-chip{display:inline-flex;align-items:center;font:600 11px/1 var(--font-mono);letter-spacing:.08em;text-transform:uppercase;padding:5px 8px;border-radius:5px;border:1px dashed var(--muted);color:var(--muted)}
.vs-chip.ok{border:1px solid var(--ok);color:var(--ok)}
.vs-score{display:grid;gap:0;margin:2px 0 0}
.vs-score b{font:600 22px/1.15 var(--font-mono);font-variant-numeric:tabular-nums;color:var(--strong)}
.vs-score span{font-size:13px;color:var(--muted)}
.vs-acts{display:grid;gap:10px;margin:0}
.vs-go{display:inline-flex;align-items:center;justify-content:center;gap:9px;width:100%;min-height:48px;padding:0 22px;border-radius:999px;border:0;background:var(--accent);color:var(--on-accent);font:600 16px/1 var(--font-sans);text-decoration:none;cursor:pointer}
.vs a.vs-go,.vs a.vs-go:visited{color:var(--on-accent)}
.vs-go.sec,.vs a.vs-go.sec,.vs a.vs-go.sec:visited{background:transparent;border:1px solid var(--line);color:var(--strong)}
.vs-go:focus-visible,.vs a:focus-visible,.vs button:focus-visible,.vs input:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.vs-fine{margin:10px 0 0;max-width:52ch;font-size:13px;color:var(--muted)}
.vs-note{margin:18px 0 0;padding:14px 0 0;border-top:1px solid var(--line);max-width:56ch;font-size:14px;color:var(--text)}
.vs-alt{display:flex;flex-wrap:wrap;gap:0 20px;margin:8px 0 0;font-size:14px}
.vs-alt a{display:inline-flex;align-items:center;min-height:44px;color:var(--accent-text)}
.vs-out{margin:22px 0 0;padding:6px 0 0;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}
.vs-out-link{display:inline-flex;align-items:center;min-height:44px;padding:0;border:0;background:none;font:inherit;color:var(--muted);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.vs-out-ask{margin:0 0 6px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--raised);color:var(--text);font-size:14px}
.vs-out-ask p{margin:0 0 10px;max-width:48ch}
.vs-out-ask form{display:flex;flex-wrap:wrap;gap:8px;margin:0}
.vs-out-ask button{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--strong);font:600 14px/1 var(--font-sans);cursor:pointer}
.vs-out-ask button.quiet{border-color:transparent;color:var(--muted);font-weight:500}
.vs-gone{display:grid;gap:6px;justify-items:start;padding:56px 0 72px}
.vs-gone p{margin:0;font:600 22px/1.25 var(--font-display);color:var(--strong)}
.vs-gone a{display:inline-flex;align-items:center;min-height:44px;font-size:14px;color:var(--accent-text)}
.vs-new-share{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.vs-new-share a,.vs-new-share button{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--strong);font:500 14px/1 var(--font-sans);text-decoration:none;cursor:pointer}
.vs-share{margin:14px 0 0}.vs-share .vs-new-share{margin:0}
@container (min-width:600px){
  .vs-main{padding-top:40px;padding-bottom:48px}
  .vs-h1{font-size:38px;margin-top:14px}
  .vs-lede{font-size:17px;margin-bottom:20px}
  .vs-clock{padding:14px 18px;margin-bottom:18px}
  .vs-clock-t{font-size:36px}
  .vs-clock-at{font-size:13px}
  .vs-pair{gap:10px 16px;margin-bottom:22px}
  .vs-x{width:40px;height:40px;font-size:13px}
  .vs-who{font-size:16px}
  .vs-acts{display:flex;flex-wrap:wrap}
  .vs-go{width:auto}
}
@media (prefers-reduced-motion:no-preference){.vs-go{transition:filter .12s}.vs-go:hover{filter:brightness(1.08)}}
.vs-hit,.vs-blk{pointer-events:none}
@media (prefers-reduced-motion:no-preference){.vs-hit,.vs-blk{animation:vs-mark-in .35s ease-out both;animation-delay:calc(var(--i,0)*60ms)}@keyframes vs-mark-in{from{opacity:0}to{opacity:1}}}
.vs-dmg{display:flex;align-items:baseline;gap:6px;margin:0;font-size:13px;line-height:1.35;color:var(--text);font-variant-numeric:tabular-nums;text-wrap:balance}
.vs-dmg::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:#FF6A3D}
.vs-dmg.clean{color:var(--muted)}.vs-dmg.clean::before{display:none}
.vs-dmg-more{font-size:13px;line-height:1.35;color:var(--muted)}`;

// VS_JS from the design: countdown (reloads once when it reaches zero, if it was running), local time, opt-out confirm, copy, share.
const VS_JS = `(function(){
  // one signal per page load, when the page is really open (not while it is prerendered): the server counts the view on this
  var root = document.querySelector("[data-vs-seen]");
  function seen(){ if (!root || document.prerendering || document.visibilityState === "hidden") return; var u = root.dataset.vsSeen; root = null;
    try { fetch(u, { method: "POST", credentials: "same-origin", keepalive: true }).catch(function(){}); } catch (e) {} }
  seen(); document.addEventListener("visibilitychange", seen); document.addEventListener("prerenderingchange", seen);
  var pad = function(n){ return String(n).padStart(2, "0"); };
  var clocks = document.querySelectorAll("[data-vs-until]");
  var live = false; clocks.forEach(function(e){ if (+e.dataset.vsUntil - Date.now() > 0) live = true; });
  function tick(){
    clocks.forEach(function(e){
      var ms = +e.dataset.vsUntil - Date.now();
      if (!(ms > 0)) { e.textContent = "00:00:00"; if (live && !e.dataset.done) { e.dataset.done = "1"; setTimeout(function(){ location.reload(); }, 4000); } return; }
      var s = Math.floor(ms / 1000); e.textContent = pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60);
    });
  }
  if (clocks.length) { tick(); setInterval(tick, 1000); }
  document.querySelectorAll("[data-vs-local]").forEach(function(e){
    var c = e.closest(".vs-clock"), u = c && c.querySelector("[data-vs-until]"); if (!u || !u.dataset.vsUntil) return;
    var d = new Date(+u.dataset.vsUntil), o = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
    var here = d.toLocaleTimeString("en-US", o), pt = d.toLocaleTimeString("en-US", Object.assign({ timeZone: "America/Los_Angeles" }, o));
    if (here !== pt) e.textContent = here + " your time";
  });
  function copy(t, text){
    var done = function(){ var was = t.textContent; t.textContent = "Copied"; setTimeout(function(){ t.textContent = was; }, 1600); };
    navigator.clipboard ? navigator.clipboard.writeText(text).then(done, done) : done();
  }
  document.addEventListener("click", function(ev){
    var t = ev.target.closest("[data-vs-out],[data-vs-out-cancel],[data-copy],[data-vs-share]"); if (!t) return;
    if (t.hasAttribute("data-vs-out") || t.hasAttribute("data-vs-out-cancel")) {
      var box = t.closest(".vs-out"), ask = box.querySelector(".vs-out-ask"), link = box.querySelector("[data-vs-out]"), open = t.hasAttribute("data-vs-out");
      ask.hidden = !open; link.hidden = open; (open ? ask.querySelector("button") : link).focus();
    } else if (t.hasAttribute("data-copy")) {
      copy(t, t.dataset.copy);
    } else {
      var u = t.closest(".vs-share").querySelector("[data-copy]").dataset.copy;
      if (navigator.share) navigator.share({ text: t.dataset.vsShare, url: u }).catch(function(){}); else copy(t, u);
    }
  });
})();`;

export const FONTS_LINK = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,600&display=swap" rel="stylesheet">`;

function head(title: string, extra: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${extra}
${FONTS_LINK}
<style>${CLAIM_CSS}</style>
<style>${VS_CSS}</style>
</head>`;
}

export const TOP = `<header class="cl-top"><a href="/"><i></i>Caldera</a></header>`;

function optOutBlock(v: VsView): string {
  const l = esc(v.login);
  return `<div class="vs-out">
    <div class="vs-out-ask" hidden>
      <p>Stop challenges to @${l}? This page goes away, and no one can challenge this GitHub again.${v.claimed ? "" : " The city also comes off Caldera."}</p>
      <form method="post" action="${esc(v.optoutUrl)}"><input type="hidden" name="login" value="${l}"><button type="submit">Stop challenges</button><button type="button" class="quiet" data-vs-out-cancel>Cancel</button></form>
    </div>
    <button type="button" class="vs-out-link" data-vs-out>Do not challenge me</button>
  </div>`;
}

const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;
/** the challenged city's true numbers: [line under the city, aria text]; null result = before the battle */
export function damage(v: VsView): { line: string; aria: string; clean: boolean; more: boolean } {
  const r = v.result;
  if (v.state !== "after" || !r) { const line = duel(v) ? "No hits yet. The battle is at 20:00 PT." : v.claimed || v.state === "closed" ? "No hits." : "Nobody can hit it before the claim."; return { line, aria: line, clean: true, more: false }; }
  const miss = r.misses > 0 ? r.misses : 0, blk = v.claimed && r.blocked > 0 ? r.blocked : 0, missed = miss + (v.claimed ? 0 : r.blocked);
  const parts = [r.hits > 0 ? `Hit ${times(r.hits)}` : "No hits", ...(missed ? [`${missed} missed`] : []), ...(blk ? [`${blk} blocked`] : [])];
  const aria = [r.hits > 0 ? `Hit ${times(r.hits)}.` : "No hits.", r.fired === 0 ? "No missiles fired at it." : "", missed ? `${missed} ${missed === 1 ? "missile" : "missiles"} missed.` : "",
    blk ? `The dome blocked ${blk}.` : "", r.hits > HIT_MARKS ? `The picture shows ${HIT_MARKS} marks.` : ""].filter(Boolean).join(" ");
  return { line: parts.join(" · "), aria, clean: r.hits === 0, more: r.hits > HIT_MARKS };
}
function dmgHtml(v: VsView): string {
  const d = damage(v);
  return `<p class="vs-dmg${d.clean ? " clean" : ""}">${esc(d.line)}</p>${d.more ? `<span class="vs-dmg-more">The city shows ${HIT_MARKS} marks</span>` : ""}`;
}
function pair(v: VsView, capA: string, capB: string): string {
  const h = esc(v.handle), l = esc(v.login), d = damage(v), r = v.state === "after" ? v.result : null;
  return `<div class="vs-pair">
    <div class="vs-art a">${cityPageSvg("h:" + v.handle, v.challengerTowers ?? 6, `@${v.handle}'s city`)}</div>
    <div class="vs-art b${v.claimed ? " domed" : ""}">${cityPageSvg("l:" + v.login, v.towers, `${v.claimed ? `@${v.login}'s city, under a dome` : `@${v.login}'s city`}. ${d.aria}`, r ? { hits: r.hits, blocked: v.claimed ? r.blocked : 0 } : undefined)}</div>
    <span class="vs-x" aria-hidden="true">vs</span>
    <div class="vs-cap a"><span class="vs-who">@${h}</span>${capA}</div>
    <div class="vs-cap b"><span class="vs-who">@${l}</span>${capB}${dmgHtml(v)}</div>
  </div>`;
}

function shareRow(v: VsView): string {
  const link = `${SITE}${v.url}${refParam(v.handle, "?")}`;
  const text = `@${v.handle} challenged @${v.login} on Caldera. ${duel(v) ? `The battle is ${when(v)} at 20:00 PT.` : `The battle starts if @${v.login} claims the city by ${claimBy(v)}.`}`;
  return `<div class="vs-share"><div class="vs-new-share"><button type="button" data-copy="${esc(link)}">Copy link</button><button type="button" data-vs-share="${esc(text)}">Share</button></div></div>`;
}

function beforeMain(v: VsView): string {
  const h = esc(v.handle), l = esc(v.login), ms = v.battleAt - v.now, on = !(ms > 0);
  const clockHtml = `<div class="vs-clock" role="timer" aria-label="Time until ${when(v)}'s battle">
    <span class="vs-clock-l">${on ? "The battle is on" : "Battle starts in"}</span>
    <span class="vs-clock-t"${on ? "" : ` data-vs-until="${esc(v.battleAt)}"`}>${clock(ms)}</span>
    <span class="vs-clock-at">20:00 PT ${when(v)}<br><span data-vs-local></span></span>
  </div>`;
  if (v.claimed && v.out) {
    return `<main class="vs-main">
  <span class="vs-eyebrow plain">Claimed</span>
  <h1 class="vs-h1">@${l} claimed the city.</h1>
  <p class="vs-lede">There is no duel now: one of the two cities is not in the battles.</p>
  ${pair(v, `<span class="vs-role">Challenger</span>`, `<span class="vs-chip ok">Claimed</span>`)}
  <div class="vs-acts"><a class="vs-go" href="/world">See the world map</a></div>
  <p class="vs-alt"><a href="/gh">See your own GitHub as a city</a></p>
  ${optOutBlock(v)}
</main>`;
  }
  if (v.claimed) {
    return `<main class="vs-main">
  <span class="vs-eyebrow ok">Dome up</span>
  <h1 class="vs-h1">@${l} claimed the city. Dome up.</h1>
  <p class="vs-lede">Both cities fire ${when(v)}. Come back to watch.</p>
  ${clockHtml}
  ${pair(v, `<span class="vs-role">Fires ${when(v)}</span>`, `<span class="vs-chip ok">Beginner dome</span>`)}
  <div class="vs-acts"><a class="vs-go" href="/world">Watch ${when(v)}'s battle</a></div>
  ${shareRow(v)}
  <p class="vs-alt"><a href="/gh">See your own GitHub as a city</a></p>
  ${optOutBlock(v)}
</main>`;
  }
  return `<main class="vs-main">
  <span class="vs-eyebrow">Open challenge</span>
  <h1 class="vs-h1">@${h} challenged @${l}.</h1>
  <p class="vs-lede">@${l}'s public GitHub is a city on Caldera. If @${l} claims it by ${claimBy(v)}, the two cities fight in the next battle.</p>
  ${pair(v, `<span class="vs-role">Challenger</span>`, `<span class="vs-chip">Not claimed</span>`)}
  <div class="vs-acts"><a class="vs-go" href="${esc(v.claimUrl)}">Claim your city</a></div>
  <p class="vs-fine">Are you @${l}? Claim your city and you two battle. You start with a beginner dome. Sign in with GitHub, Google or email. Ages 13 and up.</p>
  <p class="vs-note">Until the claim, nobody can hit this city. It is built from public GitHub data. You can <a href="/claim/${encodeURIComponent(v.login)}/remove">take it off the map</a> at any time.</p>
  ${shareRow(v)}
  <p class="vs-alt"><a href="/world">See the world map</a><a href="/gh">See your own GitHub as a city</a></p>
  ${optOutBlock(v)}
</main>`;
}

/** 7 days passed with no claim (or the claim came later): no battle */
function closedMain(v: VsView): string {
  const l = esc(v.login);
  return `<main class="vs-main">
  <span class="vs-eyebrow plain">Closed</span>
  <h1 class="vs-h1">This challenge is closed.</h1>
  <p class="vs-lede">${v.claimed ? `@${l} claimed the city after the 7 days, so there was no duel.` : `@${l} did not claim the city within 7 days, so there was no battle.`}</p>
  ${pair(v, `<span class="vs-role">Challenger</span>`, v.claimed ? `<span class="vs-chip ok">Claimed</span>` : `<span class="vs-chip">Not claimed</span>`)}
  <div class="vs-acts">${v.claimed ? `<a class="vs-go" href="/world">See the world map</a>` : `<a class="vs-go" href="${esc(v.claimUrl)}">Claim your city</a>`}</div>
  ${v.claimed ? "" : `<p class="vs-fine">Are you @${l}? Sign in with GitHub, Google or email. Ages 13 and up.</p>`}
  <p class="vs-alt"><a href="/gh">See your own GitHub as a city</a></p>
  ${optOutBlock(v)}
</main>`;
}

function afterMain(v: VsView): string {
  const h = esc(v.handle), l = esc(v.login), r = v.result || { hits: 0, misses: 0, blocked: 0, fired: 0, usd: 0, replay: "/world" };
  const score = r.fired === 0 ? `<span class="vs-score"><b>0 hits</b><span>did not fire</span></span>` : `<span class="vs-score"><b>${hitsWord(r.hits)}</b><span>took ${money(r.usd)}</span></span>`;
  const replay = esc(r.replay);
  if (v.claimed) {
    return `<main class="vs-main">
  <span class="vs-eyebrow plain">Result, ${esc(dayLabel(v.battleAt))}</span>
  <h1 class="vs-h1">${esc(resultLine(v))}</h1>
  ${pair(v, score, `<span class="vs-chip ok">Beginner dome</span>`)}
  <div class="vs-acts"><a class="vs-go" href="${replay}">Watch the replay</a></div>
  <p class="vs-alt"><a href="/world">Watch tonight's battle</a><a href="/gh">See your own GitHub as a city</a></p>
  ${optOutBlock(v)}
</main>`;
  }
  return `<main class="vs-main">
  <span class="vs-eyebrow plain">Result, ${esc(dayLabel(v.battleAt))}</span>
  <h1 class="vs-h1">${esc(resultLine(v))}</h1>
  <p class="vs-lede">No dome, no shots back. Claim the city and it fires in the next battle.</p>
  ${pair(v, score, `<span class="vs-score"><b>0 hits</b><span>no dome, did not fire</span></span>`)}
  <div class="vs-acts"><a class="vs-go" href="${esc(v.claimUrl)}">Claim your city for tomorrow</a><a class="vs-go sec" href="${replay}">Watch the replay</a></div>
  <p class="vs-fine">Are you @${l}? Claim to get a beginner dome and fire back. Sign in with GitHub, Google or email. Ages 13 and up.</p>
  <p class="vs-alt"><a href="/gh">See your own GitHub as a city</a></p>
  ${optOutBlock(v)}
</main>`;
}

function resultLine(v: VsView): string {
  const r = v.result || { hits: 0, usd: 0, fired: 0 };
  if (r.hits === 0) return r.fired > 0 ? `@${v.handle} fired ${r.fired} ${r.fired === 1 ? "missile" : "missiles"}. None landed.` : `@${v.handle} did not fire at this city.`;
  return r.usd > 0 ? `@${v.handle} landed ${hitsWord(r.hits)} on @${v.login} and took ${money(r.usd)}.` : `@${v.handle} landed ${hitsWord(r.hits)} on @${v.login}.`;
}

const cardTitle = (v: VsView) => `@${v.handle} challenged @${v.login}. ${duel(v) ? `${whenKept(v)} 20:00 PT.` : v.claimed ? "The city is claimed." : v.state === "closed" ? "The challenge is closed." : "The battle waits for the claim."}`;

export function challengePage(v: VsView): string {
  if (v.state === "optout") {
    return `${head("Caldera", `<meta name="robots" content="noindex">`)}
<body><div class="vs">${TOP}<main class="vs-main">
  <div class="vs-gone"><p>This page is not available.</p><a href="/">Go to Caldera</a></div>
</main></div></body></html>`;
  }
  const title = v.state === "after" ? resultLine(v) : cardTitle(v);
  const desc = v.state === "after"
    ? (v.claimed ? "Both cities fought on Caldera. Watch the replay." : `@${v.login} had no dome and did not fire back. Claim the city and it fires in the next battle.`)
    : duel(v) ? `Both cities fire ${onDay(v)} at 20:00 PT on Caldera.` : v.claimed ? `@${v.login} claimed the city on Caldera.` : v.state === "closed" ? `@${v.login} did not claim the city within 7 days, so there was no battle.` : `@${v.login}'s public GitHub is a city on Caldera. The battle starts if @${v.login} claims it by ${claimBy(v)}.`;
  const og = [
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Caldera">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(SITE + v.url)}">`,
    `<meta property="og:image" content="${esc(SITE + v.card)}">`,
    `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(SITE + v.card)}">`,
    `<link rel="canonical" href="${esc(SITE + v.url)}">`,
  ].join("\n");
  return `${head(title, og)}
<body><div class="vs" data-vs-seen="${esc(v.url)}/seen">${TOP}${v.state === "after" ? afterMain(v) : v.state === "closed" ? closedMain(v) : beforeMain(v)}</div>
<script>${VS_JS}</script>
</body></html>`;
}

// ---------- card ----------
export const F_BAR = `'Barlow Condensed','Arial Narrow',Arial,sans-serif`;
export const F_MONO = `'IBM Plex Mono','DejaVu Sans Mono',monospace`;
export const F_SAIRA = `'Saira Extra Condensed','Barlow Condensed','Arial Narrow',Arial,sans-serif`;
/** the stacked, skewed headline text of battleCardSvg */
export function block(x: number, y: number, text: string, size: number, shade: [string, string, string]): string {
  const t = esc(text), one = (dx: number, dy: number, fill: string) => `<text x="${dx}" y="${dy}" font-family="${F_SAIRA}" font-weight="900" font-size="${size}" letter-spacing="1" fill="${fill}">${t}</text>`;
  return `<g transform="translate(${x} ${y}) skewX(-8)">${one(8, 4, shade[0])}${one(6, 3, shade[0])}${one(4, 2, shade[1])}${one(2, 1, shade[1])}${one(0, 0, shade[2])}</g>`;
}
const GOLD: [string, string, string] = ["#5E3F04", "#B07A0E", "#FFC83D"];
const BLUE: [string, string, string] = ["#0E3050", "#1F5F9C", "#58B4FF"];
/** font size so an uppercase name fits the left column (about 600 px) */
const fit = (s: string, max: number, room = 600) => Math.max(28, Math.min(max, Math.floor(room / (Math.max(1, s.length) * 0.54))));
export const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function cardFrame(label: string, aria: string, dayTxt: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="${esc(aria)}">
<defs><radialGradient id="gA" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(170 40) scale(640 420)"><stop offset="0" stop-color="#FF6A3D" stop-opacity=".2"/><stop offset="1" stop-color="#FF6A3D" stop-opacity="0"/></radialGradient>
<radialGradient id="gB" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(1090 610) scale(600 380)"><stop offset="0" stop-color="#8B6CF6" stop-opacity=".28"/><stop offset="1" stop-color="#8B6CF6" stop-opacity="0"/></radialGradient>
<pattern id="hat" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-62)"><rect width="1" height="14" fill="#fff" fill-opacity=".035"/></pattern></defs>
<rect width="1200" height="630" fill="#0B0D13"/><rect width="1200" height="630" fill="url(#hat)"/><rect width="1200" height="630" fill="url(#gA)"/><rect width="1200" height="630" fill="url(#gB)"/>
<path d="M48 66 L59 44 L70 66 Z" fill="#8B6CF6"/><text x="80" y="65" font-family="${F_BAR}" font-weight="700" font-size="22" letter-spacing="3.5" fill="#F4F6FA">CALDERA${label ? `<tspan fill="#3DF2FF" dx="12">${esc(label)}</tspan>` : ""}${dayTxt ? `<tspan fill="#F4F6FA" fill-opacity=".7" dx="12">${esc(dayTxt)}</tspan>` : ""}</text>
<text x="1152" y="64" text-anchor="end" font-family="${F_MONO}" font-weight="500" font-size="20" fill="#F4F6FA" fill-opacity=".7">caldera.social</text>
${body}
</svg>`;
}

function band(eyebrow: string, big: string, line1: string, line2: string, btn: string): string {
  return `<polygon points="63,452 1171,452 1151,592 43,592" fill="#8B6CF6" fill-opacity=".18" stroke="#8B6CF6" stroke-width="1.5"/><polygon points="63,452 75,452 55,592 43,592" fill="#8B6CF6"/><text x="100" y="494" font-family="${F_BAR}" font-weight="700" font-size="20" letter-spacing="2.5" fill="#B9A6FF">${esc(eyebrow)}</text>${block(100, 560, big, 72, GOLD)}<text x="600" y="520" font-family="${F_BAR}" font-weight="600" font-size="26" fill="#F4F6FA">${esc(line1)}</text><text x="600" y="552" font-family="${F_BAR}" font-weight="600" font-size="26" fill="#F4F6FA">${esc(line2)}</text><rect x="902" y="497" width="232" height="56" rx="28" fill="#8B6CF6"/><text x="1018" y="533" text-anchor="middle" font-family="${F_BAR}" font-weight="700" font-size="24" letter-spacing="1.5" fill="#fff">${esc(btn)}</text>`;
}

export function challengeCardSvg(v: VsView): string {
  if (v.state === "optout") return cardFrame("", "Caldera", "", "");
  const H = v.handle.toUpperCase(), L = v.login.toUpperCase(), day = dayLabel(v.battleAt).toUpperCase();
  const mono = (x: number, y: number, s: string, extra = "") => `<text x="${x}" y="${y}"${extra} font-family="${F_MONO}" font-weight="500" font-size="20" fill="#F4F6FA" fill-opacity=".6">${esc(s)}</text>`;
  const bar = (x: number, y: number, s: string, size: number, fill: string, extra = "") => `<text x="${x}" y="${y}"${extra} font-family="${F_BAR}" font-weight="700" font-size="${size}" fill="${fill}">${esc(s)}</text>`;

  if (v.state === "after") {
    const r = v.result || { hits: 0, usd: 0, replay: "", fired: 0 };
    const mid = r.usd > 0 ? `TOOK ${money(r.usd)} FROM` : r.hits > 0 ? `LANDED ${hitsWord(r.hits).toUpperCase()} ON` : r.fired > 0 ? "FIRED AT" : "CHALLENGED";
    const sub = `${hitsWord(r.hits).replace(/^./, c => c.toUpperCase())} landed.${v.claimed ? " Dome up." : " No dome, no shots back."}`;
    const stat = (x: number, big: string, size: number, fill: string, lab: string) =>
      `<rect x="${x}" y="96" width="144" height="112" rx="10" fill="#fff" fill-opacity=".055"/>${bar(x + 16, 154, big, size, fill)}<text x="${x + 16}" y="188" font-family="${F_BAR}" font-weight="600" font-size="20" letter-spacing="2" fill="#F4F6FA" fill-opacity=".7">${esc(lab)}</text>`;
    const usd = money(r.usd), usdSize = usd.length > 7 ? 36 : 46;
    const row = (cy: number, col: string, name: string, line: string, amt: string, amtFill: string) =>
      `<circle cx="707" cy="${cy}" r="19" fill="${col}"/>${bar(707, cy + 6.8, name.charAt(0), 20, "#fff", ` text-anchor="middle"`)}<text x="739" y="${cy - 4}" font-family="${F_BAR}" font-weight="700" font-size="28" letter-spacing=".8" fill="#F4F6FA">${esc(cut(name, 20))}</text>${mono(739, cy + 19, line)}${amt ? bar(1152, cy + 11, amt, 36, amtFill, ` text-anchor="end"`) : ""}`;
    const body = [
      block(48, 166, H, fit(H, 100), GOLD),
      `<g transform="translate(48 222) skewX(-8)"><text font-family="${F_SAIRA}" font-weight="900" font-size="54" letter-spacing="1" fill="#F4F6FA">${esc(mid)}</text></g>`,
      block(48, 334, L, fit(L, 100), BLUE),
      mono(48, 388, sub),
      stat(688, String(r.hits), 52, "#F4F6FA", "HITS"),
      v.claimed ? stat(848, "UP", 52, "#3DF2FF", "DOME") : stat(848, "0", 52, "#F4F6FA", "HITS BACK"),
      stat(1008, usd, usdSize, "#FFC83D", "TAKEN"),
      `<text x="688" y="256" font-family="${F_BAR}" font-weight="700" font-size="20" letter-spacing="3" fill="#58B4FF">HEAD TO HEAD</text><rect x="688" y="266" width="464" height="1" fill="#fff" fill-opacity=".14"/>`,
      row(300, "#6D4AE8", H, `${hitsWord(r.hits)} landed`, usd, "#FFC83D"),
      row(356, "#138A6A", L, v.claimed ? "beginner dome" : "no dome, did not fire", v.claimed ? "" : "$0", "#58B4FF"),
      v.claimed ? band("SEE IT HAPPEN", "WATCH THE REPLAY", "Both cities fought.", "The next battle is 20:00 PT.", "WATCH REPLAY")
        : band("SEE IT HAPPEN", "WATCH THE REPLAY", "Claim the city.", "Get a dome. Fire back.", "CLAIM YOUR CITY"),
    ].join("\n");
    return cardFrame("CHALLENGE RESULT", resultLine(v), day, body);
  }

  const on = duel(v), open = v.state === "before" && !v.claimed;
  const body = [
    block(48, 166, H, fit(H, 100), GOLD),
    `<g transform="translate(48 222) skewX(-8)"><text font-family="${F_SAIRA}" font-weight="900" font-size="54" letter-spacing="1" fill="#F4F6FA">CHALLENGED</text></g>`,
    block(48, 334, L, fit(L, 100), BLUE),
    mono(48, 388, "A public GitHub, drawn as a city.") + mono(48, 416, on ? (when(v) === "tonight" ? "It joins tonight's battle." : `It joins the ${dayLabel(v.battleAt)} battle.`) : open ? "The battle starts if they claim it." : v.claimed ? "The city is claimed." : "Nobody claimed it."),
    `<text x="688" y="116" font-family="${F_BAR}" font-weight="700" font-size="20" letter-spacing="3" fill="#FF6A3D">${on ? `FIRES ${onDay(v).toUpperCase()}` : "CHALLENGER"}</text><rect x="688" y="126" width="224" height="1" fill="#fff" fill-opacity=".14"/><text x="928" y="116" font-family="${F_BAR}" font-weight="700" font-size="20" letter-spacing="3" fill="#58B4FF">${on ? "RIVAL" : "CHALLENGED"}</text><rect x="928" y="126" width="224" height="1" fill="#fff" fill-opacity=".14"/>`,
    cityCardSlot(688, 142, "h:" + v.handle, v.challengerTowers ?? 6),
    cityCardSlot(928, 142, "l:" + v.login, v.towers),
    on ? `<path d="M944 260 A96 92 0 0 1 1136 260" fill="#3DF2FF" fill-opacity=".09" stroke="#3DF2FF" stroke-width="2"/>` : "",
    `<text x="688" y="300" font-family="${F_BAR}" font-weight="700" font-size="28" letter-spacing=".8" fill="#F4F6FA">${esc(cut(H, 15))}</text>${mono(688, 326, "member city")}<text x="928" y="300" font-family="${F_BAR}" font-weight="700" font-size="28" letter-spacing=".8" fill="#F4F6FA">${esc(cut(L, 15))}</text>${mono(928, 326, on ? "dome up" : v.claimed ? "claimed" : "not claimed")}`,
    on ? band("NEXT BATTLE", `${whenKept(v).toUpperCase()} 20:00 PT`, "Dome up. Both cities fire.", "Come back to watch.", `WATCH ${onDay(v).toUpperCase()}`)
      : open ? band(`CLAIM BY ${claimBy(v).toUpperCase()}`, "OPEN DUEL", "Claim the city to battle.", "Until then it can't be hit.", "CLAIM YOUR CITY")
      : v.state === "closed" ? band("CLOSED", "NO BATTLE", v.claimed ? "The claim came after" : "Nobody claimed the city", v.claimed ? "the 7 days." : "within 7 days.", "SEE CALDERA")
      : band("CLAIMED", "NO DUEL NOW", "One of the two cities", "is not in the battles.", "SEE CALDERA"),
  ].join("\n");
  return cardFrame("CHALLENGE", cardTitle(v), on ? day : "", body);
}

export async function challengeCard(v: VsView): Promise<Buffer> {
  return toPng(challengeCardSvg(v), 1200, { fontFiles: cardFonts() });
}

// ---------- the member's "Challenge @login" button and create panel ----------
const CB_CSS = `.vs-cb{--bg:#FAFAF7;--raised:#FFFFFF;--line:#E4E4DF;--text:#26262B;--muted:#6B6B73;--strong:#111111;--accent:#6E4FE0;--accent-text:#5A3CD0;--on-accent:#fff;--font-sans:'IBM Plex Sans',system-ui,sans-serif;--font-mono:'IBM Plex Mono',ui-monospace,monospace;display:grid;gap:10px;justify-items:start;font:15px/1.5 var(--font-sans);color:var(--text)}
@media (prefers-color-scheme:dark){.vs-cb{--bg:#111113;--raised:#18181B;--line:#2A2A2F;--text:#E6E6EA;--muted:#8A8A93;--strong:#F7F7FA;--accent:#8B6CF6;--accent-text:#B9A6FF}}
.vs-cb *{box-sizing:border-box}.vs-cb [hidden]{display:none!important}
.vs-cb .vs-go{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:48px;padding:0 22px;border-radius:999px;border:0;background:var(--accent);color:var(--on-accent);font:600 16px/1 var(--font-sans);text-decoration:none;cursor:pointer}
.vs-cb .vs-go[disabled]{opacity:.6;cursor:default}
.vs-cb .vs-go:focus-visible,.vs-cb a:focus-visible,.vs-cb button:focus-visible,.vs-cb input:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.vs-cb .vs-new{width:100%;max-width:440px;padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--raised);color:var(--text);font:15px/1.5 var(--font-sans)}
.vs-cb .vs-new-h{margin:0 0 4px;font:600 17px/1.3 var(--font-sans);color:var(--strong);overflow-wrap:anywhere}
.vs-cb .vs-new-p{margin:0 0 12px;font-size:14px;color:var(--text)}
.vs-cb .vs-new-link{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin:0 0 8px}
.vs-cb .vs-new-link input{min-width:0;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--strong);font:500 14px/1 var(--font-mono)}
.vs-cb .vs-new-link .vs-go{width:auto;min-height:44px;padding:0 18px;font-size:15px}
.vs-cb .vs-new-share{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.vs-cb .vs-new-share a,.vs-cb .vs-new-share button{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--strong);font:500 14px/1 var(--font-sans);text-decoration:none;cursor:pointer}
.vs-cb .vs-left{display:flex;align-items:center;gap:8px;margin:0;padding:12px 0 0;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}
.vs-cb .vs-left i{width:8px;height:8px;border-radius:50%;background:var(--accent)}
.vs-cb .vs-left i.used{background:transparent;border:1px solid var(--muted)}
.vs-cb .vs-left span{margin-left:4px}
.vs-cb .vs-new.full .vs-new-p{margin:0}
.vs-cb .vs-left.pre{padding:0;border-top:0;min-height:20px}
.vs-cb .vs-go[disabled]{background:var(--line);color:var(--muted);opacity:1;cursor:not-allowed}
@media (prefers-reduced-motion:no-preference){.vs-cb .vs-go{transition:filter .12s}.vs-cb .vs-go:hover{filter:brightness(1.08)}}`;

const CB_JS = `(function(s){var root=s.previousElementSibling;if(!root)return;var login=root.dataset.login,go=root.querySelector('[data-vs-go]'),ok=root.querySelector('.vs-new.ok'),full=root.querySelector('.vs-new.full'),busy=false;
function copy(t,text){var done=function(){var was=t.textContent;t.textContent='Copied';setTimeout(function(){t.textContent=was;},1600);};navigator.clipboard?navigator.clipboard.writeText(text).then(done,done):done();}
var pre=root.querySelector('.vs-left.pre');function left(box,n){var p=pre||box.querySelector('.vs-left');if(typeof n!=='number'||n<0||n>3){if(!pre)p.hidden=true;return;}var dots=p.querySelectorAll('i');for(var i=0;i<3;i++)dots[i].className=i<n?'':'used';var t=n?n+' of 3 left today':'No challenges left today. You get 3 more tomorrow.';p.querySelector('span').textContent=t;p.setAttribute('aria-label',n?n+' of 3 challenges left today':t);p.hidden=false;if(n===0)go.disabled=true;}
function fail(msg,n){ok.hidden=true;full.querySelector('.vs-new-h').textContent=msg||'That did not work. Try again.';full.querySelector('.vs-new-p').hidden=n!==0||!!pre;left(full,n);full.hidden=false;}
var sent=false;function seen(){if(sent)return;sent=true;try{fetch('/v1/challenges/seen',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'content-type':'application/json'},body:'{"place":"gh"}'}).catch(function(){});}catch(e){}}
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){for(var i=0;i<es.length;i++)if(es[i].isIntersecting){seen();io.disconnect();return;}},{threshold:0.6});io.observe(go);}else seen();
go.addEventListener('click',function(){if(busy)return;busy=true;go.disabled=true;
fetch('/v1/challenges',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({login:login,place:'gh'})})
.then(function(r){return r.json().catch(function(){return {};});})
.then(function(d){busy=false;go.disabled=false;if(!d||!d.share){fail(d&&d.error,d&&d.left);return;}
var u=String(d.share),txt='I challenged '+login+"'s GitHub city on Caldera. The battle starts when they claim it.";
ok.querySelector('input').value=u.replace(/^https?:\\/\\//,'');ok.querySelector('[data-copy]').dataset.copy=u;
var a=ok.querySelectorAll('a[data-net]');for(var i=0;i<a.length;i++){var n=a[i].dataset.net;a[i].href=n==='x'?'https://twitter.com/intent/tweet?text='+encodeURIComponent(txt)+'&url='+encodeURIComponent(u):n==='li'?'https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(u):'https://bsky.app/intent/compose?text='+encodeURIComponent(txt+' '+u);}
left(ok,d.left);full.hidden=true;ok.hidden=false;go.hidden=true;ok.querySelector('[data-copy]').focus();})
.catch(function(){busy=false;go.disabled=false;fail('');});});
root.addEventListener('click',function(ev){var t=ev.target.closest('[data-copy],[data-vs-share]');if(!t)return;var u=ok.querySelector('[data-copy]').dataset.copy;if(!u)return;
if(t.hasAttribute('data-copy'))copy(t,u);else if(navigator.share)navigator.share({text:'I challenged your GitHub city on Caldera. Claim it within 7 days and we battle:',url:u}).catch(function(){});else copy(t,u);});
})(document.currentScript);`;

/** "Challenge @login" plus the create panel from the design (opens in place, not a modal). Self-contained: own CSS and script. */
export function challengeButton(login: string, left?: number): string {
  const l = esc(login), n = typeof left === "number" ? Math.max(0, Math.min(3, Math.floor(left))) : null;
  const pre = n === null ? "" : `<p class="vs-left pre" aria-label="${n ? `${n} of 3 challenges left today` : "No challenges left today. You get 3 more tomorrow."}">${[0, 1, 2].map(i => `<i${i < n ? "" : ` class="used"`}></i>`).join("")}<span>${n ? `${n} of 3 left today` : "No challenges left today. You get 3 more tomorrow."}</span></p>`;
  return `<style>${CB_CSS}</style><div class="vs-cb" data-login="${l}"${n === null ? "" : ` data-left="${n}"`}>
  <button type="button" class="vs-go" data-vs-go${n === 0 ? " disabled" : ""}>Challenge @${l}</button>
  ${pre}
  <div class="vs-new ok" role="region" aria-label="Challenge link" aria-live="polite" hidden>
    <h3 class="vs-new-h">Your link for @${l} is ready.</h3>
    <p class="vs-new-p">Send them the link. If they claim their city within 7 days, you two fight in the next battle. Until then nobody can hit it.</p>
    <div class="vs-new-link">
      <input type="text" readonly value="" aria-label="Challenge link" onfocus="this.select()">
      <button type="button" class="vs-go" data-copy="">Copy</button>
    </div>
    <div class="vs-new-share">
      <button type="button" data-vs-share>Share</button>
      <a data-net="x" href="#" target="_blank" rel="noopener">Post on X</a>
      <a data-net="li" href="#" target="_blank" rel="noopener">LinkedIn</a>
      <a data-net="bs" href="#" target="_blank" rel="noopener">Bluesky</a>
    </div>
    <p class="vs-left" hidden><i></i><i></i><i></i><span></span></p>
  </div>
  <div class="vs-new full" role="region" aria-label="Challenge" aria-live="polite" hidden>
    <h3 class="vs-new-h"></h3>
    <p class="vs-new-p" hidden>You get 3 more tomorrow.</p>
    <p class="vs-left" hidden><i></i><i></i><i></i><span></span></p>
  </div>
</div><script>${CB_JS}</script>`;
}
