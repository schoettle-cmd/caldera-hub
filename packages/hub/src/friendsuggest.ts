/**
 * Day-2 friend suggestions (daily feature ret-caldera-friend-suggest-day2, 12-07). From a member's second active day, in
 * their first 14 days, their own city page shows 3 neighbours from the world map (closest places first) who were active
 * in the last 7 days and are not yet friends, each with one tap to add. It stays until 3 adds or "Not now". The city page
 * is sandboxed (no cookie reaches the hub from its script), so the card carries a page key, like the daily upgrades.
 * Events: ret_cal_friend_suggest_view (once a day), ret_cal_friend_suggest_add (detail = friends | requested).
 */
const DAY = 86_400_000;
export const SHOW = 3, NEW_DAYS = 14, REACH = 12;

type Q = (sql: string) => { get: (...a: any[]) => any; all: (...a: any[]) => any[]; run: (...a: any[]) => any };
export interface Nb { handle: string; name: string; avatar: string | null; week: number; /** they already added the member: one tap makes friends */ m?: boolean }
export interface FsCtx {
  q: Q;
  order: () => string[];
  /** listed member by handle (id, handle, name) or null */
  byHandle: (h: string) => { id: string; handle: string; name?: string } | null;
  /** none | incoming | friends | requested | queued | self | ... */
  stateOf: (me: string, to: string) => string;
  /** commits this week on the member's public city (0 when unknown) */
  week: (h: string) => number;
  avatar: (id: string) => string | null;
  /** add a friend (the hub's friendAct); returns the new state, or null when refused */
  add: (me: string, toHandle: string) => string | null;
  skip?: (id: string) => boolean;
  count: (owner: string, step: string, detail: string) => void;
  now?: () => number;
}

/** closest places first, then the earlier one */
export function nearest(order: string[], me: string, ok: (h: string) => boolean, n = SHOW, reach = REACH): string[] {
  const i = order.indexOf(me), out: string[] = []; if (i < 0) return out;
  for (let d = 1; d <= reach && out.length < n; d++) for (const j of [i - d, i + d]) { const h = order[j]; if (h && h !== me && out.length < n && ok(h)) out.push(h); }
  return out;
}

export function fsModule(c: FsCtx) {
  const q = c.q, now = () => (c.now ? c.now() : Date.now()), day = (t: number) => new Date(t).toISOString().slice(0, 10);
  q("CREATE TABLE IF NOT EXISTS fsug (owner TEXT PRIMARY KEY, first TEXT, viewed TEXT, adds INTEGER DEFAULT 0, done TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS fsug_keys (k TEXT PRIMARY KEY, owner TEXT, list TEXT, ts TEXT)").run();

  const activeSince = (id: string, since: string) => !!q("SELECT 1 FROM member_days WHERE owner=? AND day >= ? LIMIT 1").get(id, since);
  /** the 3 neighbours for this member, or [] when the card should not show */
  function pick(me: { id: string; handle: string; created?: string }): Nb[] {
    const t = now(), created = Date.parse(me.created || "");
    if (!created || t - created > NEW_DAYS * DAY) return [];
    const row = q("SELECT done FROM fsug WHERE owner=?").get(me.id) as any; if (row?.done) return [];
    if ((q("SELECT COUNT(DISTINCT day) n FROM member_days WHERE owner=?").get(me.id) as any).n < 2) return [];   // the second visit on
    const since = day(t - 7 * DAY);
    return nearest(c.order(), me.handle, h => {
      const p = c.byHandle(h); if (!p || c.skip?.(p.id)) return false;
      const st = c.stateOf(me.id, p.id); if (st !== "none" && st !== "incoming") return false;
      return activeSince(p.id, since);
    }).map(h => { const p = c.byHandle(h)!; return { handle: h, name: String(p.name || h), avatar: c.avatar(p.id), week: c.week(h), m: c.stateOf(me.id, p.id) === "incoming" }; });
  }
  /** the card was drawn: a page key for the taps, and the view counted once a day */
  function shown(me: string, list: Nb[], mk: () => string): string {
    const t = now(), d = day(t);
    q("INSERT INTO fsug (owner, first) VALUES (?,?) ON CONFLICT(owner) DO NOTHING").run(me, new Date(t).toISOString());
    const r = q("SELECT viewed FROM fsug WHERE owner=?").get(me) as any;
    if (r?.viewed !== d) { q("UPDATE fsug SET viewed=? WHERE owner=?").run(d, me); c.count(me, "ret_cal_friend_suggest_view", String(list.length)); }
    q("DELETE FROM fsug_keys WHERE ts < ?").run(new Date(t - DAY).toISOString());
    const k = mk(); q("INSERT INTO fsug_keys VALUES (?,?,?,?)").run(k, me, list.map(x => x.handle).join(","), new Date(t).toISOString()); return k;
  }
  const keyOf = (k: string) => q("SELECT owner, list FROM fsug_keys WHERE k=? AND ts > ?").get(k, new Date(now() - DAY).toISOString()) as any;
  /** one tap on Add friend: only for a handle on that card; the new state or null */
  function tap(k: string, to: string): string | null {
    const r = keyOf(k); if (!r || !String(r.list).split(",").includes(to)) return null;
    const st = c.add(r.owner, to); if (!st) return null;
    q("UPDATE fsug SET adds=adds+1 WHERE owner=?").run(r.owner);
    if (((q("SELECT adds FROM fsug WHERE owner=?").get(r.owner) as any)?.adds || 0) >= SHOW) q("UPDATE fsug SET done='added' WHERE owner=?").run(r.owner);
    c.count(r.owner, "ret_cal_friend_suggest_add", st);
    return st;
  }
  /** Not now: the card goes for good */
  function no(k: string): boolean { const r = keyOf(k); if (!r) return false; q("UPDATE fsug SET done='no' WHERE owner=?").run(r.owner); return true; }
  return { pick, shown, tap, no };
}

