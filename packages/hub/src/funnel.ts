/**
 * The sign-up funnel, step by step, so we can see where people drop: viewed the homepage (or a /gh preview) -> clicked
 * "Sign up with GitHub" -> came back from GitHub -> account created (or signed in) -> landed on their city -> and, from
 * the account records, whether we have their email and whether they turned on the daily summary. "click-ext": reached the
 * GitHub sign-up URL without coming from one of our pages (another site, an email, a bookmark or a script). "gh-return": went to
 * GitHub, came back to us without finishing, and took the email sign-up we offered instead (site.js).
 *
 * No cookie and nothing personal: a visitor is a one-day hash of IP + browser (like page views), so the same person is
 * counted once per step per day. Bots and crawlers aren't counted.
 */
import type http from "node:http";
import crypto from "node:crypto";
import { rekeyOld, ID_KEEP_DAYS } from "./rekey";
import { counted, countedVisit, ensureCountExcluded } from "./countexclude";
import { selfVisit } from "./selfvisit";

export const STEPS = ["first_post", "agent_invite_made", "agent_invite_opened", "join_started", "agent_ask_shown", "google-signin", "door-google", "jd-a", "jd-b", "door-email", "door-code", "door-obsidian", "door-designer", "door-business", "form-submit", "confirm-open", "view", "preview", "view_filtered", "preview_filtered", "crawl_self", "gate", "click", "back", "created", "signin", "fail", "landed", "email-start", "email-sent", "email-created", "gh-return", "click-ext", "career", "career-shared", "home-a", "home-b", "h2-a", "h2-b", "h2-c", "h2-d", "h2-e", "h2-f", "h2-g", "h2-h", "h2-i", "h2-j", "save-a", "save-b", "ghe-open", "ghe-sent", "cg-a", "cg-b", "cg-email", "pb-a", "pb-b", "pb-a-h", "pb-b-h", "cg-a-h", "cg-b-h", "auth_start", "auth_code_sent", "auth_ok", "auth_fail", "typed-form", "typed-sent", "typed-bot", "connect_source_card_shown", "connect_source_card_click", "door-nocookie", "google_start", "google_return", "suggest_shown", "suggest_connect", "badge_shown", "badge_click", "card_shown", "card_click", "card_dismiss", "since_strip_shown", "since_strip_click", "share_city_click", "share_menu_tap", "invited_signup", "join_preview_shown", "join_preview_click", "profile3_shown", "profile3_saved", "profile3_skip", "city_optin_saved", "city_landing", "intro_ask", "intro_seen", "intro_reply", "intro_dismiss", "badge_copy", "badge_visit", "a2hs_shown", "a2hs_accept", "a2hs_added", "a2hs_dismiss", "a2hs_ios_steps", "homescreen_open", "cal_sample_city_view", "cal_sample_city_tap", "cal_sample_city_created", "cal_invite_land_view", "cal_invite_join_click", "cal_invite_signup", "colleague_invite_copy", "colleague_card_shown", "colleague_join", "public_profile_on", "public_profile_view", "public_profile_join_click", "join_from_profile", "ret_push_optin_view", "ret_push_optin", "ret_push_sent", "ret_push_open", "gh_prefill_view", "gh_prefill_saved", "cal_gh_btn_view", "cal_gh_btn_tap", "cal_gh_btn_created", "meetup_view", "meetup_post", "meetup_join", "ret_upgrade_pending", "ret_upgrade_claim", "ret_return_with_pending", "cal_bld_share", "cal_bld_land", "cal_bld_join", "ret_cal_team_dm_sent", "ret_cal_team_dm_open", "ret_cal_team_dm_visit", "ret_cal_unread_ping", "ret_cal_unread_ping_open", "ret_push_page", "ret_push_blocked", "ret_push_unsupported", "follow_click", "follow_strip_view", "follow_strip_click", "session_return", "sayhi_open", "sayhi_sent", "sayhi_reply_7d", "fe_cal_tag_add", "fe_cal_tag_filter", "ret_cal_obsidian_week_view", "ret_cal_push_optin", "ret_cal_push_sent", "ret_cal_push_open", "ret_cal_push_ask_view", "fe_cal_plugin_readme", "ret_cal_obsidian_reconnect", "ret_cal_obsidian_reconnect_open", "ret_cal_friend_suggest_view", "ret_cal_friend_suggest_add", "fe_cal_hello_mail_sent", "fe_cal_hello_mail_click", "ret_cal_kudos_mail_sent", "ret_cal_kudos_mail_open", "ret_cal_summary_reply_click", "agent_battle_assign", "agent_battle_move", "agent_battle_record_view", "agent_battle_record_share", "cal_email_notif_v1", "cal_home_battle_v1_view", "cal_home_battle_v1_play", "cal_home_battle_v1_cta", "cal_home_battle_v1_signup", "home_battle_end_shown", "home_battle_end_click", "home_battle_end_signup"] as const;
/** Crawlers, link previewers and scripts: never counted in the funnel or page views. Real browsers never match.
 *  Many crawlers ignore robots.txt and follow sign-up links (Meta's AI agents, GoogleOther, BigBug): named here. */
