/**
 * "Invite one person you work with" (daily feature caldera-bring-a-colleague, 12-06; design: Fable, scratchpad
 * invite-landing/ part B): a card on /world for members with a full profile. The personal link /i/<handle>?via=colleague
 * lands on the invite page (invitelanding.ts) with their city card. Events: colleague_card_shown (server),
 * colleague_invite_copy (copy or share, POST /v1/colleague/ev), colleague_join (sign-up with tp=colleague, join.ts).
 * Closing it hides it for good (colleague_card.closed).
 */
import { refParam } from "./refcount";
export const CW_CSS = `
.cw{--cw-sur:#1F1D27;--cw-field:#15141A;--cw-line:#2E2B3A;--cw-ctl:#6B6680;--cw-ink:#ECE9F2;--cw-mut:#B7B2C4;--cw-acc:#CFC7FF;
  position:fixed;z-index:30;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));
  box-sizing:border-box;display:grid;grid-template-columns:104px minmax(0,1fr);gap:12px;padding:12px;
  border:1px solid var(--cw-line);border-radius:14px;background:var(--cw-sur);color:var(--cw-ink);
  font:400 13px/1.45 'IBM Plex Sans',Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45);
  animation:cw-in .2s ease-out both}
.cw[hidden]{display:none}
.cw *{box-sizing:border-box}
.cw-img{display:block;width:104px;height:auto;aspect-ratio:1200/630;object-fit:cover;border-radius:6px;border:1px solid var(--cw-line);background:var(--cw-field)}
.cw-body{min-width:0;padding-right:28px}
.cw-h{margin:0;font:600 15px/1.3 'IBM Plex Sans',Arial,sans-serif;color:var(--cw-ink);text-wrap:balance}
.cw-p{margin:4px 0 0;color:var(--cw-mut)}
.cw-n{margin:4px 0 0;font-weight:600;color:var(--cw-acc);font-variant-numeric:tabular-nums}
.cw-x{all:unset;box-sizing:border-box;position:absolute;top:0;right:0;width:44px;height:44px;display:grid;place-items:center;cursor:pointer;color:var(--cw-mut);border-radius:0 14px 0 10px}
.cw-x svg{width:16px;height:16px}
.cw-x:hover{color:var(--cw-ink)}
.cw-in{grid-column:1/-1;width:100%;min-height:44px;padding:0 12px;border:1px solid var(--cw-ctl);border-radius:8px;background:var(--cw-field);
  color:var(--cw-ink);font:500 13px/1 'IBM Plex Mono',ui-monospace,Menlo,monospace;text-overflow:ellipsis;-webkit-appearance:none;appearance:none}
.cw-acts{grid-column:1/-1;display:flex;gap:8px}
.cw-b{all:unset;box-sizing:border-box;flex:1 1 0;min-width:0;min-height:44px;padding:0 14px;display:inline-flex;align-items:center;justify-content:center;gap:8px;
  border:1px solid var(--cw-ctl);border-radius:8px;cursor:pointer;color:var(--cw-ink);font:600 14px/1 'IBM Plex Sans',Arial,sans-serif;white-space:nowrap;
  transition:background-color .15s ease,border-color .15s ease}
.cw-b svg{flex:none;width:16px;height:16px}
.cw-b:hover{border-color:var(--cw-mut);background:rgba(255,255,255,.04)}
.cw-b1{flex-grow:2;background:var(--cw-ink);border-color:var(--cw-ink);color:var(--cw-field)}
.cw-b1:hover{background:#fff;border-color:#fff}
.cw-b[hidden]{display:none}
.cw-b .cw-ck{display:none}
.cw-b.is-ok .cw-ck{display:block}
.cw-ok{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.cw-x:focus-visible,.cw-b:focus-visible,.cw-in:focus-visible{outline:2px solid #fff;outline-offset:2px}
.cw-x:focus-visible{outline-offset:-6px}
@keyframes cw-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (min-width:600px){.cw{left:16px;right:auto;bottom:16px;width:360px}}
@media (prefers-reduced-motion:reduce){.cw{animation:none}.cw-b{transition:none}}

`;
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export function colleagueCard(base: string, handle: string, joined: number): string {
  const h = esc(handle), url = `${esc(base)}/i/${h}?via=colleague${refParam(handle, "&amp;")}`;
  return `<style>${CW_CSS}</style><section class="cw" id="cw" aria-labelledby="cw-h" data-url="${url}"><img class="cw-img" src="/@${h}/card.png" width="1200" height="630" alt="Your city card">`
    + `<div class="cw-body"><h2 class="cw-h" id="cw-h">Invite one person you work with</h2><p class="cw-p">They land on a page with your city and join in one tap.</p>`
    + (joined > 0 ? `<p class="cw-n">${joined === 1 ? "1 colleague" : joined.toLocaleString("en-US") + " colleagues"} joined from your link</p>` : "") + `</div>`
    + `<input class="cw-in" readonly value="${url}" aria-label="Your invite link"><div class="cw-acts">`
    + `<button type="button" class="cw-b cw-b1" data-n="copy"><svg class="cw-ck" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8.5 3.2 3.2L13 5"/></svg><span>Copy link</span></button>`
    + `<button type="button" class="cw-b" data-n="share" hidden><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 10V2M5 4.5 8 1.5l3 3M3.5 8v5.5h9V8"/></svg>Share</button></div>`
    + `<button type="button" class="cw-x" data-n="close" aria-label="Close"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button>`
    + `<span class="cw-ok" role="status" aria-live="polite"></span></section><script>${CW_JS}</script>`;
}
const CW_JS = `(function(){var cw=document.getElementById('cw');if(!cw)return;var url=cw.dataset.url,inp=cw.querySelector('.cw-in'),ok=cw.querySelector('.cw-ok'),copyB=cw.querySelector('[data-n=copy]'),lab=copyB.querySelector('span'),shareB=cw.querySelector('[data-n=share]'),t;
function ev(n){try{fetch('/v1/colleague/ev',{method:'POST',credentials:'same-origin',headers:{'content-type':'text/plain'},body:n,keepalive:true})}catch(e){}}
if(navigator.share)shareB.hidden=false;inp.addEventListener('focus',function(){inp.select()});inp.addEventListener('click',function(){inp.select()});
function done(){copyB.classList.add('is-ok');lab.textContent='Copied';ok.textContent='Link copied';clearTimeout(t);t=setTimeout(function(){copyB.classList.remove('is-ok');lab.textContent='Copy link';ok.textContent=''},2000)}
function manual(){inp.focus();inp.select();inp.setSelectionRange(0,url.length);ok.textContent='Select the link and copy it'}
copyB.addEventListener('click',function(){if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(done,manual);else manual();ev('copy')});
shareB.addEventListener('click',function(){navigator.share({title:'Caldera',text:'I built a city from my code on Caldera. Come build yours.',url:url}).catch(function(){});ev('share')});
cw.querySelector('.cw-x').addEventListener('click',function(){cw.hidden=true;ev('close')})})();`;
