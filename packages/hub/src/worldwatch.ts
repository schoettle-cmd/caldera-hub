/**
 * How long people watch /world (tag cal-day-night-v1, Studio order cal-product-day-night-clock-v1 part 1).
 * One page view sends at most one "view", one "watch20" and one "watch60" to POST /v1/gate/ev as "world_v<version>:<event>".
 * Time counts only while the tab is visible: 20 s and 60 s in total. "view" is sent when the tab is visible for the first time, so
 * a tab that never showed (background tab, prerender) is no view.
 * The time-lapse (from version 2): filmstart (it started by itself), filmskip, filmdone (it played by itself to the end),
 * replaybuild and replaynight (a tap on a button; each tap counts). The page sends them through window.CALDERA_WEV.
 * Why the time-lapse did not play by itself (cal-product-film-start-v1), at most one of these per page view: filmweak (under 4
 * cores or 4 GB), filmseen (it already played in this half of the day), filmnodata (no clock or no film to play), filmreduced
 * (reduced motion: still frames instead, so filmstart counts too), filmslow (it started, then stopped on slow frames).
 * The daily paper (cal-product-daily-paper-v1): paperview (half of the block in view for 1 s), paperl1 to paperl3 (a tap on the link
 * of a line), papermore (the phone strip opened), paperretry (Try again).
 * Stored: a number per Pacific day, version and event. No cookie, no visitor id, no address. Robots have their own number (watchrobot.ts).
 */
import http from "node:http";
import { BOT_UA, funnelDay } from "./funnel";
import { robotRule, watchRobot } from "./watchrobot";

/** 1 = before the new show (12-29), 2 = the Pacific clock and its time-lapse */
export const WATCH_V = 2;
const VERSIONS = [1, 2], EVS = ["view", "watch20", "watch60", "filmstart", "filmskip", "filmdone", "replaybuild", "replaynight",
  "filmweak", "filmseen", "filmnodata", "filmreduced", "filmslow",
  "paperview", "paperl1", "paperl2", "paperl3", "papermore", "paperretry"] as const;
/** one address and browser can add at most this many of one event a day, so a loop can't fill the counts (kept in memory only) */
const CAP = 100;

export function worldWatch(c: { q: (sql: string) => any; ipOf: (req: http.IncomingMessage) => string; now?: () => number }) {
  c.q("CREATE TABLE IF NOT EXISTS world_watch (day TEXT, v INTEGER, ev TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, v, ev))").run();
  c.q("CREATE TABLE IF NOT EXISTS world_watch_robots (day TEXT, v INTEGER, ev TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, v, ev))").run();
  const now = () => (c.now ? c.now() : Date.now()), rule = robotRule(c.q, now); let capDay = "", seen = new Map<string, number>();
  /** true: this was a /world event (counted or left out on purpose) */
  function take(req: http.IncomingMessage, body: string): boolean {
    const m = /^world_v(\d):([a-z0-9]{1,12})$/.exec(body.trim()); if (!m) return false;
    const v = +m[1]!, ev = m[2]!, ua = String(req.headers["user-agent"] || ""), site = req.headers["sec-fetch-site"];
    if (!VERSIONS.includes(v) || !(EVS as readonly string[]).includes(ev) || !ua || BOT_UA.test(ua) || (site && site !== "same-origin")) return true;
    try {
      const day = funnelDay(now()); if (day !== capDay) { capDay = day; seen = new Map(); }
      const robot = watchRobot(req), k = (robot ? "r|" : "") + c.ipOf(req) + "|" + ua + "|" + v + ev, n = (seen.get(k) || 0) + 1; if (n > CAP || (n === 1 && seen.size >= 50_000)) return true; seen.set(k, n);
      c.q("INSERT INTO " + (robot ? "world_watch_robots" : "world_watch") + " VALUES (?,?,?,1) ON CONFLICT(day, v, ev) DO UPDATE SET n=n+1").run(day, v, ev);
    } catch { /* counting never breaks a page */ }
    return true;
  }
  /** per Pacific day and version, newest first. robots: the events of robots, not in the other numbers (null on a day before the rule) */
  function report(days = 14) {
    const by = new Map<string, any>(), from = funnelDay(now() - (days - 1) * 86_400_000);
    for (const r of c.q("SELECT day, v, ev, n, 0 robot FROM world_watch WHERE day>=? UNION ALL SELECT day, v, ev, n, 1 FROM world_watch_robots WHERE day>=? ORDER BY day DESC, v DESC").all(from, from) as any[]) {
      const k = r.day + "|" + r.v, robotRule = rule(r.day), o = by.get(k) || { day: r.day, v: r.v, robotRule, robots: robotRule === "before" ? null : { view: 0, watch20: 0, watch60: 0 }, ...Object.fromEntries(EVS.map(e => [e, 0])) };
      if (r.robot) (o.robots ||= { view: 0, watch20: 0, watch60: 0 })[r.ev] = r.n; else o[r.ev] = r.n; by.set(k, o); }
    const pct = (a: number, b: number) => b ? Math.round(1000 * a / b) / 10 : null;
    return [...by.values()].map(o => ({ ...o, watch20Pct: pct(o.watch20, o.view), watch60Pct: pct(o.watch60, o.view) }));
  }
  return { take, report };
}

/** the page's part. A step longer than 3 s is a sleeping computer, not a person who watches: it adds 3 s at most. */
export const WATCH_JS = `(function(){var d=document,sum=0,last=0,iv,sent={};
function ev(e,many){if(sent[e]&&!many)return;sent[e]=1;try{fetch('/v1/gate/ev',{method:'POST',headers:{'content-type':'text/plain'},body:'world_v${WATCH_V}:'+e,keepalive:true}).catch(function(){})}catch(x){}}
window.CALDERA_WEV=ev;
function step(){var n=performance.now();if(last)sum+=Math.min(n-last,3000);last=d.visibilityState==='visible'?n:0;if(last)ev('view');if(sum>=20000)ev('watch20');if(sum>=60000){ev('watch60');clearInterval(iv);d.removeEventListener('visibilitychange',step)}}
iv=setInterval(step,1000);d.addEventListener('visibilitychange',step);step()})();`;
