/**
 * "Tell me when someone moves in next to me" (daily feature ret-caldera-neighbour-push, 12-06).
 * A member turns on browser notifications from their own city page (the button opens /u/neighbours, a top-level hub
 * page, because city pages are sandboxed). A weekly check sends at most one push per member per 7 days, and only when a
 * member who joined after the last note now sits next to them on the world map (within NEAR places in the world order).
 * Pushes carry no payload (no encryption needed): the service worker asks /v1/push/latest for the words.
 * VAPID keys live in hub_meta and are never logged. No email. Events: ret_push_optin_view, ret_push_optin,
 * ret_push_sent, ret_push_open.
 */
import crypto from "node:crypto";

export const NEAR = 3;
export const WEEK = 7 * 86_400_000;

type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
export interface PushCtx {
  q: Q;
  /** world order (handles, as the map lays them out) */
  order: () => string[];
  /** listed member by handle: { id, handle, created } */
  byHandle: (h: string) => { id: string; handle: string; created?: string } | null;
  count: (owner: string, step: string, detail: string) => void;
  fetch?: typeof fetch;
  now?: () => number;
}

const b64u = (b: Buffer) => b.toString("base64url");

export function pushModule(c: PushCtx) {
  const { q } = c, now = () => (c.now ? c.now() : Date.now()), F = c.fetch || fetch;
  q("CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, owner TEXT, p256dh TEXT, auth TEXT, ts TEXT)").run();
  q("CREATE INDEX IF NOT EXISTS push_subs_owner ON push_subs(owner)").run();
  q("CREATE TABLE IF NOT EXISTS push_sent (owner TEXT PRIMARY KEY, ts TEXT, neighbour TEXT)").run();

  function keys(): { pub: string; priv: crypto.KeyObject } {
    let row = q("SELECT v FROM hub_meta WHERE k='vapid'").get() as any;
    if (!row) {
      const kp = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
      q("INSERT OR IGNORE INTO hub_meta VALUES ('vapid', ?)").run(JSON.stringify(kp.privateKey.export({ format: "jwk" })));
      row = q("SELECT v FROM hub_meta WHERE k='vapid'").get();
    }
    const jwk = JSON.parse(row.v), priv = crypto.createPrivateKey({ key: jwk, format: "jwk" });
    const pub = b64u(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]));
    return { pub, priv };
  }
  const publicKey = () => keys().pub;

  /** VAPID header for one push service origin (RFC 8292) */
  function vapid(endpoint: string): string {
    const { pub, priv } = keys(), aud = new URL(endpoint).origin;
    const h = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" }))), p = b64u(Buffer.from(JSON.stringify({ aud, exp: Math.floor(now() / 1000) + 12 * 3600, sub: "https://caldera.social" })));
    const sig = crypto.sign("sha256", Buffer.from(h + "." + p), { key: priv, dsaEncoding: "ieee-p1363" });
    return `vapid t=${h}.${p}.${b64u(sig)}, k=${pub}`;
  }

  const okEndpoint = (u: unknown) => { try { const x = new URL(String(u)); return x.protocol === "https:" && String(u).length < 1000; } catch { return false; } };
  function subscribe(owner: string, sub: any): boolean {
    if (!sub || !okEndpoint(sub.endpoint)) return false;
    const k = sub.keys || {}; if (typeof k.p256dh !== "string" || typeof k.auth !== "string" || k.p256dh.length > 200 || k.auth.length > 100) return false;
    const had = !!q("SELECT 1 FROM push_subs WHERE owner=?").get(owner);
    q("INSERT INTO push_subs VALUES (?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner, p256dh=excluded.p256dh, auth=excluded.auth").run(sub.endpoint, owner, k.p256dh, k.auth, new Date(now()).toISOString());
    if (!had) c.count(owner, "ret_push_optin", "");
    return true;
  }
  function unsubscribe(owner: string, endpoint?: string) {
    if (endpoint) q("DELETE FROM push_subs WHERE owner=? AND endpoint=?").run(owner, endpoint); else q("DELETE FROM push_subs WHERE owner=?").run(owner);
  }
  const isOn = (owner: string) => !!q("SELECT 1 FROM push_subs WHERE owner=?").get(owner);

  /** the newest member who joined after `since` and sits within NEAR places of `handle` on the map */
  function newNeighbour(handle: string, since: number, order: string[]): string | null {
    const i = order.indexOf(handle); if (i < 0) return null;
    let best: string | null = null, bt = 0;
    for (let j = Math.max(0, i - NEAR); j <= Math.min(order.length - 1, i + NEAR); j++) {
      if (j === i) continue; const pr = c.byHandle(order[j]!); const t = Date.parse(pr?.created || "");
      if (pr && t > since && t > bt) { best = pr.handle; bt = t; }
    }
    return best;
  }

  /** the weekly check (run hourly; each member gets at most one note per 7 days) */
  async function run(): Promise<number> {
    const owners = (q("SELECT owner, MIN(ts) ts FROM push_subs GROUP BY owner").all() as any[]);
    if (!owners.length) return 0;
    const order = c.order(); let sent = 0;
    for (const o of owners) { try {
      const me = q("SELECT handle FROM profiles WHERE id=?").get(o.owner) as any; if (!me?.handle) continue;
      const last = q("SELECT ts FROM push_sent WHERE owner=?").get(o.owner) as any, lt = last ? Date.parse(last.ts) : 0;
      if (lt && now() - lt < WEEK) continue;
      const nb = newNeighbour(me.handle, Math.max(lt, Date.parse(o.ts) || 0), order); if (!nb) continue;
      q("INSERT INTO push_sent VALUES (?,?,?) ON CONFLICT(owner) DO UPDATE SET ts=excluded.ts, neighbour=excluded.neighbour").run(o.owner, new Date(now()).toISOString(), nb);
      let ok = 0;
      for (const s of q("SELECT endpoint FROM push_subs WHERE owner=?").all(o.owner) as any[]) {
        try {
          const r = await F(s.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "normal", Authorization: vapid(s.endpoint), "content-length": "0" } });
          if (r.status === 404 || r.status === 410) q("DELETE FROM push_subs WHERE endpoint=?").run(s.endpoint); else if (r.ok) ok++;
        } catch { /* the next week tries again */ }
      }
      if (ok) { sent++; c.count(o.owner, "ret_push_sent", nb); }
    } catch (e: any) { console.error("[push] neighbour", e?.message); } }
    return sent;
  }

  /** the words for the service worker (the push itself is empty) */
  function latest(owner: string): { title: string; body: string; url: string } | null {
    const r = q("SELECT neighbour FROM push_sent WHERE owner=?").get(owner) as any; if (!r?.neighbour) return null;
    return { title: "Someone moved in next to you", body: `@${r.neighbour} just built a city beside yours on Caldera. Come see.`, url: `/@${r.neighbour}/city.html?src=npush` };
  }
  return { publicKey, subscribe, unsubscribe, isOn, run, latest, newNeighbour, vapid };
}

/** the service worker: shows the note (words from /v1/push/latest) and opens the neighbour's city on a tap */
export const SW_JS = `self.addEventListener('install',function(){self.skipWaiting()});self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('push',function(e){e.waitUntil(fetch('/v1/push/latest',{credentials:'include'}).then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(j){
j=j||{title:'Someone moved in next to you',body:'A new member built a city beside yours on Caldera. Come see.',url:'/world?src=npush'};
return self.registration.showNotification(j.title,{body:j.body,icon:'/icon-192.png',badge:'/icon-192.png',tag:'caldera-neighbour',data:{url:j.url}})}))});
self.addEventListener('notificationclick',function(e){e.notification.close();var u=(e.notification.data&&e.notification.data.url)||'/world?src=npush';e.waitUntil(self.clients.openWindow(u))});`;
