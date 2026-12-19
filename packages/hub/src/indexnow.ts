/** IndexNow (cal-growth-agent-indexnow-v1, 12-18): tell Bing/Yandex/Seznam/Naver (api.indexnow.org) about new or changed public URLs.
 *  No account: the key is public by design and served at /<key>.txt. Pings on start (deploy) and hourly, only URLs whose lastmod
 *  changed since the last ping (new battle pages are new URLs), once per URL per day. Each ping is logged with its count and status
 *  code only, tagged cal-growth-agent-indexnow-v1. No personal data: the URL list is the public sitemap. */
import crypto from "node:crypto";

export const INDEXNOW_TAG = "cal-growth-agent-indexnow-v1";
type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
export type IndexNowPost = (body: { host: string; key: string; keyLocation: string; urlList: string[] }) => Promise<number>;

export const indexNowPost: IndexNowPost = async body => {
  try { const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) }); return r.status; }
  catch { return 0; }
};

export function indexNow(o: { q: Q; pub: () => string; urls: () => { loc: string; mod: string }[]; post?: IndexNowPost; now?: () => number }) {
  const q = o.q, now = o.now || Date.now;
  q("CREATE TABLE IF NOT EXISTS indexnow_urls (url TEXT PRIMARY KEY, mod TEXT, day TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS indexnow_log (ts TEXT, tag TEXT, n INTEGER, status INTEGER)").run();
  let key = (q("SELECT v FROM hub_meta WHERE k='indexnow_key'").get() as any)?.v as string | undefined;
  if (!key) { key = crypto.randomBytes(16).toString("hex"); q("INSERT OR REPLACE INTO hub_meta VALUES ('indexnow_key', ?)").run(key); }
  const k = key;
  /** the URLs to send now: new, or a new lastmod, and not sent today */
  function due(): string[] {
    const day = new Date(now()).toISOString().slice(0, 10), out: string[] = []; let host = ""; try { host = new URL(o.pub()).host; } catch { return []; }
    for (const u of o.urls()) { try { if (new URL(u.loc).host !== host) continue; } catch { continue; } const r = q("SELECT mod, day FROM indexnow_urls WHERE url=?").get(u.loc) as any; if (r && (r.day === day || r.mod === u.mod)) continue; out.push(u.loc); }
    return out;
  }
  let busy = false;
  async function ping(): Promise<{ n: number; status: number } | null> {
    if (busy) return null; busy = true;
    try {
      const pub = o.pub(), host = new URL(pub).host, list = due().slice(0, 10_000);
      if (!list.length) return { n: 0, status: 0 };
      const status = await (o.post || indexNowPost)({ host, key: k, keyLocation: `${pub}/${k}.txt`, urlList: list });
      q("INSERT INTO indexnow_log VALUES (?,?,?,?)").run(new Date(now()).toISOString(), INDEXNOW_TAG, list.length, status);
      console.log(`[indexnow] ${INDEXNOW_TAG} n=${list.length} status=${status}`);
      if (status >= 200 && status < 300) { const day = new Date(now()).toISOString().slice(0, 10), mods = new Map(o.urls().map(u => [u.loc, u.mod]));
        for (const u of list) q("INSERT OR REPLACE INTO indexnow_urls VALUES (?,?,?)").run(u, mods.get(u) || "", day); }
      return { n: list.length, status };
    } catch (e: any) { console.error("[indexnow]", e?.message); return null; }
    finally { busy = false; }
  }
  /** GET /<key>.txt: the key file (the proof for IndexNow that we own the host) */
  const keyFile = (p: string) => p === `/${k}.txt` ? k : null;
  const log = () => q("SELECT ts, n, status FROM indexnow_log ORDER BY rowid DESC LIMIT 20").all();
  return { ping, due, keyFile, log, key: () => k };
}
