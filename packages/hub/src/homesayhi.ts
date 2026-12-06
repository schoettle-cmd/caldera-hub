/** "Say hi" on the "Builders to meet" rows (order caldera-say-hi-starters, PS slot 12-05 h23). Design: Fable, scratchpad say-hi/DESIGN.md.
 *  3 editable starter lines from shared public fields (homepeople.ts sayHiStarters); the member edits and sends via /v1/messages/send
 *  (src "sayhi"); no auto-send. Logged: sayhi_open (/v1/sayhi/ev), sayhi_sent and sayhi_reply_7d (server onSent hook). No-JS: a link to /messages/@h. */
const hiEsc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
export function hiRowParts(o: { handle: string; n: number; starters: string[]; friends?: boolean }): { trigger: string; tail: string } {
  const u = encodeURIComponent(o.handle), h = hiEsc(o.handle);
  if (!o.starters.length) return { trigger: `<a class="pm-hi-b" href="/messages/@${u}">Say hi</a>`, tail: "" };
  const trigger = `<a class="pm-hi-b" href="/messages/@${u}" data-c="pm-hi-c${o.n}">Say hi</a>`;
  const tail = `<form class="pm-hi-c" id="pm-hi-c${o.n}" method="get" action="/messages/@${u}" hidden>
<p class="pm-hi-ol-l" id="pm-hi-ol-l${o.n}">Start with a line, then make it yours</p>
<div class="pm-hi-ol" role="group" aria-labelledby="pm-hi-ol-l${o.n}">${o.starters.map((s, i) => `<button class="pm-hi-o" type="button" aria-pressed="false" data-i="${i}">${hiEsc(s)}</button>`).join("")}</div>
<label class="pm-hi-l" for="pm-hi-t${o.n}">Message</label>
<textarea class="pm-hi-t" id="pm-hi-t${o.n}" name="text" rows="3" maxlength="2000" aria-describedby="pm-hi-h${o.n}"></textarea>
<div class="pm-hi-a"><p class="pm-hi-h" id="pm-hi-h${o.n}">${o.friends ? "Goes to your Messages." : `@${h} sees it as a message request.`}</p><span class="pm-hi-k" aria-hidden="true"></span></div>
<div class="pm-hi-btns"><button class="pm-hi-x" type="button">Cancel</button><button class="pm-hi-s" type="submit">Send</button></div>
</form>
<p class="pm-hi-m" role="status"></p>`;
  return { trigger, tail };
}
export const PM_HI_CSS = `.pm-hi-acts{display:flex;flex-wrap:wrap;align-items:center;gap:0;margin:2px 0 0 -8px}
.pm-hi-acts .pm-ia-f{margin:0}
.pm-hi-acts .pm-ia-b{margin-left:0}
.pm-hi-b{position:relative;display:inline-flex;align-items:center;min-height:32px;padding:0 8px;border-radius:8px;color:var(--accent-text,var(--accent));font-size:13.5px;font-weight:600;text-decoration:none;white-space:nowrap;cursor:pointer;transition:background-color .12s ease,color .12s ease}
.pm-hi-b::after{content:"";position:absolute;inset:-6px 0}
.pm-hi-b:hover{background:var(--accent-soft)}
.pm-hi-b[aria-expanded=true]{background:var(--accent-soft);color:var(--text-strong)}
.pm-hi-c{flex:1 0 100%;box-sizing:border-box;margin:8px 0 6px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}
.pm-hi-c[hidden]{display:none}
.pm-hi-ol-l{margin:0 0 8px;font-size:12.5px;line-height:1.45;color:var(--text-muted)}
.pm-hi-ol{display:grid;gap:4px;margin:0 0 12px}
.pm-hi-o{position:relative;display:block;box-sizing:border-box;width:100%;min-height:44px;padding:10px 36px 10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg-raised);color:var(--text);font:14px/1.4 var(--font-body);text-align:left;overflow-wrap:anywhere;cursor:pointer;transition:border-color .12s ease,background-color .12s ease,color .12s ease}
.pm-hi-o:hover{border-color:var(--line-strong);color:var(--text-strong)}
.pm-hi-o[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft);color:var(--text-strong)}
.pm-hi-o[aria-pressed=true]::after{content:"";position:absolute;right:16px;top:50%;width:5px;height:10px;margin-top:-8px;border:solid var(--accent-text,var(--accent));border-width:0 2px 2px 0;transform:rotate(45deg)}
.pm-hi-o:disabled{opacity:.6;cursor:default}
.pm-hi-l{display:block;margin:0 0 6px;font-size:13.5px;font-weight:600;color:var(--text-strong)}
.pm-hi-t{display:block;box-sizing:border-box;width:100%;min-height:84px;padding:10px 12px;border:1px solid var(--line-strong);border-radius:8px;background:var(--bg-raised);color:var(--text-strong);font:15px/1.4 var(--font-body);resize:vertical}
.pm-hi-t:focus,.pm-hi-t:focus-visible{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}
.pm-hi-t[readonly]{opacity:.6}
.pm-hi-a{display:flex;align-items:flex-start;gap:12px;margin-top:6px}
.pm-hi-h{flex:1;margin:0;font-size:12.5px;line-height:1.45;color:var(--text-muted);overflow-wrap:anywhere}
.pm-hi-k{flex:none;font:12.5px/1.45 var(--font-mono);font-variant-numeric:tabular-nums;color:var(--text-muted)}
.pm-hi-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
.pm-hi-x{min-height:44px;padding:0 12px;border:0;border-radius:999px;background:none;color:var(--text);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.pm-hi-x:hover{color:var(--text-strong);background:var(--accent-soft)}
.pm-hi-s{min-width:96px;min-height:44px;padding:0 20px;border:0;border-radius:999px;background:var(--accent);color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer;transition:opacity .12s ease}
.pm-hi-s[aria-busy]{opacity:.6;cursor:default}
.pm-hi-m{flex:1 0 100%;margin:4px 0 4px 56px;font-size:13.5px;line-height:1.45;color:var(--text);overflow-wrap:anywhere}
.pm-hi-m:empty{display:none}
.pm-hi-m a{color:var(--accent-text,var(--accent));font-weight:600;text-decoration:underline;text-underline-offset:3px}
.pm-p[data-hi=err] .pm-hi-m{color:var(--text-strong)}
.pm-p[data-hi=err] .pm-hi-m::before{content:"";display:inline-block;width:6px;height:6px;margin:0 8px 1px 0;border-radius:50%;background:var(--danger)}
@media (max-width:620px){.pm-hi-t{font-size:16px}.pm-hi-m{margin-left:0}}
@media (prefers-reduced-motion:reduce){.pm-hi-b,.pm-hi-o,.pm-hi-s{transition:none}}`;
export const PM_HI_JS = `<script>(function(){if(!window.fetch)return;var c=document.getElementById('people-to-meet');if(!c)return;var live=c.querySelector('.pm-live'),seen={};
function row(el){return el.closest('.pm-p')}function parts(li){return{b:li.querySelector('.pm-hi-b'),f:li.querySelector('.pm-hi-c'),t:li.querySelector('.pm-hi-t'),m:li.querySelector('.pm-hi-m'),k:li.querySelector('.pm-hi-k'),s:li.querySelector('.pm-hi-s'),x:li.querySelector('.pm-hi-x'),o:li.querySelectorAll('.pm-hi-o')}}
c.querySelectorAll('.pm-hi-b[data-c]').forEach(function(b){b.setAttribute('role','button');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',b.getAttribute('data-c'))});
function close(li,focus){var p=parts(li);if(!p.f||p.f.hidden)return;p.f.hidden=true;p.b.setAttribute('aria-expanded','false');if(li.getAttribute('data-hi')==='err'){li.removeAttribute('data-hi');p.m.textContent=''}if(focus)p.b.focus()}
function open(li){var p=parts(li),h=li.getAttribute('data-h'),ic=li.querySelector('.pm-ia-c'),ib=li.querySelector('.pm-ia-b');if(ic&&!ic.hidden){ic.hidden=true;if(ib)ib.setAttribute('aria-expanded','false')}
li.removeAttribute('data-hi');p.m.textContent='';p.f.hidden=false;p.b.setAttribute('aria-expanded','true');p.t.focus();
if(!seen[h]){seen[h]=1;fetch('/v1/sayhi/ev',{method:'POST',body:h,credentials:'same-origin',keepalive:true}).catch(function(){})}}
function count(p){var l=2000-p.t.value.length;p.k.textContent=l<=100?l+' left':''}
function busy(p,on){if(on)p.s.setAttribute('aria-busy','true');else p.s.removeAttribute('aria-busy');p.t.readOnly=on;p.x.disabled=on;p.o.forEach(function(o){o.disabled=on})}
c.addEventListener('click',function(ev){var t=ev.target,b=t.closest&&t.closest('.pm-hi-b[role=button]');
if(b){if(ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.button)return;ev.preventDefault();var li=row(b);if(parts(li).f.hidden)open(li);else close(li,true);return}
var o=t.closest&&t.closest('.pm-hi-o');if(o){var p=parts(row(o));p.t.value=o.textContent;p.o.forEach(function(x){x.setAttribute('aria-pressed',x===o?'true':'false')});p.t.focus();var n=p.t.value.length;p.t.setSelectionRange(n,n);count(p);return}
var x=t.closest&&t.closest('.pm-hi-x');if(x)close(row(x),true)});
c.addEventListener('keydown',function(ev){var t=ev.target;if(ev.key===' '&&t.matches&&t.matches('.pm-hi-b[role=button]')){ev.preventDefault();t.click()}
if(ev.key==='Escape'&&t.closest&&t.closest('.pm-hi-c'))close(row(t),true)});
c.addEventListener('input',function(ev){var t=ev.target;if(!t.classList||!t.classList.contains('pm-hi-t'))return;var p=parts(row(t));if(!t.value)p.o.forEach(function(o){o.setAttribute('aria-pressed','false')});count(p)});
c.addEventListener('submit',function(ev){var f=ev.target;if(!f.classList)return;
if(f.classList.contains('pm-ia-f')){var li0=row(f);setTimeout(function(){var ic=li0.querySelector('.pm-ia-c');if(ic&&!ic.hidden)close(li0,false)},0);return}
if(!f.classList.contains('pm-hi-c'))return;ev.preventDefault();var li=row(f),p=parts(li),h=li.getAttribute('data-h');if(p.s.getAttribute('aria-busy'))return;
var v=p.t.value.trim();if(!v){li.setAttribute('data-hi','err');p.m.textContent='Write a message first.';p.t.focus();return}
busy(p,true);function fail(e){busy(p,false);var s=e||'That did not send. Try again.';li.setAttribute('data-hi','err');p.m.textContent=s;live.textContent=s;p.t.focus()}
fetch('/v1/messages/send',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},credentials:'same-origin',body:JSON.stringify({to:h,text:v,src:'sayhi'})})
.then(function(r){return r.json().then(function(j){return{ok:r.ok&&j&&j.ok,j:j||{}}},function(){return{ok:false,j:{}}})})
.then(function(x){if(!x.ok)return fail(x.j.error);busy(p,false);p.f.hidden=true;li.setAttribute('data-hi','sent');p.m.textContent='Sent. ';var a=document.createElement('a');a.href='/messages/@'+encodeURIComponent(h);a.textContent='See it in Messages';p.m.appendChild(a);
live.textContent='Message sent to @'+h+'.';p.b.textContent='Message';['role','aria-expanded','aria-controls','data-c'].forEach(function(k){p.b.removeAttribute(k)});p.t.value='';p.b.focus()})
.catch(function(){fail()})})})();</script>`;
