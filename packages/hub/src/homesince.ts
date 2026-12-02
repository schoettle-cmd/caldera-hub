/** Home strip "Since you were here" (daily feature caldera-since-last-visit, 12-01; Fable design scratchpad since-last-visit/DESIGN.md).
 *  What changed for the member since the home view before this one: new followers, city growth, new members with shared tags.
 *  No JS, no dismiss: the next visit replaces it. Clicks go through /go/since (since_strip_click). */
export interface SincePerson { handle: string; name: string; avatar: string | null; mutual?: boolean; tags?: string[] }
export interface SinceData { since: number; followers: SincePerson[]; members: SincePerson[]; city: Record<string, number> }
const slEsc = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
export const SL_CSS = `<style>.sl{margin:-24px 0 40px;padding:14px 20px 8px;border:1px solid var(--line);border-radius:var(--radius-lg);background:var(--bg-raised)}
.sl:has(~:is(.cs,.pm,.oc)){margin-bottom:16px}
.sl~.cs,.sl~.pm,.sl~.oc{margin-top:0}.sl~.pm~.oc{margin-top:-24px}
.sl h2{margin:0 0 4px;font:600 16px/1.35 var(--font-body,inherit);color:var(--text-strong)}
.sl-w{font-weight:400;color:var(--text-muted)}
.sl-l{list-style:none;margin:0 -8px;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(270px,100%),1fr));gap:0 16px}
.sl-r{display:flex;align-items:center;gap:12px;min-width:0;min-height:52px;padding:4px 8px;border-radius:10px;color:var(--text);text-decoration:none;transition:background-color .15s ease}
.sl-r:hover{background:color-mix(in srgb,var(--text-strong) 6%,transparent)}
.sl-r:active{background:color-mix(in srgb,var(--text-strong) 10%,transparent)}
.sl-r:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.sl-i{flex:none;display:flex;align-items:center;width:44px}
.sl-av,.sl-g{position:relative;flex:none;display:grid;place-items:center;width:28px;height:28px;overflow:hidden;background:color-mix(in srgb,var(--accent) 16%,var(--bg-raised));color:var(--accent-text,var(--accent))}
.sl-av{border-radius:50%;font:600 12px/1 var(--font-display);box-shadow:0 0 0 2px var(--bg-raised)}
.sl-av+.sl-av{margin-left:-12px}
.sl-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--bg-raised)}
.sl-g{border-radius:8px}
.sl-t{flex:1;min-width:0}
.sl-m{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:15px;line-height:1.35;color:var(--text)}
.sl-m b{font-weight:600;color:var(--text-strong)}
.sl-s{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:1px;font-size:13.5px;line-height:1.4;color:var(--text-muted);font-variant-numeric:tabular-nums}
.sl-c{flex:none;color:var(--text-muted)}
.sl-r:hover .sl-c{color:var(--text-strong)}
@media (max-width:900px){.sl{margin-top:0}}
@media (max-width:620px){.sl{padding:14px 16px 6px}.sl-l{gap:0}}
@media (prefers-reduced-motion:reduce){.sl-r{transition:none}}</style>`;
export function sinceWhen(gapMs: number): string {
  const m = Math.floor(gapMs / 60_000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 60) return `${Math.max(1, m)} ${m === 1 ? "minute" : "minutes"} ago`;
  if (h < 24) return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  if (d < 2) return "yesterday"; if (d < 14) return `${d} days ago`;
  if (d < 56) return `${Math.floor(d / 7)} weeks ago`; return "";
}
const slLabel = (p: SincePerson) => { const n = p.name || "@" + p.handle; return n.length > 24 ? n.slice(0, 23) + "…" : n; };
export function names(ps: SincePerson[]): string {
  const b = (p: SincePerson) => `<b>${slEsc(slLabel(p))}</b>`;
  if (ps.length === 1) return b(ps[0]!); if (ps.length === 2) return `${b(ps[0]!)} and ${b(ps[1]!)}`;
  return `${b(ps[0]!)} and ${ps.length - 1} others`;
}
const slNum = (v: number) => v.toLocaleString("en-US");
const slList = (xs: string[]) => xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
export function cityWords(c: Record<string, number>): string {
  const parts: string[] = [];
  for (const [k, one, many] of [["commit", "commit", "commits"], ["pr", "merged PR", "merged PRs"], ["release", "release", "releases"], ["private", "private contribution", "private contributions"]] as const)
    if ((c[k] || 0) > 0) parts.push(`${slNum(c[k]!)} ${c[k] === 1 ? one : many}`);
  return slList(parts);
}
const CHEV = `<svg class="sl-c" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>`;
const CITY = `<span class="sl-i"><span class="sl-g"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M2 14V7h4v7M6 14V3h5v11M11 14V8h3v6M1 14h14"/></svg></span></span>`;
const slAv = (p: SincePerson) => `<span class="sl-av">${slEsc((p.name || p.handle).trim().charAt(0).toUpperCase())}${p.avatar ? `<img src="${slEsc(p.avatar)}" alt="" width="28" height="28" loading="lazy" onerror="this.remove()">` : ""}</span>`;
const slLead = (ps: SincePerson[]) => `<span class="sl-i">${ps.slice(0, ps.length > 1 ? 2 : 1).map(slAv).join("")}</span>`;
const slGo = (l: string, to: string) => `/go/since?l=${l}&amp;to=${encodeURIComponent(to)}`;
const slRow = (href: string, lead: string, main: string, second: string) => `<li><a class="sl-r" href="${href}">${lead}<span class="sl-t"><span class="sl-m">${main}</span><span class="sl-s">${slEsc(second)}</span></span>${CHEV}</a></li>`;
/** the strip, and the detail for since_strip_shown (e.g. "f3,c15,m2"); "" when there is nothing */
export function sinceStrip(d: SinceData, me: string, now = Date.now()): { html: string; detail: string } {
  const rows: string[] = [], det: string[] = [], f = d.followers, m = d.members;
  if (f.length) {
    const k = f.filter(p => p.mutual).length, all = k === f.length;
    const main = `${names(f)} ${all ? "followed you back" : "followed you"}`;
    const second = k === 0 ? "Follow back and you're friends" : !all ? `${k} followed you back, so you're friends` : f.length === 1 ? "You're friends now" : "You're all friends now";
    rows.push(slRow(slGo("f", f.length === 1 ? `/@${f[0]!.handle}/` : "/people"), slLead(f), main, second)); det.push("f" + f.length);
  }
  const cw = cityWords(d.city), ct = Object.entries(d.city).filter(([k]) => ["commit", "pr", "release", "private"].includes(k)).reduce((a, [, v]) => a + v, 0);
  if (cw) { rows.push(slRow(slGo("c", `/@${me}/`), CITY, "Your city grew", cw)); det.push("c" + ct); }
  if (m.length) {
    const tags: string[] = []; for (const p of m) for (const t of p.tags || []) if (!tags.includes(t)) tags.push(t);
    const second = tags.length === 0 ? "" : tags.length === 1 ? `Also into ${tags[0]}` : tags.length === 2 ? `Also into ${tags[0]} and ${tags[1]}` : `Also into ${tags[0]}, ${tags[1]} and more`;
    rows.push(slRow(slGo("m", m.length === 1 ? `/@${m[0]!.handle}/` : "/people"), slLead(m), `${names(m)} joined Caldera`, second)); det.push("m" + m.length);
  }
  if (!rows.length) return { html: "", detail: "" };
  const w = sinceWhen(now - d.since);
  return { html: `${SL_CSS}<section class="sl" id="since-home" aria-labelledby="sl-h"><h2 id="sl-h">Since you were here${w ? ` <span class="sl-w">${slEsc(w)}</span>` : ""}</h2><ul class="sl-l">${rows.join("")}</ul></section>`, detail: det.join(",") };
}
/** /go/since target: only the member's own pages the strip links to */
export const sinceTarget = (to: string) => /^\/(@[a-z0-9-]{1,40}\/|people)$/.test(to) ? to : "/";
