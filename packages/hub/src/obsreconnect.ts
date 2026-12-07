/**
 * Obsidian reconnect mail (engine action ret-caldera-obsidian-reconnect-mail, 12-07). A member whose vault synced with
 * Caldera before, and has not synced for 7+ days (at most 60), gets ONE email from Caldera's own sender: your page stopped
 * updating, one tap opens Obsidian and syncs it. Once per member, ever; only to a confirmed or verified address that is not
 * suppressed; never the founder. Layout = the GitHub reconnect mail (email.ts). Every Signal: caldera (own funnel record),
 * pack caldera 12-07 feature_retention "Obsidian plugin active" (lift 2.84).
 * Events: ret_cal_obsidian_reconnect (sent), ret_cal_obsidian_reconnect_open (the tap, /o/open?src=obsreconnect).
 */
const DAY = 86_400_000;
export const QUIET_DAYS = 7, MAX_DAYS = 60;

type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
export interface ObsCtx {
  q: Q;
  founderId: () => string | null;
  /** send the mail (false: no reachable address) */
  /** this member already had today's Caldera marketing mail */
  held?: (owner: string) => boolean;
  send: (owner: string, handle: string, days: number) => Promise<boolean>;
  count: (owner: string, step: string, detail: string) => void;
  now?: () => number;
}

export function obsModule(c: ObsCtx) {
  const q = c.q, now = () => (c.now ? c.now() : Date.now());
  q("CREATE TABLE IF NOT EXISTS vault_seen (owner TEXT PRIMARY KEY, ts TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS obs_reconnect (owner TEXT PRIMARY KEY, ts TEXT, days INTEGER, sent INTEGER)").run();
  const memo = new Map<string, number>();
  /** the plugin talked to the hub (at most one write per member per 10 minutes) */
  function seen(owner: string) {
    const t = now(); if ((memo.get(owner) || 0) > t - 600_000) return; if (memo.size > 5000) memo.clear(); memo.set(owner, t);
    try { q("INSERT INTO vault_seen VALUES (?,?) ON CONFLICT(owner) DO UPDATE SET ts=excluded.ts").run(owner, new Date(t).toISOString()); } catch { /* never breaks a request */ }
  }
  /** members due a mail now: had a vault sync, last one 7-60 days ago, never mailed */
  function due(): { id: string; handle: string; last: number; days: number }[] {
    const t = now(), f = c.founderId();
    const rows = q(`SELECT p.id, p.handle, p.updated,
        (SELECT MAX(day) FROM member_days d WHERE d.owner=p.id AND d.via='obsidian') od,
        (SELECT ts FROM vault_seen v WHERE v.owner=p.id) vs
      FROM profiles p WHERE p.handle IS NOT NULL AND NOT EXISTS (SELECT 1 FROM obs_reconnect o WHERE o.owner=p.id)
        AND (EXISTS (SELECT 1 FROM member_days d WHERE d.owner=p.id AND d.via='obsidian') OR EXISTS (SELECT 1 FROM vault_seen v WHERE v.owner=p.id))`).all() as any[];
    const out: { id: string; handle: string; last: number; days: number }[] = [];
    for (const r of rows) {
      if (r.id === f) continue;
      const last = Math.max(Date.parse(r.od ? r.od + "T23:59:59Z" : "") || 0, Date.parse(r.vs || "") || 0, Date.parse(r.updated || "") || 0);
      const days = Math.floor((t - last) / DAY);
      if (last && days >= QUIET_DAYS && days <= MAX_DAYS) out.push({ id: r.id, handle: r.handle, last, days });
    }
    return out.sort((a, b) => b.last - a.last);   // the most recent first: the likeliest to come back
  }
  /** one pass: at most `max` mails; returns how many went out */
  async function sweep(max = 20): Promise<number> {
    let n = 0;
    for (const m of due()) {
      if (n >= max) break;
      if (c.held?.(m.id)) continue;   // today's slot is used: asked again next run
      q("INSERT OR IGNORE INTO obs_reconnect VALUES (?,?,?,0)").run(m.id, new Date(now()).toISOString(), m.days);   // before sending: never twice
      let ok = false; try { ok = await c.send(m.id, m.handle, m.days); } catch (e: any) { console.error("[obsreconnect]", e?.message); }
      if (ok) { q("UPDATE obs_reconnect SET sent=1 WHERE owner=?").run(m.id); c.count(m.id, "ret_cal_obsidian_reconnect", String(m.days)); n++; }
      else if (c.held?.(m.id)) q("DELETE FROM obs_reconnect WHERE owner=? AND sent=0").run(m.id);   // refused on the daily cap: still due
    }
    return n;
  }
  return { seen, due, sweep };
}