export const BOT_UA = /^\\x22|^"|iPhone OS 13_2_3 like|bot|crawl|spider|slurp|preview|fetch|curl|wget|python|node|headless|monitor|lighthouse|facebookexternalhit|facebookcatalog|embedly|discord|slack|telegram|whatsapp|externalagent|webindexer|googleother|google-inspectiontool|google-extended|bigbug|wrendex|scrapy|httpx|axios|okhttp|go-http|java\/|libwww|ia_archiver|barkrowler|dataprovider|petalsearch|yisou|sogou|seznam|ahrefs|semrush|mj12|bytespider|claude-user|claude-searchbot|anthropic-ai|perplexity|ccbot|cohere|diffbot|timpi|imagesift|omgili|youbot|qwant|yandex|baidu|meta-/i;
/** A browser that claims to be modern Chrome or Firefox always sends Sec-Fetch-Mode on a navigation; a request that
 *  claims to be one and doesn't is a script dressed up as a browser. Fetches that aren't navigations (prefetch, no-cors)
 *  aren't clicks either. Safari and older browsers without these headers still count. */
export function looksAutomated(req: http.IncomingMessage): boolean {
  const ua = String(req.headers["user-agent"] || ""); if (!ua || BOT_UA.test(ua)) return true;
  const mode = req.headers["sec-fetch-mode"];
  // a no-cors POST is our own event beacon from a sandboxed page (badge copy box, Share my building, follow strip):
  // sandboxed pages have an opaque origin, so their fetch/sendBeacon goes out as no-cors. No-cors GETs (images, prefetch) stay out.
  if (mode && mode !== "navigate" && mode !== "cors" && mode !== "same-origin" && !(mode === "no-cors" && req.method === "POST")) return true;
  if (!mode) {
    const ch = /Chrome\/(\d+)/.exec(ua), ff = /Firefox\/(\d+)/.exec(ua);
    if ((ch && +ch[1] >= 90 && !/Edge\/|OPR\/|SamsungBrowser|Electron/.test(ua)) || (ff && +ff[1] >= 95)) return true;
    // Safari sends Sec-Fetch-Mode since 16.4: a "Safari 17+" without it is a crawler wearing Safari's agent (seen 11-02:
    // cloud ranges opening every member's Message button through /auth/github)
    const sf = !ch && /Safari\//.test(ua) ? /Version\/(\d+)/.exec(ua) : null;
    if (sf && +sf[1] >= 17) return true;
  }
  return false;
}
export type Step = typeof STEPS[number];
const DAY = 86_400_000;
/** the funnel day: Los Angeles calendar day */
export const funnelDay = (t = Date.now()) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

/** the UTC instant a Los Angeles day starts (handles daylight saving) */
export function laMidnight(day: string): string {
  for (const off of [7, 8]) { const t = Date.parse(`${day}T00:00:00Z`) + off * 3600_000; if (funnelDay(t) === day && funnelDay(t - 1) !== day) return new Date(t).toISOString(); }
  return new Date(Date.parse(`${day}T08:00:00Z`)).toISOString();
}

