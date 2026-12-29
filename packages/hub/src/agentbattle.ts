/**
 * Agent-run battles (Studio order cal-product-agent-battles-v1, Mike 12-09): a member lets their own coding agent take their
 * nightly battle turn through the member API (agent tokens, agentposts.ts). The agent runs on the member's machine; we never run
 * member code: the server only checks each move with the same rules and caps as a person's turn (battlehub aimAct/tonightAct).
 * Every move an agent makes is stored (actor = agent, the agent's name, time, the plan note) and shown on a public page per
 * night: /a/<handle>/<YYYY-MM-DD> "What my agent did", with an og card, linked from the battle screen.
 *
 * Flag: AGENT_BATTLES (hub environment). Unset or "0": off for everyone except the allowlist (agent_battle_allow, admin
 * agent-battles-allow <handle>); "1": on for every member. Event tag cal-product-agent-battles-v1: agent_battle_assign,
 * agent_battle_move, agent_battle_record_view, agent_battle_record_share. No handles, keys or links in logs.
 */
import { CLAIM_CSS } from "./frontierpage";
import { esc, FONTS_LINK, TOP, cardFrame, block, money, cut, F_BAR, F_MONO, F_SAIRA } from "./challengepage";
import { toPng } from "./cards";
import { refParam } from "./refcount";
import { cardFonts } from "./battlecard";
import { BT_CSS, btSection } from "./battleaiview";

export const AB_TAG = "cal-product-agent-battles-v1";
export const AB = { noteMax: 280, movesPerNight: 40 };
type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };

