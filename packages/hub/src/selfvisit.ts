/**
 * A robot that follows the links between our own sites (MasterBuilder 2026-12-31: 401 addresses in three hours, one home-page
 * hit each, no cookie, one of our other sites as the source). Such a home hit is stored as crawl_self, not as a view and not as a view of
 * the home-page test; the page served is the same. Same rule as Inbox Hero's lib/selfvisit.js.
 */
import type http from "node:http";
import crypto from "node:crypto";
import { LIST, ensureCountExcluded } from "./countexclude";
import { funnelDay } from "./funnel";

const SITES = new Set(["humanarchitecture.ai", "iconsai.com", "useorpheus.com", "ohhai.co", "everysignal.com", "joininboxhero.com"]);
/** the steps a home-page hit stores by itself */
export const HOME_STEPS = ["view", "view_filtered", "cal_home_battle_v1_view"];

/** the one of our other sites this Referer names, or null (caldera.social itself is not one of them) */
export function sisterSite(referer: unknown): string | null {
  try { const h = new URL(String(referer || "")).hostname.replace(/^www\./, ""); return SITES.has(h) ? h : null; } catch { return null; }
}
/** the source site when this request is a self visit: no cookie, and one of our other sites as the Referer */
export const selfVisit = (req: http.IncomingMessage): string | null => req.headers.cookie ? null : sisterSite(req.headers.referer);

const LINE = /^(\S+) .*?\[([^\]]+)\] "(\S+) (\S+)[^"]*" (\d+) .*?"([^"]*)" "([^"]*)"\s*$/;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function logTime(s: string): number {
  const m = /^(\d\d)\/(\w{3})\/(\d{4}):(\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$/.exec(s), mo = m ? MON.indexOf(m[2]!) + 1 : 0;
  return m && mo ? Date.parse(`${m[3]}-${String(mo).padStart(2, "0")}-${m[1]}T${m[4]}${m[5]}:${m[6]}`) : NaN;
}

/** The visits stored before this rule existed: read the web server's log lines, find each visitor whose only request that day was a
 *  home hit from one of our other sites, and leave it out of the counts (flow_excluded, why = LIST). No row is deleted. A visitor
 *  with any other request or any other step stays counted. Without `write` it only counts. Returns counts, never an address. */
export function excludeSelfVisits(q: (sql: string) => any, lines: Iterable<string>, vidFor: (day: string, ip: string, ua: string) => string, write = false) {
  ensureCountExcluded(q);
  const seen = new Map<string, { day: string; ip: string; ua: string; n: number; self: boolean }>();
  for (const l of lines) {
    const m = LINE.exec(l); if (!m) continue;
    const t = logTime(m[2]!); if (!Number.isFinite(t)) continue;
    const day = funnelDay(t), ip = m[1]!, ua = m[7]!, k = day + "|" + ip + "|" + ua, path = m[4]!.split("?")[0];
    const v = seen.get(k) || { day, ip, ua, n: 0, self: false };
    v.n++; v.self = m[3] === "GET" && (path === "/" || path === "/index.html") && !!sisterSite(m[6]);
    seen.set(k, v);
  }
  const r = { hits: 0, visitors: 0, views: 0, testViews: 0, kept: 0, written: 0 }, todo: { day: string; vid: string }[] = [];
  for (const v of seen.values()) {
    if (!v.self || v.n !== 1) continue;
    r.hits++;
    const vid = vidFor(v.day, v.ip, v.ua), steps = (q("SELECT step FROM funnel_events WHERE day=? AND vid=?").all(v.day, vid) as any[]).map(x => String(x.step));
    if (!steps.length || q("SELECT 1 FROM flow_excluded WHERE day=? AND vid=? AND why=?").get(v.day, vid, LIST)) continue;
    if (steps.some(s => !HOME_STEPS.includes(s))) { r.kept++; continue; }
    r.visitors++; if (steps.includes("view")) r.views++; if (steps.includes("cal_home_battle_v1_view")) r.testViews++;
    todo.push({ day: v.day, vid });
  }
  if (!write) return r;
  q("BEGIN IMMEDIATE").run();
  try {
    for (const { day, vid } of todo) {
      // visitor ids are re-keyed after 14 days (rekey.ts), which would bring the visit back: give it its final id now (as countexclude.ts)
      const id = "r" + crypto.randomBytes(8).toString("hex").slice(0, 15);
      q("INSERT OR REPLACE INTO flow_excluded VALUES (?,?,?)").run(day, vid, LIST);
      q("INSERT OR REPLACE INTO flow_excluded VALUES (?,?,?)").run(day, id, LIST);
      q("UPDATE funnel_events SET vid=? WHERE day=? AND vid=?").run(id, day, vid); r.written++;
    }
    q("COMMIT").run();
  } catch (e) { try { q("ROLLBACK").run(); } catch { /* none open */ } throw e; }
  return r;
}
