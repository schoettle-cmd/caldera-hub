/**
 * Daily upgrades (daily feature ret-caldera-daily-upgrade-claim, 12-06): each day a member pushes public work, their city
 * earns one upgrade (a floor on the repo they worked on most, a street light or a tree in its district). It waits
 * "ready to claim" until the owner opens their city and taps Claim; at most 7 wait. Claimed upgrades stay in the city.
 * Events: ret_upgrade_pending (job, one per upgrade), ret_upgrade_claim (tap, detail = count),
 * ret_return_with_pending (owner opens their city with upgrades waiting, once a day).
 */
type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
export type UpKind = "floor" | "light" | "tree" | "building";
export interface Upgrade { id: number; kind: UpKind; repo: string; district: string; day: string }
export const UP_MAX = 7;
const KINDS: UpKind[] = ["floor", "tree", "floor", "light"];

/** the repo a gift building stands next to: the one with the latest push (any age), or null when no public repo is on the city */
export function topRepo(city: any): { repo: string; district: string } | null {
  let best: { repo: string; district: string; s: number } | null = null;
  for (const d of Array.isArray(city?.districts) ? city.districts : []) for (const r of Array.isArray(d?.repos) ? d.repos : []) {
    if (!r || r.kind || r.locked || r.priv || r.public === false || typeof r.name !== "string") continue;
    const s = Date.parse(String(r.pushed || "")) || 0;
    if (!best || s > best.s) best = { repo: r.name.slice(0, 100), district: String(d.name || "").slice(0, 80), s };
  }
  return best && { repo: best.repo, district: best.district };
}

/** the repo worked on most in the last day (city-data repos), or null when there was no public work */
export function workedOn(city: any, now: number): { repo: string; district: string } | null {
  let best: { repo: string; district: string; s: number } | null = null;
  for (const d of Array.isArray(city?.districts) ? city.districts : []) for (const r of Array.isArray(d?.repos) ? d.repos : []) {
    if (!r || r.kind || r.locked || r.priv || r.public === false || typeof r.name !== "string") continue;
    const pushed = Date.parse(String(r.pushed || "")), today = Number(r.today) || 0;
    const fresh = today > 0 || (pushed && now - pushed < 26 * 3600_000);
    if (!fresh) continue;
    const s = today * 10 + (Number(r.week) || 0) + (pushed ? pushed / 1e13 : 0);
    if (!best || s > best.s) best = { repo: r.name.slice(0, 100), district: String(d.name || "").slice(0, 80), s };
  }
  return best && { repo: best.repo, district: best.district };
}

