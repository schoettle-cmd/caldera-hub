/** Member link counter (Studio order cal-growth-ref-counter-v1): which member links bring visitors and sign-ups.
 *  Every member link carries ?ref=<member hash>. Stored: day, member hash, source, event, count. Nothing about the visitor.
 *  No cookie is set (the Privacy Policy lists our cookies: none for analytics). A visit is tied to a sign-up in memory only,
 *  under a key that changes every day and dies with the process, so `signup` means the same day as the visit. An invite also
 *  has the existing cal_inv cookie: a sign-up on a later day counts as `signup_later` (that cookie lives 30 days). */
import crypto from "node:crypto";
import type http from "node:http";
import { funnelDay, looksAutomated } from "./funnel";

export const REF_TAG = "cal-growth-ref-counter-v1";
export const REF_SOURCES = ["challenge", "card", "badge", "invite"] as const;
export type RefSource = typeof REF_SOURCES[number];
const DAY = 86_400_000, KEEP_DAYS = 90, CONFIRM_MS = 10 * 60_000, MAX = 20_000;
const HANDLE = /^[a-z0-9][a-z0-9-]{0,39}$/, REF = /^[0-9a-f]{12}$/;

// link builders live in many modules and know only the handle: the hub sets this once at start
let resolver: (handle: string) => string = () => "";
/** "ref=<hash>" for a member's link, after `sep`; "" when the handle is unknown */
export const refParam = (handle: string, sep = ""): string => { try { const r = resolver(handle); return r ? `${sep}ref=${r}` : ""; } catch { return ""; } };

/** the source and, for links made before the hash, the member's handle */
export function refLink(url: URL): { src: RefSource; handle: string } | null {
  const p = url.pathname, g = (k: string) => url.searchParams.get(k) || "";
  const ok = (src: RefSource, h: string) => ({ src, handle: HANDLE.test(h.toLowerCase()) ? h.toLowerCase() : "" });
  let m = /^\/vs\/([^/]+)\/[^/]+\/?$/.exec(p); if (m) return ok("challenge", m[1]!);
  m = /^\/c\/([^/]+)\/?$/.exec(p); if (m) return g("tp") === "badge" || g("ref") ? ok("badge", m[1]!) : null;
  m = /^\/i\/([^/]+)\/?$/.exec(p); if (m) return ok("invite", m[1]!);
  if (/^\/(auth|join|start|signin|v1|go)(\/|$)/.test(p)) return null;   // our own sign-up steps carry the invite on: not an arrival
  if (g("invite")) return ok("invite", g("invite"));
  m = /^\/@([^/]+)\//.exec(p); if (m && g("from") && g("from") === m[1]) return ok("card", m[1]!);
  return REF.test(g("ref")) ? { src: "card", handle: "" } : null;
}
const prefetch = (req: http.IncomingMessage) => /prefetch|prerender/i.test(String(req.headers["sec-purpose"] || req.headers["purpose"] || ""));
/** a click on our own page is not an arrival (a sandboxed city page sends no same-origin mark, so the referer counts too) */
const ownPage = (req: http.IncomingMessage) => req.headers["sec-fetch-site"] === "same-origin" || /^https:\/\/(www\.)?caldera\.social(\/|$)/i.test(String(req.headers.referer || ""));
/** a page's own follow-up request (style, script, picture, data). A link scanner reads the page and stops. */
export function isFollowUp(req: http.IncomingMessage, p: string): boolean {
  if (prefetch(req) || p === "/favicon.ico" || p === "/robots.txt") return false;
  const dest = String(req.headers["sec-fetch-dest"] || ""), mode = String(req.headers["sec-fetch-mode"] || "");
  if (mode === "navigate" || dest === "document") return false;
  return !!dest || /\.(js|css|png|svg|jpe?g|webp|woff2?|json)$/i.test(p) || p.startsWith("/v1/");
}

