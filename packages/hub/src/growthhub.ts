/**
 * The growth simulation, wired into the hub: the 15-minute tick (ingest, poll GitHub, re-run the simulation), the state
 * API the World's renderer reads, the daily drop manifest, "today in your city", and the optional GitHub App webhook.
 * Kill switches (in the hub's environment, then restart it): CALDERA_GROWTH=0 turns the whole thing off (the World
 * shows the Current map only); CALDERA_GROWTH_POLL=0 stops GitHub polling and keeps everything else; CALDERA_PAPER=0
 * takes the daily paper off /world and its lines out of the mail (paper.ts).
 */
import { battleAt, lastNight, nextEdge, wholeAt } from "./battle";
import type { Buy } from "./growth";
import { editionAt, eveningLines, pick, forPage, publicRepo, type BuildDay, type BuildRow, type Paper, type PaperLine } from "./paper";
import { buildDay } from "./landlog";
import crypto from "node:crypto";
import fs from "node:fs";
import type http from "node:http";
import { DAY, dayOf, dayKey, growthStore, githubPoller, simulate, memberView, manifest, derivedDrops, todayLines, aiSignals, aiMult, webhookEvents,
  WINDOW_DAYS, type GEvent, type Seed, type SimOut, type Window, type MemberView, type Manifest } from "./growth";
import { aiMovesOf } from "./battleai";
import { laDayStart } from "./challenge";

/** an agent move's kind as one of the four public move types (cal-product-world-dynamic-v1): counts only, never the detail */
export type MoveType = "attack" | "build" | "defend" | "orders";
export const MOVE_TYPE: Record<string, MoveType> = { aim: "attack", strike: "attack", place: "defend", order: "orders", note: "orders", unaim: "orders" };
/** the battles' part of the world's day (battlehub.worldDyn): public handles, counts and lot numbers only */
export interface WorldDyn { night: { n: string; at: number; whole: number } | null; battles: { a: string; d: string; ha: number; hd: number; shots: [number, 1 | -1][] }[]; dmg: Record<string, [number, number][]>; b: number }

