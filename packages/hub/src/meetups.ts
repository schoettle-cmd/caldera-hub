/**
 * Meetup posts (daily feature caldera-meetup-posts, 12-06): a member posts a one-line meetup ("Coffee Thursday in
 * Berlin?"); other members tap "I'm in". Shown on /world to signed-in members, the viewer's city first. Only the
 * poster sees who is in. A meetup stays up 7 days; one open meetup per member. No email or push to anyone.
 * Events: meetup_post (detail = city slug), meetup_join (detail = meetup id).
 */
type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
export const MEETUP_DAYS = 7, MEETUP_MAX = 80;
export interface Meetup { id: number; owner: string; text: string; city: string; slug: string; ts: string; n: number; mine: boolean; in: boolean }

export function meetupStore(q: Q, now: () => number = Date.now) {
  q("CREATE TABLE IF NOT EXISTS meetups (id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, text TEXT NOT NULL, city TEXT, slug TEXT, ts TEXT NOT NULL, closed INTEGER NOT NULL DEFAULT 0)").run();
  q("CREATE TABLE IF NOT EXISTS meetup_in (meetup_id INTEGER NOT NULL, member TEXT NOT NULL, ts TEXT NOT NULL, PRIMARY KEY (meetup_id, member))").run();
  const since = () => new Date(now() - MEETUP_DAYS * 86400_000).toISOString();
  const open = (id: number) => q("SELECT * FROM meetups WHERE id=? AND closed=0 AND ts > ?").get(id, since()) as any;
  const openOf = (owner: string) => q("SELECT id FROM meetups WHERE owner=? AND closed=0 AND ts > ?").get(owner, since()) as any;
  return {
    openOf: (owner: string): number | null => openOf(owner)?.id ?? null,
    /** clean and post; an error code or the new id */
    post(owner: string, raw: unknown, city: string, slug: string): { error: "empty" | "long" | "open" } | { id: number } {
      const text = String(raw ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
      if (!text) return { error: "empty" };
      if (text.length > MEETUP_MAX) return { error: "long" };
      if (openOf(owner)) return { error: "open" };
      const r = q("INSERT INTO meetups (owner, text, city, slug, ts) VALUES (?,?,?,?,?)").run(owner, text, city.slice(0, 60), slug.slice(0, 60), new Date(now()).toISOString());
      return { id: Number(r.lastInsertRowid) };
    },
    /** I'm in / leave; null when the meetup is gone or is the member's own */
    toggle(id: number, member: string): boolean | null {
      const m = open(id); if (!m || m.owner === member) return null;
      if (q("SELECT 1 FROM meetup_in WHERE meetup_id=? AND member=?").get(id, member)) { q("DELETE FROM meetup_in WHERE meetup_id=? AND member=?").run(id, member); return false; }
      q("INSERT INTO meetup_in VALUES (?,?,?)").run(id, member, new Date(now()).toISOString()); return true;
    },
    close(id: number, owner: string): boolean { return q("UPDATE meetups SET closed=1 WHERE id=? AND owner=? AND closed=0").run(id, owner).changes > 0; },
    /** open meetups for a viewer: their city first, then newest; at most `max` */
    list(viewer: string, slug: string, max = 5): Meetup[] {
      const rows = q("SELECT m.*, (SELECT COUNT(*) FROM meetup_in i WHERE i.meetup_id=m.id) n, EXISTS(SELECT 1 FROM meetup_in i WHERE i.meetup_id=m.id AND i.member=?) me FROM meetups m WHERE m.closed=0 AND m.ts > ? ORDER BY (m.slug=? AND m.slug<>'') DESC, (m.owner=?) DESC, m.ts DESC LIMIT ?")
        .all(viewer, since(), slug, viewer, max) as any[];
      return rows.map(r => ({ id: r.id, owner: r.owner, text: r.text, city: r.city || "", slug: r.slug || "", ts: r.ts, n: r.n, mine: r.owner === viewer, in: !!r.me }));
    },
    /** who is in (poster only) */
    who(id: number, owner: string): string[] {
      const m = q("SELECT owner FROM meetups WHERE id=?").get(id) as any; if (!m || m.owner !== owner) return [];
      return (q("SELECT member FROM meetup_in WHERE meetup_id=? ORDER BY ts").all(id) as any[]).map(r => r.member);
    },
  };
}
