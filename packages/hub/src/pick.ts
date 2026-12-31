/**
 * "Pick the winner" (Studio order cal-product-pick-winner-v1): a visitor picks which of two cities took less damage in a real,
 * settled battle, watches the shots, then sees the result.
 *   /pick                        goes to the newest settled night with a duel (or to /world when there is none)
 *   /pick/<night>-<a>-<b>        the page of one duel; ?p=a|b is the pick of the friend who sent the link
 *   /pick/<night>-<a>-<b>.png    the link picture: the question and both cities, no result
 * A duel is two member cities that each fired at least one shot at the other in the same night.
 *
 * Rules (each one has a test in test/pick.test.mjs):
 *   - a battle shows only after its result is public (battle.ts openAt, 08:00 PT)
 *   - only listed members: an opt-out, a removal, a taken-down or unlisted profile, or a block between the two, is a 404, also for old links
 *   - every number comes from stored rows (battle_shots, the night's fighters). A value that is not stored is left out
 *   - the result is in the page's data for the last screen, never in the title, the description, the picture or the share text
 *   - read only, but for day counts (pick_watch): no visitor id, no cookie. An open is also counted per door (?ref=, DOORS)
 * Off switch: CALDERA_PICK=0 (404, and the links to it go away).
 */
import http from "node:http";
import { battleAt, dmgAll, launchTimes, openAt, pubNight, ptOff, SWITCH_NIGHT, CLOCK_NIGHT, wholeAt, type Shot } from "./battle";
import { BOT_UA, funnelDay } from "./funnel";
import { pickPage, pickScript } from "./pickpage";
import { pickCard } from "./pickcard";
import { oldBuildings } from "./oldcity";
import type { StreetEv } from "./street";

/** where an open came from; anything else counts as "none" */
export const DOORS = ["home", "member", "gh", "world", "street"] as const;
const LOOK_BACK = 14, SHOW = 4, CAP = 100, KEEP = 60_000;
export type Side = "a" | "b";
export type Building = { x: number; st: string; w: number; fl: number; seed: number; back?: 1; launch?: 1 };
export type PickCity = { h: string; col: string; /** percent at 20:00 PT */ shield: number | null; /** floors of the tallest tower, when a shot of that night recorded it */ floors: number | null; b: Building[] };
export type PickShot = { from: Side; w: string; clock: string; hit: boolean; /** the shield stopped it (else it did no damage) */ stop: boolean; tw: number; f: number };
export type PickRes = { win: Side | null; near: boolean; a: number; b: number };
export type PickData = { key: string; dateShort: string; dateLong: string; /** the night ran on the day and night clock, so the morning is 08:00 PT */ clock: boolean; older: boolean; total: number; teaser: boolean; a: PickCity; b: PickCity; shots: PickShot[]; /** seconds, filmLen */ film: number; res: PickRes; /** shown only with the result */ why: string | null };

export type PickCtx = {
  q: (sql: string) => any; now: () => number; hub: string; on: () => boolean;
  ipOf: (req: http.IncomingMessage) => string; team: (req: http.IncomingMessage) => boolean;
  /** the day's visitor hash that the hub already uses; null for a robot. Used in memory only */ visitor: (req: http.IncomingMessage) => string | null;
  /** settled nights that are public (battlehub.ts) */ store: () => { night: (n: number) => any; shots: (n: number) => Shot[] } | null;
  handleOf: (id: string) => string | null; member: (handle: string) => { id: string; handle: string } | null; logins: (id: string) => string[]; out: (login: string) => boolean;
  dayEv: (handle: string, night: number) => StreetEv[] | null;
  put: (key: "js" | "css" | "json", text: string) => string;
};

// ---------------------------------------------------------------- pure parts
const DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const wall = (t: number) => new Date(t + ptOff(t));
const dayStr = (t: number) => { const d = wall(t); return `${DN[d.getUTCDay()]} ${MN[d.getUTCMonth()]} ${d.getUTCDate()}`; };
const clockStr = (t: number) => { const d = wall(t); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };

