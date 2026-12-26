/** Sign-in outcome (cal-growth-auth-outcome-v1): one row per GitHub or Google callback, outcome new | returning | error, and one
 *  no_callback row for a start with no callback in 10 minutes. Kept: time, provider, outcome, a fixed reason word, the member id
 *  (new and returning only). Never an address, a login, a code, an IP or a browser string; the pending state is stored as a hash.
 *  A start's detail (cal-product-robot-tag-v1): "tap" or "nav" only when it comes from one of our own pages AND the same browser
 *  opened a page here in the 60 minutes before; every other start is "direct" (robots that call /auth/* straight away). "tap" = the
 *  browser says a person's action opened it (Sec-Fetch-User), "nav" = it does not say so (Safari). "From our own page" = our Referer
 *  (a redirect through /join/go keeps the Referer of the page with the button), or no Referer at all from a browser that opened one
 *  of our no-referrer pages (/signin and the sign-up gates send none on purpose). A new or returning row carries the detail of its
 *  start, so real people marked "direct" show up; it is empty when the start is not known. It is a tag only: no sign-in is blocked.
 *  Page views are kept in memory for 60 minutes under the funnel's visitor hash, never written down; after a restart the list is
 *  empty, so a person who opened their page before it is "direct" once. */
import type http from "node:http";
import crypto from "node:crypto";
import { looksAutomated } from "./funnel";

export const AUTH_OUTCOME_TAG = "cal-growth-auth-outcome-v1";
export const AUTH_WAIT_MS = 10 * 60_000, AUTH_KEEP_DAYS = 90, VIEW_MS = 60 * 60_000, VIEW_MAX = 50_000;
type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
type Note = { outcome?: "new" | "returning"; member?: string; why?: string; skip?: boolean };

const REASONS: [RegExp, string][] = [[/^cancel/, "cancel"], [/^stale/, "stale"], [/^rate limited/, "rate"], [/needs proof/, "proof"], [/^nocookie$/, "nocookie"], [/^state$/, "state"], [/^token$/, "token"], [/^unverified$/, "unverified"]];
const reason = (s: string) => (REASONS.find(([re]) => re.test(s)) || [null, "other"])[1] as string;

