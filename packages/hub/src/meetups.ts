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
    count: (id: number): number => (q("SELECT COUNT(*) n FROM meetup_in WHERE meetup_id=?").get(id) as any).n,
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
      const rows = q("SELECT m.*, (SELECT COUNT(*) FROM meetup_in i WHERE i.meetup_id=m.id) n, EXISTS(SELECT 1 FROM meetup_in i WHERE i.meetup_id=m.id AND i.member=?) me FROM meetups m WHERE m.closed=0 AND m.ts > ? ORDER BY (m.owner=?) DESC, (m.slug=? AND m.slug<>'') DESC, m.ts DESC LIMIT ?")
        .all(viewer, since(), viewer, slug, max) as any[];
      return rows.map(r => ({ id: r.id, owner: r.owner, text: r.text, city: r.city || "", slug: r.slug || "", ts: r.ts, n: r.n, mine: r.owner === viewer, in: !!r.me }));
    },
    /** who is in (poster only) */
    who(id: number, owner: string): string[] {
      const m = q("SELECT owner FROM meetups WHERE id=?").get(id) as any; if (!m || m.owner !== owner) return [];
      return (q("SELECT member FROM meetup_in WHERE meetup_id=? ORDER BY ts").all(id) as any[]).map(r => r.member);
    },
  };
}

