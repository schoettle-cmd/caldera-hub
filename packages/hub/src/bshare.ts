/**
 * Share my building (daily feature vir-cal-my-building-share-image, 12-06; Fable design scratchpad bshare/): the owner
 * picks one public tower; the hub draws a 1200x630 picture of it with its height from their work
 * (/@<h>/b/<repo>.png) and a link that opens the city on that tower (/@<h>/city.html#b=<repo>&src=bshare).
 * Events: cal_bld_share (copy, share or download; detail = how), cal_bld_land (a friend opens the link),
 * cal_bld_join (sign-up with tp=bshare, join.ts). No giver reward.
 */
import { refParam } from "./refcount";
export interface Tower { repo: string; floors: number; commits: number; lang: string; week: number }
const hpx = (commits: number) => 16 + Math.min(230, Math.round(34 * Math.log2(1 + Math.max(0, commits) / 8)));   // city.ts bh(), city scale
/** public towers from city-data, tallest first; claimed upgrade floors count (8 px each, as in the city) */
export function towers(city: any, extra: Record<string, number> = {}): Tower[] {
  const out: Tower[] = [];
  for (const d of Array.isArray(city?.districts) ? city.districts : []) { if (d?.apart || d?.uc) continue;
    for (const r of Array.isArray(d?.repos) ? d.repos : []) {
      if (!r || r.kind || r.locked || r.priv || r.public === false || typeof r.name !== "string" || !r.name) continue;
      const c = Math.max(0, Math.round(Number(r.commits) || 0)), h = hpx(c) + 8 * Math.min(7, extra[r.name] || 0);
      out.push({ repo: r.name.slice(0, 100), floors: Math.max(1, Math.round(h / 8)), commits: c, lang: String(r.language || ""), week: Number(r.week) || 0 });
    } }
  return out.sort((a, b) => b.floors - a.floors || b.commits - a.commits);
}
const x = (v: string) => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const nf = (n: number) => Math.round(n).toLocaleString("en-US");
export const floorsLine = (t: Tower) => `${nf(t.floors)} ${t.floors === 1 ? "floor" : "floors"} from ${nf(t.commits)} ${t.commits === 1 ? "commit" : "commits"} in the last 12 months`;
const LANG: Record<string, string> = { TypeScript: "#3178C6", JavaScript: "#E8C547", Python: "#4FB89A", HTML: "#E07A4F", Swift: "#F05138", CSS: "#8B6CF6", Go: "#2DB6D6", Rust: "#D9825B", Ruby: "#E0445A", Java: "#C98A3B", Kotlin: "#A97BFF", "C++": "#F06292", C: "#8A9BA8", Shell: "#6CC24A" };
const shade = (hex: string, f: number) => "#" + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f)))).map(v => v.toString(16).padStart(2, "0")).join("");
const cut = (s: string, n: number) => s.length > n ? s.slice(0, n) + "…" : s;
/** the picture (SVG; the server turns it into a PNG) */
export function bsImage(o: { tower: Tower; handle: string; name: string; logo: string }): string {
  const t = o.tower, inCity = t.floors * 8, s = Math.min(424 / (inCity + 12), 3), H = inCity * s, hw = 25 * s, hd = 12.5 * s, cx = 336, base = 520;
  const col = LANG[t.lang] || "#7C8CFF", L = shade(col, .62), R = shade(col, .82), T = shade(col, 1.15);
  const top = Math.max(96, Math.round(base - H - hd));
  let win = ""; const rows = Math.max(1, Math.floor(H / (8 * s))), lit = Math.min(.9, .2 + t.week / 20);
  for (let k = 0; k < rows; k++) { const y = base - (k + .5) * (H / rows);
    for (let c = 1; c <= 3; c++) { const on = ((k * 7 + c * 13 + t.repo.length) % 10) / 10 < lit, fx = (c / 4) * hw;
      win += `<path d="M${(cx - hw + fx).toFixed(1)} ${(y + fx / 2).toFixed(1)}v${(-3 * s).toFixed(1)}" stroke="${on ? "#FFE3A0" : "#0E0E11"}" stroke-width="${(2 * s).toFixed(1)}" opacity="${on ? 1 : .35}"/>`
        + `<path d="M${(cx + fx).toFixed(1)} ${(y + hd - fx / 2).toFixed(1)}v${(-3 * s).toFixed(1)}" stroke="${on ? "#FFE3A0" : "#0E0E11"}" stroke-width="${(2 * s).toFixed(1)}" opacity="${on ? 1 : .35}"/>`; } }
  const p = (pts: number[][]) => pts.map(q => q.map(v => v.toFixed(1)).join(" ")).join(" ");
  const tower = `<polygon fill="${L}" points="${p([[cx - hw, base], [cx, base + hd], [cx, base + hd - H], [cx - hw, base - H]])}"/>`
    + `<polygon fill="${R}" points="${p([[cx, base + hd], [cx + hw, base], [cx + hw, base - H], [cx, base + hd - H]])}"/>`
    + `<polygon fill="${T}" points="${p([[cx - hw, base - H], [cx, base - H - hd], [cx + hw, base - H], [cx, base + hd - H]])}"/>` + win;
  let ticks = ""; for (let f = 10; f < t.floors; f += 10) { const y = base - (f / t.floors) * (base - top); if (y > top + 8) ticks += `<path d="M106 ${y.toFixed(1)}h12"/>`; }
  const r = t.repo, rs = r.length > 24 ? cut(r, 23) : r, [n0, ny] = r.length <= 12 ? [72, 284] : r.length <= 17 ? [56, 280] : [40, 276];
  const ns = Math.max(28, Math.min(n0, Math.floor(488 / (rs.length * .7))));   // the server's fallback face is wide: keep the name inside the 488 px column
  const nm = String(o.name || "").trim(), sans = "'IBM Plex Sans',Arial,sans-serif";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#0E0E11"/>`
    + `<rect x="48" y="48" width="536" height="534" rx="20" fill="#18181B" stroke="#2A2A2E"/><path d="M146 520 336 474 526 520 336 566Z" fill="#1F1F24" stroke="#2A2A2E"/>`
    + `<g>${tower}</g><path d="M112 520V${top}" stroke="#8A8A93" stroke-width="2"/><path d="M100 520h24M100 ${top}h24" stroke="#8B6CF6" stroke-width="3" stroke-linecap="round"/><g stroke="#8A8A93" stroke-width="2">${ticks}</g>`
    + `<text x="112" y="${Math.max(76, top - 16)}" text-anchor="middle" font-family="${sans}" font-weight="600" font-size="28" fill="#F2F2F5">${nf(t.floors)}</text>`
    + `<g transform="translate(648,64)">${o.logo}</g><text x="700" y="94" font-family="'Source Serif 4',Georgia,serif" font-weight="600" font-size="30" fill="#F2F2F5">Caldera</text>`
    + `<text x="648" y="${ny}" font-family="${sans}" font-weight="600" font-size="${ns}" fill="#F2F2F5">${x(rs)}</text>`
    + `<text x="648" y="356" font-family="${sans}" font-weight="600" font-size="44" fill="#F2F2F5">${nf(t.floors)} ${t.floors === 1 ? "floor" : "floors"}</text>`
    + `<text x="648" y="400" font-family="${sans}" font-weight="500" font-size="28" fill="#8A8A93">from ${nf(t.commits)} ${t.commits === 1 ? "commit" : "commits"}</text><text x="648" y="436" font-family="${sans}" font-weight="500" font-size="28" fill="#8A8A93">in the last 12 months</text><path d="M648 478h488" stroke="#2A2A2E" stroke-width="2"/>`
    + `<text x="648" y="530" font-family="${sans}" font-weight="600" font-size="28" fill="#F2F2F5">${x(nm ? cut(nm, 26) : "@" + o.handle)}</text>`
    + (nm ? `<text x="648" y="566" font-family="${sans}" font-weight="500" font-size="24" fill="#8A8A93">@${x(o.handle)}</text>` : "")
    + `<text x="1136" y="566" text-anchor="end" font-family="${sans}" font-weight="500" font-size="24" fill="#8B6CF6">caldera.social</text></svg>`;
}

