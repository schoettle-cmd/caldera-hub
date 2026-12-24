/**
 * Email notifications by type (Studio order cal-product-email-notif-v1, 12-11; member feedback #321).
 *
 * One prefs panel (/settings#email-prefs), one on/off row per type:
 *   messages  someone messages me     (the existing DM email pref, msg_prefs, reused as is)
 *   replies   someone replies to my post or comment   (new; opt-in, default off)
 *   updates   Caldera product and season news, at most once a week (the weekly "What's new" email, featuremail.ts;
 *             off = that email's own opt-out, on = added to its list; default off for a member not on that list)
 * Replies are queued as they happen and sent in one batch: at most 1 mail per member per hour.
 * Sender: Caldera <inbox@caldera.social>. Every mail: a one-click link that turns off only its own type (signed, GET shows a
 * button because mail scanners prefetch links, POST turns it off, also the RFC 8058 one-click POST), a List-Unsubscribe
 * header, and a link to the panel. Quoted text goes through the privacy filter (no links, addresses, keys or numbers).
 * Event tag cal_email_notif_v1: pref:<type>:on|off, sent:replies, off:<type> (one-click), click:<type> (src=notif-<type>).
 * Logs counts only.
 */
import crypto from "node:crypto";
import type http from "node:http";
import type { Mail } from "./email";