// ------------------------------------------------------------------ UI (Fable design, scratchpad meetup/)
const MU_CSS = `.mu{box-sizing:border-box;max-width:720px;margin:24px 0 0;padding:20px;border:1px solid var(--line,#2A2A2E);border-radius:var(--radius-lg,14px);background:var(--bg-raised,#232327);color:var(--text,#DADADF);font:400 14px/1.5 var(--font-body,'IBM Plex Sans',Arial,sans-serif);text-align:left;scroll-margin-top:72px} .mu *{box-sizing:border-box} .mu p,.mu h2,.mu h3,.mu ul{margin:0;padding:0} .mu a{color:var(--text-strong,#F2F2F5);text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line-strong,#3A3A40)} .mu a:hover{text-decoration-color:currentColor} .mu :is(a,button,input):focus-visible{outline:2px solid #B9A6FF;outline-offset:2px} .mu-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}  .mu-head{margin-bottom:16px} .mu-h{font:600 20px/1.2 var(--font-display,'Source Serif 4',Georgia,serif);color:var(--text-strong,#F2F2F5)} .mu-sub{margin-top:4px!important;color:var(--text-muted,#8A8A93);font-size:13.5px}  .mu-lab{display:block;margin-bottom:8px;color:var(--text-strong,#F2F2F5);font-weight:600;font-size:14px} .mu-post-row{display:flex;gap:8px} .mu-input{flex:1 1 auto;min-width:0;height:44px;padding:0 12px;border:1px solid var(--line-strong,#3A3A40);border-radius:10px;background:var(--bg,#1C1C1F);color:var(--text-strong,#F2F2F5);font:400 16px/1 var(--font-body,'IBM Plex Sans',Arial,sans-serif)} .mu-input::placeholder{color:var(--text-muted,#8A8A93);opacity:1} .mu-input:hover{border-color:#4A4A52} .mu-input[aria-invalid="true"]{border-color:#E5848A} .mu-btn{flex:none;height:44px;min-width:72px;padding:0 20px;border:0;border-radius:22px;background:#7457E8;color:#fff;font:600 14.5px/1 var(--font-body,'IBM Plex Sans',Arial,sans-serif);cursor:pointer;transition:background-color .15s ease} .mu-btn:hover{background:#8B6CF6} .mu-btn[disabled]{opacity:.6;cursor:default} .mu-msg{margin-top:8px!important;color:#F0A3A8;font-size:13.5px} .mu-msg[hidden]{display:none} .mu-rule{display:flex;justify-content:space-between;gap:12px;margin-top:8px!important;color:var(--text-muted,#8A8A93);font-size:12.5px} .mu-count{flex:none;font-family:var(--font-mono,'IBM Plex Mono',ui-monospace,monospace);font-variant-numeric:tabular-nums} .mu-nocity{margin-top:4px!important;color:var(--text-muted,#8A8A93);font-size:12.5px} .mu-nocity a{display:inline-block;padding:8px 0;margin:-8px 0} .mu-note,.mu-empty{padding:12px 16px!important;border:1px solid var(--line,#2A2A2E);border-radius:10px;color:var(--text,#DADADF);font-size:13.5px} .mu-empty{margin-top:16px!important;border-style:dashed}  .mu-g{margin-top:20px!important;padding-bottom:4px!important;color:var(--text-muted,#8A8A93);font:600 12.5px/1.4 var(--font-body,'IBM Plex Sans',Arial,sans-serif)} .mu-list{list-style:none} .mu-row{display:grid;grid-template-columns:32px minmax(0,1fr) auto;column-gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line,#2A2A2E)} .mu-av{display:block;width:32px;height:32px;border-radius:50%;overflow:hidden;background:#3A2F5C;align-self:start;margin-top:2px;text-decoration:none!important} .mu-av img{display:block;width:100%;height:100%;object-fit:cover} .mu-av-i{display:grid;place-items:center;width:100%;height:100%;color:#D6CBFF;font-weight:600;font-size:13px} .mu-line{color:var(--text-strong,#F2F2F5);font-size:15px;font-weight:500;line-height:1.4;overflow-wrap:anywhere} .mu-meta{margin-top:2px!important;color:var(--text-muted,#8A8A93);font-size:12.5px;overflow-wrap:anywhere} .mu-meta a{color:var(--text,#DADADF)} .mu-n{color:var(--text,#DADADF);font-variant-numeric:tabular-nums;white-space:nowrap} .mu-act{margin:0}  .mu-in{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:100px;height:44px;padding:0 16px;border:1px solid var(--line-strong,#3A3A40);border-radius:22px;background:transparent;color:var(--text-strong,#F2F2F5);font:600 14px/1 var(--font-body,'IBM Plex Sans',Arial,sans-serif);white-space:nowrap;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease} .mu-in:hover{border-color:#8B6CF6;background:rgba(139,108,246,.10)} .mu-in.is-on{border-color:#8B6CF6;background:rgba(139,108,246,.18);color:#D6CBFF} .mu-in[disabled]{opacity:.6;cursor:default} .mu-ck{display:none;width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round} .mu-in.is-on .mu-ck{display:block}  .mu-close{height:44px;padding:0 8px;border:0;background:none;color:var(--text,#DADADF);font:500 13.5px/1 var(--font-body,'IBM Plex Sans',Arial,sans-serif);text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line-strong,#3A3A40);cursor:pointer} .mu-close:hover{color:var(--text-strong,#F2F2F5);text-decoration-color:currentColor} .mu-who{grid-column:2/-1;margin-top:4px!important;color:var(--text,#DADADF);font-size:13.5px;line-height:28px;overflow-wrap:anywhere} .mu-who-n{color:var(--text-muted,#8A8A93);font-size:12.5px;white-space:nowrap;margin-left:4px} .mu-live{color:#F0A3A8;font-size:13.5px} .mu-live:not(:empty){margin-top:8px!important}  @media (max-width:480px){ .mu{padding:16px;margin-top:16px} .mu-row{grid-template-columns:32px minmax(0,1fr)} .mu-act{grid-column:2;justify-self:start;margin-top:8px} .mu-mine .mu-act{margin-top:0} .mu-who{grid-column:2} .mu-who-n{display:block;margin-left:0;line-height:1.4} } @media (prefers-reduced-motion:reduce){.mu-btn,.mu-in{transition:none}}`;
const MU_JS = `<script>(function(){var s=document.getElementById('mu');if(!s)return;
var live=s.querySelector('[data-mu-live]'),t=s.querySelector('#mu-t'),c=s.querySelector('[data-mu-count]');
function say(m){if(live)live.textContent=m||''}
if(t&&c){var up=function(){c.textContent=t.value.length+'/80'};t.addEventListener('input',up);up()}
s.addEventListener('submit',function(e){var f=e.target;
  if(f.matches('[data-mu-close]')){if(!confirm('Close this meetup? It comes off the list.'))e.preventDefault();return}
  if(f.matches('.mu-post')){var pb=f.querySelector('.mu-btn');if(pb)setTimeout(function(){pb.disabled=true},0);return}
  if(!f.matches('[data-mu-in]')||!window.fetch)return;
  e.preventDefault();var b=f.querySelector('.mu-in'),row=f.closest('.mu-row');b.disabled=true;say('');
  fetch(f.action,{method:'POST',credentials:'same-origin',headers:{'Accept':'application/json'},body:new FormData(f)})
  .then(function(r){if(!r.ok)throw 0;return r.json()})
  .then(function(j){var on=!!j.in,line=row.querySelector('.mu-line').textContent;
    b.classList.toggle('is-on',on);
    b.querySelector('[data-mu-l]').textContent=on?"You're in":"I'm in";
    b.querySelector('.mu-sr').textContent=on?'. Tap to leave.':': '+line;
    var n=row.querySelector('[data-mu-n]');if(n&&typeof j.count==='number')n.textContent=j.count+' in'})
  .catch(function(){say("That didn't save. Try again.")})
  .then(function(){b.disabled=false;b.focus()})});
})();</script>`;
const e = (v: string) => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const MU_ERR: Record<string, string> = { empty: "Write one line first.", long: "Keep it to 80 characters.", open: "You have one open meetup. Close it to post a new one.", gone: "That meetup is closed.", server: "That didn't post. Try again." };
export function ago(ts: string, now: number): string {
  const m = Math.max(0, Math.round((now - Date.parse(ts)) / 60000));
  return m < 2 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`;
}
export interface MuPerson { handle: string; avatar?: string | null }
export interface MuRow extends Meetup { poster: MuPerson; who?: string[] }
const CK = '<svg class="mu-ck" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5"/></svg>';
function row(r: MuRow, now: number): string {
  const h = e(r.poster.handle), av = r.poster.avatar ? `<img src="${e(r.poster.avatar)}" alt="" width="32" height="32" loading="lazy">` : `<span class="mu-av-i">${e(r.poster.handle.slice(0, 1).toUpperCase())}</span>`;
  const meta = [r.city ? e(r.city) : "", r.mine ? "You" : `<a href="/@${h}/">@${h}</a>`, `<time datetime="${e(r.ts)}">${ago(r.ts, now)}</time>`, `<span class="mu-n" data-mu-n>${r.n} in</span>`].filter(Boolean).join(" &middot; ");
  const body = `<a class="mu-av" href="/@${h}/" tabindex="-1" aria-hidden="true">${av}</a><div class="mu-body"><p class="mu-line">${e(r.text)}</p><p class="mu-meta">${meta}</p></div>`;
  if (r.mine) {
    const who = r.who?.length ? `<p class="mu-who">In so far: ${r.who.map(w => `<a href="/@${e(w)}/">@${e(w)}</a>`).join(", ")} <span class="mu-who-n">Only you see this list.</span></p>` : `<p class="mu-who">Nobody is in yet. Check back here.</p>`;
    return `<li class="mu-row mu-mine">${body}<form class="mu-act" method="post" action="/v1/meetups/${r.id}/close" data-mu-close><button class="mu-close" type="submit">Close<span class="mu-sr"> your meetup</span></button></form>${who}</li>`;
  }
  return `<li class="mu-row">${body}<form class="mu-act" method="post" action="/v1/meetups/${r.id}/in" data-mu-in><button class="mu-in${r.in ? " is-on" : ""}" type="submit">${CK}<span data-mu-l>${r.in ? "You&rsquo;re in" : "I&rsquo;m in"}</span><span class="mu-sr">${r.in ? ". Tap to leave." : ": " + e(r.text)}</span></button></form></li>`;
}
/** the /world section for a signed-in member */
export function muSection(o: { city: string; slug: string; rows: MuRow[]; hasOpen: boolean; err?: string; now?: number }): string {
  const now = o.now ?? Date.now(), city = e(o.city), err = o.err && o.err !== "open" ? MU_ERR[o.err] || MU_ERR.server : "";
  const form = o.hasOpen || o.err === "open" ? `<p class="mu-note">${MU_ERR.open}</p>`
    : `<form class="mu-post" method="post" action="/v1/meetups"><label class="mu-lab" for="mu-t">Post a meetup</label><div class="mu-post-row"><input class="mu-input" id="mu-t" name="text" type="text" maxlength="80" required autocomplete="off" enterkeyhint="send" placeholder="Coffee Thursday in ${city || "Berlin"}?" aria-describedby="mu-rule mu-msg"${err ? ' aria-invalid="true"' : ""}><button class="mu-btn" type="submit">Post</button></div>`
      + `<p class="mu-msg" id="mu-msg" role="alert"${err ? "" : " hidden"}>${err}</p><p class="mu-rule" id="mu-rule"><span>Stays up 7 days. One open meetup at a time.</span><span class="mu-count" data-mu-count aria-hidden="true">0/80</span></p>`
      + (o.city ? "" : `<p class="mu-nocity">No city saved. <a href="/#profile-three">Add your city</a> to see meetups near you first.</p>`) + `</form>`;
  let list: string;
  if (!o.rows.length) list = `<p class="mu-empty">${o.city ? `No meetups in ${city} yet. Post the first one: name a place and a day.` : "No meetups yet. Post the first one: name a place and a day."}</p>`;
  else if (!o.slug) list = `<ul class="mu-list" aria-labelledby="mu-h">${o.rows.map(r => row(r, now)).join("")}</ul>`;
  else {
    const here = o.rows.filter(r => r.mine || r.slug === o.slug), there = o.rows.filter(r => !here.includes(r));
    list = (here.length ? `<h3 class="mu-g" id="mu-g1">In ${city}</h3><ul class="mu-list" aria-labelledby="mu-g1">${here.map(r => row(r, now)).join("")}</ul>` : "")
      + (there.length ? `<h3 class="mu-g" id="mu-g2">Other cities</h3><ul class="mu-list" aria-labelledby="mu-g2">${there.map(r => row(r, now)).join("")}</ul>` : "");
  }
  return `<style>${MU_CSS}</style><section class="mu" id="mu" aria-labelledby="mu-h"><div class="mu-head"><h2 class="mu-h" id="mu-h">Meetups</h2><p class="mu-sub">Say where and when in one line. The poster sees who is in. No emails are sent.</p></div>${form}${list}<p class="mu-live" role="status" aria-live="polite" data-mu-live></p></section>${MU_JS}`;
}
