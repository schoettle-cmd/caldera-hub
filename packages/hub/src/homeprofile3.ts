/** Home card "Who should you meet here" (order caldera-profile-three-fields-prompt, PS slot 12-02 h21). Design: Opus sub-agent in place of
 *  Fable (out of quota; MB 12-03, memory opus_when_fable_limit), scratchpad profile-three/DESIGN.md. 3 optional answers that feed
 *  Builders to meet: what you build (tags), where you're based (place), who you want to meet (member kinds). */
export interface P3Answers { build: string[]; place: string; meet: string[]; city: boolean }
const p3Esc = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
export const P3_KINDS = ["developer", "designer", "business"];
export const P3_CHIPS: Record<string, string[]> = { developer: ["AI agents", "Developer tools", "Web apps", "iOS apps", "Open source", "Games"], designer: ["Product design", "UI design", "Brand", "Design systems", "Motion", "Illustration"], business: ["SaaS", "AI products", "E-commerce", "Marketplaces", "Consumer apps", "Fintech"] };
export const P3_ERR: Record<string, string> = { empty: "Fill in at least one, or tap Skip.", tags: "Use 5 or fewer, separated by commas.", long: "Each answer can be up to 32 characters. Places up to 60.", server: "That did not save. Try again." };
/** check and clean a POST; error code or the answers */
export function p3Parse(f: { build?: string; place?: string; meet?: string[]; show?: string | null }): { error: string } | { ok: P3Answers } {
  const raw = String(f.build || "").split(",").map(s => s.trim()).filter(Boolean), seen = new Set<string>(), build: string[] = [];
  for (const t of raw) { if (t.length > 32) return { error: "long" }; const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); build.push(k); } }
  if (build.length > 5) return { error: "tags" };
  const place = String(f.place || "").trim().replace(/\s+/g, " "); if (place.length > 60) return { error: "long" };
  const meet = [...new Set((f.meet || []).map(String).filter(k => P3_KINDS.includes(k)))];
  if (!build.length && !place && !meet.length) return { error: "empty" };
  return { ok: { build, place, meet, city: !!place && String(f.show || "") === "1" } };   // the city page opt-in counts only with a place
}
/** the 6 chips: up to 3 of the member's own topics, then the list for the kind */
export function p3Chips(own: string[], kind: string): string[] {
  const out: string[] = [], seen = new Set<string>();
  for (const t of [...own.slice(0, 3), ...(P3_CHIPS[kind] || P3_CHIPS.developer)]) { const k = t.toLowerCase(); if (!t || seen.has(k)) continue; seen.add(k); out.push(t); if (out.length >= 6) break; }
  return out;
}
export function p3Card(o: { chips: string[]; err?: string; v?: { build: string; place: string; meet: string[]; show?: boolean }; gh?: boolean }): string {
  const chips = o.chips.map(t => `<button type="button" class="p3-c" aria-pressed="false" data-t="${p3Esc(t)}">${p3Esc(t)}</button>`).join("");
  const err = o.err ? p3Esc(P3_ERR[o.err] || P3_ERR.server) : "";
  const v = { build: p3Esc(o.v?.build || ""), place: p3Esc(o.v?.place || ""), meet: o.v?.meet || [] };
  return P3_CSS + `<section class="p3" id="profile-three" aria-labelledby="p3-h">
<h2 id="p3-h">Who should you meet here</h2>
<p class="p3-sub">Answer any of these and Builders to meet picks people who share them. Each one is optional.</p>
<form class="p3-f" method="post" action="/v1/home/profile3" novalidate>${o.gh ? `<p class="p3-gh p3-wide">Filled in from your GitHub profile. Change anything, then save.</p><input type="hidden" name="prefill" value="gh">` : ""}
<div class="p3-q p3-wide"><label for="p3-build">What you build</label>
<input id="p3-build" name="build" type="text" value="${v.build}" maxlength="200" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="e.g. AI agents, iOS apps" aria-describedby="p3-build-h">
<p class="p3-h" id="p3-build-h">Up to 5, separated by commas</p>
<div class="p3-chips" role="group" aria-label="Suggestions" hidden>${chips}</div></div>
<div class="p3-q"><label for="p3-place">Where you're based</label>
<input id="p3-place" name="place" type="text" value="${v.place}" maxlength="60" autocomplete="address-level2" placeholder="e.g. Berlin" aria-describedby="p3-place-h">
<p class="p3-h" id="p3-place-h">A city or region. Members based in the same place may see it in their suggestions. It goes on a public page only if you tick the box below.</p>
<label class="p3-opt"><input type="checkbox" id="p3-show" name="show" value="1"${o.v?.show ? " checked" : ""} aria-describedby="p3-show-h"><span>Show me on my city's page</span></label>
<p class="p3-h p3-opt-h" id="p3-show-h">Anyone can see that page. It lists only members who tick this box, and only once 3 or more in your city do.</p></div>
<fieldset class="p3-q"><legend>Who you want to meet</legend><div class="p3-m">
<label><input type="checkbox" name="meet[]" value="developer"${v.meet.includes("developer")?" checked":""}><span>Developers</span></label>
<label><input type="checkbox" name="meet[]" value="designer"${v.meet.includes("designer")?" checked":""}><span>Designers</span></label>
<label><input type="checkbox" name="meet[]" value="business"${v.meet.includes("business")?" checked":""}><span>Company builders</span></label></div></fieldset>
<p class="p3-err" role="alert">${err}</p>
<div class="p3-foot"><button class="btn" type="submit">Save</button></div>
</form>
<form class="p3-no" method="post" action="/v1/home/profile3-skip"><button type="submit">Skip</button></form>
<p class="p3-live" role="status" aria-live="polite"></p>
</section>` + P3_JS;
}
export const P3_CSS = `<style>.p3{position:relative;margin:-24px 0 40px;padding:24px 28px 20px;border:1px solid var(--line-strong);border-radius:var(--radius-lg);background:var(--bg-raised)}
.sl~.p3{margin-top:0}.sl:has(~.p3){margin-bottom:16px}
.p3 h2{margin:0 0 4px;font:600 20px/1.25 var(--font-display);color:var(--text-strong);padding-right:72px}
.p3-sub{margin:0 0 20px;max-width:60ch;font-size:14.5px;line-height:1.5;color:var(--text)}
.p3-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 28px;margin:0}
.p3-wide,.p3-err,.p3-foot{grid-column:1/-1}
.p3-gh{margin:0;font-size:13.5px;line-height:1.45;color:var(--text-muted)}
.p3-q{min-width:0;margin:0;padding:0;border:0}
.p3 label[for],.p3 legend{display:block;margin:0 0 8px;padding:0;font-size:14.5px;font-weight:600;color:var(--text-strong)}
.p3 input[type=text]{box-sizing:border-box;width:100%;min-height:44px;padding:10px 12px;border:1px solid var(--line-strong);border-radius:10px;background:var(--bg);color:var(--text-strong);font:15px/1.4 var(--font-body)}
.p3 input[type=text]::placeholder{color:var(--text-muted)}
.p3 input[type=text]:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}
.p3-h{margin:6px 0 0;font-size:13.5px;line-height:1.45;color:var(--text-muted)}
.p3-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.p3-c{position:relative;min-height:32px;padding:0 12px;border:1px solid var(--line-strong);border-radius:999px;background:transparent;color:var(--text);font:13px/1 var(--font-mono);cursor:pointer;transition:border-color .12s ease,background-color .12s ease,color .12s ease}
.p3-c::after{content:"";position:absolute;inset:-6px 0}
.p3-c:hover{border-color:var(--accent)}
.p3-c[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft);color:var(--text-strong)}
.p3-m{display:flex;flex-wrap:wrap;gap:8px}
.p3-m label{position:relative;display:inline-flex;cursor:pointer}
.p3-m input{position:absolute;opacity:0;width:1px;height:1px}
.p3-m span{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border:1px solid var(--line-strong);border-radius:999px;font-size:14px;font-weight:600;color:var(--text);transition:border-color .12s ease,background-color .12s ease}
.p3-m label:hover span{border-color:var(--accent)}
.p3-m input:checked+span{border-color:var(--accent);background:var(--accent-soft);color:var(--text-strong)}
.p3-m input:focus-visible+span{outline:2px solid var(--accent);outline-offset:2px}
.p3-err{margin:0;font-size:14px;color:var(--danger)}.p3-err:empty{display:none}
.p3-foot{display:flex;align-items:center;gap:8px 20px;flex-wrap:wrap;padding-top:4px}
.p3-foot .btn{min-width:120px;justify-content:center;border:0;font:inherit;font-weight:600;cursor:pointer}
.p3-foot .btn[aria-busy]{opacity:.6;cursor:default}
.p3-foot p{margin:0;font-size:13.5px;color:var(--text-muted)}
.p3-no{position:absolute;top:14px;right:16px;margin:0}
.p3-no button{min-height:44px;padding:0 12px;border:0;background:none;color:var(--text);font:inherit;font-size:14px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.p3-no button:hover{color:var(--text-strong)}
.p3 :is(a,button):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.p3-done p{margin:0;font-size:14.5px;line-height:1.5;color:var(--text)}.p3-done a{color:var(--accent-text,var(--accent))}
.p3-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.p3-opt{display:flex;align-items:center;gap:10px;min-height:44px;margin:8px 0 0;cursor:pointer;font-size:14.5px;line-height:1.35;color:var(--text-strong)}
.p3-opt input{flex:none;width:20px;height:20px;margin:0;accent-color:var(--accent);cursor:pointer}
.p3-opt input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.p3-opt-h{margin-top:0;padding-left:30px}
.p3-opt.p3-off{cursor:default;color:var(--text-muted)}
.p3-opt.p3-off input{cursor:default}
@media (max-width:900px){.p3{margin-top:0}}
@media (max-width:620px){.p3-opt-h{padding-left:0}.p3{padding:18px 16px 16px}.p3 h2{font-size:19px}.p3-f{grid-template-columns:minmax(0,1fr)}.p3 input[type=text]{font-size:16px}
.p3-no{top:8px;right:4px}.p3-foot{flex-direction:column;align-items:stretch;text-align:center}.p3-foot .btn{width:100%}}
@media (prefers-reduced-motion:reduce){.p3-c,.p3-m span{transition:none}}</style>`;
export const P3_JS = `<script>(function(){if(!window.fetch)return;var c=document.getElementById('profile-three');if(!c)return;
var f=c.querySelector('.p3-f'),inp=c.querySelector('#p3-build'),box=c.querySelector('.p3-chips'),err=c.querySelector('.p3-err'),live=c.querySelector('.p3-live'),sk=c.querySelector('.p3-no');
function tags(){return inp.value.split(',').map(function(s){return s.trim()}).filter(Boolean)}
function sync(){var t=tags().map(function(s){return s.toLowerCase()});box.querySelectorAll('.p3-c').forEach(function(b){b.setAttribute('aria-pressed',t.indexOf(b.getAttribute('data-t').toLowerCase())>-1?'true':'false')})}
box.hidden=false;sync();inp.addEventListener('input',sync);
var pl=f.querySelector('#p3-place'),sh=f.querySelector('#p3-show'),opt=sh&&sh.closest('.p3-opt');
function gate(){if(!sh)return;var on=!!pl.value.trim();sh.disabled=!on;if(!on)sh.checked=false;opt.classList.toggle('p3-off',!on)}
gate();pl.addEventListener('input',gate);
box.addEventListener('click',function(ev){var b=ev.target.closest('.p3-c');if(!b)return;var t=tags(),k=b.getAttribute('data-t'),i=t.map(function(s){return s.toLowerCase()}).indexOf(k.toLowerCase());
if(i>-1)t.splice(i,1);else if(t.length>=5){err.textContent='Up to 5. Remove one first.';return}else t.push(k);
err.textContent='';inp.value=t.join(', ');sync()});
var MSG={empty:'Fill in at least one, or tap Skip.',tags:'Use 5 or fewer, separated by commas.',long:'Each answer can be up to 32 characters. Places up to 60.',server:'That did not save. Try again.'};
f.addEventListener('submit',function(ev){ev.preventDefault();var s=f.querySelector('.btn');if(s.getAttribute('aria-busy'))return;
if(!tags().length&&!f.place.value.trim()&&!f.querySelector('input[name="meet[]"]:checked')){err.textContent=MSG.empty;return}
if(tags().length>5){err.textContent=MSG.tags;inp.focus();return}
s.setAttribute('aria-busy','true');err.textContent='';
fetch(f.action,{method:'POST',body:new URLSearchParams(new FormData(f)),headers:{accept:'application/json'},credentials:'same-origin'})
.then(function(r){return r.json()}).then(function(j){s.removeAttribute('aria-busy');
if(!j||!j.ok){err.textContent=MSG[j&&j.error]||MSG.server;return}
c.classList.add('p3-done');c.innerHTML='<h2 id="p3-h" tabindex="-1">Saved</h2><p>Builders to meet now uses your answers. <a href="/?from=p3#people-to-meet">See who to meet</a></p><p class="p3-live" role="status"></p>';
c.querySelector('h2').focus()})
.catch(function(){f.submit()})});
if(sk)sk.addEventListener('submit',function(ev){ev.preventDefault();
fetch(sk.action,{method:'POST',headers:{accept:'application/json'},credentials:'same-origin'}).then(function(){var b=document.getElementById('battle');c.remove();if(b){b.setAttribute('tabindex','-1');b.focus()}}).catch(function(){sk.submit()})})})();</script>`;

/** GitHub prefill (order caldera-github-prefill-profile, 12-06): place from the public GitHub location, build from the top repo topics */
export function p3Prefill(props: unknown, topics: string[]): { build: string; place: string; meet: string[] } | null {
  const loc = Array.isArray(props) ? String((props.find((x: any) => Array.isArray(x) && x[0] === "Location") || [])[1] || "").trim().replace(/\s+/g, " ").slice(0, 60) : "";
  const build = topics.map(t => String(t).trim()).filter(t => t && t.length <= 32).slice(0, 3).join(", ");
  return loc || build ? { build, place: loc, meet: [] } : null;
}
