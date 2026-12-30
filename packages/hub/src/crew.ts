// The agent crews (Studio order cal-product-agent-crews-v1): each member city has a mayor, a general and a scout. They follow
// rules, no model call. The scout's rule picks one rival, and the crew gives the city ONE aim at it (battlehub.ts puts it into
// the night), only when the member set none. This file is pure: the rule, and every sentence of the panel. Each sentence is
// counted from stored rows; a result is said only from shots whose whole night is public (08:00 PT).
import { RAIDERS, isUnclaimed, dmgAll, weaponOf, type Shot } from "./battle";

/** aim: the crew's rival for the night. own: a target is set by the member, a strike back or a duel, so the crew adds none. */
export type CrewPlan = { kind: "aim" | "own"; rival: string | null; reason: "answer_hit" | null; n: number; /** "" = more than one weapon */ w: string };
export type CrewState = "plan" | "lock" | "battle" | "good" | "bad" | "noshot" | "result" | "morning" | "norival" | "quiet" | "off" | "own";
/** one text of the panel, from hour h of the film (0 = 08:00 PT). rows: mayor, general, scout; "" = the page counts the mayor's sites.
 *  count: the page puts the launches so far before w (only in the film of a public night) */
export type CrewView = { h: number; st: CrewState; k: string; l: string; w: string; /** 0 mayor, 1 general, 2 scout */ lead: 0 | 1 | 2; rows: [string, string, string]; /** the rival, launches at it, launches from it, and over which nights */ rival?: [string, number, number, string]; title?: [string, string]; count?: 1 };
export type CrewData = { off?: 1; views: CrewView[] };

/** the smallest damage share (of one tower) that counts as "got through"; under it the panel says the shield held */
export const THROUGH = 0.001;

/** The scout's rule: the city that sent the most launches here last night. A tie goes to the larger damage, then the older city id.
 *  ok: the same checks as a member's own aim, so a city that may not be answered is passed over for the next one. */
export function scoutRival(id: string, last: Shot[], ok: (rival: string) => boolean): CrewPlan | null {
  const by = new Map<string, { n: number; dmg: number; w: Set<string> }>();
  for (const s of last) {
    if (s.d !== id || s.a === id || s.a === RAIDERS || s.a.startsWith("~") || isUnclaimed(s.a)) continue;
    const o = by.get(s.a) || { n: 0, dmg: 0, w: new Set<string>() }; o.n++; o.dmg += dmgAll(s); o.w.add(s.w); by.set(s.a, o);
  }
  const top = [...by].sort((a, b) => b[1].n - a[1].n || b[1].dmg - a[1].dmg || (a[0] < b[0] ? -1 : 1)).find(([r]) => ok(r)); if (!top) return null;
  return { kind: "aim", rival: top[0], reason: "answer_hit", n: top[1].n, w: top[1].w.size === 1 ? [...top[1].w][0]! : "" };
}

/** The night's aims with the crews' aims in them. A city that already has an aim or a strike back keeps its own choice. */
export function withCrews(aims: Map<string, string[]>, strikes: Map<string, string>, plans: Map<string, CrewPlan>, ok: (a: string, d: string) => boolean): Map<string, string[]> {
  const out = new Map(aims);
  for (const [id, p] of plans) if (p.kind === "aim" && p.rival && !aims.get(id)?.length && !strikes.has(id) && ok(id, p.rival)) out.set(id, [p.rival]);
  return out;
}

/** what one city's public nights say */
export type CrewFacts = { out: number; cities: number; /** launches at the rival, and how many got through */ hit: number; through: number; big: number; shielded: boolean; inc: number; incMax: number; incShield: boolean };
export function crewFacts(id: string, shots: Shot[], rival: string | null): CrewFacts {
  const out = shots.filter(s => s.a === id), to = rival ? out.filter(s => s.d === rival) : [], inc = shots.filter(s => s.d === id), max = (l: Shot[]) => l.reduce((m, s) => Math.max(m, dmgAll(s)), 0);
  return { out: out.length, cities: new Set(out.map(s => s.d)).size, hit: to.length, through: to.filter(s => dmgAll(s) >= THROUGH).length, big: max(to), shielded: to.length > 0 && to.every(s => (s.x?.sh || 0) > 0),
    inc: inc.length, incMax: max(inc), incShield: inc.length > 0 && inc.every(s => (s.x?.sh || 0) > 0) };
}

