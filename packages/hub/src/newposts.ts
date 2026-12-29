/* The first post of a new email page (MB order 2026-12-28): it may post from the first minute after its address is
 * confirmed. Until its page is listed (3 days, or a real follower): 1 post in 24 hours, plain text, no links. The page itself
 * stays out of People, search, the sitemap and the map; only the post shows. A member's report hides such a post at once until
 * a person looks (admin.js post-show / post-delete). 3 reported or removed ones in 7 days turn the old 3-day wait on again:
 * one switch, admin.js post-wait on|off. */
const DAY = 86_400_000;
export const STOP_AT = 3, STOP_DAYS = 7;
/** a web address in any form people type it: https://x.y, www.x.y, x.com, t.me/abc. Names like Next.js and Socket.io are not. Also runs in the composer. */
export const LINK_RE = /https?:\/\/|\bwww\.[a-z0-9]|\b(?!socket\.io\b(?!\/))[a-z0-9-]+\.(?:com|net|org|io|co|ai|app|dev|xyz|info|biz|shop|store|online|site|link|ly|gg|tv|ru|cn|club|vip)\b|\b[a-z0-9-]+\.(?!(?:js|ts|py|md)\b)[a-z]{2,10}\/[a-z0-9]/i;
export const hasLink = (t: unknown) => LINK_RE.test(String(t ?? "").normalize("NFKC").replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, ""));

export function newPosts(c: { q: (sql: string) => any; now: () => string; /** an alarm for the people who run the hub: counts and post ids only */ alarm?: (text: string, urgent: boolean) => void }) {
  const { q } = c;
  // one row per post written before its page was listed; it outlives the post, so deleting one never frees another in the same 24 hours
  q("CREATE TABLE IF NOT EXISTS new_posts (post TEXT PRIMARY KEY, author TEXT, ts TEXT, hours INTEGER, flagged TEXT, why TEXT, checked TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
  const sw = (): { on: boolean; ts: string; why: string } => { try { return JSON.parse((q("SELECT v FROM hub_meta WHERE k='post_wait'").get() as any).v); } catch { return { on: false, ts: "", why: "" }; } };
  const alarm = (t: string, urgent: boolean) => { try { c.alarm?.(t, urgent); } catch { /* an alarm never breaks a request */ } };
  const row = (post: string) => q("SELECT * FROM new_posts WHERE post=?").get(post) as any;
  /** flagged in the last 7 days, counted from the last time a person switched the wait off */
  const flagged = () => { const s = sw(), from = new Date(Date.now() - STOP_DAYS * DAY).toISOString(); return (q("SELECT COUNT(*) n FROM new_posts WHERE flagged > ?").get(!s.on && s.ts > from ? s.ts : from) as any).n as number; };
  const set = (on: boolean, why: string) => { q("INSERT OR REPLACE INTO hub_meta VALUES ('post_wait', ?)").run(JSON.stringify({ on, ts: c.now(), why })); };
  return {
    /** the old rule is back: new email pages wait 3 days before they post */
    waitOn: () => sw().on,
    status: () => ({ ...sw(), flagged7d: flagged(), stopAt: STOP_AT }), set,
    /** when this author may post again (ISO), or null: 1 post in 24 hours */
    nextAt(author: string): string | null { const t = (q("SELECT MAX(ts) t FROM new_posts WHERE author=?").get(author) as any)?.t, at = t ? Date.parse(t) + DAY : 0; return at > Date.now() ? new Date(at).toISOString() : null; },
    add: (post: string, author: string, hours: number) => { q("INSERT INTO new_posts (post, author, ts, hours) VALUES (?,?,?,?)").run(post, author, c.now(), hours); },
    has: (post: string) => !!row(post), any: (author: string) => !!q("SELECT 1 FROM new_posts WHERE author=?").get(author),
    /** reported or removed: true = hide it now. A post a person already checked and kept is not hidden by another report. */
    flag(post: string, why: "reported" | "removed"): boolean {
      const r = row(post); if (!r || (why === "reported" && r.checked)) return false; if (r.flagged) return true;
      q("UPDATE new_posts SET flagged=?, why=? WHERE post=?").run(c.now(), why, post);
      const n = flagged();
      if (n >= STOP_AT && !sw().on) { set(true, `${n} posts reported or removed in ${STOP_DAYS} days`); alarm(`Caldera feed: ${n} posts by new email pages were reported or removed in ${STOP_DAYS} days. The 3-day wait to post is ON again. Off: admin.js post-wait off`, true); }
      else if (why === "reported") alarm(`Caldera feed: post ${post} by a new email page was reported and is hidden until someone checks it (${n} in ${STOP_DAYS} days). admin.js post-show or post-delete`, false);
      return true;
    },
    /** a person looked and keeps the post */
    keep: (post: string) => { q("UPDATE new_posts SET flagged=NULL, why=NULL, checked=? WHERE post=?").run(c.now(), post); },
    /** the account is gone: the row keeps only the post id and times, for the count above */
    erase: (author: string) => { q("UPDATE new_posts SET author='' WHERE author=?").run(author); },
  };
}
