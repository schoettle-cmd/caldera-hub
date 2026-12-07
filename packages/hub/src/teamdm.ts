/**
 * Team hello message (engine action ret-caldera-team-hello-dm; Mike yes 12-06 via MB). Members quiet for 7+ days after
 * their first day get ONE in-app message from the "Caldera team" account (handle caldera, a hub account, never the
 * founder's), naming one real neighbour on the world map who was active this week (a post, an agent post, a meetup or
 * public commits), with one link to that neighbour's city. No email and no 48 h unread ping for this sender
 * (messages.ts noMail). Nothing is sent when no neighbour was active. Every Signal: ngl (only real activity, no
 * made-up messages or counts), co-star / lapse (a friend's real activity is the return reason).
 * Events: ret_cal_team_dm_sent, ret_cal_team_dm_open (the member opens the team conversation), ret_cal_team_dm_visit
 * (a tap on the link, ?src=teamdm).
 */
export const TEAM_HANDLE = "caldera";
export const TEAM_NAME = "Caldera team";
const DAY = 86_400_000;

type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
export interface Activity { handle: string; kind: "post" | "agent" | "meetup" | "commits"; text?: string; commits?: number; repo?: string }

/** the nearest active neighbour in the world order (closest place first, the earlier one on a tie); null when none within reach */
export function nearestActive(order: string[], me: string, active: Map<string, Activity>, reach = 12): Activity | null {
  const i = order.indexOf(me); if (i < 0) return null;
  for (let d = 1; d <= reach; d++) for (const j of [i - d, i + d]) { const h = order[j]; if (h && h !== me && active.has(h)) return active.get(h)!; }
  return null;
}

const clip = (s: string, n: number) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };
/** the message words (plain text; links become links in Messages) */
export function teamText(o: { name?: string | null; nb: Activity; hub: string }): string {
  const first = String(o.name || "").trim().split(/\s+/)[0] || "", nb = o.nb, at = "@" + nb.handle;
  const what = nb.kind === "commits"
    ? `${at} lives next to you on the Caldera map and pushed ${nb.commits === 1 ? "1 commit" : `${nb.commits} commits`}${nb.repo ? ` to ${nb.repo}` : ""} this week.`
    : nb.kind === "meetup" ? `${at} lives next to you on the Caldera map and posted a meetup this week: "${clip(nb.text || "", 90)}"`
    : `${at} lives next to you on the Caldera map and posted this week: "${clip(nb.text || "", 90)}"`;
  return `${first ? `Hi ${first},` : "Hi,"}\n\n${what}\n\nSee their city: ${o.hub}/@${nb.handle}/city.html?src=teamdm\n\nCaldera team`;
}

export interface TeamCtx {
  q: Q; hub: string;
  order: () => string[];
  /** members who were active this week, by handle */
  active: () => Map<string, Activity>;
  profile: (id: string) => any;
  send: (from: string, to: string, text: string) => boolean;
  count: (owner: string, step: string, detail: string) => void;
  newTeam: () => { id: string; boxPublic: string; manifest: string; sealedKey: string };
  founderId: () => string | null;
  now?: () => number;
}

export function teamModule(c: TeamCtx) {
  const q = c.q;
  q(`CREATE TABLE IF NOT EXISTS team_dm (owner TEXT PRIMARY KEY, nb TEXT, kind TEXT, ts TEXT, opened TEXT)`).run();
  /** the team account's profile id (made once; handle "caldera" is reserved, so nobody else can take it) */
  function teamId(): string {
    const m = q("SELECT v FROM hub_meta WHERE k='team_id'").get() as any;
    if (m?.v && q("SELECT 1 FROM profiles WHERE id=?").get(m.v)) return m.v;
    const t = c.newTeam(), ts = new Date().toISOString();
    q(`INSERT INTO profiles (id, handle, box_key, name, headline, manifest, updated, created) VALUES (?,?,?,?,?,?,?,?)`)
      .run(t.id, TEAM_HANDLE, t.boxPublic, TEAM_NAME, "Notes from the people who run Caldera", t.manifest, ts, ts);
    q("INSERT OR REPLACE INTO hub_meta VALUES ('team_id', ?)").run(t.id);
    q("INSERT OR REPLACE INTO hub_meta VALUES ('team_key', ?)").run(t.sealedKey);
    return t.id;
  }
  let tid: string | null = null;
  const id = () => (tid ||= teamId());
  /** quiet members: joined 8-60 days ago, no active day after their first day, never messaged by the team */
  function quiet(nowMs: number): any[] {
    const lo = new Date(nowMs - 60 * DAY).toISOString(), hi = new Date(nowMs - 8 * DAY).toISOString(), f = c.founderId(), me = id();
    return (q(`SELECT p.id, p.handle, p.name, p.created FROM profiles p WHERE p.created >= ? AND p.created <= ? AND p.handle IS NOT NULL
      AND p.id <> ? AND NOT EXISTS (SELECT 1 FROM team_dm t WHERE t.owner=p.id)`).all(lo, hi, me) as any[])
      .filter(p => p.id !== f && !q("SELECT 1 FROM member_days WHERE owner=? AND day > ?").get(p.id, String(p.created).slice(0, 10)));
  }
  /** one pass: at most `max` messages; returns how many were sent */
  function run(max = 40): number {
    const nowMs = c.now ? c.now() : Date.now(), rows = quiet(nowMs); if (!rows.length) return 0;
    const order = c.order(), act = c.active(); let n = 0; const from = id();
    for (const p of rows) {
      if (n >= max) break;
      const nb = nearestActive(order, p.handle, act); if (!nb) continue;   // no real neighbour active: nothing to say
      if (!c.send(from, p.id, teamText({ name: p.name, nb, hub: c.hub }))) continue;
      q("INSERT OR IGNORE INTO team_dm VALUES (?,?,?,?,NULL)").run(p.id, nb.handle, nb.kind, new Date(nowMs).toISOString());
      c.count(p.id, "ret_cal_team_dm_sent", nb.kind); n++;
    }
    return n;
  }
  /** the member opened the team conversation: counted once */
  function opened(member: string): void {
    const r = q("UPDATE team_dm SET opened=? WHERE owner=? AND opened IS NULL").run(new Date().toISOString(), member);
    if (r?.changes) c.count(member, "ret_cal_team_dm_open", "");
  }
  return { id, run, opened, isTeam: (x: string) => !!x && x === id() };
}