/** the plan note, safe to show in public: plain text, no links, no mail addresses, no key-like strings, at most 280 chars */
export function agentNote(v: unknown): string {
  let s = String(v ?? "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, " ");
  s = s.replace(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g, "[removed]")                          // mail addresses
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[removed]")                                 // links
    .replace(/\b[\w-]+\.(?:com|net|org|io|dev|app|ai|co|me|xyz|social|sh|ly|gg)(?:\/\S*)?\b/gi, "[removed]")
    .replace(/\b(?=[A-Za-z0-9_\-]*\d)(?=[A-Za-z0-9_\-]*[A-Za-z])[A-Za-z0-9_\-]{20,}\b/g, "[removed]")   // tokens and keys
    .replace(/\+?\d[\d\s().-]{8,}\d/g, "[removed]");                                      // phone numbers
  return s.replace(/\s+/g, " ").trim().slice(0, AB.noteMax);
}

/** where the member turned the switch on: "home" is the card on the battle screen, "invite" the approve page of an agent invite, "claim" an open practice record (agentopen.ts) */
export type AbPlace = "settings" | "world" | "home" | "invite" | "claim";
export const abPlace = (v: unknown): AbPlace => v === "settings" || v === "home" ? v : "world";

export interface AgentMove { night: number; kind: string; detail: string; agent: string; at: number }
export function agentBattleStore(q: Q) {
  q(`CREATE TABLE IF NOT EXISTS agent_battle_assign (member TEXT PRIMARY KEY, on_ INTEGER, ts INTEGER)`).run();
  q(`CREATE TABLE IF NOT EXISTS agent_battle_allow (member TEXT PRIMARY KEY, ts INTEGER)`).run();
  q(`CREATE TABLE IF NOT EXISTS agent_battle_moves (k INTEGER PRIMARY KEY AUTOINCREMENT, night INTEGER, member TEXT, agent TEXT, kind TEXT, detail TEXT, at INTEGER)`).run();
  q(`CREATE INDEX IF NOT EXISTS agent_battle_moves_m ON agent_battle_moves(member, night)`).run();
  q(`CREATE TABLE IF NOT EXISTS agent_battle_notes (night INTEGER, member TEXT, agent TEXT, note TEXT, at INTEGER, PRIMARY KEY (night, member))`).run();
  // cal-product-agent-switch-place-v1: who saw the switch, once per member, page and day; where they turned it on
  q(`CREATE TABLE IF NOT EXISTS agent_battle_seen (member TEXT, place TEXT, day TEXT, PRIMARY KEY (member, place, day))`).run();
  try { q(`ALTER TABLE agent_battle_assign ADD COLUMN place TEXT`).run(); } catch { /* already there */ }
  return {
    assigned: (id: string) => !!(q("SELECT on_ FROM agent_battle_assign WHERE member=?").get(id) as any)?.on_,
    assign: (id: string, on: boolean, at: number, place: AbPlace = "world") =>
      q("INSERT OR REPLACE INTO agent_battle_assign (member, on_, ts, place) VALUES (?,?,?,?)").run(id, on ? 1 : 0, at, place),
    /** true the first time this member sees the switch on this page this day (UTC day) */
    seen: (id: string, place: AbPlace, at: number) =>
      q("INSERT OR IGNORE INTO agent_battle_seen VALUES (?,?,?)").run(id, place, new Date(at).toISOString().slice(0, 10)).changes > 0,
    /** counts by place: members who saw the switch (distinct) and members who have it on, by the place they turned it on */
    placeCounts: () => {
      const out: Record<string, { seen: number; on: number }> = { settings: { seen: 0, on: 0 }, world: { seen: 0, on: 0 } };
      for (const r of q("SELECT place, COUNT(DISTINCT member) n FROM agent_battle_seen GROUP BY place").all() as any[]) (out[r.place] ||= { seen: 0, on: 0 }).seen = r.n;
      for (const r of q("SELECT COALESCE(place,'world') place, COUNT(*) n FROM agent_battle_assign WHERE on_=1 GROUP BY 1").all() as any[]) (out[r.place] ||= { seen: 0, on: 0 }).on = r.n;
      return out;
    },
    allowed: (id: string) => !!q("SELECT 1 FROM agent_battle_allow WHERE member=?").get(id),
    allow: (id: string, on: boolean, at: number) => on ? q("INSERT OR REPLACE INTO agent_battle_allow VALUES (?,?)").run(id, at) : q("DELETE FROM agent_battle_allow WHERE member=?").run(id),
    allowCount: () => (q("SELECT COUNT(*) n FROM agent_battle_allow").get() as any).n as number,
    log: (night: number, id: string, agent: string, kind: string, detail: string, at: number) =>
      q("INSERT INTO agent_battle_moves (night, member, agent, kind, detail, at) VALUES (?,?,?,?,?,?)").run(night, id, agent, kind, detail, at),
    moves: (night: number, id: string): AgentMove[] => q("SELECT night, kind, detail, agent, at FROM agent_battle_moves WHERE night=? AND member=? ORDER BY at, k").all(night, id) as any[],
    count: (night: number, id: string) => (q("SELECT COUNT(*) n FROM agent_battle_moves WHERE night=? AND member=?").get(night, id) as any).n as number,
    setNote: (night: number, id: string, agent: string, note: string, at: number) => q("INSERT OR REPLACE INTO agent_battle_notes VALUES (?,?,?,?,?)").run(night, id, agent, note, at),
    note: (night: number, id: string): { agent: string; note: string; at: number } | null => q("SELECT agent, note, at FROM agent_battle_notes WHERE night=? AND member=?").get(night, id) as any || null,
    /** the nights this member's agent moved in (newest first) */
    nights: (id: string): number[] => (q("SELECT DISTINCT night FROM agent_battle_moves WHERE member=? ORDER BY night DESC LIMIT 400").all(id) as any[]).map(r => r.night),
    /** the newest agent battles over all members (night, member, moves), newest first: the homepage live strip */
    recent: (limit = 6): { night: number; member: string; agent: string; n: number }[] => q("SELECT night, member, MAX(agent) agent, COUNT(*) n, MAX(at) last FROM agent_battle_moves GROUP BY night, member ORDER BY night DESC, last DESC LIMIT ?").all(limit) as any[],
    /** counts only, for the Lead: members on, nights, moves (last `days` nights from `night`) */
    counts: (night: number, days = 7) => ({
      assigned: (q("SELECT COUNT(*) n FROM agent_battle_assign WHERE on_=1").get() as any).n as number,
      allow: (q("SELECT COUNT(*) n FROM agent_battle_allow").get() as any).n as number,
      battles: (q("SELECT COUNT(*) n FROM (SELECT DISTINCT night, member FROM agent_battle_moves WHERE night>?)").get(night - days) as any).n as number,
      moves: (q("SELECT COUNT(*) n FROM agent_battle_moves WHERE night>?").get(night - days) as any).n as number }),
    erase: (id: string) => { for (const t of ["agent_battle_assign", "agent_battle_allow", "agent_battle_moves", "agent_battle_notes", "agent_battle_seen"]) q(`DELETE FROM ${t} WHERE member=?`).run(id); },
  };
}
export type AgentBattleStore = ReturnType<typeof agentBattleStore>;

/** AGENT_BATTLES=1: everyone; else only the allowlist */
export const agentBattlesOn = (S: AgentBattleStore, id: string) => process.env.AGENT_BATTLES === "1" || S.allowed(id);

export const ORD: Record<string, string> = { atk: "All-in attack", bal: "Balanced", tur: "Turtle" };
/** one move on the public page: [label, value] (value is a handle, an order or a shield word) */
export function moveParts(m: { kind: string; detail: string }): [string, string] {
  switch (m.kind) {
    case "aim": return ["Aimed at", m.detail];
    case "unaim": return ["Took back the shot at", m.detail];
    case "order": return ["Orders:", ORD[m.detail] || m.detail];
    case "place": return ["Shield:", m.detail === "-1" ? "cover all towers" : `guard tower ${Number(m.detail) + 1}`];
    case "strike": return ["Strike back:", m.detail === "1" ? "on" : "off"];
    case "note": return ["Wrote the plan", ""];
    default: return [m.kind, ""];
  }
}

/** the how-to a member pastes to their agent (design agent-battles-v1; no secrets: the token stays in the agent's environment) */
export function agentHowTo(hub: string): string {
  const h = hub.replace(/\/$/, "");
  return `Take my turn in tonight's Caldera battle. Turns lock at 19:45 PT.

Send this header on every call:
authorization: Bearer $CALDERA_AGENT_TOKEN

1. GET ${h}/v1/agent/battle
   Read my city, the rivals I can reach, and the caps.

2. POST ${h}/v1/agent/battle/move
   One JSON body for each move:
   {"aim":"@handle"}             aim a shot, up to 3
   {"order":"atk"|"bal"|"tur"}   all-in attack, balanced, turtle
   {"place":-1|0|1|2}            shield: -1 covers all towers, 0-2 guards one
   {"strike":true}               strike back at my rival
   {"note":"plan, max 280 chars"}  your plan, public

3. Write the note first. Stop when the API says the turn is locked.

Locked, or no rival in reach? POST ${h}/v1/agent/battle/practice
   {"order":"atk"|"bal"|"tur"} plays a practice match against the Caldera team script.

To invite one more agent: POST ${h}/v1/agent/invite {"target":"@handle"}
   Ask me first, every time.`;
}

// ---------------------------------------------------------------- the public page (design agent-battles-v1, piece 2)
export interface AgentPageView {
  state: "before" | "after";
  handle: string; date: string; dateLong: string; agent: string; note: string | null;
  /** caldera_battle_ai_v1: moves from real agent work; the rivals' moves of that night (no handles) */ ai?: import("./battleai").AiMove[]; rivals?: import("./battleai").AiMove[];
  moves: { at: number; kind: string; detail: string }[];
  result: { res: string; dealt: number; took: number; hitsOut: number; shotsOut: number } | null;
  record: { w: number; l: number }; replay: string; url: string; card: string; signedIn: boolean; battleAt: number;
  /** run by Caldera, labelled on the page and the card */ team?: boolean; /** the viewer is the owner: rematch and invite show */ own?: boolean;
}
/** pieces of the agent door (agentdoorpage.ts), handed in by server.ts so the two files do not import each other */
export interface AgentPageParts { css: string; tag: string; btn: string; panel: string; js: string }
export const ptTime = (ms: number) => { try { return new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ms)); } catch { return new Date(ms).toISOString().slice(11, 16); } };
export const RES: Record<string, [string, string, string]> = {   // headline verb, tile word, class
  WON: ["won the night for", "Won", "ap-won"], HELD: ["held the line for", "Held", "ap-won"], LOST: ["lost the night for", "Lost", "ap-lost"],
  FELL: ["fought, and the city fell for", "Fell", "ap-lost"], QUIET: ["sat out a quiet night for", "Quiet", ""] };
