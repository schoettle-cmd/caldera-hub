/** Home card "Builders to meet" (daily feature caldera-people-to-meet, 12-01; Fable design scratchpad people-to-meet/DESIGN.md).
 *  Up to 3 suggested members with a one-tap Follow. The server logs suggest_shown (render) and suggest_connect (POST ?src=home). */
import { hiRowParts, PM_HI_CSS, PM_HI_JS } from "./homesayhi.js";
import { iaRowParts, PM_IA_CSS, PM_IA_JS, type IaState } from "./homeintro.js";
export interface PmCand { id: string; handle: string; name?: string | null; headline?: string | null; avatar?: string | null; why?: string; score?: number; tags?: string[]; kind?: string; place?: string; topic?: string; group?: string }
export interface PmPerson { handle: string; label: string; initial: string; reason: string; avatar: string | null; starters: string[] }
const esc = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
const KIND: Record<string, string> = { developer: "Also a developer", designer: "Also a designer", business: "Also building a business" };
/** A small stable random number in [0,1) from a string (viewer + date), so a reload shows the same people. */
function seeded(seed: string) { let h = 2166136261; for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
/** Rank the suggestions for the home card: the base score, plus shared "what you're building" tags, plus the same kind.
 *  The 3 are drawn from the top 9 with a per-viewer, per-day seed (look-check 12-01 F1: the same people were on most cards).
 *  Reason per row (Fable 12-01): shared group, an unused shared tag, same kind, headline, the scorer's line, @handle; never the same line twice. */
const nice = (t: string) => t.length <= 3 ? t.toUpperCase() : t;
const KW: Record<string, string> = { developer: "developer", designer: "designer", business: "founder" };
/** "Say hi" (order caldera-say-hi-starters, 12-05): 3 editable first lines from what the two members share, public fields only:
 *  1 place (both gave the same city), 2 work (a shared "what you're building" tag, else the same kind), 3 interest (a shared
 *  topic or group). A plain fallback fills any slot that has nothing shared; never the same line twice; each at most 90 chars. */
export function sayHiStarters(c: PmCand, myKind = ""): string[] {
  const cut = (s: string) => s.length > 90 ? s.slice(0, 89).replace(/\s+\S*$/, "") + "\u2026" : s;
  const tag = (c.tags || [])[0], topic = c.topic && (!tag || c.topic.toLowerCase() !== tag.toLowerCase()) ? c.topic : "", kw = KW[c.kind || ""];
  const place = c.place ? `Hi! I see you're in ${c.place} too. What are you building there?` : "";
  const work = tag ? `Hey, we're both building with ${nice(tag)}. What are you working on now?` : myKind && c.kind === myKind && kw ? `Hi from a fellow ${kw}! What are you working on right now?` : "";
  const like = topic ? `Hi! We're both into ${nice(topic)}. Any project you'd point me to?` : c.group ? `Hi from a fellow ${c.group} member! How did you find it?` : "";
  const fb = ["Hi! Caldera suggested we meet. What are you building these days?", "Hey! What's the project you're most excited about right now?", "Hi! I'm new to meeting builders here. What brought you to Caldera?"];
  const out: string[] = []; for (const l of [place, work, like, ...fb]) if (l && !out.includes(cut(l)) && out.length < 3) out.push(cut(l));
  return out;
}
export function pickPeople(cands: PmCand[], myKind = "", n = 3, seed = ""): PmPerson[] {
  const same = (c: PmCand) => !!myKind && !!c.kind && c.kind === myKind;
  let top = cands.map(c => ({ c, s: (c.score || 0) + 3 * Math.min(2, c.tags?.length || 0) + (same(c) ? 1 : 0) })).sort((a, b) => b.s - a.s).slice(0, 9);
  if (seed && top.length > n) { const r = seeded(seed); top = top.map(x => ({ x, k: r() })).sort((a, b) => a.k - b.k).slice(0, n).map(y => y.x).sort((a, b) => b.s - a.s); }
  const picked = top.slice(0, n).map(x => x.c), usedTags = new Set<string>(), lines = new Set<string>();
  return picked.map(c => {
    const name = String(c.name || "").trim(), label = name || "@" + c.handle, head = String(c.headline || "").trim();
    const why = c.why && c.why !== "On Caldera" ? c.why : "", tag = (c.tags || []).find(t => !usedTags.has(t.toLowerCase()));
    let reason = /^Also (in|based in) /.test(why) ? why : tag ? `Also into ${tag}` : same(c) && KIND[c.kind!] ? KIND[c.kind!] : head || why || "@" + c.handle;
    if (lines.has(reason)) reason = head && !lines.has(head) ? head : "@" + c.handle;
    if (reason === `Also into ${tag}`) usedTags.add(tag!.toLowerCase());
    lines.add(reason);
    return { handle: c.handle, label, initial: (name || c.handle).charAt(0).toUpperCase(), reason, avatar: c.avatar || null, starters: sayHiStarters(c, myKind) };
  });
}
export const PM_CSS = `<style>.pm{margin:-24px 0 40px;padding:24px 28px 20px;border:1px solid var(--line-strong);border-radius:var(--radius-lg);background:var(--bg-raised)}
.cs~.pm{margin-top:0}.cs:has(~.pm){margin-bottom:16px}
.pm h2{margin:0 0 4px;font:600 20px/1.25 var(--font-display);color:var(--text-strong)}
.pm-sub{margin:0 0 16px;font-size:14.5px;line-height:1.5;color:var(--text)}
.pm-l{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:4px 32px}
.pm-p{display:flex;align-items:center;gap:12px;min-width:0;min-height:60px}
.pm-av{position:relative;flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;overflow:hidden;background:color-mix(in srgb,var(--accent) 16%,var(--bg-raised));color:var(--accent-text,var(--accent));font:600 17px/1 var(--font-display);text-decoration:none}
.pm-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--bg-raised)}
.pm-t{flex:1;min-width:0}
.pm-n{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15.5px;font-weight:600;line-height:1.3;color:var(--text-strong);text-decoration:none}
.pm-n:hover{text-decoration:underline;text-underline-offset:3px}
.pm-y{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin:2px 0 0;font-size:13.5px;line-height:1.4;color:var(--text-muted)}
.pm-p[data-err] .pm-y{color:var(--text-strong)}
.pm-f{flex:none;margin:0}
.pm-b{position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:100px;min-height:36px;padding:0 16px;border:1px solid var(--line-strong);border-radius:999px;background:transparent;color:var(--text-strong);font:inherit;font-size:14px;font-weight:600;white-space:nowrap;cursor:pointer;transition:border-color .12s ease,color .12s ease,opacity .12s ease}
.pm-b::after{content:"";position:absolute;inset:-5px 0}
.pm-b:hover{border-color:var(--accent)}
.pm-b:active{transform:scale(.97)}
.pm-b[aria-busy]{opacity:.55;cursor:default}
.pm-p[data-done] .pm-b,.pm-p[data-done] .pm-b:hover{border-color:var(--line);color:var(--text-muted);cursor:default;transform:none}
.pm :is(a,button):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.pm-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:900px){.pm{margin-top:0}}
@media (max-width:620px){.pm{padding:18px 16px 10px}.pm h2{font-size:19px}}
@media (prefers-reduced-motion:reduce){.pm-b{transition:none}}</style>`;
const PM_JS = `<script>(function(){if(!window.fetch)return;var c=document.getElementById('people-to-meet');if(!c)return;var live=c.querySelector('.pm-live');
c.addEventListener('submit',function(ev){var f=ev.target;if(!f.classList||!f.classList.contains('pm-f'))return;ev.preventDefault();
var b=f.querySelector('button'),li=f.closest('.pm-p'),y=li.querySelector('.pm-y'),h=li.getAttribute('data-h');
if(b.getAttribute('aria-disabled')==='true')return;
b.setAttribute('aria-disabled','true');b.setAttribute('aria-busy','true');
function fail(){b.removeAttribute('aria-disabled');b.removeAttribute('aria-busy');li.setAttribute('data-err','');y.textContent='That did not work. Try again.';live.textContent='Could not follow @'+h+'. Try again.'}
fetch(f.action,{method:'POST',headers:{accept:'application/json'},credentials:'same-origin'})
.then(function(r){return r.json().then(function(j){return r.ok&&j&&j.ok?j:null})})
.then(function(j){if(!j)return fail();var fr=j.state==='friends';
b.removeAttribute('aria-busy');li.removeAttribute('data-err');li.setAttribute('data-done',fr?'friends':'following');
b.textContent=fr?'Friends':'Following';b.setAttribute('aria-label',(fr?'Friends with @':'Following @')+h);
y.textContent=fr?'You follow each other now':'Friends when they follow back';
live.textContent=fr?'You and @'+h+' are friends now.':'You follow @'+h+'. You are friends when they follow back.'})
.catch(fail)})})();</script>`;
/** ia: "Ask for an intro" per row (homeintro.ts); state per handle (an open ask, or the no-JS 303 flash) */
export function peopleCard(people: PmPerson[], ia?: { state: (handle: string) => IaState }): string {
  if (!people.length) return "";
  const rows = people.map((p, n) => { const u = encodeURIComponent(p.handle), lab = esc(p.label), st = ia ? ia.state(p.handle) : "", ip = ia ? iaRowParts({ handle: p.handle, n, state: st }) : { ask: "", tail: "" }; const hi = hiRowParts({ handle: p.handle, n, starters: p.starters || [] });
    return `<li class="pm-p" data-h="${esc(p.handle)}"${st ? ` data-ia="${st}"` : ""}><a class="pm-av" href="/@${u}/" aria-hidden="true" tabindex="-1">${esc(p.initial)}${p.avatar ? `<img src="${esc(p.avatar)}" alt="" width="44" height="44" loading="lazy" onerror="this.remove()">` : ""}</a>
<div class="pm-t"><a class="pm-n" href="/@${u}/" title="${lab}">${lab}</a><p class="pm-y">${esc(p.reason)}</p><div class="pm-hi-acts">${hi.trigger}${ip.ask}</div></div>
<form class="pm-f" method="post" action="/v1/friend/${u}?src=home"><button class="pm-b" type="submit" aria-label="Follow ${lab}">Follow</button></form>${ip.tail}${hi.tail}</li>`; }).join("\n");
  return `${PM_CSS}<section class="pm" id="people-to-meet" aria-labelledby="pm-h">
<h2 id="pm-h">${people.length === 1 ? "A builder to meet" : "Builders to meet"}</h2>
<p class="pm-sub">Follow each other and you're friends.</p>
<ul class="pm-l">
${rows}
</ul>
<p class="pm-live" role="status" aria-live="polite"></p>
</section>${PM_JS}${ia ? `<style>${PM_IA_CSS}</style>${PM_IA_JS}` : ""}<style>${PM_HI_CSS}</style>${PM_HI_JS}`;
}
