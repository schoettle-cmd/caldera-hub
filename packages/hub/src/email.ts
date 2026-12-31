/**
 * Opt-in daily summary emails.
 *
 * - Double opt-in: an address is only used after its owner clicks the confirmation link we send to it.
 * - Addresses are sealed at rest (AES-GCM, the hub's private key) and never appear on a page or a public API.
 * - Every email carries a one-click unsubscribe (link + List-Unsubscribe / List-Unsubscribe-Post headers). Unsubscribing
 *   puts the address on a suppression list (stored as a hash) that only a fresh, confirmed opt-in lifts.
 * - The digest only goes out when something happened; a quiet "people you might know" email at most once a week.
 */
import crypto from "node:crypto";

/** Postal address every Caldera email carries (CAN-SPAM; the shared mail guard blocks daily/marketing mail without it) */
export const POSTAL = "mjonesone, LLC, 450 S Melrose Dr, Vista, CA 92081";

/** `src` = which email this is (e.g. "email-digest"): every link back to our own site gets ?src=<it> so visits from email are attributable */
import type { NewsItem } from "./news";
import { refParam } from "./refcount";
import { idleDays } from "./armory";
export interface Mail { to: string; subject: string;
  /** sender for this mail (default ctx.from), e.g. "Caldera <inbox@caldera.social>" for notification mail */
  from?: string; html: string; text: string; headers?: Record<string, string>; src?: string; kind?: string;
  /** Growth Engine's shared learning loop: which program and arm this send is (goes to the mail guard, which counts the send) */
  learn?: { program: string; arm: string };
  /** the member this mail goes to: every own link gets a per-send token (mt), so a click counts for a signed-out reader too */
  clickOwner?: string;
  /** extra query params for every link back to our own site, next to src= (utm_campaign, utm_content, and our opaque lt token) */
  utm?: Record<string, string>;
  /** a click-only learning program (LEARN_PROGRAMS): send() asks for the arm, tells the guard, and adds lp + lt to our links */
  learnProgram?: string;
  /** the content is final (Growth Engine's feature mail): leave its links as they are (no src=/utm tags added here) */
  raw?: boolean;
  /** Resend Idempotency-Key: a retry with the same key within 24 h is not sent twice */
  idempotencyKey?: string }
/** The learning programs this hub sends (registered with the learning service, LEARN_URL + /learn/*). Arm "a" is always our own copy. */
export const LEARN_PROGRAMS = { daily: "caldera_daily", newMember: "caldera_new_member",
  // click-only programs (Growth Engine 11-26: the clicks of these mails readable; control arm "a" only, so no word changes)
  armoryOpen: "caldera_armory_open", feature: "caldera_feature_weekly", battle: "caldera_battle_report", gift: "caldera_armory_gift" } as const;
export const LEARN_GOALS: Record<string, string> = { caldera_daily: "return_visit", caldera_new_member: "follow" };
export interface DigestData {
  handle: string; name: string; hosted: boolean;
  views24: number; visitors24: number; views7: number; visitors7: number;
  requests: { handle: string; name: string; note: string; why?: string }[]; friends: { handle: string; name: string; kind?: string; why?: string; joined?: boolean }[];
  /** the ONE most valuable missing piece of setup, with the exact place to do it */
  setup?: { label: string; why: string; how: string; url: string };
  gravity: { handle: string; reason: string }[]; links: number; invited: { handle: string }[]; credits: number;
  suggestions: { handle: string; name: string; why: string; joined?: boolean }[];
  /** days since a vault-published page last updated (3+), takes the place of the finish-your-page step */
  stale?: number;
  /** kudos received since the last email, and the page's all-time views (one per visitor per day) */
  kudos?: { handle: string; name: string; emoji: string }[]; viewsAll?: number;
  /** members who asked to meet you (double opt-in introductions waiting for your answer) */
  intros?: { handle: string; name: string; tag: string }[];
  /** the one "finish your page" step to suggest, if any */
  nudge?: { label: string; why: string; how: string; url: string };
  /** alerts from Caldera posted since the last email that this member hasn't read */
  alerts?: { title: string; url: string }[];
  /** the feed: kudos on their posts, posts sent to them (or offers to help on theirs), asks that fit them, recommendations for people like them */
  postKudos?: { handle: string; name: string; emoji: string; url: string }[];
  postWaiting?: { handle: string; name: string; text: string; kind: string; url: string }[];
  lookingFor?: { handle: string; name: string; sentence: string; why: string; url: string }[];
  recommends?: { handle: string; name: string; sentence: string; why: string; link: string; url: string }[];
  /** unread direct messages (who from, how many, a 120-character preview); absent when the member turned these emails off */
  messages?: { unread: number; from: { handle: string; name: string; count: number; preview: string; request: boolean }[]; url: string };
  /** the reader's own numbers (Caldera, their vault, their code): the header tiles, the "Your week" table and the subject */
  you?: You;
  /** bulletin-board and feed posts since the last email, and the day's AI news. Never network size or growth. */
  network?: Network; news?: NewsItem[];
  /** false when nothing happened to this member personally (the subject then leads with their own numbers) */
  personal?: boolean;
}
/** The reader's own stats. "day" = the last 24 hours (daily-bucketed counts: yesterday and today), "week" = the last 7 days.
 *  A field left out means "we don't know" (that row is omitted), never 0. */
export interface You {
  caldera: {
    views: { day: number; week: number; all: number }; visitors: { day: number; week: number; all: number };
    cityViews?: { day: number; week: number; all: number };
    kudos: { day: number; week: number; all: number }; followers: { week: number; all: number }; connections: { week: number; all: number };
    gravity: { week: number }; linksIn?: number; messages: { week: number };
    /** check-ins: days they were on Caldera (site, their page or Obsidian talking to us) */
    checkins: { week: number; all: number; today: boolean };
    /** when their page last published */
    updated?: string;
  };
  vault?: { notes: { day: number; week: number }; journal: { day: number; week: number }; sessions?: { day: number; week: number };
    meetings?: number; emails?: number; docs?: number; totals?: { notes: number; words: number; links: number; activeDays: number } };
  code?: { commits: { day: number; week: number }; activeRepos?: number; repos?: number; top?: { name: string; url?: string; week: number }; languages: string[];
    /** lines of code added/removed: absent when unknown */
    lines?: { added: number; removed: number; dayAdded?: number; dayRemoved?: number } };
}
export interface Network {
  boards: { group: string; groupName: string; by: string; text: string; replies: number; url: string }[];
  posts: { by: string; text: string; tags: string[]; comments: number; url: string }[];
}
export interface EmailCtx {
  q: (sql: string) => any; seal: (s: string) => string; unseal: (s: string) => string; hub: string;
  /** the hub's private key, for hashing addresses on the suppression list */
  pepper: Buffer;
  send?: (m: Mail) => Promise<void>; resendKey?: string; from?: string; replyTo?: string;
  /** The learning service's API base (LEARN_URL). Unset = no arms, our own copy, nothing reported. */
  learnUrl?: string;
  digest: (owner: string, since: string) => DigestData | null;
  /** the network half of the daily email, and the day's AI news (left out when absent, e.g. in tests) */
  network?: (owner: string, since: string) => Network; news?: () => Promise<NewsItem[]>;
  /** open-core hooks: is today worth an email, and its subject line (the hub passes its loaded extensions) */
  rank?: { active(d: DigestData): boolean; subject(d: DigestData): string };
  /** the member's last signed-in day, "YYYY-MM-DD" (null: none on record); absent = no stop rule for the daily summary */
  lastSeen?: (owner: string) => string | null | undefined;
  /** One morning mail per member (cal-product-daily-paper-v1): "sent" = the daily paper went to this member today, "wait" = it may
   *  still go this morning, null = no paper today. The daily summary of a "wait" member is decided after the paper. */
  paper?: (owner: string) => "sent" | "wait" | null;
}

/** Stop rule for the daily summary (2026-12-24). It went to every confirmed address on each active day and once a week on
 *  quiet weeks, with no end, also to members who had not opened Caldera for months. It now follows the last sign of the
 *  person: their last signed-in day (site or Obsidian plugin) or the day they asked for this mail, whichever is later.
 *  Up to 14 days = as before; 15 to 30 days = at most one mail in 7 days; over 30 days, or no sign on record = no mail.
 *  A visit starts it again. Mails about one event (a request, a message, a battle report) are not part of this rule.
 *  `idle` = whole days since that sign; null = none on record; undefined = the hub cannot tell (mail as before).
 *  `sinceLast` = days since the last daily summary (null = none sent yet). */
export const DAILY_MAIL = { dailyDays: 14, weeklyDays: 30, weeklyGap: 6.5 };
export function dailyMailDue(o: { idle: number | null | undefined; sinceLast: number | null }): boolean {
  if (o.idle === undefined) return true;
  if (o.idle === null || !(o.idle >= 0)) return false;
  if (o.idle <= DAILY_MAIL.dailyDays) return true;
  if (o.idle <= DAILY_MAIL.weeklyDays) return o.sinceLast === null || !(o.sinceLast < DAILY_MAIL.weeklyGap);
  return false;
}
/** the later of the last signed-in day and the day the member asked for the mail; undefined when the hub cannot tell */
export function lastSignDay(seen: string | null | undefined, created: string | null | undefined): string | null | undefined {
  if (seen === undefined) return undefined;
  const day = (v: unknown) => /^\d{4}-\d\d-\d\d/.test(String(v || "")) ? String(v).slice(0, 10) : "";
  return [day(seen), day(created)].filter(Boolean).sort().pop() || null;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const ascii = (s: string) => s.normalize("NFKD").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\n\x20-\x7e]/g, "");