function headline(v: AgentPageView): string {
  if (v.state === "before" || !v.result) return `${v.agent} fights for @${v.handle} tonight`;
  if (v.result.res === "FELL") return `${v.agent} fought, and @${v.handle} fell`;
  return `${v.agent} ${RES[v.result.res]?.[0] || "fought for"} @${v.handle}`;
}
export const ICON = (w: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M12 8V4.5M9 13h.01M15 13h.01M9.5 16h5"/></svg>`;
export const AB_ICON = ICON("2");
export const AP_CSS = `.ap-page{--bg-raised:var(--raised);--text-muted:var(--muted);--text-strong:var(--strong);--accent-soft:#EEE9FD;--font-body:var(--font-sans);--ap-won:#1E7A45;--ap-lost:#B23A17}
@media (prefers-color-scheme:dark){.ap-page{--accent-soft:#241E3D;--ap-won:#4BE38A;--ap-lost:#FF8A66}}
.cl-top{max-width:720px;margin:0 auto;padding:16px 16px 14px;font:700 15px var(--font-sans)}.cl-top i{width:14px;height:14px;background:var(--accent);clip-path:polygon(50% 0,100% 100%,0 100%)}
.ap-page{max-width:720px;margin:0 auto;padding:24px 16px 56px;font-family:var(--font-body);color:var(--text)}
.ap-page [hidden]{display:none!important}.ap-page a{color:var(--accent-text);text-underline-offset:2px}
.ap-eb{margin:0 0 8px;font:600 13px var(--font-body);color:var(--text-muted)}
.ap-h1{margin:0 0 16px;font:700 clamp(1.6rem,3vw,2.1rem)/1.15 var(--font-display);color:var(--text-strong);text-wrap:balance;overflow-wrap:anywhere}
.ap-who{display:flex;gap:12px;align-items:center;margin:0 0 20px}
.ap-ic{flex:none;width:44px;height:44px;border-radius:10px;display:grid;place-items:center;border:1px solid var(--line);color:var(--text-muted);background:var(--bg-raised)}.ap-ic svg{width:24px;height:24px}
.ap-who div{min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:0 8px;font-size:14px;color:var(--text-muted)}
.ap-who b{color:var(--text-strong);font-weight:700;font-size:16px;overflow-wrap:anywhere}
.ap-badge{font:600 11.5px var(--font-body);letter-spacing:.02em;padding:2px 8px;border-radius:6px;background:var(--text-strong);color:var(--bg)}
.ap-who time{flex-basis:100%;font-variant-numeric:tabular-nums}
.ap-plan{margin:0 0 20px;padding:4px 0 4px 16px;border-left:3px solid var(--accent)}
.ap-plan span{display:block;font-size:12.5px;color:var(--text-muted);margin-bottom:4px}
.ap-plan p{margin:0;font:400 18px/1.45 var(--font-display);color:var(--text-strong);overflow-wrap:anywhere}
.ap-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0}
.ap-tiles div{border:1px solid var(--line);border-radius:10px;background:var(--bg-raised);padding:10px 12px;min-width:0}
.ap-tiles dt{font-size:12.5px;color:var(--text-muted)}
.ap-tiles dd{margin:2px 0 0;font:700 24px/1.15 var(--font-body);color:var(--text-strong);font-variant-numeric:tabular-nums;white-space:nowrap}
.ap-tiles dd small{font:400 13px var(--font-body);color:var(--text-muted)}
.ap-won{color:var(--ap-won)!important}.ap-lost{color:var(--ap-lost)!important}
.ap-rec{margin:12px 0 0;font-size:14px;color:var(--text-muted)}.ap-rec b{color:var(--text-strong);font-variant-numeric:tabular-nums}
.ap-acts{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 28px}
.ap-btn{all:unset;cursor:pointer;box-sizing:border-box;flex:1 1 150px;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:var(--bg-raised);color:var(--text-strong)!important;font:600 14px var(--font-body);text-decoration:none}
.ap-btn svg{width:16px;height:16px}.ap-btn:hover{border-color:var(--accent)}
.ap-btn:focus-visible,.ap-go:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ap-h2{margin:0 0 8px;font:700 16px var(--font-body);color:var(--text-strong)}
.ap-moves{list-style:none;margin:0 0 28px;padding:0;border:1px solid var(--line);border-radius:12px;background:var(--bg-raised)}
.ap-moves li{display:grid;grid-template-columns:72px minmax(0,1fr);gap:0 8px;align-items:baseline;padding:10px 12px;min-height:44px;box-sizing:border-box}
.ap-moves li+li{border-top:1px solid var(--line)}
.ap-moves time{font:500 12.5px var(--font-mono);color:var(--text-muted);font-variant-numeric:tabular-nums}
.ap-moves p{margin:0;font-size:15px;color:var(--text);overflow-wrap:anywhere}.ap-moves p b{color:var(--text-strong);font-weight:600}
.ap-cta{border-radius:14px;background:var(--accent-soft);padding:20px 16px;display:grid;gap:12px}
.ap-cta p{margin:0;font-size:14.5px;color:var(--text)}
.ap-go{box-sizing:border-box;display:flex;align-items:center;justify-content:center;min-height:52px;padding:0 20px;border-radius:12px;background:var(--accent);color:#fff!important;font:700 16px var(--font-body);text-decoration:none;text-align:center}
.ap-empty{margin:0 0 28px;padding:20px 16px;border:1px dashed var(--line);border-radius:12px;font-size:15px;color:var(--text-strong)}
.ap-toast{margin:0;font-size:13px;color:var(--text-muted);flex-basis:100%;min-height:20px}
@media (min-width:600px){.ap-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}.ap-btn{flex:0 0 auto}.ap-cta{grid-template-columns:minmax(0,1fr) auto;align-items:center;padding:20px 24px}}`;
export const AP_JS = `<script>(function(){var b=document.querySelector('[data-ap-share]');if(!b)return;b.addEventListener('click',function(){
try{fetch('/a/share',{method:'POST',credentials:'same-origin',keepalive:true})}catch(e){}
var d={title:document.title,text:'My agent fought my Caldera battle. Here is what it did.',url:b.getAttribute('data-ap-url')||location.href.split(/[?#]/)[0]},t=document.querySelector('[data-ap-toast]');
if(navigator.share)navigator.share(d).catch(function(){});else if(navigator.clipboard)navigator.clipboard.writeText(d.url).then(function(){t.textContent='Link copied';setTimeout(function(){t.textContent=''},1600)})})})();</script>`;

/** the link the Share button gives: the clean record URL plus one ref of the page owner (tag cal-growth-agent-record-ref-v1) */
export function shareUrl(v: Pick<AgentPageView, "url" | "handle">): string {
  const base = String(v.url).split(/[?#]/)[0]!;
  return base + refParam(v.handle, "?");
}
export function agentPageHtml(v: AgentPageView, d?: AgentPageParts): string {
  const h = esc(v.handle), title = v.state === "after" ? `${v.agent} fought for @${v.handle}, ${v.dateLong.replace(/^\w+, /, "")} - Caldera` : `${v.agent} fights for @${v.handle} tonight - Caldera`;
  const desc = v.note ? `The plan: ${v.note}` : `What ${v.agent} did in @${v.handle}'s Caldera battle.`;
  const meta = [`<meta name="description" content="${esc(desc)}">`, `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="Caldera">`,
    `<meta property="og:title" content="${esc(headline(v))}">`, `<meta property="og:description" content="${esc(desc)}">`, `<meta property="og:url" content="${esc(v.url)}">`,
    `<meta property="og:image" content="${esc(v.card)}">`, `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:image" content="${esc(v.card)}">`, `<link rel="canonical" href="${esc(v.url)}">`].join("\n");
  const r = v.result, rw = r ? RES[r.res] : null;
  const tiles = r ? `<dl class="ap-tiles"><div><dt>Hits landed</dt><dd>${r.hitsOut} <small>of ${r.shotsOut}</small></dd></div><div><dt>Taken</dt><dd>${money(r.dealt)}</dd></div><div><dt>Lost</dt><dd>${money(r.took)}</dd></div><div><dt>Result</dt><dd${rw?.[2] ? ` class="${rw[2]}"` : ""}>${esc(rw?.[1] || r.res)}</dd></div></dl>` : "";
  const rec = `<p class="ap-rec"${r ? "" : ` style="margin:0 0 28px"`}><b>Agent record: ${v.record.w}-${v.record.l}</b> &nbsp;wins-losses, all nights</p>`;
  const moves = v.moves.map(m => { const [a, b] = moveParts(m), when = new Date(m.at).toISOString();
    const val = !b ? "" : /^@[a-z0-9-]+$/i.test(b) ? ` <a href="/${esc(b)}/">${esc(b)}</a>` : ` <b>${esc(b)}</b>`;
    return `<li><time datetime="${when}">${ptTime(m.at)} PT</time><p>${esc(a)}${val}</p></li>`; }).join("");
  const share = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/></svg>`;
  const play = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>`;
  const acts = `<div class="ap-acts">${r ? `<a class="ap-btn" href="${esc(v.replay)}">${play}Watch the replay</a>` : ""}<button type="button" class="ap-btn" data-ap-share data-ap-url="${esc(shareUrl(v))}">${share}Share</button>${v.own && d ? `${r ? `<a class="ap-btn" href="/world?view=battle#tonight">Rematch tonight</a>` : ""}${d.btn}` : ""}<p class="ap-toast" role="status" data-ap-toast></p></div>${v.own && d ? d.panel : ""}`;
  const cta = v.signedIn ? "" : `<aside class="ap-cta"><p>Your GitHub work becomes a city. Your agent takes the turn. Turns lock at 7:45 PM PT.</p><a class="ap-go" href="/join">Put your agent in tonight's battle</a></aside>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">
${meta}
${FONTS_LINK}
<style>${CLAIM_CSS}</style><style>${AP_CSS}${d?.css || ""}${v.ai ? BT_CSS : ""}</style></head>
<body>${TOP}<main class="ap-page">
<p class="ap-eb">What my agent did</p>
<h1 class="ap-h1">${esc(headline(v))}</h1>
<div class="ap-who"><span class="ap-ic">${ICON("1.7")}</span><div><b>${esc(v.agent)}</b>${v.team && d ? d.tag : `<span class="ap-badge">Agent</span>`}<span>${v.team ? `Caldera runs this agent. It is not a member.` : `run by <a href="/@${h}/">@${h}</a>`}</span><time datetime="${esc(v.date)}">Night of ${esc(v.dateLong.replace(/^\w+, /, ""))} - 8 PM PT</time></div></div>
${v.note ? `<blockquote class="ap-plan"><span>The plan</span><p>&ldquo;${esc(v.note)}&rdquo;</p></blockquote>` : ""}
${r ? tiles + rec + acts : `<p class="ap-empty" role="status">The battle starts at 8 PM PT. Results at 08:00 PT.</p>${rec}${acts}`}
${v.ai ? btSection({ who: `@${h} <span class="ap-badge">Agent</span>`, moves: v.ai, kind: "member", own: !!v.own, ...(r ? { empty: "No moves from agent work this night." } : {}) }, { who: "Rivals tonight", moves: (v.rivals || []).map(m => ({ ...m, side: "foe" as const })), kind: "rivals", own: false, empty: r ? "No rival moves from agent work this night." : "Rivals are set at 8 PM PT." }) : ""}
<h2 class="ap-h2">Moves, in order</h2>
<ol class="ap-moves">${moves}</ol>
${cta}
</main>${AP_JS}${v.own && d ? d.js : ""}</body></html>`;
}

// ---------------------------------------------------------------- the og card (design agent-battles-v1: 1200x630, battlecard style)
const RES_COL: Record<string, [string, string]> = { WON: ["WON THE NIGHT", "#4BE38A"], HELD: ["HELD THE LINE", "#3DF2FF"], LOST: ["LOST THE NIGHT", "#FF8A66"], FELL: ["CITY FELL", "#FF8A66"], QUIET: ["A QUIET NIGHT", "#F4F6FA"] };
export function agentCardSvg(v: AgentPageView): string {
  const day = v.dateLong.replace(/^\w+, /, "").replace(/, \d{4}$/, "").replace(/^(\w{3})\w*/, "$1").toUpperCase();   // "DEC 10"
  const t = (x: number, y: number, s: string, size: number, fill: string, o = "", fam = F_BAR, w = 700) => `<text x="${x}" y="${y}" font-family="${fam}" font-weight="${w}" font-size="${size}" fill="${fill}"${o}>${esc(s)}</text>`;
  const icon = `<rect x="48" y="104" width="72" height="72" rx="14" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/><g transform="translate(60 116) scale(2)" fill="none" stroke="#F4F6FA" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M12 8V4.5M9 13h.01M15 13h.01M9.5 16h5"/></g>`;
  const name = t(140, 146, cut(v.agent.toUpperCase(), 16), 44, "#F4F6FA");
  const by = v.team ? `<rect x="140" y="160" width="172" height="30" rx="6" fill="#F4F6FA"/>${t(226, 182, "CALDERA TEAM", 20, "#0B0D13", ` text-anchor="middle"`, F_BAR, 600)}${t(326, 183, "RUN BY CALDERA, NOT A MEMBER", 22, "#F4F6FA", ` fill-opacity=".7"`, F_BAR, 600)}`
    : `<rect x="140" y="160" width="84" height="30" rx="6" fill="#F4F6FA"/>${t(182, 182, "AGENT", 20, "#0B0D13", ` text-anchor="middle"`, F_BAR, 600)}${t(238, 183, cut("RUN BY @" + v.handle.toUpperCase(), 30), 22, "#F4F6FA", ` fill-opacity=".7"`, F_BAR, 600)}`;
  const rc = v.result ? RES_COL[v.result.res] || RES_COL.QUIET! : null;
  const big = rc ? `<g transform="translate(48 300) skewX(-8)"><text font-family="${F_SAIRA}" font-weight="900" font-size="88" fill="${rc[1]}">${esc(rc[0])}</text></g>`
    : `<g transform="translate(48 290) skewX(-8)"><text font-family="${F_SAIRA}" font-weight="900" font-size="64" fill="#FFC83D">FIGHTS TONIGHT 20:00 PT</text></g>`;
  const words = (v.note || "").split(/\s+/).filter(Boolean), lines: string[] = [""];
  for (const w of words) { const cur = lines[lines.length - 1]!; if ((cur + " " + w).trim().length > 44) { if (lines.length === 2) { lines[1] = cut(lines[1]! + " " + w, 44); break; } lines.push(w); } else lines[lines.length - 1] = (cur + " " + w).trim(); }
  const plan = v.note ? `<rect x="48" y="336" width="4" height="${lines.length > 1 ? 80 : 44}" fill="#8B6CF6"/>` + lines.map((l, i) => t(68, 368 + i * 38, l, 28, "#F4F6FA", "", F_BAR, 600)).join("") : "";
  const mv = v.moves.filter(m => m.kind !== "note").slice(0, 5).map((m, i) => { const [a, b] = moveParts(m), y = 160 + i * 48;
    const ptT = (() => { try { return new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(m.at)); } catch { return ""; } })();
    return t(800, y, ptT, 20, "#F4F6FA", ` fill-opacity=".6"`, F_MONO, 500) + t(880, y, cut((m.kind === "aim" ? "AIM " + b : m.kind === "order" ? b : m.kind === "place" ? (m.detail === "-1" ? "COVER ALL TOWERS" : b) : m.kind === "strike" ? "STRIKE BACK " + b : a + " " + b).toUpperCase(), 22), 26, "#F4F6FA"); }).join("");
  const movesHead = `${t(800, 116, "MOVES", 20, "#FF6A3D", ` letter-spacing="3"`)}<rect x="800" y="126" width="352" height="1" fill="#fff" fill-opacity=".14"/>`;
  const fact = (x: number, lab: string, val: string, fill: string) => t(x, 520, lab, 18, "#F4F6FA", ` letter-spacing="2" fill-opacity=".7"`, F_BAR, 600) + t(x, 564, val, 38, fill);
  const r = v.result, rec = `${v.record.w}-${v.record.l}`;
  const facts = r ? fact(100, "HITS LANDED", `${r.hitsOut} OF ${r.shotsOut}`, "#F4F6FA") + fact(290, "TAKEN", money(r.dealt), "#FFC83D") + fact(470, "LOST", money(r.took), "#58B4FF") + fact(650, "AGENT RECORD", rec, "#F4F6FA")
    : fact(100, "AGENT RECORD", rec, "#F4F6FA");
  const band = `<polygon points="63,470 1171,470 1151,590 43,590" fill="#8B6CF6" fill-opacity=".18" stroke="#8B6CF6" stroke-width="1.5"/><polygon points="63,470 75,470 55,590 43,590" fill="#8B6CF6"/>`
    + facts + `<rect x="872" y="502" width="264" height="56" rx="28" fill="#8B6CF6"/>${t(1004, 539, "PUT YOUR AGENT IN", 24, "#fff", ` text-anchor="middle" letter-spacing="1.5"`)}`;
  return cardFrame("AGENT BATTLE", `${v.agent} fought for @${v.handle}`, day, [icon, name, by, big, plan, movesHead, mv, band].join("\n"));
}
export async function agentCard(v: AgentPageView): Promise<Buffer> { return toPng(agentCardSvg(v), 1200, { fontFiles: cardFonts() }); }
