/**
 * Public profile page (daily feature caldera-public-profile-pages, 12-06; design: Fable, scratchpad public-profile/).
 * Off by default. A member turns it on in settings and ticks which fields show: name, photo, what you build, where
 * you're based, who you want to meet, the city picture. /people/<handle> then shows only those fields, with
 * "Join Caldera to connect with <first>" (tp=profile-page), and search engines may index it ("<name>, <work> in <city>").
 * Closed or unknown pages answer the same 404. Events: public_profile_on, public_profile_view, join_from_profile.
 */
import { P3_CHIPS } from "./homeprofile3";

export const PP_FIELDS = ["name", "photo", "build", "place", "meet", "city"] as const;
export type PpField = typeof PP_FIELDS[number];
export type PpShow = Record<PpField, boolean>;
export interface PpData { handle: string; name?: string | null; photo?: string | null; build: string[]; place: string; meet: string[]; hasCity: boolean }
export const PP_CSS = `.pp{--pp-bg:#1C1C1F;--pp-raised:#232327;--pp-line:#2A2A2E;--pp-line-2:#3A3A40;--pp-text:#DADADF;--pp-strong:#F2F2F5;--pp-muted:#9A9AA6;--pp-link:#B39DFA;
  margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--pp-bg);color:var(--pp-text);font:400 16px/1.55 'IBM Plex Sans','Helvetica Neue',Arial,sans-serif;-webkit-text-size-adjust:100%}
.pp *{box-sizing:border-box}
.pp a{color:var(--pp-link)}
.pp a:focus-visible{outline:2px solid #fff;outline-offset:2px;border-radius:4px}
.pp-bar{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:56px;padding:0 20px;border-bottom:1px solid var(--pp-line)}
.pp-brand{display:inline-flex;align-items:center;min-height:44px;font:600 20px/1 'Source Serif 4',Georgia,serif;color:var(--pp-strong)!important;text-decoration:none}
.pp-in{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;font-size:15px;font-weight:500;color:var(--pp-text)!important;text-decoration:none}
.pp-in:hover{color:var(--pp-strong)!important;text-decoration:underline}
.pp-main{flex:1;width:100%;max-width:640px;margin:0 auto;padding:28px 20px 40px;display:grid;grid-template-columns:minmax(0,1fr);gap:32px;align-content:start}
.pp-av{display:block;width:64px;height:64px;margin:0 0 16px;border-radius:50%;border:1px solid var(--pp-line-2);background:var(--pp-raised);object-fit:cover}
.pp-h1{margin:0;font:600 30px/1.18 'Source Serif 4',Georgia,serif;color:var(--pp-strong);overflow-wrap:anywhere;text-wrap:balance}
.pp-at{margin:8px 0 0;font:500 14px/1.4 'IBM Plex Mono',ui-monospace,Menlo,monospace;color:var(--pp-muted);overflow-wrap:anywhere}
.pp-facts{margin:24px 0 0;padding:4px 0;border-top:1px solid var(--pp-line);border-bottom:1px solid var(--pp-line)}
.pp-fact{display:grid;grid-template-columns:112px minmax(0,1fr);gap:12px;padding:10px 0;border-top:1px solid var(--pp-line)}
.pp-fact:first-child{border-top:0}
.pp-fact dt{font-size:14px;line-height:1.7;color:var(--pp-muted)}
.pp-fact dd{margin:0;font-size:16px;color:var(--pp-strong);overflow-wrap:anywhere}
.pp-cta{margin:28px 0 0}
.pp-b{display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;padding:8px 20px;border-radius:12px;background:#F2F2F5;color:#1C1C1F!important;font:600 16px/1.25 'IBM Plex Sans',Arial,sans-serif;text-align:center;text-decoration:none;transition:background-color .15s ease}
.pp-b:hover{background:#fff}
.pp-b:active{background:#DADADF}
.pp-alt{margin:4px 0 0;font-size:14px;color:var(--pp-muted);text-align:center}
.pp-alt a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;font-weight:500}
.pp-city{margin:0;min-width:0}
.pp-city-a{display:block;border:1px solid var(--pp-line-2);border-radius:14px;overflow:hidden;background:var(--pp-raised);transition:border-color .15s ease}
.pp-city-a:hover{border-color:#6E6E78}
.pp-city img{display:block;width:100%;height:auto;aspect-ratio:1200/630}
.pp-city figcaption{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 16px;margin:4px 0 0;font-size:14px;color:var(--pp-muted)}
.pp-city figcaption a{display:inline-flex;align-items:center;min-height:44px;font-weight:500}
.pp-foot{padding:20px 20px 28px;border-top:1px solid var(--pp-line);font-size:14px;line-height:1.5;color:var(--pp-muted)}
.pp-foot-in{max-width:1120px;margin:0 auto;display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 24px}
.pp-foot p{margin:0;max-width:62ch}
.pp-foot nav{display:flex;flex-wrap:wrap;gap:0 16px}
.pp-foot a{display:inline-flex;align-items:center;min-height:44px;color:var(--pp-muted)}
.pp-foot a:hover{color:var(--pp-strong)}
/* Duo pane 466x678 and other short narrow panes: tighter, same order */
@media (max-width:520px) and (max-height:700px){
  .pp-bar{min-height:48px}.pp-main{padding:20px 20px 32px;gap:24px}
  .pp-av{width:56px;height:56px;margin-bottom:12px}.pp-h1{font-size:26px}
  .pp-facts{margin-top:16px}.pp-fact{padding:8px 0}.pp-fact dd{font-size:15px}.pp-cta{margin-top:20px}
}
@media (min-width:900px){
  .pp-bar{padding:0 32px}
  .pp-main.pp-has-city{max-width:1120px;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:64px;align-items:center;align-content:center;padding:56px 32px 64px}
  .pp-main{padding:56px 32px 64px}
  .pp-av{width:80px;height:80px;margin-bottom:20px}
  .pp-h1{font-size:40px;line-height:1.14}
  .pp-at{font-size:15px}
  .pp-b{width:auto;display:inline-flex;padding:8px 24px}
  .pp-alt{text-align:left}.pp-alt a{padding-left:0}
  .pp-foot{padding:20px 32px 28px}
}
@media (prefers-reduced-motion:reduce){.pp-b,.pp-city-a{transition:none}}
`;
export const PPS_CSS = `.pps{--pps-muted:#9A9AA6;--pps-ring:#fff;color-scheme:dark}
:root[data-theme="light"] .pps{--pps-muted:#5C5C66;--pps-ring:#6D4AE8;color-scheme:light}
.pps *{box-sizing:border-box}
.pps-head{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 16px}
.pps-t{margin:0;font:600 16px/1.35 'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,#F2F2F5)}
.pps-d{margin:2px 0 0;font-size:14px;line-height:1.45;color:var(--pps-muted)}
.pps-ctl{display:flex;align-items:center;gap:12px}
.pps-st{min-width:44px;font-size:13px;font-weight:500;text-align:right;color:#3FB97F;opacity:0;transition:opacity .2s ease}
.pps-st.is-on{opacity:1}
.pps-st.is-err{color:#F0716A;opacity:1}
.pps-sw{position:relative;flex:none;width:48px;height:28px;padding:0;border:0;border-radius:999px;background:#8A8A94;cursor:pointer}
.pps-sw::before{content:"";position:absolute;inset:-8px -2px}
.pps-sw::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s ease}
.pps-sw[aria-checked="true"]{background:#6E4FE0}
.pps-sw[aria-checked="true"]::after{transform:translateX(20px)}
.pps-sw:focus-visible{outline:2px solid var(--pps-ring);outline-offset:2px}
.pps-sw[aria-busy="true"]{opacity:.6}
.pps-off{margin:12px 0 0;padding:12px 0 0;border-top:1px solid var(--line,#2A2A2E);font-size:14px;color:var(--pps-muted)}
.pps-on{margin:16px 0 0;padding:16px 0 0;border-top:1px solid var(--line,#2A2A2E)}
.pps-on[hidden],.pps-off[hidden]{display:none}
.pps-lbl{margin:0 0 8px;font-size:14px;font-weight:600;color:var(--text-strong,#F2F2F5)}
.pps-link{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:stretch}
.pps-url{display:flex;align-items:center;min-height:44px;padding:8px 12px;border:1px solid var(--line-strong,#3A3A40);border-radius:10px;background:var(--bg,#1C1C1F);color:var(--text-strong,#F2F2F5);font:500 13.5px/1.4 'IBM Plex Mono',ui-monospace,Menlo,monospace;overflow-wrap:anywhere;text-decoration:none}
.pps-url:hover{border-color:#6E6E78}
.pps-b{display:inline-flex;align-items:center;justify-content:center;min-width:72px;min-height:44px;padding:0 16px;border:1px solid var(--line-strong,#3A3A40);border-radius:10px;background:transparent;color:var(--text-strong,#F2F2F5);font:600 14px/1 'IBM Plex Sans',Arial,sans-serif;text-decoration:none;cursor:pointer;transition:border-color .15s ease,background-color .15s ease}
.pps-b:hover{border-color:#6E6E78;background:rgba(255,255,255,.04)}
.pps-url:focus-visible,.pps-b:focus-visible,.pps-f a:focus-visible{outline:2px solid var(--pps-ring);outline-offset:2px}
.pps-title{margin:12px 0 0;font-size:14px;line-height:1.5;color:var(--pps-muted)}
.pps-title b{font-weight:500;color:var(--text,#DADADF)}
.pps-set{margin:20px 0 0;padding:0;border:0;min-width:0}
.pps-set legend{padding:0;margin:0 0 4px;font-size:14px;font-weight:600;color:var(--text-strong,#F2F2F5)}
.pps-f{display:flex;align-items:center;gap:12px;border-top:1px solid var(--line,#2A2A2E)}
.pps-f:first-of-type{border-top:0}
.pps-f label{flex:1;min-width:0;display:grid;grid-template-columns:20px minmax(0,auto) minmax(0,1fr);align-items:center;gap:0 12px;min-height:44px;margin:0;padding:8px 0;font-weight:400;cursor:pointer}
.pps-f input{width:20px;height:20px;margin:0;accent-color:#6E4FE0;cursor:pointer}
.pps-f input:focus-visible{outline:2px solid var(--pps-ring);outline-offset:2px}
.pps-n{font-size:15px;font-weight:500;color:var(--text-strong,#F2F2F5)}
.pps-v{font-size:14px;color:var(--pps-muted);text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pps-f.is-empty label{cursor:default}
.pps-f.is-empty input{cursor:not-allowed}
.pps-f.is-empty .pps-n{color:var(--pps-muted)}
.pps-f a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;font-size:14px;font-weight:600;color:var(--accent-text,#B39DFA)}
.pps-notes{margin:16px 0 0;padding:12px 0 0 0;border-top:1px solid var(--line,#2A2A2E);list-style:none;font-size:14px;line-height:1.5;color:var(--pps-muted)}
.pps-notes li{margin:0 0 4px}
.pps-notes li:last-child{margin:0}
.pps-save{margin:12px 0 0}
@media (max-width:520px){
  .pps-link{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .pps-url{grid-column:1/-1}
  .pps-f label{grid-template-columns:20px minmax(0,1fr);padding:10px 0}
  .pps-v{grid-column:2;text-align:left;white-space:normal;overflow-wrap:anywhere}
}
@media (prefers-reduced-motion:reduce){.pps-sw::after,.pps-st,.pps-b{transition:none}}
`;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const CHIP = new Map(Object.values(P3_CHIPS).flat().map(t => [t.toLowerCase(), t] as [string, string]));
const MEET: Record<string, string> = { developer: "Developers", designer: "Designers", business: "Company builders" };