export const NOTIF_TAG = "cal_email_notif_v1";
export const NOTIF_FROM = "Caldera <inbox@caldera.social>";
export const NOTIF_TYPES = ["messages", "replies", "updates"] as const;
export type NType = typeof NOTIF_TYPES[number];
export const REPLY_GAP_MS = 60 * 60_000;      // at most one reply mail per member per hour
const QUEUE_MAX_AGE_MS = 7 * 86_400_000;       // a reply older than a week is not mailed any more
const BATCH_SHOW = 5;

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
export interface NotifCtx {
  q: Q;
  hub: string;
  /** HMAC of a string (hex) */ sign: (s: string) => string;
  /** the member's mail address for these emails ("" = none, or suppressed) */ addr: (owner: string) => string;
  /** a member's public handle and display name (null: gone) */ profile: (id: string) => { handle: string; name?: string } | null;
  send?: (m: Mail) => Promise<unknown>;
  /** the existing DM email pref */ msg: { off: (owner: string) => boolean; set: (owner: string, on: boolean) => void };
  /** the weekly product news email (featuremail.ts) */ news: { on: (owner: string) => boolean; set: (owner: string, on: boolean) => void };
  /** the postal line for the text part */ postal?: string;
  /** a page in the site's look */ page: (title: string, html: string) => string;
  /** count an event under NOTIF_TAG (req when there is one) */ track: (req: http.IncomingMessage | null, detail: string, owner: string) => void;
  now?: () => number;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const ascii = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...");

/** quoted member text in a mail: plain text, no links, mail addresses, key-like strings or phone numbers, at most 160 chars */
export function quoteSafe(v: unknown, max = 160): string {
  let s = String(v ?? "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, " ");
  s = s.replace(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g, "[removed]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[removed]")
    .replace(/\b(?:[\w-]+\.)+(?:com|net|org|io|dev|app|ai|co|me|xyz|social|sh|ly|gg)(?:\/\S*)?\b/gi, "[removed]")
    .replace(/\b(?=[A-Za-z0-9_\-]*\d)(?=[A-Za-z0-9_\-]*[A-Za-z])[A-Za-z0-9_\-]{20,}\b/g, "[removed]")
    .replace(/\b[A-Za-z0-9_\-]{24,}\b/g, "[removed]")
    .replace(/\+?\d[\d\s().-]{8,}\d/g, "[removed]");
  s = s.replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 3).trimEnd() + "..." : s;
}

export interface ReplyItem { actor: string; kind: "cr" | "cm"; post: string; cid: string; text: string; ts: number }

const QUOTE = "margin:0 0 16px;padding:12px 14px;border-left:3px solid #6E4FE0;background:#F7F5FC;color:#24222B;overflow-wrap:anywhere;word-break:break-word";
const PILL = "display:inline-block;padding:11px 20px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600";
const FOOT = "color:#8A8794;font-size:12.5px;margin:0";

/** the reply email (Fable design 12-11). `items` newest first; returns the title and inner HTML for shell(title, body) (no third arg). */
export function replyMail(hub: string, items: { handle: string; name?: string; kind: "cr" | "cm"; url: string; text: string }[], off: string, prefs: string, postal = "") {
  const n = items.length, one = n === 1 ? items[0]! : null;
  const act = (it: { kind: string }) => it.kind === "cm" ? "commented on your post" : "replied to your comment";
  const subject = one ? `@${one.handle} ${act(one)}` : `${n} new replies on Caldera`;
  const title = one ? subject : `${n} new replies`;
  const shown = items.slice(0, BATCH_SHOW), more = n - shown.length;
  const item = (it: typeof items[0]) => (one ? "" : `<p style="margin:0 0 6px;color:#55525E;font-size:13.5px"><b style="color:#111113">@${esc(it.handle)}</b> ${act(it)} &middot; <a href="${esc(it.url)}" style="color:#6E4FE0">See it</a></p>`)
    + `<p style="${QUOTE}">${esc(it.text)}</p>`;
  const btn = one ? { href: one.url, label: "Reply on Caldera" } : { href: `${hub}/feed`, label: "See all replies" };
  const reach = one ? `@${one.handle}` : "them";
  const body = shown.map(item).join("")
    + (more > 0 ? `<p style="margin:0 0 16px;color:#55525E;font-size:13.5px">And ${more} more on Caldera.</p>` : "")
    + `<p style="margin:18px 0"><a href="${esc(btn.href)}" style="${PILL}">${btn.label}</a></p>`
    + `<p style="${FOOT}">Replying to this email doesn't reach ${esc(reach)}.</p>`
    + `<p style="${FOOT}"><a href="${esc(off)}" style="color:#8A8794">Stop reply emails</a> (one click)</p>`
    + `<p style="${FOOT}"><a href="${esc(prefs)}" style="color:#8A8794">Manage email settings</a></p>`;
  const tItem = (it: typeof items[0]) => one ? `"${it.text}"` : `@${it.handle} ${act(it)}:\n"${it.text}"\n${it.url}`;
  const text = ascii(`${one ? `${title} on Caldera` : subject}\n\n${shown.map(tItem).join("\n\n")}${more > 0 ? `\n\nAnd ${more} more on Caldera.` : ""}\n\n${btn.label}: ${btn.href}\n\nReplying to this email doesn't reach ${reach}.\n--\nStop reply emails: ${off}\nManage email settings: ${prefs}${postal ? `\nCaldera is run by ${postal}. Privacy: ${hub}/privacy` : ""}`);
  return { subject: ascii(subject), title, body, text };
}

const PANEL_CSS = `.np-note{margin:10px 0 0;font-size:13.5px;color:var(--text-muted,#9A9AA6)}
.conn-row>.np-row{cursor:pointer;list-style:none;display:flex;align-items:center;gap:12px;padding:14px 16px}
.np-sw{position:relative;flex:none;width:48px;height:28px}
.np-sw input{position:absolute;inset:-8px -2px;width:calc(100% + 4px);height:calc(100% + 16px);margin:0;opacity:0;cursor:pointer}
.np-sw i{display:block;width:48px;height:28px;border-radius:999px;background:#8A8A94;transition:background .15s ease}
.np-sw i::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s ease}
.np-sw input:checked+i{background:#6E4FE0}
.np-sw input:checked+i::after{transform:translateX(20px)}
.np-sw input:focus-visible+i{outline:2px solid var(--accent-text,#B9A6FF);outline-offset:2px}
.np-sw input[aria-busy="true"]+i{opacity:.6}
.np-st{min-height:20px;margin:-6px 2px 0;font-size:13px;color:#3FB97F}
.np-st.is-err{color:#F0716A}
@media (prefers-reduced-motion:reduce){.np-sw i,.np-sw i::after{transition:none}}
@media (forced-colors:active){.np-sw i{border:1px solid ButtonText}.np-sw i::after{background:ButtonText}.np-sw input:checked+i{background:Highlight}}`;
const PANEL_JS = `(function(){var box=document.getElementById('email-prefs');if(!box)return;var st=document.getElementById('np-st'),t=0;
var names={messages:'Message',replies:'Reply',updates:'Update'};
function say(msg,err){clearTimeout(t);st.textContent=msg;st.className='np-st'+(err?' is-err':'');if(!err)t=setTimeout(function(){st.textContent=''},4000)}
box.addEventListener('change',function(e){var i=e.target;if(!i||!i.matches('input[data-type]'))return;var on=i.checked,type=i.getAttribute('data-type');
i.setAttribute('aria-busy','true');
fetch('/v1/notif/prefs',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({type:type,on:on})})
.then(function(r){return r.ok?r.json():null}).then(function(j){if(!j||!j.ok)throw 0;say('Saved. '+names[type]+' emails are '+(on?'on':'off')+'.')})
.catch(function(){i.checked=!on;say('Could not save. Try again.',true)})
.then(function(){i.removeAttribute('aria-busy')})})})();`;
const ROWS: [NType, string, string][] = [["messages", "Messages", "When someone messages you."], ["replies", "Replies", "When someone replies to your post or comment."], ["updates", "Updates", "Caldera product and season news. At most once a week."]];
/** the /settings "Email" section (Fable design 12-11): one switch per type; the address is never shown in full */
export function panelHtml(on: Record<NType, boolean>, hasAddr: boolean): string {
  const row = ([t, name, help]: [NType, string, string]) => `<div class="conn-row"><label class="np-row" for="np-${t}"><span class="conn-t"><b id="np-l-${t}">${name}</b><span id="np-d-${t}">${help}</span></span><span class="np-sw"><input type="checkbox" role="switch" id="np-${t}" data-type="${t}" aria-labelledby="np-l-${t}" aria-describedby="np-d-${t}"${on[t] ? " checked" : ""}><i aria-hidden="true"></i></span></label></div>`;
  return `<style>${PANEL_CSS}</style><section id="email-prefs" aria-labelledby="email-settings"><h2 class="set-h" id="email-settings">Email</h2><p class="set-sub">Choose which emails Caldera sends you.</p>`
    + (hasAddr ? "" : `<p class="np-note">No email address on file. <a href="#email">Add one</a> to get these.</p>`)
    + `<div class="conn">${ROWS.map(row).join("")}</div><p class="np-st" id="np-st" role="status" aria-live="polite"></p></section><script>${PANEL_JS}</script>`;
}

export function notifMail(c: NotifCtx) {
  const { q } = c, hub = c.hub.replace(/\/$/, ""), now = c.now || Date.now;
  q("CREATE TABLE IF NOT EXISTS notif_prefs (owner TEXT, type TEXT, val INTEGER, ts INTEGER, PRIMARY KEY (owner, type))").run();
  q("CREATE TABLE IF NOT EXISTS notif_queue (owner TEXT, actor TEXT, kind TEXT, post TEXT, cid TEXT, body TEXT, ts INTEGER, sent INTEGER)").run();
  q("CREATE INDEX IF NOT EXISTS notif_queue_owner ON notif_queue (owner, sent)").run();
  q("CREATE TABLE IF NOT EXISTS notif_sent (owner TEXT, type TEXT, ts INTEGER, PRIMARY KEY (owner, type))").run();

  const stored = (owner: string, t: NType) => (q("SELECT val FROM notif_prefs WHERE owner=? AND type=?").get(owner, t) as any)?.val as number | undefined;
  function prefs(owner: string): Record<NType, boolean> {
    return { messages: !c.msg.off(owner), replies: stored(owner, "replies") === 1, updates: c.news.on(owner) };
  }
  function setPref(owner: string, t: NType, on: boolean) {
    q("INSERT INTO notif_prefs VALUES (?,?,?,?) ON CONFLICT(owner, type) DO UPDATE SET val=excluded.val, ts=excluded.ts").run(owner, t, on ? 1 : 0, now());
    if (t === "messages") c.msg.set(owner, on);
    if (t === "updates") c.news.set(owner, on);
    if (t === "replies" && !on) q("DELETE FROM notif_queue WHERE owner=? AND sent=0").run(owner);
  }
  /** members who turned updates on here (the news list adds them) */
  const updatesOptIns = () => (q("SELECT owner FROM notif_prefs WHERE type='updates' AND val=1").all() as any[]).map(r => r.owner as string);

  const sig = (t: NType, owner: string) => c.sign(`notif-off:${t}:${owner}`).slice(0, 32);
  const offUrl = (t: NType, owner: string) => `${hub}/v1/notif/off?t=${t}&o=${encodeURIComponent(owner)}&s=${sig(t, owner)}`;
  const prefsUrl = `${hub}/settings#email-prefs`;

  /** a reply to a member's comment (cr) or a comment on their post (cm): queued only when reply emails are on */
  function queueReply(to: string, it: Omit<ReplyItem, "ts" | "text"> & { text: string }) {
    if (to === it.actor || stored(to, "replies") !== 1) return false;
    q("INSERT INTO notif_queue VALUES (?,?,?,?,?,?,?,0)").run(to, it.actor, it.kind, it.post, it.cid, quoteSafe(it.text), now());
    return true;
  }

  let busy = false;
  /** one pass: each member with waiting replies, reply emails on, an address and no reply mail in the last hour gets one */
  async function sweep(): Promise<{ sent: number; skipped: number }> {
    if (busy || !c.send) return { sent: 0, skipped: 0 }; busy = true;
    let sent = 0, skipped = 0;
    try {
      const t = now();
      q("DELETE FROM notif_queue WHERE ts < ?").run(t - QUEUE_MAX_AGE_MS);
      for (const { owner } of q("SELECT DISTINCT owner FROM notif_queue WHERE sent=0").all() as any[]) {
        if (stored(owner, "replies") !== 1) { q("DELETE FROM notif_queue WHERE owner=? AND sent=0").run(owner); skipped++; continue; }
        const last = (q("SELECT ts FROM notif_sent WHERE owner=? AND type='replies'").get(owner) as any)?.ts || 0;
        if (t - last < REPLY_GAP_MS) continue;
        const to = c.addr(owner); if (!to) { q("UPDATE notif_queue SET sent=1 WHERE owner=? AND sent=0").run(owner); skipped++; continue; }
        const rows = q("SELECT rowid, * FROM notif_queue WHERE owner=? AND sent=0 ORDER BY ts DESC").all(owner) as any[];
        const items = rows.map(r => { const p = c.profile(r.actor); return p ? { handle: p.handle, name: p.name, kind: r.kind, url: `${hub}/feed/p/${r.post}#c-${r.cid}`, text: r.body } : null; }).filter(Boolean) as any[];
        q("UPDATE notif_queue SET sent=1 WHERE owner=? AND sent=0").run(owner);   // before sending: a failure never repeats every minute
        if (!items.length) { skipped++; continue; }
        q("INSERT INTO notif_sent VALUES (?,?,?) ON CONFLICT(owner, type) DO UPDATE SET ts=excluded.ts").run(owner, "replies", t);
        const off = offUrl("replies", owner), m = replyMail(hub, items, off, prefsUrl, c.postal);
        try {
          await c.send({ to, src: "email-notif-replies", from: NOTIF_FROM, subject: m.subject, html: shellOf(esc(m.title), m.body), text: m.text,
            headers: { "List-Unsubscribe": `<${off}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } as Mail);
          sent++; c.track(null, "sent:replies", owner);
        } catch (e: any) { console.error("reply email", e?.message); }
      }
    } finally { busy = false; }
    if (sent || skipped) console.log(`reply emails: sent ${sent}, skipped ${skipped}`);
    return { sent, skipped };
  }
  let shellOf = (title: string, body: string) => `<h1>${title}</h1>${body}`;

  /** routes: POST /v1/notif/prefs {type,on} (signed in), GET|POST /v1/notif/off (signed link) */
  async function route(req: http.IncomingMessage, res: http.ServerResponse, url: URL, p: string, me: string | null, body: () => Promise<any>, json: (res: http.ServerResponse, s: number, b: unknown) => void): Promise<boolean> {
    if (p === "/v1/notif/prefs" && req.method === "POST") {
      if (!me) { json(res, 401, { error: "Sign in first." }); return true; }
      const b = await body().catch(() => null), t = String(b?.type || "") as NType;
      if (!NOTIF_TYPES.includes(t)) { json(res, 400, { error: "unknown type" }); return true; }
      const on = !!b?.on; setPref(me, t, on); c.track(req, `pref:${t}:${on ? "on" : "off"}`, me);
      json(res, 200, { ok: true, type: t, on, prefs: prefs(me), email: !!c.addr(me) }); return true;
    }
    if (p === "/v1/notif/off" && (req.method === "GET" || req.method === "POST")) {
      const t = String(url.searchParams.get("t") || "") as NType, o = String(url.searchParams.get("o") || ""), s = String(url.searchParams.get("s") || "");
      const ok = NOTIF_TYPES.includes(t) && !!o && Buffer.byteLength(s) === 32 && s.length === 32 && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sig(t, o)));
      res.writeHead(ok ? 200 : 400, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" });
      if (!ok) { res.end(c.page("Link not valid", `<p>This link isn't valid. You can change your emails in <a href="/settings#email-prefs">Settings</a>.</p>`)); return true; }
      const label = { messages: "message", replies: "reply", updates: "update" }[t];
      if (req.method === "GET") { res.end(c.page(`Stop ${label} emails`, `<form method="post" action="/v1/notif/off?t=${t}&amp;o=${encodeURIComponent(o)}&amp;s=${s}"><p>Stop ${label} emails from Caldera. Other emails stay as they are.</p><button class="btn" type="submit">Stop ${label} emails</button></form><p><a href="/settings#email-prefs">Manage email settings</a></p>`)); return true; }
      setPref(o, t, false); c.track(req, `off:${t}`, o);
      res.end(c.page("Done", `<p>No more ${label} emails. Turn them back on any time in <a href="/settings#email-prefs">Settings</a>.</p>`)); return true;
    }
    return false;
  }

  function erase(id: string) {
    q("DELETE FROM notif_prefs WHERE owner=?").run(id); q("DELETE FROM notif_queue WHERE owner=? OR actor=?").run(id, id); q("DELETE FROM notif_sent WHERE owner=?").run(id);
  }
  const counts = () => ({
    replies_on: (q("SELECT COUNT(*) n FROM notif_prefs WHERE type='replies' AND val=1").get() as any).n as number,
    updates_on: (q("SELECT COUNT(*) n FROM notif_prefs WHERE type='updates' AND val=1").get() as any).n as number,
    queued: (q("SELECT COUNT(*) n FROM notif_queue WHERE sent=0").get() as any).n as number,
  });

  const panel = (owner: string) => panelHtml(prefs(owner), !!c.addr(owner));
  return { panel, prefs, setPref, queueReply, sweep, route, erase, counts, offUrl, prefsUrl, updatesOptIns, setShell: (f: (t: string, b: string) => string) => { shellOf = f; } };
}
