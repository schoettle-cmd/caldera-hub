/**
 * The activity log of public cities (cal-product-public-cities-v1, part B): people and organizations on the World map who are
 * not members. Apart from the members' poller (growth.ts) in every way: its own table, its own GitHub budget (the OAuth app's
 * key, never a member's token) and no points, leaderboard, credits, season or battles.
 *
 * Kept: the login, the repository name, the kind of event and its time, 90 days. Not kept: commit messages, titles, bodies,
 * email addresses, or who did the work in an organization's repository. GitHub's push event has no commit count: 1 push = 1 push.
 * "Take me off" (optout.ts) deletes a login's log at once. Nothing is written before the Privacy Policy that says so is live.
 */
import { BOT } from "./growth";
import { battleAt, lastNight, wholeAt } from "./battle";
import { funnelDay } from "./funnel";

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
const DAY = 86_400_000, HOUR = 3600_000;
export const LANDLOG = { everyMs: 3 * HOUR, keepDays: 90, minBudget: 1500, orgPages: 3, captionSlot: 30 * 60_000,
  /** the sentence of the Privacy Policy that must be live first */ notice: "keep a dated log of their public activity" };
export type LandKind = "push" | "pr" | "release" | "newrepo" | "issue";
export interface LandEvent { kind: LandKind; repo: string; ts: number }
export interface LogLand { lc: string; login: string; gh_id: number; org: boolean }

/** Pure: GitHub's public events -> what we keep. Bots, other people's events and private events are left out. */
export function landEvents(body: any, l: { login: string; gh_id: number; org: boolean }, now: number): LandEvent[] {
  const out: LandEvent[] = [], lc = l.login.toLowerCase();
  for (const e of Array.isArray(body) ? body : []) {
    const who = String(e?.actor?.login || ""), ts = Date.parse(e?.created_at || ""), repo = String(e?.repo?.name || "").toLowerCase();
    if (e?.public === false || !who || BOT.test(who) || !/^[a-z0-9._-]+\/[a-z0-9._-]+$/.test(repo) || !Number.isFinite(ts) || ts > now || ts < now - LANDLOG.keepDays * DAY) continue;
    // the numeric id: a username that passed to somebody else is not this land
    if (l.org ? Number(e.org?.id) !== l.gh_id : who.toLowerCase() !== lc || Number(e.actor.id) !== l.gh_id) continue;
    const p = e.payload || {}, a = p.action;
    const kind: LandKind | null = e.type === "PushEvent" ? "push"
      : e.type === "PullRequestEvent" && (a === "merged" || (a === "closed" && p.pull_request?.merged === true)) ? "pr"
      : e.type === "ReleaseEvent" && a === "published" ? "release"
      : e.type === "CreateEvent" && p.ref_type === "repository" ? "newrepo"
      : e.type === "IssuesEvent" && a === "closed" && !p.issue?.pull_request && (p.issue?.state_reason || "completed") === "completed" ? "issue" : null;
    if (kind) out.push({ kind, repo, ts });
  }
  return out;
}
/** Pure: the build day (08:00 to 20:00 Pacific) at a moment. Work done outside those hours is built at the next 08:00. */
export function buildDay(at: number): { from: number; end: number; since: number } {
  const n = lastNight(at), day = at >= wholeAt(n) ? n : n - 1;
  return { from: wholeAt(day), end: Math.min(at, battleAt(day + 1)), since: battleAt(day) };
}
export interface RepoWork { today: number; week: number; weeks: number[] }
export type LandCounts = Partial<Record<LandKind, number>>;

