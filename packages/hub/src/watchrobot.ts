/**
 * Robots in the watch counts of /world and /street (cal-product-watch-robots-v1). Both counters first drop what they always dropped
 * (robot names, other sites, our own accounts). Of the rest, an event from a script dressed up as a browser goes to a robot number of
 * its own, never to the people number. Counts only: no address and no browser name is stored.
 */
import type http from "node:http";
import { funnelDay, looksAutomated } from "./funnel";

/** Chrome updates itself: a Chrome below this version is a script with an old browser name (01-01: every /world event from Chrome 99) */
export const OLD_CHROME = 120;
export function watchRobot(req: http.IncomingMessage): boolean {
  if (looksAutomated(req)) return true;
  const ch = /Chrome\/(\d+)/.exec(String(req.headers["user-agent"] || "")); return !!ch && +ch[1]! < OLD_CHROME;
}

/** Which rule a day's numbers were counted with: "before" (robots are in the people number), "mixed" (the release day), "after".
 *  The first start with this code is stored once, so it survives restarts. */
export function robotRule(q: (sql: string) => any, now: () => number): (day: string) => "before" | "mixed" | "after" {
  q("CREATE TABLE IF NOT EXISTS hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
  q("INSERT OR IGNORE INTO hub_meta VALUES ('watch_robots_since', ?)").run(funnelDay(now()));
  const since = String((q("SELECT v FROM hub_meta WHERE k='watch_robots_since'").get() as any)?.v || "");
  return day => day < since ? "before" : day === since ? "mixed" : "after";
}
