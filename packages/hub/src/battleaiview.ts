/**
 * The move timeline (caldera_battle_ai_v1, design ~/caldera-studio/design/battle-ai-v1.html by Fable): one column per side,
 * each move with its source ("Your agent did this", "You did this", "Caldera team (scripted)"), kind with count, type and effect.
 * Kinds and counts only: there is no slot for any text a member wrote. Must sit inside .ap-page (it reads its variables).
 */
import { esc } from "./challengepage";
import { ORD, ptTime } from "./agentbattle";
import { moveWords, type AiMove } from "./battleai";

export const BT_CSS = `.bt{container-type:inline-size;margin:28px 0}.bt-h{margin:0 0 4px;font:700 16px var(--font-body);color:var(--text-strong)}.bt-how{margin:0 0 16px;font-size:14px;line-height:1.45;color:var(--text-muted)}.bt-sides{display:grid;gap:20px 16px}.bt-side{min-width:0}.bt-who{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;min-height:24px;margin:0 0 4px;font:600 15px var(--font-body);color:var(--text-strong)}.bt-tot{display:flex;flex-wrap:wrap;gap:2px 14px;margin:0 0 8px;font-size:12.5px;color:var(--text-muted)}.bt-tot span{display:inline-flex;align-items:center;gap:6px}.bt-tot b{color:var(--text-strong);font-variant-numeric:tabular-nums}.bt-dot,.bt-move::before{box-sizing:border-box;flex:none;width:10px;height:10px;border:2px solid var(--text-strong);border-radius:2px;background:var(--text-strong)}.bt-dot.bt-human,.bt-human::before{background:var(--bg-raised);border-radius:50%}.bt-dot.bt-team,.bt-team::before{background:var(--bg-raised)}.bt-list{list-style:none;margin:0;padding:14px 10px 0 15px;border:1px solid var(--line);border-radius:12px;background:var(--bg-raised)}.bt-move{position:relative;padding:0 0 14px 14px;border-left:2px solid var(--line)}.bt-move::before{content:"";position:absolute;left:-6px;top:5px}.bt-move:last-child{border-left-color:transparent}.bt-top,.bt-sub{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;margin:0}.bt-top{font-size:14.5px;color:var(--text)}.bt-type{font-weight:600;color:var(--text-strong)}.bt-attack .bt-type{color:var(--bad)}.bt-build .bt-type{color:var(--warn)}.bt-defend .bt-type{color:var(--ok)}.bt-time{margin-left:auto;font:500 12.5px var(--font-mono);color:var(--text-muted);font-variant-numeric:tabular-nums}.bt-sub{align-items:center;margin-top:4px}.bt-fx{font:500 12px var(--font-mono);color:var(--text-strong)}.bt-src{display:inline-flex;align-items:center;gap:4px;margin-left:auto;padding:0 7px 0 5px;border:1px solid var(--text-strong);border-radius:6px;background:var(--text-strong);color:var(--bg);font:600 11.5px/1.7 var(--font-body);white-space:nowrap}.bt-src svg{width:13px;height:13px}.bt-human .bt-src,.bt-team .bt-src{background:none;color:var(--text-strong)}.bt-team .bt-src{border-style:dashed}.bt-empty{margin:0;padding:16px;border:1px dashed var(--line);border-radius:12px;font-size:14.5px;line-height:1.45;color:var(--text-strong)}@container (min-width:560px){.bt-sides{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
/** the agent glyph of agentbattle ICON("2"), written out: the two modules import each other */
const AGENT_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M12 8V4.5M9 13h.01M15 13h.01M9.5 16h5"/></svg>`;
const PERSON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5"/></svg>`;
export interface BtSide { who: string; /** html, already escaped */ moves: AiMove[]; kind: "member" | "team" | "rivals"; own: boolean; empty?: string; orders?: string }

function moveLi(m: AiMove, s: BtSide): string {
  const [kindW, typeW, fx0] = moveWords(m), at = new Date(m.at), human = m.src === "person", team = m.src === "team";
  const fx = m.kind === "orders" ? (s.kind === "team" ? `Scripted: ${s.orders || "Balanced"}` : s.orders || fx0) : fx0;
  const badge = team ? `${AGENT_SVG}Caldera team (scripted)` : human ? `${PERSON_SVG}${s.own && s.kind === "member" ? "You did this" : "A person did this"}` : `${AGENT_SVG}${s.own && s.kind === "member" ? "Your agent did this" : "Their agent did this"}`;
  const cls = `bt-move ${team ? "bt-team" : human ? "bt-human" : "bt-agent"}${m.type === "orders" ? "" : " bt-" + m.type}`;
  const kind = m.kind === "orders" ? (human ? "Set by hand" : "Set by the agent") : kindW;
  return `<li class="${cls}"><p class="bt-top"><b class="bt-type">${esc(typeW)}</b><span class="bt-kind">${esc(kind)}</span><time class="bt-time" datetime="${at.toISOString()}">${ptTime(m.at)}</time></p><p class="bt-sub"><span class="bt-fx">${esc(fx)}</span><span class="bt-src">${badge}</span></p></li>`;
}
function sideHtml(s: BtSide): string {
  const ag = s.moves.filter(m => m.src === "agent").length, hu = s.moves.filter(m => m.src === "person").length, tm = s.moves.filter(m => m.src === "team").length;
  const tot = s.kind === "team" ? `<span><i class="bt-dot bt-team"></i>Scripted moves <b>${tm}</b></span>`
    : tm && !ag && !hu ? `<span><i class="bt-dot bt-team"></i>Team moves <b>${tm}</b></span>`   // a team test account: no zero rows next to its count
    : `<span><i class="bt-dot"></i>Agent moves <b>${ag}</b></span><span><i class="bt-dot bt-human"></i>Person moves <b>${hu}</b></span>${tm ? `<span><i class="bt-dot bt-team"></i>Team moves <b>${tm}</b></span>` : ""}`;
  const body = s.moves.length ? `<ol class="bt-list">${s.moves.map(m => moveLi(m, s)).join("")}</ol>` : `<p class="bt-empty">${esc(s.empty || "No agent work yet today. Agent commits, tasks and notes become moves.")}</p>`;
  return `<section class="bt-side"><h3 class="bt-who">${s.who}</h3><p class="bt-tot">${tot}</p>${body}</section>`;
}
/** the whole section, times in Pacific time */
export function btSection(a: BtSide, b: BtSide): string {
  return `<section class="bt" aria-labelledby="bt-h"><h2 class="bt-h" id="bt-h">Moves from agent work</h2><p class="bt-how">Each agent commit batch, task done and note published is one move. Commits attack, tasks build, notes defend. Times are Pacific time.</p><div class="bt-sides">${sideHtml(a)}${sideHtml(b)}</div></section>`;
}
export const ordWord = (o: string | undefined) => ORD[o || "bal"] || "Balanced";
