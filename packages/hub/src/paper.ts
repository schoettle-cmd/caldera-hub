/** The daily paper (cal-product-daily-paper-v1): at most three true lines for each half of the day, made on the server from real
 *  events. The page block (worldday.ts) and the morning mail (battle.ts battleEmail) print the same lines.
 *  Morning paper, 08:00-20:00 PT: the newest PUBLIC night (the caller passes only shots of a public night, never the running one).
 *  Evening paper, 20:00-08:00 PT: what was built in the build day that ended at 20:00 PT. It says nothing about the battle.
 *  House rules, all tested in test/paper.test.mjs: member cities only in a battle line; a private repo is a size, never a name;
 *  "pushes" for a public city; no "@", no "$"; fewer events = fewer lines; no events = one quiet sentence (drawn by the reader). */
import { ptOff, wholeAt, battleAt, lastNight, usdOf, heldOf, fallenOf, isUnclaimed, RAIDERS, type Shot } from "./battle";
import { buildDay } from "./landlog";

/** t: text parts, the odd ones are bold (names and figures). go: the link's words. href: a path on the hub. w: who the line is about */
export interface PaperLine { k: string; t: string[]; href: string; go: string; w?: string[] }
export interface Paper { ed: "am" | "pm"; /** "Wed, Dec 30" */ date: string; /** the season-free night number people see: 1 = the first battle */ night: number; lines: PaperLine[] }

