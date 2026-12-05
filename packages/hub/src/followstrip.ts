/** /world strip "From people you follow" (order caldera-follow-button, 12-04; design scratchpad follow-strip/DESIGN.md).
 *  A returning member (new session, 30+ min after the last view) sees what the people they follow added since: public city
 *  growth (commits, merged PRs, releases) and feed posts. Row tap flies the map there (CALDERA_FOCUS), else opens the profile.
 *  Events: follow_strip_view (server, detail = rows shown), follow_strip_click (/v1/ff/ev, detail = handle). */
import { sinceWhen } from "./homesince.js";

export interface FollowRow { handle: string; name: string; avatar: string | null; city: Record<string, number>; posts: number; post: string; last: number }

const esc = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
const num = (v: number) => v.toLocaleString("en-US");
export function growthWords(c: Record<string, number>): string {
  const parts: string[] = [];
  for (const [k, one, many] of [["commit", "commit", "commits"], ["pr", "merged PR", "merged PRs"], ["release", "release", "releases"]] as const)
    if ((c[k] || 0) > 0) parts.push(`${num(c[k]!)} ${c[k] === 1 ? one : many}`);
  return parts.length <= 1 ? parts.join("") : parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
}

export const FF_CSS = `.ff{margin:0 0 12px;min-width:0;max-width:100%;font-family:var(--font-body,'IBM Plex Sans',system-ui,sans-serif);color:var(--text,#C9CED8)}
.ff[hidden]{display:none}
.ff-h{display:flex;align-items:center;gap:8px;height:28px;margin:0 0 8px;min-width:0}
.ff-t{margin:0;font:500 15px/1.2 var(--font-body,'IBM Plex Sans',system-ui,sans-serif);color:var(--text-strong,#F4F6FA);white-space:nowrap}
.ff-w,.ff-more{font-size:13.5px;line-height:1.2;color:var(--text-muted,#8A93A3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ff-more{flex:none}
.ff-x{margin-left:auto;flex:none;position:relative;display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--text-muted,#8A93A3);cursor:pointer;transition:background-color .15s ease,color .15s ease}
.ff-x::before{content:"";position:absolute;inset:-8px}
.ff-x:hover{background:var(--bg-raised,#1A1F29);color:var(--text-strong,#F4F6FA)}
.ff-l{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;min-width:0}
.ff-i{min-width:0}
.ff-r{display:flex;align-items:center;gap:10px;box-sizing:border-box;height:60px;padding:0 10px 0 12px;border:1px solid var(--line,rgba(244,246,250,.08));border-radius:var(--radius-lg,14px);background:var(--bg-raised,#1A1F29);color:inherit;text-decoration:none;cursor:pointer;min-width:0;transition:border-color .15s ease,background-color .15s ease}
.ff-r:hover{border-color:rgba(244,246,250,.18)}
.ff-r:hover .ff-c{color:var(--text-strong,#F4F6FA)}
.ff-r:active{background:var(--bg,#11151C)}
.ff-a{flex:none;width:28px;height:28px;border-radius:50%;object-fit:cover;background:var(--bg,#11151C)}
.ff-a0{display:grid;place-items:center;font:500 13px/1 var(--font-body,'IBM Plex Sans',system-ui,sans-serif);color:var(--text-strong,#F4F6FA);background:rgba(244,246,250,.10)}
.ff-b{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.ff-m,.ff-s{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ff-m{font-size:15px;line-height:20px;color:var(--text-strong,#F4F6FA);font-variant-numeric:tabular-nums}
.ff-n{font-weight:500}
.ff-g{color:var(--text-muted,#8A93A3);font-size:13.5px}
.ff-s{font-size:13.5px;line-height:18px;color:var(--text-muted,#8A93A3);font-variant-numeric:tabular-nums}
.ff-c{flex:none;color:var(--text-muted,#8A93A3);transition:color .15s ease}
.ff-r:focus-visible,.ff-x:focus-visible{outline:2px solid var(--accent,#3DF2FF);outline-offset:2px}
@media (max-width:1100px){.ff-l{grid-template-columns:repeat(2,minmax(0,1fr))}.ff-l .ff-i:nth-child(n+3){display:none}}
@media (max-width:720px){.ff{margin:0 -20px 10px}.ff-h{padding:0 20px}
.ff-l{display:flex;gap:8px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scroll-padding:0 20px;padding:0 20px 2px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.ff-l::-webkit-scrollbar{display:none}
.ff-l .ff-i,.ff-l .ff-i:nth-child(n+3){display:block;flex:0 0 264px;scroll-snap-align:start}
.ff-l .ff-i:only-child{flex-basis:100%}
.ff-w{display:none}}
@media (max-width:699px){.ff{margin:0 -12px 10px}.ff-h{padding:0 12px}.ff-l{scroll-padding:0 12px;padding:0 12px 2px}}
@media (prefers-reduced-motion:reduce){.ff-r,.ff-x,.ff-c{transition:none}}`;

