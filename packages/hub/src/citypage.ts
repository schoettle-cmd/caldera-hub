/** City pages /city/<slug> (MB order caldera-city-optin, 12-03). Only members who ticked "Show me on my city's page" on the
 *  place answer count and show; a city gets a page only at CY_MIN or more of them. Counts come from those rows only. */
export const CY_MIN = 3;
import { P3_CHIPS } from "./homeprofile3.js";
export interface CyMember { handle: string; name?: string | null; headline?: string | null; place: string; build: string[]; kind?: string; avatar?: string | null; id?: string; updated?: string }
export interface CyCity { slug: string; name: string; members: CyMember[]; tag: string | null }

/** "Austin, TX" and "austin" share the slug "austin": the part before the first comma, lower case, ASCII, dashes */
export function cySlug(place: string): string {
  const head = String(place || "").split(",")[0].normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return head.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
}
/** the most used spelling of the place's first part, e.g. "Austin" */
function cyName(ps: string[]): string {
  const n = new Map<string, number>();
  for (const p of ps) { const h = p.split(",")[0].trim().replace(/\s+/g, " "); if (h) n.set(h, (n.get(h) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1] || (/^[A-Z]/.test(b[0]) ? 1 : 0) - (/^[A-Z]/.test(a[0]) ? 1 : 0) || a[0].localeCompare(b[0]))[0]?.[0] || "";
}
/** the build tag that the most members share, only if 2 or more share it */
export function cyTag(ms: CyMember[]): string | null {
  const n = new Map<string, number>();
  for (const m of ms) for (const t of new Set(m.build.map(x => x.toLowerCase().trim()).filter(Boolean))) n.set(t, (n.get(t) || 0) + 1);
  const top = [...n].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return top[0]?.[0] || null;
}
/** tags 2+ members share, most shared first (max 5) */
export function cyTags(ms: CyMember[]): string[] {
  const n = new Map<string, number>();
  for (const m of ms) for (const t of new Set(m.build.map(x => x.toLowerCase().trim()).filter(Boolean))) n.set(t, (n.get(t) || 0) + 1);
  return [...n].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([t]) => t);
}
/** opted-in members grouped by city; only cities with CY_MIN+ members */
export function cyCities(ms: CyMember[], min = CY_MIN): CyCity[] {
  const g = new Map<string, CyMember[]>();
  for (const m of ms) { const s = cySlug(m.place); if (!s) continue; (g.get(s) || g.set(s, []).get(s)!).push(m); }
  return [...g].filter(([, l]) => l.length >= min).map(([slug, l]) => ({ slug, name: cyName(l.map(m => m.place)), members: l, tag: cyTag(l) }))
    .sort((a, b) => b.members.length - a.members.length || a.slug.localeCompare(b.slug));
}
const CY_BRAND = " | Caldera";
const cyEsc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
const CY_CASE = new Map(Object.values(P3_CHIPS).flat().map(t => [t.toLowerCase(), t]));
/** a stored tag in the chip casing ("ai agents" -> "AI agents"), else as stored */
export const cyShow = (t: string) => CY_CASE.get(t.toLowerCase()) || t;
const cyNoun = (c: CyCity) => c.members.every(m => (m.kind || "developer") === "developer") ? "developers" : "builders";
const cyCut = (t: string, n: number) => t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
/** search title (<= 60) and description (<= 160), only from the real count and shared tags */
export function cyMeta(c: CyCity): { title: string; desc: string; h1: string } {
  const n = c.members.length, noun = cyNoun(c), Noun = noun[0].toUpperCase() + noun.slice(1), tags = cyTags(c.members).slice(0, 3).map(cyShow);
  const max = 60 - CY_BRAND.length, withTag = tags[0] ? `${Noun} in ${c.name} who build ${tags[0]}` : "";
  let title = withTag && withTag.length <= max ? withTag : `${n} ${noun} in ${c.name}`;
  if (title.length > max) { const fix = `${n} ${noun} in `; title = fix + cyCut(c.name, max - fix.length); }
  const lead = `${n} ${noun} based in ${c.name} list themselves on Caldera.`, tail = " See each person's public page and what they build.";
  let desc = "";
  for (let k = Math.min(2, tags.length); k >= 0 && !desc; k--) { const d = lead + (k ? ` Shared work: ${tags.slice(0, k).join(", ")}.` : "") + tail; if (d.length <= 160) desc = d; }
  if (!desc) desc = cyCut(lead, 160);
  return { title: title + CY_BRAND, desc, h1: `${n} ${noun} in ${c.name} on Caldera` };
}
const cyInit = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("").toUpperCase() || "?";
/** the page body between the site header and footer (design: scratchpad city-optin/DESIGN.md) */
export function cyMain(c: CyCity, o: { signedIn: boolean; viewerUnlisted?: boolean }): string {
  const m = cyMeta(c), tags = cyTags(c.members).slice(0, 3).map(cyShow), city = cyEsc(c.name);
  const list = c.members.slice(0, 120).map(p => {
    const nm = p.name && String(p.name).trim() ? String(p.name) : "@" + p.handle;
    const av = p.avatar ? `<img class="cy-av" src="${cyEsc(p.avatar)}" alt="" width="40" height="40" decoding="async" loading="lazy">` : `<span class="cy-av" aria-hidden="true">${cyEsc(cyInit(nm.replace(/^@/, "")))}</span>`;
    const hl = p.headline && String(p.headline).trim() ? String(p.headline) : p.build.slice(0, 2).map(cyShow).join(" · ");
    return `<li><a class="cy-c" href="/@${cyEsc(p.handle)}/">${av}<span class="cy-t"><span class="cy-n">${cyEsc(nm)}</span><span class="cy-h">@${cyEsc(p.handle)}</span>${hl ? `<span class="cy-hl">${cyEsc(hl)}</span>` : ""}</span></a></li>`;
  }).join("");
  const side = !o.signedIn ? `<div class="cy-cta"><a class="btn" href="/join?tp=city-page">Join Caldera</a><p>Based in ${city}? Your page can be listed here too.</p></div>`
    : o.viewerUnlisted ? `<p class="cy-note">You're based in ${city} too. To be listed, tick "Show me on my city's page" in <a href="/settings#city-page">Settings</a>.</p>` : "";
  const more = c.members.length > 120 ? `<p class="cy-more">and ${c.members.length - 120} more</p>` : "";
  return `<main class="cy"><header class="cy-head"><div class="cy-intro"><h1>${cyEsc(m.h1)}</h1><p class="cy-lede">Members based in ${city} who chose to be listed here. Each name opens their public page.</p>${tags.length ? `<p class="cy-tags"><span>What they build:</span> <span class="cy-tl">${tags.map(cyEsc).join(" · ")}</span></p>` : ""}</div>${side}</header><h2 class="cy-sr">Members</h2><ul class="cy-list">${list}</ul>${more}</main>`;
}
export function cyHead(c: CyCity, hub: string): string {
  const m = cyMeta(c), url = `${hub.replace(/\/$/, "")}/city/${c.slug}`;
  return `<title>${cyEsc(m.title)}</title><meta name="description" content="${cyEsc(m.desc)}"><link rel="canonical" href="${cyEsc(url)}"><meta property="og:title" content="${cyEsc(m.title.slice(0, -CY_BRAND.length))}"><meta property="og:description" content="${cyEsc(m.desc)}"><meta property="og:url" content="${cyEsc(url)}"><style>${CY_CSS}</style>`;
}
export const CY_CSS = `.cy{max-width:960px;margin:0 auto;padding:40px 24px 72px}
.cy-head{display:flex;align-items:flex-end;justify-content:space-between;gap:24px 40px;flex-wrap:wrap;margin:0 0 28px}
.cy-intro{flex:1 1 420px;min-width:0}
.cy h1{margin:0 0 8px;font:600 clamp(1.75rem,4vw,2.4rem)/1.15 var(--font-display);color:var(--text-strong);text-wrap:balance}
.cy-lede{margin:0;max-width:60ch;font-size:15px;line-height:1.55;color:var(--text)}
.cy-tags{margin:12px 0 0;font-size:13.5px;line-height:1.5;color:var(--text-muted)}
.cy-tl{font-family:var(--font-mono);color:var(--text)}
.cy-cta{flex:0 1 280px;display:flex;flex-direction:column;align-items:flex-start;gap:8px}
.cy-cta p{margin:0;font-size:13.5px;line-height:1.45;color:var(--text-muted)}
.cy-note{flex:0 1 320px;margin:0;font-size:13.5px;line-height:1.45;color:var(--text-muted)}
.cy-note a{color:var(--accent-text)}
.cy-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.cy-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.cy-c{display:flex;align-items:center;gap:12px;min-height:72px;padding:12px 16px;box-sizing:border-box;border:1px solid var(--line-strong);border-radius:var(--radius-lg);background:var(--bg-raised);color:var(--text);text-decoration:none!important;transition:border-color .12s ease,background-color .12s ease}
.cy-c:hover{border-color:var(--accent)}
.cy-c:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.cy-av{flex:none;width:40px;height:40px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent-text);font:600 14px/1 var(--font-body)}
.cy-t{min-width:0;display:flex;flex-direction:column;gap:2px}
.cy-n{display:flex;align-items:baseline;gap:8px;min-width:0;font:600 15px/1.3 var(--font-body);color:var(--text-strong)}
.cy-h{font:400 12.5px/1.3 var(--font-mono);color:var(--text-muted)}
.cy-n,.cy-h,.cy-hl{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cy-hl{font-size:13.5px;line-height:1.4;color:var(--text)}
.cy-more{margin:16px 0 0;font-size:13.5px;color:var(--text-muted)}
@media (max-width:700px){.cy{padding:24px 16px 56px}.cy-head{margin-bottom:20px}.cy-cta{flex-basis:100%}.cy-cta .btn{width:100%;justify-content:center}.cy-list{grid-template-columns:minmax(0,1fr);gap:8px}.cy-c{min-height:64px}}
@media (prefers-reduced-motion:reduce){.cy-c{transition:none}}`;
/** city_landing detail: where the visitor came from */
export function cyRef(referer: unknown, host: string): string {
  const r = String(referer || ""); if (!r) return "direct";
  let h = ""; try { h = new URL(r).hostname.toLowerCase(); } catch { return "other"; }
  if (h === host.toLowerCase() || h.endsWith("." + host.toLowerCase())) return "internal";
  if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|yandex|baidu|brave|startpage|qwant)\./.test(h) || /^search\./.test(h)) return "search";
  if (/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/.test(h)) return "ai";
  if (/(^|\.)(t\.co|x\.com|twitter\.com|linkedin\.com|lnkd\.in|facebook\.com|instagram\.com|reddit\.com|news\.ycombinator\.com|threads\.net|bsky\.app)$/.test(h)) return "social";
  return "other";
}