export function funnel(c: { q: (sql: string) => any; ipOf: (req: http.IncomingMessage) => string; botUa: RegExp }) {
  const { q } = c;
  ensureCountExcluded(q);
  // a salt that survives restarts, so the same visitor is one visitor all day
  q("CREATE TABLE IF NOT EXISTS hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
  q("INSERT OR IGNORE INTO hub_meta VALUES ('funnel_salt', ?)").run(crypto.randomBytes(16).toString("hex"));
  const salt = String((q("SELECT v FROM hub_meta WHERE k='funnel_salt'").get() as any)?.v || "");
  q(`CREATE TABLE IF NOT EXISTS funnel_events (day TEXT, vid TEXT, step TEXT, detail TEXT, ts TEXT, PRIMARY KEY (day, vid, step))`).run();
  q(`CREATE INDEX IF NOT EXISTS funnel_day ON funnel_events(day, step)`).run();
  // which members we saw on which day (signed in on the site, on their own page, or their Obsidian plugin talking to us):
  // "did yesterday's sign-ups come back today?"
  q(`CREATE TABLE IF NOT EXISTS member_days (owner TEXT, day TEXT, via TEXT, PRIMARY KEY (owner, day))`).run();
  // retention (Privacy Policy): sign-up steps 90 days (visitor ids re-keyed after 14), active days 12 months; checked at start and about daily after
  const FUNNEL_KEEP_DAYS = 90, ACTIVE_KEEP_DAYS = 365;
  let pruned = 0;
  function prune(t = Date.now()) {
    pruned = t;
    try { q("DELETE FROM funnel_events WHERE day < ?").run(funnelDay(t - FUNNEL_KEEP_DAYS * DAY)); q("DELETE FROM member_days WHERE day < ?").run(funnelDay(t - ACTIVE_KEEP_DAYS * DAY)); } catch { /* best effort */ }
    // the visitor id in each step is re-keyed after 14 days (rekey.ts): still countable per day, no longer traceable
    try { rekeyOld(q, "funnel_events", "vid", "day < ?", funnelDay(t - ID_KEEP_DAYS * DAY)); } catch (e: any) { console.error("funnel rekey", e?.message); }
  }
  prune();
  const maybePrune = () => { if (Date.now() - pruned > DAY) prune(); };
  const seenMemo = new Set<string>();
  const vidFor = (day: string, ip: string, ua: string) => crypto.createHash("sha256").update(salt + "|funnel|" + day + "|" + ip + "|" + ua).digest("hex").slice(0, 16);
  const vidOf = (req: http.IncomingMessage, day: string) => vidFor(day, c.ipOf(req), String(req.headers["user-agent"] || ""));
  /** count this visitor at this step today (once per day per step) */
  function track(req: http.IncomingMessage, step: Step, detail = "") {
    try {
      const ua = String(req.headers["user-agent"] || ""); if (!ua || c.botUa.test(ua) || looksAutomated(req)) return;
      // page visits count people only (MasterBuilder 2026-11-03: bots read as traffic): a view without a browser's Sec-Fetch
      // navigation headers is kept as <step>_filtered, so the Growth tab can show people vs filtered
      // sign-up doors and form loads (11-08, ops 20261108-1157): a proxy crawler following the /join/go links sent browser agents
      // but no Referer and no Sec-Fetch headers (120-170 a day from 11-05, never loaded CSS/JS); a person clicking our link
      // sends one or the other, so a door or form load with neither is not counted
      if ((step.startsWith("door-") || step === "typed-form") && !req.headers["referer"] && req.headers["sec-fetch-mode"] !== "navigate") return;
      // 11-30: 82 clients a day sent a made-up home-page Referer to /join/go and never loaded a page (no CSS, no JS, no cookie).
      // A door or form load counts only after our join page set its cookie; the rest is kept apart as door-nocookie
      if ((step.startsWith("door-") || step === "typed-form") && !/(?:^|;\s*)cal_(jv|tp)=/.test(String(req.headers.cookie || ""))) { detail = step + (detail ? ":" + detail : ""); step = "door-nocookie"; }
      // a robot that walks the links between our own sites (12-31, selfvisit.ts): its home hit is no view and no view of the home test
      if (step === "view" || step === "cal_home_battle_v1_view") { const from = selfVisit(req); if (from) { step = "crawl_self"; detail = from; } }
      if ((step === "view" || step === "preview") && !(req.headers["sec-fetch-mode"] === "navigate" && (!req.headers["sec-fetch-dest"] || req.headers["sec-fetch-dest"] === "document"))) step = (step + "_filtered") as Step;
      const day = funnelDay(); maybePrune();
      q("INSERT OR IGNORE INTO funnel_events VALUES (?,?,?,?,?)").run(day, vidOf(req, day), step, String(detail).slice(0, 80), new Date().toISOString());
      // 12-06 (MB fe-cal-obsidian-door-check): counts read step names only, so a door without the cookie also logs
      // door-nocookie:<door> (obsidian, google, ...) and door-obsidian per landing visitor stays readable
      if (step === "door-nocookie") { const dk = String(detail).split(":")[0].replace(/^door-/, ""); if (/^[a-z-]{1,20}$/.test(dk)) q("INSERT OR IGNORE INTO funnel_events VALUES (?,?,?,?,?)").run(day, vidOf(req, day), "door-nocookie:" + dk, "", new Date().toISOString()); }
      // one row per visitor, step and day: each Share menu item also gets its own step, so a second item the same day still counts
      if (step === "share_menu_tap" && /^[a-z]{1,10}$/.test(detail)) q("INSERT OR IGNORE INTO funnel_events VALUES (?,?,?,?,?)").run(day, vidOf(req, day), "share_menu_tap:" + detail, "", new Date().toISOString());
    } catch { /* counting never breaks a request */ }
  }
  /** note that a member was here today (once per member per day; cheap to call on every request) */
  function seen(owner: string | null | undefined, via: "site" | "obsidian") {
    if (!owner) return; const day = funnelDay(), k = owner + "|" + day; if (seenMemo.has(k)) return;
    if (seenMemo.size > 20_000) seenMemo.clear(); seenMemo.add(k);
    try { q("INSERT OR IGNORE INTO member_days VALUES (?,?,?)").run(owner, day, via); } catch { /* counting never breaks a request */ }
  }
  /** per day: unique visitors at each step, failure reasons, and the new accounts with their email status */
  function report(days = 7) {
    const out: any[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = funnelDay(Date.now() - i * DAY), counts: Record<string, number> = {};
      for (const r of q("SELECT step, COUNT(*) n FROM funnel_events e WHERE day=? AND " + countedVisit + " GROUP BY step").all(day) as any[]) counts[r.step] = r.n;
      const fails = q("SELECT detail, COUNT(*) n FROM funnel_events e WHERE day=? AND step='fail' AND " + countedVisit + " GROUP BY detail").all(day) as any[];
      // new members that day (GitHub sign-ups and Obsidian vaults), and whether we can reach them
      const start = laMidnight(day), end = laMidnight(funnelDay(Date.parse(start) + DAY + 3600_000)), next = funnelDay(Date.parse(end) + 3600_000);
      const tracked = !!q("SELECT 1 FROM member_days WHERE day=? LIMIT 1").get(next);   // no data for days before tracking began
      const members = (q(`SELECT p.id, p.handle, p.created, (SELECT 1 FROM gh_accounts g WHERE g.profile_id=p.id) gh,
          (SELECT verified FROM email_suggest e WHERE e.owner=p.id) sug, (SELECT confirmed FROM email_subs s WHERE s.owner=p.id) sub
        FROM profiles p WHERE p.handle IS NOT NULL AND p.created >= ? AND p.created < ? AND ${counted("p.id")}`).all(start, end) as any[])
        .map(m => ({ handle: m.handle, via: m.gh ? "GitHub" : "Obsidian", email: m.sub ? "subscribed" : m.sug === 1 ? "verified on file" : m.sug === 0 ? "unverified on file" : "none",
          // came back the next day (null while that day hasn't happened yet)
          back: next > funnelDay() || !tracked ? null : !!q("SELECT 1 FROM member_days WHERE owner=? AND day=?").get(m.id, next) }));
      out.push({ day, counts, fails, members });
    }
    return out;
  }
  /** today's visitor hash for this request (the same one track() stores), or null for crawlers and scripts */
  function vid(req: http.IncomingMessage): string | null {
    const ua = String(req.headers["user-agent"] || ""); if (!ua || c.botUa.test(ua) || looksAutomated(req)) return null;
    return vidOf(req, funnelDay());
  }
  /** the same hash for a page's own script or data request (a script tag sends Sec-Fetch-Mode no-cors, which vid() leaves out) */
  function pageVid(req: http.IncomingMessage): string | null {
    const ua = String(req.headers["user-agent"] || ""); return !ua || c.botUa.test(ua) ? null : vidOf(req, funnelDay());
  }
  /** the same two for a given Pacific day (campaign.ts: a sign-in that crosses midnight) */
  const vidOn = (req: http.IncomingMessage, day: string) => vid(req) ? vidOf(req, day) : null, pageVidOn = (req: http.IncomingMessage, day: string) => pageVid(req) ? vidOf(req, day) : null;
  return { track, seen, report, prune, vid, pageVid, vidOn, pageVidOn, vidFor };
}