/** the damage of one shot with its later fire; an old row without the fire part counts its hit only */
const lossOf = (s: Shot) => { const v = dmgAll(s); return Math.max(0, Number.isFinite(v) ? v : Number(s.f) || 0); };
/** What each city lost to the other city's shots, in percent of one tower (100 = one whole tower), at two decimals.
 *  A tie is equal at two decimals; near is a difference under half a point that is also
 *  at most 15% of the larger loss: 0.10% against 0.50% is not a close result. */
export function resultOf(shots: Pick<Shot, "a" | "d" | "f" | "x">[], a: string, b: string): PickRes {
  const lost = (me: string, by: string) => Math.round(shots.filter(s => s.a === by && s.d === me).reduce((n, s) => n + lossOf(s as Shot), 0) * 10_000) / 100;
  const A = lost(a, b), B = lost(b, a), win: Side | null = A < B ? "a" : B < A ? "b" : null;
  return { win, near: !!win && Math.round(Math.abs(A - B) * 100) < 50 && Math.abs(A - B) <= .15 * Math.max(A, B), a: A, b: B };
}
/** the duels of a night: pairs that fired at each other, the smallest damage difference first; ties last (a tie has no winner to pick) */
export function duelsOf(shots: Shot[]): { a: string; b: string; diff: number }[] {
  const real = (id: string) => !!id && !id.startsWith("~") && !id.startsWith("uc:"), fired = new Set<string>(), out: { a: string; b: string; diff: number }[] = [];
  for (const s of shots) if (real(s.a) && real(s.d) && s.a !== s.d) fired.add(s.a + "\n" + s.d);
  for (const k of fired) { const [a, b] = k.split("\n") as [string, string]; if (a < b && fired.has(b + "\n" + a)) { const r = resultOf(shots, a, b); out.push({ a, b, diff: Math.round(Math.abs(r.a - r.b) * 100) / 100 }); } }
  return out.sort((x, y) => Number(x.diff === 0) - Number(y.diff === 0) || x.diff - y.diff || (x.a + x.b < y.a + y.b ? -1 : 1));
}

const strSeed = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 9973 + 5; };
/** The buildings of a city that day, by the street view's own rules (streetscene.ts SITES and LOTS): a place grows with its commits,
 *  and old buildings fill the free lots. Sizes and styles only, no name of a place. The five tallest stand on the small stage.
 *  `floors` is the stored height of the tallest tower: the first building gets it, and the others stay below it. Heights are in floors,
 *  not yet on the scale of the stage (toScale). */
