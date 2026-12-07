/**
 * Two product lifecycle mails from Caldera's own sender (engine actions 12-07 h09). Layout = the reconnect mails (email.ts).
 * 1. First hello (fe-cal-first-hello-mail): a member who never sent a message gets ONE mail naming up to 2 people next to
 *    them on the world map who share a tag (build tags, GitHub topics, languages), with a "Say hi" link to each. Only real
 *    shared tags; nobody nearby with one = no mail. Events fe_cal_hello_mail_sent, fe_cal_hello_mail_click (?src=hellomail).
 * 2. Kudos received (ret-caldera-kudos-received-mail): a member who got kudos gets one mail the same day (at most one a day):
 *    who sent it, one tap to say thanks (their conversation). Events ret_cal_kudos_mail_sent, ret_cal_kudos_mail_open
 *    (?src=kudosmail). Armory gifts already send their own mail (giftmail.ts), so this covers kudos.
 * Every Signal: ngl (a named person and one reply link), co-star (a friend's real action is the reason to come back).
 */
const DAY = 86_400_000;
export const REACH = 20, HELLO_MIN_AGE_DAYS = 2;

type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
export interface Hello { handle: string; name: string; tags: string[] }
export interface LifeCtx {
  q: Q;
  order: () => string[];
  /** listed member by handle: { id, handle, name } or null */
  byHandle: (h: string) => { id: string; handle: string; name?: string } | null;
  profile: (id: string) => any;
  tags: (pr: any) => Set<string>;
  skip: (id: string) => boolean;
  /** this member already had today's Caldera marketing mail */
  held?: (owner: string) => boolean;
  sendHello: (owner: string, a: { name: string; people: Hello[] }) => Promise<boolean>;
  sendKudos: (owner: string, a: { name: string; from: string; fromName: string; n: number }) => Promise<boolean>;
  count: (owner: string, step: string, detail: string) => void;
  now?: () => number;
}

/** up to 2 people within REACH places who share a tag: most shared tags first, then the closest */
export function helloPick(order: string[], me: string, myTags: Set<string>, tagsOf: (h: string) => Set<string> | null, n = 2, reach = REACH): Hello[] {
  const i = order.indexOf(me); if (i < 0 || !myTags.size) return [];
  const c: { h: string; tags: string[]; d: number }[] = [];
  for (let d = 1; d <= reach; d++) for (const j of [i - d, i + d]) {
    const h = order[j]; if (!h || h === me) continue; const t = tagsOf(h); if (!t) continue;
    const shared = [...t].filter(x => myTags.has(x)); if (shared.length) c.push({ h, tags: shared.slice(0, 3), d });
  }
  return c.sort((a, b) => b.tags.length - a.tags.length || a.d - b.d).slice(0, n).map(x => ({ handle: x.h, name: x.h, tags: x.tags }));
}

export function lifeModule(c: LifeCtx) {
  const q = c.q, now = () => (c.now ? c.now() : Date.now());
  q("CREATE TABLE IF NOT EXISTS hello_mail (owner TEXT PRIMARY KEY, ts TEXT, sent INTEGER, people TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS kudos_mail (owner TEXT, day TEXT, ts TEXT, sender TEXT, PRIMARY KEY (owner, day))").run();

  /** members due the hello mail: never sent a message, joined 2+ days ago, never had this mail */
  function helloDue(): any[] {
    const hi = new Date(now() - HELLO_MIN_AGE_DAYS * DAY).toISOString();
    return (q(`SELECT p.id, p.handle, p.name FROM profiles p WHERE p.handle IS NOT NULL AND p.created <= ?
      AND NOT EXISTS (SELECT 1 FROM msg_messages m WHERE m.sender=p.id) AND NOT EXISTS (SELECT 1 FROM hello_mail h WHERE h.owner=p.id)
      ORDER BY p.created DESC`).all(hi) as any[]).filter(p => !c.skip(p.id));
  }
  async function helloSweep(max = 40): Promise<number> {
    const order = c.order(); let n = 0; const tc = new Map<string, Set<string> | null>();
    const tagsOf = (h: string) => { if (!tc.has(h)) { const p = c.byHandle(h); tc.set(h, p && !c.skip(p.id) ? c.tags(c.profile(p.id) || p) : null); } return tc.get(h)!; };
    for (const p of helloDue()) {
      if (n >= max) break;
      if (c.held?.(p.id)) continue;   // today's slot is used: asked again next run
      const people = helloPick(order, p.handle, c.tags(c.profile(p.id) || p), tagsOf);
      if (!people.length) continue;   // nobody nearby shares a tag: nothing true to say (asked again next run)
      for (const x of people) x.name = String(c.byHandle(x.handle)?.name || x.handle);
      q("INSERT OR IGNORE INTO hello_mail VALUES (?,?,0,?)").run(p.id, new Date(now()).toISOString(), people.map(x => x.handle).join(","));   // before sending: never twice
      let ok = false; try { ok = await c.sendHello(p.id, { name: String(p.name || ""), people }); } catch (e: any) { console.error("[hellomail]", e?.message); }
      if (ok) { q("UPDATE hello_mail SET sent=1 WHERE owner=?").run(p.id); c.count(p.id, "fe_cal_hello_mail_sent", String(people.length)); n++; }
      else if (c.held?.(p.id)) q("DELETE FROM hello_mail WHERE owner=? AND sent=0").run(p.id);   // refused on the daily cap: still due
    }
    return n;
  }

  /** kudos in the last 24 hours with no mail to that member today: one mail each, naming the newest sender */
  async function kudosSweep(): Promise<number> {
    const t = now(), day = new Date(t).toISOString().slice(0, 10), since = new Date(t - DAY).toISOString();
    const rows = q(`SELECT k.recipient, k.sender, k.ts FROM kudos k WHERE k.ts > ? AND k.sender <> k.recipient ORDER BY k.ts DESC`).all(since) as any[];
    const seen = new Set<string>(); let n = 0;
    for (const r of rows) {
      if (seen.has(r.recipient)) continue; seen.add(r.recipient);
      if (c.skip(r.recipient) || q("SELECT 1 FROM kudos_mail WHERE owner=? AND day=?").get(r.recipient, day)) continue;
      const last = q("SELECT MAX(ts) t FROM kudos_mail WHERE owner=?").get(r.recipient) as any; if (last?.t && last.t >= r.ts) continue;   // already told about these
      if (c.held?.(r.recipient)) continue;
      const me = c.profile(r.recipient), from = c.profile(r.sender); if (!me?.handle || !from?.handle) continue;
      const cnt = (q("SELECT COUNT(*) n FROM kudos WHERE recipient=? AND sender<>recipient AND ts > ?").get(r.recipient, last?.t && last.t > since ? last.t : since) as any).n as number;
      q("INSERT OR IGNORE INTO kudos_mail VALUES (?,?,?,?)").run(r.recipient, day, new Date(t).toISOString(), r.sender);
      let ok = false; try { ok = await c.sendKudos(r.recipient, { name: String(me.name || ""), from: from.handle, fromName: String(from.name || from.handle), n: cnt }); } catch (e: any) { console.error("[kudosmail]", e?.message); }
      if (ok) { c.count(r.recipient, "ret_cal_kudos_mail_sent", String(cnt)); n++; }
      else if (c.held?.(r.recipient)) q("DELETE FROM kudos_mail WHERE owner=? AND day=?").run(r.recipient, day);
    }
    return n;
  }
  return { helloDue, helloSweep, kudosSweep };
}
