/**
 * Challenge links (Studio order cal-product-challenge-link-v1, 12-09).
 *
 * A member challenges a GitHub login and sends them the link. The challenge waits for the claim: until the person joins, nobody
 * can hit their city (cal-product-no-hit-nonmembers-v1; battle.ts resolveNight drops every "uc:" id). A claim within 7 days = one
 * duel, on the first night whose lock comes after the claim; both cities fire and a new member has the beginner dome. After 7 days
 * the challenge closes. The public page /vs/<handle>/<login> shows who challenged whom and both cities; after a duel, the result.
 * Claiming goes through the existing /join/developer?gh=<login> door (GitHub, Google, email; 13+ block). "Do not challenge me" puts
 * the login on an opt-out list: no new challenges, and the page shows nothing more.
 *
 * Switch: CHALLENGE_LIVE=1. Off (the default): every route here answers 404 and no create button shows.
 * The member sends the link; nothing here sends a message to the challenged person. All page text is handles and numbers only (no free text from anyone).
 */
import crypto from "node:crypto";
import { challengeHash } from "./optout";
import type http from "node:http";
import { battleAt, lockAt, lastNight, towersOf } from "./battle";
import { refParam } from "./refcount";
import { funnelDay } from "./funnel";
import { rekeyOld, ID_KEEP_DAYS } from "./rekey";

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };

export const CHALLENGE = { perDay: 3, perTarget: 3, pairDays: 7, claimDays: 7, tag: "cal-product-challenge-link-v1", hitsTag: "cal-product-challenge-hits-v1" } as const;
export const CH_EVENTS = ["challenge_create", "challenge_view", "challenge_claim_tap", "challenge_claim_tap_raw", "challenge_button_seen", "challenge_join", "challenge_optout", "challenge_target_cap_refused"] as const;
/** where a member can see the create button: the /gh/<login> page, the battle screen and the signed-in home */
export const CH_PLACES = ["gh", "battle", "home"] as const;
export type ChPlace = typeof CH_PLACES[number];
export type ChEvent = typeof CH_EVENTS[number];
export const GH_LOGIN_RX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const DAY = 86_400_000;

/** midnight in Los Angeles at or before t (the LA day for the 3-a-day cap) */
export function laDayStart(t: number): number {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, x.value]));
  const wall = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return t - (wall - Date.UTC(+p.year!, +p.month! - 1, +p.day!));
}
/** the first night whose lock comes after t (a claim made at t fights in it): tonight, or tomorrow once tonight's lock (19:45 PT) has passed */
export function nightFor(t: number): number { const n = lastNight(t) + 1; return t < lockAt(n) ? n : n + 1; }

/** the words for a battle at `at`, read at `now`: "tonight" on its Los Angeles day (and once it has started), else "tomorrow night" */
export function nightWord(at: number, now: number): "tonight" | "tomorrow night" { return now >= at || funnelDay(at) === funnelDay(now) ? "tonight" : "tomorrow night"; }

/** night: 0 while the challenge waits for the claim, then the duel's night. A row from before 12-29 can hold a night that was already
 *  fought with no claim: it keeps its stored result. claimed_at: when the person joined. */
