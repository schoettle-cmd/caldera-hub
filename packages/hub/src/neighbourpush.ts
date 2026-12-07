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
/** 09:00-19:59 in the member's time zone */
export function daytime(t: number, tz?: string | null): boolean {
  let h = 12; try { h = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz || "America/Los_Angeles", hour: "2-digit", hourCycle: "h23" }).format(new Date(t))); } catch { return daytime(t, null); }
  return h >= 9 && h < 20;
}

export type Kind = "nb" | "msg";
const nbWords = (h: string) => ({ title: "Someone moved in next to you", body: `@${h} just built a city beside yours. Come see.`, url: `/@${h}/city.html?src=npush` });

export function pushModule(c: PushCtx) {
  const { q } = c, now = () => (c.now ? c.now() : Date.now()), F = c.fetch || fetch;
  q("CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, owner TEXT, p256dh TEXT, auth TEXT, ts TEXT)").run();
  q("CREATE INDEX IF NOT EXISTS push_subs_owner ON push_subs(owner)").run();
  try { q("ALTER TABLE push_subs ADD COLUMN tz TEXT").run(); } catch { /* already there */ }
  q("CREATE TABLE IF NOT EXISTS push_sent (owner TEXT PRIMARY KEY, ts TEXT, neighbour TEXT)").run();
  // what each member turned on (ret-caldera-web-push-messages, 12-06): nb = neighbour notes, msg = message alerts.
  // A member with subscriptions and no row here turned on neighbour notes before kinds existed (nb on, msg off).
  q("CREATE TABLE IF NOT EXISTS push_opt (owner TEXT PRIMARY KEY, nb INTEGER, msg INTEGER)").run();
  // the words of the last push per member (the push itself is empty; the service worker reads them)
  q("CREATE TABLE IF NOT EXISTS push_last (owner TEXT PRIMARY KEY, title TEXT, body TEXT, url TEXT, tag TEXT, ts TEXT)").run();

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
  const hasSubs = (owner: string) => !!q("SELECT 1 FROM push_subs WHERE owner=?").get(owner);
  function opt(owner: string): { nb: boolean; msg: boolean } {
    const r = q("SELECT nb, msg FROM push_opt WHERE owner=?").get(owner) as any;
    return r ? { nb: !!r.nb, msg: !!r.msg } : { nb: hasSubs(owner), msg: false };
  }
  function setOpt(owner: string, kind: Kind, on: boolean) {
    const o = opt(owner); o[kind] = on;
    q("INSERT INTO push_opt VALUES (?,?,?) ON CONFLICT(owner) DO UPDATE SET nb=excluded.nb, msg=excluded.msg").run(owner, o.nb ? 1 : 0, o.msg ? 1 : 0);
  }
  function subscribe(owner: string, sub: any, tz?: unknown, kind: Kind = "nb"): boolean {
    if (!sub || !okEndpoint(sub.endpoint)) return false;
    const k = sub.keys || {}; if (typeof k.p256dh !== "string" || typeof k.auth !== "string" || k.p256dh.length > 200 || k.auth.length > 100) return false;
    const had = kind === "nb" ? isOn(owner) : msgOn(owner), o0 = opt(owner);
    if (!q("SELECT 1 FROM push_opt WHERE owner=?").get(owner)) q("INSERT INTO push_opt VALUES (?,?,?)").run(owner, o0.nb ? 1 : 0, 0);
    const z = typeof tz === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(tz) && tz.length < 40 ? tz : null;
    q("INSERT INTO push_subs (endpoint, owner, p256dh, auth, ts, tz) VALUES (?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner, p256dh=excluded.p256dh, auth=excluded.auth, tz=excluded.tz").run(sub.endpoint, owner, k.p256dh, k.auth, new Date(now()).toISOString(), z);
    setOpt(owner, kind, true);
    if (!had) c.count(owner, kind === "nb" ? "ret_push_optin" : "ret_cal_push_optin", "");
    return true;
  }
  /** turn one kind off; the browser subscriptions go only when nothing is left on */
  function unsubscribe(owner: string, endpoint?: string, kind: Kind = "nb") {
    setOpt(owner, kind, false); const o = opt(owner); if (o.nb || o.msg) return;
    if (endpoint) q("DELETE FROM push_subs WHERE owner=? AND endpoint=?").run(owner, endpoint); else q("DELETE FROM push_subs WHERE owner=?").run(owner);
  }
  /** neighbour notes on */
  function isOn(owner: string) { return hasSubs(owner) && opt(owner).nb; }
  /** message alerts on */
  function msgOn(owner: string) { return hasSubs(owner) && opt(owner).msg; }
  /** an empty push to every browser of the member, after storing its words; dead endpoints go; returns how many took it */
  async function sendTo(owner: string, w: { title: string; body: string; url: string; tag: string }): Promise<number> {
    q("INSERT INTO push_last VALUES (?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET title=excluded.title, body=excluded.body, url=excluded.url, tag=excluded.tag, ts=excluded.ts").run(owner, w.title, w.body, w.url, w.tag, new Date(now()).toISOString());
    let ok = 0;
    for (const s of q("SELECT endpoint FROM push_subs WHERE owner=?").all(owner) as any[]) {
      try {
        const r = await F(s.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "normal", Authorization: vapid(s.endpoint), "content-length": "0" } });
        if (r.status === 404 || r.status === 410) q("DELETE FROM push_subs WHERE endpoint=?").run(s.endpoint); else if (r.ok) ok++;
      } catch { /* the next one tries again */ }
    }
    return ok;
  }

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
    const owners = (q("SELECT owner, MIN(ts) ts, MAX(tz) tz FROM push_subs GROUP BY owner").all() as any[]);
    if (!owners.length) return 0;
    const order = c.order(); let sent = 0;
    for (const o of owners) { try {
      if (!opt(o.owner).nb) continue;   // message alerts only
      const me = q("SELECT handle FROM profiles WHERE id=?").get(o.owner) as any; if (!me?.handle) continue;
      const last = q("SELECT ts FROM push_sent WHERE owner=?").get(o.owner) as any, lt = last ? Date.parse(last.ts) : 0;
      if (lt && now() - lt < WEEK) continue;
      if (!daytime(now(), o.tz)) continue;   // notes go out 09:00-20:00 in the member's time (Pacific when unknown)
      const nb = newNeighbour(me.handle, Math.max(lt, Date.parse(o.ts) || 0), order); if (!nb) continue;
      q("INSERT INTO push_sent VALUES (?,?,?) ON CONFLICT(owner) DO UPDATE SET ts=excluded.ts, neighbour=excluded.neighbour").run(o.owner, new Date(now()).toISOString(), nb);
      const ok = await sendTo(o.owner, { ...nbWords(nb), tag: "nb" });
      if (ok) { sent++; c.count(o.owner, "ret_push_sent", nb); }
    } catch (e: any) { console.error("[push] neighbour", e?.message); } }
    return sent;
  }

  /** the words for the service worker (the push itself is empty) */
  function latest(owner: string): { title: string; body: string; url: string; tag?: string } | null {
    const l = q("SELECT title, body, url, tag FROM push_last WHERE owner=?").get(owner) as any;
    if (l?.title) return l.tag === "nb" ? { title: l.title, body: l.body, url: l.url } : { title: l.title, body: l.body, url: l.url, tag: l.tag };
    const r = q("SELECT neighbour FROM push_sent WHERE owner=?").get(owner) as any; if (!r?.neighbour) return null;
    return nbWords(r.neighbour);
  }
  return { publicKey, subscribe, unsubscribe, isOn, msgOn, sendTo, run, latest, newNeighbour, vapid, count: c.count };
}