export function upgradeStore(q: Q, now: () => number = Date.now) {
  q("CREATE TABLE IF NOT EXISTS city_upgrades (id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, repo TEXT, district TEXT, ts TEXT NOT NULL, claimed TEXT, UNIQUE(owner, day))").run();
  q("CREATE TABLE IF NOT EXISTS city_upgrade_tokens (token TEXT PRIMARY KEY, owner TEXT NOT NULL, ts TEXT NOT NULL)").run();
  const row = (r: any): Upgrade => ({ id: r.id, kind: r.kind, repo: r.repo || "", district: r.district || "", day: r.day });
  const pending = (owner: string): Upgrade[] => (q("SELECT * FROM city_upgrades WHERE owner=? AND claimed IS NULL ORDER BY id").all(owner) as any[]).map(row);
  return {
    pending,
    claimed: (owner: string): Upgrade[] => (q("SELECT * FROM city_upgrades WHERE owner=? AND claimed IS NOT NULL ORDER BY id").all(owner) as any[]).map(row),
    /** one upgrade for `day` if the member worked; false when none was earned (no work, already earned, or 7 waiting) */
    earn(owner: string, day: string, work: { repo: string; district: string } | null): Upgrade | null {
      if (!work || q("SELECT 1 FROM city_upgrades WHERE owner=? AND day=?").get(owner, day)) return null;
      if (pending(owner).filter(u => !u.day.startsWith("inv:")).length >= UP_MAX) return null;
      const n = (q("SELECT COUNT(*) n FROM city_upgrades WHERE owner=? AND day NOT LIKE 'inv:%'").get(owner) as any).n as number;
      const kind = KINDS[n % KINDS.length]!;
      const r = q("INSERT INTO city_upgrades (owner, day, kind, repo, district, ts) VALUES (?,?,?,?,?,?)").run(owner, day, kind, work.repo, work.district, new Date(now()).toISOString());
      return { id: Number(r.lastInsertRowid), kind, repo: work.repo, district: work.district, day };
    },
    /** one building for an agent invite (agentdoor.ts): once per key, outside the daily rotation and its shelf of 7 */
    gift(owner: string, key: string, work: { repo: string; district: string } | null): Upgrade | null {
      if (!work || q("SELECT 1 FROM city_upgrades WHERE owner=? AND day=?").get(owner, "inv:" + key)) return null;
      const r = q("INSERT INTO city_upgrades (owner, day, kind, repo, district, ts) VALUES (?,?,?,?,?,?)").run(owner, "inv:" + key, "building", work.repo, work.district, new Date(now()).toISOString());
      return { id: Number(r.lastInsertRowid), kind: "building", repo: work.repo, district: work.district, day: "inv:" + key };
    },
    /** a one-time claim key for the owner's page (the city page is sandboxed: no cookie reaches the hub from its script) */
    token(owner: string, mk: () => string): string {
      q("DELETE FROM city_upgrade_tokens WHERE ts < ?").run(new Date(now() - 86400_000).toISOString());
      const t = mk(); q("INSERT INTO city_upgrade_tokens VALUES (?,?,?)").run(t, owner, new Date(now()).toISOString()); return t;
    },
    /** claim every waiting upgrade with a page token; the number claimed (0 for a bad or used token) */
    claim(token: string): { owner: string; n: number } | null {
      const t = q("SELECT owner FROM city_upgrade_tokens WHERE token=? AND ts > ?").get(token, new Date(now() - 86400_000).toISOString()) as any; if (!t) return null;
      q("DELETE FROM city_upgrade_tokens WHERE token=?").run(token);
      const n = q("UPDATE city_upgrades SET claimed=? WHERE owner=? AND claimed IS NULL").run(new Date(now()).toISOString(), t.owner).changes as number;
      return { owner: t.owner, n };
    },
  };
}