export const SB_CSS = `.sb{box-sizing:border-box;padding:8px 12px;border:1px solid var(--line,#2A2A2E);border-radius:12px;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,#F2F2F5);max-width:100%;min-width:0} .sc+.sb,.rb+.sb,.nb2+.sb,.ug+.sb,.sb+.rb,.sb+.nb2,.sb+.sc{margin-top:12px} .sb-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px} .sb-t{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:6px 14px;border-radius:22px;border:1px solid #7457E8;color:var(--text-strong,#F2F2F5);font-weight:600;font-size:13px;line-height:1.25;font-family:'IBM Plex Sans',Arial,sans-serif;transition:background-color .15s} .sb-t:hover,.sb-t[aria-expanded="true"]{background:rgba(116,87,232,.16)} .sb-g{flex:none;display:block;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round} .sb-m{flex:1 1 200px;min-width:0;font-weight:400;font-size:12.5px;line-height:1.4;color:var(--text-muted,#8A8A93)} .sb-p{display:grid;grid-template-columns:minmax(0,280px) minmax(0,1fr);align-items:start;gap:16px;margin-top:12px;padding:12px 0 4px;border-top:1px solid var(--line,#2A2A2E)} .sb-p[hidden],.sb-b[hidden],.sb-in[hidden]{display:none} .sb-img{display:block;width:100%;height:auto;aspect-ratio:1200/630;border-radius:8px;border:1px solid var(--line,#2A2A2E);background:var(--bg-raised,#18181B);transition:opacity .15s} .sb-img[data-s="load"]{opacity:.5} .sb-side{display:grid;gap:8px;min-width:0} .sb-lb{font-weight:500;font-size:12.5px;line-height:1.4;color:var(--text-muted,#8A8A93)} .sb-sel{box-sizing:border-box;width:100%;max-width:320px;min-height:36px;margin:0;padding:0 10px;border-radius:8px;border:1px solid var(--line,#2A2A2E);background:var(--bg-raised,#18181B);color:var(--text-strong,#F2F2F5);font:500 13px/1.2 'IBM Plex Sans',Arial,sans-serif} .sb-f{margin:0;font-weight:500;font-size:13px;line-height:1.4;font-variant-numeric:tabular-nums;overflow-wrap:anywhere} .sb-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:4px} .sb-b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line,#2A2A2E);color:var(--text-strong,#F2F2F5);font-weight:600;font-size:13px;line-height:1;font-family:'IBM Plex Sans',Arial,sans-serif;white-space:nowrap;text-decoration:none;transition:background-color .15s,border-color .15s} .sb-b:hover{border-color:#8B6CF6} .sb-b1{min-width:104px;border-color:#7457E8;background:#7457E8;color:#fff} .sb-b1:hover{border-color:#6548D6;background:#6548D6} .sb-in{box-sizing:border-box;width:100%;min-width:0;margin:0;padding:8px 10px;border-radius:8px;border:1px solid var(--line,#2A2A2E);background:var(--bg-raised,#18181B);color:var(--text-strong,#F2F2F5);font:400 12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace} .sb-ok{margin:0;min-height:18px;font-weight:500;font-size:12.5px;line-height:1.4;color:var(--text-muted,#8A8A93);overflow-wrap:anywhere} .sb-t:focus-visible,.sb-b:focus-visible,.sb-sel:focus-visible,.sb-in:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px} .sbl{box-sizing:border-box;position:fixed;z-index:30;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));width:300px;max-width:calc(100% - 32px);display:grid;grid-template-columns:16px minmax(0,1fr) 28px;gap:4px 10px;align-items:start;padding:12px;border:1px solid var(--line,#2A2A2E);border-radius:12px;background:var(--bg-raised,#18181B);color:var(--text-strong,#F2F2F5);font-family:'IBM Plex Sans',Arial,sans-serif} .sbl[hidden],.sbl-a[hidden]{display:none} .sbl-g{grid-row:1/span 2;display:block;margin-top:2px;fill:none;stroke:#8B6CF6;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round} .sbl-h{grid-column:2;margin:0;font-weight:600;font-size:15px;line-height:1.3;font-family:inherit;color:inherit;overflow-wrap:anywhere} .sbl-p{grid-column:2;margin:0;font-weight:400;font-size:13px;line-height:1.45;color:var(--text-muted,#8A8A93);font-variant-numeric:tabular-nums} .sbl-x{all:unset;box-sizing:border-box;grid-column:3;grid-row:1/span 2;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;color:var(--text-muted,#8A8A93)} .sbl-x:hover{color:var(--text-strong,#F2F2F5)} .sbl-x svg{display:block;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round} .sbl-a{box-sizing:border-box;grid-column:1/-1;display:inline-flex;align-items:center;justify-content:center;min-height:40px;margin-top:8px;padding:0 16px;border-radius:999px;border:1px solid #7457E8;background:#7457E8;color:#fff;font-weight:600;font-size:13px;line-height:1;text-decoration:none;transition:background-color .15s,border-color .15s} .sbl-a:hover{border-color:#6548D6;background:#6548D6} .sbl-x:focus-visible,.sbl-a:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px} @media (pointer:coarse){.sb-t,.sb-b,.sb-sel{min-height:44px}.sbl-a{min-height:44px}.sbl-x{width:44px;height:44px;margin:-8px -8px 0 0}.sbl{grid-template-columns:16px minmax(0,1fr) 36px}} @media (max-width:600px){.sb-p{grid-template-columns:minmax(0,1fr);gap:12px}.sb-sel{max-width:none}.sb-acts .sb-b{flex:1 1 auto;min-height:44px}.sb-acts .sb-b1{flex-basis:100%}.sb-t{min-height:44px}.sbl{left:12px;right:12px;width:auto;max-width:none;bottom:calc(76px + env(safe-area-inset-bottom,0px))}} @media (prefers-reduced-motion:reduce){.sb-t,.sb-b,.sb-img,.sbl-a{transition:none}}`;
const SB_JS = `<script>(function(){var r=document.querySelector('.sb');if(!r)return;
var t=r.querySelector('.sb-t'),p=r.querySelector('.sb-p'),m=r.querySelector('.sb-m'),img=r.querySelector('.sb-img'),sel=r.querySelector('.sb-sel'),f=r.querySelector('.sb-f'),inp=r.querySelector('.sb-in'),ok=r.querySelector('.sb-ok'),cp=r.querySelector('[data-a="copy"]'),sh=r.querySelector('[data-a="share"]'),dl=r.querySelector('[data-a="dl"]');
var h=r.getAttribute('data-h'),api=r.getAttribute('data-api')||'https://caldera.social',tm=0;
function nf(n){return String(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g,',')}
function cur(){var o=sel.options[sel.selectedIndex],fl=+o.getAttribute('data-f')||0,c=+o.getAttribute('data-c')||0;return{repo:o.value,line:nf(fl)+(fl===1?' floor':' floors')+' from '+nf(c)+(c===1?' commit':' commits')+' in the last 12 months'}}
function link(x){return 'https://caldera.social/@'+h+'/city.html'+(r.getAttribute('data-ref')||'')+'#b='+encodeURIComponent(x.repo)+'&src=bshare'}
function png(x){return api+'/@'+h+'/b/'+encodeURIComponent(x.repo)+'.png'}
function say(s){ok.textContent=s;clearTimeout(tm);if(s==='Link copied')tm=setTimeout(function(){ok.textContent=''},4000)}
function ev(n,x){try{fetch(api+'/v1/bshare/ev',{method:'POST',mode:'no-cors',keepalive:true,body:JSON.stringify({ev:n,h:h,repo:x.repo})})['catch'](function(){})}catch(e){}}
function draw(){var x=cur();f.textContent=x.line;img.setAttribute('data-s','load');img.alt='Share image of '+x.repo+': '+x.line;img.src=png(x);dl.href=png(x)+'?dl=1';dl.setAttribute('download',x.repo+'-caldera.png');inp.hidden=true;inp.value=link(x);say('')}
img.addEventListener('load',function(){img.removeAttribute('data-s')});
img.addEventListener('error',function(){img.removeAttribute('data-s');say('The image is not ready yet. The link still works')});
if(navigator.share)sh.hidden=false;
t.addEventListener('click',function(){var o=p.hidden;p.hidden=!o;m.hidden=o;t.setAttribute('aria-expanded',o?'true':'false');if(o){draw();ev('bshare_open_panel',cur())}});
sel.addEventListener('change',draw);
function manual(){inp.hidden=false;inp.focus();inp.select();var d=false;try{d=document.execCommand('copy')}catch(e){}say(d?'Link copied':'Select the link and copy it')}
cp.addEventListener('click',function(){var x=cur();ev('bshare_copy',x);try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(link(x)).then(function(){say('Link copied')},manual);else manual()}catch(e){manual()}});
sh.addEventListener('click',function(){var x=cur();ev('bshare_share',x);try{navigator.share({title:x.repo+' in @'+h+"'s Caldera city",text:x.repo+': '+x.line,url:link(x)})['catch'](function(e){if(e&&e.name!=='AbortError'){sh.hidden=true;say('Sharing is not available here. Copy the link instead')}})}catch(e){sh.hidden=true;say('Sharing is not available here. Copy the link instead')}});
dl.addEventListener('click',function(){ev('bshare_download',cur())});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!p.hidden&&r.contains(document.activeElement)){t.click();t.focus()}});})();</script>`;
const SBL_JS = `<script>(function(){var c=document.querySelector('.sbl');if(!c)return;var q={};(location.hash||'').replace(/^#/,'').split('&').forEach(function(kv){var i=kv.indexOf('=');if(i>0){try{q[kv.slice(0,i)]=decodeURIComponent(kv.slice(i+1))}catch(e){}}});
if(!q.b)return;var b={};try{b=JSON.parse(c.getAttribute('data-b')||'{}')}catch(e){}if(!Object.prototype.hasOwnProperty.call(b,q.b))return;
var d=b[q.b],h=c.getAttribute('data-h'),v=c.getAttribute('data-v'),api=c.getAttribute('data-api')||'https://caldera.social',a=c.querySelector('.sbl-a');
function nf(n){return String(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g,',')}
c.querySelector('.sbl-h').textContent=(v==='own'?'Your ':'@'+h+"'s ")+q.b;
c.querySelector('.sbl-p').textContent=nf(d[0])+(d[0]===1?' floor':' floors')+' from '+nf(d[1])+(d[1]===1?' commit':' commits')+' in the last 12 months';
if(v==='out'){a.href='https://caldera.social/join?tp=bshare&from='+encodeURIComponent(h);a.hidden=false}
c.hidden=false;
c.querySelector('.sbl-x').addEventListener('click',function(){c.hidden=true});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!c.hidden&&c.contains(document.activeElement))c.hidden=true});
try{window.postMessage({caldera:'focus',repo:q.b,src:q.src||''},'*')}catch(e){}
if(q.src==='bshare'&&v!=='own'){try{fetch(api+'/v1/bshare/ev',{method:'POST',mode:'no-cors',keepalive:true,body:JSON.stringify({ev:'bshare_open',h:h,repo:q.b})})['catch'](function(){})}catch(e){}}})();</script>`;
const GLY = '<svg class="sb-g" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M7 14V4.5h6V14"/><path d="M3 14V3M1.5 3h3M2 8.5h2"/></svg>';
/** the owner's box (owner row on the city page); "" when there is no public tower */
export function sbBox(o: { handle: string; name: string; api: string; towers: Tower[]; done?: boolean }): string {
  if (!o.towers.length) return "";
  const opts = o.towers.slice(0, 60).map((t, i) => `<option value="${x(t.repo)}" data-f="${t.floors}" data-c="${t.commits}"${i ? "" : " selected"}>${x(t.repo)}, ${nf(t.floors)} ${t.floors === 1 ? "floor" : "floors"}</option>`).join("");
  return `<section class="sb" data-h="${x(o.handle)}" data-ref="${refParam(o.handle, "?")}" data-nm="${x(o.name)}" data-api="${x(o.api)}" aria-label="Share my building"><div class="sb-top"><button type="button" class="sb-t" aria-expanded="false" aria-controls="sb-p">${GLY}Share my building</button><span class="sb-m">${o.done ? "&#10003; You shared a building. Share another any time." : "An image of one tower and a link that opens your city on it"}</span></div>`
    + `<div class="sb-p" id="sb-p" hidden><img class="sb-img" alt="" width="1200" height="630" decoding="async"><div class="sb-side"><label class="sb-lb" for="sb-pick">Building</label><select class="sb-sel" id="sb-pick">${opts}</select><p class="sb-f"></p>`
    + `<div class="sb-acts"><button type="button" class="sb-b sb-b1" data-a="copy">Copy link</button><button type="button" class="sb-b" data-a="share" hidden>Share</button><a class="sb-b" data-a="dl" target="_blank" rel="noopener" download>Download image</a></div>`
    + `<input class="sb-in" type="text" readonly hidden aria-label="Link to this building" spellcheck="false"><p class="sb-ok" role="status"></p></div></div></section>${SB_JS}`;
}
/** the landing tag on every city page (hidden until the link's #b= names a public tower) */
export function sblTag(o: { handle: string; viewer: "out" | "in" | "own"; api: string; towers: Tower[] }): string {
  if (!o.towers.length) return "";
  const b: Record<string, [number, number]> = {}; for (const t of o.towers.slice(0, 200)) b[t.repo] = [t.floors, t.commits];
  return `<style>${SB_CSS}</style>` + `<aside class="sbl" hidden data-h="mike" data-v="out" data-api="https://caldera.social" data-b='{"caldera-hub":[41,1204],"orpheus-app":[33,962],"inbox-hero":[18,511]}' aria-label="Shared building"><svg class="sbl-g" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M7 14V4.5h6V14"/><path d="M3 14V3M1.5 3h3M2 8.5h2"/></svg><h2 class="sbl-h"></h2><button type="button" class="sbl-x" aria-label="Close"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8"/></svg></button><p class="sbl-p"></p><a class="sbl-a" target="_blank" rel="noopener" hidden>Build your own city</a></aside>`.replace('data-h="mike"', `data-h="${x(o.handle)}"`).replace('data-v="out"', `data-v="${o.viewer}"`).replace('data-api="https://caldera.social"', `data-api="${x(o.api)}"`)
    .replace(/data-b='[^']*'/, () => `data-b='${JSON.stringify(b).replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/</g, "&lt;")}'`) + SBL_JS;
}
