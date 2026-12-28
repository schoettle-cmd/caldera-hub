/**
 * Accounts left out of the member and sign-up counts (cal-product-signup-browser-limit-v1). The account keeps working and
 * stays public; only the numbers skip it. One list, count_excluded: the hub's reports read it, and so do the counting
 * scripts outside the hub. A new case is one row, added with `admin.js count-exclude add` (never a handle or an address in git).
 * The sign-up visit of such an account is marked in flow_excluded with why = LIST, which hides it from the funnel too.
 */
import crypto from "node:crypto";
import { funnelDay } from "./funnel";

type Q = (sql: string) => any;
export const LIST = "count list";
/** SQL: this profile id is counted */
export const counted = (col: string) => `${col} NOT IN (SELECT profile_id FROM count_excluded)`;
/** SQL: this funnel_events row (alias e) is counted */
export const countedVisit = `NOT EXISTS (SELECT 1 FROM flow_excluded x WHERE x.day=e.day AND x.vid=e.vid AND x.why='${LIST}')`;

export function ensureCountExcluded(q: Q) {
  q("CREATE TABLE IF NOT EXISTS count_excluded (profile_id TEXT PRIMARY KEY, why TEXT NOT NULL, ts TEXT NOT NULL)").run();
  q("CREATE TABLE IF NOT EXISTS flow_excluded (day TEXT, vid TEXT, why TEXT, PRIMARY KEY (day, vid))").run();
}

/** Put the accounts made at these times (ISO, to the second) on the list. Each time must match exactly one account, or
 *  nothing is written. Returns counts only. */
export function excludeCreatedAt(q: Q, times: string[], why: string, isOurs: (id: string) => boolean = () => false) {
  ensureCountExcluded(q);
  const found = times.map(t => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(t) ? q("SELECT id, created FROM profiles WHERE substr(created,1,19)=?").all(t) as any[] : []);
  const bad = times.filter((_, i) => found[i]!.length !== 1);
  if (!times.length || bad.length) return { error: "each time must match one account; nothing was changed", unmatched: bad };
  let added = 0, visits = 0, ours = 0;
  q("BEGIN IMMEDIATE").run();
  try {
    for (const [p] of found) {
      if (isOurs(p.id)) ours++;
      added += Number(q("INSERT OR IGNORE INTO count_excluded VALUES (?,?,?)").run(p.id, why.slice(0, 80), new Date().toISOString()).changes);
      // the visit that made it: the one "created" step within 10 s of the account (none or several: the visit stays counted)
      const day = funnelDay(Date.parse(p.created)), at = Date.parse(p.created), near = (x: any) => Math.abs(Date.parse(x.ts) - at) <= 10_000;
      const v = [...new Set((q("SELECT vid, ts FROM flow_events WHERE day=? AND ev='created'").all(day) as any[]).filter(near).map(x => x.vid as string))];
      if (v.length !== 1) continue;
      visits++;
      q("INSERT OR REPLACE INTO flow_excluded VALUES (?,?,?)").run(day, v[0], LIST);
      // funnel visitor ids are re-keyed after 14 days (rekey.ts), which would bring the visit back: give it its final id now
      const id = "r" + crypto.randomBytes(8).toString("hex").slice(0, 15);
      if (Number(q("UPDATE funnel_events SET vid=? WHERE day=? AND vid=?").run(id, day, v[0]).changes)) q("INSERT OR REPLACE INTO flow_excluded VALUES (?,?,?)").run(day, id, LIST);
    }
    q("COMMIT").run();
  } catch (e) { try { q("ROLLBACK").run(); } catch { /* none open */ } throw e; }
  return { matched: found.length, added, visits, ours, listed: Number((q("SELECT COUNT(*) n FROM count_excluded").get() as any).n) };
}
