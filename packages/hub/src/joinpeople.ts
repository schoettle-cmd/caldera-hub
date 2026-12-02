/** /join people preview (order caldera-join-people-preview, 12-02; Fable design scratchpad join-people/DESIGN.md): 2 or 3 real
 *  members with public pages between the head and the doors. No visitor location: "type" = same kind as ?type=, "invite" = the
 *  inviter's friends, "mix" = one of each kind, "fill" = recently active when fewer than 2 were active this week. */
import { TYPE_THEME } from "./join";
export interface JpPerson { handle: string; name: string; headline: string; kind: "developer" | "designer" | "business"; avatar: string | null; tags: string[]; week: number; updated: string; friendOf?: boolean }
export type JpBasis = "invite" | "type" | "mix" | "fill";
const jpEsc = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
const jpTop = (xs: JpPerson[]) => [...xs].sort((a, b) => b.week - a.week || b.updated.localeCompare(a.updated));
/** pick 2 or 3 (or none) and the basis. `inviterFriends` = eligible friends of the inviter, `type` = ?type= or "" */
export function jpPick(all: JpPerson[], o: { type: string; inviterFriends: JpPerson[] }): { basis: JpBasis; people: JpPerson[] } {
  const ok = (p: JpPerson) => !!p.name && (!!p.headline || p.tags.length > 0);
  const el = all.filter(ok), fr = o.inviterFriends.filter(ok);
  if (fr.length >= 2) return { basis: "invite", people: jpTop(fr).slice(0, 3) };
  const act = el.filter(p => p.week > 0);
  if (o.type === "designer" || o.type === "business" || o.type === "developer") {
    const k = jpTop(act.filter(p => p.kind === o.type)); if (k.length >= 2) return { basis: "type", people: k.slice(0, 3) };
  }
  if (act.length >= 2) {
    const out: JpPerson[] = [];
    for (const k of ["developer", "designer", "business"] as const) { const x = jpTop(act.filter(p => p.kind === k))[0]; if (x) out.push(x); }
    for (const x of jpTop(act)) { if (out.length >= 3) break; if (!out.includes(x)) out.push(x); }
    const order = { developer: 0, designer: 1, business: 2 };
    return { basis: "mix", people: out.slice(0, 3).sort((a, b) => order[a.kind] - order[b.kind]) };
  }
  const rec = [...el].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 3);
  return rec.length >= 2 ? { basis: "fill", people: rec } : { basis: "fill", people: [] };
}
const JP_TYPE_H: Record<string, string> = { developer: "Developers on Caldera this week", designer: "Designers on Caldera this week", business: "Company builders on Caldera this week" };
const jpInit = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("").toUpperCase() || "?";
export function jpSection(pick: { basis: JpBasis; people: JpPerson[] }, o: { type: string; inviterName: string }): string {
  const ps = pick.people; if (ps.length < 2) return "";
  const n = ps.length === 2 ? "Two" : "Three";
  const [h, sub] = pick.basis === "invite" ? [`People ${o.inviterName} knows here`, `Public pages from ${o.inviterName}'s friends on Caldera.`]
    : pick.basis === "type" ? [JP_TYPE_H[o.type] || "On Caldera this week", `${n} members with public pages. Each was active in the last 7 days.`]
    : pick.basis === "mix" ? ["On Caldera this week", `${n} members with public pages. Each was active in the last 7 days.`]
    : ["Members on Caldera", `${n} members with public pages.`];
  const cards = ps.map((p, i) => {
    const T = TYPE_THEME[p.kind], tags = p.tags.slice(0, 2);
    const av = p.avatar ? `<img class="jp-av" src="${jpEsc(p.avatar)}" alt="" width="40" height="40" decoding="async">` : `<span class="jp-av" aria-hidden="true">${jpEsc(jpInit(p.name))}</span>`;
    return `<li><a class="jp-c" rel="nofollow" href="/go/join-person?h=${jpEsc(p.handle)}&amp;b=${pick.basis}&amp;i=${i + 1}" style="--jp-a:${T.accent};--jp-g:${T.ground}" aria-label="${jpEsc(p.name)}, ${jpEsc(T.label)}. View page">${av}<span class="jp-t"><span class="jp-n">${jpEsc(p.name)}</span>${p.headline ? `<span class="jp-hl">${jpEsc(p.headline)}</span>` : ""}<span class="jp-k">${jpEsc(T.label)}${tags.length ? `<span class="jp-tg"> &middot; ${tags.map(jpEsc).join(" &middot; ")}</span>` : ""}</span></span></a></li>`;
  }).join("");
  return `<section class="jp" aria-labelledby="jp-h"><div class="jp-top"><h2 class="jp-h" id="jp-h">${jpEsc(h)}</h2><p class="jp-sub">${jpEsc(sub)}</p></div><ul class="jp-row" data-n="${ps.length}">${cards}</ul></section>`;
}
export const JP_CSS = `.jp{margin:0 0 28px}
.jp-top{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:4px 10px;margin:0 0 12px;text-align:center}
.jp-h{margin:0;font:600 15px/1.3 'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,#F2F2F5)}
.jp-sub{margin:0;font-size:13px;line-height:1.4;color:var(--text-muted,#B7B2C4)}
.jp-row{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
.jp-row[data-n="2"]{grid-template-columns:repeat(2,minmax(0,1fr));max-width:700px;margin:0 auto}
.jp-c{display:flex;align-items:center;gap:12px;min-height:64px;padding:10px 14px;box-sizing:border-box;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#ECE9F2;text-decoration:none!important}
.jp-c:hover{border-color:rgba(255,255,255,.3);background:rgba(255,255,255,.07)}
.jp-c:focus-visible{outline:2px solid #fff;outline-offset:2px}
.jp-av{flex:none;width:40px;height:40px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:var(--jp-g,#15141A);color:var(--jp-a,#8B7CFF);box-shadow:0 0 0 2px var(--jp-a,#8B7CFF);font:600 14px/1 'IBM Plex Sans',Arial,sans-serif}
.jp-t{min-width:0;display:flex;flex-direction:column;gap:1px}
.jp-n,.jp-hl,.jp-k{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.jp-n{font:600 14.5px/1.3 'IBM Plex Sans',Arial,sans-serif}
.jp-hl{font-size:13px;line-height:1.35;color:#B7B2C4}
.jp-k{font:500 11.5px/1.4 'IBM Plex Mono',monospace;color:var(--jp-a,#8B7CFF)}
@media (max-width:860px){.jp-row{gap:12px}}
@media (max-width:600px){.jp{margin-bottom:22px}.jp-row{gap:8px}.jp-c{flex-direction:column;justify-content:center;text-align:center;gap:7px;padding:12px 6px 10px;min-height:92px}.jp-av{width:36px;height:36px}.jp-t{width:100%;align-items:center}.jp-n{font-size:13px;max-width:100%}.jp-k{max-width:100%}.jp-hl,.jp-tg{display:none}}`;