export function refCounter(c: { q: (sql: string) => any; ipOf: (req: http.IncomingMessage) => string; idOf: (handle: string) => string | null; memberOf: (req: http.IncomingMessage) => string | null; now?: () => number }) {
  const { q } = c, now = () => (c.now ? c.now() : Date.now());
  q("CREATE TABLE IF NOT EXISTS hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
  q("INSERT OR IGNORE INTO hub_meta VALUES ('ref_salt', ?)").run(crypto.randomBytes(32).toString("hex"));
  const salt = String((q("SELECT v FROM hub_meta WHERE k='ref_salt'").get() as any).v);
  q("CREATE TABLE IF NOT EXISTS ref_counts (day TEXT, ref TEXT, src TEXT, ev TEXT, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ref, src, ev))").run();
  const hash = (id: string) => crypto.createHmac("sha256", salt).update(id).digest("hex").slice(0, 12);
  const refOf = (handle: string) => { const id = c.idOf(String(handle).replace(/^@/, "").toLowerCase()); return id ? hash(id) : ""; };
  resolver = refOf;

  // only hashes of real members count (a made-up ref adds no row); re-read at most once a minute
  let known = new Set<string>(), readAt = -Infinity;
  const isKnown = (r: string) => {
    if (!known.has(r) && now() - readAt > 60_000) { readAt = now(); known = new Set((q("SELECT id FROM profiles WHERE handle IS NOT NULL").all() as any[]).map(x => hash(x.id))); }
    return known.has(r);
  };
  const key = crypto.randomBytes(32);   // never stored: the visitor keys below mean nothing after a restart
  const vid = (req: http.IncomingMessage, day: string) => crypto.createHmac("sha256", key).update(day + "|" + c.ipOf(req) + "|" + String(req.headers["user-agent"] || "")).digest("base64url").slice(0, 22);
  type V = { ref: string; src: RefSource; at: number };
  let today = "", pending = new Map<string, V>(), visited = new Map<string, V>(), pruned = "";
  const roll = () => {
    const d = funnelDay(now());
    if (d !== today) { today = d; pending = new Map(); visited = new Map(); }
    if (pruned !== d) { pruned = d; q("DELETE FROM ref_counts WHERE day < ?").run(funnelDay(now() - KEEP_DAYS * DAY)); }
    return d;
  };
  const add = (day: string, v: { ref: string; src: RefSource }, ev: string) => q("INSERT INTO ref_counts VALUES (?,?,?,?,1) ON CONFLICT(day, ref, src, ev) DO UPDATE SET n=n+1").run(day, v.ref, v.src, ev);

  /** every request: a ref page view waits here until the same browser asks for something the page needs */
  function hit(req: http.IncomingMessage, url: URL) {
    try {
      const p = url.pathname;
      if (pending.size && isFollowUp(req, p)) {
        const day = roll(), k = vid(req, day), v = pending.get(k);
        if (v) { pending.delete(k); if (now() - v.at <= CONFIRM_MS) { if (visited.size >= MAX) visited.delete(visited.keys().next().value!); visited.set(k, v); add(day, v, "visit"); } }
        return;
      }
      if (req.method !== "GET" || !(url.search || /^\/(vs|i)\//.test(p))) return;
      const l = refLink(url); if (!l || prefetch(req) || looksAutomated(req)) return;
      if (ownPage(req)) return;
      const mode = req.headers["sec-fetch-mode"], dest = req.headers["sec-fetch-dest"];
      if ((mode && mode !== "navigate") || (dest && dest !== "document")) return;
      const given = url.searchParams.get("ref") || "", ref = REF.test(given) && isKnown(given) ? given : l.handle ? refOf(l.handle) : "";
      if (!ref) return;
      const day = roll(), k = vid(req, day);
      if (visited.has(k) || pending.has(k) || c.memberOf(req)) return;   // the first link of the day keeps the visit; members are not new visitors
      if (pending.size >= MAX) pending.delete(pending.keys().next().value!);
      pending.set(k, { ref, src: l.src, at: now() });
    } catch { /* counting never breaks a request */ }
  }
  /** a new account was made by this request */
  function signup(req: http.IncomingMessage) {
    try {
      const day = roll(), k = vid(req, day), v = visited.get(k);
      if (v) { visited.delete(k); add(day, v, "signup"); return; }
      const inv = /(?:^|;\s*)cal_inv=([a-z0-9-]+)/.exec(String(req.headers.cookie || ""))?.[1], ref = inv ? refOf(inv) : "";
      if (ref) add(day, { ref, src: "invite" }, "signup_later");
    } catch { /* counting never breaks a sign-up */ }
  }
  const erase = (id: string) => { const r = hash(id); known.delete(r); q("DELETE FROM ref_counts WHERE ref=?").run(r); };

  /** counts only: no hash leaves this function */
  function stats(days = 7) {
    const n = Math.max(1, Math.min(KEEP_DAYS, Math.floor(days) || 7)), zero = () => Object.fromEntries(REF_SOURCES.map(s => [s, 0])) as Record<RefSource, number>;
    const list: any[] = [];
    for (let i = n - 1; i >= 0; i--) {
      const day = funnelDay(now() - i * DAY), o = { day, ref_first_visit: zero(), ref_signup: zero(), invite_signup_later: 0 };
      for (const r of q("SELECT src, ev, SUM(n) n FROM ref_counts WHERE day=? GROUP BY src, ev").all(day) as any[]) {
        if (r.ev === "visit") o.ref_first_visit[r.src as RefSource] = r.n; else if (r.ev === "signup") o.ref_signup[r.src as RefSource] = r.n; else o.invite_signup_later += r.n;
      }
      list.push(o);
    }
    const from = funnelDay(now() - 6 * DAY), sum = (ev: string) => Number((q("SELECT SUM(n) n FROM ref_counts WHERE day>=? AND ev=?").get(from, ev) as any)?.n || 0);
    const signups = sum("signup"), later = sum("signup_later"), active = Number((q("SELECT COUNT(DISTINCT owner) n FROM member_days WHERE day>=?").get(from) as any)?.n || 0);
    return { tag: REF_TAG, days: list, last7: { ref_first_visits: sum("visit"), ref_signups: signups, invite_signups_later: later, active_players: active, viral_factor: active ? Math.round((signups + later) / active * 10_000) / 10_000 : null },
      note: "ref_signup = sign-up on the same day as the visit (no cookie). invite_signup_later = invite cookie, up to 30 days. viral_factor uses both." };
  }
  return { hit, signup, refOf, erase, stats };
}