/** the first time on: name, photo, build, city picture; the place only if they already show it on their city's page */
export const ppDefaults = (placeShown: boolean): PpShow => ({ name: true, photo: true, build: true, place: placeShown, meet: false, city: true });

/** what the page may show: a field shows only when it is ticked and filled */
export function ppView(d: PpData, s: PpShow) {
  const nm = s.name ? String(d.name || "").trim().slice(0, 80) : "";
  const who = nm || "@" + d.handle, first = nm ? nm.split(/\s+/)[0]! : "@" + d.handle;
  const tags = s.build ? d.build.map(t => CHIP.get(t.toLowerCase()) || t).filter(Boolean).slice(0, 5) : [];
  const place = s.place ? String(d.place || "").trim().slice(0, 60) : "";
  const meet = s.meet ? d.meet.map(k => MEET[k]).filter(Boolean).map((x, i) => i ? x!.toLowerCase() : x!) : [];
  const head = (work: string) => work && place ? `${who}, ${work} in ${place}` : work ? `${who}, ${work}` : place ? `${who} in ${place}` : `${who} on Caldera`;
  const work2 = tags.slice(0, 2).join(" and "), h1 = head(work2);
  let title = work2 || place ? head(work2) + " | Caldera" : `${who} on Caldera`;
  if (title.length > 60 && tags.length > 1) title = head(tags[0]!) + " | Caldera";
  if (title.length > 60) title = title.replace(/ \| Caldera$/, "");
  const pic = s.city && d.hasCity, poss = /s$/i.test(first) ? first + "'s" : first + "'s";
  const tail = pic ? `See ${poss} work as a living 3D city on Caldera, and join to connect.` : `Join Caldera to connect with ${first}.`;
  const desc = (work2 && place ? `${who} builds ${work2} in ${place}. ${tail}` : work2 ? `${who} builds ${work2}. ${tail}` : place ? `${who} is based in ${place}. ${tail}`
    : `${who} is on Caldera, where GitHub repos become a living 3D city. Join to connect with ${first}.`).slice(0, 155);
  return { who, first, poss, nameShown: !!nm, photo: s.photo && d.photo ? d.photo : null, tags, place, meet, pic, h1, title, desc };
}