// ------------------------------------------------------------------ the card (Fable design 12-07; Every Signal: locket, facebook-moments)
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[ch]);
export function reason(week: number): string {
  return week > 0 ? `Next to you on the map &middot; pushed ${week === 1 ? "1 commit" : `${week} commits`} this week` : "Next to you on the map &middot; active this week";
}
export const FS_CSS = `.fs{box-sizing:border-box;padding:12px;border:1px solid var(--line,#2A2A2E);border-radius:12px;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,#F2F2F5);max-width:100%;min-width:0}
.fs[hidden]{display:none}
.fs *{box-sizing:border-box}
.ug+.fs,.nb2+.fs,.sc+.fs,.rb+.fs,.fs+.ug,.fs+.nb2,.fs+.sc,.fs+.rb{margin-top:12px}
.fs-top{display:flex;align-items:flex-start;gap:12px}
.fs-hd{flex:1 1 auto;min-width:0}
.fs-h{margin:0;font-weight:600;font-size:15px;line-height:1.3;font-family:inherit;color:inherit}
.fs-s{margin:2px 0 0;font-weight:400;font-size:12.5px;line-height:1.4;color:var(--text-muted,#8A8A93)}
.fs-x{all:unset;box-sizing:border-box;flex:none;display:inline-flex;align-items:center;min-height:36px;margin:-8px 0;padding:0 4px;cursor:pointer;color:var(--text-muted,#8A8A93);font-weight:500;font-size:13px;line-height:1;font-family:inherit;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}
.fs-x:hover{color:var(--text-strong,#F2F2F5)}
.fs-l{margin:8px 0 0;padding:0;list-style:none}
.fs-p{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;column-gap:12px;padding:8px 0;border-top:1px solid var(--line,#2A2A2E)}
.fs-p:last-child{padding-bottom:0}
.fs-av{position:relative;grid-row:1/3;align-self:start;display:grid;place-items:center;width:36px;height:36px;border-radius:8px;overflow:hidden;background:var(--bg-raised,#18181B);border:1px solid var(--line,#2A2A2E);color:var(--text-muted,#8A8A93);font-weight:600;font-size:14px;line-height:1}
.fs-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.fs-n{display:flex;align-items:baseline;gap:8px;min-width:0;color:inherit;text-decoration:none;font-size:14px;line-height:1.3}
.fs-n b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fs-n span{flex:none;font-size:12.5px;color:var(--text-muted,#8A8A93)}
.fs-n:hover b{text-decoration:underline;text-underline-offset:3px}
.fs-y{grid-column:2;margin:2px 0 0;font-weight:400;font-size:12.5px;line-height:1.4;color:var(--text-muted,#8A8A93);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.fs-b{all:unset;box-sizing:border-box;grid-column:3;grid-row:1/3;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:104px;min-height:36px;padding:0 16px;border-radius:999px;border:1px solid #7A58F0;color:var(--text-strong,#F2F2F5);font-weight:600;font-size:13px;line-height:1;font-family:inherit;white-space:nowrap;transition:background-color .15s,border-color .15s,color .15s}
.fs-b:hover{background:rgba(122,88,240,.16)}
.fs-b[aria-disabled="true"],.fs-b[aria-disabled="true"]:hover{cursor:default;background:var(--bg-raised,#18181B);border-color:var(--line,#2A2A2E);color:var(--text-muted,#8A8A93)}
.fs-b:focus-visible,.fs-x:focus-visible,.fs-n:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px}
.fs-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
@media (pointer:coarse){.fs-b,.fs-x{min-height:44px}}
@media (max-width:480px){.fs-b{grid-row:1;min-width:96px;min-height:44px;padding:0 12px}.fs-av{grid-row:1;align-self:center}.fs-y{grid-column:2/4;margin-top:4px}}
@media (prefers-reduced-motion:reduce){.fs-b{transition:none}}`;
export const FS_JS = `(function(){var r=document.querySelector('.fs');if(!r)return;
var sr=r.querySelector('.fs-sr'),x=r.querySelector('.fs-x'),left=r.querySelectorAll('.fs-p').length;
function a(e,k){return e.getAttribute('data-'+k)||''}
function post(p,d){d.h=a(r,'h');d.k=a(r,'k');try{fetch(a(r,'api')+p,{method:'POST',mode:'no-cors',keepalive:true,body:JSON.stringify(d)})['catch'](function(){})}catch(e){}}
r.addEventListener('click',function(ev){var t=ev.target,b=t.closest?t.closest('.fs-b'):null;
if(b){if(b.getAttribute('aria-disabled')==='true')return;
var li=b.closest('.fs-p'),to=a(li,'to'),fr=a(li,'m')==='1';
b.setAttribute('aria-disabled','true');b.textContent=fr?'Friends':'Requested';
b.setAttribute('aria-label',(fr?'Friends with @':'Request sent to @')+to);
li.setAttribute('data-done',fr?'friends':'requested');
sr.textContent=fr?'You and @'+to+' are friends now':'Request sent to @'+to;
post('/v1/fsug/add',{to:to});if(--left<=0)x.textContent='Done';return}
if(t===x){post('/v1/fsug/no',{});r.hidden=true}});})();`;
/** the owner's card on their city page */
export function fsCard(o: { api: string; handle: string; key: string; list: Nb[] }): string {
  const api = o.api.replace(/\/$/, "");
  const li = o.list.map(p => `<li class="fs-p" data-to="${esc(p.handle)}" data-m="${p.m ? 1 : 0}"><span class="fs-av" aria-hidden="true">${esc((p.name || p.handle).replace(/^@/, "").slice(0, 1).toUpperCase())}${p.avatar ? `<img src="${esc(/^https?:/.test(p.avatar) ? p.avatar : api + p.avatar)}" alt="" width="36" height="36" loading="lazy" onerror="this.remove()">` : ""}</span>`
    + `<a class="fs-n" href="${esc(api)}/@${esc(p.handle)}/" target="_blank" rel="noopener"><b>${esc(p.name)}</b><span>@${esc(p.handle)}</span></a><p class="fs-y">${reason(p.week)}</p>`
    + `<button type="button" class="fs-b" aria-label="Add @${esc(p.handle)} as a friend">Add friend</button></li>`).join("");
  return `<style>${FS_CSS}</style><section class="fs" data-api="${esc(api)}" data-h="${esc(o.handle)}" data-k="${esc(o.key)}" aria-labelledby="fs-h"><div class="fs-top"><div class="fs-hd"><h2 class="fs-h" id="fs-h">Your neighbours on the map</h2><p class="fs-s">Their cities sit next to yours. Add each other and you&rsquo;re friends</p></div><button type="button" class="fs-x">Not now</button></div>`
    + `<ul class="fs-l">${li}</ul><span class="fs-sr" role="status"></span></section><script>${FS_JS}</script>`;
}