const DAY = 86_400_000;
const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = one + "s") => `${fmt(n)} ${n === 1 ? one : many}`;
/** "today", "yesterday", "3 days ago" */
function ago(iso: string): string {
  const t = Date.parse(iso); if (!t) return "";
  const days = Math.floor((Date.now() - t) / DAY);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
/** the reader's numbers, or the page-view numbers every digest carries when the hub sent no more */
const youOf = (d: DigestData): You => d.you || { caldera: { views: { day: d.views24, week: d.views7, all: d.viewsAll || 0 }, visitors: { day: d.visitors24, week: d.visitors7, all: d.viewsAll || 0 },
  kudos: { day: 0, week: d.kudos?.length || 0, all: 0 }, followers: { week: d.requests.length, all: 0 }, connections: { week: d.friends.length, all: 0 }, gravity: { week: d.gravity.length },
  messages: { week: d.messages?.unread || 0 }, checkins: { week: 0, all: 0, today: false } } };
/** subjects that say nothing about the reader (or talk about the network): replaced by the reader's own numbers */
const GENERIC_SUBJECT = /^Caldera:\s*(your daily summary|this week on caldera|meet \d+ new people.*|\d+ new members?.*|one step for your page.*)?$/i;
/** The subject on a day without one big personal event: the reader's own numbers, e.g.
 *  "Caldera Daily: 42 people viewed your page, 31 commits this week". Nothing personal -> the top AI story, or "your week in numbers". */
export function youSubject(d: DigestData): string {
  const y = youOf(d), bits: string[] = [];
  const views = y.caldera.visitors.week;
  if (views) bits.push(`${plural(views, "person", "people")} viewed your page`);
  const k = y.code, v = y.vault;
  if (k?.commits.week) bits.push(`${plural(k.commits.week, "commit")} this week`);
  else if (k?.lines && (k.lines.added || k.lines.removed)) bits.push(`+${fmt(k.lines.added)} lines of code this week`);
  if (bits.length < 2 && v?.notes.week) bits.push(`${plural(v.notes.week, "note")} edited this week`);
  if (bits.length < 2 && v?.sessions?.week) bits.push(`${plural(v.sessions.week, "AI session")} this week`);
  if (bits.length < 2 && y.caldera.kudos.week) bits.push(`${plural(y.caldera.kudos.week, "kudos", "kudos")} this week`);
  if (bits.length) return `Caldera Daily: ${bits.slice(0, 2).join(", ")}`;
  const top = d.news?.find(x => x.src === "HN");
  return `Caldera Daily: ${top ? top.title.slice(0, 90) : "your week in numbers"}`;
}
/** The four header tiles: the reader's own numbers, the busiest first, with steady fallbacks so there are always four. */
export function youTiles(d: DigestData): { n: string; label: string; accent?: boolean; good?: boolean }[] {
  const y = youOf(d), c = y.caldera, k = y.code, v = y.vault, out: { n: string; label: string; accent?: boolean; good?: boolean; v: number }[] = [];
  const put = (v0: number | undefined, n: string, label: string, extra: { accent?: boolean; good?: boolean } = {}) => { if (v0 != null) out.push({ v: v0, n, label, ...extra }); };
  put(c.visitors.week, fmt(c.visitors.week), "people viewed your page", { accent: c.visitors.day > 0 });
  if (k) put(k.commits.week, fmt(k.commits.week), "commits this week", { good: k.commits.week > 0 });
  if (k?.lines) put(k.lines.added + k.lines.removed, `+${fmt(k.lines.added)}`, `lines of code &middot; -${fmt(k.lines.removed)}`, { good: true });
  if (v) put(v.notes.week, fmt(v.notes.week), "notes edited this week");
  if (v?.sessions) put(v.sessions.week, fmt(v.sessions.week), "AI sessions this week");
  put(c.kudos.week, fmt(c.kudos.week), "kudos this week");
  put(c.connections.week, fmt(c.connections.week), "new connections");
  const live = out.filter(t => t.v > 0).slice(0, 4);
  const fallbacks = [{ v: 0, n: fmt(c.views.all), label: "page views, all time" }, { v: 0, n: `${c.checkins.week}/7`, label: "days on Caldera" },
    { v: 0, n: fmt(c.connections.all), label: "connections" }, { v: 0, n: fmt(c.kudos.all), label: "kudos, all time" }];
  if (!live.includes(out[0]!)) live.unshift(out[0]!);   // page views always lead
  for (const f of fallbacks) { if (live.length >= 4) break; if (!live.some(t => t.label === f.label)) live.push(f); }
  return live.slice(0, 4).map(({ v: _v, ...t }) => t);
}

/** Attribution: add src=<kind> to every link back to the hub in an email (HTML hrefs and plain-text URLs). One-time and
 *  account links (unsubscribe, confirm, sign-in, /v1 API) and legal pages are left alone; other sites are never touched. */
const NO_TAG = /^\/(v1\/|start\/confirm|signin|auth\/|privacy|terms)/;
export function tagLinks(body: string, hub: string, src: string, html: boolean, extra?: Record<string, string>): string {
  if (!src && !extra) return body;
  const more = Object.entries(extra || {}).filter(([k, v]) => /^[a-z_]{1,20}$/.test(k) && v).map(([k, v]) => (html ? "&amp;" : "&") + k + "=" + encodeURIComponent(v)).join("");
  const base = hub.replace(/\/$/, ""), re = new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(/[^\\s\"'<>()\\]]*|(?![\\w.-]))", "g");
  return body.replace(re, (whole: string, path = "") => {
    const trail = /[.,;:!?]+$/.exec(path)?.[0] || "", p0 = path.slice(0, path.length - trail.length) || "/";
    if (NO_TAG.test(p0) || /[?&](amp;)?src=/.test(p0)) return whole;
    const hashAt = p0.indexOf("#"), pathq = hashAt < 0 ? p0 : p0.slice(0, hashAt), hash = hashAt < 0 ? "" : p0.slice(hashAt);
    if (!src) return more ? base + pathq + (pathq.includes("?") ? (html ? "&amp;" : "&") : "?") + more.replace(/^&(amp;)?/, "") + hash + trail : whole;
    return base + pathq + (pathq.includes("?") ? (html ? "&amp;" : "&") : "?") + "src=" + encodeURIComponent(src) + more + hash + trail;
  });
}
// addresses we never mail: reserved/test domains, throwaway inboxes, and common typos of real providers
const BAD_DOMAIN = /(^|\.)(example\.(com|org|net)|test|invalid|localhost|mailinator\.com|guerrillamail\.com|10minutemail\.com|tempmail\.com|yopmail\.com|trashmail\.com)$/i;
const TYPO_DOMAIN = /^(gmial|gmai|gamil|gnail|gmaill|gmail\.co|gmail\.cm|gmail\.con|hotmial|hotmal|yaho|yahooo|outlok|iclod|icoud)(\.|$)/i;

export function validEmail(e: string): string | null {
  const m = e.trim().toLowerCase();
  if (m.length > 200 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(m)) return "That doesn't look like an email address.";
  const domain = m.split("@")[1]!;
  if (BAD_DOMAIN.test(domain)) return "Please use a real inbox (test and throwaway domains aren't mailed).";
  if (TYPO_DOMAIN.test(domain) || /\.(con|cmo|cm|comm)$/.test(domain)) return `Check the domain: "${domain}" looks like a typo.`;
  return null;
}

export function emailer(ctx: EmailCtx) {
  const rank = ctx.rank || { active: (d: DigestData) => !!(d.visitors24 || d.requests.length || d.friends.length), subject: () => "Caldera: your daily summary" };
  const { q } = ctx, hub = ctx.hub.replace(/\/$/, "");
  q(`CREATE TABLE IF NOT EXISTS email_subs (owner TEXT PRIMARY KEY, email TEXT, hash TEXT, confirmed INTEGER, token TEXT, created TEXT,
      last_sent TEXT, last_quiet TEXT, last_links INTEGER, confirm_sent INTEGER)`).run();
  q("CREATE TABLE IF NOT EXISTS email_suppress (hash TEXT PRIMARY KEY, reason TEXT, ts TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
  const hashOf = (e: string) => crypto.createHmac("sha256", ctx.pepper).update("email:" + e.trim().toLowerCase()).digest("hex");
  const row = (owner: string) => q("SELECT * FROM email_subs WHERE owner=?").get(owner) as any;
  const addr = (r: any) => { try { return ctx.unseal(r.email); } catch { return ""; } };
  const unsubUrl = (t: string) => `${hub}/v1/email/unsub?t=${t}`;
  // A suggested summary address per member: GitHub's primary VERIFIED email (needs the app's "Email addresses" permission)
  // or their public profile email. Sealed at rest; used only to prefill the opt-in and, once they opt in, for the summary.
  q("CREATE TABLE IF NOT EXISTS email_suggest (owner TEXT PRIMARY KEY, email TEXT, hash TEXT, verified INTEGER, source TEXT, ts TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS email_prompt (owner TEXT PRIMARY KEY, dismissed TEXT)").run();
  function suggest(owner: string, email: string, verified: boolean, source: string) {
    if (!email || validEmail(email)) return;
    const e = email.trim().toLowerCase(), cur = q("SELECT verified, hash FROM email_suggest WHERE owner=?").get(owner) as any;
    if (cur && cur.verified && !verified) return;   // a verified address is never replaced by an unverified guess
    q("INSERT OR REPLACE INTO email_suggest VALUES (?,?,?,?,?,?)").run(owner, ctx.seal(e), hashOf(e), verified ? 1 : 0, source.slice(0, 40), new Date().toISOString());
    // got it: the "Confirm your email" nudge has done its job, so it disappears from their bell
    if (verified) try { q("DELETE FROM alert_reads WHERE alert_id IN (SELECT id FROM alerts WHERE target=? AND dkey='email-confirm')").run(owner); q("DELETE FROM alerts WHERE target=? AND dkey='email-confirm'").run(owner); } catch { /* no alerts table yet */ }
  }
  function suggestion(owner: string): { email: string; verified: boolean } | null {
    const r = q("SELECT * FROM email_suggest WHERE owner=?").get(owner) as any; if (!r) return null;
    try { return { email: ctx.unseal(r.email), verified: !!r.verified }; } catch { return null; }
  }
  /** Show the "get your daily summary" prompt? Not once they're subscribed (or have a confirmation pending), or dismissed it. */
  const promptFor = (owner: string) => { const r = row(owner); if (r && (r.confirmed || r.confirm_sent > Date.now() - 7 * DAY)) return null;
    if (q("SELECT 1 FROM email_prompt WHERE owner=? AND dismissed IS NOT NULL").get(owner)) return null; return { suggestion: suggestion(owner) }; };
  const dismissPrompt = (owner: string) => q("INSERT OR REPLACE INTO email_prompt VALUES (?,?)").run(owner, new Date().toISOString());

  // Per-send click record (2026-12-24): a mail with `clickOwner` gets one opaque token; every own link carries it as `mt`.
  // One row per mail that really went out (a guard "no" or a failed send drops the row), so "clicks per 100 sends" can be
  // read from this table alone. The token attributes a click; it signs nobody in. Rows live 35 days.
  q("CREATE TABLE IF NOT EXISTS mail_tokens (token TEXT PRIMARY KEY, owner TEXT, src TEXT, ts TEXT, clicked TEXT)").run();
  q("CREATE INDEX IF NOT EXISTS mail_tokens_owner ON mail_tokens (owner)").run();
  const SCANNER = /bot\b|crawl|spider|scan|preview|proxy|fetch|monitor|curl|wget|python|java\/|go-http|okhttp|axios|node|headless|phantom|barracuda|mimecast|proofpoint|safelinks|googleimageproxy|yahoomailproxy/i;
  /** a real reader's click on a mail link: marks the send (first click only) and returns its owner and mail kind; else null */
  function tokenClick(token: string | null | undefined, ua: string): { owner: string; src: string; first: boolean } | null {
    try {
      if (!token || !/^[\w-]{8,64}$/.test(token)) return null;
      const u = String(ua || ""); if (u.length < 20 || SCANNER.test(u)) return null;
      const t = q("SELECT owner, src, clicked FROM mail_tokens WHERE token=?").get(token) as any; if (!t) return null;
      if (!t.clicked) q("UPDATE mail_tokens SET clicked=? WHERE token=? AND clicked IS NULL").run(new Date().toISOString(), token);
      return { owner: t.owner, src: t.src, first: !t.clicked };
    } catch { return null; }
  }
  /** sends and clicked sends per mail kind since a time (ISO): the "clicks per 100 sends" read */
  const tokenStats = (since: string) => q("SELECT src, COUNT(*) sent, COUNT(clicked) clicked, COUNT(DISTINCT owner) members FROM mail_tokens WHERE ts >= ? GROUP BY src ORDER BY src").all(since) as { src: string; sent: number; clicked: number; members: number }[];
  async function send(m0: Mail) {
    if (!m0.clickOwner || !m0.src || m0.raw) return send0(m0);
    const mt = crypto.randomBytes(9).toString("base64url"), drop = () => { try { q("DELETE FROM mail_tokens WHERE token=?").run(mt); } catch { /* best effort */ } };
    try { q("INSERT INTO mail_tokens (token, owner, src, ts, clicked) VALUES (?,?,?,?,NULL)").run(mt, m0.clickOwner, m0.src, new Date().toISOString()); } catch { return send0(m0); }
    try { const r = await send0({ ...m0, utm: { ...(m0.utm || {}), mt } }); if (r === false) drop(); return r; } catch (e) { drop(); throw e; }
  }
  async function send0(m0: Mail) {
    if (m0.learnProgram && !m0.learn) m0 = await learnTag(m0);
    const m: Mail = m0.raw && m0.utm?.lp ? { ...m0, html: tagLinks(m0.html, hub, "", true, { lp: m0.utm.lp, lt: m0.utm.lt }), text: tagLinks(m0.text, hub, "", false, { lp: m0.utm.lp, lt: m0.utm.lt }) }
      : m0.src && !m0.raw ? { ...m0, html: tagLinks(m0.html, hub, m0.src, true, m0.utm), text: tagLinks(m0.text, hub, m0.src, false, m0.utm) } : { ...m0 };
    if (ctx.send) return ctx.send(m);
    if (!ctx.resendKey) throw new Error("email is not set up on this hub");
    const g = await guardOk(m);
    if (!g) return false;   // the shared mail guard said no: not sent (logged); callers that keep state (the digest) must not count it
    // Resend allows 10 requests a second: sends go out one at a time at most ~8 a second, and a 429 waits and retries
    const turn = sendChain.then(async () => {
      const wait = lastSend + 125 - Date.now(); if (wait > 0) await sleep(wait);
      for (let attempt = 0; ; attempt++) {
        lastSend = Date.now();
        const r = await fetch("https://api.resend.com/emails", { method: "POST", signal: AbortSignal.timeout(30_000),   // sends run one at a time: a hung call held all mail, also sign-in codes
          headers: { authorization: "Bearer " + ctx.resendKey, "content-type": "application/json", "user-agent": "Mozilla/5.0 (caldera-hub)", ...(m.idempotencyKey ? { "idempotency-key": m.idempotencyKey.slice(0, 256) } : {}) },
          body: JSON.stringify({ from: m.from || ctx.from || "Caldera <hello@caldera.social>", reply_to: ctx.replyTo || "hello@caldera.social", to: [m.to], subject: m.subject, html: m.html, text: m.text, headers: m.headers }) });
        if (r.ok) return;
        // the 10/second limit is per Resend account, shared with the other apps on it, so back off longer (1-16s)
        if (r.status === 429 && attempt < 5) { await sleep(Math.max(1000 * (Number(r.headers.get("retry-after")) || 0), 1000 * 2 ** attempt)); continue; }
        throw new Error(`email send failed (${r.status}): ${(await r.text()).slice(0, 200)}`);
      }
    });
    sendChain = turn.catch(() => {});
    // the provider refused it for good: tell the guard, so it doesn't count as sent (nor on the learning arm) and a re-send isn't a repeat
    turn.catch(() => { if (typeof g === "number") guardRelease(g); if (kindOf(m) === "marketing") q("DELETE FROM mail_marketed WHERE hash=? AND day=?").run(hashOf(m.to), laDay()); });
    return turn;
  }
  let sendChain: Promise<void> = Promise.resolve(), lastSend = 0;
  // Shared mail guard (Growth Engine 2026-11-04): every Caldera email is checked by the guard service at MAILGUARD_URL
  // first. ok:false or regenerate = not sent; no answer in 2 s, or no MAILGUARD_URL set = sign-in mail and the daily
  // summary still go, the rest is held. MAILGUARD=off skips the guard (a hub that runs without one).
  const KIND: Record<string, string> = { "signup-email": "auth", "signin-code": "auth", "signin-link": "auth", "publish-confirm": "auth", "email-message": "transactional", "email-message-request": "transactional",
    "email-invite": "transactional", "email-reconnect": "marketing", "email-obs-reconnect": "marketing", "email-hello": "marketing", "email-kudos": "marketing", "email-update-nudge": "marketing", "stuck-claim": "marketing", "battle-report": "daily" };
  // The guard allows 1 Caldera marketing mail per person per Pacific day. Remember who has had theirs (passed here, or refused on
  // that cap), so a second sender or a 15-minute retry never asks again (ops 20261207: blocked:caldera:cap_product_day).
  q("CREATE TABLE IF NOT EXISTS mail_marketed (hash TEXT, day TEXT, PRIMARY KEY (hash, day))").run();
  const laDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  const marketed = (to: string) => !!q("SELECT 1 FROM mail_marketed WHERE hash=? AND day=?").get(hashOf(to), laDay());
  const markMarketed = (to: string) => { q("INSERT OR IGNORE INTO mail_marketed VALUES (?,?)").run(hashOf(to), laDay()); };
  const kindOf = (m: Mail) => m.kind || KIND[m.src || ""] || "transactional";
  /** true, or the guard's check id = send it; false = don't */
  async function guardOk(m: Mail): Promise<boolean | number> {
    if (process.env.MAILGUARD === "off") return true;
    const kind = kindOf(m), template = m.src || m.kind || "note";
    if (kind === "marketing" && marketed(m.to)) return false;   // today's slot is used: not a new check
    const hdr = m.headers || {}, unsub = Object.keys(hdr).some(k => /^list-unsubscribe$/i.test(k));
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2000);
    try {
      const guardUrl = process.env.MAILGUARD_URL; if (!guardUrl) throw new Error("MAILGUARD_URL not set");   // no built-in address: same as no answer
      const r = await fetch(guardUrl, { method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ product: "caldera", template, kind, to: m.to, subject: m.subject, text: m.text || "", html: m.html || "", generated: false, has_list_unsubscribe: unsub, test_mode: process.env.NODE_ENV === "test",
          ...(m.learn ? { learn: m.learn } : {}) }) });   // a passed check carrying "learn" is the one place a send counts on its arm
      const g: any = await r.json();
      if (g && g.ok && !g.regenerate) {
        // the guard's email link tags for the session tracer (es_src/es_p/es_s + utm on caldera.social links, href only;
        // growth/linktags.py, Mike 11-08). The text part a reader sees stays as written.
        if (typeof g.html === "string" && g.html && m.html) m.html = g.html;
        if (kind === "marketing") markMarketed(m.to);
        return Number(g.id) > 0 ? Number(g.id) : true;
      }
      if (kind === "marketing" && /\bcap_(product_)?day\b/.test(((g && g.reasons) || []).join(" "))) markMarketed(m.to);
      console.log("[mailguard] blocked", template, kind, String(m.to || "").replace(/(.{2}).*@/, "$1…@"), ((g && g.reasons) || []).join("; ").slice(0, 200));
      return false;
    } catch (e) { const ok = kind === "auth" || kind === "daily"; if (!ok) console.log("[mailguard] held (no answer)", template, kind); return ok; }
    finally { clearTimeout(t); }
  }
  function guardRelease(id: number) {
    const guardUrl = process.env.MAILGUARD_URL; if (!guardUrl) return;
    post(guardUrl.replace(/\/mailguard\/check$/, "/mailguard/release"), { id }).catch(() => {});
  }
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

  // ---------------------------------------------------------------- the shared learning loop (Growth Engine, Mike 11-06)
  // Before a learning send we ask for an arm (2 s, else our own copy). The arm's utm pair and an opaque per-send token (lt) go on
  // every link back to us; the token maps to the member here, so a click or goal is tied to their address without the address
  // ever being in a URL. Events are fire-and-forget: they never block a page and never throw.
  q("CREATE TABLE IF NOT EXISTS learn_sends (token TEXT PRIMARY KEY, program TEXT, arm TEXT, owner TEXT, target TEXT, ts TEXT, goal_at TEXT)").run();
  q("CREATE INDEX IF NOT EXISTS learn_sends_owner ON learn_sends(owner, ts)").run();
  const learnBase = () => process.env.LEARN === "off" ? "" : (ctx.learnUrl || "").replace(/\/$/, "");
  async function post(url: string, body: unknown, ms = 2000): Promise<any> {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal }); return await r.json(); }
    finally { clearTimeout(t); }
  }
  type Arm = { arm: string; holdout: boolean; subject: string | null; cta: string | null; preheader: string | null; learn?: { program: string; arm: string }; utm?: Record<string, string> };
  /** null = no arm (API down, slow, unknown program, missing token): send our normal mail */
  async function learnArm(program: string, to: string, vars: Record<string, string>): Promise<Arm | null> {
    const base = learnBase(); if (!base) return null;
    try { const r = await post(`${base}/learn/arm`, { program, to, vars }); return r && r.ok === true && (r.holdout === true || (r.arm && r.learn)) ? r as Arm : null; }
    catch { return null; }
  }
  function learnEvent(body: Record<string, unknown>) {
    const base = learnBase(); if (!base) return;
    try { post(`${base}/learn/event`, body).catch(() => {}); } catch { /* never throws */ }
  }
  try { q("ALTER TABLE learn_sends ADD COLUMN addr TEXT").run(); } catch { /* already there: the sealed address of a click-only send */ }
  /** a click-only program's send: the arm (sticky per person; "a" if the API has no answer), the guard's learn tag, and an opaque
   *  token on our links (lp = program, lt = token) that maps back to the sealed address here. Words, times and caps stay as they are. */
  async function learnTag(m0: Mail): Promise<Mail> {
    try {
      const program = String(m0.learnProgram); if (!learnBase() || !(Object.values(LEARN_PROGRAMS) as string[]).includes(program) || !m0.to) return m0;
      const a = await learnArm(program, m0.to, {}), arm = a && a.learn ? a.learn.arm : "a";
      const lt = crypto.randomBytes(12).toString("base64url");
      q("INSERT OR IGNORE INTO learn_sends (token, program, arm, owner, target, ts, goal_at, addr) VALUES (?,?,?,?,NULL,?,NULL,?)").run(lt, program, arm, "", new Date().toISOString(), ctx.seal(m0.to));
      return { ...m0, learn: { program, arm }, utm: { ...(m0.utm || {}), lp: program, lt } };
    } catch { return m0; }
  }
  const LEARN_WINDOW = 2 * DAY;   // a goal counts when it happens within 48 h of the send
  let pendingAt = 0, pendingVal = false;
  /** Is any learning send waiting for its goal? (cached 60 s, so pages only look up the member when it matters) */
  function learnPending(): boolean {
    if (!learnBase()) return false;
    if (Date.now() - pendingAt > 60_000) { pendingAt = Date.now();
      try { pendingVal = !!q("SELECT 1 FROM learn_sends WHERE goal_at IS NULL AND ts > ? LIMIT 1").get(new Date(Date.now() - LEARN_WINDOW).toISOString()); } catch { pendingVal = false; } }
    return pendingVal;
  }
  /** A visit with ?utm_campaign=<program>: the member from the link's token, else the signed-in member. */
  function learnClick(o: { program: string; token?: string | null; member?: () => string | null; ip: string; ua: string }) {
    try {
      if (!learnBase() || !(Object.values(LEARN_PROGRAMS) as string[]).includes(o.program)) return;
      const t = o.token && /^[\w-]{8,64}$/.test(o.token) ? q("SELECT owner, addr FROM learn_sends WHERE token=? AND program=?").get(o.token, o.program) as any : null;
      let to = ""; if (t?.addr) try { to = ctx.unseal(t.addr); } catch { to = ""; }
      if (!to) { const owner = t?.owner || o.member?.() || null; if (!owner) return; const r = row(owner); to = r && r.confirmed ? addr(r) : ""; }
      if (!to) return;
      learnEvent({ program: o.program, to, type: "click", ip: o.ip, ua: String(o.ua || "").slice(0, 300) });
    } catch { /* best effort */ }
  }
  /** The program's goal: a return visit (caldera_daily) or following the member the mail introduced (caldera_new_member). */
  function learnGoal(owner: string, what: "visit" | "follow", target?: string) {
    try {
      if (!learnBase() || !owner) return;
      const program = what === "visit" ? LEARN_PROGRAMS.daily : LEARN_PROGRAMS.newMember;
      const s = q("SELECT token, target FROM learn_sends WHERE owner=? AND program=? AND goal_at IS NULL AND ts > ? ORDER BY ts DESC LIMIT 1").get(owner, program, new Date(Date.now() - LEARN_WINDOW).toISOString()) as any;
      if (!s) return;
      if (what === "follow" && s.target && String(s.target).toLowerCase() !== String(target || "").toLowerCase()) return;
      const r = row(owner), to = r && r.confirmed ? addr(r) : ""; if (!to) return;
      q("UPDATE learn_sends SET goal_at=? WHERE token=?").run(new Date().toISOString(), s.token); pendingAt = 0;
      learnEvent({ program, to, type: "goal", name: LEARN_GOALS[program] });
    } catch { /* best effort */ }
  }
  /** A first name we can stand behind: the first word of a real display name, never a handle. None = no first_name var, and an
   *  arm that needs one falls back to our own copy (the API answers missing_token). */
  const firstName = (d: DigestData) => { const n = String(d.name || "").trim(); if (!n || n.toLowerCase() === String(d.handle || "").toLowerCase()) return "";
    const f = n.split(/\s+/)[0]!; return /^[A-Za-z][A-Za-z'-]{0,30}$/.test(f) ? f : ""; };

  const shell = (title: string, inner: string, unsub?: string) => `<!doctype html><html><body style="margin:0;background:#F4F3F8;padding:24px 12px;font:15px/1.55 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#24222B">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E4E1EE;border-radius:12px;overflow:hidden">
<div style="padding:16px 22px;background:#111113;color:#F2F2F5;font:600 16px Georgia,serif">Caldera</div>
<div style="padding:22px">${title ? `<h1 style="margin:0 0 12px;font:600 21px/1.3 Georgia,serif;color:#111113">${title}</h1>` : ""}${inner}</div></div>
${unsub ? `<p style="max-width:560px;margin:14px auto 0;color:#8A8794;font-size:12px;text-align:center">You get this because you asked for a daily Caldera summary. <a href="${esc(unsub)}" style="color:#6E4FE0">Unsubscribe</a> in one click.</p>` : ""}<p style="max-width:560px;margin:8px auto 0;color:#8A8794;font-size:11.5px;text-align:center">Caldera is run by ${POSTAL} &middot; <a href="${hub}/privacy" style="color:#8A8794">Privacy</a> &middot; <a href="${hub}/terms" style="color:#8A8794">Terms</a></p></body></html>`;

  /** Start (or restart) a subscription: stores the address sealed and mails a confirmation link. Returns a message for the owner. */
  async function subscribe(owner: string, email: string): Promise<string> {
    const bad = validEmail(email); if (bad) throw new Error(bad);
    const e = email.trim().toLowerCase(), h = hashOf(e), cur = row(owner);
    if (cur && cur.hash === h && cur.confirmed) return `Daily summaries already go to ${e}.`;
    if (cur && cur.hash === h && cur.confirm_sent > Date.now() - 10 * 60_000) return `A confirmation link is on its way to ${e}. Check your inbox (and spam).`;
    const token = crypto.randomBytes(18).toString("base64url");
    // GitHub already verified this exact address for this member: their click is the opt-in, no confirmation email needed
    if (q("SELECT 1 FROM email_suggest WHERE owner=? AND hash=? AND verified=1").get(owner, h)) {
      q(`INSERT INTO email_subs (owner, email, hash, confirmed, token, created, last_sent, last_quiet, last_links, confirm_sent) VALUES (?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(owner) DO UPDATE SET email=excluded.email, hash=excluded.hash, confirmed=1, token=excluded.token, confirm_sent=excluded.confirm_sent`)
        .run(owner, ctx.seal(e), h, 1, token, new Date().toISOString(), null, null, null, null);
      q("DELETE FROM email_suppress WHERE hash=?").run(h);   // a fresh opt-in lifts an old unsubscribe
      return `Daily summaries will go to ${e}. GitHub already verified it, so there's nothing to confirm.`;
    }
    q(`INSERT INTO email_subs (owner, email, hash, confirmed, token, created, last_sent, last_quiet, last_links, confirm_sent) VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(owner) DO UPDATE SET email=excluded.email, hash=excluded.hash, confirmed=0, token=excluded.token, confirm_sent=excluded.confirm_sent`)
      .run(owner, ctx.seal(e), h, 0, token, new Date().toISOString(), null, null, null, Date.now());
    const link = `${hub}/v1/email/confirm?t=${token}`;
    await send({ to: e, kind: "auth", subject: "Confirm your daily Caldera summary",
      html: shell("Confirm your email", `<p>Someone (hopefully you) asked for a daily Caldera summary at this address: who visited your page, kudos and new followers, people to meet, and a nudge when your page needs attention.</p><p style="margin:22px 0"><a href="${esc(link)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">Yes, send me summaries</a></p><p style="color:#8A8794;font-size:13px">If this wasn't you, ignore this email and nothing will be sent.</p>`),
      text: `Confirm your daily Caldera summary:\n${link}\n\nIf this wasn't you, ignore this email and nothing will be sent.` });
    return `Check ${e} for a confirmation link. Summaries start once you click it.`;
  }
  function confirm(token: string): boolean {
    const r = q("SELECT * FROM email_subs WHERE token=?").get(String(token || "")) as any; if (!r) return false;
    q("UPDATE email_subs SET confirmed=1 WHERE owner=?").run(r.owner);
    q("DELETE FROM email_suppress WHERE hash=?").run(r.hash);   // a fresh, confirmed opt-in lifts an old unsubscribe
    return true;
  }
  function unsubToken(token: string): boolean {
    const r = q("SELECT * FROM email_subs WHERE token=?").get(String(token || "")) as any; if (!r) return false;
    q("INSERT OR REPLACE INTO email_suppress VALUES (?,?,?)").run(r.hash, "unsubscribed", new Date().toISOString());
    q("DELETE FROM email_subs WHERE owner=?").run(r.owner); return true;
  }
  function unsubscribe(owner: string) { const r = row(owner); if (r) unsubToken(r.token); }
  const status = (owner: string) => { const r = row(owner); return r ? { email: addr(r), confirmed: !!r.confirmed } : null; };
  const suppressed = (email: string) => !!q("SELECT 1 FROM email_suppress WHERE hash=?").get(hashOf(email));

  // ---------------------------------------------------------------- the digest
  /** The daily email, most important first: kudos, new followers, intros, people to meet, new connections, your page,
   *  then exactly one setup step and any unread alerts. Every section links to the place to act on it. */
  function compose(d: DigestData, unsub: string, quiet: boolean): Mail | null {
    const page = `${hub}/@${d.handle}/`, at = (h: string) => `${hub}/@${encodeURIComponent(h)}/`;
    const pl = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
    const cons = d.friends, net = d.network, news = d.news || [];
    // the subject is about the reader: the one thing that happened to them, else their own numbers. Never network size.
    const lead = d.personal === false ? "" : rank.subject(d);
    const subject = ascii(lead && !GENERIC_SUBJECT.test(lead) ? lead : youSubject(d)).replace(/ {2,}/g, " ").replace(/ +$/, "");
    // GitHub-style boxes: a gray header bar (an <h2>) over rows. Tables and inline styles only, so Gmail and Outlook render it.
    const F = "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif", M = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace";
    const INK = "#1f2328", MUT = "#59636e", LINE = "#d0d7de", ROWL = "#d8dee4", BG = "#f6f8fa", LINK = "#0969da", ACC = "#6e4fe0";
    const H: string[] = [], T: string[] = [];
    const a = (href: string, label: string, bold = false) => `<a href="${esc(href)}" style="color:${LINK};text-decoration:none${bold ? ";font-weight:600" : ""}">${label}</a>`;
    const who = (h: string, n?: string) => `${a(at(h), `@${esc(h)}`, true)}${n && n.toLowerCase() !== h.toLowerCase() ? ` <span style="color:${MUT}">${esc(n)}</span>` : ""}`;
    const btn = (href: string, label: string, kind: "plain" | "green" | "accent" = "plain") => `<a href="${esc(href)}" style="display:inline-block;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:500;text-decoration:none;white-space:nowrap;${kind === "green" ? "background:#1f883d;border:1px solid #1a7f37;color:#ffffff" : kind === "accent" ? `background:${ACC};border:1px solid ${ACC};color:#ffffff` : `background:${BG};border:1px solid ${LINE};color:${INK}`}">${esc(label)}</a>`;
    const mut = (s: string) => `<div style="color:${MUT};font-size:13px;margin-top:2px">${s}</div>`;
    const row = (inner: string, action = "", last = false) => `<tr><td style="padding:10px 14px;${last ? "" : `border-bottom:1px solid ${ROWL};`}font-size:14px;line-height:1.45;vertical-align:top">${inner}</td>${action ? `<td style="padding:10px 14px 10px 0;${last ? "" : `border-bottom:1px solid ${ROWL};`}text-align:right;vertical-align:top;white-space:nowrap">${action}</td>` : `<td style="${last ? "" : `border-bottom:1px solid ${ROWL};`}"></td>`}</tr>`;
    const rows = (xs: [string, string?][]) => xs.map((x, i) => row(x[0], x[1] || "", i === xs.length - 1)).join("");
    const box = (title: string, right: string, body: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:6px;border-collapse:separate;margin:0 0 16px">
<tr><td colspan="2" style="background:${BG};padding:8px 14px;border-bottom:1px solid ${LINE};border-radius:6px 6px 0 0;font-size:13px"><h2 style="display:inline;margin:0;font:600 13px ${F};color:${INK}">${title}</h2>${right ? `<span style="float:right;color:${MUT};font-size:12px">${right}</span>` : ""}</td></tr>${body}</table>`;
    const sec = (title: string, right: string, xs: [string, string?][], text: string) => { H.push(box(title, right, rows(xs))); T.push(`${title.replace(/&amp;/g, "&").toUpperCase()}\n${text}`); };
    const pill = (t: string) => `<span style="display:inline-block;margin:4px 4px 0 0;padding:1px 9px;border-radius:999px;background:#ddf4ff;color:#0550ae;font-size:12px">${esc(t)}</span>`;
    // ret-caldera-summary-reply-button (12-07, Fable design): one "Say hi" per post by another member, to the 1:1 message box
    const other = (h?: string) => !!h && h.toLowerCase() !== d.handle.toLowerCase();
    const hiUrl = (h: string) => `${hub}/messages/@${encodeURIComponent(h)}?src=sumreply`;
    const hi = (h: string, kind: "plain" | "accent" = "plain") => btn(hiUrl(h), "Say hi", kind);
    const chip = (t: string) => `<span style="display:inline-block;margin:4px 4px 0 0;padding:1px 8px;border:1px solid ${LINE};border-radius:999px;color:${MUT};font-size:12px">${esc(t)}</span>`;

    // Inbox: unread messages (a short preview only; the conversation itself stays on Caldera)
    if (d.messages?.unread) sec("Inbox", pl(d.messages.unread, "unread"), d.messages.from.map(m => [`<span style="color:${ACC}">&#9679;</span> ${who(m.handle, m.name)} <span style="color:${MUT}">&middot; ${m.request ? "wants to message you" : pl(m.count, "message")}</span>${mut(`"${esc(m.preview)}"`)}`, btn(`${hub}/messages/@${encodeURIComponent(m.handle)}`, m.request ? "See request" : "Reply", "accent")] as [string, string]),
      d.messages.from.map(m => `@${m.handle}${m.request ? " wants to message you" : ""}: "${m.preview}" - reply: ${hub}/messages/@${m.handle}`).join("\n"));
    // Notifications: everything that happened to you, one row each
    const N: [string, string?][] = [], NT: string[] = [];
    for (const k of d.kudos || []) { N.push([`${esc(k.emoji)} ${who(k.handle, k.name)} sent you kudos`, btn(at(k.handle), "Send one back")]); NT.push(`@${k.handle} sent you ${k.emoji} - send one back: ${at(k.handle)}`); }
    for (const k of (d.postKudos || []).slice(0, 6)) { N.push([`${esc(k.emoji)} ${who(k.handle, k.name)} on your post`, btn(k.url, "See the post")]); NT.push(`@${k.handle} sent ${k.emoji} on your post: ${k.url}`); }
    for (const r of d.requests) { N.push([`${who(r.handle, r.name)} followed you${r.why ? ` <span style="color:${MUT}">&middot; ${esc(r.why)}</span>` : ""}${r.note ? mut(`"${esc(r.note)}"`) : ""}`, btn(at(r.handle), "Follow back", "green")]); NT.push(`@${r.handle}${r.why ? ` (${r.why})` : ""}${r.note ? `: "${r.note}"` : ""} follows you - follow back: ${at(r.handle)}`); }
    for (const x of d.intros || []) { N.push([`${who(x.handle, x.name)} would like to connect${x.tag ? mut(`also building ${esc(x.tag)}`) : ""}`, `${btn(`${hub}/me/building`, "Accept", "green")} ${btn(at(x.handle), "Their page")}`]); NT.push(`@${x.handle}${x.tag ? ` (also building ${x.tag})` : ""} would like to connect - answer: ${hub}/me/building`); }
    for (const w of (d.postWaiting || []).slice(0, 5)) { N.push([`${esc(w.text)}${mut(w.kind === "help" ? "Accept to connect" : "You match. Accept to connect")}`, btn(w.url, "Answer", "green")]); NT.push(`${w.text} - answer: ${w.url}`); }
    const because = (f: DigestData["friends"][number]) => f.kind === "repo" && f.why ? `you both work on ${f.why}` : f.kind === "github" && f.why ? f.why : f.kind === "intro" ? "you both said yes to an intro" : "";
    for (const f of cons) { const b = because(f); N.push([f.joined ? `${who(f.handle, f.name)} just joined Caldera - you're connected${b ? mut(esc(b)) : ""}` : `You and ${who(f.handle, f.name)} are now ${b ? "connected" : "friends"}${b ? mut(esc(b)) : ""}`, btn(at(f.handle), "Say hi")]);
      NT.push((f.joined ? `@${f.handle} just joined Caldera${b ? ` - you're connected because ${b}` : ""}` : `You and @${f.handle} are now connected${b ? ": " + b : ""}`) + ` - ${at(f.handle)}`); }
    for (const i of d.invited) { N.push([`${who(i.handle)} joined from your invite`, btn(at(i.handle), "Say hi")]); NT.push(`@${i.handle} joined from your invite (${at(i.handle)})`); }
    for (const g of d.gravity) { N.push([`${who(g.handle)} sent you gravity${g.reason ? mut(esc(g.reason)) : ""}`, btn(at(g.handle), "See their page")]); NT.push(`@${g.handle} sent you gravity${g.reason ? ": " + g.reason : ""} - ${at(g.handle)}`); }
    if (N.length) sec("Notifications", pl(N.length, "new item"), N, NT.join("\n"));
    const weekAt = H.length, weekAtT = T.length;   // "Your week" goes right under the inbox and notifications
    // Picked for you: posts that match you, then the newest feed posts
    const P: [string, string?][] = [], PT: string[] = [], seen = new Set<string>();
    for (const x of d.lookingFor || []) { seen.add(x.url); const o = other(x.handle); P.push([`${a(x.url, esc(x.sentence), true)}${mut(`${o ? `@${esc(x.handle)} &middot; ` : ""}You match: ${esc(x.why)}`)}`, o ? hi(x.handle, d.messages?.unread ? "plain" : "accent") : btn(x.url, "See the post")]); PT.push(`${x.sentence} (you match: ${x.why}) ${x.url}${o ? `\n  Say hi to @${x.handle}: ${hiUrl(x.handle)}` : ""}`); }
    for (const x of d.recommends || []) { seen.add(x.url); P.push([`${a(x.url, esc(x.sentence), true)}${x.why ? mut(esc(x.why)) : ""}`, btn(x.url, "See why")]); PT.push(`${x.sentence} ${x.url}`); }
    for (const x of net?.posts || []) { if (seen.has(x.url) || P.length >= 4) continue; const o = other(x.by); P.push([`${a(x.url, esc(x.text), true)}${mut(`${o ? `@${esc(x.by)} ` : ""}in Feed${x.comments ? ` &middot; ${pl(x.comments, "comment")}` : ""}`)}${x.tags.length ? `<div>${x.tags.map(pill).join("")}</div>` : ""}`, o ? hi(x.by) : btn(x.url, "Open")]); PT.push(`${x.text} ${x.url}${o ? `\n  Say hi to @${x.by}: ${hiUrl(x.by)}` : ""}`); }
    if (P.length) sec("Picked for you", d.lookingFor?.length || d.recommends?.length ? "matches your tags" : "new in the feed", P, PT.join("\n"));
    // Bulletin boards
    if (net?.boards.length) sec("Bulletin boards", "since your last email", net.boards.map(b => [`<span style="font:12px ${M};color:${MUT}">#${esc(b.group)}</span> ${a(b.url, esc(b.text))}${mut(`@${esc(b.by)} &middot; ${pl(b.replies, "reply", "replies")}`)}`, other(b.by) ? hi(b.by) : ""] as [string, string]),
      net.boards.map(b => `#${b.group}: ${b.text} (@${b.by}, ${pl(b.replies, "reply", "replies")}) ${b.url}${other(b.by) ? `\n  Say hi to @${b.by}: ${hiUrl(b.by)}` : ""}`).join("\n"));
    // People to meet (picked for you from your repos and tags)
    const sug = d.suggestions.slice(0, 3);
    if (sug.length) sec("People to meet", "", sug.map(x => [`${who(x.handle, x.name)}${x.why ? mut(esc(x.why)) : ""}`, btn(at(x.handle), "Follow")] as [string, string]),
      sug.map(x => `@${x.handle}${x.why ? ` (${x.why})` : ""} - follow: ${at(x.handle)}`).join("\n"));
    // AI & agents today
    if (news.length) sec("AI &amp; agents today", "Hacker News &middot; GitHub &middot; Hugging Face", news.map(n => [`<span style="display:inline-block;width:56px;font:12px ${M};color:${MUT}">${esc(n.src)}</span>${a(n.url, esc(n.title))}${mut(`<span style="display:inline-block;width:56px"></span>${esc(n.meta)}`)}`] as [string]),
      news.map(n => `[${n.src}] ${n.title} (${n.meta}) ${n.url}`).join("\n"));
    // Your week: the reader's own numbers, one row each (last 24 hours / 7 days / all time); unknown numbers leave the row out
    const y: You | undefined = d.you || (d.views7 || d.visitors24 || d.viewsAll ? youOf(d) : undefined), n0 = (n: number | undefined) => n == null ? "" : n.toLocaleString("en-US");
    const W: { label: string; c: [string, string, string]; group?: string; t?: string }[] = [];
    const add = (group: string, label: string, day?: number | string, week?: number | string, all?: number | string, t?: string) => {
      const f = (v: number | string | undefined) => typeof v === "number" ? n0(v) : v || "";
      W.push({ group, label, c: [f(day), f(week), f(all)], t }); };
    if (y) {
      const c = y.caldera, CAL = "On Caldera";
      add(CAL, "Page views", c.views.day, c.views.week, c.views.all);
      add(CAL, "Unique visitors", c.visitors.day, c.visitors.week, c.visitors.all);
      if (c.cityViews && (c.cityViews.all || c.cityViews.week)) add(CAL, "City views", c.cityViews.day, c.cityViews.week, c.cityViews.all);
      add(CAL, "Kudos received", c.kudos.day, c.kudos.week, c.kudos.all);
      add(CAL, "Followers", undefined, c.followers.week ? `+${n0(c.followers.week)}` : 0, c.followers.all, `${n0(c.followers.all)} (+${n0(c.followers.week)} in 7 days)`);
      add(CAL, "Connections", undefined, c.connections.week ? `+${n0(c.connections.week)}` : 0, c.connections.all, `${n0(c.connections.all)} (+${n0(c.connections.week)} in 7 days)`);
      if (c.messages.week) add(CAL, "Messages received", undefined, c.messages.week);
      if (c.gravity.week) add(CAL, "Gravity received", undefined, c.gravity.week);
      if (c.linksIn) add(CAL, "Links into your garden", undefined, undefined, c.linksIn);
      add(CAL, "Check-ins (days on Caldera)", c.checkins.today ? "yes" : "-", `${c.checkins.week} of 7`, c.checkins.all || "",
        `${c.checkins.today ? "here today, " : ""}${c.checkins.week} of the last 7 days${c.checkins.all ? `, ${n0(c.checkins.all)} days in all` : ""}`);
      if (y.vault) {
        const v = y.vault, VA = "In your vault";
        add(VA, "Notes edited", v.notes.day, v.notes.week);
        add(VA, "Journal entries", v.journal.day, v.journal.week);
        if (v.sessions && (v.sessions.week || v.sessions.day)) add(VA, "AI sessions", v.sessions.day, v.sessions.week);
        if (v.meetings) add(VA, "Meetings", undefined, v.meetings);
        if (v.emails) add(VA, "Emails sent", undefined, v.emails);
        if (v.docs) add(VA, "Docs", undefined, v.docs);
        if (v.totals?.notes) add(VA, "Notes in your vault", undefined, undefined, v.totals.notes);
        if (v.totals?.words) add(VA, "Words written", undefined, undefined, v.totals.words);
        if (v.totals?.activeDays) add(VA, "Active days", undefined, undefined, v.totals.activeDays);
      }
      if (y.code) {
        const k = y.code, CO = "In your code";
        add(CO, "Commits", k.commits.day, k.commits.week);
        if (k.lines) add(CO, "Lines of code", k.lines.dayAdded != null ? `+${n0(k.lines.dayAdded)} / -${n0(k.lines.dayRemoved || 0)}` : "", `+${n0(k.lines.added)} / -${n0(k.lines.removed)}`);
        if (k.activeRepos != null) add(CO, "Repos (active / all)", undefined, k.activeRepos, k.repos || "", `${n0(k.activeRepos)} active in the last 7 days${k.repos ? ` of ${n0(k.repos)}` : ""}`);
        if (k.top) add(CO, "Most active repo", undefined, k.top.url ? a(k.top.url, esc(k.top.name)) : esc(k.top.name));
        if (k.languages.length) add(CO, "Languages", undefined, esc(k.languages.slice(0, 4).join(", ")));
      }
    }
    if (W.length) {
      const th = (t: string, al = "right") => `<th style="padding:6px 8px;font-size:11px;font-weight:600;color:${MUT};text-align:${al};border-bottom:1px solid ${ROWL};white-space:nowrap">${t}</th>`;
      const td = (t: string, al = "right", last = false, mono = true) => `<td style="padding:6px 8px;font-size:13px;${mono ? `font-family:${M};` : ""}text-align:${al};${last ? "" : `border-bottom:1px solid ${ROWL};`}vertical-align:top;${mono ? "white-space:nowrap;" : ""}color:${t === "-" || t === "" ? MUT : INK}">${t || "&nbsp;"}</td>`;
      let rowsH = "", grp = "";
      W.forEach((w, i) => {
        if (w.group !== grp) { grp = w.group!; rowsH += `<tr><td colspan="4" style="padding:8px 8px 4px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:${MUT};border-bottom:1px solid ${ROWL}">${esc(grp)}</td></tr>`; }
        const last = i === W.length - 1, text = /^(Most active repo|Languages)$/.test(w.label);
        rowsH += `<tr>${td(esc(w.label), "left", last, false)}${text ? `<td colspan="3" style="padding:6px 8px;font-size:13px;text-align:right;${last ? "" : `border-bottom:1px solid ${ROWL};`}">${w.c[1]}</td>` : w.c.map(x => td(x, "right", last)).join("")}</tr>`;
      });
      const upd = y?.caldera.updated ? ago(y.caldera.updated) : "";
      H.splice(weekAt, 0, box("Your week", `${a(page, "Your page")} &middot; ${a(`${page}city.html`, "your city")}`, `<tr><td colspan="2" style="padding:0 6px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>${th("", "left")}${th("24h")}${th("7 days")}${th("All time")}</tr>${rowsH}</table>${upd ? `<div style="padding:6px 8px 4px;font-size:12px;color:${MUT}">Your page last published ${esc(upd)}.</div>` : ""}</td></tr>`));
      const tx = (v: string) => v.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
      let tg = ""; const TL: string[] = [];
      for (const w of W) { if (w.group !== tg) { tg = w.group!; TL.push(`${tg}:`); }
        const parts = w.t ? [w.t] : /^(Most active repo|Languages)$/.test(w.label) ? [tx(w.c[1])] : [w.c[0] && w.c[0] !== "-" ? `${tx(w.c[0])} in 24h` : "", w.c[1] ? `${tx(w.c[1])} in 7 days` : "", w.c[2] ? `${tx(w.c[2])} all time` : ""].filter(Boolean);
        TL.push(`  ${w.label}: ${parts.join(", ") || "-"}`); }
      T.splice(weekAtT, 0, `YOUR WEEK\n${TL.join("\n")}${upd ? `\nYour page last published ${upd}.` : ""}\n${page}`);
    }
    if (!H.length && !d.setup) return null;
    // exactly one setup step (a page that stopped updating comes first)
    const callout = (bg: string, border: string, inner: string) => H.push(`<div style="margin:0 0 16px;padding:12px 14px;border:1px solid ${border};border-radius:6px;background:${bg};font-size:14px;color:${INK}">${inner}</div>`);
    if (d.stale) { callout("#fff8c5", "#d4a72c66", `<b>Your page last updated ${d.stale} days ago</b> - open Obsidian to refresh it. Your page updates itself while Obsidian is open. <a href="obsidian://caldera" style="color:${LINK}">Open Obsidian</a> &middot; <a href="${esc(page)}" style="color:${LINK}">See your page</a>`);
      T.push(`Your page last updated ${d.stale} days ago - open Obsidian to refresh it. Your page: ${page}`); }
    else if (d.setup) { callout("#f5f0ff", "#c8b8f5", `<b>Next for your page: ${esc(d.setup.label)}.</b> ${esc(d.setup.why)}<div style="margin-top:8px">${btn(d.setup.url, d.setup.how, "accent")}</div>`);
      T.push(`NEXT FOR YOUR PAGE: ${d.setup.label}. ${d.setup.why} ${d.setup.how}: ${d.setup.url}`); }
    else if (d.nudge) { callout("#f5f0ff", "#c8b8f5", `<b>Finish your page: ${esc(d.nudge.label)}.</b> ${esc(d.nudge.why)} <a href="${esc(d.nudge.url)}" style="color:${LINK}">${esc(d.nudge.how)}</a>`);
      T.push(`FINISH YOUR PAGE: ${d.nudge.label}. ${d.nudge.why} ${d.nudge.how}: ${d.nudge.url}`); }
    if (d.alerts?.length) { H.push(`<p style="margin:0 0 16px;font-size:13px;color:${MUT}"><b style="color:${INK}">From Caldera:</b> ${d.alerts.map(x => a(x.url, esc(x.title))).join(" &middot; ")}</p>`);
      T.push(`FROM CALDERA\n${d.alerts.map(x => `${x.title}: ${x.url}`).join("\n")}`); }
    const invite = `${hub}/?invite=${encodeURIComponent(d.handle)}${refParam(d.handle, "&")}`;
    T.push(`Bring a friend: ${invite}`);
    // header: breadcrumb + the four numbers that matter today
    const day = new Date().toISOString().slice(0, 10);
    const tile = (n: string, label: string, color: string, last = false) => `<td class="cd-tile" width="25%" style="padding:12px 14px;${last ? "" : `border-right:1px solid ${LINE};`}vertical-align:top"><div style="font:700 22px/1.2 ${M};color:${color}">${n}</div><div style="font-size:12px;color:${MUT}">${label}</div></td>`;
    const tl = youTiles(d);
    const tiles = tl.length ? `<tr><td style="padding:0;border-bottom:1px solid ${LINE}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${tl.map((t, i) => tile(t.n, t.label, t.accent ? ACC : t.good ? "#1a7f37" : INK, i === tl.length - 1)).join("")}</tr></table></td></tr>` : "";
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>@media (max-width:520px){.cd-tile{display:inline-block!important;width:50%!important;box-sizing:border-box;border-right:0!important;border-bottom:1px solid #d0d7de}.cd-half{display:block!important;width:100%!important;padding:0!important}.cd-pad{padding-left:12px!important;padding-right:12px!important}}a{word-break:break-word}</style></head><body style="margin:0;background:${BG};padding:20px 10px;font:14px/1.5 ${F};color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border:1px solid ${LINE};border-radius:6px;border-collapse:separate;text-align:left">
<tr><td style="padding:14px 20px;border-bottom:1px solid ${LINE}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font:14px ${M};color:${INK}"><span style="display:inline-block;width:24px;height:24px;line-height:24px;border-radius:6px;background:${ACC};color:#fff;text-align:center;font-weight:700;margin-right:8px">C</span><span style="color:${MUT}">caldera /</span> <b>${quiet ? "weekly" : "daily"}</b> <span style="color:${MUT}">/ ${day}</span></td><td style="text-align:right">${btn(page, "Open Caldera")}</td></tr></table></td></tr>
${tiles}<tr><td class="cd-pad" style="padding:16px 20px 0">${H.join("\n")}</td></tr>
<tr><td style="padding:12px 20px;border-top:1px solid ${LINE};background:${BG};border-radius:0 0 6px 6px;font-size:12px;color:${MUT}">Bring a friend: <a href="${esc(invite)}" style="color:${LINK}">${esc(invite.replace(/^https?:\/\//, ""))}</a><span style="float:right"><a href="${esc(unsub)}" style="color:${MUT}">Unsubscribe</a></span></td></tr>
</table>
<p style="max-width:640px;margin:12px auto 0;color:${MUT};font-size:11.5px;text-align:center">You get this because you signed up for the Caldera Daily. <a href="${esc(unsub)}" style="color:${MUT}">Unsubscribe</a> in one click. Caldera is run by ${POSTAL} &middot; <a href="${hub}/privacy" style="color:${MUT}">Privacy</a> &middot; <a href="${hub}/terms" style="color:${MUT}">Terms</a></p>
</td></tr></table></body></html>`;
    return { to: "", subject, html, text: ascii(`${T.join("\n\n")}\n\n--\nUnsubscribe in one click: ${unsub}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`), src: quiet ? "email-weekly" : "email-digest",
      headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
  }
  /** One pass over every confirmed subscriber. `force` ignores the once-a-day guard (tests, manual runs). */
  let digesting = false;
  async function runDigest(force = false): Promise<{ sent: number; skipped: number; errors: number }> {
    const today = new Date().toISOString().slice(0, 10);
    const last = (q("SELECT v FROM hub_meta WHERE k='digest_last'").get() as any)?.v;
    // after the day's run: only the members who waited for the daily paper (digest_wait = "<day> <owner> <owner>...")
    const wait = new Set(String((q("SELECT v FROM hub_meta WHERE k='digest_wait'").get() as any)?.v || "").split(" ")), late = !force && last === today;
    if (!wait.delete(today)) wait.clear(); wait.delete("");
    const keep = () => q("INSERT OR REPLACE INTO hub_meta VALUES ('digest_wait', ?)").run([today, ...wait].join(" "));
    if (late && (!wait.size || digesting)) return { sent: 0, skipped: 0, errors: 0 };
    digesting = true; try { return await digestPass(); } finally { digesting = false; }
    async function digestPass() {
    q("INSERT OR REPLACE INTO hub_meta VALUES ('digest_last', ?)").run(today);
    let sent = 0, skipped = 0, errors = 0;
    try { q("DELETE FROM learn_sends WHERE ts < ?").run(new Date(Date.now() - 30 * DAY).toISOString()); } catch { /* best effort */ }
    try { q("DELETE FROM mail_tokens WHERE ts < ?").run(new Date(Date.now() - 35 * DAY).toISOString()); } catch { /* best effort */ }
    const news = ctx.news ? await ctx.news().catch((e: any) => { console.error("digest news", e?.message); return []; }) : [];
    for (const r of q("SELECT * FROM email_subs WHERE confirmed=1").all() as any[]) {
      if (late && !wait.has(r.owner)) continue;
      const to = addr(r); if (!to || suppressed(to)) { if (wait.delete(r.owner)) keep(); skipped++; continue; }
      // the paper is this member's morning mail: last_sent stays, so the next summary covers the gap
      const pap = force ? null : ctx.paper?.(r.owner) || null;
      if (pap === "wait") { if (!wait.has(r.owner)) { wait.add(r.owner); keep(); } continue; }
      if (wait.delete(r.owner)) keep();   // decided now, and never twice
      if (pap === "sent") { skipped++; continue; }
      // stop rule (dailyMailDue): a member who stopped coming gets one mail a week, then none; last_sent stays, so the first mail after a visit covers the gap
      const idle = idleDays(lastSignDay(ctx.lastSeen ? ctx.lastSeen(r.owner) : undefined, r.created), Date.now());
      if (!dailyMailDue({ idle, sinceLast: r.last_sent && Date.parse(r.last_sent) ? (Date.now() - Date.parse(r.last_sent)) / DAY : null })) { skipped++; continue; }
      const since = r.last_sent || new Date(Date.now() - DAY).toISOString();
      const d = ctx.digest(r.owner, since); if (!d) { skipped++; continue; }
      // links into the garden have no timestamp: compare with the count at the last send
      const newLinks = r.last_links == null ? 0 : Math.max(0, d.links - r.last_links), totalLinks = d.links; d.links = newLinks;
      const personal = rank.active(d);
      if (ctx.network) { d.network = ctx.network(r.owner, since); d.news = news; d.personal = personal; }
      // active = something happened to them, or they did something themselves in the last day (their own numbers moved).
      // What happens elsewhere on Caldera (someone joined, a new tool, posts in the feed) never makes a day active by itself.
      const y = d.you, own = !!y && !!(y.vault?.notes.day || y.vault?.journal.day || y.vault?.sessions?.day || y.code?.commits.day || y.code?.lines?.dayAdded);
      const active = personal || own;
      const weekly = !!y && !!(y.caldera.visitors.week || y.code?.commits.week || y.vault?.notes.week || y.caldera.kudos.week);
      const quietOk = !r.last_quiet || Date.parse(r.last_quiet) < Date.now() - 7 * DAY;   // people to meet / one setup step / their week alone: at most weekly
      if (!active && !(quietOk && (d.suggestions.length || d.setup || d.nudge || weekly))) { skipped++; q("UPDATE email_subs SET last_links=? WHERE owner=?").run(totalLinks, r.owner); continue; }
      const m = compose(d, unsubUrl(r.token), !active); if (!m) { skipped++; continue; }
      // learning: "Meet @x, who just joined" days are the new-member program (goal: follow @x); every other digest is caldera_daily
      const meet = /Meet @([A-Za-z0-9_-]+), who just joined/.exec(m.subject), program = meet ? LEARN_PROGRAMS.newMember : LEARN_PROGRAMS.daily;
      const fn = firstName(d), arm = await learnArm(program, to, fn ? { first_name: fn } : {});
      if (arm?.holdout) { skipped++; continue; }   // the holdout gets no mail this round
      let lt = "";
      if (arm?.learn) {
        if (arm.subject) m.subject = ascii(arm.subject).slice(0, 150);
        if (arm.preheader) m.html = m.html.replace(/<body([^>]*)>/, `<body$1><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(ascii(arm.preheader))}</div>`);
        lt = crypto.randomBytes(12).toString("base64url");
        m.learn = arm.learn; m.utm = { ...(arm.utm || {}), lt };
      }
      try {
        // blocked by the mail guard: not sent, so last_sent stays put and the next run covers this window (11-05: 33 blocked digests were counted as sent)
        if ((await send({ ...m, to, kind: "daily", clickOwner: r.owner })) === false) { skipped++; continue; }
        if (lt && m.learn) q("INSERT OR IGNORE INTO learn_sends (token, program, arm, owner, target, ts, goal_at) VALUES (?,?,?,?,?,?,NULL)").run(lt, m.learn.program, m.learn.arm, r.owner, meet ? meet[1] : null, new Date().toISOString());
        q("UPDATE email_subs SET last_sent=?, last_links=?, last_quiet=COALESCE(?, last_quiet) WHERE owner=?").run(new Date().toISOString(), totalLinks, active ? null : new Date().toISOString(), r.owner);
        sent++;
      } catch (e: any) { errors++; console.error("digest", r.owner, e?.message); }
    }
    return { sent, skipped, errors };
    }
  }
  /** Daily at ~15:00 UTC; after a restart it catches up the same day. */
  function schedule() {
    const tick = () => { if (new Date().getUTCHours() >= 15) runDigest().then(r => { if (r.sent || r.errors) console.log("digest", JSON.stringify(r)); }).catch(e => console.error("digest", e?.message)); };
    const t = setInterval(tick, 10 * 60_000); t.unref?.(); setTimeout(tick, 30_000).unref?.();
  }

  const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} - Caldera</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/assets/theme.css"><link rel="stylesheet" href="/assets/site.css"></head><body><main style="max-width:560px;margin:0 auto;padding:48px 16px"><h1 style="font-family:'Source Serif 4',Georgia,serif">${esc(title)}</h1>${body}<p><a href="/">caldera.social</a></p></main></body></html>`;
  /** Is `email` this owner's confirmed summary address? (Owner sign-in by email uses only confirmed addresses.) */
  const matches = (owner: string, email: string) => { const r = row(owner); return !!r && !!r.confirmed && r.hash === hashOf(email) && !suppressed(email); };
  const hasConfirmed = (owner: string) => { const r = row(owner); return !!r && !!r.confirmed; };
  /** One-time owner sign-in link, to the owner's confirmed address only. */
  async function sendSignin(owner: string, handle: string, link: string) {
    const r = row(owner); if (!r || !r.confirmed) return; const to = addr(r); if (!to) return;
    await send({ to, kind: "auth", subject: ascii(`Sign in to your Caldera page (@${handle})`),
      html: shell("Sign in on this device", `<p>Someone (hopefully you) asked to sign in as the owner of <b>@${esc(handle)}</b> on caldera.social. The link works once, for 15 minutes.</p><p style="margin:22px 0"><a href="${esc(link)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">Sign in</a></p><p style="color:#8A8794;font-size:13px">Open it on the phone or computer you want to sign in. If this wasn't you, ignore this email: nothing changes until the link is used.</p>`),
      text: `Sign in as the owner of @${handle} on caldera.social (works once, for 15 minutes):\n${link}\n\nIf this wasn't you, ignore this email.` });
  }

  // ---- invites to GitHub people who aren't on Caldera yet: member-initiated only, to a PUBLIC GitHub profile email, never
  // stored (only a hash, for caps and unsubscribes). 10 per inviter per day; one per recipient per 30 days across everyone.
  q("CREATE TABLE IF NOT EXISTS invites_sent (id TEXT PRIMARY KEY, inviter TEXT, login TEXT, hash TEXT, ts TEXT)").run();
  const INVITES_PER_DAY = 10;
  function inviteBlock(inviter: string, login: string, email: string): string | null {
    const bad = validEmail(email); if (bad) return "That GitHub profile's email can't be mailed.";
    if (suppressed(email)) return `@${login} asked not to get Caldera emails.`;
    const day = new Date(Date.now() - DAY).toISOString(), month = new Date(Date.now() - 30 * DAY).toISOString(), h = hashOf(email);
    if ((q("SELECT COUNT(*) n FROM invites_sent WHERE inviter=? AND ts > ?").get(inviter, day) as any).n >= INVITES_PER_DAY) return `You've sent ${INVITES_PER_DAY} email invites today. Copy your invite link instead, or try tomorrow.`;
    if (q("SELECT 1 FROM invites_sent WHERE (hash=? OR lower(login)=lower(?)) AND ts > ?").get(h, login, month)) return `@${login} already got a Caldera invite this month. Send them your invite link instead.`;
    return null;
  }
  async function sendInvite(o: { inviter: string; inviterName: string; inviterHandle: string; login: string; to: string; why: string; link: string }): Promise<string> {
    const blocked = inviteBlock(o.inviter, o.login, o.to); if (blocked) throw new Error(blocked);
    const id = crypto.randomBytes(18).toString("base64url"), un = `${hub}/v1/email/invite-unsub?t=${id}`, who = o.inviterName || "@" + o.inviterHandle;
    q("INSERT INTO invites_sent VALUES (?,?,?,?,?)").run(id, o.inviter, o.login.toLowerCase(), hashOf(o.to), new Date().toISOString());
    const why = o.why ? ` (${o.why})` : "";
    await send({ to: o.to, src: "email-invite", subject: ascii(`${who} invited you to Caldera`),
      html: shell(`${esc(who)} invited you to Caldera`, `<p style="margin:0 0 12px">Hi @${esc(o.login)},</p><p style="margin:0 0 12px">${esc(who)} (@${esc(o.inviterHandle)}) is on Caldera and thought you'd like it${esc(why)}.</p><p style="margin:0 0 12px">Caldera is a free, open-source social network for GitHub and Obsidian: your public repos become a living city, and you meet people by what they build. Signing up with GitHub takes about 30 seconds, and you'll start out connected with ${esc(who)}.</p><p style="margin:22px 0"><a href="${esc(o.link)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">See ${esc(who)}'s page and join</a></p><p style="color:#8A8794;font-size:13px;margin:0">We found this address on your public GitHub profile. This is the only invite we'll send you this month, and you won't get another from us unless someone you know asks. <a href="${esc(un)}" style="color:#6E4FE0">Don't email me about Caldera</a> (one click).</p>`),
      text: ascii(`Hi @${o.login},\n\n${who} (@${o.inviterHandle}) is on Caldera and thought you'd like it${why}.\n\nCaldera is a free, open-source social network for GitHub and Obsidian: your public repos become a living city, and you meet people by what they build. Signing up with GitHub takes about 30 seconds.\n\nSee ${who}'s page and join: ${o.link}\n\nWe found this address on your public GitHub profile.\n\n--\nDon't want Caldera emails? One click: ${un}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`),
      headers: { "List-Unsubscribe": `<${un}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    return `Invite sent to @${o.login}.`;
  }
  /** One click from an invite email: that address never gets another Caldera email (the hash goes on the suppression list). */
  function inviteUnsub(id: string): boolean {
    const r = (q("SELECT hash FROM invites_sent WHERE id=?").get(id) || q("SELECT hash FROM oneoff_mail WHERE id=?").get(id)) as any; if (!r) return false;
    q("INSERT OR REPLACE INTO email_suppress VALUES (?,?,?)").run(r.hash, "invite-unsubscribed", new Date().toISOString()); return true;
  }

  /** A new direct message: one short email to the member's summary address, or their GitHub-verified address if they
   *  haven't set one. The conversation itself stays on Caldera; `off` turns these emails off in one click. */
  async function messageAlert(owner: string, a: { handle: string; name: string; preview: string; count: number; request: boolean; url: string; off: string }): Promise<boolean> {
    const r = row(owner); let to = r && r.confirmed ? addr(r) : "";
    if (!to) { const s = suggestion(owner); if (s?.verified) to = s.email; }
    if (!to || suppressed(to)) return false;
    const who = a.name && a.name !== a.handle ? `${a.name} (@${a.handle})` : `@${a.handle}`;
    const what = a.request ? `${who} wants to message you` : a.count > 1 ? `${who} sent you ${a.count} messages` : `${who} sent you a message`;
    await send({ to, src: a.request ? "email-message-request" : "email-message", subject: ascii(`${what} on Caldera`),
      html: shell(esc(what), `<p style="margin:0 0 14px;padding:12px 14px;border-left:3px solid #6E4FE0;background:#F7F5FC;color:#24222B">${esc(a.preview)}</p>${a.request ? `<p style="margin:0 0 12px;color:#55525E">Accept to reply, or ignore it. They won't be told which.</p>` : ""}<p style="margin:18px 0"><a href="${esc(a.url)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">${a.request ? "See the request" : "Reply on Caldera"}</a></p><p style="color:#8A8794;font-size:12.5px;margin:0">Replying to this email doesn't reach @${esc(a.handle)}. <a href="${esc(a.off)}" style="color:#8A8794">Stop emails about messages</a> (one click).</p>`),
      text: ascii(`${what} on Caldera:\n\n"${a.preview}"\n\n${a.request ? "See the request" : "Reply"}: ${a.url}\n\nReplying to this email doesn't reach @${a.handle}.\n--\nStop emails about messages: ${a.off}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`),
      headers: { "List-Unsubscribe": `<${a.off}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    return true;
  }

  /** the 48-hour unread ping (ret-caldera-say-hi-reply-ping): confirmed Caldera addresses only, never a suppressed one */
  async function messagePing(owner: string, a: { handle: string; name: string; preview: string; url: string; off: string }): Promise<boolean> {
    const r = row(owner), to = r && r.confirmed ? addr(r) : "";
    if (!to || suppressed(to)) return false;
    const who = a.name && a.name !== a.handle ? a.name : `@${a.handle}`, what = `${who} said hi`;
    await send({ to, src: "email-message-ping", subject: ascii(`${what} on Caldera`),
      html: shell(esc(what), `<p style="margin:0 0 6px;color:#55525E">Their message is still waiting for you:</p><p style="margin:0 0 14px;padding:12px 14px;border-left:3px solid #6E4FE0;background:#F7F5FC;color:#24222B">${esc(a.preview)}</p><p style="margin:18px 0"><a href="${esc(a.url)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">Reply to @${esc(a.handle)}</a></p><p style="color:#8A8794;font-size:12.5px;margin:0">This is the only reminder for this message. Replying to this email doesn't reach @${esc(a.handle)}. <a href="${esc(a.off)}" style="color:#8A8794">Stop emails about messages</a> (one click).</p>`),
      text: ascii(`${what} on Caldera. Their message is still waiting for you:\n\n"${a.preview}"\n\nReply to @${a.handle}: ${a.url}\n\nThis is the only reminder for this message. Replying to this email doesn't reach @${a.handle}.\n--\nStop emails about messages: ${a.off}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`),
      headers: { "List-Unsubscribe": `<${a.off}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    return true;
  }

  // ---- one reconnect email when a member's GitHub sign-in died (their city stopped updating). To their confirmed summary
  // address, else their GitHub-verified one; never to a suppressed address. Its unsubscribe link suppresses the address
  // (same one-click route as invites). Composed separately so the exact email can be previewed before it is turned on.
  q("CREATE TABLE IF NOT EXISTS oneoff_mail (id TEXT PRIMARY KEY, kind TEXT, owner TEXT, hash TEXT, ts TEXT)").run();
  const reconnectTo = (owner: string) => { const r = row(owner); let to = r && r.confirmed ? addr(r) : ""; if (!to) { const s = suggestion(owner); if (s?.verified) to = s.email; } return to && !suppressed(to) ? to : ""; };
  function reconnectCompose(handle: string, link: string, unsub: string) {
    const subject = "Your Caldera city stopped updating: reconnect GitHub";
    const html = shell("Your city stopped updating", `<p style="margin:0 0 12px">GitHub's sign-in for Caldera expired on your account, so your city at <a href="${esc(hub)}/@${esc(handle)}/" style="color:#6E4FE0">caldera.social/@${esc(handle)}</a> stopped picking up new repos and commits. Your page and city are still there.</p><p style="margin:0 0 12px">One click reconnects it:</p><p style="margin:18px 0"><a href="${esc(link)}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">Reconnect GitHub</a></p><p style="margin:0 0 12px;color:#55525E;font-size:13px">Read-only, same as before: your public GitHub profile and email. Caldera can't see your code or private repos.</p><p style="margin:16px 0 0;color:#8A8794;font-size:12px">This is a one-time email. <a href="${esc(unsub)}" style="color:#8A8794">Don't email me again</a>. Caldera is run by ${POSTAL}.</p>`);
    const text = ascii(`GitHub's sign-in for Caldera expired on your account, so your city at ${hub}/@${handle}/ stopped picking up new repos and commits. Your page and city are still there.\n\nReconnect GitHub (one click): ${link}\n\nRead-only, same as before: your public GitHub profile and email. Caldera can't see your code or private repos.\n\n--\nThis is a one-time email. Don't email me again: ${unsub}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`);
    return { subject, html, text };
  }
  async function sendReconnect(owner: string, handle: string): Promise<boolean> {
    const to = reconnectTo(owner); if (!to) return false;
    const id = crypto.randomBytes(18).toString("base64url"), unsub = `${hub}/v1/email/invite-unsub?t=${id}`;
    q("INSERT INTO oneoff_mail VALUES (?,?,?,?,?)").run(id, "reconnect", owner, hashOf(to), new Date().toISOString());
    const m = reconnectCompose(handle, `${hub}/auth/github?back=${encodeURIComponent(`/@${handle}/`)}`, unsub);
    await send({ to, src: "email-reconnect", subject: m.subject, html: m.html, text: m.text, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    return true;
  }

  // ---- one Obsidian reconnect email (engine action ret-caldera-obsidian-reconnect-mail, 12-07): the vault stopped syncing
  // for 7+ days. Same layout, address rules and unsubscribe as the GitHub reconnect email above.
  function obsReconnectCompose(handle: string, days: number, link: string, unsub: string) {
    const subject = "Your Caldera page stopped updating: open Obsidian to turn it back on";
    const html = shell("Your page stopped updating", `<p style="margin:0 0 12px">Your vault last synced with Caldera ${days} days ago, so your page at <a href="${esc(hub)}/@${esc(handle)}/" style="color:#6E4FE0">caldera.social/@${esc(handle)}</a> stopped picking up new notes and your city stopped growing. Your page and city are still there.</p><p style="margin:0 0 12px">Caldera syncs while Obsidian is open with the Caldera plugin on. One tap opens Obsidian and syncs it:</p><p style="margin:18px 0"><a href="${esc(link)}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">Open Obsidian and sync</a></p><p style="margin:0 0 12px;color:#55525E;font-size:13px">Nothing changed? In Obsidian, open Settings, then Community plugins, and turn Caldera on.</p><p style="margin:16px 0 0;color:#8A8794;font-size:12px">This is a one-time email. <a href="${esc(unsub)}" style="color:#8A8794">Don't email me again</a>. Caldera is run by ${POSTAL}.</p>`);
    const text = ascii(`Your vault last synced with Caldera ${days} days ago, so your page at ${hub}/@${handle}/ stopped picking up new notes and your city stopped growing. Your page and city are still there.\n\nCaldera syncs while Obsidian is open with the Caldera plugin on. Open Obsidian and sync (one tap): ${link}\n\nNothing changed? In Obsidian, open Settings, then Community plugins, and turn Caldera on.\n\n--\nThis is a one-time email. Don't email me again: ${unsub}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`);
    return { subject, html, text };
  }
  async function sendObsReconnect(owner: string, handle: string, days: number): Promise<boolean> {
    const to = reconnectTo(owner); if (!to) return false;
    const id = crypto.randomBytes(18).toString("base64url"), unsub = `${hub}/v1/email/invite-unsub?t=${id}`;
    q("INSERT INTO oneoff_mail VALUES (?,?,?,?,?)").run(id, "obsreconnect", owner, hashOf(to), new Date().toISOString());
    const m = obsReconnectCompose(handle, days, `${hub}/o/open?src=obsreconnect`, unsub);
    const ok = (await send({ to, src: "email-obs-reconnect", subject: m.subject, html: m.html, text: m.text, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } })) !== false;
    return ok;
  }

  // ---- first hello (engine action fe-cal-first-hello-mail, 12-07, lifemail.ts): a member who never sent a message gets ONE
  // mail naming up to 2 map neighbours who share a tag, each with a say-hi link. Same address rules and unsubscribe as above.
  function helloCompose(a: { people: { handle: string; name: string; tags: string[] }[] }, unsub: string) {   // Fable design 12-07
    const nm = (p: { handle: string; name: string }) => p.name && p.name !== p.handle ? `${p.name} (@${p.handle})` : `@${p.handle}`;
    const short = (p: { handle: string; name: string }) => nm(p).replace(/ \(@.*$/, ""), named = (p: { handle: string; name: string }) => !!p.name && p.name !== p.handle;
    const link = (h: string) => `${hub}/messages/@${h}?src=hellomail`, two = a.people.length > 1;
    const subject = ascii(two ? `${short(a.people[0])} and ${short(a.people[1])} are next to your city on Caldera` : `${short(a.people[0])} is next to your city, also into ${a.people[0].tags[0]}`);
    const rows = a.people.map(p => `<tr><td style="padding:12px 0;border-top:1px solid #E7E4EE;vertical-align:middle"><span style="font-weight:600;color:#111113">${esc(named(p) ? p.name : `@${p.handle}`)}</span>${named(p) ? ` <span style="color:#55525E;font-size:13px">@${esc(p.handle)}</span>` : ""}<br><span style="color:#55525E;font-size:13px">Also into <span style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;color:#24222B">${esc(p.tags.join(", "))}</span></span></td><td style="padding:12px 0 12px 12px;border-top:1px solid #E7E4EE;text-align:right;white-space:nowrap;vertical-align:middle"><a href="${esc(link(p.handle))}" style="display:inline-block;padding:8px 16px;border-radius:999px;background:#6E4FE0;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px">Say hi</a></td></tr>`).join("");
    const lead = `${two ? "These two build" : "This person builds"} right beside you on the Caldera map and share${two ? "" : "s"} your tags.`;
    const html = shell("Next to your city", `<p style="margin:0 0 16px">${lead}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 16px;border-bottom:1px solid #E7E4EE">${rows}</table><p style="margin:0 0 12px;color:#55525E;font-size:13px">One line is enough. Say what you are building this week.</p><p style="margin:16px 0 0;color:#8A8794;font-size:12px">This is a one-time email. <a href="${esc(unsub)}" style="color:#8A8794">Don't email me again</a>. Caldera is run by ${POSTAL}.</p>`);
    const text = ascii(`${lead}\n\n${a.people.map(p => `${nm(p)}, also into ${p.tags.join(", ")}\nSay hi: ${link(p.handle)}`).join("\n\n")}\n\nOne line is enough. Say what you are building this week.\n\n--\nThis is a one-time email. Don't email me again: ${unsub}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`);
    return { subject, html, text };
  }
  async function sendHello(owner: string, a: { people: { handle: string; name: string; tags: string[] }[] }): Promise<boolean> {
    const to = reconnectTo(owner); if (!to || !a.people.length) return false;
    const id = crypto.randomBytes(18).toString("base64url"), unsub = `${hub}/v1/email/invite-unsub?t=${id}`;
    q("INSERT INTO oneoff_mail VALUES (?,?,?,?,?)").run(id, "hello", owner, hashOf(to), new Date().toISOString());
    const m = helloCompose(a, unsub);
    const ok = (await send({ to, src: "email-hello", subject: m.subject, html: m.html, text: m.text, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } })) !== false;
    return ok;
  }
  // ---- kudos received (engine action ret-caldera-kudos-received-mail, 12-07, lifemail.ts): confirmed summary address only
  // (email on), at most one a day; who sent it and one tap to say thanks in their conversation.
  function kudosCompose(a: { from: string; fromName: string; n: number }, unsub: string) {   // Fable design 12-07
    const who = a.fromName && a.fromName !== a.from ? a.fromName : `@${a.from}`, link = `${hub}/messages/@${a.from}?src=kudosmail`;
    const subject = ascii(a.n > 1 ? `${who} gave you kudos on Caldera (${a.n} today)` : `${who} gave you kudos on Caldera`);
    const lead = a.n > 1 ? `You got ${a.n} kudos on Caldera today. The newest is from` : "Your Caldera page got kudos today from";
    const html = shell(esc(`${who} gave you kudos`), `<p style="margin:0 0 16px">${lead}:</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 16px;border-top:1px solid #E7E4EE;border-bottom:1px solid #E7E4EE"><tr><td style="padding:12px 0;vertical-align:middle"><a href="${esc(hub)}/@${esc(a.from)}/" style="font-weight:600;color:#111113;text-decoration:none">${esc(who)}</a>${who !== `@${a.from}` ? ` <span style="color:#55525E;font-size:13px">@${esc(a.from)}</span>` : ""}<br><a href="${esc(hub)}/@${esc(a.from)}/" style="color:#6E4FE0;font-size:13px">See their city</a></td><td style="padding:12px 0 12px 12px;text-align:right;white-space:nowrap;vertical-align:middle"><a href="${esc(link)}" style="display:inline-block;padding:8px 16px;border-radius:999px;background:#6E4FE0;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px">Say thanks</a></td></tr></table><p style="margin:0 0 12px;color:#55525E;font-size:13px">The button opens your conversation with ${esc(who)}. One line is enough. A reply to this email does not reach them.</p><p style="margin:16px 0 0;color:#8A8794;font-size:12px">At most one of these a day. <a href="${esc(unsub)}" style="color:#8A8794">Stop these emails</a>. Caldera is run by ${POSTAL}.</p>`);
    const text = ascii(`${lead} ${who} (${hub}/@${a.from}/).\n\nSay thanks: ${link}\n\nThe link opens your conversation with ${who}. One line is enough. A reply to this email does not reach them.\n\n--\nAt most one of these a day. Stop these emails: ${unsub}\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`);
    return { subject, html, text };
  }
  async function sendKudos(owner: string, a: { from: string; fromName: string; n: number }): Promise<boolean> {
    const r = row(owner), to = r && r.confirmed ? addr(r) : "";
    if (!to || suppressed(to)) return false;
    const unsub = unsubUrl(r.token), m = kudosCompose(a, unsub);
    const ok = (await send({ to, src: "email-kudos", subject: m.subject, html: m.html, text: m.text, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } })) !== false;
    return ok;
  }

  /** a plain one-off email in the Caldera shell (sign-up links, weekly update nudges) */
  async function note(m: { to: string; subject: string; title: string; html: string; text: string; headers?: Record<string, string>; src?: string }) {
    if (!m.to || suppressed(m.to)) return false;
    await send({ to: m.to, subject: ascii(m.subject), html: shell(esc(m.title), m.html), text: ascii(/450 S Melrose/.test(m.text) ? m.text : `${m.text}\n\n--\nCaldera is run by ${POSTAL}. Privacy: ${hub}/privacy`), headers: m.headers, src: m.src }); return true;
  }
  return { messagePing, sendRaw: (m: Mail) => send(m), /** the mail frame (title, inner HTML) */ shell: (title: string, inner: string) => shell(title, inner), /** the address notification mail goes to ("" = none) */ notifAddr: (owner: string) => reconnectTo(owner) || "", /** the one-click unsubscribe-from-all link for a member (null: no email row) */ unsubUrlOf: (owner: string) => { const r = row(owner); return r ? unsubUrl(r.token) : null; }, learnClick, learnGoal, learnPending, tokenClick, tokenStats, reconnectCompose, obsReconnectCompose, sendObsReconnect, helloCompose, sendHello, kudosCompose, sendKudos, reconnectTo: (owner: string) => !!reconnectTo(owner), marketedToday: (owner: string) => { const to = reconnectTo(owner); return !!to && (marketed(to) || !!ctx.paper?.(owner)); }, sendReconnect, note, subscribe, confirm, messageAlert, unsubToken, unsubscribe, status, runDigest, schedule, page, compose, isActive: (d: DigestData) => rank.active(d), hashOf, suggest, suggestion, promptFor, dismissPrompt, matches, hasConfirmed, sendSignin, sendInvite, inviteBlock, inviteUnsub, invitesToday: (inviter: string) => (q("SELECT COUNT(*) n FROM invites_sent WHERE inviter=? AND ts > ?").get(inviter, new Date(Date.now() - DAY).toISOString()) as any).n as number, inviteCap: INVITES_PER_DAY };
}