export const FF_JS = `(function(){var s=document.getElementById('ff');if(!s)return;var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function beacon(h){try{navigator.sendBeacon('/v1/ff/ev',JSON.stringify({ev:'click',h:h}))}catch(e){}}
s.addEventListener('click',function(e){var t=e.target;
while(t&&t!==s){if(t.className&&String(t.className).indexOf('ff-x')>-1){s.hidden=true;var st=document.getElementById('stage');if(st){if(!st.hasAttribute('tabindex'))st.setAttribute('tabindex','-1');try{st.focus({preventScroll:true})}catch(_){}}return}
if(t.getAttribute&&t.getAttribute('data-ff')!==null)break;t=t.parentNode}
if(!t||t===s)return;var h=t.getAttribute('data-ff');beacon(h);
if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0)return;
var ok=false;try{ok=typeof window.CALDERA_FOCUS==='function'&&window.CALDERA_FOCUS(h)===true}catch(_){ok=false}
if(!ok)return;e.preventDefault();var stage=document.getElementById('stage');
if(stage&&stage.scrollIntoView){try{stage.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'})}catch(_){stage.scrollIntoView(true)}}})})();`;

const X = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg>`;
const CHEV = `<svg class="ff-c" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

/** the strip and the follow_strip_view detail ("rows/people with news"); empty html when nobody followed added anything */
export function followStrip(rows: FollowRow[], since: number, now = Date.now()): { html: string; detail: string } {
  if (!rows.length) return { html: "", detail: "" };
  const show = rows.slice(0, 4), more = rows.length - show.length;
  const items = show.map(r => {
    const name = r.name.trim() || "@" + r.handle, g = growthWords(r.city), title = r.post.length > 80 ? r.post.slice(0, 79) + "…" : r.post;
    const posted = r.posts ? `Posted: ${title}` : "";
    const main = `<span class="ff-n">${esc(name)}</span>${g && posted ? `<span class="ff-g"> · ${esc(g)}</span>` : ""}`;
    const second = posted || g;
    const aria = `${name}: ${[g, posted].filter(Boolean).join("; ")}. Show on the map`;
    const av = r.avatar ? `<img class="ff-a" src="${esc(r.avatar)}" alt="" width="28" height="28" loading="lazy" decoding="async">`
      : `<span class="ff-a ff-a0" aria-hidden="true">${esc(name.replace(/^@/, "").charAt(0).toUpperCase())}</span>`;
    return `<li class="ff-i"><a class="ff-r" href="/@${esc(r.handle)}/" data-ff="${esc(r.handle)}" aria-label="${esc(aria)}">${av}<span class="ff-b"><span class="ff-m">${main}</span><span class="ff-s">${esc(second)}</span></span>${CHEV}</a></li>`;
  }).join("");
  const w = sinceWhen(now - since);
  const html = `<style>${FF_CSS}</style><section class="ff" id="ff" aria-label="From people you follow"><div class="ff-h"><h2 class="ff-t">From people you follow</h2>${w ? `<span class="ff-w">since ${esc(w)}</span>` : ""}${more > 0 ? `<span class="ff-more">and ${num(more)} more</span>` : ""}<button type="button" class="ff-x" aria-label="Hide for this visit" title="Hide for this visit">${X}</button></div><ul class="ff-l" role="list">${items}</ul></section><script>${FF_JS}</script>`;
  return { html, detail: `${show.length}/${rows.length}` };
}