export interface ChallengeRow { id: string; by: string; login: string; night: number; at: number; tw: number[]; state: "open" | "gone"; claimed: string | null; claimed_at: number | null }
export interface ChallengeCtx {
  q: Q;
  now?: () => number;
  /** CHALLENGE_LIVE=1 */ live: () => boolean;
  /** the member signed in on this browser */ memberOf: (req: http.IncomingMessage) => string | null;
  /** the member who owns the agent token in "authorization: Bearer" (the member API), or null */ agentOwner: (req: http.IncomingMessage) => string | null;
  handleOf: (id: string) => string | null;
  /** member id by handle */ byHandle: (handle: string) => string | null;
  /** the member who holds this GitHub login (a claimed city), or null; created = when they joined, or added that GitHub if later */ memberByLogin: (login: string) => { id: string; created: number } | null;
  /** this member is in the battles (absent: yes) */ fights?: (id: string) => boolean;
  /** "Do not challenge me" from a person who is not a member also takes their city off Caldera (optout.ts) */ takeOff?: (login: string, stop: () => void) => void;
  /** a login we must not show: removed.txt, a hidden or blocked Frontier land */ hidden: (login: string) => boolean;
  /** public GitHub repos for the preview city (cached a day by ghpreview), or null when GitHub has no such user */ ghRepos: (login: string) => Promise<{ commits?: number; week?: number; kind?: string }[] | null>;
  sameOrigin: (req: http.IncomingMessage) => boolean; readBody: (req: http.IncomingMessage) => Promise<any>;
  json: (res: http.ServerResponse, status: number, body: unknown) => void;
  /** the day's visitor hash (funnel.ts pageVid; no cookie needed), null for a crawler's user agent */ visitor: (req: http.IncomingMessage) => string | null;
  /** the same hash for a signal our own page script sent (funnel.ts vid), null for crawlers and scripts */ signal: (req: http.IncomingMessage) => string | null;
  tooMany: (key: string, max: number, windowMs?: number) => boolean; ipOf: (req: http.IncomingMessage) => string;
  /** the /vs page and its card (challengepage.ts) */ page: (v: VsView) => string; card: (v: VsView) => Promise<Buffer>;
  /** the night's stored shots, for the result */ shots: (night: number) => { a: string; d: string; f: number; usd: number; blocked?: number }[];
  /** the night has run */ ran: (night: number) => boolean;
  /** the 404 page */ notFound: (res: http.ServerResponse) => void;
  hub: () => string;
}
export interface VsView {
  id: string; handle: string; login: string; /** the duel's night, 0 before a claim */ night: number; battleAt: number; /** the last moment to claim */ claimBy: number; now: number;
  state: "before" | "after" | "closed" | "optout"; claimed: boolean; /** claimed, but not in the battles: no duel */ out?: boolean; towers: number; challengerTowers: number | null;
  result: { hits: number; misses: number; blocked: number; fired: number; usd: number; replay: string } | null; url: string; card: string; claimUrl: string; optoutUrl: string;
}

const sha = challengeHash;

