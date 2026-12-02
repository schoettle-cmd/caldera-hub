/** Home strip "Run Claude Code agents? See them all in Orpheus" for developer members (order 20261201-2346,
 *  caldera-orpheus-card-for-devs; Fable design scratchpad orpheus-badge-card/DESIGN.md section 2). The server decides when it
 *  shows (developer or no kind, Orpheus not linked, no connect-source card on the page, 24 h after sign-up, not dismissed,
 *  fewer than 5 days shown) and counts card_shown / card_click (/go/orpheus?from=home) / card_dismiss. */
import { mark } from "./fleet";
const esc = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
export const OC_CSS = `<style>.oc{display:flex;align-items:center;gap:16px;margin:-24px 0 40px;padding:16px 20px;border:1px solid var(--line);border-radius:var(--radius-lg);background:var(--bg-raised)}
.oc-m{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:color-mix(in srgb,var(--accent) 16%,var(--bg-raised));color:var(--accent-text,var(--accent))}
.oc-t{flex:1;min-width:0}
.oc h2{margin:0 0 2px;font:600 16px/1.35 var(--font-body,inherit);color:var(--text-strong);text-wrap:balance}
.oc p{margin:0;max-width:64ch;font-size:14.5px;line-height:1.5;color:var(--text)}
.oc-a{flex:none;display:flex;align-items:center;gap:4px}
.oc-go{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 18px;border:1px solid var(--line-strong);border-radius:999px;color:var(--text-strong);font-size:14px;font-weight:600;white-space:nowrap;text-decoration:none;transition:background-color .15s ease}
.oc-go:hover{background:color-mix(in srgb,var(--text-strong) 8%,transparent)}
.oc-no{margin:0}
.oc-no button{min-height:44px;padding:0 12px;border:0;background:none;color:var(--text);font:inherit;font-size:14px;font-weight:600;white-space:nowrap;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.oc-no button:hover{color:var(--text-strong)}
.oc :is(a,button):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:900px){.oc{margin-top:0}.pm~.oc{margin-top:-24px}}
@media (max-width:620px){.oc{flex-wrap:wrap;gap:12px;padding:16px}.oc-t{flex:1 1 0}.oc-a{flex:1 1 100%;gap:8px}.oc-go{flex:1}}
@media (prefers-reduced-motion:reduce){.oc-go{transition:none}}</style>`;
const OC_JS = `<script>(function(){if(!window.fetch)return;var f=document.querySelector('#orpheus-home .oc-no');if(!f)return;
f.addEventListener('submit',function(ev){ev.preventDefault();
fetch(f.action,{method:'POST',headers:{accept:'application/json'},credentials:'same-origin'}).then(function(){
var s=document.getElementById('orpheus-home'),b=document.getElementById('battle');if(s)s.remove();
if(b){b.setAttribute('tabindex','-1');b.focus()}}).catch(function(){f.submit()})})})();</script>`;
export function orpheusHomeCard(handle: string): string {
  return `${OC_CSS}<section class="oc" id="orpheus-home" aria-labelledby="oc-h">
<span class="oc-m">${mark(18)}</span>
<div class="oc-t"><h2 id="oc-h">Run Claude Code agents? See them all in Orpheus</h2>
<p>One board for every Claude Code agent and account you run. Link it and your Caldera profile shows your fleet.</p></div>
<div class="oc-a"><a class="oc-go" href="/go/orpheus?from=home&amp;h=${esc(encodeURIComponent(handle))}" target="_blank" rel="noopener">See Orpheus<span aria-hidden="true">&rarr;</span></a>
<form class="oc-no" method="post" action="/v1/home/orpheus-dismiss"><button type="submit">Not now</button></form></div>
</section>${OC_JS}`;
}
/** the show rule's own state: dismissed for good, or 5 different days shown. `day` = the LA day of this view */
export function orpheusCardDue(row: { dismissed: number; days: number; last_day: string | null } | undefined, day: string): boolean {
  if (!row) return true; if (row.dismissed) return false;
  return row.days < 5 || row.last_day === day;
}
