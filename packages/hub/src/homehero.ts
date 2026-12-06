/**
 * Sample city hero (daily feature conv-caldera-sample-city-hero, 12-06): the homepage's live city tile shows a real
 * member's city, rotating among members whose pages are public, with the caption "This is @name. Type your GitHub
 * username to see yours". The tile, the "Show my city" box and every arm of hometest.ts stay as they are: only the
 * tile's city (href, picture, live iframe) and its caption change, so the message test is untouched.
 * Events: cal_sample_city_view (server, detail = handle), cal_sample_city_tap (/c/<h>?tp=hero), then the existing
 * preview step with detail "hero=sample" (the box carries hero=sample) and cal_sample_city_created at sign-up.
 */
export type HeroPick = { handle: string; name?: string | null };

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const TILE_RX = /<a class="hh-city" href="\/@[a-z0-9-]+\/city\.html"[\s\S]*?<\/a>/;
const FORM_RX = /(<form class="hh-try" method="get" action="\/gh">)/;

/** the same page with the tile showing `s`; the page itself when the tile is not there (homepage edited) */
export function heroSwap(page: string, s: HeroPick | null): string {
  if (!s || !/^[a-z0-9][a-z0-9-]{0,38}$/.test(s.handle) || !TILE_RX.test(page)) return page;
  const h = esc(s.handle), nm = esc(String(s.name || "").trim().slice(0, 60) || "@" + s.handle);
  const tile = `<a class="hh-city" href="/c/${h}?tp=hero" data-hero="${h}" aria-label="Open ${nm}'s live Caldera city">`
    + `<span class="hh-frame"><img src="/@${h}/card.png" width="1200" height="630" alt="${nm}'s Caldera city: districts are projects, buildings are repos, lit windows are this week's commits" loading="eager">`
    + `<iframe class="hh-live-city" src="/@${h}/city.html#mini" title="${nm}'s live Caldera city" loading="eager" tabindex="-1" aria-hidden="true" scrolling="no"></iframe></span>`
    + `<script>(function(){var f=document.querySelector('.hh-live-city');if(!f)return;function on(){setTimeout(function(){f.classList.add('on')},120)}if(f.contentDocument&&f.contentDocument.readyState==='complete'&&f.contentDocument.URL!=='about:blank')on();else f.addEventListener('load',on)})();</script>`
    + `<span class="hh-cap"><span class="hh-live" aria-hidden="true"></span>This is @${h}. Type your GitHub username to see yours. <b>Walk in &rarr;</b></span></a>`;
  return page.replace(TILE_RX, () => tile).replace(FORM_RX, '$1<input type="hidden" name="hero" value="sample">');
}

/** one member per visitor per day (stable while they look), from the candidates (handles) */
export function heroPick<T extends HeroPick>(cands: T[], seed: string): T | null {
  if (!cands.length) return null;
  let x = 2166136261; for (let i = 0; i < seed.length; i++) { x ^= seed.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  return cands[x % cands.length]!;
}

/** "Use my GitHub" beside the typed box (order conv-caldera-github-no-typing, 12-06; Fable design scratchpad ghbtn/).
 *  Inside form.hh-try after the input row: the hometest arms (eyebrow, h1, lead) and the pb1 targets stay untouched. */
const GB_HTML = `<div class="gb"><span class="gb-or">or</span><a class="gb-btn" href="/auth/github?tp=ghbtn" rel="nofollow" data-gb><svg class="gb-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg><span class="gb-t" data-gb-t>Use my GitHub</span><span class="gb-note">read-only</span></a></div>`;
const GB_CSS = `.gb{display:flex;align-items:center;gap:12px;margin-top:10px} .gb-or{flex:none;color:var(--text-muted,#8A8A93);font-size:13.5px;line-height:1} .gb-btn{flex:0 1 auto;min-width:0;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border:1px solid var(--line-strong,#3A3A40);border-radius:999px;background:var(--bg-raised,#232327);color:var(--text-strong,#F2F2F5);font:600 15px/1 var(--font-body,'IBM Plex Sans',Arial,sans-serif);text-decoration:none;white-space:nowrap;cursor:pointer;transition:border-color .15s ease,background-color .15s ease} .gb-btn:hover{text-decoration:none;border-color:#8B6CF6;background:var(--bg,#1C1C1F)} .gb-btn:active{background:var(--bg-sunken,#17171A)} .gb-btn:focus-visible{outline:2px solid #B9A6FF;outline-offset:2px} .gb-mark{flex:none;width:18px;height:18px;fill:currentColor} .gb-note{margin-left:2px;padding-left:10px;border-left:1px solid var(--line-strong,#3A3A40);color:var(--text,#DADADF);font-weight:400;font-size:13px;line-height:16px} .gb-btn.is-busy{pointer-events:none;opacity:.7} .gb-btn.is-busy .gb-note{display:none} @media (max-width:480px){.gb-btn{flex:1 1 auto;padding:0 12px}} @media (max-width:339px){.gb-note{display:none}} @media (prefers-reduced-motion:reduce){.gb-btn{transition:none}}`;
const GB_JS = `<script>(function(){var a=document.querySelector('[data-gb]');if(!a)return;var t=a.querySelector('[data-gb-t]');
a.addEventListener('click',function(e){if(e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;a.classList.add('is-busy');a.setAttribute('aria-busy','true');t.textContent='Opening GitHub'});
window.addEventListener('pageshow',function(){a.classList.remove('is-busy');a.removeAttribute('aria-busy');t.textContent='Use my GitHub'});
})();</script>`;
const GB_RX = /(<form class="hh-try" method="get" action="\/gh">[\s\S]*?<\/span>)(<\/form>)/;
export function ghButton(page: string): string {
  if (!GB_RX.test(page) || page.includes('class="gb"')) return page;
  return page.replace(GB_RX, (_m, a, b) => a + GB_HTML + b + GB_JS).replace("</head>", () => `<style>${GB_CSS}</style></head>`);
}