export function skyline(handle: string, ev: StreetEv[], floors: number | null = null): Building[] {
  const by = new Map<string, { k: string; key: string; n: number; adds: [number, number][] }>();
  for (const e of ev) { if (e.h < 0 || e.h >= 12 || !["p", "c", "r"].includes(e.k)) continue; const key = e.k + ":" + e.s, o = by.get(key) || { k: e.k, key, n: 0, adds: [] }; o.n += e.n; o.adds.push([e.h, e.k === "r" ? 5 : Math.max(1, Math.round(e.n / 2))]); by.set(key, o); }
  const sites = [...by.values()].map(s => ({ ...s, fl: Math.min(26, s.adds.reduce((n, a) => n + a[1], 0)) })).sort((x, y) => y.n - x.n), all: { st: string; w: number; fl: number; seed: number }[] = [];
  sites.filter(s => s.k === "p").slice(0, 12).forEach((s, i) => all.push({ st: s.fl <= 1 ? "house" : ["glass", "deco", "glass", "brick", "brutal", "brick", "deco"][i % 7]!, w: s.fl >= 14 ? 58 : s.fl >= 7 ? 48 : 40, fl: s.fl, seed: strSeed(handle + s.key) }));
  sites.filter(s => s.k === "c").slice(0, 3).forEach(s => all.push({ st: "hub", w: 58, fl: 16 + s.fl, seed: strSeed(handle + s.key) }));
  sites.filter(s => s.k === "r").slice(0, 3).forEach(s => all.push({ st: "civic", w: 62, fl: 5, seed: strSeed(handle + s.key) }));
  oldBuildings(handle).forEach(([st, w, fl, seed]) => all.push({ st, w, fl, seed }));
  const top = all.sort((x, y) => y.fl - x.fl).slice(0, 5);
  if (floors) { const low = Math.min(1, (floors - 1) / top[1]!.fl); top.forEach((b, i) => { b.fl = i ? Math.max(1, Math.round(b.fl * low)) : floors; }); }
  // the places on the stage: the tallest near the middle, the last one behind it; the handle decides which side the others take
  const h = strSeed(handle), side = [[19, 24], [-34, 20], [38, 14]] as const, m = h & 1 ? -1 : 1, turn = (h >> 1) % 3;
  const at = [[-8, 26], side[turn]!, side[(turn + 1) % 3]!, side[(turn + 2) % 3]!, [6, 22]] as const;
  // the order in the list is the order of size (a shot names its tower that way); the back one is drawn first by the scene
  return top.map((b, i) => { const [cx, wMax] = at[i]!, w = Math.max(14, Math.min(wMax, Math.round(b.w * .46))) & ~1; return { x: cx * m - (w >> 1), st: b.st, w, fl: b.fl, seed: b.seed, ...(i === 4 ? { back: 1 as const } : {}), ...(i === 2 ? { launch: 1 as const } : {}) }; });
}
/** One scale for both cities: a floor has the same height in each, and the tallest tower of the two fits the stage (31 floors). */
export function toScale(a: Building[], b: Building[]) {
  const hi = Math.max(1, ...[...a, ...b].map(o => o.fl / 31)); for (const o of [...a, ...b]) o.fl = Math.max(2, Math.round(o.fl / hi));
}
/** The length of the film in seconds, for its scene, its bar and every text that names it: 8 s of night, 11 s for each shot, 8 s of morning.
 *  At most four shots, so at most 60. */
export const filmLen = (shots: number) => 16 + 11 * Math.min(SHOW, shots);
/** One true line on why the result is what it is, from all settled shots between the two cities, or null when no simple line is true.
 *  `hit` = the shot did damage, `stop` = the shield stopped it. */
export function whyOf(shots: { from: Side; w: string; hit: boolean; stop: boolean; f: number }[], win: Side | null, h: Record<Side, string>): string | null {
  if (!shots.length || shots.some(s => s.stop && s.f > 0)) return null;   // a stopped shot with damage: no simple line
  const W: Record<string, string> = { shell: "shell", rocket: "rocket", tactical: "tactical missile", cruise: "cruise missile" };
  if (!win) return shots.some(s => s.hit) ? null : shots.every(s => s.stop) ? "The shields stopped every shot." : "No shot did damage.";
  const lose: Side = win === "a" ? "b" : "a", atWin = shots.filter(s => s.from === lose), onWin = atWin.filter(s => s.hit), onLose = shots.filter(s => s.from === win && s.hit), n = onLose.length, k = onWin.length;
  if (!n || !atWin.length) return null;
  if (!k) return atWin.every(s => s.stop) ? `The shield of @${h[win]} stopped every shot.` : `No shot at @${h[win]} did damage.`;
  if (n > k) return `@${h[lose]} took ${n} hits. @${h[win]} took ${k}.`;
  if (n < k) return `@${h[lose]} took fewer hits, but they did more damage.`;
  const big = W[onLose[0]!.w], small = W[onWin[0]!.w];
  if (n === 1) return big && small && big !== small ? `One hit each. The ${big} did more damage than the ${small}.` : `One hit each. The hit on @${h[lose]} did more damage.`;
  return `${n} hits each. The hits on @${h[lose]} did more damage.`;
}
/** the shots of the film: all of them, or the four with the most damage; in time order */
export function filmShots<T extends { f: number; t: number }>(s: T[]): T[] {
  return s.map((x, i) => ({ x, i })).sort((p, q) => q.x.f - p.x.f || p.i - q.i).slice(0, SHOW).sort((p, q) => p.x.t - q.x.t || p.i - q.i).map(o => o.x);
}