export const PAPER_MAX = 3;
export const PAPER_FILM = "/world?view=battle&replay=1";
const FILM = PAPER_FILM, WATCH = "Watch the film", MAP = "Open the world map";
const HANDLE = /^[\w.-]{1,64}$/, REPO = /^[\w.-]+\/[\w.-]+$/;
const cityHref = (h: string) => "/c/" + encodeURIComponent(h), cityGo = (h: string) => `Open ${h}'s city`;
const n1 = (n: number, w: string, p = w + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? w : p}`;
/** a public "owner/name", or null: a private repo's id ("private:...") and anything odd never pass */
export const publicRepo = (r: string): string | null => REPO.test(String(r || "")) && !/^private:/i.test(r) ? r : null;

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** the Pacific date of an instant: "Wed, Dec 30" */
export function paperDate(t: number): string { const d = new Date(t + ptOff(t)); return `${WD[d.getUTCDay()]}, ${MO[d.getUTCMonth()]} ${d.getUTCDate()}`; }
/** the edition on sale at an instant, its date and the night it belongs to (n: the night's own number; the evening one has no result) */
export function editionAt(at: number): { ed: "am" | "pm"; n: number; date: string } {
  const n = lastNight(at);
  if (at >= wholeAt(n) && at < battleAt(n + 1)) return { ed: "am", n, date: paperDate(wholeAt(n)) };
  return { ed: "pm", n: at >= battleAt(n) && at < wholeAt(n) ? n : n + 1, date: paperDate(buildDay(at).from) };
}

/** the shots of a night that may be printed: between listed cities only (the raiders may be the other side of one) */
const fair = (s: Shot, who: (id: string) => string | null) => (s.a === RAIDERS || !!who(s.a)) && (s.d === RAIDERS || !!who(s.d)) && !isUnclaimed(s.a) && !isUnclaimed(s.d);
const WEAPON: Record<string, string> = { cruise: "a cruise missile", tactical: "a tactical missile", rocket: "a guided rocket", shell: "an artillery shell" };

/** All the morning's lines, best first; the reader takes the first PAPER_MAX (pick). who: the bare handle of a member whose city is
 *  on the map, else null. shotsOf: a public night's shots, nights counted back from this one (0 = this night). */
export function morningLines(o: { shotsOf: (back: number) => Shot[]; who: (id: string) => string | null }): PaperLine[] {
  const who = (id: string) => { if (id === RAIDERS || isUnclaimed(id)) return null; const h = o.who(id); return h && HANDLE.test(h) ? h : null; };
  const all = o.shotsOf(0), shots = all.filter(s => fair(s, who)), out: PaperLine[] = [];
  if (!shots.length) return out;
  // M1 the winner: the most damage dealt by a city, as everywhere else (nightSummary)
  const att = new Map<string, { usd: number; n: number; hit: number }>();
  for (const s of all) if (s.a !== RAIDERS) { const a = att.get(s.a) || { usd: 0, n: 0, hit: 0 }; a.usd += usdOf(s); a.n++; if (s.f > 0) a.hit++; att.set(s.a, a); }
  const win = [...att].sort((x, y) => y[1].usd - x[1].usd || (x[0] < y[0] ? -1 : 1))[0], wh = win && who(win[0]);
  if (wh && win![1].hit > 0) out.push({ k: "won", t: ["", wh, " won the night: ", win![1].hit === win![1].n ? n1(win![1].n, "shot") : `${win![1].hit} of ${n1(win![1].n, "shot")}`, " landed."], href: FILM, go: WATCH, w: [wh] });
  // M2 the city that fell (one a night, battle.ts fallenOf)
  const fell = fallenOf(all), fh = fell && who(fell);
  if (fh && all.some(s => s.d === fell && usdOf(s) > 0)) out.push({ k: "fell", t: ["", fh, " fell."], href: cityHref(fh), go: cityGo(fh), w: [fh] });
  // M3 the biggest hit: f is the share of ONE building the blast destroyed, so the line says "a building", not "the city"
  const big = shots.filter(s => s.f > 0 && who(s.d)).sort((a, b) => b.f - a.f || usdOf(b) - usdOf(a) || a.k - b.k)[0];
  if (big && Math.round(big.f * 100) >= 1) { const h = who(big.d)!, pc = Math.min(100, Math.round(big.f * 100)); out.push({ k: "hit", t: [`Biggest hit: ${WEAPON[big.w] || "a missile"} took `, pc >= 100 ? "a whole building" : `${pc}%`, pc >= 100 ? " in " : " of a building in ", h, "'s city."], href: cityHref(h), go: cityGo(h), w: [h] }); }
  // M4 the best shield: "none landed" only when that is so; else it says who took the larger part, never a sum
  const def = new Map<string, { n: number; miss: number; took: number; held: number }>();
  for (const s of shots) if (s.d !== RAIDERS) { const d = def.get(s.d) || { n: 0, miss: 0, took: 0, held: 0 }; d.n++; if (!(s.f > 0)) d.miss++; d.took += usdOf(s); d.held += heldOf(s); def.set(s.d, d); }
  const sh = [...def].filter(([id, d]) => who(id) && id !== fell && (d.miss > 0 || d.held > d.took)).sort((x, y) => y[1].miss - x[1].miss || y[1].held - x[1].held || (x[0] < y[0] ? -1 : 1));
  for (const [id, d] of sh) { const h = who(id)!; out.push({ k: "shield", t: d.miss === d.n ? ["", h, `'s shield held: `, n1(d.n, "shot"), " came in, none landed."] : d.miss ? ["", h, "'s shield held ", `${d.miss} of ${n1(d.n, "shot")}`, "."] : ["", h, "'s shield took most of the blast from ", n1(d.n, "shot"), "."], href: cityHref(h), go: cityGo(h), w: [h] }); }
  // M5 the night in two or three counts
  const cities = new Set<string>(); let landed = 0; for (const s of shots) { if (who(s.a)) cities.add(s.a); if (who(s.d)) cities.add(s.d); if (s.f > 0) landed++; }
  const held = shots.length - landed;
  if (cities.size > 1) out.push({ k: "night", t: ["", n1(cities.size, "city", "cities"), " fought. ", n1(landed, "shot"), held ? ` landed, ${held} ${held === 1 ? "was" : "were"} held.` : " landed."], href: FILM, go: WATCH });
  // M6 the longest run of nights two cities fought each other
  const pairs = (ss: Shot[]) => new Set(ss.filter(s => who(s.a) && who(s.d)).map(s => [s.a, s.d].sort().join("|")));
  let live = [...pairs(shots)].sort(), days = 1, top = 1, best: string | null = null;
  while (live.length && days < 30) { const p = pairs(o.shotsOf(days)); live = live.filter(x => p.has(x)); if (live.length) { days++; top = days; best = live[0]!; } }
  if (best && top > 1) { const [a, b] = best.split("|").map(x => who(x)!) as [string, string]; out.push({ k: "rival", t: ["", a, " and ", b, ` have fought ${top} nights in a row.`], href: FILM, go: WATCH, w: [a, b] }); }
  // M7 the cranes
  const re = new Set(shots.filter(s => s.f > 0 && who(s.d)).map(s => s.d)).size;
  if (re) out.push({ k: "cranes", t: ["", n1(re, "city", "cities"), re === 1 ? " was rebuilt. It is whole again by 08:00 PT." : " were rebuilt. All are whole again by 08:00 PT."], href: FILM, go: WATCH });
  return out;
}

