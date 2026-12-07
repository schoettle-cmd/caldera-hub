/** City pages /city/<slug> (MB order caldera-city-optin, 12-03). Only members who ticked "Show me on my city's page" on the
 *  place answer count and show; a city gets a page only at CY_MIN or more of them. Counts come from those rows only. */
export const CY_MIN = 3;
/** "Ask me about" tags (order fe-cal-ask-me-about-tags, 12-06): up to 5, each up to 32 chars, comma separated, kept in the member's casing */
export const ASK_MAX = 5, ASK_LEN = 32;
export function askParse(v: unknown): { error: string } | { ok: string[] } {
  const out: string[] = [], seen = new Set<string>();
  for (const t0 of String(v ?? "").split(",")) { const t = t0.trim().replace(/\s+/g, " ").replace(/^#+/, ""); if (!t) continue;
    if (t.length > ASK_LEN) return { error: `Each tag can be up to ${ASK_LEN} characters.` };
    const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t); } }
  if (out.length > ASK_MAX) return { error: `Use ${ASK_MAX} tags or fewer.` };
  return { ok: out };
}
/** the ?ask= key: lower case, trimmed */
export const askKey = (t: unknown) => String(t ?? "").trim().replace(/\s+/g, " ").replace(/^#+/, "").toLowerCase().slice(0, ASK_LEN);
/** ask tags in the city, most members first (ties A-Z), with the most used spelling: [shown, key, count] */
export function askTags(ms: CyMember[], max = 10): { t: string; k: string; n: number }[] {
  const n = new Map<string, { n: number; sp: Map<string, number> }>();
  for (const m of ms) for (const t of m.ask || []) { const k = askKey(t); if (!k) continue; const e = n.get(k) || n.set(k, { n: 0, sp: new Map() }).get(k)!; e.n++; e.sp.set(t, (e.sp.get(t) || 0) + 1); }
  return [...n].map(([k, e]) => ({ k, n: e.n, t: [...e.sp].sort((a, b) => b[1] - a[1] || (a[0] === a[0].toLowerCase() ? 1 : 0) - (b[0] === b[0].toLowerCase() ? 1 : 0) || a[0].localeCompare(b[0]))[0][0] }))
    .sort((a, b) => b.n - a.n || a.k.localeCompare(b.k)).slice(0, max);
}
/** members who ask about this key */
export const askFilter = (ms: CyMember[], key: string) => ms.filter(m => (m.ask || []).some(t => askKey(t) === key));
import { P3_CHIPS } from "./homeprofile3.js";
export interface CyMember { handle: string; name?: string | null; headline?: string | null; place: string; build: string[]; kind?: string; avatar?: string | null; id?: string; updated?: string; ask?: string[] }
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
export function cyMain(c: CyCity, o: { signedIn: boolean; viewerUnlisted?: boolean; ask?: string; viewerNoAsk?: boolean }): string {
  const m = cyMeta(c), tags = cyTags(c.members).slice(0, 3).map(cyShow), city = cyEsc(c.name), base = `/city/${c.slug}`;
  const top = askTags(c.members), cur = askKey(o.ask || ""), shown = cur ? askFilter(c.members, cur) : c.members;
  const curT = cur ? (top.find(t => t.k === cur)?.t || (c.members.flatMap(x => x.ask || []).find(t => askKey(t) === cur)) || cur) : "";
  const list = shown.slice(0, 120).map(p => {
    const nm = p.name && String(p.name).trim() ? String(p.name) : "@" + p.handle;
    const av = p.avatar ? `<img class="cy-av" src="${cyEsc(p.avatar)}" alt="" width="40" height="40" decoding="async" loading="lazy">` : `<span class="cy-av" aria-hidden="true">${cyEsc(cyInit(nm.replace(/^@/, "")))}</span>`;
    const hl = p.headline && String(p.headline).trim() ? String(p.headline) : p.build.slice(0, 2).map(cyShow).join(" · ");
    const at = [...(p.ask || [])].sort((x, y) => (askKey(y) === cur ? 1 : 0) - (askKey(x) === cur ? 1 : 0)).map(t => askKey(t) === cur ? `<mark class="cy-hit">${cyEsc(t)}</mark>` : cyEsc(t)).join(" · ");
    return `<li><a class="cy-c" href="/@${cyEsc(p.handle)}/"${cur ? ` data-ask="${cyEsc(cur)}"` : ""}>${av}<span class="cy-t"><span class="cy-n">${cyEsc(nm)}</span><span class="cy-h">@${cyEsc(p.handle)}</span>${hl ? `<span class="cy-hl">${cyEsc(hl)}</span>` : ""}${at ? `<span class="cy-am">Ask me about: <span class="cy-at">${at}</span></span>` : ""}</span></a></li>`;
  }).join("");
  const side = !o.signedIn ? `<div class="cy-cta"><a class="btn" href="/join?tp=city-page">Join Caldera</a><p>Based in ${city}? Your page can be listed here too.</p></div>`
    : o.viewerUnlisted ? `<p class="cy-note">You're based in ${city} too. To be listed, tick "Show me on my city's page" in <a href="/settings#city-page">Settings</a>.</p>`
    : o.viewerNoAsk ? `<p class="cy-note">Tell people what to ask you about. Add topics in <a href="/settings#city-page">Settings</a>.</p>` : "";
  const more = shown.length > 120 ? `<p class="cy-more">and ${shown.length - 120} more</p>` : "";
  const row = top.length ? `<nav class="cy-ask" id="ask" aria-label="Filter members by topic"><span class="cy-ask-l">Ask someone about</span><a class="cy-chip" href="${base}#ask"${cur ? "" : ' aria-current="true"'}>All <span class="cy-k">${c.members.length}</span></a>`
    + top.map(t => `<a class="cy-chip" href="${base}?ask=${encodeURIComponent(t.k)}#ask"${t.k === cur ? ' aria-current="true"' : ""}>${cyEsc(t.t)} <span class="cy-k">${t.n}</span></a>`).join("") + `</nav>` : "";
  const res = !cur ? `<h2 class="cy-sr">Members</h2>`
    : `<div class="cy-res"><h2>${shown.length ? `${shown.length} ${shown.length === 1 ? "person" : "people"} to ask about ${cyEsc(curT)}` : `No one in ${city} lists ${cyEsc(curT)} yet`}</h2><a href="${base}#ask">Show all ${c.members.length}</a></div>`;
  return `<main class="cy"><header class="cy-head"><div class="cy-intro"><h1>${cyEsc(m.h1)}</h1><p class="cy-lede">Members based in ${city} who chose to be listed here. Each name opens their public page.</p>${tags.length ? `<p class="cy-tags"><span>What they build:</span> <span class="cy-tl">${tags.map(cyEsc).join(" · ")}</span></p>` : ""}</div>${side}</header>${row}${res}${list ? `<ul class="cy-list">${list}</ul>` : ""}${more}</main>`;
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
.cy-ask{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 20px;scroll-margin-top:16px}
.cy-ask-l{margin-right:4px;font-size:13.5px;line-height:1.4;color:var(--text-muted)}
.cy-chip{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;box-sizing:border-box;border:1px solid var(--line-strong);border-radius:999px;background:var(--bg-raised);color:var(--text);font:400 13.5px/1 var(--font-body);white-space:nowrap;text-decoration:none!important;transition:border-color .12s ease,background-color .12s ease}
.cy-chip:hover{border-color:var(--accent)}
.cy-chip:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.cy-chip[aria-current]{border-color:var(--accent);background:var(--accent-soft);color:var(--accent-text)}
.cy-k{font:400 12px/1 var(--font-mono);color:var(--text-muted);font-variant-numeric:tabular-nums}
.cy-chip[aria-current] .cy-k{color:inherit}
.cy-res{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px;margin:0 0 12px}
.cy-res h2{margin:0;font:600 18px/1.3 var(--font-display);color:var(--text-strong)}
.cy-res a{font-size:13.5px;line-height:1.4;color:var(--accent-text)}
.cy-am{margin-top:2px;font-size:12.5px;line-height:1.45;color:var(--text-muted);overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.cy-at{color:var(--text)}
.cy-hit{padding:0 4px;border-radius:4px;background:var(--accent-soft);color:var(--accent-text);font-weight:600}
@media (max-width:700px){.cy{padding:24px 16px 56px}.cy-head{margin-bottom:20px}.cy-cta{flex-basis:100%}.cy-cta .btn{width:100%;justify-content:center}.cy-list{grid-template-columns:minmax(0,1fr);gap:8px}.cy-c{min-height:64px}.cy-ask{gap:8px 6px;margin-bottom:16px}.cy-ask-l{flex-basis:100%;margin:0}.cy-chip{min-height:44px;padding:0 14px}.cy-res a{display:inline-flex;align-items:center;min-height:44px}}
@media (prefers-reduced-motion:reduce){.cy-c,.cy-chip{transition:none}}`;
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