export function challengeStore(q: Q, at0 = Date.now()) {
  q(`CREATE TABLE IF NOT EXISTS gh_challenges (id TEXT PRIMARY KEY, by TEXT NOT NULL, login TEXT NOT NULL, night INTEGER NOT NULL, at INTEGER NOT NULL,
     tw TEXT NOT NULL DEFAULT '[]', state TEXT NOT NULL DEFAULT 'open', claimed TEXT)`).run();
  q(`CREATE INDEX IF NOT EXISTS gh_challenges_by ON gh_challenges(by, at)`).run();
  q(`CREATE INDEX IF NOT EXISTS gh_challenges_login ON gh_challenges(login, at)`).run();
  q(`CREATE INDEX IF NOT EXISTS gh_challenges_night ON gh_challenges(night)`).run();
  // the opt-out list keeps a hash of the login only
  q(`CREATE TABLE IF NOT EXISTS challenge_optout (h TEXT PRIMARY KEY, at INTEGER)`).run();
  // counts only: one row per visitor (or member) per day, kind and challenge
  q(`CREATE TABLE IF NOT EXISTS challenge_events (day TEXT, kind TEXT, ch TEXT, who TEXT, PRIMARY KEY (day, kind, ch, who))`).run();
  // extra fields per event (cal-product-challenge-hits-v1): challenge_view hits_shown, challenge_create left_today; JSON, counts only
  try { q(`ALTER TABLE challenge_events ADD COLUMN x TEXT`).run(); } catch { /* there already */ }
  // cal-product-no-hit-nonmembers-v1: a challenge waits for the claim. Once: open challenges whose night was not fought yet go back to waiting.
  let moved = 0;
  try { q(`ALTER TABLE gh_challenges ADD COLUMN claimed_at INTEGER`).run(); moved = q("UPDATE gh_challenges SET night=0, claimed=NULL WHERE night>?").run(lastNight(at0)).changes || 0; if (moved) console.log(`[challenge] ${moved} open challenges now wait for the claim`); } catch { /* there already */ }
  const row = (r: any): ChallengeRow | null => r ? { ...r, tw: JSON.parse(r.tw || "[]") } : null;
  return {
    get: (id: string) => row(q("SELECT * FROM gh_challenges WHERE id=?").get(id)),
    /** the newest challenge from this member to this login */
    pair: (by: string, login: string) => row(q("SELECT * FROM gh_challenges WHERE by=? AND login=? ORDER BY at DESC LIMIT 1").get(by, login.toLowerCase())),
    countSince: (by: string, t: number) => (q("SELECT COUNT(*) n FROM gh_challenges WHERE by=? AND at>=?").get(by, t) as any).n as number,
    /** challenges to this login from all members since t (cal-product-abuse-caps-v1) */
    targetSince: (login: string, t: number) => (q("SELECT COUNT(*) n FROM gh_challenges WHERE login=? AND at>=?").get(login.toLowerCase(), t) as any).n as number,
    add: (r: Pick<ChallengeRow, "id" | "by" | "login" | "at" | "tw">) => { q("INSERT INTO gh_challenges (id, by, login, night, at, tw) VALUES (?,?,?,0,?,?)").run(r.id, r.by, r.login.toLowerCase(), r.at, JSON.stringify(r.tw)); },
    forNight: (night: number) => (q("SELECT * FROM gh_challenges WHERE night=? AND state='open'").all(night) as any[]).map(r => row(r)!),
    /** open challenges nobody claimed yet, made since t */
    waiting: (t: number) => (q("SELECT * FROM gh_challenges WHERE night=0 AND claimed_at IS NULL AND state='open' AND at>=?").all(t) as any[]).map(r => row(r)!),
    /** the first claim sticks: it sets the one duel night (0: claimed after the 7 days, no duel) */
    claim: (id: string, member: string, at: number, night: number) => q("UPDATE gh_challenges SET claimed=?, claimed_at=?, night=? WHERE id=? AND claimed_at IS NULL AND night=0").run(member, at, night, id).changes > 0,
    optedOut: (login: string) => !!q("SELECT 1 FROM challenge_optout WHERE h=?").get(sha("lg:" + login.toLowerCase())),
    optOut: (login: string, at: number) => { q("INSERT OR IGNORE INTO challenge_optout VALUES (?,?)").run(sha("lg:" + login.toLowerCase()), at); q("UPDATE gh_challenges SET state='gone' WHERE login=?").run(login.toLowerCase()); },
    /** a removal: the stored city sizes go too */
    forget: (login: string) => { q("UPDATE gh_challenges SET state='gone', tw='[]' WHERE login=? AND claimed IS NULL").run(login.toLowerCase()); },
    event: (kind: ChEvent, ch: string, who: string, at: number, x?: Record<string, number>) => { q("INSERT OR IGNORE INTO challenge_events (day, kind, ch, who, x) VALUES (?,?,?,?,?)").run(funnelDay(at), kind, ch, who, x ? JSON.stringify(x) : null); },
    /** this visitor sent a counted /vs view today (the hash changes each day, so a match is always the same day) */
    viewed: (who: string) => !!q("SELECT 1 FROM challenge_events WHERE kind='challenge_view' AND who=? LIMIT 1").get(who),
    /** visitor hashes are re-keyed after 14 days like the other visitor ids (rekey.ts); member rows stay */
    prune: (at: number) => { rekeyOld(q, "challenge_events", "who", "kind IN ('challenge_view','challenge_claim_tap','challenge_claim_tap_raw','challenge_optout') AND day < ?", funnelDay(at - ID_KEEP_DAYS * DAY)); },
    /** a deleted member leaves no challenges and no counts */
    erase: (id: string, at = Date.now()) => { q("DELETE FROM challenge_events WHERE who=? OR ch IN (SELECT id FROM gh_challenges WHERE by=?)").run(id, id); q("DELETE FROM gh_challenges WHERE by=?").run(id); q("UPDATE gh_challenges SET night=0 WHERE claimed=? AND night>?").run(id, lastNight(at)); q("UPDATE gh_challenges SET claimed=NULL WHERE claimed=?").run(id); },
    /** counts per kind, per day (last `days`), and in all */
    counts: (days = 14, at = Date.now()) => {
      const out: Record<string, Record<string, number>> = {}, all: Record<string, number> = {};
      for (const r of q("SELECT day, kind, COUNT(*) n FROM challenge_events GROUP BY day, kind ORDER BY day DESC").all() as any[]) {
        all[r.kind] = (all[r.kind] || 0) + r.n; if (Object.keys(out).length < days || out[r.day]) (out[r.day] ||= {})[r.kind] = r.n; }
      // cal-product-challenge-hits-v1: views that showed the hits block, and creates by the count left after them
      const hits: Record<string, number> = { views_hits_shown: 0 }, leftAfter: Record<string, number> = {}, madeBy: Record<string, number> = { gh: 0, battle: 0, home: 0, other: 0 };
      for (const r of q("SELECT kind, x FROM challenge_events WHERE x IS NOT NULL").all() as any[]) { let o: any = null; try { o = JSON.parse(r.x); } catch { continue; }
        if (r.kind === "challenge_view" && o?.hits_shown === 1) hits.views_hits_shown!++;
        if (r.kind === "challenge_create") { const pl = CH_PLACES[Number(o?.place) - 1] || "other"; madeBy[pl] = (madeBy[pl] || 0) + 1; }   // other: an agent, or a page from before the place was sent
        if (r.kind === "challenge_create" && typeof o?.left_today === "number") leftAfter[o.left_today] = (leftAfter[o.left_today] || 0) + 1; }
      // the last 7 Los Angeles days, today included: people, not member-days
      const since = funnelDay(at - 6 * DAY), one = (sql: string, ...a: any[]) => (q(sql).get(...a) as any).n as number;
      const seen = (pl: string) => one("SELECT COUNT(DISTINCT who) n FROM challenge_events WHERE kind='challenge_button_seen' AND ch=? AND day>=?", pl, since);
      const last7 = { since, made: one("SELECT COUNT(*) n FROM challenge_events WHERE kind='challenge_create' AND day>=?", since), makers: one("SELECT COUNT(DISTINCT who) n FROM challenge_events WHERE kind='challenge_create' AND day>=?", since),
        button_seen: { gh: seen("gh"), battle: seen("battle"), home: seen("home"), members: one("SELECT COUNT(DISTINCT who) n FROM challenge_events WHERE kind='challenge_button_seen' AND day>=?", since) } };
      return { tag: CHALLENGE.tag, last7, hits_tag: CHALLENGE.hitsTag, hits, made_by_place: madeBy, left_after_create: leftAfter, all, days: out, challenges: (q("SELECT COUNT(*) n FROM gh_challenges").get() as any).n, optouts: (q("SELECT COUNT(*) n FROM challenge_optout").get() as any).n };
    },
  };
}
export type ChallengeStore = ReturnType<typeof challengeStore>;

