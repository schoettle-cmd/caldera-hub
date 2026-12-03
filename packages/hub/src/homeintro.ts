/** "Ask for an intro" UI (order caldera-ask-for-intro, PS slot 12-03 h09). Design: Opus sub-agent in place of Fable (out of quota;
 *  MB 12-03), scratchpad ask-intro/DESIGN.md. Sender part rides on the "Builders to meet" rows (homepeople.ts); the recipient
 *  card shows the open asks on the signed-in home. In-app only: no email. */
const iaEsc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
/** the note: text only, one line, at most 140 characters */
export function iaNote(v: unknown): string {
  const bad = (n: number) => n < 32 || n === 127 || (n >= 0x200b && n <= 0x200f) || n === 0x2028 || n === 0x2029 || (n >= 0x202a && n <= 0x202e);
  return [...String(v ?? "")].map(ch => bad(ch.codePointAt(0)!) ? " " : ch).join("").replace(/\s+/g, " ").trim().slice(0, 140);
}
export type IaState = "" | "sent" | "pending" | "cap" | "new" | "err";
/** sender status line for a state (no-JS 303 flash and render) */
export function iaMsg(st: IaState, h: string): string {
  return ({ "": "", sent: `Sent. @${h} sees it next time they visit.`, pending: `You already asked. @${h} sees it next time they visit.`, cap: "You can ask for 5 intros a day. Try again tomorrow.",
    new: `New accounts cannot ask for intros yet. You can follow @${h} now.`, err: "That did not send. Try again." } as Record<string, string>)[st] || "";
}
/** the ask button, composer and status line inside one "Builders to meet" row */
export function iaRowParts(o: { handle: string; n: number; state: IaState }): { ask: string; tail: string } {
  const u = encodeURIComponent(o.handle), h = iaEsc(o.handle), done = o.state === "sent" || o.state === "pending";
  const ask = `<form class="pm-ia-f" method="post" action="/v1/home/intro/${u}"><button class="pm-ia-b" type="submit" aria-expanded="false" aria-controls="pm-ia-c${o.n}"${done ? ' aria-disabled="true"' : ""}>${done ? "Intro asked" : "Ask for an intro"}</button></form>`;
  const tail = `<form class="pm-ia-c" id="pm-ia-c${o.n}" method="post" action="/v1/home/intro/${u}" hidden>
<label class="pm-ia-l" for="pm-ia-t${o.n}">Add a note <span>(optional)</span></label>
<textarea class="pm-ia-t" id="pm-ia-t${o.n}" name="note" rows="2" maxlength="140" placeholder="We both build AI agents. Open to a chat?" aria-describedby="pm-ia-h${o.n}"></textarea>
<div class="pm-ia-a"><p class="pm-ia-h" id="pm-ia-h${o.n}">@${h} sees this on Caldera next time they visit. No email is sent.</p><span class="pm-ia-k" aria-hidden="true"></span></div>
<div class="pm-ia-btns"><button class="pm-ia-x" type="button">Cancel</button><button class="pm-ia-s" type="submit">Send</button></div>
</form>
<p class="pm-ia-m" role="status">${iaEsc(iaMsg(o.state, o.handle))}</p>`;
  return { ask, tail };
}
export const PM_IA_CSS = `.pm-p{flex-wrap:wrap;padding:6px 0}
.pm-ia-f{margin:2px 0 0}
.pm-ia-b{position:relative;display:inline-flex;align-items:center;min-height:32px;margin-left:-8px;padding:0 8px;border:0;border-radius:8px;background:none;color:var(--accent-text,var(--accent));font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;transition:background-color .12s ease,color .12s ease}
.pm-ia-b::after{content:"";position:absolute;inset:-6px 0}
.pm-ia-b:hover{background:var(--accent-soft)}
.pm-ia-b[aria-expanded=true]{background:var(--accent-soft);color:var(--text-strong)}
.pm-ia-b[aria-disabled=true],.pm-ia-b[aria-disabled=true]:hover{background:none;color:var(--text-muted);cursor:default}
.pm-ia-c{flex:1 0 100%;box-sizing:border-box;margin:8px 0 6px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}
.pm-ia-c[hidden]{display:none}
.pm-ia-l{display:block;margin:0 0 6px;font-size:13.5px;font-weight:600;color:var(--text-strong)}
.pm-ia-l span{font-weight:400;color:var(--text-muted)}
.pm-ia-t{display:block;box-sizing:border-box;width:100%;min-height:64px;padding:10px 12px;border:1px solid var(--line-strong);border-radius:8px;background:var(--bg-raised);color:var(--text-strong);font:15px/1.4 var(--font-body);resize:vertical}
.pm-ia-t::placeholder{color:var(--text-muted)}
.pm-ia-t:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}
.pm-ia-a{display:flex;align-items:flex-start;gap:12px;margin-top:6px}
.pm-ia-h{flex:1;margin:0;font-size:12.5px;line-height:1.45;color:var(--text-muted)}
.pm-ia-k{flex:none;font:12.5px/1.45 var(--font-mono);font-variant-numeric:tabular-nums;color:var(--text-muted)}
.pm-ia-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
.pm-ia-x{min-height:44px;padding:0 12px;border:0;border-radius:999px;background:none;color:var(--text);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.pm-ia-x:hover{color:var(--text-strong);background:var(--accent-soft)}
.pm-ia-s{min-width:96px;min-height:44px;padding:0 20px;border:0;border-radius:999px;background:var(--accent);color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer;transition:opacity .12s ease}
.pm-ia-s[aria-busy]{opacity:.6;cursor:default}
.pm-ia-m{flex:1 0 100%;margin:4px 0 4px 56px;font-size:13.5px;line-height:1.45;color:var(--text)}
.pm-ia-m:empty{display:none}
.pm-p[data-ia=cap] .pm-ia-m,.pm-p[data-ia=new] .pm-ia-m,.pm-p[data-ia=err] .pm-ia-m{color:var(--text-strong)}
.pm-p[data-ia=err] .pm-ia-m::before,.pm-p[data-ia=cap] .pm-ia-m::before,.pm-p[data-ia=new] .pm-ia-m::before{content:"";display:inline-block;width:6px;height:6px;margin:0 8px 1px 0;border-radius:50%;background:var(--danger)}
.pm :is(textarea):focus-visible{outline:2px solid var(--accent);outline-offset:1px}
@media (max-width:620px){.pm-ia-t{font-size:16px}.pm-ia-m{margin-left:0}.pm-ia-c{margin-left:0}}
@media (prefers-reduced-motion:reduce){.pm-ia-b,.pm-ia-s{transition:none}}`;
export const PM_IA_JS = `<script>(function(){if(!window.fetch)return;var c=document.getElementById('people-to-meet');if(!c)return;var live=c.querySelector('.pm-live');
var MSG={cap:'You can ask for 5 intros a day. Try again tomorrow.',pending:'You already asked. @H sees it next time they visit.',new:'New accounts cannot ask for intros yet. You can follow @H now.',long:'Keep the note to 140 characters.',server:'That did not send. Try again.'};
function row(el){return el.closest('.pm-p')}
function parts(li){return{b:li.querySelector('.pm-ia-b'),f:li.querySelector('.pm-ia-c'),t:li.querySelector('.pm-ia-t'),k:li.querySelector('.pm-ia-k'),m:li.querySelector('.pm-ia-m'),h:li.getAttribute('data-h')}}
function close(p,back){p.f.hidden=true;p.b.setAttribute('aria-expanded','false');if(back)p.b.focus()}
function done(li,p,st){close(p,false);li.setAttribute('data-ia',st);p.b.textContent='Intro asked';p.b.setAttribute('aria-disabled','true');
var t=st==='sent'?'Sent. @'+p.h+' sees it next time they visit.':MSG.pending.replace('@H','@'+p.h);p.m.textContent=t;live.textContent=t;p.b.focus()}
c.addEventListener('submit',function(ev){var f=ev.target;if(!f.classList)return;
if(f.classList.contains('pm-ia-f')){ev.preventDefault();var li=row(f),p=parts(li);if(p.b.getAttribute('aria-disabled')==='true')return;
if(!p.f.hidden){close(p,true);return}
li.removeAttribute('data-ia');p.m.textContent='';p.f.hidden=false;p.b.setAttribute('aria-expanded','true');p.t.focus();return}
if(!f.classList.contains('pm-ia-c'))return;ev.preventDefault();
var li=row(f),p=parts(li),s=f.querySelector('.pm-ia-s');if(s.getAttribute('aria-busy'))return;
var note=p.t.value.trim();if(note.length>140){li.setAttribute('data-ia','err');p.m.textContent=MSG.long;p.t.focus();return}
s.setAttribute('aria-busy','true');
fetch(f.action,{method:'POST',body:new URLSearchParams({note:note}),headers:{accept:'application/json'},credentials:'same-origin'})
.then(function(r){return r.json()}).then(function(j){s.removeAttribute('aria-busy');
if(j&&j.ok)return done(li,p,'sent');var e=j&&j.error;if(e==='pending')return done(li,p,'pending');
var t=(MSG[e]||MSG.server).replace('@H','@'+p.h);li.setAttribute('data-ia',e==='cap'||e==='new'?e:'err');p.m.textContent=t;live.textContent=t;
if(e==='cap'||e==='new'){close(p,false);p.b.setAttribute('aria-disabled','true');p.b.focus()}else p.t.focus()})
.catch(function(){s.removeAttribute('aria-busy');li.setAttribute('data-ia','err');p.m.textContent=MSG.server;live.textContent=MSG.server})});
c.addEventListener('click',function(ev){var x=ev.target.closest('.pm-ia-x');if(!x)return;var li=row(x),p=parts(li);close(p,true)});
c.addEventListener('keydown',function(ev){if(ev.key!=='Escape'||!ev.target.classList.contains('pm-ia-t'))return;close(parts(row(ev.target)),true)});
c.addEventListener('input',function(ev){if(!ev.target.classList.contains('pm-ia-t'))return;var p=parts(row(ev.target)),left=140-ev.target.value.length;p.k.textContent=left<=20?left+' left':''})})();</script>`;
export interface IaRow { id: string; handle: string; name?: string | null; headline?: string | null; avatar?: string | null; note: string; ts: string }
function iaWhen(ts: string, now = Date.now()): string {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0); const t = Date.parse(ts); if (t >= d0.getTime()) return "Today";
  const days = Math.ceil((d0.getTime() - t) / 86_400_000); return days <= 1 ? "Yesterday" : `${days} days ago`;
}
/** recipient card: up to 3 open asks, newest first */
export function iaCard(rows: IaRow[], now = Date.now()): string {
  if (!rows.length) return "";
  const one = rows.length === 1, h1 = rows[0].handle;
  const li = rows.map(r => { const u = encodeURIComponent(r.handle), h = iaEsc(r.handle), named = !!(r.name && String(r.name).trim() && String(r.name).trim() !== "@" + r.handle);
    const label = named ? iaEsc(String(r.name).trim()) : `@${h}`, initial = iaEsc((named ? String(r.name).trim() : r.handle).charAt(0).toUpperCase() || "?");
    return `<li class="ia-p" data-id="${iaEsc(r.id)}" data-h="${h}">
<a class="ia-av" href="/@${u}/" aria-hidden="true" tabindex="-1">${initial}${r.avatar ? `<img src="${iaEsc(r.avatar)}" alt="" width="44" height="44" loading="lazy" onerror="this.remove()">` : ""}</a>
<div class="ia-t">
<p class="ia-n"><a href="/@${u}/">${label}</a>${named ? `<span class="ia-hd">@${h}</span>` : ""}<span class="ia-w">${iaWhen(r.ts, now)}</span></p>
${r.headline && String(r.headline).trim() ? `<p class="ia-y">${iaEsc(String(r.headline).trim())}</p>` : ""}
${r.note ? `<p class="ia-q">&ldquo;${iaEsc(r.note)}&rdquo;</p>` : ""}
<div class="ia-a"><a class="ia-r" href="/go/intro/${u}">Reply in Messages</a>
<form class="ia-x" method="post" action="/v1/home/intro/${u}/dismiss"><button type="submit" aria-label="Not now, hide the ask from @${h}">Not now</button></form></div>
</div></li>`; }).join("\n");
  const heading = one ? `@${iaEsc(h1)} asked for an intro` : `${rows.length} people asked for an intro`;
  const foot = one ? `No email goes out for this. Not now hides it, and @${iaEsc(h1)} is not told.` : "No email goes out for these. Not now hides one, and the sender is not told.";
  return `<style>${IA_CSS}</style><section class="ia" id="intro-asks" aria-labelledby="ia-h">
<h2 id="ia-h" tabindex="-1">${heading}</h2>
<ul class="ia-l">
${li}
</ul>
<p class="ia-foot">${foot}</p>
<p class="ia-live" role="status" aria-live="polite"></p>
</section>${IA_JS}`;
}
const IA_CSS = `.ia{margin:-24px 0 40px;padding:24px 28px 16px;border:1px solid var(--line-strong);border-radius:var(--radius-lg);background:var(--bg-raised)}
.sl~.ia{margin-top:0}.sl:has(~.ia){margin-bottom:16px}
.ia~:is(.cs,.p3,.pm){margin-top:0}.ia:has(~:is(.cs,.p3,.pm)){margin-bottom:16px}
.ia h2{margin:0 0 12px;font:600 20px/1.25 var(--font-display);color:var(--text-strong);outline:0}
.ia-l{list-style:none;margin:0;padding:0}
.ia-p{display:flex;gap:12px;padding:16px 0;border-top:1px solid var(--line)}
.ia-p:first-child{padding-top:4px;border-top:0}
.ia-av{position:relative;flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;overflow:hidden;background:color-mix(in srgb,var(--accent) 16%,var(--bg-raised));color:var(--accent-text,var(--accent));font:600 17px/1 var(--font-display);text-decoration:none}
.ia-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--bg-raised)}
.ia-t{flex:1;min-width:0}
.ia-n{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;margin:0;font-size:15.5px;line-height:1.3}
.ia-n a{font-weight:600;color:var(--text-strong);text-decoration:none;overflow-wrap:anywhere}
.ia-n a:hover{text-decoration:underline;text-underline-offset:3px}
.ia-hd{font-size:13.5px;color:var(--text-muted)}
.ia-w{margin-left:auto;font:12.5px/1.3 var(--font-mono);color:var(--text-muted)}
.ia-y{margin:2px 0 0;font-size:13.5px;line-height:1.4;color:var(--text-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ia-q{margin:10px 0 0;padding:10px 12px;border-radius:10px;background:var(--bg-sunken,var(--bg));font-size:15px;line-height:1.45;color:var(--text-strong);overflow-wrap:anywhere}
.ia-a{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:12px}
.ia-r{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border:1px solid var(--accent);border-radius:999px;color:var(--accent-text,var(--accent));font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap;transition:background-color .12s ease}
.ia-r:hover{background:var(--accent-soft)}
.ia-x{margin:0}
.ia-x button{min-height:44px;padding:0 12px;border:0;border-radius:999px;background:none;color:var(--text);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ia-x button:hover{color:var(--text-strong);background:var(--accent-soft)}
.ia-x button[aria-busy]{opacity:.55;cursor:default}
.ia-foot{margin:4px 0 0;padding-top:12px;border-top:1px solid var(--line);font-size:13px;line-height:1.45;color:var(--text-muted)}
.ia :is(a,button):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ia-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:900px){.ia{margin-top:0}}
@media (max-width:620px){.ia{padding:18px 16px 12px}.ia h2{font-size:19px}.ia-w{margin-left:0;flex-basis:100%}}
@media (prefers-reduced-motion:reduce){.ia-r{transition:none}}`;
const IA_JS = `<script>(function(){if(!window.fetch)return;var c=document.getElementById('intro-asks');if(!c)return;var live=c.querySelector('.ia-live'),h2=c.querySelector('#ia-h'),foot=c.querySelector('.ia-foot');
function words(){var r=c.querySelectorAll('.ia-p');if(r.length===1){var h=r[0].getAttribute('data-h');h2.textContent='@'+h+' asked for an intro';foot.textContent='No email goes out for this. Not now hides it, and @'+h+' is not told.'}else h2.textContent=r.length+' people asked for an intro'}
c.addEventListener('submit',function(ev){var f=ev.target;if(!f.classList.contains('ia-x'))return;ev.preventDefault();
var b=f.querySelector('button'),li=f.closest('.ia-p'),h=li.getAttribute('data-h');if(b.getAttribute('aria-busy'))return;b.setAttribute('aria-busy','true');
fetch(f.action,{method:'POST',headers:{accept:'application/json'},credentials:'same-origin'}).then(function(r){return r.json()}).then(function(j){
if(!j||!j.ok){f.submit();return}li.remove();
if(!c.querySelector('.ia-p')){var nx=c.nextElementSibling&&c.nextElementSibling.querySelector('h2,h1');c.remove();if(nx){nx.setAttribute('tabindex','-1');nx.focus()}return}
words();live.textContent='Hidden. @'+h+' is not told.';h2.focus()}).catch(function(){f.submit()})})})();</script>`;
