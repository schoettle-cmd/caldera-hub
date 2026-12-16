/**
 * Battle moves from real agent work (Studio order caldera_battle_ai_v1; Mike 12-11: "are users knowing the AI is doing the battle
 * ... make battles more elaborate and tied to AI activity"). Each move of a night comes from one real agent event of the member:
 *   a. agent commits: public repos only, the commit carries a coding-agent trailer (growth.ts isAgentCommit: a flag, never text)
 *   b. tasks done / notes posted that the member's own agent reports: POST /v1/agent/activity (same token, same switch
 *      "Let my agent fight tonight", 20 events a day, kinds and counts only)
 *   c. notes published from the Obsidian plugin (garden notes, the growth event kind "note")
 * Kinds and counts only: never commit messages, repo names, file names, task text or note titles.
 * Power: agent commits already buy munitions (1 point = $50k, battle.ts); a task done adds $50k of munitions (Build); a note
 * published adds 1 point of shield, at most 5 a night (Defend). Only for members whose switch is on. Team accounts (agent-team)
 * may report events only for practice matches: their moves are marked team and never feed a nightly battle.
 * Events: battle_move_agent_event (kind, source), battle_ai_view. Tag caldera_battle_ai_v1.
 */
import type { GEvent } from "./growth";

export const BAI_TAG = "caldera_battle_ai_v1";
export const BAI = { perDay: 20, usdTask: 50_000, usdCommit: 50_000, shNote: 0.01, notesMax: 5, movesMax: 30, shMax: 0.95 };
type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };

export type AiKind = "commit" | "task" | "note" | "orders";
export type AiSrc = "agent" | "person" | "team";
/** one move. side: "me" is the member, "foe" the other side. n: how many events it stands for. */
export interface AiMove { side: "me" | "foe"; src: AiSrc; kind: AiKind; n: number; at: number; type: "attack" | "build" | "defend" | "orders"; usd: number; sh: number; from: "github" | "api" | "obsidian" | "page" }
export const ACT_KINDS = ["task", "note"] as const;

export function battleAiStore(q: Q) {
  q("CREATE TABLE IF NOT EXISTS agent_activity (k INTEGER PRIMARY KEY AUTOINCREMENT, member TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, team INTEGER NOT NULL DEFAULT 0)").run();
  q("CREATE INDEX IF NOT EXISTS agent_activity_m ON agent_activity (member, at)").run();
  q("CREATE TABLE IF NOT EXISTS battle_ai_moves (bid TEXT NOT NULL, member TEXT NOT NULL, json TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (bid, member))").run();
  const num = (sql: string, ...a: any[]) => Number((q(sql).get(...a) as any)?.n) || 0;
  return {
    add: (member: string, kind: string, at: number, team: boolean) => q("INSERT INTO agent_activity (member, kind, at, team) VALUES (?,?,?,?)").run(member, kind, at, team ? 1 : 0),
    countSince: (member: string, from: number) => num("SELECT COUNT(*) n FROM agent_activity WHERE member=? AND at>=?", member, from),
    acts: (member: string, from: number, to: number): { kind: string; at: number; team: number }[] =>
      q("SELECT kind, at, team FROM agent_activity WHERE member=? AND at>=? AND at<? ORDER BY at").all(member, from, to) as any[],
    save: (bid: string, member: string, moves: AiMove[], at: number) => q("INSERT OR REPLACE INTO battle_ai_moves VALUES (?,?,?,?)").run(bid, member, JSON.stringify(moves), at),
    moves: (bid: string, member: string): AiMove[] | null => { const r = q("SELECT json FROM battle_ai_moves WHERE bid=? AND member=?").get(bid, member) as any; return r ? JSON.parse(r.json) : null; },
    all: (bid: string): { member: string; moves: AiMove[] }[] => (q("SELECT member, json FROM battle_ai_moves WHERE bid=?").all(bid) as any[]).map(r => ({ member: r.member, moves: JSON.parse(r.json) })),
    forget: (member: string) => { q("DELETE FROM agent_activity WHERE member=?").run(member); q("DELETE FROM battle_ai_moves WHERE member=?").run(member); },
    stats: (from: number) => ({ events: num("SELECT COUNT(*) n FROM agent_activity WHERE at>=? AND team=0", from), members: num("SELECT COUNT(DISTINCT member) n FROM agent_activity WHERE at>=? AND team=0", from),
      team: num("SELECT COUNT(*) n FROM agent_activity WHERE at>=? AND team=1", from) }),
  };
}
export type BattleAiStore = ReturnType<typeof battleAiStore>;

