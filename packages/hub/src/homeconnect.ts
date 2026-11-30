/** Home card "Connect a source so your city grows" (daily feature caldera-connect-source-home, 11-29; Fable design
 *  reports/2026-11-29-connect-source-home/DESIGN.md). Only for members with no source: see connectCard() in emailpages.ts. */
export interface ConnectCardData { handle: string; kind: string; ghLogin: string; obsidian: boolean; again: boolean }
const esc = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
const GH_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" class="gh-ic"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`;
const OB_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" class="gh-ic"><path fill="currentColor" opacity=".55" d="M12 1.5 4.5 7.2 6.4 18 12 22.5 17.6 18 19.5 7.2z"/><path fill="currentColor" d="M12 1.5 8.6 9.6 12 22.5 15.4 9.6z"/></svg>`;
export const CONNECT_CSS = `<style>.cs{margin:-24px 0 40px;padding:24px 28px 10px;border:1px solid var(--line-strong);border-radius:var(--radius-lg);background:var(--bg-raised)}.cs h2{margin:0 0 6px;font:600 24px/1.2 var(--font-display);color:var(--text-strong);text-wrap:balance}
.cs-sub{margin:0 0 18px;max-width:60ch;color:var(--text)}.cs-opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 28px}
.cs.one .cs-opts{grid-template-columns:minmax(0,520px)}
.cs-opt form,.cs-no{margin:0}.cs button{font:inherit;font-weight:600;cursor:pointer}.cs-opt .btn{max-width:100%}
.cs-opt p{margin:8px 0 0;font-size:14.5px;line-height:1.5;color:var(--text);max-width:44ch}
.cs-foot{display:flex;align-items:center;justify-content:space-between;gap:0 16px;margin-top:16px;padding-top:2px;border-top:1px solid var(--line)}
.cs-foot p{margin:0;font-size:13.5px;color:var(--text-muted)}
.cs-no button{min-height:44px;padding:0 12px;margin-right:-12px;border:0;background:none;color:var(--text);font-size:14px;text-decoration:underline;text-underline-offset:3px}
.cs-no button:hover{color:var(--text-strong)}.cs :is(a,button):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:900px){.cs{margin-top:0}}
@media (max-width:620px){.cs{padding:18px 16px 6px}.cs h2{font-size:21px}.cs-opts{grid-template-columns:minmax(0,1fr)}
.cs-opt .btn{width:100%;justify-content:center}.cs-opt p{max-width:none}
.cs-foot{flex-direction:column;align-items:stretch;text-align:center;padding-top:12px}.cs-no button{width:100%;margin:0}}</style>`;
/** fetch keeps the visitor in place; with no JS the form POST answers 303 back to / */
const CONNECT_JS = `<script>(function(){if(!window.fetch)return;var cs=document.getElementById('connect-source');if(cs)cs.addEventListener('click',function(ev){var t=ev.target.closest&&ev.target.closest('.cs-opt a,.cs-opt button');if(!t)return;try{fetch('/v1/home/connect-click',{method:'POST',headers:{'content-type':'text/plain'},body:t.tagName==='A'?'github':'obsidian',credentials:'same-origin',keepalive:true}).catch(function(){})}catch(e){}});
var f=document.querySelector('#connect-source .cs-no');if(!f)return;f.addEventListener('submit',function(ev){ev.preventDefault();
fetch(f.action,{method:'POST',headers:{accept:'application/json'},credentials:'same-origin'}).then(function(){var s=document.getElementById('connect-source'),b=document.getElementById('battle');if(s)s.remove();if(b){b.setAttribute('tabindex','-1');b.focus()}}).catch(function(){f.submit()})})})();</script>`;
export function connectSourceCard(d: ConnectCardData | null): string {
  if (!d) return "";
  const login = d.ghLogin ? esc(d.ghLogin) : "", one = !d.obsidian;
  const head = login ? `Verify @${login} so your city counts` : one ? "Connect GitHub so your city grows" : "Connect a source so your city grows";
  const sub = login ? `Your city shows @${login}'s public repos. Verify the account to make it yours.` : "Your city is built from what your AI wrote. Connect your work and it grows by itself.";
  const ghBtn = login ? (d.ghLogin.length > 20 ? "Verify on GitHub" : `Verify @${login}`) : "Connect GitHub";
  const ghLine = login ? `Proves @${login} is yours. Read-only, about 30 seconds.` : "Repos become buildings. Today's commits become missiles. Read-only, about 30 seconds.";
  const ob = d.obsidian ? `
<div class="cs-opt"><form method="post" action="/settings/obsidian"><button class="btn ghost" type="submit">${OB_SVG}Connect Obsidian</button></form><p>Your page moves into your vault, at the same address. You paste one code into the plugin.</p></div>` : "";
  return `${CONNECT_CSS}<section class="cs${one ? " one" : ""}" id="connect-source" aria-labelledby="cs-h">
<h2 id="cs-h">${head}</h2>
<p class="cs-sub">${sub}</p>
<div class="cs-opts">
<div class="cs-opt"><a rel="nofollow" class="btn gh" href="/auth/github?back=/">${GH_SVG}${ghBtn}</a><p>${ghLine}</p></div>${ob}
</div>
<div class="cs-foot"><p>${d.again ? "This is the last time we ask. You can connect later in " : "You can connect later in "}<a href="/settings">Settings</a>.</p>
<form class="cs-no" method="post" action="/v1/home/connect-dismiss"><button type="submit">${d.again ? "Don't show again" : "Not now"}</button></form></div>
</section>${CONNECT_JS}`;
}
