/**
 * The post tag (cal-product-public-cities-v1, part A4): utm_source, utm_medium, utm_campaign, utm_content and ref, from the
 * first page through the GitHub sign-in to the claim and the join. Counts for one admin command: admin.js campaign-stats.
 *
 * No cookie is set (the Privacy Policy lists our cookies: none for counting). The tag is kept with the funnel's one-day visitor
 * hash. The hash changes when the network does, so the pending GitHub sign-in (its own one-time state) also carries the tag.
 * A visit counts when the page's own files load: link scanners read the page and stop.
 */
import type http from "node:http";
import { funnelDay } from "./funnel";
import { isFollowUp } from "./refcount";
import { rekeyOld, ID_KEEP_DAYS } from "./rekey";

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
export interface Tag { source: string; medium: string; camp: string; content: string; ref: string }
const DAY = 86_400_000, KEEP_DAYS = 90, CONFIRM_MS = 10 * 60_000, STATE_MS = 30 * 60_000, NIGHT_MS = 2 * 3600_000, MAX = 20_000;
/** a tag value: plain characters, at most 60; anything else is dropped */
export const cleanTag = (v: string | null): string => v && /^[A-Za-z0-9._-]{1,60}$/.test(v) ? v : "";
export function tagOfUrl(url: URL): Tag | null {
  const g = (k: string) => cleanTag(url.searchParams.get(k));
  const t = { source: g("utm_source"), medium: g("utm_medium"), camp: g("utm_campaign"), content: g("utm_content"), ref: g("ref") };
  return t.source || t.medium || t.camp || t.content ? t : null;
}