export function authOutcome(o: { q: Q; botUa: RegExp; vid: (req: http.IncomingMessage) => string | null; ownHost: string; now?: () => number }) {
  const q = o.q, now = o.now || (() => Date.now()), notes = new WeakMap<http.IncomingMessage, Note>();
  q("CREATE TABLE IF NOT EXISTS auth_outcomes (ts TEXT, tag TEXT, provider TEXT, outcome TEXT, detail TEXT, member TEXT)").run();
  q("CREATE INDEX IF NOT EXISTS auth_outcomes_ts ON auth_outcomes(ts)").run();
  q("CREATE TABLE IF NOT EXISTS auth_starts (state TEXT PRIMARY KEY, provider TEXT, detail TEXT, at INTEGER)").run();
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
  const log = (provider: string, outcome: string, detail = "", member = "", at = now()) => { q("INSERT INTO auth_outcomes VALUES (?,?,?,?,?,?)").run(new Date(at).toISOString(), AUTH_OUTCOME_TAG, provider, outcome, detail, member); };
  /** what the sign-in code found out about this request; the last word wins, "new" is never lowered to "returning" */
  function note(req: http.IncomingMessage, n: Note) { const p = notes.get(req) || {}; notes.set(req, { ...p, ...n, ...(p.outcome === "new" ? { outcome: "new" as const, member: p.member } : {}) }); }
  /** the funnel steps the GitHub and Google routes already send, read as an outcome */
  function step(req: http.IncomingMessage, s: string, detail = "", owner = "") {
    if (s === "created") note(req, { outcome: "new", member: owner });
    else if (s === "signin") note(req, { outcome: "returning", member: owner });
    else if (s === "fail" || (s === "google_return" && detail !== "ok")) note(req, { why: reason(detail) });
  }
  // visitor hash -> last page view, and last view of a page that sends no Referer; oldest first
  const views = new Map<string, { at: number; quiet: number }>();
  /** remember that this browser opened one of our pages (an HTML answer to a page load) */
  function view(req: http.IncomingMessage, res: http.ServerResponse, p: string) {
    const mode = req.headers["sec-fetch-mode"];
    if (req.method !== "GET" || (mode && mode !== "navigate") || /^\/(auth|v1|assets)\//.test(p)) return;
    const wh = res.writeHead.bind(res) as any;
    (res as any).writeHead = (...a: any[]) => { try {
      const h = a[a.length - 1], get = (k: string) => String((h && typeof h === "object" && h[k]) || res.getHeader(k) || "");
      if (a[0] === 200 && get("content-type").startsWith("text/html")) { const v = o.vid(req);
        if (v) { const t = now(), quiet = get("referrer-policy") === "no-referrer" ? t : views.get(v)?.quiet || 0;
          views.delete(v); views.set(v, { at: t, quiet }); if (views.size > VIEW_MAX) views.delete(views.keys().next().value!); } }
    } catch { /* counting never breaks a request */ } return wh(...a); };
  }
  function startDetail(req: http.IncomingMessage): "tap" | "nav" | "direct" {
    const v = o.vid(req), seen = v ? views.get(v) : undefined, t = now(), ref = String(req.headers.referer || "");
    if (!seen || t - seen.at > VIEW_MS) return "direct";
    let host = ""; try { host = new URL(ref).host.replace(/^www\./, ""); } catch { /* none */ }
    if (ref ? host !== o.ownHost : t - seen.quiet > VIEW_MS) return "direct";
    return req.headers["sec-fetch-user"] === "?1" ? "tap" : "nav";
  }
  /** follow one /auth/<provider>[/callback] request to its answer */
  function watch(req: http.IncomingMessage, res: http.ServerResponse, url: URL, p: string) {
    const m = /^\/auth\/(github|google)(\/callback)?$/.exec(p); if (!m || req.method !== "GET") return;
    const ua = String(req.headers["user-agent"] || ""); if (!ua || o.botUa.test(ua) || looksAutomated(req)) return;
    const provider = m[1];
    if (m[2]) {
      if (!url.searchParams.get("code") && !url.searchParams.get("error")) return;   // a probe, not a provider's callback
      const state = url.searchParams.get("state") || "";
      let began = "";
      if (state) try { began = String((q("SELECT detail FROM auth_starts WHERE state=?").get(hash(state)) as any)?.detail || ""); q("DELETE FROM auth_starts WHERE state=?").run(hash(state)); } catch { /* counting never breaks a request */ }
      res.once("finish", () => { try {
        const n = notes.get(req) || {}; if (n.skip) return;
        if (n.outcome) log(provider, n.outcome, began, n.member || ""); else log(provider, "error", n.why || "other");
      } catch { /* counting never breaks a request */ } });
      return;
    }
    let detail = "direct"; try { detail = startDetail(req); } catch { /* counting never breaks a request */ }
    let to = ""; const wh = res.writeHead.bind(res) as any;
    (res as any).writeHead = (...a: any[]) => { const h = a[a.length - 1]; if (h && typeof h === "object") to = String(h.location || h.Location || ""); return wh(...a); };
    res.once("finish", () => { try {
      const u = new URL(to || String(res.getHeader("location") || "")), state = u.searchParams.get("state");
      if (res.statusCode !== 302 || !state || !/^(github\.com|accounts\.google\.com)$/.test(u.host)) return;
      q("INSERT OR REPLACE INTO auth_starts VALUES (?,?,?,?)").run(hash(state), provider, detail, now());
    } catch { /* not a start (already signed in, not set up) */ } });
  }
  /** starts with no callback in 10 minutes become one no_callback row each; old rows go after 90 days */
  function sweep(): number {
    const t = now(); for (const [k, v] of views) { if (t - v.at <= VIEW_MS) break; views.delete(k); }
    const late = q("SELECT state, provider, detail, at FROM auth_starts WHERE at < ?").all(t - AUTH_WAIT_MS) as any[];
    for (const r of late) { q("DELETE FROM auth_starts WHERE state=?").run(r.state); log(r.provider, "no_callback", r.detail, "", r.at); }
    q("DELETE FROM auth_outcomes WHERE ts < ?").run(new Date(t - AUTH_KEEP_DAYS * 86400_000).toISOString());
    return late.length;
  }
  return { watch, view, startDetail, step, note, sweep, erase: (id: string) => { q("DELETE FROM auth_outcomes WHERE member=?").run(id); } };
}