const pl = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`, lau = (n: number) => n + (n === 1 ? " launch" : " launches"), cities = (n: number) => n + (n === 1 ? " city" : " cities");
const pct = (f: number) => { const p = Math.min(100, f * 100); return p < 10 ? String(Math.round(p * 10) / 10) : String(Math.round(p)); };
const share = (f: number) => f < THROUGH ? "under 0.1%" : pct(f) + "%";
const sent = (p: CrewPlan) => p.w ? pl(p.n, weaponOf(p.w).name.toLowerCase()) : lau(p.n);
/** a handle in a cast row (34 characters in all) */
export const cut = (h: string) => h.length > 20 ? h.slice(0, 19) + "…" : h;

export type CrewInput = {
  me: string; /** the member's public handle */ handle: string; film: "build" | "battle"; /** the member left the battles */ off: boolean;
  /** build film: what is true now. day before the lock, lock 19:45-20:00 PT, night 20:00-08:00 PT, morning: the first two hours after 08:00 PT */ phase: "day" | "lock" | "night" | "morning";
  /** the plan of the coming or running night; null: the scout found no rival; undefined: no plan was stored */ plan: CrewPlan | null | undefined;
  /** the city has a missile for the coming night (the public arsenal count) */ ready: boolean;
  /** the newest public night: its stored plan and shots */ last: { plan: CrewPlan | null | undefined; shots: Shot[] } | null;
  /** battle film: the public night before the film's night; build film: the public night before `last` */ before: Shot[];
  /** no commit in 24 hours and no launch in the public nights of the last 48 hours */ quiet: boolean;
  /** battle film: the page holds every launch of the night, so it may count them */ counted?: boolean;
  /** the public handle of a city this page may name, or null */ name: (id: string) => string | null;
};

/** the panel's texts for one film */
export function crewViews(i: CrewInput): CrewData {
  const REST = "rests until 08:00 PT", ONE = "last night", TWO = "in 2 nights", id = i.me, at = (h: number, v: Omit<CrewView, "h">): CrewView => ({ h, ...v });
  const nameOf = (p: CrewPlan | null | undefined) => p?.kind === "aim" && p.rival ? i.name(p.rival) : null;
  const score = (r: string | null | undefined, who: string | null, shots: Shot[], when: string): Pick<CrewView, "rival"> => r && who ? { rival: [who, shots.filter(s => s.a === id && s.d === r).length, shots.filter(s => s.a === r && s.d === id).length, "launches " + when] } : {};
  const iron = (shots: Shot[], when: string): Pick<CrewView, "title"> => { const f = crewFacts(id, shots, null); return f.inc >= 5 && f.incShield && f.incMax < THROUGH ? { title: ["Iron Roof", `${f.inc} of ${f.inc} rockets held ${when}`] } : {}; };

  /** the plan, before the battle */
  const planned = (p: CrewPlan | null | undefined, h: number, lock: boolean, past: Shot[], when: string, ready = true): CrewView => {
    const k = lock ? "Tonight · plan locked 19:45 PT" : "Tonight", who = nameOf(p), t = iron(past, when);
    if (p === null) return at(h, { st: "norival", k, l: "No rival to answer tonight.", w: "The scout looks again at 08:00 PT tomorrow. The mayor builds.", lead: 2, rows: ["", "at ease", "leads the search"], ...t });
    if (!p || !who) return at(h, { st: "own", k, l: "The target is closed.", w: "The crew names no city for this battle. The result opens at 08:00 PT.", lead: 0, rows: ["", "on watch", "keeps watch"], ...t });
    return at(h, { st: lock ? "lock" : "plan", k, l: ready ? `The general answers @${who}.` : `The general wants to answer @${who}.`,
      w: `Why: @${who} sent ${sent(p)} at this city last night. ` + (ready ? "Open until 08:00 PT: does the answer get through?" : lock ? "No rocket was ready at the lock." : "No rocket is ready yet."),
      lead: 0, rows: ["", lock ? "plan locked" : "plans the answer", "tracks @" + cut(who)], ...score(p.rival, who, past, when), ...t });
  };
  /** the battle: no count here; the film of a public night adds its own */
  const fights = (p: CrewPlan | null | undefined, h: number, past: Shot[], when: string, ready = true): CrewView => {
    const who = nameOf(p), t = iron(past, when);
    if (!who) return at(h, { st: "battle", k: "Battle runs", l: "The general keeps watch tonight.", w: "Result at 08:00 PT.", lead: 1, rows: [REST, "leads the night", "waits for the 08:00 result"], ...t });
    return at(h, { st: "battle", k: "Battle runs", l: ready ? `Does the answer reach @${who}?` : `No rocket was ready for @${who}.`, w: "Result at 08:00 PT.", lead: 1, rows: [REST, "leads the night", "waits for the 08:00 result"], ...score(p!.rival, who, past, when), ...t });
  };
  /** the result of a public night, from its stored shots */
  const ended = (p: CrewPlan | null | undefined, h: number, shots: Shot[], past: Shot[]): CrewView => {
    const who = nameOf(p), f = crewFacts(id, shots, p?.rival || null), both = [...past, ...shots], t = iron(both, TWO), k = "Result · 08:00 PT", sc = who ? score(p!.rival, who, both, TWO) : {};
    const here = !f.inc ? "No launch hit this city." : f.incShield ? `Here: ${pl(f.inc, "rocket")} in, the shield held ${f.inc === 1 ? "it" : "each"} ${f.incMax < THROUGH ? "under 0.1%" : "to " + pct(f.incMax) + "% of a tower or less"}.` : `Here: ${pl(f.inc, "rocket")} in, the biggest took ${share(f.incMax)} of a tower.`;
    if (!who) return at(h, { st: "result", k, l: f.out ? `${lau(f.out)} landed in ${cities(f.cities)}.` : "No launch left this city.", w: here, lead: 0, rows: ["opens the build day", "on watch", "looks for a rival"], ...t });
    if (!f.hit) return at(h, { st: "noshot", k, l: `No shot went out at @${who}.`, w: `The plan was to answer @${who}. ${here}`, lead: 0, rows: ["opens the build day", "on watch", "looks for a rival"], ...sc, ...t });
    if (f.through) return at(h, { st: "good", k, l: `The answer landed: ${pl(f.through, "hit")} on @${who}.`, w: `Biggest took ${pct(f.big)}% of a tower. ${here}`, lead: 0, rows: ["opens the build day", `${f.through} of ${f.hit} got through`, "looks for a rival"], ...sc, ...t });
    return at(h, { st: "bad", k, l: `The answer fell short: 0 of ${f.hit} got through${f.shielded ? ` @${who}'s shield` : " to @" + who}.`, w: `${here} The general never fires at one city two nights in a row.`, lead: 0, rows: ["opens the build day", "no rematch tonight", "looks for a rival"], ...sc, ...t });
  };

  if (i.film === "battle" && i.last) {
    const p = i.last.plan, was = crewFacts(id, i.before, null), big = i.before.filter(s => s.d === id), views: CrewView[] = [];
    if (was.out || big.length) views.push(at(0, { st: "morning", k: "Last night", l: was.out ? `${lau(was.out)} landed in ${cities(was.cities)}.` : `${lau(big.length)} came in.`,
      w: big.length ? `${pl(big.length, "rocket")} came in. ` + (was.incShield ? `The shield held ${big.length === 1 ? "it" : "each"} ${was.incMax < THROUGH ? "under 0.1%" : "to " + pct(was.incMax) + "% of a tower or less"}.` : `The biggest took ${share(was.incMax)} of a tower.`) : "No launch hit this city.", lead: 0, rows: ["", "on watch", "looks for a rival"] }));
    if (p !== undefined) { views.push(planned(p, views.length ? 2 : 0, false, i.before, ONE)); if (p) views.push(planned(p, 11.75, true, i.before, ONE)); }
    else if (!views.length) views.push(at(0, { st: "result", k: "Today", l: "The mayor builds.", w: "The battle starts at 20:00 PT.", lead: 0, rows: ["", "on watch", "keeps watch"] }));
    views.push({ ...fights(p, 12, i.before, ONE), ...(i.counted ? { count: 1 as const } : {}) }, ended(p, 24, i.last.shots, i.before));
    return { views };
  }
  if (i.off) return { off: 1, views: [at(0, { st: "off", k: "Battles are off", l: "Battles are off for this city. The mayor builds.", w: `No rival, no target and no damage until @${i.handle} turns battles on.`, lead: 0, rows: ["", "off duty", "maps the neighbours"] })] };
  const both = [...i.before, ...(i.last?.shots || [])];
  if (i.phase === "night") return { views: [fights(i.plan, 0, both, TWO, i.ready)] };
  if (i.phase === "morning" && i.last?.plan?.kind === "aim" && nameOf(i.last.plan)) return { views: [ended(i.last.plan, 0, i.last.shots, i.before)] };
  if (i.quiet && !i.plan) return { views: [at(0, { st: "quiet", k: "Today", l: "A quiet day. Nothing to build, nothing to answer.", w: `The crew keeps watch. They start again with @${i.handle}'s next commit.`, lead: 0, rows: ["waits for the first commit", "at ease", "keeps watch"] })] };
  return { views: [planned(i.plan, 0, i.phase === "lock", both, TWO, i.ready)] };
}