/** Why a member may not challenge this login now, or null when they may. */
export function createError(S: ChallengeStore, o: { by: string; byLogin?: string | null; login: string; now: number; member: boolean; hidden: boolean }): string | null {
  const lc = o.login.toLowerCase();
  if (!GH_LOGIN_RX.test(o.login)) return "That is not a GitHub username.";
  if (S.optedOut(lc) || o.hidden) return "This person asked not to be challenged.";
  if (o.member || (o.byLogin && o.byLogin.toLowerCase() === lc)) return "That city already has an owner. Aim at it in the battle instead.";
  if (S.countSince(o.by, laDayStart(o.now)) >= CHALLENGE.perDay) return `You can send ${CHALLENGE.perDay} challenges a day. Send more tomorrow.`;
  if (S.targetSince(lc, laDayStart(o.now)) >= CHALLENGE.perTarget) return `@${o.login} has enough challenges today. Try tomorrow.`;
  const p = S.pair(o.by, lc); if (p && o.now - p.at < CHALLENGE.pairDays * DAY) return "You challenged this person in the last 7 days.";
  return null;
}

/** the one duel night of a claim made at `at`: the first night whose lock comes after it. A claim seen only after that night ran
 *  (or was skipped: 20 hours, as in the battle hub's tick) fights in the next one. 0: the claim came after the 7 days, no duel. */
export function duelNight(r: { at: number }, at: number, now: number, ran: (night: number) => boolean): number {
  if (at > r.at + CHALLENGE.claimDays * DAY) return 0;
  const n = nightFor(at); return ran(n) || now - battleAt(n) >= 20 * 3600_000 ? nightFor(now) : n;
}
/** put each duel target first in the attacker's aims (manual aims keep their order after it) */
export function withDuels(aims: Map<string, string[]>, duels: [string, string][]): Map<string, string[]> {
  const out = new Map([...aims].map(([k, v]) => [k, [...v]] as [string, string[]]));
  for (const [a, d] of duels) { const l = out.get(a) || []; out.set(a, [d, ...l.filter(x => x !== d)]); }
  return out;
}