export function campaigns(c: { q: Q; /** the funnel's visitor hash for a Pacific day (null: a robot) */ vid: (req: http.IncomingMessage, day: string) => string | null; pageVid: (req: http.IncomingMessage, day: string) => string | null;
  /** a signed-in team, test or robot account */ team: (req: http.IncomingMessage, owner?: string | null) => boolean; now?: () => number }) {
  const { q } = c, now = () => (c.now ? c.now() : Date.now());
  q(`CREATE TABLE IF NOT EXISTS campaign_events (day TEXT, vid TEXT, camp TEXT, content TEXT, ev TEXT, source TEXT, medium TEXT, ref TEXT, ts INTEGER, PRIMARY KEY (day, vid, camp, content, ev))`).run();
  let pruned = "";
  const pending = new Map<string, { t: Tag; at: number }>(), states = new Map<string, { t: Tag; at: number }>();
  const cap = (m: Map<string, any>) => { if (m.size >= MAX) m.delete(m.keys().next().value!); };
  const put = (day: string, vid: string, t: Tag, ev: string) => q("INSERT OR IGNORE INTO campaign_events VALUES (?,?,?,?,?,?,?,?,?)").run(day, vid, t.camp, t.content, ev, t.source, t.medium, t.ref, now());
  const roll = () => { const d = funnelDay(now()); if (d !== pruned) { pruned = d; pending.clear();
    q("DELETE FROM campaign_events WHERE day < ?").run(funnelDay(now() - KEEP_DAYS * DAY)); try { rekeyOld(q, "campaign_events", "vid", "day < ?", funnelDay(now() - ID_KEEP_DAYS * DAY)); } catch (e: any) { console.error("campaign rekey", e?.message); } } return d; };

  /** the tag this visitor came with today (a visit just before midnight still counts just after it) */
  function tagOf(req: http.IncomingMessage): Tag | null {
    const kept = (req as any).campTag as Tag | undefined; if (kept) return kept;
    const day = roll(), vid = c.pageVid(req, day); if (!vid) return null;
    const last = (d: string, v: string, since: number) => q("SELECT source, medium, camp, content, ref FROM campaign_events WHERE day=? AND vid=? AND ev IN ('visit','carry') AND ts>=? ORDER BY ts DESC LIMIT 1").get(d, v, since) as Tag | undefined;
    const t = last(day, vid, 0); if (t) return { ...t };
    const y = funnelDay(now() - NIGHT_MS); if (y === day) return null;
    const v2 = c.pageVid(req, y), t2 = v2 ? last(y, v2, now() - NIGHT_MS) : undefined; return t2 ? { ...t2 } : null;
  }
  const settle = (req: http.IncomingMessage, day: string) => { const vid = c.pageVid(req, day), p = vid ? pending.get(vid) : undefined; if (!vid || !p) return; pending.delete(vid); if (now() - p.at <= CONFIRM_MS) put(day, vid, p.t, "visit"); };

  /** every request: a tagged page view waits until the same browser asks for something the page needs */
  function hit(req: http.IncomingMessage, url: URL) {
    try {
      if (pending.size && isFollowUp(req, url.pathname)) { settle(req, roll()); return; }
      if (req.method !== "GET" || !url.search.includes("utm_") || /^\/(v1|assets|u)\//.test(url.pathname)) return;
      const mode = req.headers["sec-fetch-mode"], dest = req.headers["sec-fetch-dest"]; if ((mode && mode !== "navigate") || (dest && dest !== "document")) return;
      const t = tagOfUrl(url); if (!t || c.team(req)) return;
      const day = roll(), vid = c.vid(req, day); if (!vid) return;
      cap(pending); pending.set(vid, { t, at: now() });
    } catch { /* counting never breaks a request */ }
  }
  function note(req: http.IncomingMessage, ev: "claim_start" | "claim" | "join", owner?: string | null) {
    try { const day = roll(); settle(req, day); const t = tagOf(req), vid = c.pageVid(req, day); if (t && vid && !c.team(req, owner)) put(day, vid, t, ev); } catch { /* counting never breaks a request */ }
  }
  /** the "Post my city" button: seen on the screen, or tapped (with the text number); place: own page or right after a claim. One person a day. */
  function post(req: http.IncomingMessage, ev: "post_my_city_seen" | "post_my_city_tap", place: string, text: string, owner: string) {
    try { const day = roll(), vid = c.pageVid(req, day); if (vid && !c.team(req, owner)) put(day, vid, { source: "public-cities", medium: place, camp: "post-my-city", content: text, ref: "" }, ev); } catch { /* counting never breaks a request */ }
  }
  /** the GitHub sign-in starts: its one-time state carries the tag */
  function started(req: http.IncomingMessage, state: string) { try { settle(req, roll()); const t = tagOf(req); if (t && state) { cap(states); states.set(state, { t, at: now() }); } } catch { /* best effort */ } }
  /** back from GitHub, maybe on another network */
  function returned(req: http.IncomingMessage, state: string) {
    try { const s = states.get(state); if (!s) return; states.delete(state); if (now() - s.at > STATE_MS) return; (req as any).campTag = s.t;
      const day = roll(), vid = c.pageVid(req, day); if (vid) put(day, vid, s.t, "carry"); } catch { /* best effort */ }
  }
  /** counts only, per campaign and content */
  function stats(days = 28) {
    const n = Math.max(1, Math.min(KEEP_DAYS, Math.floor(days) || 28)), from = funnelDay(now() - (n - 1) * DAY), by = new Map<string, any>();
    for (const r of q("SELECT camp, content, source, medium, ev, COUNT(*) n FROM campaign_events WHERE day>=? AND ev NOT IN ('carry','post_my_city_seen','post_my_city_tap') GROUP BY 1,2,3,4,5").all(from) as any[]) {
      const k = JSON.stringify([r.camp, r.content, r.source, r.medium]), o = by.get(k) || { campaign: r.camp, content: r.content, source: r.source, medium: r.medium, visits: 0, claim_starts: 0, claims: 0, joins: 0 };
      if (r.ev === "visit") o.visits += r.n; else if (r.ev === "claim_start") o.claim_starts += r.n; else if (r.ev === "claim") o.claims += r.n; else if (r.ev === "join") o.joins += r.n; by.set(k, o);
    }
    const post: Record<string, number> = { seen: 0, taps: 0 };
    for (const r of q("SELECT ev, medium, content, COUNT(*) n FROM campaign_events WHERE day>=? AND ev LIKE 'post_my_city_%' GROUP BY 1,2,3").all(from) as any[]) { const s = r.ev === "post_my_city_seen"; post[s ? "seen" : "taps"]! += r.n; const k = s ? `seen_${r.medium}` : `taps_${r.medium}_text${r.content}`; post[k] = (post[k] || 0) + r.n; }
    return { from, days: n, people_only: true, post_my_city: post, note: "one person a day per row; a visit needs the page's files; team, test accounts and robots left out", campaigns: [...by.values()].sort((a, b) => b.joins - a.joins || b.claims - a.claims || b.visits - a.visits) };
  }
  return { hit, note, post, started, returned, tagOf, stats };
}