const HOUR = 3600_000;
/**
 * The member's moves for one work day, from real events only. events: the member's growth events; acts: agent_activity rows;
 * inDay: is this time inside the work day. practice: team rows count (a practice match); else team rows never count.
 * Agent commits and notes are grouped by the hour ("3 agent commits"); each reported task is its own move.
 */
export function aiMovesOf(events: GEvent[], acts: { kind: string; at: number; team: number }[], inDay: (t: number) => boolean, o: { practice?: boolean } = {}): AiMove[] {
  const out: AiMove[] = [], group = new Map<string, AiMove>();
  const bump = (key: string, m: AiMove) => { const g = group.get(key); if (g) { g.n++; g.at = Math.max(g.at, m.at); } else { group.set(key, m); out.push(m); } };
  for (const e of events) {
    if (e.v || !inDay(e.ts)) continue;
    if (e.k === "commit" && e.x?.ag) bump("c" + Math.floor(e.ts / HOUR), { side: "me", src: "agent", kind: "commit", n: 1, at: e.ts, type: "attack", usd: 0, sh: 0, from: "github" });
    else if (e.k === "note") bump("n" + Math.floor(e.ts / HOUR), { side: "me", src: "agent", kind: "note", n: 1, at: e.ts, type: "defend", usd: 0, sh: 0, from: "obsidian" });
  }
  for (const a of acts) {
    if (!inDay(a.at) || (a.team && !o.practice)) continue;
    const src: AiSrc = a.team ? "team" : "agent";
    if (a.kind === "task") out.push({ side: "me", src, kind: "task", n: 1, at: a.at, type: "build", usd: 0, sh: 0, from: "api" });
    else if (a.kind === "note") bump((a.team ? "tn" : "an") + Math.floor(a.at / HOUR), { side: "me", src, kind: "note", n: 1, at: a.at, type: "defend", usd: 0, sh: 0, from: "api" });
  }
  out.sort((a, b) => a.at - b.at);
  // the effect of each move: commits show the munitions they already bought; tasks add munitions; notes add shield (capped)
  let notes = 0;
  for (const m of out) {
    if (m.kind === "commit") m.usd = m.n * BAI.usdCommit;
    else if (m.kind === "task") m.usd = m.n * BAI.usdTask;
    else if (m.kind === "note") { const k = Math.max(0, Math.min(m.n, BAI.notesMax - notes)); notes += k; m.sh = Math.round(k * BAI.shNote * 100) / 100; }
  }
  return out.slice(-BAI.movesMax);
}
/** what the moves add to the fighter on top of its arsenal: commits are counted there already */
export const aiPower = (moves: AiMove[]) => ({ usd: moves.filter(m => m.kind === "task").reduce((t, m) => t + m.usd, 0), sh: Math.round(moves.reduce((t, m) => t + m.sh, 0) * 100) / 100 });

const usdS = (n: number) => n >= 1e6 ? `$${Math.round(n / 1e5) / 10}M` : `$${Math.round(n / 1e3)}k`;
/** the plain words of one move: [kind with count, move type, effect] */
export function moveWords(m: AiMove): [string, string, string] {
  if (m.kind === "commit") return [m.n === 1 ? "1 agent commit" : `${m.n} agent commits`, "Attack", `+${usdS(m.usd)} munitions`];
  if (m.kind === "task") return [m.n === 1 ? "Task done" : `${m.n} tasks done`, "Build", `+${usdS(m.usd)} munitions`];
  if (m.kind === "note") return [m.n === 1 ? "Note published" : `${m.n} notes published`, "Defend", m.sh > 0 ? `+${Math.round(m.sh * 100)}% shield` : "Shield full for tonight"];
  return ["Orders set", "Orders", m.src === "team" ? "Scripted" : "Tonight's plan"];
}
/** counts only, for the read-back: kind, source, n, move type, effect. No content, no handles. */
export const readBack = (moves: AiMove[]) => moves.map(m => ({ side: m.side, src: m.src, kind: m.kind, from: m.from, n: m.n, type: m.type, effect: moveWords(m)[2], at: new Date(m.at).toISOString() }));