export function landLog(c: { q: Q; now?: () => number; fetch: (url: string, init?: any) => Promise<Response>; /** the app's own key; null: no polling */ auth: () => string | null;
  /** the lands on the map that Caldera follows */ lands: () => LogLand[]; out: (login: string, ghId?: number | null) => boolean; /** the switch and the live Privacy Policy */ ready: () => boolean;
  /** a land's public repositories, at most once a day after work in them */ refresh?: (login: string, repos: any[]) => void; pause?: number }) {
  const { q } = c, now = () => (c.now ? c.now() : Date.now()), sleep = (ms: number) => ms > 0 ? new Promise(r => setTimeout(r, ms)) : Promise.resolve();
  // the time is the key: two equal events in one second count once (never too many)
  q("CREATE TABLE IF NOT EXISTS land_events (lc TEXT, ts INTEGER, kind TEXT, repo TEXT, PRIMARY KEY (lc, ts, kind, repo)) WITHOUT ROWID").run();
  q("CREATE INDEX IF NOT EXISTS land_events_ts ON land_events(ts)").run();
  q("CREATE TABLE IF NOT EXISTS land_polls (lc TEXT PRIMARY KEY, at INTEGER, etag TEXT, repos_at INTEGER)").run();
  q("CREATE TABLE IF NOT EXISTS land_poll_days (day TEXT PRIMARY KEY, calls INTEGER, min_left INTEGER, stops INTEGER)").run();
  let work: { at: number; m: Map<string, Map<string, RepoWork>> } | null = null, older: { h: number; rows: any[] } | null = null, sums: { at: number; m: Map<string, { d: LandCounts; w: LandCounts }> } | null = null;
  const clear = () => { work = null; older = null; sums = null; };

  /** today, this week and 12 weeks per repository, for the drawing (cached 2 minutes; the weeks for an hour) */
  function repoWork(): Map<string, Map<string, RepoWork>> {
    const at = now(); if (work && at - work.at < 120_000 && at >= work.at) return work.m;
    const b = buildDay(at), m = new Map<string, Map<string, RepoWork>>(), h = Math.floor(at / HOUR);
    const cell = (lc: string, repo: string) => { let r = m.get(lc); if (!r) m.set(lc, r = new Map()); let w = r.get(repo); if (!w) r.set(repo, w = { today: 0, week: 0, weeks: Array(12).fill(0) }); return w; };
    if (!older || older.h !== h) older = { h, rows: q("SELECT lc, repo, CAST((? - ts) / ? AS INTEGER) k, COUNT(*) n FROM land_events WHERE ts > ? AND ts <= ? GROUP BY 1,2,3").all(b.end, 7 * DAY, b.end - 84 * DAY, b.end) as any[] };
    for (const r of older.rows) if (r.k >= 1 && r.k < 12) cell(r.lc, r.repo).weeks[11 - r.k] = r.n;
    for (const r of q("SELECT lc, repo, COUNT(*) w, SUM(ts > ?) t FROM land_events WHERE ts > ? AND ts <= ? GROUP BY 1,2").all(b.since, b.end - 7 * DAY, b.end) as any[]) { const w = cell(r.lc, r.repo); w.week = w.weeks[11] = r.w; w.today = r.t; }
    work = { at, m }; return m;
  }
  /** counts by kind for the card: this build day, and 7 days */
  function counts(lc: string): { d: LandCounts; w: LandCounts } | null {
    const at = now(); if (!sums || at - sums.at >= 120_000 || at < sums.at) { const b = buildDay(at), m = new Map<string, { d: LandCounts; w: LandCounts }>();
      for (const r of q("SELECT lc, kind, COUNT(*) w, SUM(ts > ?) t FROM land_events WHERE ts > ? AND ts <= ? GROUP BY 1,2").all(b.since, b.end - 7 * DAY, b.end) as any[]) { const o = m.get(r.lc) || { d: {}, w: {} }; o.w[r.kind as LandKind] = r.w; if (r.t) o.d[r.kind as LandKind] = r.t; m.set(r.lc, o); }
      sums = { at, m }; }
    return sums.m.get(lc) || null;
  }
  /** the film: the land with the most work in each half hour, one line each, so members' lines stay easy to read */
  function film(from: number, end: number): [number, string, string, number, string][] {
    const on = new Map(c.lands().map(l => [l.lc, l.login] as [string, string])), W: Record<string, number> = { release: 6, newrepo: 5, pr: 3, issue: 1, push: 1 }, best = new Map<number, { s: number; e: [number, string, string, number, string] }>();
    for (const r of q("SELECT lc, kind, CAST(ts / ? AS INTEGER) k, MIN(ts) t, COUNT(*) n FROM land_events WHERE ts >= ? AND ts < ? GROUP BY 1,2,3 ORDER BY 1,2").all(LANDLOG.captionSlot, from, end) as any[]) {
      const login = on.get(r.lc); if (!login) continue; const s = W[r.kind]! * Math.min(r.n, 5), o = best.get(r.k); if (!o || s > o.s) best.set(r.k, { s, e: [r.t, "land", "@" + login, r.n, r.kind] }); }
    return [...best.values()].map(x => x.e).sort((a, b) => a[0] - b[0]);
  }
  /** the daily paper: the public repository with the most pushes in a time span, on a land that is on the map today (paper.ts E5) */
  function topPushes(from: number, end: number): { login: string; repo: string; n: number } | null {
    if (!c.ready()) return null;
    const on = new Map(c.lands().map(l => [l.lc, l.login] as [string, string]));
    for (const r of q("SELECT lc, repo, COUNT(*) n FROM land_events WHERE kind='push' AND ts >= ? AND ts < ? GROUP BY 1,2 ORDER BY 3 DESC, 2 LIMIT 40").all(from, end) as any[]) {
      const login = on.get(r.lc); if (login && !c.out(login)) return { login, repo: String(r.repo), n: Number(r.n) };
    }
    return null;
  }
  /** a removal, a claim, or a land that left the map */
  function forget(lc: string) { q("DELETE FROM land_events WHERE lc=?").run(lc); q("DELETE FROM land_polls WHERE lc=?").run(lc); clear(); }
  let prunedAt = 0;
  function prune(force = false) {
    const at = now(); if (!force && at - prunedAt < HOUR && at >= prunedAt) return 0; prunedAt = at;
    const n = q("DELETE FROM land_events WHERE ts < ?").run(at - LANDLOG.keepDays * DAY).changes;
    const on = new Set(c.lands().map(l => l.lc)); for (const r of q("SELECT DISTINCT lc FROM land_events UNION SELECT lc FROM land_polls").all() as any[]) if (!on.has(r.lc)) forget(r.lc);
    if (n) clear(); return n;
  }

  // ---------------------------------------------------------------- the poller
  let holdUntil = 0, strikes = 0, busy = false;
  const mark = (left: number, stop = 0) => q(`INSERT INTO land_poll_days VALUES (?,1,?,?) ON CONFLICT(day) DO UPDATE SET calls=calls+1, stops=stops+excluded.stops,
      min_left=CASE WHEN excluded.min_left IS NULL THEN min_left WHEN min_left IS NULL THEN excluded.min_left ELSE MIN(min_left, excluded.min_left) END`).run(funnelDay(now()), Number.isFinite(left) ? left : null, stop);
  async function gh(p: string, etag = ""): Promise<{ status: number; body: any; etag: string }> {
    const r = await c.fetch("https://api.github.com" + p, { headers: { accept: "application/vnd.github+json", "user-agent": "caldera-hub", authorization: c.auth()!, ...(etag ? { "if-none-match": etag } : {}) }, signal: AbortSignal.timeout(10_000) });
    const at = now(), num = (h: string) => { const v = r.headers.get(h); return v === null || v === "" ? NaN : Number(v); }, left = num("x-ratelimit-remaining"), reset = num("x-ratelimit-reset") * 1000;
    let stop = 0;
    if (r.status === 403 || r.status === 429 || Number.isFinite(num("retry-after"))) { strikes++; stop = 1; const ra = num("retry-after") * 1000; holdUntil = Math.max(at + Math.min(HOUR, 60_000 * 2 ** strikes), at + (Number.isFinite(ra) ? ra : 0), left === 0 && Number.isFinite(reset) ? reset : 0); }
    else if (r.status === 401) { stop = 1; holdUntil = at + HOUR; console.error("[landlog] GitHub refused the app's key"); }
    else { strikes = 0; if (left < LANDLOG.minBudget && r.headers.get("x-ratelimit-resource") !== "search") { stop = 1; holdUntil = Number.isFinite(reset) && reset > at ? Math.min(reset, at + HOUR) : at + HOUR; } }   // the rest of the hour's budget is for sign-ins and members
    mark(r.headers.get("x-ratelimit-resource") === "search" ? NaN : left, stop);   // GitHub's search has its own small limit a minute
    let body: any = null; if (r.status === 200) { try { body = await r.json(); } catch { /* empty */ } }
    return { status: r.status, body, etag: r.headers.get("etag") || "" };
  }
  const may = (l: LogLand) => c.ready() && !c.out(l.login, l.gh_id) && c.lands().some(x => x.lc === l.lc);
  async function pollOne(l: LogLand): Promise<number> {
    if (!may(l)) return 0;
    const row = q("SELECT * FROM land_polls WHERE lc=?").get(l.lc) as any, at = now(), who = encodeURIComponent(l.login), base = l.org ? `/orgs/${who}/events` : `/users/${who}/events/public`;
    let etag = row?.etag || "", got: LandEvent[] = [];
    for (let pg = 1; pg <= (l.org ? LANDLOG.orgPages : 1); pg++) {
      const r = await gh(`${base}?per_page=100${pg > 1 ? "&page=" + pg : ""}`, pg === 1 ? etag : ""); if (r.status !== 200 || !Array.isArray(r.body)) break;
      if (pg === 1) etag = r.etag; got.push(...landEvents(r.body, l, at));
      const oldest = Date.parse(r.body.at(-1)?.created_at || ""); if (r.body.length < 100 || holdUntil > now() || !(oldest > (Number(row?.at) || at - LANDLOG.everyMs))) break;
      await sleep(c.pause ?? 250);
    }
    if (!may(l)) return 0;   // taken off while GitHub answered: store nothing
    let n = 0; for (const e of got) n += q("INSERT OR IGNORE INTO land_events VALUES (?,?,?,?)").run(l.lc, e.ts, e.kind, e.repo).changes;
    let reposAt = Number(row?.repos_at) || 0; const own = got.some(e => e.ts > reposAt && e.repo.startsWith(l.login.toLowerCase() + "/"));
    if (c.refresh && n && own && at - reposAt > 20 * HOUR && holdUntil <= now()) {   // the city grows with the code: one call a day, only after work in its own repositories
      await sleep(c.pause ?? 250); const r = await gh(l.org ? `/orgs/${who}/repos?type=public&sort=pushed&per_page=100` : `/users/${who}/repos?type=owner&sort=pushed&per_page=100`);
      if (!may(l)) return 0; if (r.status === 200 && Array.isArray(r.body)) { c.refresh(l.login, r.body); reposAt = at; }
    }
    q("INSERT OR REPLACE INTO land_polls VALUES (?,?,?,?)").run(l.lc, at, etag, reposAt); if (n) clear(); return n;
  }
  /** once a minute: the lands that waited longest, a few at a time, so each comes up about every 3 hours */
  async function tick(max?: number): Promise<{ polled: number; added: number }> {
    const o = { polled: 0, added: 0 }; if (busy) return o; busy = true;
    try {
      prune(); if (!c.ready() || !c.auth() || now() < holdUntil) return o;
      const ls = c.lands(), seen = new Map((q("SELECT lc, at FROM land_polls").all() as any[]).map(r => [r.lc, Number(r.at) || 0] as [string, number]));
      const due = ls.filter(l => now() - (seen.get(l.lc) || 0) >= LANDLOG.everyMs).sort((a, b) => (seen.get(a.lc) || 0) - (seen.get(b.lc) || 0)).slice(0, max ?? Math.ceil(ls.length / 150));
      for (const l of due) { if (now() < holdUntil) break; try { o.added += await pollOne(l); } catch (e: any) { console.error("[landlog] poll", e?.message); q("INSERT INTO land_polls VALUES (?,?,'',0) ON CONFLICT(lc) DO UPDATE SET at=excluded.at").run(l.lc, now() - LANDLOG.everyMs + 20 * 60_000); } o.polled++; await sleep(c.pause ?? 250); }
      return o;
    } finally { busy = false; }
  }
  /** a member's own last 7 days (UTC days) for "Post my city": public GitHub only, nothing stored; null when GitHub is slow or busy */
  const weeks = new Map<string, { at: number; v: { releases: number; prs: number } }>();
  async function week(login: string, ghId: number, waitMs = 2500): Promise<{ releases: number; prs: number } | null> {
    const lc = login.toLowerCase(), at = now(), hit = weeks.get(lc); if (hit && at - hit.at < 10 * 60_000) return hit.v; if (!c.auth() || at < holdUntil) return null;
    const from = Math.floor(at / DAY) * DAY - 6 * DAY;
    const job = (async () => { const got = new Set<string>();
      for (let pg = 1; pg <= 3; pg++) { const r = await gh(`/users/${encodeURIComponent(login)}/events/public?per_page=100&page=${pg}`); if (r.status !== 200 || !Array.isArray(r.body)) return null;
        for (const e of landEvents(r.body, { login, gh_id: ghId, org: false }, at)) if (e.ts >= from) got.add(`${e.kind} ${e.repo} ${e.ts}`); if (r.body.length < 100 || !(Date.parse(r.body.at(-1)?.created_at || "") >= from)) break; }
      const n = (k: string) => [...got].filter(x => x.startsWith(k + " ")).length, v = { releases: n("release"), prs: n("pr") }; if (weeks.size > 500) weeks.clear(); weeks.set(lc, { at, v }); return v; })().catch(() => null);
    return Promise.race([job, new Promise<null>(r => { setTimeout(() => r(null), waitMs).unref?.(); })]);
  }
  /** counts only */
  function stats() {
    const at = now(), one = (sql: string, ...a: any[]) => Number((q(sql).get(...a) as any)?.n || 0), d = q("SELECT * FROM land_poll_days WHERE day=?").get(funnelDay(at)) as any;
    return { last_poll_minutes_ago: ((t: number) => t ? Math.round((at - t) / 60_000) : null)(one("SELECT MAX(at) n FROM land_polls")), followed: c.lands().length, polled_24h: one("SELECT COUNT(*) n FROM land_polls WHERE at>=?", at - DAY), events: one("SELECT COUNT(*) n FROM land_events"), events_24h: one("SELECT COUNT(*) n FROM land_events WHERE ts>=?", at - DAY),
      organizations: c.lands().filter(l => l.org).length, lands_with_an_event_24h: one("SELECT COUNT(DISTINCT lc) n FROM land_events WHERE ts>=?", at - DAY), oldest_event: (q("SELECT MIN(ts) t FROM land_events").get() as any)?.t ? new Date((q("SELECT MIN(ts) t FROM land_events").get() as any).t).toISOString() : null,
      calls_today: d?.calls || 0, lowest_budget_today: d?.min_left ?? null, stops_today: d?.stops || 0 };
  }
  return { on: () => c.ready() && !!c.auth(), gh, week, tick, pollOne, prune, forget, repoWork, counts, film, topPushes, stats, holdUntil: () => holdUntil };
}
export type LandLog = ReturnType<typeof landLog>;
