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