export function challengeHub(c: ChallengeCtx) {
  const now = () => (c.now ? c.now() : Date.now()), S = challengeStore(c.q, now());
  const prune = () => { try { S.prune(now()); } catch (e: any) { console.error("[challenge] rekey", e?.message); } };
  prune(); setInterval(prune, DAY).unref();
  /** the claim of a waiting challenge, or null: who, when, and the duel night (0: too late) */
  function claimOf(r: ChallengeRow): { member: string; at: number; night: number } | null {
    const t = now(), m = c.memberByLogin(r.login); if (!m || m.id === r.by) return null;
    const at = m.created > r.at && m.created <= t ? m.created : t;   // an old date (the GitHub was added to an older account): the moment we see it
    return { member: m.id, at, night: duelNight(r, at, t, c.ran) };
  }
  const settle = (r: ChallengeRow) => { if (r.night || r.claimed_at || r.state !== "open") return r; const k = claimOf(r); if (k) S.claim(r.id, k.member, k.at, k.night); return k ? S.get(r.id)! : r; };
  /** claims are stored within a minute, so a claim just before the lock counts for that night */
  const sweep = () => { if (!c.live()) return; try { for (const r of S.waiting(now() - 30 * DAY)) settle(r); } catch (e: any) { console.error("[challenge] claims", e?.message); } };
  setInterval(sweep, 60_000).unref();
  const vsUrl = (handle: string, login: string) => `/vs/${encodeURIComponent(handle)}/${encodeURIComponent(login.toLowerCase())}`;
  /** challenges this member may still send today (the Los Angeles day) */
  const leftToday = (by: string, t = now()) => Math.max(0, CHALLENGE.perDay - S.countSince(by, laDayStart(t)));
  async function create(by: string, loginIn: string, place?: ChPlace): Promise<{ ok: true; id: string; url: string; share: string; claim_by: number; left: number } | { ok: false; status: number; error: string; left?: number }> {
    const login = String(loginIn || "").trim().replace(/^@/, ""), t = now(), handle = c.handleOf(by);
    if (!handle) return { ok: false, status: 403, error: "Sign in to send a challenge." };
    const m = GH_LOGIN_RX.test(login) ? c.memberByLogin(login) : null;
    const err = createError(S, { by, byLogin: handle, login, now: t, member: !!m || !!c.byHandle(login.toLowerCase()), hidden: GH_LOGIN_RX.test(login) && c.hidden(login) });
    const capped = (e: string) => { if (e.endsWith("has enough challenges today. Try tomorrow.")) S.event("challenge_target_cap_refused", crypto.randomBytes(6).toString("base64url"), by, t); };
    if (err) { capped(err); return { ok: false, status: 400, error: err, left: leftToday(by, t) }; }
    const repos = await c.ghRepos(login).catch(() => null);
    if (!repos) return { ok: false, status: 404, error: "GitHub has no public user with that name." };
    const tw = towersOf(repos); if (!tw.length) return { ok: false, status: 400, error: "That GitHub account has no public repos to build a city from." };
    // checked again after the GitHub wait: two taps at once still make one challenge
    const err2 = createError(S, { by, byLogin: handle, login, now: t, member: false, hidden: false }); if (err2) { capped(err2); return { ok: false, status: 400, error: err2, left: leftToday(by, t) }; }
    const id = crypto.randomBytes(6).toString("base64url");
    S.add({ id, by, login: login.toLowerCase(), at: t, tw });
    const left = leftToday(by, t);
    S.event("challenge_create", id, by, t, { left_today: left, ...(place ? { place: CH_PLACES.indexOf(place) + 1 } : {}) });
    const url = vsUrl(handle, login);
    return { ok: true, id, url, share: c.hub() + url + refParam(handle, "?"), claim_by: t + CHALLENGE.claimDays * DAY, left };
  }

  /** the newest challenge behind a /vs page */
  function find(handle: string, login: string): ChallengeRow | null { const by = c.byHandle(handle.toLowerCase()); return by ? S.pair(by, login) : null; }

  function view(r0: ChallengeRow, handle: string): VsView {
    const t = now(), r = settle(r0), url = vsUrl(handle, r.login), m = c.memberByLogin(r.login), claimBy = r.at + CHALLENGE.claimDays * DAY;
    const after = r.night > 0 && c.ran(r.night) && t >= battleAt(r.night), closed = !after && !r.night && (!!r.claimed_at || t > claimBy);
    let result: VsView["result"] = null;
    if (after) { const d = new Set(["uc:" + r.login, ...(m ? [m.id] : [])]); const sh = c.shots(r.night).filter(s => s.a === r.by && d.has(s.d));
      // only stored shots: no shot, no mark (cal-product-challenge-hits-v1)
      const hits = sh.filter(s => s.f > 0).length, blocked = sh.filter(s => !(s.f > 0) && s.blocked).length;
      result = { hits, misses: sh.length - hits - blocked, blocked, fired: sh.length, usd: Math.round(sh.reduce((x, s) => x + (s.usd || 0), 0)), replay: "/world?view=battle&replay=1" }; }
    return { id: r.id, handle, login: r.login, night: r.night, battleAt: r.night ? battleAt(r.night) : 0, claimBy, now: t, state: S.optedOut(r.login) ? "optout" : after ? "after" : closed ? "closed" : "before",
      claimed: !!m, out: !!m && !!c.fights && (!c.fights(m.id) || !c.fights(r.by)), towers: r.tw.length, challengerTowers: null, result, url, card: url + "/card.png", claimUrl: url + "/claim", optoutUrl: url + "/optout" };
  }

  async function route(req: http.IncomingMessage, res: http.ServerResponse, url: URL, p: string): Promise<boolean> {
    if (!p.startsWith("/vs/") && p !== "/v1/challenges" && p !== "/v1/challenges/counts" && p !== "/v1/challenges/seen") return false;
    if (p === "/v1/challenges/counts") { c.json(res, 200, S.counts(14, now())); return true; }   // counts only (no names, no logins), for the Studio Lead
    if (!c.live()) { c.notFound(res); return true; }
    // a signed-in member's own page says the create button came into view: once per member, place and Los Angeles day
    if (p === "/v1/challenges/seen") {
      if (req.method !== "POST") { c.json(res, 405, { error: "POST only" }); return true; }
      const id = c.memberOf(req); if (!id) { c.json(res, 401, { error: "Sign in first." }); return true; }
      if (!c.sameOrigin(req)) { c.json(res, 403, { error: "Bad origin." }); return true; }
      const place = String((await c.readBody(req).catch(() => ({})))?.place || "");
      if (!(CH_PLACES as readonly string[]).includes(place)) { c.json(res, 400, { error: "Unknown place." }); return true; }
      S.event("challenge_button_seen", place, id, now()); c.json(res, 200, { ok: true }); return true;
    }
    if (p === "/v1/challenges") {
      if (req.method !== "POST" && req.method !== "GET") { c.json(res, 405, { error: "GET or POST only" }); return true; }
      const viaAgent = c.agentOwner(req), by = viaAgent || c.memberOf(req);
      if (!by) { c.json(res, 401, { error: "Sign in to send a challenge." }); return true; }
      // GET: how many this member may still send today; the day resets at midnight Los Angeles time
      if (req.method === "GET") { const t = now(); c.json(res, 200, { left: leftToday(by, t), per_day: CHALLENGE.perDay, resets_at: laDayStart(laDayStart(t) + DAY + 3 * 3600_000) }); return true; }
      if (!viaAgent && !c.sameOrigin(req)) { c.json(res, 403, { error: "Bad origin." }); return true; }
      if (c.tooMany("ch:" + by, 20, 3600_000)) { c.json(res, 429, { error: "Too many tries. Wait a minute." }); return true; }
      const b = await c.readBody(req).catch(() => ({})), r = await create(by, String(b?.login || ""), CH_PLACES.find(x => x === b?.place));
      if (!r.ok) { c.json(res, r.status, { error: r.error, ...(typeof r.left === "number" ? { left: r.left } : {}) }); return true; }
      c.json(res, 200, r); return true;
    }
    const m = p.match(/^\/vs\/([a-z0-9-]{1,39})\/([A-Za-z0-9-]{1,39})(\/card\.png|\/claim|\/optout|\/seen)?$/);
    if (!m) { c.notFound(res); return true; }
    const [, handle, login, act] = m, r = find(handle!, login!);
    if (!r || (c.hidden(r.login) && !S.optedOut(r.login))) { c.notFound(res); return true; }
    const h = c.handleOf(r.by) || handle!;
    if (act === "/optout") {
      if (req.method === "POST") {
        if (c.tooMany("chopt:" + c.ipOf(req), 10, 3600_000)) { c.json(res, 429, { error: "Too many tries." }); return true; }
        const stop = () => S.optOut(r.login, now()); if (c.takeOff) c.takeOff(r.login, stop); else stop(); S.event("challenge_optout", r.id, c.visitor(req) || "unknown", now());
        res.writeHead(303, { location: vsUrl(h, r.login), "cache-control": "no-store" }); res.end(); return true;
      }
      res.writeHead(303, { location: vsUrl(h, r.login) }); res.end(); return true;
    }
    if (S.optedOut(r.login)) {   // nothing more after an opt-out: no cities, no names beyond the address, no card
      if (act === "/card.png" || act === "/claim" || act === "/seen") { c.notFound(res); return true; }
      send(res, 200, "text/html; charset=utf-8", c.page({ ...view(r, h), state: "optout" }), "no-store"); return true;
    }
    // the /vs page's script says a browser opened it. Views count here only: a request that runs no script is never a view, and a
    // first visit needs no cookie. The challenger looking at their own link is not a visitor.
    if (act === "/seen") {
      if (req.method !== "POST") { c.notFound(res); return true; }
      if (!c.sameOrigin(req)) { c.json(res, 403, { error: "Bad origin." }); return true; }
      const vis = c.signal(req);
      if (vis && c.memberOf(req) !== r.by && !c.tooMany("chseen:" + c.ipOf(req), 120, 3600_000)) { const v = view(r, h); S.event("challenge_view", r.id, vis, now(), { hits_shown: v.state === "after" && v.result ? 1 : 0 }); }
      res.writeHead(204, { "cache-control": "no-store" }); res.end(); return true;
    }
    if (act === "/claim") {
      // clean = the same visitor has a counted /vs view today; the raw count (every tap with a browser's user agent) stays beside it
      const v = c.visitor(req); if (v) { S.event("challenge_claim_tap_raw", r.id, v, now()); if (S.viewed(v)) S.event("challenge_claim_tap", r.id, v, now()); }
      res.writeHead(302, { location: `/join/developer?gh=${encodeURIComponent(r.login)}&ref=ch-${r.id}`, "cache-control": "no-store" }); res.end(); return true;
    }
    const v = view(r, h);
    if (act === "/card.png") { const png = await c.card(v); send(res, 200, "image/png", png, "public, max-age=600"); return true; }
    send(res, 200, "text/html; charset=utf-8", c.page(v), "no-cache"); return true;
  }
  function send(res: http.ServerResponse, status: number, type: string, body: string | Buffer, cache: string) {
    res.writeHead(status, { "content-type": type, "cache-control": cache, "x-content-type-options": "nosniff" }); res.end(body);
  }

  /** for the night run (battlehub): the duels of this night. mark: store the claims and count challenge_join (a dry run writes nothing) */
  function forNight(night: number, fighting: Set<string>, mark = true): { duels: [string, string][] } {
    const duels: [string, string][] = []; if (!c.live()) return { duels };
    const due = S.waiting(now() - 30 * DAY).flatMap(r => { const k = claimOf(r); if (k && mark) S.claim(r.id, k.member, k.at, k.night); return k && k.night === night ? [{ ...r, claimed: k.member }] : []; });
    const seen = new Set<string>();
    for (const r of [...S.forNight(night), ...due]) {
      const m = r.claimed; if (!m || seen.has(r.id) || m === r.by || !fighting.has(r.by) || !fighting.has(m)) continue;
      seen.add(r.id); duels.push([r.by, m], [m, r.by]); if (mark) S.event("challenge_join", r.id, m, now());
    }
    return { duels };
  }
  /** can this member send challenges (the create button shows) */
  const canCreate = (id: string | null) => !!id && c.live();
  return { store: S, create, route, forNight, canCreate, view, find, leftToday, sweep, erase: (id: string) => S.erase(id, now()), counts: () => S.counts(14, now()) };
}