/** one member's build day, raw: counts and public repo names only (growthhub.ts buildRaw) */
export interface BuildRow { h: string; /** lots with a first building */ lots: number; /** public repos that shipped a release */ rel: string[]; /** public repo -> merged pull requests */ pr: [string, number][]; /** private commits, and how many repos they are from (a count, never a name) */ priv: number; sites: number; /** public repos opened */ fresh: string[] }
export interface BuildDay { rows: BuildRow[]; c: number; z: number; up: number; push?: { login: string; repo: string; n: number } | null }

/** All the evening's lines, best first. past: the mail of the next morning tells the same day as "yesterday", so no "today" */
export function eveningLines(b: BuildDay, past = false): PaperLine[] {
  const out: PaperLine[] = [], rows = b.rows.filter(r => HANDLE.test(r.h)), top = (f: (r: BuildRow) => number) => rows.filter(r => f(r) > 0).sort((x, y) => f(y) - f(x) || (x.h < y.h ? -1 : 1));
  const last = (r: string) => r.split("/").pop()!, own = (h: string) => ({ href: cityHref(h), go: cityGo(h), w: [h] });
  for (const r of top(r => r.lots)) out.push({ k: "lots", t: ["", r.h, " broke ground on ", n1(r.lots, "lot"), "."], ...own(r.h) });
  for (const r of rows) for (const x of r.rel) if (publicRepo(x)) out.push({ k: "release", t: ["", r.h, " shipped a release of ", last(x), "."], ...own(r.h) });
  for (const [r, repo, n] of rows.flatMap(r => r.pr.map(([p, n]) => [r, p, n] as [BuildRow, string, number])).filter(x => publicRepo(x[1]) && x[2] > 0).sort((x, y) => y[2] - x[2] || (x[1] < y[1] ? -1 : 1)))
    out.push({ k: "pr", t: ["", n1(n, "pull request"), " merged into ", repo, n === 1 ? ": one new building." : `: ${n} new buildings.`], ...own(r.h) });
  for (const r of top(r => r.priv)) out.push({ k: "private", t: ["", r.h, " put up ", n1(r.priv, "commit"), r.sites > 1 ? ` of private work across ${r.sites} sites.` : " of private work."], ...own(r.h) });
  if (b.push && b.push.n > 0 && publicRepo(b.push.repo) && HANDLE.test(b.push.login)) out.push({ k: "push", t: ["", b.push.repo, " took ", n1(b.push.n, "push", "pushes"), past ? "." : " today."], href: "/gh/" + encodeURIComponent(b.push.login), go: cityGo(b.push.login), w: ["gh:" + b.push.login] });
  for (const r of rows) for (const x of r.fresh) if (publicRepo(x)) out.push({ k: "site", t: ["", r.h, " opened a new site: ", last(x), "."], ...own(r.h) });
  const parts = [b.c > 0 && n1(b.c, "commit"), b.z > 0 && n1(b.z, "new lot"), b.up > 0 && `${n1(b.up, "building")} grew`].filter(Boolean) as string[];
  if (parts.length) out.push({ k: "world", t: [past ? "Across the world: " : "Across the world today: ", parts.join(", "), "."], href: "/world", go: MAP });
  return out;
}

/** The first lines that go into print: each kind once, each city once. skip: names or kinds that were said already (the mail's
 *  own lines). Every kind but the world count comes first, so two people's news beats a total. */
export function pick(lines: PaperLine[], max = PAPER_MAX, skip: { who?: string[]; k?: string[] } = {}): PaperLine[] {
  const seen = new Set((skip.who || []).map(x => x.toLowerCase())), kinds = new Set(skip.k || []), out: PaperLine[] = [];
  for (const l of lines) {
    if (out.length >= max) break;
    if (kinds.has(l.k) || (l.w || []).some(x => seen.has(x.toLowerCase()))) continue;
    kinds.add(l.k); for (const x of l.w || []) seen.add(x.toLowerCase()); out.push(l);
  }
  return out;
}
/** what the page gets: no "who" list, only what is printed */
export const forPage = (ls: PaperLine[]) => ls.map(l => ({ k: l.k, t: l.t, href: l.href, go: l.go }));
export const lineText = (l: PaperLine): string => l.t.join("").replace(/[^\x20-\x7e]/g, "");
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const lineHtml = (l: PaperLine): string => l.t.map((x, i) => i % 2 ? `<b>${esc(x)}</b>` : esc(x)).join("");