// ---------------------------------------------------------------- the hub's part
export function pickHub(c: PickCtx) {
  c.q("CREATE TABLE IF NOT EXISTS pick_watch (day TEXT, ev TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, ev))").run();
  type Night = { until: number; shots: Shot[]; times: number[]; fighters: any[]; duels: ReturnType<typeof duelsOf> };
  const nights = new Map<number, Night | null>();
  /** a settled, public night (null: not public yet, not run, or from before the evening battles) */
  function nightOf(n: number): Night | null {
    const t = c.now(); if (!Number.isInteger(n) || n < SWITCH_NIGHT || n > pubNight(t) || t < openAt(n)) return null;
    const hit = nights.get(n); if (hit && hit.until > t && hit.until <= t + KEEP) return hit;
    const S = c.store(), row = S?.night(n); if (!S || !row) return null; const shots = S.shots(n) || [];
    const v: Night = { until: t + KEEP, shots, times: n < CLOCK_NIGHT ? shots.map(() => battleAt(n)) : launchTimes(n, shots), fighters: row.fighters || [], duels: duelsOf(shots) };
    if (nights.size > 60) nights.clear(); nights.set(n, v); return v;
  }
  /** the member behind an id or a handle, only when their city may be shown now */
  function who(handle: string | null) { const m = handle ? c.member(handle.toLowerCase()) : null; return m && !c.logins(m.id).some(l => c.out(l)) ? m : null; }
  const parted = (x: string, y: string) => ["msg_blocks", "agent_invite_blocks"].some(t => { try { return !!c.q(`SELECT 1 FROM ${t} WHERE (blocker=? AND blocked=?) OR (blocker=? AND blocked=?)`).get(x, y, y, x); } catch { return false; } });
  type Duel = { n: number; a: { id: string; handle: string }; b: { id: string; handle: string } };
  const keyOf = (d: Duel) => `${d.n}-${d.a.handle}-${d.b.handle}`;
  /** both cities may be shown; the one that comes first in the alphabet is a */
  function open(n: number, x: string | null, y: string | null): Duel | null {
    const p = who(x), r = who(y); if (!p || !r || p.id === r.id || parted(p.id, r.id)) return null;
    return p.handle.toLowerCase() < r.handle.toLowerCase() ? { n, a: p, b: r } : { n, a: r, b: p };
  }
  /** the closest duel of the newest public night that has one */
  function newest(): Duel | null {
    const top = pubNight(c.now());
    for (let n = top; n > top - LOOK_BACK; n--) for (const d of nightOf(n)?.duels || []) { const v = open(n, c.handleOf(d.a), c.handleOf(d.b)); if (v) return v; }
    return null;
  }
  /** a path's "<a>-<b>": a handle may hold a "-", so each split is tried against the duels of the night */
  function find(n: number, rest: string): { d: Duel; swap: boolean } | null {
    const N = nightOf(n); if (!N) return null;
    for (let i = rest.indexOf("-"); i > 0; i = rest.indexOf("-", i + 1)) {
      const x = rest.slice(0, i), d = open(n, x, rest.slice(i + 1)); if (!d) continue;
      if (N.duels.some(o => (o.a === d.a.id && o.b === d.b.id) || (o.a === d.b.id && o.b === d.a.id))) return { d, swap: d.a.handle.toLowerCase() !== x.toLowerCase() };
    }
    return null;
  }
  function dataOf(d: Duel): PickData | null {
    const N = nightOf(d.n); if (!N) return null; const t0 = battleAt(d.n), ids: Record<Side, string> = { a: d.a.id, b: d.b.id };
    const own = N.shots.map((s, i) => ({ s, t: N.times[i]!, f: lossOf(s) })).filter(o => (o.s.a === ids.a && o.s.d === ids.b) || (o.s.a === ids.b && o.s.d === ids.a));
    const city = (k: Side): PickCity => { const f = N.fighters.find((o: any) => o.id === ids[k]), fl = N.shots.find(s => s.d === ids[k] && s.lot === 0 && Number(s.x?.fl) > 0)?.x?.fl;
      return { h: d[k].handle, col: k === "a" ? "#e9a820" : "#2e86de", shield: Number.isFinite(f?.sh) ? Math.round(f.sh * 100) : null, floors: fl ? Math.round(Number(fl)) : null, b: [] }; };
    // a value that only one city has would hint at the result: show it for both cities or for none
    const A = city("a"), B = city("b"); for (const v of ["shield", "floors"] as const) if (A[v] === null || B[v] === null) A[v] = B[v] = null;
    for (const o of [A, B]) o.b = skyline(o.h, c.dayEv(o.h, d.n) || [], o.floors);
    toScale(A.b, B.b);
    const long = wall(t0).getUTCFullYear(), newestN = newest()?.n, res = resultOf(N.shots, ids.a, ids.b);
    const all = own.map(({ s, t, f }) => ({ s, t, f, from: (s.a === ids.a ? "a" : "b") as Side, w: s.w, hit: !s.blocked && f > 0, stop: !!s.blocked })), show = filmShots(all);
    return { key: keyOf(d), dateShort: dayStr(t0), dateLong: `${dayStr(t0)}, ${long}`, clock: d.n >= CLOCK_NIGHT, older: d.n === newestN && d.n < pubNight(c.now()), total: own.length,
      teaser: (["a", "b"] as Side[]).every(k => own.some(o => o.s.a === ids[k] && o.s.w === "rocket")), a: A, b: B,
      shots: show.map(({ s, t, f, from, w, hit, stop }) => ({ from, w, clock: clockStr(t), hit, stop, tw: Math.max(0, Math.min(3, s.lot)), f: Math.round(f * 10_000) / 10_000 })),
      film: filmLen(show.length), res, why: whyOf(all, res.win, { a: A.h, b: B.h }) };
  }

  // ---- counts: a number per Pacific day and event. No cookie, no visitor id, no device data.
  let capDay = "", seen = new Map<string, number>();
  function count(ev: string, who: string, cap: number) {
    try {
      const day = funnelDay(c.now()); if (day !== capDay) { capDay = day; seen = new Map(); }
      const k = who + "|" + ev, n = (seen.get(k) || 0) + 1; if (n > cap || (n === 1 && seen.size >= 50_000)) return; seen.set(k, n);
      c.q("INSERT INTO pick_watch VALUES (?,?,1) ON CONFLICT(day, ev) DO UPDATE SET n=n+1").run(day, ev);
    } catch { /* counting never breaks a page */ }
  }
  /** true: this was an event of this page (counted or left out on purpose) */
  function take(req: http.IncomingMessage, body: string): boolean {
    const m = /^(pick_(?:view|made|watched|share_tap))(?::([^\n]*))?$/.exec(String(body).trim()); if (!m || (m[2] !== undefined && m[1] !== "pick_view")) return false;
    const ua = String(req.headers["user-agent"] || ""), site = req.headers["sec-fetch-site"];
    try { if (!c.on() || !ua || BOT_UA.test(ua) || (site && site !== "same-origin") || c.team(req)) return true; const who = c.ipOf(req) + "|" + ua; count(m[1]!, who, CAP);
      if (m[1] === "pick_view") count("pick_from_" + ((DOORS as readonly string[]).includes(m[2]!) ? m[2] : "none"), who, CAP); } catch { /* counting never breaks a page */ }
    return true;
  }
  /** a person opened a friend's link: once per visitor and day (the hub's one-day visitor hash, kept in memory only) */
  function linkVisit(req: http.IncomingMessage) { try { if (BOT_UA.test(String(req.headers["user-agent"] || ""))) return; const v = c.visitor(req); if (v && !c.team(req)) count("pick_link_visit", v, 1); } catch { /* counting never breaks a page */ } }
  /** per Pacific day, newest first */
  function report(days = 14) {
    const by = new Map<string, any>(), pct = (a: number, b: number) => b ? Math.round(1000 * a / b) / 10 : null;
    for (const r of c.q("SELECT day, ev, n FROM pick_watch WHERE day>=? ORDER BY day DESC").all(funnelDay(c.now() - (days - 1) * 86_400_000)) as any[]) {
      const o = by.get(r.day) || { day: r.day, pick_view: 0, pick_made: 0, pick_watched: 0, pick_share_tap: 0, pick_link_visit: 0, from: Object.fromEntries([...DOORS, "none"].map(k => [k, 0])) };
      if (String(r.ev).startsWith("pick_from_")) o.from[r.ev.slice(10)] = r.n; else o[r.ev] = r.n; by.set(r.day, o); }
    return [...by.values()].map(o => ({ ...o, madePct: pct(o.pick_made, o.pick_view), watchedPct: pct(o.pick_watched, o.pick_made), sharePct: pct(o.pick_share_tap, o.pick_made) }));
  }

  // ---- routes
  const CSP = "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  const asset = () => c.put("js", pickScript()), pics = new Map<string, Promise<Buffer>>();
  function route(req: http.IncomingMessage, res: http.ServerResponse, p: string, url: URL): boolean {
    if (!c.on() || (req.method !== "GET" && req.method !== "HEAD")) return false;
    const go = (to: string, drop: string[] = []) => { const s = new URLSearchParams(url.search); for (const k of drop) s.delete(k); const t = s.toString(); res.writeHead(302, { location: to + (t ? "?" + t : ""), "cache-control": "no-store" }); res.end(); return true; };
    if (/^\/pick\/?$/.test(p)) { const d = newest(); return d ? go("/pick/" + keyOf(d), ["p"]) : go("/world", ["p"]); }
    const m = /^\/pick\/(\d{5,6})-([a-z0-9_-]{3,81}?)(\.png)?\/?$/i.exec(p), f = m ? find(+m[1]!, m[2]!) : null; if (!m || !f) return false;   // the hub's own 404
    const key = keyOf(f.d), pick = url.searchParams.get("p");
    if (f.swap || m[2] !== key.slice(m[1]!.length + 1)) { if (f.swap && (pick === "a" || pick === "b")) url.searchParams.set("p", pick === "a" ? "b" : "a"); return go(`/pick/${key}${m[3] || ""}`); }
    const d = dataOf(f.d); if (!d) return false;
    if (m[3]) {
      let b = pics.get(key); if (!b) { if (pics.size >= 24) pics.delete(pics.keys().next().value!); b = pickCard(d); pics.set(key, b); b.catch(() => pics.delete(key)); }
      b.then(png => { res.writeHead(200, { "content-type": "image/png", "content-length": png.length, "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" }); res.end(req.method === "HEAD" ? undefined : png); },
        e => { console.error("[pick] picture", e?.message); res.writeHead(503, { "cache-control": "no-store" }); res.end(); });
      return true;
    }
    const friend: Side | null = pick === "a" || pick === "b" ? pick : null; if (friend && req.method === "GET") linkVisit(req);
    const html = pickPage(d, { js: asset(), hub: c.hub, friend, alt: url.searchParams.get("screen") === "b" });
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-robots-tag": "noindex" });
    res.end(req.method === "HEAD" ? undefined : html); return true;
  }
  /** the links on /world and on a street show only when there is a duel to open */
  const has = () => { try { return c.on() && !!newest(); } catch (e: any) { console.error("[pick]", e?.message); return false; } };
  return { route, take, report, asset, has, data: (key: string) => { const m = /^(\d+)-(.+)$/.exec(key), f = m ? find(+m[1]!, m[2]!) : null; return f ? dataOf(f.d) : null; } };
}
