/**
 * Browser alerts for new messages (daily feature ret-caldera-web-push-messages, 12-06). A member turns them on from a
 * conversation right after they send a message (or from the Messages list). A new message from someone waits 2 minutes
 * (a member who reads it in that time gets nothing), then sends one alert, only 09:00-19:59 in the member's time (a
 * message at night waits for the morning), at most 3 in 24 hours, and one per sender until the member reads that
 * sender's messages. The alert names the sender and never carries the message text (messages are sealed at rest;
 * a lock screen shows no private words). No email. Every Signal: ngl (web push "get notified when @x replies", asked
 * right after the member sends), ha-return-audit-2026-11-22 (ask only after the member's own tap).
 * Events: ret_cal_push_optin (first time on), ret_cal_push_sent, ret_cal_push_open (?src=mpush), ret_cal_push_ask_view.
 */
import { daytime } from "./neighbourpush";

export const WAIT_MS = 2 * 60_000;
export const DAY_CAP = 3;
const DAY = 86_400_000;

type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
export interface MsgPushCtx {
  q: Q;
  push: { msgOn: (owner: string) => boolean; sendTo: (owner: string, w: { title: string; body: string; url: string; tag: string }) => Promise<number> };
  /** handle of a member (null when gone) */
  handleOf: (id: string) => string | null;
  /** unread messages from `sender` to `owner`: the oldest one's ts, or null when all are read */
  oldestUnread: (owner: string, sender: string) => string | null;
  /** senders who never cause an alert (the Caldera team account) */
  skip?: (sender: string) => boolean;
  count: (owner: string, step: string, detail: string) => void;
  now?: () => number;
}

export function alertWords(handle: string, request: boolean): { title: string; body: string; url: string; tag: string } {
  return request
    ? { title: `@${handle} wants to message you`, body: "Open Caldera to read it and accept or ignore.", url: `/messages/@${handle}?src=mpush`, tag: "msg:" + handle }
    : { title: `@${handle} sent you a message`, body: "Open Caldera to read it and reply.", url: `/messages/@${handle}?src=mpush`, tag: "msg:" + handle };
}

export function msgPushModule(c: MsgPushCtx) {
  const q = c.q, now = () => (c.now ? c.now() : Date.now());
  q("CREATE TABLE IF NOT EXISTS push_msgq (owner TEXT, sender TEXT, req INTEGER, ts TEXT, PRIMARY KEY (owner, sender))").run();
  q("CREATE TABLE IF NOT EXISTS push_msglog (owner TEXT, sender TEXT, ts TEXT)").run();
  q("CREATE INDEX IF NOT EXISTS push_msglog_o ON push_msglog(owner, ts)").run();

  /** a message was delivered (not to a blocker): queue one alert for its sender, unless one already covers the unread ones */
  function delivered(owner: string, sender: string, request: boolean) {
    if (c.skip?.(sender) || !c.push.msgOn(owner)) return;
    const oldest = c.oldestUnread(owner, sender);
    const last = q("SELECT MAX(ts) t FROM push_msglog WHERE owner=? AND sender=?").get(owner, sender) as any;
    if (oldest && last?.t && last.t >= oldest) return;   // already alerted about these unread messages
    q("INSERT INTO push_msgq VALUES (?,?,?,?) ON CONFLICT(owner, sender) DO UPDATE SET req=excluded.req").run(owner, sender, request ? 1 : 0, new Date(now()).toISOString());
  }

  /** send the alerts that are due; returns how many went out */
  async function flush(): Promise<number> {
    const t = now(), due = new Date(t - WAIT_MS).toISOString();
    const rows = q("SELECT owner, sender, req, ts FROM push_msgq WHERE ts <= ? ORDER BY ts").all(due) as any[];
    let sent = 0;
    for (const r of rows) { try {
      const drop = () => q("DELETE FROM push_msgq WHERE owner=? AND sender=?").run(r.owner, r.sender);
      if (!c.push.msgOn(r.owner) || !c.oldestUnread(r.owner, r.sender)) { drop(); continue; }   // off, or already read
      const h = c.handleOf(r.sender); if (!h) { drop(); continue; }
      const tz = (q("SELECT MAX(tz) tz FROM push_subs WHERE owner=?").get(r.owner) as any)?.tz;
      if (!daytime(t, tz)) continue;   // quiet hours: waits for 09:00
      const n = (q("SELECT COUNT(*) n FROM push_msglog WHERE owner=? AND ts > ?").get(r.owner, new Date(t - DAY).toISOString()) as any).n;
      if (n >= DAY_CAP) continue;      // 3 in 24 hours: waits
      drop();
      q("INSERT INTO push_msglog VALUES (?,?,?)").run(r.owner, r.sender, new Date(t).toISOString());
      if (await c.push.sendTo(r.owner, alertWords(h, !!r.req))) { sent++; c.count(r.owner, "ret_cal_push_sent", r.req ? "request" : "message"); }
    } catch (e: any) { console.error("[push] message", e?.message); } }
    return sent;
  }
  return { delivered, flush };
}