export function ppPage(d: PpData, s: PpShow, base: string): string {
  const v = ppView(d, s), h = esc(d.handle), url = `${base}/people/${h}`, signin = `/signin?next=%2F%40${h}%2F`;
  const ld: any = { "@context": "https://schema.org", "@type": "ProfilePage", url, mainEntity: { "@type": "Person", name: v.who, alternateName: "@" + d.handle, url: `${base}/@${d.handle}/` } };
  if (v.photo) ld.mainEntity.image = base + v.photo; if (v.tags.length) ld.mainEntity.knowsAbout = v.tags; if (v.place) ld.mainEntity.homeLocation = { "@type": "Place", name: v.place };
  const facts = [v.tags.length ? `<div class="pp-fact"><dt>Builds</dt><dd>${esc(v.tags.join(", "))}</dd></div>` : "", v.place ? `<div class="pp-fact"><dt>Based in</dt><dd>${esc(v.place)}</dd></div>` : "",
    v.meet.length ? `<div class="pp-fact"><dt>Wants to meet</dt><dd>${esc(v.meet.join(", "))}</dd></div>` : ""].join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`
    + `<title>${esc(v.title)}</title><meta name="description" content="${esc(v.desc)}"><link rel="canonical" href="${url}"><meta name="robots" content="index,follow,max-image-preview:large">`
    + `<meta property="og:type" content="profile"><meta property="og:site_name" content="Caldera"><meta property="og:url" content="${url}"><meta property="og:title" content="${esc(v.title.replace(/ \| Caldera$/, ""))}"><meta property="og:description" content="${esc(v.desc)}">`
    + (v.pic ? `<meta property="og:image" content="${base}/@${h}/card.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : `<meta name="twitter:card" content="summary">`)
    + `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`
    + `<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`
    + `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap"><style>${PP_CSS}</style></head>`
    + `<body class="pp"><header class="pp-bar"><a class="pp-brand" href="/">Caldera</a><a class="pp-in" href="${signin}">Sign in</a></header>`
    + `<main class="pp-main${v.pic ? " pp-has-city" : ""}"><article class="pp-id">${v.photo ? `<img class="pp-av" src="${esc(v.photo)}" width="80" height="80" alt="Photo of ${esc(v.who)}">` : ""}`
    + `<h1 class="pp-h1">${esc(v.h1)}</h1>${v.nameShown ? `<p class="pp-at">@${h}</p>` : ""}${facts ? `<dl class="pp-facts">${facts}</dl>` : ""}`
    + `<div class="pp-cta"><a class="pp-b" rel="nofollow" href="/join?tp=profile-page&amp;pp=${h}">Join Caldera to connect with ${esc(v.first)}</a><p class="pp-alt">Already a member? <a href="${signin}">Sign in</a></p></div></article>`
    + (v.pic ? `<figure class="pp-city"><a class="pp-city-a" href="/@${h}/"><img src="/@${h}/card.png" width="1200" height="630" decoding="async" alt="${esc(v.who)}&#8217;s city on Caldera"></a><figcaption><span>${esc(v.poss)} city on Caldera</span><a href="/@${h}/">Open the live city</a></figcaption></figure>` : "")
    + `</main><footer class="pp-foot"><div class="pp-foot-in"><p>Caldera is a social network where your GitHub repos become a living 3D city. ${esc(v.first)} chose what this page shows.</p>`
    + `<nav aria-label="Caldera"><a href="/">About Caldera</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></div></footer></body></html>`;
}