// ------------------------------------------------------------------ owner row (Fable design, scratchpad upgrade/)
export const UG_CSS = `.ug{box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;padding:12px;border:1px solid var(--line,#2A2A2E);border-radius:12px;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,#F2F2F5);max-width:100%;min-width:0} .ug+.sc,.ug+.rb,.ug+.nb2,.sc+.ug,.rb+.ug,.nb2+.ug{margin-top:12px} .ug[data-s="none"]{gap:8px 12px;padding:8px 12px;min-height:36px} .ug-q{flex:none;display:flex;flex-wrap:wrap;gap:4px;max-width:76px;margin:0;padding:0;list-style:none} .ug-i{display:block;width:16px;height:16px;color:#8B6CF6;transition:color .24s cubic-bezier(.2,.8,.2,1),transform .24s cubic-bezier(.2,.8,.2,1)} .ug-i svg,.ug-e{display:block;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round} .ug-f{transition:fill .24s cubic-bezier(.2,.8,.2,1)} .ug[data-s="claim"] .ug-i:not([data-on]){transform:translateY(-3px)} .ug-i[data-on]{color:var(--text-strong,#F2F2F5);transform:none} .ug-i[data-on] .ug-f{fill:currentColor} .ug-e{flex:none;color:var(--text-muted,#8A8A93)} .ug-body{flex:1 1 220px;min-width:0} .ug-h{margin:0;font-weight:600;font-size:15px;line-height:1.3;font-family:inherit;color:inherit;font-variant-numeric:tabular-nums;outline:none} .ug-l{margin:2px 0 0;font-weight:400;font-size:13px;line-height:1.45;color:var(--text-strong,#F2F2F5);overflow-wrap:anywhere} .ug-m{margin:2px 0 0;font-weight:400;font-size:12.5px;line-height:1.4;color:var(--text-muted,#8A8A93)} .ug-m[hidden],.ug-b[hidden]{display:none} .ug[data-s="none"] .ug-l{flex:1 1 200px;min-width:0;margin:0;font-weight:500;line-height:1.4} .ug[data-s="none"] .ug-m{flex:none;margin:0} .ug[data-s="done"] .ug-l{color:var(--text-muted,#8A8A93)} .ug-b{all:unset;box-sizing:border-box;flex:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:104px;min-height:36px;padding:0 16px;border-radius:999px;border:1px solid #7457E8;background:#7457E8;color:#fff;font-weight:600;font-size:13px;line-height:1;font-family:'IBM Plex Sans',Arial,sans-serif;white-space:nowrap;transition:background-color .15s,border-color .15s} .ug-b:hover{background:#6548D6;border-color:#6548D6} .ug-b:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px} .ug-b[aria-disabled="true"]{cursor:default;background:var(--bg-raised,#18181B);border-color:var(--line,#2A2A2E);color:var(--text-muted,#8A8A93)} .ug-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0} @media (pointer:coarse){.ug-b{min-height:44px}} @media (max-width:480px){.ug-q{max-width:none}.ug-body{flex-basis:100%}.ug-b{width:100%;min-height:44px}.ug[data-s="none"] .ug-m{flex-basis:100%;padding-left:28px}} @media (prefers-reduced-motion:reduce){.ug-i,.ug-f,.ug-b{transition:none}.ug[data-s="claim"] .ug-i:not([data-on]){transform:none}}`;
const UG_JS = `<script>(function(){var r=document.querySelector('.ug[data-s="wait"]');if(!r)return;
var b=r.querySelector('.ug-b'),h=r.querySelector('.ug-h'),l=r.querySelector('.ug-l'),m=r.querySelector('.ug-m'),sr=r.querySelector('.ug-sr'),it=[].slice.call(r.querySelectorAll('.ug-i')),n=it.length,busy=false;
var rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches),step=rm?0:1200;
function a(e,k){return e.getAttribute('data-'+k)||''}
function pl(c,w){return c+' '+w+(c===1?'':'s')}
function sum(){var c={floor:0,light:0,tree:0,building:0},o=[];it.forEach(function(e){var k=a(e,'kind');if(k in c)c[k]++});['floor','light','tree','building'].forEach(function(k){if(c[k])o.push(pl(c[k],k))});return o.join(', ')}
function post(){var d=JSON.stringify({h:a(r,'h'),k:a(r,'k'),ids:it.map(function(e){return a(e,'id')})});try{fetch(a(r,'api')+'/v1/upgrades/claim',{method:'POST',mode:'no-cors',keepalive:true,body:d})['catch'](function(){})}catch(x){}}
function done(){r.setAttribute('data-s','done');h.textContent='Claimed. Your city grew by '+sum()+'.';l.textContent='Next upgrade: tomorrow, from the work you push today';m.hidden=true;b.hidden=true;sr.textContent=h.textContent;try{h.focus({preventScroll:true})}catch(x){}}
function go(i){if(i>=n)return done();h.textContent='Placing '+(i+1)+' of '+n;l.textContent=a(it[i],'t');setTimeout(function(){it[i].setAttribute('data-on','1')},Math.round(step*.6));setTimeout(function(){go(i+1)},step)}
b.addEventListener('click',function(){if(busy)return;busy=true;b.setAttribute('aria-disabled','true');b.textContent='Claiming';m.hidden=true;r.setAttribute('data-s','claim');sr.textContent='Claiming '+pl(n,'upgrade');post();
try{window.postMessage({caldera:'upgrades',act:'claim',step:step,reduce:rm,items:it.map(function(e){return{id:a(e,'id'),kind:a(e,'kind'),repo:a(e,'repo'),district:a(e,'district')}})},'*')}catch(x){}
if(rm){it.forEach(function(e){e.setAttribute('data-on','1')});done()}else go(0)});})();</script>`;
const ue = (v: string) => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const GLYPH: Record<UpKind, string> = {
  floor: '<svg viewBox="0 0 16 16" width="16" height="16" focusable="false"><path d="M3 14V6.5h10V14"/><path class="ug-f" d="M3 2.5h10v4H3z"/></svg>',
  tree: '<svg viewBox="0 0 16 16" width="16" height="16" focusable="false"><path d="M8 14v-3.5"/><path class="ug-f" d="M8 2l4.5 8.5h-9z"/></svg>',
  light: '<svg viewBox="0 0 16 16" width="16" height="16" focusable="false"><path d="M8 14V7.5M5.5 14h5"/><circle class="ug-f" cx="8" cy="4.5" r="2.5"/></svg>',
  building: '<svg viewBox="0 0 16 16" width="16" height="16" focusable="false"><path class="ug-f" d="M4 14V3.5h8V14z"/><path d="M2 14h12"/></svg>',
};
export const upText = (u: Upgrade) => u.kind === "floor" ? `A floor on ${u.repo}` : `A ${u.kind} in ${u.district || u.repo}`;
export function upLine(ups: Upgrade[]): string {
  const t = ups.slice(0, 3).map((u, i) => i ? upText(u).replace(/^A /, "a ") : upText(u)).join(", ");
  return ups.length > 3 ? `${t} and ${ups.length - 3} more` : t;
}
/** the owner's row on their city page: waiting upgrades with Claim, or the quiet "next upgrade" line */
export function ugRow(o: { handle: string; api: string; token: string; pending: Upgrade[] }): string {
  const n = o.pending.length;
  if (!n) return `<style>${UG_CSS}</style><section class="ug" data-s="none" aria-label="City upgrades"><svg class="ug-e" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M3 14V6.5h10V14"/><path d="M3 2.5h10v4H3z" stroke-dasharray="2 1.6"/></svg><p class="ug-l">Next upgrade: tomorrow, from the work you push today</p><span class="ug-m">Public activity counts</span></section>`;
  const items = o.pending.map(u => `<li class="ug-i" data-id="${u.id}" data-kind="${u.kind}" data-repo="${ue(u.repo)}" data-district="${ue(u.district)}" data-t="${ue(upText(u))}">${GLYPH[u.kind]}</li>`).join("");
  const meta = n === 1 ? "It waits here until you claim it" : n >= UP_MAX ? "They wait here until you claim them. The shelf holds 7" : "They wait here until you claim them";
  return `<style>${UG_CSS}</style><section class="ug" data-s="wait" data-h="${ue(o.handle)}" data-api="${ue(o.api)}" data-k="${ue(o.token)}" aria-label="City upgrades"><ol class="ug-q" aria-hidden="true">${items}</ol>`
    + `<div class="ug-body"><h3 class="ug-h" tabindex="-1">${n} upgrade${n === 1 ? "" : "s"} waiting</h3><p class="ug-l">${ue(upLine(o.pending))}</p><p class="ug-m">${meta}</p></div>`
    + `<button type="button" class="ug-b" aria-label="Claim ${n} upgrade${n === 1 ? "" : "s"}">Claim</button><span class="ug-sr" role="status"></span></section>${UG_JS}`;
}
/** the claimed upgrades for the city script (window.CALDERA_UPGRADES), keyed by repo */
export function upScript(ups: Upgrade[]): string {
  if (!ups.length) return "";
  const o = { floors: {} as Record<string, number>, trees: {} as Record<string, number>, lights: {} as Record<string, number>, buildings: {} as Record<string, number> };
  for (const u of ups) { const m = u.kind === "floor" ? o.floors : u.kind === "tree" ? o.trees : u.kind === "building" ? o.buildings : o.lights; if (u.repo) m[u.repo] = (m[u.repo] || 0) + 1; }
  return `<script>window.CALDERA_UPGRADES=${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
}