/** the service worker: shows the note (words from /v1/push/latest) and opens the neighbour's city on a tap */
export const SW_JS = `self.addEventListener('install',function(){self.skipWaiting()});self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('push',function(e){e.waitUntil(fetch('/v1/push/latest',{credentials:'include'}).then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(j){
j=j||{title:'Someone moved in next to you',body:'A new member built a city beside yours. Come see.',url:'/world?src=npush'};
return self.registration.showNotification(j.title,{body:j.body,icon:'/icon-192.png',badge:'/icon-192.png',tag:j.tag||'nb',data:{url:j.url}})}))});
self.addEventListener('notificationclick',function(e){e.notification.close();var u=(e.notification.data&&e.notification.data.url)||'/world?src=npush';e.waitUntil(self.clients.openWindow(u))});`;

// ------------------------------------------------------------------ UI (Fable design, scratchpad neighbour-push/)
const GLYPH = `<svg class="nb2-g" viewBox="0 0 18 18" aria-hidden="true"><rect x="1.5" y="5.5" width="6.5" height="7" rx="1.5"/><rect x="10" y="5.5" width="6.5" height="7" rx="1.5"/></svg>`;
export const NB2_CSS = `.nb2{box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 12px;border:1px solid var(--line,rgba(128,128,128,.35));border-radius:12px;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,inherit);max-width:100%;min-width:0}
.rb+.nb2,.sc+.nb2{margin-top:12px}
.nb2-g{flex:none;display:block;width:18px;height:18px;color:var(--text-muted,currentColor)}
.nb2-g rect{fill:none;stroke:currentColor;stroke-width:1.5}
.nb2-g rect+rect{stroke-dasharray:2 1.6}
.nb2[data-s="on"] .nb2-g rect+rect{fill:#8B6CF6;stroke:#8B6CF6;stroke-dasharray:none}
.nb2-b{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:6px 14px;border-radius:22px;border:1px solid #7A58F0;color:var(--text-strong,inherit);text-decoration:none;font-weight:600;font-size:13px;line-height:1.25;text-align:center;cursor:pointer;transition:background-color .15s}
.nb2-b .nb2-g{color:inherit}
.nb2-b:hover{background:rgba(122,88,240,.16)}
.nb2-m{min-width:0;font-weight:400;font-size:12.5px;line-height:1.4;color:var(--text-muted,inherit)}
.nb2-t{flex:1 1 200px;min-width:0;margin:0;font-weight:500;font-size:13px;line-height:1.4;overflow-wrap:anywhere}
.nb2-a{flex:none;display:inline-flex;align-items:center;min-height:36px;padding:0 4px;color:var(--text-muted,inherit);font-weight:500;font-size:13px;line-height:1;text-decoration:underline;text-underline-offset:3px;white-space:nowrap;cursor:pointer}
.nb2-a:hover{color:var(--text-strong,inherit)}
.nb2-b:focus-visible,.nb2-a:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px}
@media (max-width:519px){.nb2{padding:12px}.nb2[data-s="off"]{display:grid;grid-template-columns:1fr;gap:8px}.nb2-b{width:100%;min-height:44px}.nb2-a{min-height:44px}}
@media (pointer:coarse){.nb2-b,.nb2-a{min-height:44px}}
@media (prefers-reduced-motion:reduce){.nb2-b{transition:none}}`;
export const NB2_JS = `(function(){var b=document.querySelector('.nb2');if(!b)return;var t=0;b.addEventListener('click',function(e){if(e.target.closest('a'))t=1});document.addEventListener('visibilitychange',function(){if(t&&document.visibilityState==='visible'){t=0;location.reload()}})})();`;
/** the owner's row on their city page: off (the button) or on (Turn off opens the page; no GET changes state) */
export function nbRow(hub: string, on: boolean): string {
  const u = `${hub.replace(/"/g, "")}/u/neighbours?from=city`;
  return on ? `<section class="nb2" data-s="on" aria-label="New neighbour notes">${GLYPH}<p class="nb2-t">On: you&rsquo;ll hear when someone moves in next to you</p><a class="nb2-a" href="${u}" target="_blank" rel="noopener">Turn off</a></section>`
    : `<section class="nb2" data-s="off" aria-label="New neighbour notes"><a class="nb2-b" href="${u}" target="_blank" rel="noopener">${GLYPH.replace('class="nb2-g" ', 'class="nb2-g" ')}<span>Tell me when someone moves in next to me</span></a><span class="nb2-m">At most one note a week. No email.</span></section>`;
}
export const NBP_CSS = `.nbp{--nbp-bg:#111113;--nbp-raised:#18181B;--nbp-line:#2A2A2F;--nbp-text:#E6E6EA;--nbp-soft:#C9C6D3;--nbp-muted:#A8A5B3;--nbp-strong:#F7F7FA;box-sizing:border-box;min-height:100vh;min-height:100dvh;background:var(--nbp-bg);color:var(--nbp-text);font-family:'IBM Plex Sans',Arial,sans-serif;font-weight:400;font-size:16px;line-height:1.5;text-align:left;-webkit-text-size-adjust:100%;overflow-x:clip}
.nbp *{box-sizing:border-box}
.nbp-top{display:flex;align-items:center;height:56px;padding:0 24px;border-bottom:1px solid var(--nbp-line)}
.nbp-logo{display:inline-flex;align-items:center;min-height:44px;color:var(--nbp-strong);font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:18px;line-height:1;text-decoration:none}
.nbp-main{width:100%;max-width:488px;margin:0 auto;padding:96px 24px calc(48px + env(safe-area-inset-bottom,0px))}
.nbp-v[hidden]{display:none}
.nbp-h{margin:0;color:var(--nbp-strong);font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:30px;line-height:1.2;text-wrap:balance;outline:none}
.nbp-p{margin:12px 0 0;color:var(--nbp-text);text-wrap:pretty}
.nbp-eg{margin:24px 0 0;padding:0}
.nbp-egc{margin:0 0 8px;color:var(--nbp-muted);font-size:13px;line-height:1.4}
.nbp-n{display:flex;align-items:flex-start;gap:12px;padding:12px 16px 12px 12px;border-radius:14px;background:var(--nbp-raised);border:1px solid var(--nbp-line)}
.nbp-ni{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:#25222F;color:#B9A6FF}
.nbp-ni rect{fill:none;stroke:currentColor;stroke-width:1.5}
.nbp-ni rect+rect{fill:#8B6CF6;stroke:#8B6CF6}
.nbp-nx{min-width:0}
.nbp-nm{margin:0;color:var(--nbp-muted);font-size:12.5px;line-height:1.3}
.nbp-nt{margin:2px 0 0;color:var(--nbp-strong);font-weight:600;font-size:14.5px;line-height:1.35}
.nbp-nb{margin:2px 0 0;color:var(--nbp-soft);font-size:14px;line-height:1.4;overflow-wrap:anywhere}
.nbp-a{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:24px 0 0}
.nbp-go,.nbp-sec,.nbp-no{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;font-family:'IBM Plex Sans',Arial,sans-serif;line-height:1;white-space:nowrap;cursor:pointer;transition:background-color .15s,color .15s,border-color .15s}
.nbp-go{min-height:48px;padding:0 24px;background:#7457E8;color:#fff;font-weight:600;font-size:16px}
.nbp-go:hover{background:#6A4DE0}
.nbp-go:active{transform:scale(.98)}
.nbp-go[aria-disabled="true"]{cursor:default;pointer-events:none;background:#4E3F94;color:#E6E6EA}
.nbp-sec{min-height:48px;padding:0 24px;border:1px solid #6F6A85;color:var(--nbp-strong);font-weight:600;font-size:16px}
.nbp-sec:hover{background:#25222F;border-color:#8B86A3}
.nbp-no{min-height:44px;padding:0 12px;color:var(--nbp-soft);font-weight:500;font-size:15px}
.nbp-no:hover{background:#25222F;color:var(--nbp-strong)}
.nbp :is(a,button):focus-visible{outline:2px solid #fff;outline-offset:2px}
.nbp-f{margin:16px 0 0;color:var(--nbp-muted);font-size:13px;line-height:1.45}
.nbp-st{margin:16px 0 0;color:var(--nbp-strong);font-size:14px;line-height:1.45}
.nbp-st:empty{display:none}
@media (max-width:519px){.nbp-top{padding:0 16px}.nbp-main{padding:32px 16px calc(32px + env(safe-area-inset-bottom,0px))}.nbp-h{font-size:24px}.nbp-a{display:grid;grid-template-columns:1fr;justify-items:center}.nbp-go,.nbp-sec{width:100%}}
@media (max-height:520px){.nbp-main{padding-top:24px}}
@media (prefers-reduced-motion:reduce){.nbp-go,.nbp-sec,.nbp-no{transition:none}.nbp-go:active{transform:none}}`;
export function nbPage(city: string, on: boolean): string {
  const c = city.replace(/[&<>"']/g, "");
  return `<style>${NBP_CSS}</style><div class="nbp" id="nbp" data-s="${on ? "on" : "ask"}" data-on="${on ? 1 : 0}"><header class="nbp-top"><a class="nbp-logo" href="/feed">Caldera</a></header><main class="nbp-main">`
    + `<section class="nbp-v" data-v="ask"${on ? " hidden" : ""}><h1 class="nbp-h" tabindex="-1">Know when someone moves in next to you</h1><p class="nbp-p">One note, at most once a week, and only when a new member lands next to you on the map. No email.</p>`
    + `<figure class="nbp-eg"><figcaption class="nbp-egc">What the note looks like</figcaption><div class="nbp-n"><span class="nbp-ni" aria-hidden="true"><svg viewBox="0 0 18 18" width="20" height="20"><rect x="1.5" y="5.5" width="6.5" height="7" rx="1.5"/><rect x="10" y="5.5" width="6.5" height="7" rx="1.5"/></svg></span>`
    + `<div class="nbp-nx"><p class="nbp-nm">Caldera &middot; now</p><p class="nbp-nt">Someone moved in next to you</p><p class="nbp-nb">@marisol-vega just built a city beside yours. Come see.</p></div></div></figure>`
    + `<div class="nbp-a"><button type="button" class="nbp-go" id="nbp-on">Turn on</button><a class="nbp-no" href="${c}">Not now</a></div><p class="nbp-f">Your browser will ask if caldera.social can send notifications. Choose Allow.</p><p class="nbp-st" role="status" aria-live="polite"></p></section>`
    + `<section class="nbp-v" data-v="on"${on ? "" : " hidden"}><h1 class="nbp-h" tabindex="-1">It&rsquo;s on</h1><p class="nbp-p" id="nbp-on-p">${on ? "At most one note a week, and only when a new member lands next to you on the map." : "You can close this tab. Your first note comes when a new member lands next to you."}</p><div class="nbp-a"><a class="nbp-sec" href="${c}">Back to my city</a><button type="button" class="nbp-no" id="nbp-off">Turn off</button></div></section>`
    + `<section class="nbp-v" data-v="denied" hidden><h1 class="nbp-h" tabindex="-1">Your browser is blocking notes from Caldera</h1><p class="nbp-p">Open the site settings next to the address bar, set Notifications to Allow, then tap Try again.</p><div class="nbp-a"><button type="button" class="nbp-go" id="nbp-retry">Try again</button><a class="nbp-no" href="${c}">Back to my city</a></div><p class="nbp-st" role="status" aria-live="polite"></p></section>`
    + `<section class="nbp-v" data-v="ios" hidden><h1 class="nbp-h" tabindex="-1">Add Caldera to your home screen first</h1><p class="nbp-p">On iPhone and iPad, notes only come through the home screen app. Tap Share, choose Add to Home Screen, then open this page from there.</p><div class="nbp-a"><a class="nbp-sec" href="${c}">Back to my city</a></div></section>`
    + `<section class="nbp-v" data-v="nosup" hidden><h1 class="nbp-h" tabindex="-1">This browser can&rsquo;t send notes</h1><p class="nbp-p">Open caldera.social in Chrome, Edge, Firefox or Safari, then turn this on from your city page.</p><div class="nbp-a"><a class="nbp-sec" href="${c}">Back to my city</a></div></section>`
    + `</main></div><script>${NBP_JS}</script>`;
}
/** permission is asked only inside a tap on Turn on / Try again; never on load */
const NBP_JS = `(function(){var R=document.getElementById('nbp');if(!R)return;var serverOn=R.getAttribute('data-on')==='1';
function show(v,first){R.setAttribute('data-s',v);R.querySelectorAll('.nbp-v').forEach(function(s){s.hidden=s.getAttribute('data-v')!==v});if(!first){var h=R.querySelector('.nbp-v[data-v="'+v+'"] .nbp-h');if(h)h.focus()}}
function st(v,t){var e=R.querySelector('.nbp-v[data-v="'+v+'"] .nbp-st');if(e)e.textContent=t}
function post(p,b){return fetch(p,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})}).then(function(r){if(!r.ok)throw 0;return r.json()})}
function rep(s){try{fetch('/v1/push/ev',{method:'POST',credentials:'same-origin',headers:{'content-type':'text/plain'},body:s,keepalive:true})}catch(e){}}
var ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),standalone=window.matchMedia&&matchMedia('(display-mode: standalone)').matches||navigator.standalone;
var sup='Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;
if(!sup){show(ios&&!standalone?'ios':'nosup',1);rep(ios&&!standalone?'unsupported:ios':'unsupported:other');return}
if(Notification.permission==='denied'){show('denied',1);rep('blocked')}else if(serverOn&&Notification.permission==='granted')show('on',1);else show('ask',1);
function b64(s){var p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/')),a=new Uint8Array(r.length);for(var i=0;i<r.length;i++)a[i]=r.charCodeAt(i);return a}
function sub(){return navigator.serviceWorker.register('/sw.js').then(function(){return navigator.serviceWorker.ready}).then(function(reg){return fetch('/v1/push/key',{credentials:'same-origin'}).then(function(r){return r.json()}).then(function(k){return reg.pushManager.getSubscription().then(function(s){return s||reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(k.key)})})})}).then(function(s){var tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}return post('/v1/push/sub',{sub:s.toJSON(),tz:tz})})}
function turnOn(v,btn){if(btn.getAttribute('aria-disabled')==='true')return;btn.setAttribute('aria-disabled','true');st(v,'');
Notification.requestPermission().then(function(p){if(p==='granted')return sub().then(function(){document.getElementById('nbp-on-p').textContent='You can close this tab. Your first note comes when a new member lands next to you.';show('on')},function(){st(v,"That didn't save. Check your connection and tap Turn on again.")});
if(p==='denied'){if(v==='denied')st('denied','Still blocked. Change the setting, then tap Try again.');else{show('denied');rep('blocked')}}}).then(function(){btn.removeAttribute('aria-disabled')},function(){btn.removeAttribute('aria-disabled')})}
document.getElementById('nbp-on').addEventListener('click',function(){turnOn('ask',this)});document.getElementById('nbp-retry').addEventListener('click',function(){turnOn('denied',this)});
document.getElementById('nbp-off').addEventListener('click',function(){var ep=null;navigator.serviceWorker.getRegistration('/').then(function(reg){return reg&&reg.pushManager.getSubscription()}).then(function(s){if(s){ep=s.endpoint;return s.unsubscribe()}}).catch(function(){}).then(function(){return post('/v1/push/unsub',ep?{endpoint:ep}:{})}).then(function(){show('ask');st('ask',"Off. You won't get these notes.")},function(){})})})();`;
