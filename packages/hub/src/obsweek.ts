/** "N new notes under your city this week" (MB order ret-caldera-obsidian-week-summary, 12-06). Owner only, on their own city
 *  page, only when the city carries an Underground (published by the Obsidian plugin). Design: Fable, scratchpad obsweek/DESIGN.md.
 *  N = the larger of (a) notes in the published Underground made in the last 7 days and (b) the rise in the vault total since the
 *  oldest daily snapshot of the last 7 days (obs_week, one row per owner per day, written when the owner opens the city). */
type Q = (sql: string) => { run: (...a: unknown[]) => unknown; get: (...a: unknown[]) => unknown; all: (...a: unknown[]) => unknown[] };
const DAY = 86_400_000;
export interface OwStats { total: number; recent: number }
/** the Underground's total and the notes made in the last 7 days, from a city page; null when it has no Underground */
export function owStats(html: string, nowMs = Date.now()): OwStats | null {
  const m = html.match(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/); if (!m) return null;
  let d: any; try { d = JSON.parse(m[1]); } catch { return null; }
  const u = d?.under; if (!u || typeof u.total !== "number") return null;
  const gen = Date.parse(String(d.generated || "")), since = Number.isFinite(gen) ? Math.max(0, Math.floor((nowMs - gen) / DAY)) : 0;
  const recent = Array.isArray(u.nodes) ? u.nodes.filter((n: any) => typeof n?.a === "number" && n.a + since <= 7).length : 0;
  return { total: Math.max(0, Math.round(u.total)), recent };
}
export function owStore(q: Q) {
  q("CREATE TABLE IF NOT EXISTS obs_week (owner TEXT NOT NULL, day TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY (owner, day))").run();
  return {
    /** keep today's total; return the notes added this week */
    week(owner: string, s: OwStats, nowMs = Date.now()): number {
      const day = new Date(nowMs).toISOString().slice(0, 10), from = new Date(nowMs - 7 * DAY).toISOString().slice(0, 10);
      q("INSERT INTO obs_week (owner, day, total) VALUES (?,?,?) ON CONFLICT(owner, day) DO UPDATE SET total=excluded.total").run(owner, day, s.total);
      q("DELETE FROM obs_week WHERE owner=? AND day<?").run(owner, new Date(nowMs - 30 * DAY).toISOString().slice(0, 10));
      const b = q("SELECT total FROM obs_week WHERE owner=? AND day>=? AND day<? ORDER BY day LIMIT 1").get(owner, from, day) as { total: number } | undefined;
      return Math.max(s.recent, b ? Math.max(0, s.total - b.total) : 0);
    },
  };
}
const fmt = (n: number) => n.toLocaleString("en-US");
const GL = (none: boolean) => `<svg class="ow-e" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M2 3.5h12M8 3.5V6M6.6 9.4l-1.7 2M9.4 9.4l1.7 2"/><circle cx="8" cy="8" r="2"/><circle cx="4" cy="12.5" r="1.5"${none ? ' stroke-dasharray="2 1.6"' : ""}/><circle cx="12" cy="12.5" r="1.5"${none ? ' stroke-dasharray="2 1.6"' : ""}/></svg>`;
/** opens the Underground in place (the city page reads #underground only on load) */
const OPEN = `var b=document.getElementById('t-under');if(b){if(b.getAttribute('aria-pressed')!=='true')b.click();return false}`;
export function owRow(n: number, total: number): string {
  if (n > 0) return `<style>${OW_CSS}</style><section class="ow" data-s="new" aria-label="Notes this week">${GL(false)}<p class="ow-l"><b>${fmt(n)} new note${n === 1 ? "" : "s"}</b> under your city this week</p>${total ? `<span class="ow-m">${fmt(total)} in all</span>` : ""}<a class="ow-a" href="#underground" onclick="${OPEN}">See them</a></section>`;
  return `<style>${OW_CSS}</style><section class="ow" data-s="none" aria-label="Notes this week">${GL(true)}<p class="ow-l">No new notes this week</p><span class="ow-m">${total ? `${fmt(total)} under your city. New ones from Obsidian show up there` : "Notes you write in Obsidian show up under your city"}</span></section>`;
}
export const OW_CSS = `.ow{box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 12px;min-height:36px;border:1px solid var(--line,#2A2A2E);border-radius:12px;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,#F2F2F5);max-width:100%;min-width:0} .ow+.ug,.sc+.ow,.rb+.ow,.nb2+.ow,.ow+.sc,.ow+.rb,.ow+.nb2{margin-top:12px} .ow-e{flex:none;display:block;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;color:var(--text-muted,#8A8A93)} .ow[data-s="new"] .ow-e{color:#8B6CF6} .ow-l{flex:1 1 200px;min-width:0;margin:0;font-weight:500;font-size:13px;line-height:1.4;color:var(--text-strong,#F2F2F5);overflow-wrap:anywhere} .ow-l b{font-weight:600;font-variant-numeric:tabular-nums} .ow[data-s="none"] .ow-l{color:var(--text-muted,#8A8A93)} .ow-m{flex:none;margin:0;font-weight:400;font-size:12.5px;line-height:1.4;color:var(--text-muted,#8A8A93);font-variant-numeric:tabular-nums} .ow-a{flex:none;display:inline-flex;align-items:center;font-weight:600;font-size:13px;line-height:1.4;color:#8B6CF6;text-decoration:none;white-space:nowrap;border-radius:4px;transition:color .15s} .ow-a:hover{color:#A995FA;text-decoration:underline;text-underline-offset:3px} .ow-a:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px} @media (pointer:coarse){.ow-a{min-height:44px;margin:-12px 0}} @media (max-width:620px){.ow-m{order:3;flex-basis:100%;padding-left:28px}} @media (prefers-reduced-motion:reduce){.ow-a{transition:none}}`;
