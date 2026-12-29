/**
 * Who gets a public city from Caldera itself (cal-product-public-cities-v1, part C): a person with 5,000+ followers, or an
 * organization with one own code repository of 10,000+ stars; both with a public push, merged pull request or release in the
 * last 30 days. Candidates come from Caldera's first list and then from GitHub's search API, with the app's own key (landlog.ts).
 * Left out: opt-outs, members, names that were ever on the map (also pruned ones), forks or lists only, a profile that says under 18.
 */
import { FRONTIER, landRepos, type FrontierStore } from "./frontier";
import { landEvents, buildDay, type LandLog } from "./landlog";
import type { OptOuts } from "./optout";

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
const DAY = 86_400_000, LOGIN = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i;
export const SEED = { stars: 10_000, activeDays: 30, max: 500, retryDays: 30, perTick: 3, looks: 8 };
/** a profile that says it belongs to somebody under 18 */
export const saysUnder18 = (bio: unknown): boolean => { const t = String(bio || "").toLowerCase();
  return /\b([5-9]|1[0-7])\s*-?\s*(y\/?o|yrs?|years?)\b(?!\s*(of|in|at|experience|exp|as|building|coding|working|with|\+))/.test(t) || /\b(age|aged|i'?m|i am)[: ]+([5-9]|1[0-7])\b(?!\s*(years? (of|in)|%|x|\+|k\b))/.test(t) || /\bunder\s?-?18\b|\bminor\b(?!\s*(in|release|version|contrib))/.test(t) || /\b(high|middle|secondary)[ -]school(er| student)\b|\bteen(age|ager)?\b/.test(t); };
/** a repository with real code: a language, not a fork, not a list of links; and no tools for pirated software on Caldera's own list */
export const isCode = (r: any): boolean => !!r && !r.fork && !r.private && !r.archived && !!r.language && Number(r.size) > 0
  && !/\bawesome\b|\bcurated\b|\b(a|the|collective)\s+(list|collection) of\b|\bcrack(ed)?\b|\bactivat(ion|or)\b|\bpirat/i.test(String(r.name || "").replace(/[-_]/g, " ") + " " + String(r.description || ""));

export function landSeeder(c: { q: Q; S: FrontierStore; opt: OptOuts; log: Pick<LandLog, "gh" | "holdUntil">; on: () => boolean; first: string[]; isMember: (login: string, ghId?: number) => boolean; changed: () => void; now?: () => number; pause?: number }) {
  const { q, S } = c, now = () => (c.now ? c.now() : Date.now()), nap = () => c.pause ? new Promise(r => setTimeout(r, c.pause)) : Promise.resolve();
  q("CREATE TABLE IF NOT EXISTS land_tries (lc TEXT PRIMARY KEY, at INTEGER, why TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS land_meta (k TEXT PRIMARY KEY, v TEXT)").run();
  // organizations may come in now: their names leave the "never try again" list (both are organizations on GitHub, 12-29)
  q("DELETE FROM frontier_skip WHERE lc IN ('tsoding','patak-dev')").run();
  const get = (k: string) => (q("SELECT v FROM land_meta WHERE k=?").get(k) as any)?.v as string | undefined, set = (k: string, v: string) => q("INSERT OR REPLACE INTO land_meta VALUES (?,?)").run(k, v);
  /** how many public cities Caldera keeps on the map (admin.js frontier target <n>); 0: add none */
  const target = () => Math.min(SEED.max, Math.max(0, Number(get("target")) || 0)), setTarget = (n: number) => { set("target", String(Math.min(SEED.max, Math.max(0, Math.floor(n) || 0)))); return target(); };

  // 12-29: the first check called busy organizations quiet; those names get a second look, once
  if (!get("recheck1")) { q("DELETE FROM land_tries WHERE why='quiet'").run(); set("recheck1", "1"); }
  let queue: string[] = [...c.first], pages: { p: string; org: boolean }[] = [], refill = 0;
  const people: string[] = [], orgs: string[] = [];
  /** the next search page: people by followers and projects by stars take turns */
  async function more(): Promise<boolean> {
    if (!pages.length) { if (now() - refill < DAY) return false; refill = now();
      for (let i = 1; i <= 10; i++) pages.push({ org: true, p: `/search/repositories?q=${encodeURIComponent(`stars:>=${SEED.stars} fork:false archived:false`)}&sort=stars&order=desc&per_page=100&page=${i}` }, { org: false, p: `/search/users?q=${encodeURIComponent(`followers:>=${FRONTIER.famous} type:user`)}&sort=followers&order=desc&per_page=100&page=${i}` }); }
    for (const want of [true, false]) { const i = pages.findIndex(p => p.org === want); if (i < 0) continue; const [pg] = pages.splice(i, 1), r = await c.log.gh(pg!.p); await nap();
      if (r.status !== 200) { pages.unshift(pg!); return false; }
      for (const x of r.body?.items || []) { if (want) { if (x.owner?.type === "Organization" && isCode(x) && !orgs.includes(x.owner.login)) orgs.push(x.owner.login); } else people.push(x.login); } }
    while (people.length || orgs.length) { if (orgs.length) queue.push(orgs.shift()!); if (people.length) queue.push(people.shift()!); }
    return queue.length > 0;
  }
  const known = (login: string, id?: number) => c.isMember(login, id) || c.opt.out(login, id) || !!S.get(login) || (id ? !!q("SELECT 1 FROM frontier_lands WHERE gh_id=?").get(id) : false);
  /** the rule for one organization: an own code repository with enough stars (null: GitHub did not answer) */
  async function orgStars(login: string): Promise<boolean | null> { const r = await c.log.gh(`/search/repositories?q=${encodeURIComponent(`org:${login} stars:>=${SEED.stars} fork:false`)}&per_page=20`); return r.status === 200 ? (r.body?.items || []).some(isCode) : r.status === 422 ? false : null; }

  /** one name: "added", the reason it is not a city, or null (GitHub is busy: later) */
  async function consider(login: string): Promise<string | null> {
    if (!LOGIN.test(login)) return "name"; if (known(login)) return "known";   // before the first GitHub request
    const at = now(), t = q("SELECT at FROM land_tries WHERE lc=?").get(login.toLowerCase()) as any; if (t && at - t.at < SEED.retryDays * DAY) return "tried";
    const no = (why: string) => { q("INSERT OR REPLACE INTO land_tries VALUES (?,?,?)").run(login.toLowerCase(), at, why); return why; };
    const u = await c.log.gh(`/users/${encodeURIComponent(login)}`); if (u.status === 404) return no("gone"); if (u.status !== 200 || !u.body?.id) return null;
    const me = u.body, id = Number(me.id), org = me.type === "Organization", name = String(me.login);
    if (known(name, id)) return "known"; if (!org && me.type !== "User") return no("type"); if (saysUnder18(me.bio)) return no("under18");
    if (org) { await nap(); const s = await orgStars(name); if (s === null) return null; if (!s) return no("stars"); } else if (!(Number(me.followers) >= FRONTIER.famous)) return no("followers");
    const l = encodeURIComponent(name), since = at - SEED.activeDays * DAY;
    await nap(); const rs = await c.log.gh(org ? `/orgs/${l}/repos?type=public&sort=pushed&per_page=100` : `/users/${l}/repos?type=owner&sort=pushed&per_page=100`); if (rs.status !== 200 || !Array.isArray(rs.body)) return null;
    const own = rs.body.filter((r: any) => !r.fork && !r.private && !r.archived); if (!own.some(isCode)) return no("nocode");
    // a famous project's last 100 public events can all be stars and forks: there GitHub's own time of the last push counts too
    if (!(org && own.some((r: any) => isCode(r) && Date.parse(r.pushed_at) >= since))) {
      await nap(); const ev = await c.log.gh(org ? `/orgs/${l}/events?per_page=100` : `/users/${l}/events/public?per_page=100`); if (ev.status !== 200) return null;
      if (!landEvents(ev.body, { login: name, gh_id: id, org }, at).some(e => e.kind !== "issue" && e.kind !== "newrepo" && e.ts >= since)) return no("quiet"); }
    if (known(name, id)) return "known";   // taken off or joined while GitHub answered
    S.add({ login: name, gh_id: id, name, repos: Math.max(own.length, org ? Number(me.public_repos) || 0 : 0), adder: "caldera", org,
      city: landRepos(own.map((r: any) => ({ name: r.name, project: "", public: true, language: r.language || "Other", commits: r.size ? 1 : 0, weeks: [], week: 0, today: 0, pushed: r.pushed_at, created: r.created_at, size: r.size, url: r.html_url, description: "" })), name) }, now());
    return "added";
  }
  let busy = false;
  /** once a minute, in build hours: a few new cities until the target is reached */
  async function tick(): Promise<number> {
    let added = 0; if (busy || !c.on() || now() < c.log.holdUntil() || S.live().filter(l => !l.friend).length >= target()) return 0;
    if (buildDay(now()).end < now()) return 0;   // the map stands still for the battle
    busy = true;
    try { for (let looks = 0; looks < SEED.looks && added < SEED.perTick && S.live().filter(l => !l.friend).length < target();) {
        if (!queue.length && !(await more())) break; const login = queue.shift()!, r = await consider(login); if (r === null) { queue.push(login); break; }
        if (r !== "known" && r !== "tried") { looks++; await nap(); } if (r === "added") { added++; console.log(`[frontier] public city @${login}`); } }
    } finally { busy = false; }
    if (added) c.changed(); return added;
  }
  const stats = () => ({ target: target(), waiting: queue.length, left_out: Object.fromEntries((q("SELECT why, COUNT(*) n FROM land_tries GROUP BY why").all() as any[]).map(r => [r.why, r.n])) });
  return { tick, consider, orgStars, target, setTarget, stats, get, set };
}
export type LandSeeder = ReturnType<typeof landSeeder>;