const LABEL: Record<PpField, string> = { name: "Name", photo: "Photo", build: "What you build", place: "Where you're based", meet: "Who you want to meet", city: "Your city picture" };
/** the settings block (one card; each change saves at once through POST /v1/settings/public-profile) */
export function ppSettings(d: PpData, on: boolean, s: PpShow, base: string): string {
  const v = ppView(d, s), url = `${base}/people/${esc(d.handle)}`;
  const val: Record<PpField, string> = { name: String(d.name || "").trim(), photo: d.photo ? "Your profile photo" : "", build: d.build.map(t => CHIP.get(t.toLowerCase()) || t).join(", "), place: d.place,
    meet: d.meet.map(k => MEET[k]).filter(Boolean).map((x, i) => i ? x!.toLowerCase() : x!).join(", "), city: d.hasCity ? "Links to your live city" : "" };
  const add: Record<PpField, string> = { name: "/settings#update", photo: "/settings#photo", build: "/#profile-three", place: "/#profile-three", meet: "/#profile-three", city: "/settings" };
  const rows = PP_FIELDS.map(f => val[f] ? `<div class="pps-f"><label><input type="checkbox" name="${f}"${s[f] ? " checked" : ""}><span class="pps-n">${LABEL[f]}</span><span class="pps-v">${esc(val[f])}</span></label></div>`
    : `<div class="pps-f is-empty"><label><input type="checkbox" name="${f}" disabled aria-describedby="pps-${f}-e"><span class="pps-n">${LABEL[f]}</span><span class="pps-v" id="pps-${f}-e">Not filled in yet</span></label><a href="${add[f]}">Add it</a></div>`).join("");
  return `<style>${PPS_CSS}</style><section class="card pps" id="public-profile" aria-labelledby="pps-t"><div class="pps-head"><div><h3 class="pps-t" id="pps-t">Public profile page</h3><p class="pps-d" id="pps-d">A page about you that anyone can open without signing in</p></div>`
    + `<div class="pps-ctl"><span class="pps-st" id="pps-st" role="status" aria-live="polite"></span><button type="button" class="pps-sw" id="pps-sw" role="switch" aria-checked="${on}" aria-labelledby="pps-t" aria-describedby="pps-d"></button></div></div>`
    + `<p class="pps-off" id="pps-off"${on ? " hidden" : ""}>Off. Nobody can open the page and search engines cannot list it.</p>`
    + `<div class="pps-on" id="pps-on"${on ? "" : " hidden"}><p class="pps-lbl" id="pps-link-l">Your page</p><div class="pps-link"><a class="pps-url" id="pps-url" href="${url}" target="_blank" rel="noopener" aria-labelledby="pps-link-l pps-url">${url}</a>`
    + `<a class="pps-b" href="${url}" target="_blank" rel="noopener">Open</a><button class="pps-b" type="button" id="pps-copy">Copy</button></div><p class="pps-title">Page title: <b id="pps-title">${esc(v.h1)}</b></p>`
    + `<fieldset class="pps-set"><legend>Show on the page</legend>${rows}</fieldset><ul class="pps-notes"><li>Search engines such as Google can find and list this page.</li>`
    + `<li>The page shows your @handle and the items you tick. Nothing else from your account is shown.</li><li>Search engines can take a while to drop the page after you turn it off.</li></ul></div></section>`
    + `<script>${PPS_JS}</script>`;
}
const PPS_JS = `(function(){var sw=document.getElementById('pps-sw');if(!sw||!window.fetch)return;var on=document.getElementById('pps-on'),off=document.getElementById('pps-off'),st=document.getElementById('pps-st'),ttl=document.getElementById('pps-title'),t;
function say(x,c){clearTimeout(t);st.textContent=x;st.className='pps-st '+c;if(c==='is-on'&&x==='Saved')t=setTimeout(function(){st.className='pps-st'},2000)}
function show(){var o=sw.getAttribute('aria-checked')==='true';on.hidden=!o;off.hidden=o}
function save(el,body,undo){el.setAttribute('aria-busy','true');say('Saving','is-on');fetch('/v1/settings/public-profile',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.ok?r.json():Promise.reject()}).then(function(j){el.removeAttribute('aria-busy');if(j.title)ttl.textContent=j.title;say('Saved','is-on')},function(){el.removeAttribute('aria-busy');undo();say('Not saved. Try again','is-err')})}
sw.addEventListener('click',function(){var was=sw.getAttribute('aria-checked')==='true';sw.setAttribute('aria-checked',String(!was));show();save(sw,{on:!was},function(){sw.setAttribute('aria-checked',String(was));show()})});
document.querySelectorAll('.pps-f input').forEach(function(i){i.addEventListener('change',function(){save(i,{field:i.name,show:i.checked},function(){i.checked=!i.checked})})});
var cp=document.getElementById('pps-copy');cp.addEventListener('click',function(){var u=document.getElementById('pps-url').textContent;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){cp.textContent='Copied';setTimeout(function(){cp.textContent='Copy'},2000)},function(){})})})();`;