/** the battle half of the time-lapse (battlehub.filmNight): the last night whose whole result is public */
export interface FilmNight { night: { n: string; at: number; dawn: number; whole: number }; battles: WorldDyn["battles"]; dmg: Record<string, [number, number, number][]>; /** [seconds after 20:00 PT, launches] */ n: [number, number][] }

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
export interface GrowthMember { id: string; handle: string; name: string; created: number; login: string | null; city: any }
export interface GrowthHubCtx {
  q: Q; fetch: typeof fetch;
  /** listed members in World order (the same order the map lays them out in) */ members: () => GrowthMember[];
  token: (profileId: string) => Promise<string | null>;
  /** the Expansion view's stored side (land never lost: it seeds the plot) */ landSide: (profileId: string) => number | null;
  memberOf: (req: http.IncomingMessage) => string | null;
  json: (res: http.ServerResponse, status: number, body: unknown) => void;
  dataDir: string; poll: boolean; pause?: number; now?: () => number;
}
export function growthHub(c: GrowthHubCtx) {
  const S = growthStore(c.q);
  const now = () => (c.now ? c.now() : Date.now());
  const POLL = githubPoller({ S, fetch: c.fetch, token: c.token, pause: c.pause, now });
  let sims: Map<string, SimOut> = new Map(), events: GEvent[] = [], seeds: Seed[] = [], simAt = 0, simDay = -1;
  const views = new Map<string, unknown>();
  let dynFn: (() => WorldDyn | null) | null = null, dynC: { at: number; v: any } | null = null;
  const teamSet = () => { const t = new Set<string>(); try { for (const r of c.q("SELECT member FROM agent_team").all() as any[]) t.add(String(r.member)); } catch { /* no agent tables yet */ } return t; };

  // ---------------------------------------------------------------- seeds: the Expansion land carries over as built houses
  function ensureSeeds(ms: GrowthMember[]) {
    const have = new Set(S.seeds().map(s => s.p)), today = dayOf(now());
    for (const m of ms) {
      if (have.has(m.id)) continue;
      const side = c.landSide(m.id);
      if (side && side >= 2) S.seed({ p: m.id, day: today - 90, side, lots: "4".repeat(side * side) }, "expansion");
      else S.seed({ p: m.id, day: Math.min(today, dayOf(m.created || now())) - 90, side: 2, lots: "0000" }, "new");   // the 90 days before joining count too (the backfill reads them)
    }
  }
  // ---------------------------------------------------------------- inputs that need no GitHub: Caldera activity, private counts
  function ingestLocal(ms: GrowthMember[]) {
    const ids = new Set(ms.map(m => m.id)), since = new Date(now() - 3 * DAY).toISOString(), first = !c.q("SELECT 1 FROM growth_events WHERE kind IN ('post','comment','note','agent') LIMIT 1").get();
    const from = first ? new Date(now() - 90 * DAY).toISOString() : since;
    const scan = (sql: string, k: string, idf: (r: any) => string, who: (r: any) => string, when: (r: any) => number) => {
      try { for (const r of c.q(sql).all(from) as any[]) { const p = who(r), t = when(r); if (!ids.has(p) || !Number.isFinite(t)) continue; S.add({ id: idf(r), p, k, repo: "caldera", ts: t, seen: t, n: 1, v: "" }); } } catch (e: any) { console.error("growth ingest", k, e?.message); }
    };
    scan("SELECT id, author, ts FROM posts WHERE ts >= ? AND (status IS NULL OR status NOT IN ('hidden','deleted'))", "post", r => "post:" + r.id, r => r.author, r => Date.parse(r.ts));
    scan("SELECT id, author, ts FROM post_comments WHERE ts >= ? AND (status IS NULL OR status NOT IN ('hidden','deleted'))", "comment", r => "cm:" + r.id, r => r.author, r => Date.parse(r.ts));
    scan("SELECT owner, slug, updated FROM garden_notes WHERE updated >= ?", "note", r => `note:${r.owner}:${r.slug}`, r => r.owner, r => Date.parse(r.updated));
    scan("SELECT id, owner, ts FROM agent_posts WHERE ts >= ? AND (status IS NULL OR status NOT IN ('hidden','deleted'))", "agent", r => "ap:" + r.id, r => r.owner, r => Date.parse(r.ts));
    // cal-growth-agent-onboard10-v1 part 5: the member's own agent's moves (battle moves, practice matches, reported tasks and
    // notes) are growth events of kind "move": the first one of a day builds the next step of the plot (growth.ts agentStep).
    // Only the row's time and owner are read, never the detail. The Caldera team's accounts never grow a city this way.
    const team = teamSet(), mFrom = now() - 3 * DAY;
    const scanMove = (sql: string, idf: (r: any) => string, who: (r: any) => string, when: (r: any) => number) => {
      let rows: any[] = []; try { rows = c.q(sql).all(mFrom) as any[]; } catch { return; }   // the agent tables are made by the battle hub
      for (const r of rows) { const p = who(r), t = when(r); if (!ids.has(p) || team.has(p) || !Number.isFinite(t) || t > now() + 60_000) continue; S.add({ id: idf(r), p, k: "move", repo: "caldera", ts: t, seen: t, n: 1, v: "" }); }
    };
    scanMove("SELECT k, member, at FROM agent_battle_moves WHERE at >= ?", r => "abm:" + r.k, r => r.member, r => Number(r.at));
    scanMove("SELECT id, member, ts FROM agent_practice WHERE team=0 AND ts >= ?", r => "apr:" + r.id, r => r.member, r => Number(r.ts));
    scanMove("SELECT k, member, at FROM agent_activity WHERE team=0 AND at >= ?", r => "aac:" + r.k, r => r.member, r => Number(r.at));
    // private repos: counts only, from the member's own published city (named, anonymous or hidden as they chose), hashed ids
    const at = now();
    for (const m of ms) {
      const repos = (m.city?.districts || []).flatMap((d: any) => d.repos || []).filter((r: any) => r && (r.priv || r.locked) && !r.kind);
      if (!repos.length) continue;
      const cur: Record<string, number> = {}; for (const r of repos) { const k = r.locked ? "locked" : "n:" + String(r.name).toLowerCase(); cur[k] = (cur[k] || 0) + Math.max(0, Number(r.commits) || 0); }
      const prevRow = S.poll(m.id); let prev: Record<string, number> | null = null; try { prev = prevRow?.priv ? JSON.parse(prevRow.priv) : null; } catch { prev = null; }
      if (prev) for (const [k, n] of Object.entries(cur)) {
        const dlt = n - (prev[k] ?? n); if (dlt <= 0) continue;
        const h = crypto.createHash("sha256").update(m.id + "|" + k).digest("hex").slice(0, 12);
        S.add({ id: `pv:${m.id}:${h}:${Math.floor(at / 60000)}`, p: m.id, k: "private", repo: "private:" + h, ts: at, seen: at, n: Math.min(40, dlt), v: "" });
      }
      S.savePoll(m.id, { priv: JSON.stringify(cur) });
    }
  }
  // ---------------------------------------------------------------- AI signals, nightly, from the public repo signals the hub already keeps
  function scanAi(ms: GrowthMember[]) {
    for (const m of ms) {
      const logins = new Set<string>(); if (m.login) logins.add(m.login.toLowerCase());
      for (const r of (m.city?.districts || []).flatMap((d: any) => d.repos || [])) { const x = typeof r.url === "string" && r.public ? /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\//.exec(r.url) : null; if (x) logins.add(x[1].toLowerCase()); }
      const agentRepos = new Set<string>(); try { for (const a of c.q("SELECT repo FROM agents WHERE owner=? AND ts >= ?").all(m.id, new Date(now() - 30 * DAY).toISOString()) as any[]) if (a.repo) agentRepos.add(String(a.repo).toLowerCase().split("/").pop()!); } catch { /* no agents */ }
      const out: Record<string, [number, string[]]> = {};
      for (const lg of logins) {
        for (const r of c.q("SELECT repo, signals FROM tag_repo_cache WHERE lower(repo) LIKE ? ESCAPE '\\'").all(lg.replace(/[\\%_]/g, x => "\\" + x) + "/%") as any[]) {
          let s: any = null; try { s = JSON.parse(r.signals); } catch { continue; }
          const full = String(r.repo).toLowerCase(), sig = aiSignals(s, { agents: agentRepos.has(full.split("/").pop()!) });
          if (sig.n > 0) out[full] = [sig.n, sig.why];
        }
      }
      S.saveAi(m.id, out);
    }
  }
  // ---------------------------------------------------------------- the simulation, re-run from the seeds over the whole log
  function neighbours(ms: GrowthMember[]): Map<string, string[]> {
    const cols = Math.max(1, Math.ceil(Math.sqrt(ms.length * 1.3))), pos = ms.map((m, i) => [i % cols, Math.floor(i / cols)]);
    const out = new Map<string, string[]>();
    ms.forEach((m, i) => out.set(m.id, ms.filter((_, j) => Math.abs(pos[i]![0]! - pos[j]![0]!) + Math.abs(pos[i]![1]! - pos[j]![1]!) === 1).map(o => o.id)));
    return out;
  }
  let lastFull = -1;
  function recompute(ms = c.members()) {
    ensureSeeds(ms);
    const ids = new Set(ms.map(m => m.id));
    seeds = S.seeds().filter(s => ids.has(s.p)); events = S.events(0).filter(e => ids.has(e.p));
    const since = new Map<string, number>();
    for (const m of ms) { let t = m.created || now(); for (const r of (m.city?.districts || []).flatMap((d: any) => d.repos || [])) { const x = Date.parse(r?.created || ""); if (Number.isFinite(x) && x < t) t = x; } since.set(m.id, t); }
    const today = dayOf(now());
    sims = simulate(seeds, events, today, { ai: S.ai(), neighbours: neighbours(ms), since, floor: S.floor(), joined: new Map(ms.map(m => [m.id, dayOf(m.created || now())] as [string, number])) });
    const full = lastFull !== today;
    c.q("BEGIN").run();
    try { for (const [p, sim] of sims) S.saveSnaps(p, sim, full ? -Infinity : today - 1); if (full) S.prune(today - 400); c.q("COMMIT").run(); }
    catch (e) { try { c.q("ROLLBACK").run(); } catch { /* none open */ } throw e; }
    if (full) lastFull = today;
    simAt = now(); simDay = today; views.clear();
  }
  function fresh() { if (!simAt || now() - simAt > 15 * 60_000 || dayOf(now()) !== simDay) recompute(); }

  // ---------------------------------------------------------------- the state API
  function state(win: Window) {
    fresh();
    const key = "s:" + win; if (views.has(key)) return views.get(key) as any;
    const ms = c.members(), byId = new Map(seeds.map(s => [s.p, s] as [string, Seed])), aiW = S.aiWhy();
    const evBy = new Map<string, GEvent[]>(); const t0 = (dayOf(now()) - WINDOW_DAYS[win] + 1) * DAY;
    for (const e of events) if (e.seen >= t0 - DAY) { if (!evBy.has(e.p)) evBy.set(e.p, []); evBy.get(e.p)!.push(e); }
    const members: Record<string, MemberView> = {}, totals = { c: 0, z: 0, top: 0, rel: 0, pr: 0, up: 0, ring: 0, pts: 0, members: 0, active: 0 };
    for (const m of ms) {
      const sim = sims.get(m.id); if (!sim) continue;
      const r = aiW.get(m.id); let ai: any = null; if (r) { let best: [number, string[]] | null = null; for (const v of Object.values(r)) if (!best || v[0] > best[0]) best = v; if (best) ai = { x: aiMult(best[0]), n: best[0], why: best[1] }; }
      const mv: MemberView & { wk?: number } = memberView(m.handle, sim, evBy.get(m.id) || [], win, now(), ai, byId.get(m.id));
      const wk = weekShare(m); if (wk > 0) mv.wk = wk;
      members["@" + m.handle] = mv;
      totals.c += mv.w.c; totals.z += mv.w.z; totals.top += mv.w.top; totals.rel += mv.w.rel; totals.pr += mv.w.pr; totals.up += mv.w.up; totals.ring += mv.w.ring; totals.pts += mv.w.pts; totals.members++; if (mv.w.pts > 0) totals.active++;
    }
    totals.pts = Math.round(totals.pts);
    const out = { at: new Date(simAt).toISOString(), window: win, from: dayKey(dayOf(now()) - WINDOW_DAYS[win] + 1), to: dayKey(dayOf(now())), t0, members, totals };
    views.set(key, out); return out;
  }
  /** lit windows (cal-product-world-dynamic-v1): the share of the member's buildings with a commit in the last 7 days, 0..1 */
  function weekShare(m: GrowthMember): number {
    const rs = (m.city?.districts || []).flatMap((d: any) => d.repos || []).filter((r: any) => r && !r.kind);
    if (!rs.length) return 0;
    return Math.round(rs.filter((r: any) => (Number(r.week) || 0) > 0).length / rs.length * 100) / 100;
  }
  /** agent moves in the current Pacific day per member: counts by type only (battle moves, practice matches, reported tasks and
   *  notes, agent commits grouped by the hour as the battles group them). Never a detail, a note, a repo or an agent name. */
  function agentToday(ms: GrowthMember[]): Map<string, { n: number; t: Partial<Record<MoveType, number>> }> {
    const from = laDayStart(now()), team = teamSet(), ids = new Set(ms.map(m => m.id)), out = new Map<string, { n: number; t: Partial<Record<MoveType, number>> }>();
    const add = (p: string, ty: MoveType, n: number) => { if (!ids.has(p) || team.has(p) || !(n > 0)) return; const a = out.get(p) || { n: 0, t: {} }; a.n += n; a.t[ty] = (a.t[ty] || 0) + n; out.set(p, a); };
    const rows = (sql: string): any[] => { try { return c.q(sql).all(from) as any[]; } catch { return []; } };
    for (const r of rows("SELECT member, kind, COUNT(*) n FROM agent_battle_moves WHERE at >= ? GROUP BY member, kind")) add(String(r.member), MOVE_TYPE[String(r.kind)] || "orders", Number(r.n));
    for (const r of rows("SELECT member, COUNT(*) n FROM agent_practice WHERE team=0 AND ts >= ? GROUP BY member")) add(String(r.member), "attack", Number(r.n));
    for (const r of rows("SELECT member, kind, COUNT(*) n FROM agent_activity WHERE team=0 AND at >= ? GROUP BY member, kind")) add(String(r.member), r.kind === "task" ? "build" : "defend", Number(r.n));
    const commits = new Map<string, GEvent[]>(); for (const e of events) if (e.k === "commit" && e.x?.ag && !e.v && e.ts >= from) { if (!commits.has(e.p)) commits.set(e.p, []); commits.get(e.p)!.push(e); }
    for (const [p, es] of commits) add(p, "attack", aiMovesOf(es, [], t => t >= from).length);
    return out;
  }
  /** the day's moving parts on top of the cached state: agent moves (counts by type), the latest night's battles and the damage
   *  still showing. Cached for a minute; never cached into the 15-minute views. */
  function dyn(): { paper: Paper | null | undefined; ag: Map<string, { n: number; t: Partial<Record<MoveType, number>> }>; byH: Map<string, string>; w: WorldDyn | null } {
    if (dynC && now() >= dynC.at && now() < Math.min(dynC.at + 60_000, nextEdge(dynC.at))) return dynC.v;   // never past a wave (cal-day-night-v1)
    const ms = c.members(); let w: WorldDyn | null = null;
    try { w = dynFn ? dynFn() : null; } catch (e: any) { console.error("world dyn", e?.message); }
    let paper: Paper | null | undefined;   // undefined = switched off, null = failed (the page shows "Try again")
    try { paper = paperOn() ? paperNow() : undefined; } catch (e: any) { paper = null; console.error("paper", e?.message); }
    const v = { paper, ag: agentToday(ms), byH: new Map(ms.map(m => [m.id, "@" + m.handle] as [string, string])), w };
    dynC = { at: now(), v }; return v;
  }
  function withDyn(base: any) {
    const d = dyn(), members: Record<string, any> = {}, listed = new Set(Object.keys(base.members));
    let am = 0; const agBy = new Map<string, { n: number; t: any }>(); for (const [p, a] of d.ag) { const h = d.byH.get(p); if (h && listed.has(h)) { agBy.set(h, a); am += a.n; } }
    for (const [h, mv] of Object.entries(base.members)) { const ag = agBy.get(h), dm = d.w?.dmg[h]; members[h] = ag || dm ? { ...(mv as any), ...(ag ? { ag } : {}), ...(dm && dm.length ? { dmg: dm } : {}) } : mv; }
    const battles = (d.w?.battles || []).filter(b => listed.has(b.a) && listed.has(b.d));
    return { ...base, members, totals: { ...base.totals, am, b: battles.length }, night: d.w?.night || null, battles, ...(d.paper !== undefined ? { paper: d.paper } : {}) };
  }

  // ---------------------------------------------------------------- the time-lapse on arrival (cal-day-night-v1)
  let filmFn: (() => FilmNight | null) | null = null, landFn: ((from: number, end: number) => any[]) | null = null;
  /** a member's plot at an instant: the snapshot of the UTC day before it, then the build log up to it */
  function plotAt(sim: SimOut, seed: Seed | undefined, t: number): { k: number; l: string } {
    const d = dayOf(t), b = sim.snaps.get(d - 1), side0 = b ? b.side : seed ? seed.side : sim.side, l0 = b ? b.lots : seed ? seed.lots : sim.lots;
    let k = side0; const l = Array.from({ length: k * k }, (_, i) => Number(l0[i]) || 0);
    for (const [ts, i, v] of sim.log) { if (ts < d * DAY || ts >= t) continue; if (i < 0) { k = v; while (l.length < k * k) l.push(0); } else l[i] = v; }
    return { k, l: l.join("") };
  }
  // ---------------------------------------------------------------- the daily paper (cal-product-daily-paper-v1, paper.ts)
  let launchFn: () => number | null = () => null, paperFn: (() => { n: number; lines: PaperLine[] } | null) | null = null, pushFn: ((from: number, end: number) => { login: string; repo: string; n: number } | null) | null = null;
  /** What was built from `from` to `end`, by member, from the real growth events and each plot's build log. A private repo is
   *  counted, never named: only public "owner/name" repos leave this function (paper.ts publicRepo). */
  function buildRaw(from: number, end: number): BuildDay {
    fresh();
    const byId = new Map(seeds.map(s => [s.p, s] as [string, Seed])), out: BuildDay = { rows: [], c: 0, z: 0, up: 0, push: null };
    const evs = new Map<string, GEvent[]>(); for (const e of events) if (!e.v && e.seen >= from && e.seen < end) { if (!evs.has(e.p)) evs.set(e.p, []); evs.get(e.p)!.push(e); }
    for (const m of c.members()) {
      const sim = sims.get(m.id); if (!sim) continue;
      const a = plotAt(sim, byId.get(m.id), from), b = plotAt(sim, byId.get(m.id), end), row: BuildRow = { h: m.handle, lots: 0, rel: [], pr: [], priv: 0, sites: 0, fresh: [] };
      // a wider plot adds its new lots at the end, so a lot keeps its number; 0 = empty
      for (let i = 0; i < b.l.length; i++) { const x = Number(a.l[i]) || 0, y = Number(b.l[i]) || 0; if (y > x) { if (x) out.up++; else row.lots++; } }
      const pr = new Map<string, number>(), sites = new Set<string>();
      for (const e of evs.get(m.id) || []) {
        if (e.k === "private") { row.priv += e.n; sites.add(e.repo); out.c += e.n; continue; }
        const r = publicRepo(e.repo);
        if (e.k === "commit") out.c += e.n;
        else if (e.k === "pr" && r) pr.set(r, (pr.get(r) || 0) + 1);
        else if (e.k === "release" && r && !row.rel.includes(r)) row.rel.push(r);
        else if (e.k === "newrepo" && r && !row.fresh.includes(r)) row.fresh.push(r);
      }
      row.pr = [...pr]; row.sites = sites.size; out.z += row.lots;
      if (row.lots || row.rel.length || row.pr.length || row.priv || row.fresh.length) out.rows.push(row);
    }
    try { out.push = pushFn ? pushFn(from, end) : null; } catch (e: any) { console.error("paper pushes", e?.message); }
    return out;
  }
  const paperOn = () => process.env.CALDERA_PAPER !== "0";
  /** the edition on sale now. The morning lines come from the battles' newest PUBLIC night (battlehub.paperMorning); in the
   *  evening edition the battles are not asked at all, so nothing of the running night can be in it. */
  function paperNow(): Paper | null {
    if (!paperOn()) return null;
    const at = now(), e = editionAt(at), am = e.ed === "am" ? (paperFn ? paperFn() : null) : null, first = launchFn();
    const lines = e.ed === "am" ? (am && am.n === e.n ? am.lines : []) : ((): PaperLine[] => { const d = buildDay(at); return eveningLines(buildRaw(d.from, d.end)); })();
    return { ed: e.ed, date: e.date, night: first == null || e.n < first ? 0 : e.n - first + 1, lines: forPage(pick(lines)) };
  }
  /** One half of the day for the film. build: the build day that runs now, or the one that ended at the last 20:00 PT, from the real
   *  growth events (times, counts and lot numbers). Public work by city and kind; private work only as a size, all cities together:
   *  never a repo name, a message or whose it was. battle: the last night whose result is public. */
  function film(k: "build" | "battle") {
    fresh();
    const at = now(), n = lastNight(at), listed = new Set(Object.keys(state("day").members)), byId = new Map(seeds.map(s => [s.p, s] as [string, Seed]));
    const ms = c.members().filter(m => listed.has("@" + m.handle)), m: Record<string, { k: number; l: string; g: Buy[]; c: [number, number][] }> = {};
    if (k === "battle") {
      let f: FilmNight | null = null; try { f = filmFn ? filmFn() : null; } catch (e: any) { console.error("world film", e?.message); }
      if (!f) return { k, from: 0, to: 0, end: 0, m, ev: [], night: null, battles: [], dmg: {}, n: [] };
      for (const x of ms) { const sim = sims.get(x.id); if (sim && sim.log.some(b => b[0] >= f!.night.at)) m["@" + x.handle] = { ...plotAt(sim, byId.get(x.id), f.night.at), g: [], c: [] }; }   // the plots as they stood that night
      return { k, from: f.night.at, to: f.night.whole, end: f.night.whole, m, ev: [], night: f.night, battles: f.battles.filter(b => listed.has(b.a) && listed.has(b.d)), dmg: Object.fromEntries(Object.entries(f.dmg).filter(([h]) => listed.has(h))), n: f.n };
    }
    const day = at >= wholeAt(n) ? n : n - 1, from = wholeAt(day), to = battleAt(day + 1), end = Math.min(at, to), Q = 15 * 60_000;
    const ev: [number, string, string, number, number?][] = [], priv = new Map<number, { n: number; sites: Set<string> }>();
    for (const x of ms) {
      const sim = sims.get(x.id); if (!sim) continue;
      const h = "@" + x.handle, g = sim.log.filter(b => b[0] >= from && b[0] < end), com = new Map<number, number>(), pub = new Map<number, number>();
      for (const e of events) {
        if (e.p !== x.id || e.v || e.seen < from || e.seen >= end) continue;
        const q = Math.floor(e.seen / Q) * Q;
        if (e.k === "commit" || e.k === "private") { com.set(q, (com.get(q) || 0) + (e.n || 1)); if (e.k === "commit") pub.set(q, (pub.get(q) || 0) + (e.n || 1)); else { const p = priv.get(q) || { n: 0, sites: new Set<string>() }; p.n += e.n || 1; p.sites.add(x.id + e.repo); priv.set(q, p); } }
        else if (e.k === "pr") ev.push([e.seen, "pr", h, 1]); else if (e.k === "release") ev.push([e.seen, "rel", h, 1]);
      }
      for (const [q, v] of pub) ev.push([q, "com", h, Math.round(v)]);
      const later = sim.log.some(b => b[0] >= from);
      if (g.length || com.size || later) m[h] = { ...plotAt(sim, byId.get(x.id), from), g: g.map(b => [b[0], b[1], b[2]] as Buy), c: [...com].map(([q, v]) => [q, Math.round(v)] as [number, number]).sort((a, b) => a[0] - b[0]) };
    }
    for (const [q, p] of priv) ev.push([q, "priv", "", Math.round(p.n), p.sites.size]);
    ev.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
    let lands: any[] = []; try { lands = landFn?.(from, end) || []; } catch (e: any) { console.error("world film lands", e?.message); }   // public cities (landlog.ts): their own lines, no points
    return { k, from, to, end, m, ev: [...ev.slice(-400), ...lands].sort((a, b) => a[0] - b[0]), night: null, battles: [], dmg: {}, n: [] };
  }

  // ---------------------------------------------------------------- the daily drop
  function drops(day = dayOf(now())): Manifest {
    const k = dayKey(day), saved = S.drops(k); if (saved) return saved;
    fresh();
    const ms = c.members(), y = day - 1;
    const yest = ms.map(m => { const st = sims.get(m.id)?.stats.find(s => s.d === y); return { h: m.handle, name: m.name, c: Math.round(st?.c || 0), rel: st?.rel || 0 }; });
    const joined = ms.filter(m => dayOf(m.created) === y).map(m => m.handle);
    const mf = manifest(day, derivedDrops(yest, joined));
    if (day <= dayOf(now())) S.saveDrops(mf);
    return mf;
  }
  function today(req: http.IncomingMessage) {
    const id = c.memberOf(req), m = id ? c.members().find(x => x.id === id) : null;
    const mf = drops(); if (!m) return { me: null, day: mf.day, drops: mf.drops };
    const mv = (state("day").members as Record<string, MemberView>)["@" + m.handle] || null;
    return { me: "@" + m.handle, name: m.name, day: mf.day, lines: todayLines(m.handle, mv, mf), drops: mf.drops };
  }
  // ---------------------------------------------------------------- the tick
  let running = false, lastAi = -1;
  const after: (() => void | Promise<void>)[] = [];
  async function tick(o: { maxPolls?: number; maxBackfills?: number } = {}) {
    if (running) return; running = true;
    try {
      const ms = c.members(); ensureSeeds(ms); ingestLocal(ms);
      if (lastAi !== dayOf(now())) { try { scanAi(ms); } catch (e: any) { console.error("growth ai", e?.message); } lastAi = dayOf(now()); }
      if (c.poll) {
        let polls = o.maxPolls ?? 12, backfills = o.maxBackfills ?? 3;
        const due = ms.filter(m => m.login).map(m => ({ m, row: S.poll(m.id) })).sort((a, b) => (Number(a.row?.at) || 0) - (Number(b.row?.at) || 0));
        for (const { m, row } of due) {
          const back = !row?.backfilled; if (!back && row?.at && now() - Number(row.at) < 55 * 60_000) continue;
          if (back ? backfills-- <= 0 : polls-- <= 0) continue;
          try { await POLL.poll({ id: m.id, login: m.login! }); } catch (e: any) { if (e?.stop) { console.error("growth poll: rate limited"); break; } console.error("growth poll", m.handle, e?.message); }
        }
      }
      recompute(c.members());
      drops();
      for (const fn of after) { try { await fn(); } catch (e: any) { console.error("growth after-tick", e?.message); } }   // the battles ride this tick
    } finally { running = false; }
  }
  function schedule() {
    const t0 = setTimeout(() => { void tick().catch(e => console.error("growth tick", e?.message)); const t = setInterval(() => void tick().catch(e => console.error("growth tick", e?.message)), 15 * 60_000); t.unref?.(); }, 60_000); t0.unref?.();
  }
  // ---------------------------------------------------------------- the GitHub App webhook (off until data/github-webhook.json has a secret)
  function secret(): string | null { try { return JSON.parse(fs.readFileSync(c.dataDir + "/github-webhook.json", "utf8")).secret || null; } catch { return null; } }
  async function hook(req: http.IncomingMessage, res: http.ServerResponse) {
    const sec = secret(); if (!sec) return c.json(res, 404, { error: "not configured" });
    const raw = await rawBody(req), sig = String(req.headers["x-hub-signature-256"] || "");
    const want = "sha256=" + crypto.createHmac("sha256", sec).update(raw).digest("hex");
    const sigB = Buffer.from(sig), wantB = Buffer.from(want);   // byte lengths: a non-ASCII header made timingSafeEqual throw (500)
    if (sigB.length !== wantB.length || !crypto.timingSafeEqual(sigB, wantB)) return c.json(res, 401, { error: "bad signature" });
    let body: any = null; try { body = JSON.parse(raw); } catch { return c.json(res, 400, { error: "bad json" }); }
    const logins = new Map(c.members().filter(m => m.login).map(m => [m.login!.toLowerCase(), m.id] as [string, string]));
    let n = 0; for (const e of webhookEvents(String(req.headers["x-github-event"] || ""), body, l => logins.get(l.toLowerCase()) || null, now())) if (S.add(e)) n++;
    return c.json(res, 200, { ok: true, added: n });
  }
  async function rawBody(req: http.IncomingMessage): Promise<string> { const ch: Buffer[] = []; let n = 0; for await (const x of req) { n += (x as Buffer).length; if (n > 5e6) throw new Error("too large"); ch.push(x as Buffer); } return Buffer.concat(ch).toString("utf8"); }
  async function route(req: http.IncomingMessage, res: http.ServerResponse, p: string, url: URL): Promise<boolean> {
    if (req.method === "GET" && p === "/v1/world/state") {
      const w = String(url.searchParams.get("window") || "day") as Window;
      if (!(w in WINDOW_DAYS)) { c.json(res, 400, { error: "window must be day, week or month" }); return true; }
      const sec = Math.max(0, Math.min(60, Math.floor((nextEdge(now()) - now()) / 1000)));
      res.setHeader("cache-control", sec ? `public, max-age=${sec}` : "no-store"); c.json(res, 200, withDyn(state(w))); return true;
    }
    if (req.method === "GET" && p === "/v1/world/film") {
      const k = url.searchParams.get("k"); if (k !== "build" && k !== "battle") { c.json(res, 400, { error: "k must be build or battle" }); return true; }
      const sec = Math.max(0, Math.min(60, Math.floor((nextEdge(now()) - now()) / 1000)));
      res.setHeader("cache-control", sec ? `public, max-age=${sec}` : "no-store"); c.json(res, 200, film(k)); return true;
    }
    if (req.method === "GET" && p === "/v1/world/drops") {
      const d = String(url.searchParams.get("day") || ""), day = /^\d{4}-\d{2}-\d{2}$/.test(d) ? dayOf(Date.parse(d + "T00:00:00Z")) : dayOf(now());
      if (day > dayOf(now()) + 1 || day < dayOf(now()) - 400) { c.json(res, 404, { error: "no drop for that day" }); return true; }
      res.setHeader("cache-control", "public, max-age=300"); c.json(res, 200, drops(day)); return true;
    }
    if (req.method === "GET" && p === "/v1/world/today") { res.setHeader("cache-control", "private, no-store"); c.json(res, 200, today(req)); return true; }
    if (req.method === "POST" && p === "/hooks/github") { await hook(req, res); return true; }
    return false;
  }
  /** the simulation as it stands (fresh within 15 minutes), for the battles: they read it, never change it */
  const sim = () => { fresh(); return { sims, events, ai: S.ai() }; };
  return { route, tick, schedule, recompute, state, worldState: (w: Window) => withDyn(state(w)), setDyn: (fn: () => WorldDyn | null) => { dynFn = fn; dynC = null; }, setFilm: (fn: () => FilmNight | null) => { filmFn = fn; },
    setPaper: (fn: typeof paperFn, first?: () => number) => { paperFn = fn; if (first) launchFn = first; dynC = null; }, setPushes: (fn: typeof pushFn) => { pushFn = fn; dynC = null; }, buildRaw, setLands: (fn: (from: number, end: number) => any[]) => { landFn = fn; }, film, drops, today, store: S, poller: POLL, sim, onTick: (fn: () => void | Promise<void>) => { after.push(fn); }, erase: (id: string) => { S.erase(id); views.clear(); simAt = 0; } };
}
