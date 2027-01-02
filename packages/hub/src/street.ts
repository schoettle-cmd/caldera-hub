/**
 * The street view: one city as an animated street, from its real events (Studio order cal-product-street-view-v1, tag cal-day-night-v1).
 *   /street/@handle   a member: today's build (08:00-20:00 PT) or the last settled battle night
 *   /street/<login>   a public GitHub land on the World map: build only, "from public GitHub activity, not a member"
 *   /v1/street/<who>  the same data as JSON; /v1/streets the cities that have a street now (an event in the last 48 h)
 * No second copy of the rules: build events come from growth (growthhub.ts) and the land log (landlog.ts), hits from the settled
 * battle results (battlehub.ts state).
 *
 * What may leave the server (each one has a test in test/street.test.mjs):
 *   - private repos: a site number and a commit count, never a name; nothing at all when the member's setting is "anonymous" or "hidden"
 *   - an opt-out, a removal, a taken-down or unlisted profile has no street; a block between two members takes their hits off it
 *   - a hit names only a listed member; all others are only counted (omit)
 *   - a battle is shown only after its morning (08:00 PT), so no hit and no result is out before its public time
 *   - no event is made up: a day with no work is an empty day
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { battleAt, wholeAt, lastNight, nextEdge, ptOff } from "./battle";
import { BOT_UA, funnelDay } from "./funnel";
import { robotRule, watchRobot } from "./watchrobot";
import { streetPage, streetScript } from "./streetpage";
import { crewViews, waited, type CrewData, type CrewPlan } from "./crew";
import type { Shot } from "./battle";
import type { GEvent } from "./growth";
import type { PrivateMode } from "../../../../caldera/packages/plugin/src/city";

const HOUR = 3600_000, ACTIVE = 48 * HOUR, KEEP = 60_000, MAX_EV = 1500, MAX_SHOTS = 400, CAP = 100;
export type StreetEv = { /** p private, c commits, r merged pull requests, a agent events, x other */ k: "p" | "c" | "r" | "a" | "x"; /** a site number for p, "owner/repo" for the rest */ s: string | number; h: number; n: number; x?: "rel" | "ci_green" | "ci_red" | "newrepo" | "issue" };
export type StreetShot = { out: boolean; who: string; w: string; f: number; h: number; sh: number; lot: number; floors?: number };
export type StreetData = { v: "build" | "battle"; handle: string; land: boolean; live: boolean; hEnd: number; d: [string, string]; ev: StreetEv[]; shots: StreetShot[]; omit: number; links: { build?: string; battle?: string }; buildLabel: string; battleLabel: string; /** the city's crew and its plan (crew.ts); never on a public land */ crew?: CrewData };
type Who = { land: false; id: string; handle: string; mode: PrivateMode } | { land: true; lc: string; login: string };
type Raw = { ts: number; k: StreetEv["k"]; s: string; n: number; x?: StreetEv["x"] };

export interface StreetCtx {
  q: (sql: string) => any; now: () => number; dataDir: string; hub: string;
  /** the growth event log, up to date */ events: () => GEvent[];
  /** the public battle state; null = battles are off */ battle: () => any | null;
  /** the crew's stored plan and the public nights it is about (battlehub.ts crewOf); null = the crews are off */ crew?: (id: string, film?: number) => { off: boolean; phase: "day" | "lock" | "night" | "morning"; plan: CrewPlan | null | undefined; ready: boolean; lastPlan: CrewPlan | null | undefined; hasLast: boolean; shots: Shot[]; before: Shot[]; /** the coming or running night, and the newest public one */ night: number; last: number; /** the plan of the night after `last` */ next: { plan: CrewPlan | null | undefined; tonight: boolean } } | null;
  /** a listed member who is not taken down */ member: (handle: string) => { id: string; handle: string } | null;
  logins: (id: string) => string[];
  modeOf: (id: string) => PrivateMode;
  /** a live land on the World map */ land: (login: string) => { lc: string; login: string; gh_id?: number | null } | null;
  /** the opt-out and removal lists */ out: (login: string, ghId?: number | null) => boolean;
  memberOfLogin: (login: string) => string | null;
  /** our own and test accounts: their views are not counted */ team: (req: http.IncomingMessage) => boolean;
  /** there is a settled duel to open (pick.ts) */ pick?: () => boolean;
  ipOf: (req: http.IncomingMessage) => string; put: (kind: "js" | "css" | "json", text: string) => string;
  json: (res: http.ServerResponse, status: number, body: any) => void;
}

const DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const wall = (t: number) => new Date(t + ptOff(t)), dayStr = (t: number) => { const d = wall(t); return `${DN[d.getUTCDay()]} ${MN[d.getUTCMonth()]} ${d.getUTCDate()}`; };
/** the PT date of battle night n, "Dec 30" */
const dateOf = (n: number) => dayStr(battleAt(n)).slice(4);
const KINDS: Record<string, [StreetEv["k"], StreetEv["x"]?]> = { commit: ["c"], private: ["p"], pr: ["r"], agent: ["a"], release: ["x", "rel"], ci_green: ["x", "ci_green"], ci_red: ["x", "ci_red"], newrepo: ["x", "newrepo"] };
const LAND_KINDS: Record<string, [StreetEv["k"], StreetEv["x"]?]> = { push: ["c"], pr: ["r"], release: ["x", "rel"], newrepo: ["x", "newrepo"], issue: ["x", "issue"] };
const WEAPONS = new Set(["shell", "rocket", "tactical", "cruise"]);

export function streetHub(c: StreetCtx) {
  const { q, now } = c;
  q("CREATE TABLE IF NOT EXISTS street_watch (day TEXT, ev TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, ev))").run();
  q("CREATE TABLE IF NOT EXISTS street_watch_robots (day TEXT, ev TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, ev))").run();
  const cache = new Map<string, { until: number; d: StreetData | null }>(); let act: { until: number; v: { m: string[]; l: string[] } } | null = null;
  const drop = () => { cache.clear(); act = null; };

  // ---- who may have a street
  /** the listed member with none of their logins on an opt-out or removal list */
  function memberWho(handle: string): Who | null {
    const m = c.member(handle.toLowerCase()); if (!m || c.logins(m.id).some(l => c.out(l))) return null;
    return { land: false, id: m.id, handle: m.handle, mode: c.modeOf(m.id) };
  }
  function landWho(login: string): Who | null {
    const l = c.land(login); return l && !c.out(l.login, l.gh_id) ? { land: true, lc: l.lc, login: l.login } : null;
  }
  const find = (who: string) => who.startsWith("@") ? memberWho(who.slice(1)) : landWho(who);

  // ---- real events
  /** repo names that the member's own city marks private: an old public event must not name a repo that is private now */
  const shutKept = new Map<string, { k: string; s: Set<string> }>();   // kept until the city file changes
  function closedRepos(handle: string): Set<string> {
    const f = path.join(c.dataDir, "profiles", handle, "city.html"), s = new Set<string>();
    try {
      const st = fs.statSync(f, { bigint: true }), k = [st.ino, st.size, st.mtimeNs, st.ctimeNs].join("|"), hit = shutKept.get(handle); if (hit?.k === k) return hit.s;
      const m = fs.readFileSync(f, "utf8").match(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/);
      for (const d of (m ? JSON.parse(m[1]!) : {}).districts || []) for (const r of d.repos || []) if (r?.name && (r.locked || r.priv || r.public === false)) s.add(String(r.name).toLowerCase().split("/").pop()!);
      if (shutKept.size > 5000) shutKept.clear(); shutKept.set(handle, { k, s });
    } catch { /* no city file */ }
    return s;
  }
  function rawOf(w: Who, from: number, to: number): Raw[] {
    if (w.land) {
      let rows: any[] = []; try { rows = q("SELECT ts, kind, repo FROM land_events WHERE lc=? AND ts>=? AND ts<? ORDER BY ts").all(w.lc, from, to); } catch { /* no land log yet */ }
      return rows.flatMap(r => { const k = LAND_KINDS[r.kind]; return k ? [{ ts: Number(r.ts), k: k[0], x: k[1], s: String(r.repo), n: 1 }] : []; });
    }
    const priv = w.mode === "show" || w.mode === "named", out: Raw[] = []; let shut: Set<string> | null = null;
    for (const e of c.events()) {
      if (e.p !== w.id || e.v || e.seen < from || e.seen >= to) continue; const k = KINDS[e.k]; if (!k) continue;
      const n = Math.max(1, Math.round(e.n || 1)), repo = String(e.repo || "");
      if (k[0] === "p") { if (priv) out.push({ ts: e.seen, k: "p", s: repo, n }); continue; }
      if (k[0] === "a") { out.push({ ts: e.seen, k: "a", s: "", n }); continue; }   // an agent's event is a count: it carries no place
      if (!repo) continue;
      if ((shut ||= closedRepos(w.handle)).has(repo.toLowerCase().split("/").pop()!)) { if (priv && k[0] === "c") out.push({ ts: e.seen, k: "p", s: repo, n }); continue; }
      out.push({ ts: e.seen, k: k[0], x: k[1], s: repo, n });
    }
    return out.sort((a, b) => a.ts - b.ts);
  }
  /** hours on the film clock (0 = the build day's 08:00 PT); private places become 1, 2, 3 in the order they appear */
  function evOf(raw: Raw[], b0: number): StreetEv[] {
    const at = (t: number) => Math.round(((t + ptOff(t)) - (b0 + ptOff(b0))) / 36) / 100000, site = new Map<string, number>();
    for (const r of raw) if (r.k === "p" && !site.has(r.s)) site.set(r.s, site.size + 1);
    for (let step = 10 * 60_000; ; step *= 2) {   // a very busy city: events of one place close together become one, no count is lost
      const by = new Map<string, StreetEv>();
      for (const r of raw) { const key = r.k + (r.x || "") + "|" + r.s + "|" + Math.floor(r.ts / step), o = by.get(key);
        if (o) o.n += r.n; else by.set(key, { k: r.k, s: r.k === "p" ? site.get(r.s)! : r.s, h: Math.min(24, Math.max(0, at(r.ts))), n: r.n, ...(r.x ? { x: r.x } : {}) }); }
      if (by.size <= MAX_EV || step > 24 * HOUR) return [...by.values()].slice(0, MAX_EV);
    }
  }

  // ---- the build day: the one that runs now, or the one that ended at the last 20:00 PT (the same rule as the World's film)
  const buildDay = (at: number) => { const n = lastNight(at), day = at >= wholeAt(n) ? n : n - 1, from = wholeAt(day), to = battleAt(day + 1); return { from, to, end: Math.min(at, to) }; };

  // ---- the last battle night whose result is public
  /** members this member may not see or be seen with */
  function blocked(id: string): Set<string> {
    const s = new Set<string>();
    for (const t of ["msg_blocks", "agent_invite_blocks"]) try { for (const r of q(`SELECT blocker, blocked FROM ${t} WHERE blocker=? OR blocked=?`).all(id, id) as any[]) s.add(r.blocker === id ? r.blocked : r.blocker); } catch { /* no such table on this hub */ }
    return s;
  }
  function night(w: Who): { N: number; shots: StreetShot[]; omit: number } | null {
    if (w.land) return null;
    const v = c.battle(); if (!v) return null;
    const p = v.live ? v.prev : v, at = now(), n = lastNight(at), N = [n, n - 1, n - 2].find(k => battleAt(k) === p.t0);
    if (N === undefined || at < wholeAt(N) || battleAt(N) - wholeAt(N - 1) < 11 * HOUR || battleAt(N) - wholeAt(N - 1) > 13 * HOUR) return null;   // not settled yet, or a night from before the day and night clock
    const me = "@" + w.handle, no = blocked(w.id), b0 = wholeAt(N - 1), named = new Map<string, boolean>(); let omit = 0; const shots: StreetShot[] = [];
    const may = (h: string) => { let ok = named.get(h); if (ok === undefined) { const o = h.startsWith("@") ? memberWho(h.slice(1)) : null; ok = !!o && !o.land && !no.has(o.id); named.set(h, ok); } return ok; };
    for (const r of p.shots as any[]) {
      const out = r[0] === me; if ((!out && r[1] !== me) || r[4] >= wholeAt(N)) continue;
      const who = out ? r[1] : r[0]; if (!may(who) || shots.length >= MAX_SHOTS) { omit++; continue; }
      const x = r[8] || {}, f = Math.min(1, Math.max(0, (Number(r[3]) || 0) + (Number(x.fi) || 0)));
      shots.push({ out, who: who.slice(1), w: WEAPONS.has(r[2]) ? r[2] : "shell", f: Math.round(f * 1e4) / 1e4, h: Math.round((r[4] + ptOff(r[4]) - b0 - ptOff(b0)) / 36) / 100000, sh: Number(x.sh) || 0, lot: Number(r[5]) || 0, ...(Number(x.fl) > 0 ? { floors: Number(x.fl) } : {}) });
    }
    return shots.length ? { N, shots: shots.sort((a, b) => a.h - b.h), omit } : null;
  }

  /** the crew's panel: a member's city only. It names a rival only when this page may name that city. */
  function crewFor(w: Who, nt: { N: number; omit: number } | null): CrewData | undefined {
    if (w.land || !c.crew) return undefined;
    try {
      const v = c.crew(w.id, nt?.N); if (!v) return undefined; const no = blocked(w.id), at = now(), mine = (s: Shot) => s.a === w.id || s.d === w.id;
      const name = (id: string) => { if (no.has(id)) return null; const h = (q("SELECT handle FROM profiles WHERE id=?").get(id) as any)?.handle, o = h ? memberWho(h) : null; return o && !o.land && o.id === id ? o.handle : null; };
      return crewViews({ me: w.id, handle: w.handle, film: nt ? "battle" : "build", off: v.off, phase: v.phase, plan: v.plan, ready: v.ready, last: v.hasLast ? { plan: v.lastPlan, shots: v.shots } : null, before: v.before,
        quiet: !v.shots.some(mine) && !v.before.some(mine) && !rawOf(w, at - 24 * HOUR, at).length, counted: !!nt && !nt.omit, name, next: v.next,
        dates: ((n: number) => ({ night: dateOf(n), last: dateOf(n - 1), shown: dateOf(v.last), attack: dateOf(n - 1 - waited(nt ? v.lastPlan : v.plan)) }))(nt ? nt.N : v.night) });
    } catch (e: any) { console.error("[crew] panel", e?.message); return undefined; }
  }

  // ---- one film
  const seenIn = (w: Who, from: number, to: number) => rawOf(w, from, to).length > 0;
  function make(w: Who, want: "" | "build" | "battle"): StreetData | null {
    const at = now(), b = buildDay(at), today = rawOf(w, b.from, b.end), nt = night(w), prevFrom = wholeAt(lastNight(b.from) - 1), prevTo = battleAt(lastNight(b.from));
    const hasPrev = !today.length && prevTo > at - ACTIVE && seenIn(w, Math.max(prevFrom, at - ACTIVE), prevTo);
    if (!today.length && !hasPrev && !nt && !seenIn(w, at - ACTIVE, at)) return null;   // no event in 48 hours: no street
    const base = "/street/" + (w.land ? w.login : "@" + w.handle), sameDay = (t: number) => dayStr(t) === dayStr(at);
    const useNight = !!nt && (want === "battle" || (want === "" && !today.length)), useP = !useNight && hasPrev;
    const from = useNight ? wholeAt(nt!.N - 1) : useP ? prevFrom : b.from, end = useNight ? battleAt(nt!.N) : useP ? prevTo : b.end;
    const crew = crewFor(w, useNight ? nt : null), live = !useNight && !useP && end < b.to, shown = hasPrev ? prevFrom : b.from;   // the build the button opens (?v=build)
    return { v: useNight ? "battle" : "build", handle: w.land ? w.login : w.handle, land: w.land, live, hEnd: live ? Math.round((end - from) / 36) / 100000 : 12,
      d: [dayStr(from), dayStr(from + 24 * HOUR)], ev: evOf(useNight ? rawOf(w, from, wholeAt(nt!.N)) : useP ? rawOf(w, from, end) : today, from), shots: useNight ? nt!.shots : [], omit: useNight ? nt!.omit : 0,
      links: { build: base + "?v=build", ...(nt ? { battle: base + "?v=battle" } : {}) }, buildLabel: sameDay(shown) ? "Today's build" : dayStr(shown) === dayStr(at - 24 * HOUR) ? "Yesterday's build" : "Build of " + dayStr(shown).slice(4),
      battleLabel: !nt || sameDay(wholeAt(nt.N)) ? "Last night's battle" : "Battle of " + dayStr(battleAt(nt.N)).slice(4), ...(crew ? { crew } : {}) };
  }
  /** the film of one city, or null: unknown, not allowed or no event in 48 hours. The gates run on each request; only the drawing data is kept. */
  function data(who: string, want: string | null = ""): StreetData | null {
    const w = find(who); if (!w) return null; const v = want === "build" || want === "battle" ? want : "", at = now();
    const key = (w.land ? w.lc + "|land" : "@" + w.handle + "|" + w.mode + "|" + [...blocked(w.id)].sort().join(",")) + "|" + v, hit = cache.get(key);
    if (hit && at < hit.until && at >= hit.until - KEEP && (!hit.d || (hit.d.shots.every(s => memberWho(s.who)) && (hit.d.crew?.views || []).every(v => !v.rival || memberWho(v.rival[0]))))) return hit.d;   // a name that left since then is not served from the cache
    const d = make(w, v); if (cache.size > 500) cache.clear();
    cache.set(key, { until: Math.min(at + KEEP, nextEdge(at)), d }); return d;
  }
  /** cities that have a street now, for the World map's cards and the city pages */
  function active(): { m: string[]; l: string[] } {
    const at = now(); if (act && at < act.until && at >= act.until - KEEP) return act.v;
    const ids = new Set<string>(), m: string[] = [], l: string[] = [];
    for (const e of c.events()) if (e.seen >= at - ACTIVE && e.seen < at && !e.v && KINDS[e.k]) ids.add(e.p);
    for (const id of ids) { const h = (q("SELECT handle FROM profiles WHERE id=?").get(id) as any)?.handle; if (h && data("@" + h)) m.push(h); }
    try { for (const r of q("SELECT DISTINCT lc FROM land_events WHERE ts>=? AND ts<?").all(at - ACTIVE, at) as any[]) { const w = landWho(r.lc); if (w && !c.memberOfLogin(r.lc)) l.push((w as any).login); } } catch { /* no land log yet */ }
    act = { until: Math.min(at + KEEP, nextEdge(at)), v: { m, l } }; return act.v;
  }
  const has = (who: string) => { try { return !!data(who); } catch (e: any) { console.error("street", e?.message); return false; } };

  // ---- counts: a number per Pacific day and event. No cookie, no visitor id, no device data. Robots have their own number (watchrobot.ts).
  const rule = robotRule(q, now); let capDay = "", seen = new Map<string, number>();
  /** true: this was a street event (counted or left out on purpose) */
  function take(req: http.IncomingMessage, body: string): boolean {
    const m = /^street_(view|watch20|watch60|crew_(?:panel_seen|plan_seen(?:_(?:plan|lock|battle|good|bad|noshot|result|morning|norival|quiet|off|own))?|take_command_tap|watch60))$/.exec(String(body).trim()); if (!m) return false;
    const ev = m[0]!, ua = String(req.headers["user-agent"] || ""), site = req.headers["sec-fetch-site"];
    try {
      if (!ua || BOT_UA.test(ua) || (site && site !== "same-origin") || c.team(req)) return true;
      const day = funnelDay(now()); if (day !== capDay) { capDay = day; seen = new Map(); }
      const robot = watchRobot(req), k = (robot ? "r|" : "") + c.ipOf(req) + "|" + ua + "|" + ev, n = (seen.get(k) || 0) + 1; if (n > CAP || (n === 1 && seen.size >= 50_000)) return true; seen.set(k, n);
      q("INSERT INTO " + (robot ? "street_watch_robots" : "street_watch") + " VALUES (?,?,1) ON CONFLICT(day, ev) DO UPDATE SET n=n+1").run(day, ev);
    } catch { /* counting never breaks a page */ }
    return true;
  }
  /** robots: the events of robots, not in the other numbers (null on a day before the rule) */
  function report(days = 14) {
    const by = new Map<string, any>(), from = funnelDay(now() - (days - 1) * 86_400_000), pct = (a: number, b: number) => b ? Math.round(1000 * a / b) / 10 : null;
    for (const r of q("SELECT day, ev, n, 0 robot FROM street_watch WHERE day>=? UNION ALL SELECT day, ev, n, 1 FROM street_watch_robots WHERE day>=? ORDER BY day DESC").all(from, from) as any[]) {
      const robotRule = rule(r.day), zero = () => ({ street_view: 0, street_watch20: 0, street_watch60: 0 }), o = by.get(r.day) || { day: r.day, robotRule, robots: robotRule === "before" ? null : zero(), ...zero() };
      (r.robot ? (o.robots ||= zero()) : o)[String(r.ev).replace(/^street_crew_(panel|plan|take)/, "crew_$1")] = r.n; by.set(r.day, o); }
    return [...by.values()].map(o => ({ ...o, watch20Pct: pct(o.street_watch20, o.street_view), watch60Pct: pct(o.street_watch60, o.street_view),
      // the crew's read: 60 seconds with the plan seen, beside all other views (a comparison, not a split test)
      crewWatch60Pct: pct(o.street_crew_watch60 || 0, o.crew_plan_seen || 0), otherWatch60Pct: pct(o.street_watch60 - (o.street_crew_watch60 || 0), o.street_view - (o.crew_plan_seen || 0)) }));
  }

  // ---- routes
  const CSP = "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  const asset = () => c.put("js", streetScript());
  function route(req: http.IncomingMessage, res: http.ServerResponse, p: string, url: URL): boolean {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    const secs = () => Math.max(0, Math.min(60, Math.floor((nextEdge(now()) - now()) / 1000))), fresh = () => secs() ? `public, max-age=${secs()}` : "no-store";
    if (p === "/v1/streets") { res.setHeader("cache-control", fresh()); c.json(res, 200, active()); return true; }
    const m = /^\/(v1\/)?street\/(@[a-z0-9_-]{1,40}|[a-z0-9](?:[a-z0-9-]{0,38}))\/?$/i.exec(p); if (!m) return false;
    const api = !!m[1], who = m[2]!, want = url.searchParams.get("v"), tags = new URLSearchParams([...new Set(url.searchParams.keys())].filter(k => /^(ref|utm_(source|medium|campaign|content|term|id))$/.test(k)).map(k => [k, url.searchParams.get(k)!]).filter(([, x]) => x && x.length <= 80)).toString(),
      go = (to: string) => { res.writeHead(302, { location: to + (tags ? (to.includes("?") ? "&" : "?") + tags : ""), "cache-control": "no-store" }); res.end(); return true; };   // a redirect keeps the link's own tags, nothing else
    if (!who.startsWith("@")) { const h = c.memberOfLogin(who); if (h) return go(`/${api ? "v1/" : ""}street/@${h}${want === "build" || want === "battle" ? "?v=" + want : ""}`); }   // a member's login: the member's own street
    const w = find(who), d = w ? data(who, want) : null;
    if (api) { res.setHeader("cache-control", d ? fresh() : "no-store"); res.setHeader("x-robots-tag", "noindex"); c.json(res, d ? 200 : 404, d || { error: "no street" }); return true; }
    if (!w) return false;   // the hub's own 404
    const city = w.land ? "/gh/" + w.login : `/@${w.handle}/city.html`;
    if (!d) return go(city);
    const html = streetPage(d, { city, js: asset(), hub: c.hub, pick: !!c.pick?.() });
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-robots-tag": "noindex" });
    res.end(req.method === "HEAD" ? undefined : html); return true;
  }
  /** a member's public build events on the day before the battle of night N, as their street shows them (pick.ts) */
  const dayEv = (handle: string, N: number): StreetEv[] | null => { const w = memberWho(handle); return w ? evOf(rawOf(w, wholeAt(N - 1), battleAt(N)), wholeAt(N - 1)) : null; };
  return { data, active, has, take, report, route, asset, drop, dayEv };
}
