/**
 * The battles, wired into the hub on top of the growth simulation (growthhub.ts): it rides the growth tick (no timer of its
 * own), reads the simulation's state and the event log, and keeps its own tables (battle.ts). Routes:
 *   GET  /v1/world/battle            the Battle view's public state (every city is in the battles unless it opted out: Mike 11-08, "this is a battle between cities")
 *   GET  /v1/world/battle/me         the signed-in member: opt-in, shield, tonight's arsenal, rivals, last night's replay
 *   POST /v1/world/battle/opt        {war: true|false, waive?: bool}   join or leave (leaving rebuilds instantly)
 *   POST /v1/world/battle/aim        {target: "@h", off?: true}        manual fire, at most 3 shots tonight (optional bonus)
 *   POST /v1/world/battle/report     {freq: "daily"|"weekly"|"off"}    the battle-report email
 *   GET|POST /u/battle?t=            one-click unsubscribe (RFC 8058 POST from the List-Unsubscribe header)
 * Kill switches (in the hub's environment, then restart it): CALDERA_BATTLE=0 turns battles off (no view, no nights);
 * the report email only sends with CALDERA_BATTLE_EMAIL=1 (off until Mike approves sending).
 */
import { eveningLines, morningLines, paperDate, type BuildDay } from "./paper";
import { keepRival, scoutRival, withCrews, type CrewPlan } from "./crew";
import { cardDue } from "./agentcard.js";
import crypto from "node:crypto";
import type http from "node:http";
import { DAY, dayOf, dayKey, type GEvent, type SimOut } from "./growth";
import { POINTS } from "./points";
const POINTS_ORDER = POINTS.order;
import { WAR, RAIDERS, SWITCH_NIGHT, CLOCK_NIGHT, wavesAt, dawnAt, wholeAt, openAt, pubNight, nextEdge, launchTimes, standing01, battleAt, lockAt, bdOf, lastNight, arsenal, firedOf, reachOf, rivalOf, rankOf as levelOf, ordersFor, badgesFor, shieldAt, type Order, type OrderKey, shield, towersOf, dmgAt, dmgAll, usdOf, fallenOf, heldOf, restrike, firingOrder, fmtUsd, summaryNames, scaledDistance, isBeginner, towerH as towerHOf, resolveNight, remaining, season, scoreOf, reportFor, mvpOf, battleEmail, battleSummary, worldLines, battleStore, targetable,
  freqOf, nightOf, nightSummary, weekSummary, weekRange, sundayNight, dateLong, type Fighter, type Shot, type Report, type ReportFreq, type MailOpts, type NightSum } from "./battle";
import { battleCardSvg, battleStorySvg, battleCardAlt, weeklyCardSvg, weeklyCardAlt, fetchAvatar, avatarUri, type CardNight, type CardMe, type CardWeek, type CardWeekMe } from "./battlecard";
import type { GrowthMember } from "./growthhub";
import { giftMail } from "./giftmail";
import { withDuels } from "./challenge";
import { battleTrack } from "./battletrack";
import { homeNight, type HomeBattle } from "./homebattle";
import { ARMORY, bombOf, armoryNow, armoryStore, armoryPrefs, alertDue, alertText, armoryEmail, armoryMailDue, idleDays, checkWord, cleanTz, clockIn, openAlertAt, remindAt, type BombKind } from "./armory";
import { refParam } from "./refcount";
import { AB, abPlace, agentBattleStore, agentBattlesOn, agentNote, agentHowTo, type AgentPageView } from "./agentbattle";
import { doorStore, invitesLive, plainFighter } from "./agentdoor";
import { openStore } from "./agentopen";
import { doorHub } from "./agentdoorhub";
import { battleAiStore, aiMovesOf, aiPower, readBack, BAI, type AiMove } from "./battleai";
import { shotsFor, countOf, costOf, isUnclaimed } from "./battle";

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
export interface BattleMail { to: string; subject: string; html: string; text: string; headers?: Record<string, string>; src?: string; kind?: string; learnProgram?: string; /** the member: adds the per-send click token (email.ts mail_tokens) */ clickOwner?: string }
export interface BattleHubCtx {
  q: Q; hub: string; postal: string;
  /** agent-run battles (agentbattle.ts): a Bearer agent token's owner and agent name, the member's live agent names, events, the public page and its card */
  agent?: { tokenOf: (req: http.IncomingMessage) => { owner: string; name: string } | null; names: (owner: string) => string[];
    /** owner: count by member (agents call from curl, which the visitor count drops as a bot) */ track: (req: http.IncomingMessage, step: string, detail: string, owner?: string) => void; page: (v: AgentPageView) => string; card: (v: AgentPageView) => Promise<Buffer>;
    /** the agent door (agentdoorhub.ts) */ newId?: () => string; gift?: (id: string, key: string) => boolean; msgBlocked?: (blocker: string, blocked: string) => boolean;
    /** open practice (agentopen.ts) */ open?: { ipOf: (req: http.IncomingMessage) => string; taken: (flat: string) => boolean };
    /** the handle of any member who is not moderated, listed or not */ ownHandle?: (id: string) => string | null };
  /** challenge links on (CHALLENGE_LIVE) for this member: the battle screen shows the challenge form */
  challengeOn?: (id: string) => boolean;
  /** challenge links (challenge.ts forNight): duel aims for challenged people who claimed their city; mark = store claims, count joins */
  challenges?: (night: number, fighting: Set<string>, mark: boolean) => { duels: [string, string][] };
  growth: { /** the daily paper: what was built in a span (growthhub.ts) */ buildRaw?: (from: number, end: number) => BuildDay; sim: () => { sims: Map<string, SimOut>; events: GEvent[]; ai: Map<string, Map<string, number>> }; onTick: (fn: () => void | Promise<void>) => void;
    /** the farm recount reads the event log and AI map directly */ store?: { events: (since?: number) => GEvent[]; ai: () => Map<string, Map<string, number>> } };
  members: () => GrowthMember[];
  memberOf: (req: http.IncomingMessage) => string | null; sameOrigin: (req: http.IncomingMessage) => boolean; readBody: (req: http.IncomingMessage) => Promise<any>;
  json: (res: http.ServerResponse, status: number, body: unknown) => void;
  /** the HTML page shell the hub uses for its email landing pages */ page: (title: string, inner: string) => string;
  /** a member's confirmed, unsuppressed address (null: no address we may use) */ emailOf: (profileId: string) => string | null;
  send: (m: BattleMail) => Promise<unknown>;
  /** CALDERA_BATTLE_EMAIL=1: the report email may actually go out */ emailOn: () => boolean;
  /** the feed's system voice (sysposts.ts): idempotent by key; absent until the feed plumbing is wired */ systemPost?: (key: string, text: string, links?: string[]) => { posted: boolean; id?: string };
  /** team size, for per-capita strength and scoring (1 for a person) */ heads?: (profileId: string) => number;
  /** a personal bell alert (alerts.ts); `key` folds repeats into one row */ alertPost?: (o: { target: string; key: string; title: string; body: string; ctaLabel?: string; ctaUrl?: string; by?: string }) => void;
  /** the one-click unsubscribe-from-all link for a member */ unsubAll?: (profileId: string) => string | null;
  /** CALDERA_ARMORY_EMAIL=1: the once-a-day "Armory open" email may go out (off until Mike approves sending) */ armoryEmailOn?: () => boolean;
  /** the member's last signed-in day, "YYYY-MM-DD" Los Angeles (null: none on record); absent = no stop rule for the Armory email */ lastSeen?: (profileId: string) => string | null | undefined;
  /** Frontier lands (frontier.ts) on the map now. Never a target: the Armory names them only to refuse them */ lands?: () => { login: string }[];
  /** the feed post id written for a sysposts key ("battle:<day>"), for the gift email's summary link */ sysPosted?: (key: string) => string | null;
  /** SVG -> PNG (cards.ts toPng), for the bomb images in the gift email */ png?: (svg: string, width: number) => Promise<Buffer>;
  /** a member's public avatar path on the hub ("/@h/avatar.png"), or null: the battle deck shows it next to their name (Mike 11-20) */ avatar?: (profileId: string) => string | null;
  /** the bytes of that public avatar, read on the server (the battle picture embeds it); absent: fetched from the hub with a short timeout */ avatarBytes?: (profileId: string) => Buffer | null;
  /** SVG -> PNG for the battle picture, with its fonts (cards.ts toPng + battlecard.ts cardFonts) */ cardPng?: (svg: string, width?: number) => Promise<Buffer>;
  /** one live promoted card for the battle mail (Caldera Points, part d), or null */ promo?: () => MailOpts["promo"];
  /** after a night is saved (Caldera Points, points.ts awardNight): the night, its shots, and an earlier night's stored shots */ onNight?: (night: number, shots: Shot[], prior: (n: number) => Shot[]) => void;
  /** Caldera Points (points.ts): the daily orders pay through awardOrder; the Tonight card shows the balance and last night's rows */
  points?: () => { awardOrder: (owner: string, day: number, order: "build" | "fight" | "scout", name: string) => boolean; balanceOf: (owner: string) => number;
    nightRows: (owner: string, night: number) => { kind: string; ref: string; amount: number; note: string }[]; hasOrder: (owner: string, day: number, kind: string) => boolean } | null;
  /** the Founding Fleet badge (fleet.ts, Orpheus) */ founding?: (profileId: string) => boolean;
  now?: () => number;
}

export function battleHub(c: BattleHubCtx) {
  const S0 = battleStore(c.q, () => crypto.randomBytes(18).toString("base64url"));
  const now = () => (c.now ? c.now() : Date.now());
  // No spoiler (cal-day-night-v1 part 4): every reader below uses S, which knows a night only once its whole result is public
  // (08:00 PT, openAt). The resolver and the order lock read the real rows inside raw(); state() alone shows the launched part.
  let rawOn = 0;
  const raw = <T>(f: () => T): T => { rawOn++; try { return f(); } finally { rawOn--; } };
  const shown = (n: number) => rawOn > 0 || n <= pubNight(now());
  const S: typeof S0 = { ...S0, hasNight: n => shown(n) && S0.hasNight(n), night: n => shown(n) ? S0.night(n) : null, ranks: n => shown(n) ? S0.ranks(n) : null,
    shots: (from, to = from) => S0.shots(from, rawOn > 0 ? to : Math.min(to, pubNight(now()))) };
  /** a cached answer is good until `at` + ms, but never past a wave, dawn, 08:00, the lock or the battle */
  const fresh = (at: number, ms: number) => now() >= at && now() < Math.min(at + ms, nextEdge(at));
  const heads = (id: string) => Math.max(1, c.heads ? c.heads(id) || 1 : 1);
  if (!S.meta("launch")) S.setMeta("launch", String(lastNight(now())));
  const AGB = agentBattleStore(c.q);
  const BAI_S = battleAiStore(c.q);
  const newId = c.agent?.newId || (() => crypto.randomBytes(8).toString("base64url"));
  const D = doorStore(c.q, newId);
  const OP = openStore(c.q);   // practice matches of agents with no account (agentopen.ts)
  const DH = !c.agent ? null : doorHub({ hub: c.hub, now, store: D, battles: AGB, newId, json: c.json, readBody: c.readBody, memberOf: c.memberOf, sameOrigin: c.sameOrigin,
    tokenOf: c.agent.tokenOf, names: c.agent.names, track: c.agent.track, handle: id => ctxFor().byId.get(id)?.handle ?? null, ownHandle: id => ctxFor().byId.get(id)?.handle ?? c.agent!.ownHandle?.(id) ?? null,
    idOf: h => ctxFor().ms.find(m => m.handle.toLowerCase() === h.toLowerCase())?.id ?? null, record: id => agentRecord(id),
    fighter: id => { const x = ctxFor(), m = x.byId.get(id); const own = m ? null : c.agent!.ownHandle?.(id);
      return m ? fighterOf(x, m, turnNight().night - 1, true, true) || plainFighter(id, m.handle, (m as any).city) : own ? plainFighter(id, own, null) : null; },
    gift: c.agent.gift, msgBlocked: c.agent.msgBlocked, ai: BAI_S, open: c.agent.open && { store: OP, ...c.agent.open },
    aiMoves: id => aiFor(ctxFor(), id, turnNight().night - 1, true) });   // a new page is not in the growth data yet: its reported events still count
  const launch = () => Number(S.meta("launch")) || lastNight(now());
  /** agents with a move or a practice match, our own team accounts left out: active in the last 7 days, and new ones (first act ever) in the last 14 */
  const agentActs = () => { const at = now(), rows = c.q(`SELECT member, MIN(at) first, MAX(at) last FROM (SELECT member, at FROM agent_battle_moves UNION ALL SELECT member, ts at FROM agent_practice WHERE team=0)
      WHERE member NOT IN (SELECT member FROM agent_team) GROUP BY member`).all() as any[];
    return { week: rows.filter(r => r.last >= at - 7 * 86400_000).length, new14: rows.filter(r => r.first >= at - 14 * 86400_000).length, all: rows.length }; };
  let cache: { at: number; v: any } | null = null;
  const BT = battleTrack({ q: c.q, hub: c.hub, now: () => now() });   // battle mail opens / clicks / unsubscribes (battletrack.ts)
  const A = armoryStore(c.q), PR = armoryPrefs(c.q, () => crypto.randomBytes(18).toString("base64url"));
  const idem = new Map<string, { at: number; v: any }>();   // Buy taps by idempotency key (10 minutes)
  // one "Armory open" email per address per night: two profiles with the same email got two copies 2 s apart (mail health 11-25)
  c.q(`CREATE TABLE IF NOT EXISTS armory_mail_sent (h TEXT, night INTEGER, PRIMARY KEY (h, night))`).run();
  const claimAddr = (to: string, night: number) => c.q("INSERT OR IGNORE INTO armory_mail_sent (h, night) VALUES (?,?)").run(crypto.createHash("sha256").update(to.trim().toLowerCase()).digest("hex"), night).changes > 0;
  // the nightly battle picture (battlecard.ts), rendered one time per night and city and stored (who "" = the generic picture)
  c.q(`CREATE TABLE IF NOT EXISTS battle_cards (night INTEGER, who TEXT, png BLOB, alt TEXT, at INTEGER, PRIMARY KEY (night, who))`).run();
  // the week pictures (WEEKLY.md 6.3) are stored under the week's last night (who "week" or "week:<id>"): a changed night drops
  // the pictures of every week that holds it
  const dropCards = (night?: number) => { if (night === undefined) c.q("DELETE FROM battle_cards").run(); else { c.q("DELETE FROM battle_cards WHERE night=?").run(night); c.q("DELETE FROM battle_cards WHERE night>? AND night<=? AND who LIKE 'week%'").run(night, night + 6); } };
  // the Armory gift emails (giftmail.ts): a bomb aimed at a member's city tells them; the summary names them the next day
  const G = giftMail({ q: c.q, hub: c.hub, now: () => now(), postal: c.postal, A, battleAt, ran: n => S.hasNight(n),
    summary: n => { const id = c.sysPosted?.("battle:" + dayKey(n)); if (!id) return null; const s = summaryNames(S.shots(n));
      return { postId: id, top: s.top, hit: s.hit.map(([k, h]) => [k, { f: h.f, towers: h.towers.size }] as [string, { f: number; towers: number }]) }; },
    held: id => !!paperMail(id) && now() < wholeAt(lastNight(now())) + 7 * 3600_000,   // one morning mail: gift email 2 waits until 15:00 PT when the paper went
    emailOf: id => c.emailOf(id), prefs: id => { const p = PR.ensure(id); return { tz: p.tz, mail: !!p.mail, token: p.token }; },
    mailOn: () => !!c.armoryEmailOn?.(), handle: id => ctxFor().handle(id), nameOf: id => { const m = ctxFor().byId.get(id); return String(m?.name || m?.handle || ""); },
    send: m => c.send(m), unsubAll: id => c.unsubAll?.(id) || null, fmtUsd, png: c.png });

  // ---------------------------------------------------------------- inputs from the growth simulation
  function ctxFor() {
    const { sims, events, ai } = c.growth.sim();
    const ms = c.members(), byId = new Map(ms.map(m => [m.id, m] as [string, GrowthMember])), evBy = new Map<string, GEvent[]>();
    const reverted = new Set<string>(); for (const e of events) if (e.x?.rv) reverted.add(e.x.rv.slice(0, 7));
    for (const e of events) { if (!evBy.has(e.p)) evBy.set(e.p, []); evBy.get(e.p)!.push(e); }
    const handle = (id: string) => id === RAIDERS ? "raiders from the sea" : id.startsWith("uc:") ? "@" + id.slice(3) : "@" + (byId.get(id)?.handle || "someone");
    const pts = (id: string) => { const sim = sims.get(id); const m = new Map((sim?.stats || []).map(s => [s.d, s.pts] as [number, number])); return (d: number) => m.get(d) || 0; };
    return { sims, events, ai, ms, byId, evBy, reverted, handle, pts };
  }
  type Ctx = ReturnType<typeof ctxFor>;
  /** names of the Frontier lands on the map: a bomb word can't name one, and a bomb can't aim at one */
  function landNames(): string[] { try { return c.lands ? c.lands().map(l => l.login) : []; } catch (e: any) { console.error("[battle] lands", e?.message); return []; } }
  function snapOf(sim: SimOut, day: number) { return sim.snaps.get(day) || sim.snaps.get(day - 1) || { side: sim.side, lots: sim.lots, streak: sim.streak, tier: sim.tier, idle: sim.idle, bank: sim.bank }; }
  /** caldera_battle_ai_v1: the member's moves from real agent work in one work day (switch on only; team rows only in practice) */
  function aiFor(x: Ctx, id: string, day: number, practice = false): AiMove[] {
    if (!c.agent || !agentBattlesOn(AGB, id) || !AGB.assigned(id) || (!practice && D.isTeam(id))) return [];
    try { return aiMovesOf(x.evBy.get(id) || [], BAI_S.acts(id, (day - 1) * DAY, (day + 3) * DAY), t => bdOf(t) === day, { practice }); } catch (e: any) { console.error("[battle ai]", e?.message); return []; }
  }
  function fighterOf(x: Ctx, m: GrowthMember, day: number, waive: boolean, practice = false): Fighter | null {
    const sim = x.sims.get(m.id); if (!sim) return null;
    const sn = snapOf(sim, day), active = sim.stats.filter(s => s.d <= day && s.pts > 0).length;
    const tw = towersOf((m.city?.districts || []).flatMap((d: any) => d.repos || []));   // repo towers on the world map, tallest first: the only targets
    const ars = arsenal(x.evBy.get(m.id) || [], day, { ai: x.ai.get(m.id), streak: sn.streak, lots: sn.lots, reverted: x.reverted, top: tw[0], dayOf: bdOf });   // the work day ends at the lock, 19:45 PT
    const o = { streak: sn.streak, joinedDays: day + 1 - dayOf(m.created || now()), activeDays: active, waived: waive };
    let sh = shield(o); const pw = aiPower(aiFor(x, m.id, day, practice));   // tasks done buy munitions, notes add shield
    if (pw.usd > 0) { ars.usd += pw.usd; ars.shots = shotsFor(ars.usd, ars.best); ars.n = countOf(ars.shots); ars.left = ars.usd - ars.shots.reduce((t, w) => t + costOf(w), 0); }
    if (pw.sh > 0 && sh < BAI.shMax) sh = Math.min(BAI.shMax, sh + pw.sh);
    return { id: m.id, h: m.handle, ars, sh, beg: isBeginner(o), lots: sn.lots, towers: tw.length, tw, side: sn.side, out7: sim.stats.filter(s => s.d > day - 7 && s.d <= day).reduce((t, s) => t + s.pts, 0), heads: heads(m.id), idle: sn.idle };
  }
  /** damage still showing per defender and lot at a time, from the last 4 nights (only for members still opted in) */
  function openDamage(x: Ctx, at: number, warOn: Set<string>): Map<string, Map<number, number>> {
    const out = new Map<string, Map<number, number>>(), n = lastNight(at - 1);
    for (const s of S.shots(n - 4, n)) {
      if (s.f <= 0 || s.lot < 0 || !warOn.has(s.d) || s.t > at) continue;
      const r = remaining(dmgAt(s, at), s.t, at, x.pts(s.d)); if (r <= 0.0005) continue;
      const m = out.get(s.d) || new Map<number, number>(); out.set(s.d, m); m.set(s.lot, (m.get(s.lot) || 0) + r);
    }
    return out;
  }
  /** the cities in the battles: every member, minus those who chose to leave (battle_opt.out). at: kept for the signature */
  const warSet = (at: number, x: Ctx = ctxFor()) => { const outs = new Set(S.opts().filter(o => o.out).map(o => o.p)); return new Set(x.ms.map(m => m.id).filter(id => !outs.has(id))); };

  // ---------------------------------------------------------------- the night
  /** dry: resolve the night with today's rules and return it without saving anything (operator check) */
  function resolve(night: number, o: { force?: boolean; dry?: boolean } = {}): any {
    try { return raw(() => resolveRaw(night, o)); } finally { rankMemo.clear(); scoreMemo.clear(); histMemo = null; if (!o.dry) release(); }
  }
  /** What a night pays or tells (battle reward, points, agent door gifts), once, when its result is public: at the battle for
   *  the nights before the clock, from 08:00 PT after it. The amounts are the same; each call is idempotent per night. */
  function release() {
    const p = pubNight(now());
    for (let n = p - 3; n <= p; n++) {
      if (!S0.hasNight(n) || S0.meta("paid:" + n)) continue;
      if (n < CLOCK_NIGHT) continue;   // paid in resolveRaw
      payNight(n, S0.shots(n)); S0.setMeta("paid:" + n, String(now()));
    }
  }
  function payNight(night: number, shots: Shot[]) {
    const x = ctxFor();
    for (const id of new Set(shots.map(s => s.a))) if (x.byId.has(id)) A.reward(id, night, now());
    try { c.onNight?.(night, shots, n => S0.shots(n)); } catch (e: any) { console.error("[points] night", e?.message); }
    try { DH?.settle(night); } catch (e: any) { console.error("[agent door] night", e?.message); }
    cache = null; homeC = null;
  }
  function resolveRaw(night: number, o: { force?: boolean; dry?: boolean } = {}): any {
    if (S.hasNight(night) && !o.force && !o.dry) return S.night(night);
    const x = ctxFor(), T = battleAt(night), on = warSet(T, x), opts = new Map(S.opts().map(r => [r.p, r] as [string, any]));
    const turns = S.turns(night), strikes = new Map<string, string>();
    const fighters = x.ms.filter(m => on.has(m.id)).map(m => { const f = fighterOf(x, m, night - 1, !!opts.get(m.id)?.waive); if (!f) return null;
      const t = turns.get(m.id); f.order = t?.ord || "bal"; f.place = !f.beg && f.sh > 0 ? S.place(m.id).place : -1; if (t?.strike) strikes.set(m.id, t.strike); return f; }).filter((f): f is Fighter => !!f);
    if (!o.dry) for (const f of fighters) { try { payOrders(x, x.byId.get(f.id)!, night - 1, f); } catch (e: any) { console.error("[points] orders", e?.message); } }   // Build: the work counted before the lock
    const prev = S.shots(night - 1), lastPairs = new Set(prev.filter(s => s.f > 0).map(s => s.a + ">" + s.d));
    const week = new Map<string, number>(); for (const s of S.shots(night - 6, night - 1)) if (s.f > 0) week.set(s.d, (week.get(s.d) || 0) + dmgAll(s));
    const bombs = A.live(night).filter(b => b.state === "paid").map(b => ({ id: b.id, a: b.p, w: bombOf(b.kind)!.w, k: b.kind, word: b.word, target: b.target }));
    // challenge links (challenge.ts): one duel for a city claimed within 7 days, on the first night that locks after the claim
    const ch = c.challenges?.(night, new Set(fighters.map(f => f.id)), !o.dry);
    const own = ch?.duels.length ? withDuels(S.aims(night), ch.duels) : S.aims(night);
    // the crews (crew.ts): one aim for a city with none of its own. It adds no shot: resolveNight gives it the first normal shot
    const no = blockPairs(), aims = withCrews(own, strikes, crewPlans(night, !o.dry, own), (a, d) => !lastPairs.has(a + ">" + d) && !no.has(a + ">" + d));
    const r = resolveNight({ night, fighters, lastPairs, week, aims, strikes, open: openDamage(x, T, on), bombs });
    // orders and placement stay hidden until the replay: the night's meta keeps them (o: order, pl: guarded tower, sb: strike back)
    // mix 1: the cities fired in the night's mixed order (firingOrder); a night stored without it fired by id
    const meta = { night: dayKey(night), at: T, mix: 1, raiders: r.raiders, fighters: fighters.map(f => ({ id: f.id, h: f.h, ammo: f.ars.ammo, usd: f.ars.usd, n: f.ars.n, tech: f.ars.tech, guide: f.ars.guide, shots: f.ars.shots.length, best: f.ars.best, sh: f.sh, beg: f.beg ? 1 : 0, c: f.ars.c, pr: f.ars.pr, rel: f.ars.rel, ai: f.ars.aiX, st: f.ars.streakX,
      ...(f.order && f.order !== "bal" ? { o: f.order, fired: firedOf(f.ars, f.order).length } : {}), ...(f.place != null && f.place >= 0 ? { pl: f.place } : {}), ...(strikes.has(f.id) ? { sb: 1 } : {}) })) };
    if (o.dry) return { ...meta, dry: true, shots: r.shots.map(s => ({ a: x.handle(s.a), d: x.handle(s.d), w: s.w, f: s.f, usd: usdOf(s), held: heldOf(s), sh: s.x?.sh || 0 })) };
    S.saveNight(night, meta, r.shots, now()); dropCards(night);
    for (const f of fighters) { try { const mv = aiFor(x, f.id, night - 1); if (!mv.length) continue; BAI_S.save("n:" + dayKey(night), f.id, mv, now());
      for (const m of mv) if (m.src !== "person") c.agent?.track(null as any, "battle_move_agent_event", `${m.kind}:${m.from}`, f.id); } catch (e: any) { console.error("[battle ai] save", e?.message); } } rankMemo.clear(); scoreMemo.clear(); histMemo = null;
    try { const sc = scoresAt(night, x), rk = ranksAt(night, x); S.setRanks(night, [...rk].map(([id, r2]) => [id, r2, sc.get(id) || 0] as [string, number, number])); } catch (e: any) { console.error("[battle] ranks", e?.message); }
    // the Armory: mark what flew, refund what could not, and pay the daily battle reward to every city that fired
    for (const f of r.fired) A.fired(f.id, f.k);
    for (const id of r.unfired) A.refund(id, "could not fire", now());
    if (night < CLOCK_NIGHT) payNight(night, r.shots);   // from the clock on: release(), at 08:00 PT
    S.prune(night - 120); cache = null;
    console.log(`[battle] night ${dayKey(night)}: ${fighters.length} cities, ${r.shots.length} shots, ${r.shots.filter(s => s.f > 0).length} landed, ${fmtUsd(r.shots.reduce((t, s) => t + usdOf(s), 0))} damage, raiders ${r.raiders.length}`);
    return meta;
  }
  // ---------------------------------------------------------------- the crews (crew.ts, cal-product-agent-crews-v1). Off: CALDERA_CREWS=0
  const crewsOn = () => process.env.CALDERA_CREWS !== "0";
  /** "a>d" for two members with a block between them, both ways */
  function blockPairs(): Set<string> {
    const s = new Set<string>();
    for (const t of ["msg_blocks", "agent_invite_blocks"]) try { for (const r of c.q(`SELECT blocker, blocked FROM ${t}`).all() as any[]) { s.add(r.blocker + ">" + r.blocked); s.add(r.blocked + ">" + r.blocker); } } catch { /* no such table on this hub */ }
    return s;
  }
  let crewMemo: { night: number; at: number; m: Map<string, CrewPlan> } | null = null;
  /** The crews' plans of a night: open until the lock, then stored one time and never changed. A night that is settled without a
   *  stored list has none, so an old night keeps its result. save: this caller may store the locked list. own: the aims with duels. */
  function crewPlans(night: number, save: boolean, own?: Map<string, string[]>): Map<string, CrewPlan> {
    const done = S0.crews(night); if (done) return crewsOn() || S0.hasNight(night) ? done : new Map();
    if (!crewsOn() || S0.hasNight(night)) return new Map();
    if (!own && crewMemo?.night === night && fresh(crewMemo.at, 60_000)) return crewMemo.m;
    const m = raw(() => {
      const x = ctxFor(), on = warSet(battleAt(night), x), prev = S.shots(night - 1), hit = new Set(prev.filter(s => s.f > 0).map(s => s.a + ">" + s.d)), no = blockPairs(), turns = S.turns(night);
      const fit = new Map<string, Fighter | null>(), fighter = (id: string) => { let f = fit.get(id); if (f === undefined) { const g = x.byId.get(id); f = g && on.has(id) ? fighterOf(x, g, night - 1, !!S.opt(id)?.waive) : null; fit.set(id, f); } return f; };
      const aims = own || (() => { const a = S.aims(night), ch = c.challenges?.(night, on, false); return ch?.duels.length ? withDuels(a, ch.duels) : a; })(), was = S0.crews(night - 1), out = new Map<string, CrewPlan>();
      for (const id of on) {
        if (aims.get(id)?.length || turns.get(id)?.strike) { out.set(id, { kind: "own", rival: null, reason: null, n: 0, w: "" }); continue; }
        // the same checks as a member's aim (aimAct) and as the night itself (not the city hit last night)
        const may = (r: string) => { if (hit.has(id + ">" + r) || no.has(id + ">" + r)) return false; const f = fighter(r); return !!f && targetable(f); };
        const p = scoutRival(id, prev, may) || keepRival(id, was?.get(id), prev, may);   // a new attack wins; else the answer of last night waits, 3 nights in all
        if (p && fighter(id)) out.set(id, p);
      }
      return out;
    });
    if (save && now() >= lockAt(night)) S0.saveCrews(night, m, now()); else if (!own) crewMemo = { night, at: now(), m };
    return m;
  }
  /** store tonight's plans at the lock, 19:45 PT */
  function crewLock() { const n = lastNight(now()) + 1; if (crewsOn() && now() >= lockAt(n)) try { crewPlans(n, true); } catch (e: any) { console.error("[crew] lock", e?.message); } }
  /** One member city's crew, for the street view. A shot is read only from public nights (S); a running night gives its plan, no result.
   *  null: the crews are switched off, or no such member */
  function crewOf(id: string, film?: number) {
    const x = ctxFor(), m = x.byId.get(id); if (!crewsOn() || !m) return null;
    const at = now(), n = lastNight(at), running = at < wholeAt(n), night = running ? n : n + 1, last = film ?? (running ? n - 1 : n), on = warSet(Infinity, x).has(id);
    const stored = (k: number): CrewPlan | null | undefined => { const s = S0.crews(k); return s ? s.get(id) ?? null : undefined; };
    const f = on ? fighterOf(x, m, night - 1, !!S.opt(id)?.waive) : null;
    const plan = !on ? null : running ? stored(night) : crewPlans(night, true).get(id) ?? null;
    return { off: !on, night, last, next: { plan: last + 1 === night ? plan : stored(last + 1), tonight: last + 1 === night }, phase: (running ? "night" : at >= lockAt(night) ? "lock" : at < wholeAt(n) + 2 * 3600_000 ? "morning" : "day") as "night" | "lock" | "morning" | "day",
      plan, ready: running && S0.hasNight(night) ? !!(S0.night(night)?.fighters || []).find((o: any) => o.id === id)?.shots : !!f?.ars.shots.length, lastPlan: stored(last), hasLast: S.hasNight(last), shots: S.shots(last), before: S.shots(last - 1) };
  }
  /** The release check of LOOP.md c.2 (dry, writes nothing): run the last `nights` resolved nights again with each order for
   *  each member (the others on Balanced) and count, per member, the order with the best net (damage dealt minus damage
   *  taken, summed over the nights). No order may be best for more than half of the members. Members whose three runs are
   *  equal (nothing fired, nothing taken) count as "same". Counts only. */
  function orderCheck(nights = 14, tune?: Partial<typeof WAR.orders>) {
    const keep = WAR.orders; if (tune) WAR.orders = { ...keep, ...tune };
    try { return raw(() => orderRun(nights)); } finally { WAR.orders = keep; }
  }
  function orderRun(nights: number) {
    const x = ctxFor(), lastN = lastNight(now()), net = new Map<string, Record<Order, number>>(), done: number[] = [], fires = new Set<string>();
    for (let night = lastN - nights + 1; night <= lastN; night++) {
      if (!S.hasNight(night)) continue;
      const T = battleAt(night), on = warSet(T, x), opts = new Map(S.opts().map(r => [r.p, r] as [string, any]));
      const base = x.ms.filter(m => on.has(m.id)).map(m => { const f = fighterOf(x, m, night - 1, !!opts.get(m.id)?.waive); if (!f) return null;
        f.order = "bal"; f.place = -1; return f; }).filter((f): f is Fighter => !!f);
      const prev = S.shots(night - 1), lastPairs = new Set(prev.filter(s => s.f > 0).map(s => s.a + ">" + s.d));
      const week = new Map<string, number>(); for (const s of S.shots(night - 6, night - 1)) if (s.f > 0) week.set(s.d, (week.get(s.d) || 0) + dmgAll(s));
      const bombs = A.live(night).map(b => ({ id: b.id, a: b.p, w: bombOf(b.kind)!.w, k: b.kind, word: b.word, target: b.target }));
      const inp = { night, lastPairs, week, aims: S.aims(night), strikes: new Map<string, string>(), open: openDamage(x, T, on), bombs };
      for (const f of base) for (const o of ["atk", "bal", "tur"] as Order[]) {
        const r = resolveNight({ ...inp, fighters: base.map(g => g.id === f.id ? { ...g, order: o } : g) });
        let v = 0; for (const s2 of r.shots) { if (s2.a === f.id) { v += usdOf(s2); if (o === "bal") fires.add(f.id); } if (s2.d === f.id) v -= usdOf(s2); }
        const m = net.get(f.id) || { atk: 0, bal: 0, tur: 0 }; m[o] += v; net.set(f.id, m);
      }
      done.push(night);
    }
    const count = (ids: string[]) => { const best: Record<Order | "same", number> = { atk: 0, bal: 0, tur: 0, same: 0 };
      for (const id of ids) { const v = net.get(id)!, top = Math.max(v.atk, v.bal, v.tur), ks = (["atk", "bal", "tur"] as Order[]).filter(k => v[k] === top); best[ks.length === 1 ? ks[0]! : "same"]++; }
      const N = ids.length, share = { atk: N ? best.atk / N : 0, bal: N ? best.bal / N : 0, tur: N ? best.tur / N : 0 };
      return { members: N, best, share, ok: share.atk <= .5 && share.bal <= .5 && share.tur <= .5 }; };
    // the members who fired at least once (an order is a real choice for them; a city with no missiles is always best on Turtle)
    return { nights: done, ...count([...net.keys()]), firing: count([...net.keys()].filter(id => fires.has(id))) };
  }
  /** on each growth tick: resolve the night once its time has passed (a hub that was down more than 20 hours skips it: no
   *  retroactive damage), then the report email when it's on and past 9am Pacific */
  async function tick() {
    const n = lastNight(now()); landBombsBack(); release(); crewLock();
    if (!S0.hasNight(n) && now() - battleAt(n) < 20 * 3600_000) { try { resolve(n); } catch (e: any) { console.error("[battle] resolve", e?.message); } }
    // bombs of a night that will never run (the hub was down, or it is long past) get their credits back
    try { for (const b of A.stale(S0.hasNight(n) || now() - battleAt(n) >= 20 * 3600_000 ? n : n - 1)) A.refund(b.id, "the night did not run", now()); } catch (e: any) { console.error("[armory] refund", e?.message); }
    // the battle mail: once a night, in the morning when the whole result is public (08:10 PT, mailAt)
    if (now() >= mailAt(n) && c.emailOn()) { try { await sendReports(); } catch (e: any) { console.error("[battle] email", e?.message); } }
    // after the battle mail: a member who just got the paper gets no Armory email (paperMail)
    try { await armoryAlerts(); } catch (e: any) { console.error("[armory] alerts", e?.message); }
    // the feed summary, 08:30 PT (summaryAt); nights before the clock: 20:30 PT; nights before the switch kept their time (18.5 h after the
    // 10:00 UTC battle, also 20:30 PT), so on the switch evening both the 11-24 and the 11-25 summaries post (each one time: sysposts key)
    if (c.systemPost) for (const k of [n - 1, n]) if (S.hasNight(k) && now() >= summaryAt(k) && now() - summaryAt(k) < 24 * 3600_000) { try { postSummary({ night: k }); } catch (e: any) { console.error("[battle] summary", e?.message); } }
    try { await G.tick(); } catch (e: any) { console.error("[gift] tick", e?.message); }   // gift email 2: the morning after, if the summary names them
  }
  c.growth.onTick(tick);
  /** The clock's own moments: the night resolves and shows its first wave at 20:00 PT, and pays at 08:00 PT, to the second.
   *  The growth tick (every 15 minutes) stays the safety net and sends the mail. */
  function clockTick() {
    const n = lastNight(now()); if (!S0.hasNight(n) && now() - battleAt(n) < 20 * 3600_000) resolve(n);
    release(); crewLock();
  }
  if (!c.now) { const arm = () => { const t = setTimeout(() => { try { clockTick(); } catch (e: any) { console.error("[battle] clock", e?.message); } arm(); }, Math.min(6 * 3600_000, nextEdge(Date.now()) - Date.now() + 300)); t.unref?.(); }; arm(); }

  // ---------------------------------------------------------------- the night in numbers (one source: LOOP.md section 0 data rule)
  /** the night's summary (battle.ts nightSummary): the "Last night" card, the mail, the picture and the homepage block read this.
   *  cities = the cities that fought that night (the night's fighters). null: no such night, or a night with no shots. */
  function summaryOf(n: number, x?: Ctx): NightSum | null {
    const meta = S.night(n); if (!meta) return null;
    const cities = Array.isArray(meta.fighters) ? meta.fighters.length : warSet(Infinity, x || ctxFor()).size;
    return nightSummary(S.shots(n), { night: dayKey(n), cities });
  }
  /** the newest resolved night, or null */
  const newest = (): number | null => { const n = lastNight(now()); return S.hasNight(n) ? n : S.hasNight(n - 1) ? n - 1 : null; };
  /** season ranks after night n among the cities in the battles (the season score of the board; unscored cities after, by id) */
  const rankMemo = new Map<number, { at: number; m: Map<string, number> }>();
  function ranksAt(n: number, x: Ctx): Map<string, number> {
    const hit = rankMemo.get(n); if (hit && fresh(hit.at, 60_000)) return hit.m;
    const st = S.ranks(n); if (st) { if (rankMemo.size > 8) rankMemo.clear(); rankMemo.set(n, { at: now(), m: st }); return st; }   // stored after the night (prevRank)
    const se = season(n, launch()), fr = S.fair(), on = warSet(Infinity, x);
    const sc = scoreOf(S.shots(se.from, n), heads, (nn, id) => fr.get(nn + "|" + id) ?? 1);
    const m = new Map([...on].sort((a, b) => (sc.get(b) || 0) - (sc.get(a) || 0) || (a < b ? -1 : 1)).map((id, i) => [id, i + 1] as [string, number]));
    if (rankMemo.size > 8) rankMemo.clear(); rankMemo.set(n, { at: now(), m }); return m;
  }
  /** a city's season rank after night n and its move since the night before (+ up, - down; 0 on a season's first night) */
  function rankOf(id: string, n: number, x: Ctx): { rank: number | null; move: number } {
    const r = ranksAt(n, x).get(id) ?? null; if (!r) return { rank: null, move: 0 };
    if (n - 1 < season(n, launch()).from) return { rank: r, move: 0 };
    const prev = ranksAt(n - 1, x).get(id); return { rank: r, move: prev ? prev - r : 0 };
  }
  /** the season's final top 3 after night n (the podium of the mail after the last battle of a season) */
  function podiumOf(n: number, x: Ctx): { h: string; usd: number }[] {
    const se = season(n, launch()), fr = S.fair(), on = warSet(Infinity, x), sc = scoreOf(S.shots(se.from, n), heads, (nn, id) => fr.get(nn + "|" + id) ?? 1);
    return [...sc.entries()].filter(([id, v]) => on.has(id) && v > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3).map(([id, v]) => ({ h: x.handle(id), usd: v }));
  }
  // ---------------------------------------------------------------- the nightly battle picture (battlecard.ts; LOOP.md a.3)
  function cardNight(n: number, x: Ctx, sum: NightSum): CardNight {
    const se = season(n, launch());
    return { night: dayKey(n), season: se.n, week: se.week, cities: sum.cities, hits: sum.hits, usd: sum.usd,
      tops: sum.tops.map(t => ({ h: x.handle(t.id), usd: t.usd, fired: t.fired, landed: t.landed })),
      hard: sum.hard.map(t => ({ h: x.handle(t.id), usd: t.usd, hits: t.hits, held: t.held, down: t.down })) };
  }
  /** the member band of the picture; null on a QUIET night (the generic picture stands in) or for a non-member */
  function cardMe(n: number, x: Ctx, id: string): CardMe | null {
    const m = x.byId.get(id); if (!m) return null;
    const o = nightOf(id, S.shots(n)); if (o.res === "QUIET") return null;
    const rk = rankOf(id, n, x);
    return { h: "@" + m.handle, res: o.res, dealt: o.dealt, took: o.took, held: o.held, rank: rk.rank, move: rk.move };
  }
  /** a member's public avatar as a data: URI (members only); any failure keeps the letter circle */
  async function avatarOf(x: Ctx, id: string): Promise<string | null> {
    if (!x.byId.has(id)) return null;
    try { if (c.avatarBytes) return avatarUri(c.avatarBytes(id)); } catch { return null; }
    let p: string | null = null; try { p = c.avatar ? c.avatar(id) : null; } catch { p = null; }
    if (!p || !/^\/@[\w.-]+\/[^\s"'<>]+$/.test(p)) return null;
    return fetchAvatar(c.hub.replace(/\/$/, "") + p, 1500);
  }
  /** the picture of night n (id null: generic), rendered one time and stored; a member with a quiet night gets the generic one */
  async function cardFor(n: number, id: string | null): Promise<{ png: Buffer; alt: string } | null> {
    const row = c.q("SELECT png, alt FROM battle_cards WHERE night=? AND who=?").get(n, id || "") as any;
    if (row?.png) return { png: Buffer.from(row.png), alt: String(row.alt || "") };
    const x = ctxFor(), sum = summaryOf(n, x); if (!sum) return null;
    const me = id ? cardMe(n, x, id) : null; if (id && !me) return cardFor(n, null);
    const render = c.cardPng || (c.png ? (svg: string) => c.png!(svg, 1200) : null); if (!render) return null;
    const cn = cardNight(n, x, sum);
    await Promise.all([...cn.tops.map(async (t, i) => { t.av = await avatarOf(x, sum.tops[i]!.id); }), ...cn.hard.map(async (t, i) => { t.av = await avatarOf(x, sum.hard[i]!.id); }),
      (async () => { if (me && id) me.av = await avatarOf(x, id); })()]);
    const alt = battleCardAlt(cn, me), png = await render(battleCardSvg(cn, me));
    c.q("INSERT OR REPLACE INTO battle_cards (night, who, png, alt, at) VALUES (?,?,?,?,?)").run(n, id || "", png, alt, now());
    return { png, alt };
  }
  /** the story picture of night n for one member (LOOP.md c.7), 1080x1920; null on a quiet night */
  async function storyFor(n: number, id: string): Promise<{ png: Buffer; alt: string } | null> {
    const key = id + ":story", row = c.q("SELECT png, alt FROM battle_cards WHERE night=? AND who=?").get(n, key) as any;
    if (row?.png) return { png: Buffer.from(row.png), alt: String(row.alt || "") };
    const x = ctxFor(), sum = summaryOf(n, x); if (!sum) return null;
    const me = cardMe(n, x, id); if (!me) return null;
    const render = c.cardPng ? (svg: string) => c.cardPng!(svg, 1080) : c.png ? (svg: string) => c.png!(svg, 1080) : null; if (!render) return null;
    const cn = cardNight(n, x, sum), alt = battleCardAlt(cn, me), png = await render(battleStorySvg(cn, me));
    c.q("INSERT OR REPLACE INTO battle_cards (night, who, png, alt, at) VALUES (?,?,?,?,?)").run(n, key, png, alt, now());
    return { png, alt };
  }
  const cardUrl = (n: number, handle?: string | null) => `${c.hub.replace(/\/$/, "")}/v1/world/battle/card/${dayKey(n)}${handle ? "/" + handle : ""}.png`;
  /** og:image and og:image:alt of /world?view=battle&replay=1 (&city=handle: that member's picture), the newest resolved night */
  function og(city?: string | null, night?: string | null): { image: string; alt: string } | null {
    const old = keptNight(night || ""), n = old ?? newest(); if (n === null) return null;   // ?night= of a mail's link: that night while it is kept
    const x = ctxFor(), sum = summaryOf(n, x); if (!sum) return null;
    const h = String(city || "").replace(/^@/, "").toLowerCase(), m = h ? x.ms.find(mm => mm.handle.toLowerCase() === h) : null, me = m ? cardMe(n, x, m.id) : null;
    return { image: cardUrl(n, me ? m!.handle : null), alt: battleCardAlt(cardNight(n, x, sum), me) };
  }

  // ---------------------------------------------------------------- the week picture (WEEKLY.md 4 and 6.3)
  /** the world's week up to night n (the 7 nights n-6 .. n): battle.ts weekSummary; null when no night has shots */
  function weekSumOf(n: number) {
    const by = new Map<number, Shot[]>(); for (let k = n - 6; k <= n; k++) by.set(k, []);
    for (const s2 of S.shots(n - 6, n)) by.get(s2.night)?.push(s2);
    return weekSummary([...by.entries()].map(([k, shots]) => ({ night: k, shots })));
  }
  function cardWeek(n: number, x: Ctx, ws: NonNullable<ReturnType<typeof weekSumOf>>): CardWeek {
    const se = season(n, launch());
    return { night: dayKey(n), range: weekRange(dayKey(n)), season: se.n, week: se.week, battles: ws.battles, hits: ws.hits, usd: ws.usd,
      tops: ws.tops.map(t => ({ h: x.handle(t.id), usd: t.usd, hits: t.hits, nights: t.nights })), hard: ws.hard.map(t => ({ h: x.handle(t.id), usd: t.usd, hits: t.hits, nights: t.nights, fell: t.fell })) };
  }
  /** the member band of the week picture (fought or quiet); null for a non-member */
  function cardWeekMe(n: number, x: Ctx, id: string): CardWeekMe | null {
    const m = x.byId.get(id); if (!m) return null;
    const k = weekOf(x, m, n);
    return { h: "@" + m.handle, won: k.w, fought: k.fought, dealt: k.dealt, took: k.took, lots: k.lots, rank: k.rank, move: k.fought ? k.move : null };
  }
  /** the week picture up to night n (id null: the public one), rendered one time and stored like the daily pictures */
  async function weekCardFor(n: number, id: string | null): Promise<{ png: Buffer; alt: string } | null> {
    const who = id ? "week:" + id : "week", row = c.q("SELECT png, alt FROM battle_cards WHERE night=? AND who=?").get(n, who) as any;
    if (row?.png) return { png: Buffer.from(row.png), alt: String(row.alt || "") };
    const x = ctxFor(), ws = weekSumOf(n); if (!ws) return null;
    const me = id ? cardWeekMe(n, x, id) : null; if (id && !me) return weekCardFor(n, null);
    const render = c.cardPng || (c.png ? (svg: string) => c.png!(svg, 1200) : null); if (!render) return null;
    const cw = cardWeek(n, x, ws);
    await Promise.all([...cw.tops.map(async (t, i) => { t.av = await avatarOf(x, ws.tops[i]!.id); }), ...cw.hard.map(async (t, i) => { t.av = await avatarOf(x, ws.hard[i]!.id); }),
      (async () => { if (me && id) me.av = await avatarOf(x, id); })()]);
    const alt = weeklyCardAlt(cw, me), png = await render(weeklyCardSvg(cw, me));
    c.q("INSERT OR REPLACE INTO battle_cards (night, who, png, alt, at) VALUES (?,?,?,?,?)").run(n, who, png, alt, now());
    return { png, alt };
  }
  const weekCardUrl = (n: number, handle?: string | null) => `${c.hub.replace(/\/$/, "")}/v1/world/battle/card/week/${dayKey(n)}${handle ? "/" + handle : ""}.png`;

  // ---------------------------------------------------------------- the public state for the Battle view
  const launchOf = (n: number, all: Shot[], T: number[], s: Shot) => T[all.findIndex(o => o.k === s.k)] ?? battleAt(n);
  /** the clock of the night that runs or ran last, and of the next one (the page rolls over by itself): epoch ms, never a zone */
  const clockOut = (n: number) => { const one = (k: number) => ({ t0: battleAt(k), waves: wavesAt(k), dawn: dawnAt(k), whole: wholeAt(k) }); return { build: wholeAt(n), ...one(n), next: { build: wholeAt(n), lock: lockAt(n + 1), ...one(n + 1) }, prev: { build: wholeAt(n - 1), ...one(n - 1) } }; };
  function state() {
    if (cache && fresh(cache.at, 60_000)) return cache.v;
    const x = ctxFor(), at = now(), n = lastNight(at), pn = pubNight(at), wave = at >= wholeAt(CLOCK_NIGHT - 1), live = n >= CLOCK_NIGHT && at < wholeAt(n), on = warSet(Infinity, x), opts = new Map(S.opts().map(r => [r.p, r] as [string, any])), today = bdOf(at);
    const open = new Map<string, [number, number, number, number, string][]>();
    // tonight so far: only the shots that have flown (launchTimes); the rest are in no answer. By 08:00 PT all of it is public
    const all = S0.shots(n), T = launchTimes(n, all), flown = live ? all.filter((_, i) => T[i]! <= at) : all, whole = S0.hasNight(n) && flown.length === all.length;
    // the damage the map shows: tonight's, down to nothing between 06:00 and 08:00 PT (the damage maths of the next night keep their own rule)
    const up = standing01(n, at);
    if (wave) { if (live && up > 0) for (const s of flown) { if (s.f <= 0 || s.lot < 0 || !on.has(s.d)) continue; const h = "@" + (x.byId.get(s.d)?.handle || ""); if (!open.has(h)) open.set(h, []); open.get(h)!.push([s.lot, Math.round(dmgAt(s, at) * up * 1e4) / 1e4, s.f, launchOf(n, all, T, s), x.handle(s.a)]); } }
    else for (const s of S.shots(n - 4, n)) {
      if (s.f <= 0 || s.lot < 0 || !on.has(s.d)) continue;   // opting out rebuilds instantly
      const r = remaining(dmgAt(s, at), s.t, at, x.pts(s.d)); if (r <= 0.0005) continue;
      const h = "@" + (x.byId.get(s.d)?.handle || ""); if (!open.has(h)) open.set(h, []);
      open.get(h)!.push([s.lot, Math.round(r * 1e4) / 1e4, s.f, s.t, x.handle(s.a)]);
    }
    const members: Record<string, any> = {};
    for (const m of x.ms) {
      if (!on.has(m.id)) continue;
      const f = fighterOf(x, m, today, !!opts.get(m.id)?.waive); if (!f) continue;
      const h = "@" + m.handle, last = flown.filter(s => s.d === m.id && s.f > 0), taken = last.reduce((t, s) => t + dmgAt(s, at), 0), left = wave ? taken * (live ? up : 0) : last.reduce((t, s) => t + remaining(dmgAt(s, at), s.t, at, x.pts(m.id)), 0);
      // nx: the arsenal that fires at `next` while it is not today's (from the lock at 19:45 PT to the battle at 20:00 PT the
      // work day has turned), for the map's Armory yard
      const fy = today !== n ? fighterOf(x, m, n, !!opts.get(m.id)?.waive) : null;
      members[h] = { sh: f.sh, beg: f.beg ? 1 : 0, ammo: f.ars.ammo, usd: f.ars.usd, n: f.ars.n, ...(fy ? { nx: fy.ars.n } : {}), tech: f.ars.tech, guide: f.ars.guide, cep: f.ars.cepX, reach: f.ars.reach, best: f.ars.best, shots: f.ars.shots.length, hits: open.get(h) || [], reb: taken > 0 ? Math.round(100 * (1 - left / taken)) : 100, tgt: targetable(f) ? 1 : 0 };
    }
    const hid = A.hiddenIds([...flown, ...S.shots(n - 1)].map(s => s.x?.bid).filter((v): v is number => v != null));
    const xOut = (s: any) => s.x && s.x.bid != null && hid.has(s.x.bid) ? { ...s.x, word: (bombOf(s.x.bk)?.name || "").toUpperCase(), hid: 1 } : s.x || null;   // a hidden word shows as the bomb's name (armory-design B8)
    // a row's time is its launch time, wave by wave
    const rows = (k: number, sh: Shot[], full: Shot[]) => { const L = launchTimes(k, full); return sh.map(s => [x.handle(s.a), x.handle(s.d), s.w, s.f, launchOf(k, full, L, s), s.lot, s.blocked, s.aim, xOut(s)]); };
    const prev = S.shots(n - 1), shots = rows(n, flown, all), prevShots = rows(n - 1, prev, prev);
    const se = season(n, launch()), fr = S.fair(), sc = scoreOf(S.shots(se.from, n), heads, (nn, id) => fr.get(nn + "|" + id) ?? 1), night = flown;
    // the rules, as numbers, for the page's "How damage works" sheet (one source: battle.ts WAR)
    const rules = { usd: WAR.usd, w: WAR.w, weapons: WAR.weapons, classes: WAR.classes.map(k => ({ k: k.k, name: k.name, kpa: k.kpa, sqm: k.sqm, load: k.load, z: Math.round(scaledDistance(k.kpa) * 100) / 100 })), fire: WAR.fire, guide: WAR.guide, soft: WAR.soft,
      light: WAR.light, floor: WAR.floor, dome: WAR.dome, half: WAR.half, footprint: WAR.footprint, floorM: WAR.floorM, relDays: WAR.relDays, reach: WAR.reach, reachMax: WAR.reachMax, autoRepair: WAR.autoRepair, repairPerPt: WAR.repairPerPt };
    const board = [...sc.entries()].filter(([id]) => on.has(id)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10).map(([id, v]) => [x.handle(id), v]);
    // the renderer fires the night resolved before each local noon from 12:00 to 24:00 and repairs it the next morning, so it also needs the night before (citybattle.ts)
    const fall = (ss: Shot[]) => { const f = fallenOf(ss); return f ? x.handle(f) : null; };   // the city that falls at the end of each night's replay (Mike 11-14)
    const sum = live ? flown.length ? nightSummary(flown, { night: dayKey(n), cities: (S0.night(n)?.fighters || []).length }) : null : summaryOf(n, x);   // the "Last night" card's numbers: the same function as the mail, the picture and the homepage
    // the orders of the night, shown only in the replay and the shot list (LOOP.md c.2): "@h" -> "atk" | "tur" (+ "*" when a tower was guarded)
    const ordersOf = (k: number) => { const out: Record<string, string> = {}; for (const f of S.night(k)?.fighters || []) if (f.o || f.pl != null) out[x.handle(f.id)] = (f.o || "bal") + (f.pl != null ? "*" : ""); return out; };
    const final = pn === n && season(n + 1, launch()).n > se.n, left = se.from + WAR.seasonDays - 1 - n;
    const v = { at: new Date(at).toISOString(), night: dayKey(n), t0: battleAt(n), next: battleAt(n + 1), lock: lockAt(n + 1), fallen: whole ? fall(night) : null, orders: ordersOf(n), live: live ? 1 : 0, all: whole ? 1 : 0, clock: clockOut(n), prev: { night: dayKey(n - 1), t0: battleAt(n - 1), shots: prevShots, fallen: fall(S.shots(n - 1)), orders: ordersOf(n - 1) },
      season: { n: se.n, week: se.week, left: Math.max(0, left), final: final ? 1 : 0, podium: board.slice(0, 3) }, members, shots, board, rules, usd: sum ? sum.usd : 0, held: sum ? sum.held : 0, fires: night.filter(s => s.x?.sp).length, raiders: (live ? [...new Set(flown.filter(s => s.a === RAIDERS).map(s => s.a))] : S.night(n)?.raiders || []).map((id: string) => x.handle(id)), cities: sum ? sum.cities : Object.keys(members).length, people: peopleOf(x) };
    cache = { at, v }; return v;
  }

  /** one older kept night for the replay link of a mail (?night=): null when it is not public yet or no longer kept */
  /** the public night of a "YYYY-MM-DD" key while it is kept; never a night that still runs (pubNight) */
  function keptNight(key: string): number | null {
    const t = /^\d{4}-\d\d-\d\d$/.test(key) ? Date.parse(key + "T12:00:00Z") : NaN; if (isNaN(t)) return null;
    const n = Math.floor(t / 86400_000); return dayKey(n) !== key || n > pubNight(now()) || !S.hasNight(n) ? null : n;
  }
  function nightState(key: string) {
    const n = keptNight(key); if (n === null) return null;
    const x = ctxFor(), sh = S.shots(n); if (!sh.length) return null;
    const hid = A.hiddenIds(sh.map(s => s.x?.bid).filter((v): v is number => v != null)), L = launchTimes(n, sh), f = fallenOf(sh), orders: Record<string, string> = {};
    for (const g of S.night(n)?.fighters || []) if (g.o || g.pl != null) orders[x.handle(g.id)] = (g.o || "bal") + (g.pl != null ? "*" : "");
    const xOut = (s: any) => s.x && s.x.bid != null && hid.has(s.x.bid) ? { ...s.x, word: (bombOf(s.x.bk)?.name || "").toUpperCase(), hid: 1 } : s.x || null;
    return { night: key, t0: battleAt(n), shots: sh.map(s => [x.handle(s.a), x.handle(s.d), s.w, s.f, launchOf(n, sh, L, s), s.lot, s.blocked, s.aim, xOut(s)]), fallen: f ? x.handle(f) : null, orders };
  }

  /** The world map's day (cal-product-world-dynamic-v1, growthhub.withDyn): the latest night's pairs of cities that fought (hits
   *  each side landed so far; shot times in seconds after 20:00 PT and a direction, no weapon, words or amounts), and the damage
   *  still showing per lot. Public handles of listed members only: a pair with a side that is not on the map is dropped. */
  function worldDyn(): import("./growthhub").WorldDyn {
    const v: any = state(), listed = new Set(c.members().map(m => "@" + m.handle));
    return worldDynOf(v.shots || [], v.members || {}, listed, Number(v.t0) || 0, v.night ? String(v.night) : null, v.clock?.whole);
  }

  /** the battle half of the time-lapse (growthhub.film): the last night whose whole result is public, from the same public rows */
  function filmNight(): import("./growthhub").FilmNight | null {
    const v: any = state(), p: any = v.live ? v.prev : v, C = v.live ? v.clock.prev : v.clock, rows: any[] = p.shots || [];
    const w = worldDynOf(rows, {}, new Set(c.members().map(m => "@" + m.handle)), p.t0, p.night, C.whole), dmg: Record<string, [number, number, number][]> = {};
    for (const r of rows) {
      const f = Math.round(Math.min(1, Number(r[3]) || 0) * 100) / 100, lot = Number(r[5]); if (!(f > 0) || !(lot >= 0) || String(r[1])[0] !== "@") continue;
      const L = dmg[r[1]] ||= [], o = L.find(x => x[0] === lot), sec = Math.max(0, Math.round((Number(r[4]) - p.t0) / 1000));
      if (!o) L.push([lot, f, sec]); else { o[1] = Math.max(o[1], f); o[2] = Math.min(o[2], sec); }
    }
    const on = new Set(c.members().map(m => "@" + m.handle)), n = new Map<number, number>();   // every launch between two cities on the map, by second (battles caps its list)
    for (const r of rows) if (on.has(r[0]) && on.has(r[1]) && r[0] !== r[1]) { const s = Math.max(0, Math.round((Number(r[4]) - p.t0) / 1000)); n.set(s, (n.get(s) || 0) + 1); }
    return { night: { n: p.night, at: p.t0, dawn: C.dawn, whole: C.whole }, battles: w.battles, dmg, n: [...n].sort((a, b) => a[0] - b[0]) };
  }

  /** The homepage block "Last night's battle" (LOOP.md b.5, homebattle.ts): the newest resolved night with shots. Its night
   *  numbers are the Battle view's "Last night" card's (state(): cities, shots, damage); the season top 5 is the season score
   *  after that night, each with its rank before it (the same score over the nights before). null: no battle ever. */
  let homeC: { at: number; key: string; v: HomeBattle | null } | null = null;
  function home(): HomeBattle | null {
    const at = now(), n = lastNight(at), key = n + "|" + S0.hasNight(n) + "|" + pubNight(at);   // a night that just resolved shows at once
    if (homeC && homeC.key === key && fresh(homeC.at, 60_000)) return homeC.v;
    const night = n >= CLOCK_NIGHT && at < wholeAt(n), running = night || !S.hasNight(n) && at - battleAt(n) < 2 * 3600_000;
    let N = -1; for (let k = n; k > n - 60 && N < 0; k--) if (S.hasNight(k) && S.shots(k).length) N = k;
    if (N < 0) { homeC = { at, key, v: null }; return null; }
    const x = ctxFor(), on = warSet(Infinity, x), shots = S.shots(N), st = N === n ? state() : null;
    const member = (id: string) => x.byId.has(id) ? "@" + x.byId.get(id)!.handle : null, facts = homeNight(shots, member);
    const se = season(N, launch()), fr = S.fair(), fair = (nn: number, id: string) => fr.get(nn + "|" + id) ?? 1;
    const rank = (to: number) => to < se.from ? [] : [...scoreOf(S.shots(se.from, to), heads, fair).entries()].filter(([id]) => on.has(id) && x.byId.has(id)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const now1 = rank(N), before = new Map(rank(N - 1).map(([id], i) => [id, i + 1] as [string, number]));
    const board = now1.slice(0, 5).map(([id, v], i) => ({ h: member(id)!, usd: v, rank: i + 1, prev: before.get(id) ?? null }));
    const final = season(N + 1, launch()).n > se.n, prevNight = running ? n - 1 : n;
    const v: HomeBattle = { night: dayKey(N), last: N === prevNight, ...facts, cities: st ? st.cities : (S.night(N)?.fighters || []).length, hits: st ? st.shots.filter((r: any) => r[3] > 0).length : facts.hits, usd: st ? st.usd : facts.usd,
      board, season: se.n, week: se.week, podium: final ? board.slice(0, 3).map(r => ({ h: r.h, usd: r.usd })) : null, next: night ? wholeAt(n) : running ? battleAt(n) : battleAt(n + 1), running };
    // the live strip: real finished nights with shots only (fewer than 3 ever: the page shows the Season 1 card)
    const nights: NonNullable<HomeBattle["nights"]> = []; let total = 0;
    for (let k = N; k > N - 400; k--) { if (!S.hasNight(k)) continue; const sh = S.shots(k); if (!sh.length) continue; total++;
      if (nights.length < 3) { const f = homeNight(sh, member); nights.push({ night: dayKey(k), winner: f.winner, cities: (S.night(k)?.fighters || []).length, hits: f.hits }); } }
    v.nights = nights; v.total = total;
    try { v.agents = agentRecent(3).map((r: any) => ({ h: r.h, date: r.date, agent: r.agent, moves: r.moves })); } catch { v.agents = []; }
    homeC = { at, key, v }; return v;
  }

  /** every listed member by "@handle": their public avatar path, or "" (the deck draws an initial). Only listed members, only the
   *  avatar their public page already shows: a name in the deck links to /@handle/ only when it is a member (Mike 11-20) */
  function peopleOf(x: Ctx): Record<string, string> {
    const out: Record<string, string> = {};
    for (const m of x.ms) { let a: string | null = null; try { a = c.avatar ? c.avatar(m.id) : null; } catch { a = null; } out["@" + m.handle] = a && /^\/@[\w.-]+\/[^\s"'<>]+$/.test(a) ? a : ""; }
    return out;
  }
  // ---------------------------------------------------------------- one member
  function reportOf(x: Ctx, m: GrowthMember, night: number): Report {
    const sim = x.sims.get(m.id), day = night - 1, sn = sim ? snapOf(sim, dayOf(now())) : null, opt = S.opt(m.id), peace = !!opt?.out;
    const st = sim?.stats.find(s => s.d === day), f = fighterOf(x, m, dayOf(now()), !!opt?.waive);
    const meta = S.night(night)?.fighters?.find((y: any) => y.id === m.id);
    return reportFor(m.id, m.handle, peace ? [] : S.shots(night), { night, now: now(), peace, pts: x.pts(m.id), handle: x.handle, mvp: mvpOf(x.evBy.get(m.id) || [], day),
      shield: f?.sh ?? 0, streak: sn?.streak || 0, built: st ? st.top : 0, ammo: meta?.ammo || 0, usd: meta?.usd });
  }
  /** the three tallest repo towers on the world map, with their names (the Tonight card's shield picture) */
  function towersNamed(m: GrowthMember): { name: string; h: number }[] {
    const repos = (m.city?.districts || []).flatMap((d: any) => d.repos || []).filter((r: any) => r && !r.kind);
    const hs = towersOf(repos), named = repos.map((r: any) => ({ name: String(r.name || "").split("/").pop() || "tower", h: towerHOf(Number(r.commits) || 0), s: (Number(r.week) || 0) * 20 + (Number(r.commits) || 0) }))
      .sort((a: any, b: any) => b.s - a.s).slice(0, 30).sort((a: any, b: any) => b.h - a.h);
    return hs.slice(0, 3).map((h, i) => ({ name: named[i]?.name || "tower " + (i + 1), h }));
  }
  /** the night the Tonight card is about: the next one, or the one running now (its time has passed, not resolved yet) */
  function turnNight(at = now()): { night: number; running: boolean } {
    const n = lastNight(at); if (!S0.hasNight(n) && at - battleAt(n) < 2 * 3600_000 && n >= SWITCH_NIGHT) return { night: n, running: true };
    return { night: n + 1, running: false };
  }
  /** the night a member's or a city's "last" values come from: the newest public night (while an old-clock night resolves: the one before) */
  const shownNight = (at: number) => { const n = pubNight(at); return n < CLOCK_NIGHT && n === lastNight(at) && turnNight(at).running ? n - 1 : n; };
  /** the season score of every city after night n (the board's score; memo for a minute) */
  const scoreMemo = new Map<number, { at: number; m: Map<string, number> }>();
  function scoresAt(n: number, x: Ctx): Map<string, number> {
    const hit = scoreMemo.get(n); if (hit && fresh(hit.at, 60_000)) return hit.m;
    const se = season(n, launch()), fr = S.fair(), m = n < se.from ? new Map<string, number>() : scoreOf(S.shots(se.from, n), heads, (nn, id) => fr.get(nn + "|" + id) ?? 1);
    if (scoreMemo.size > 8) scoreMemo.clear(); scoreMemo.set(n, { at: now(), m }); return m;
  }
  /** the stored nights of the last 120 (badges): night -> shots (memo until the next resolve or a minute) */
  let histMemo: { at: number; n: number; m: Map<number, Shot[]> } | null = null;
  function history(n: number): Map<number, Shot[]> {
    if (histMemo && histMemo.n === n && fresh(histMemo.at, 60_000)) return histMemo.m;
    const m = new Map<number, Shot[]>(); for (const s2 of S.shots(n - 119, n)) { if (!m.has(s2.night)) m.set(s2.night, []); m.get(s2.night)!.push(s2); }
    histMemo = { at: now(), n, m }; return m;
  }
  /** the places at the end of each finished season up to night n (badges: top 10, podium, champion); scored cities only */
  function finalsOf(id: string, n: number): { season: number; rank: number }[] {
    const out: { season: number; rank: number }[] = [], L = launch();
    for (let end = L + WAR.seasonDays - 1; end <= n; end += WAR.seasonDays) {
      const se = season(end, L), fr = S.fair(), sc = scoreOf(S.shots(se.from, end), heads, (nn, id2) => fr.get(nn + "|" + id2) ?? 1);
      const i = [...sc.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).findIndex(([k]) => k === id);
      if (i >= 0 && i < 10) out.push({ season: se.n, rank: i + 1 });
    }
    return out;
  }
  function badgesOf(id: string, upTo: number, n: number) {
    const nights: { night: number; res: any; out: number }[] = [];
    for (const [k, sh] of history(n)) if (k <= upTo) { const o = nightOf(id, sh); if (o.res !== "QUIET") nights.push({ night: k, res: o.res, out: o.shotsOut }); }
    let founding = false; try { founding = !!c.founding?.(id); } catch { founding = false; }
    return badgesFor({ nights, finals: finalsOf(id, upTo), founding });
  }
  /** merged PRs of a member in the 14 days before a work day ends (the Build order) */
  const prs14 = (x: Ctx, id: string, day: number) => (x.evBy.get(id) || []).filter(e => !e.v && e.k === "pr" && bdOf(e.ts) > day - 14 && bdOf(e.ts) <= day).length;
  /** Today's orders (LOOP.md c.3) of a member for the orders' day (lastNight: they start again at 20:00 PT), with done flags.
   *  Build and Fight are done by the server's own facts; Scout only by POST order-done. Paid through points.ts awardOrder. */
  function ordersOf(x: Ctx, m: GrowthMember, day: number, f?: Fighter | null) {
    const fi = f === undefined ? fighterOf(x, m, day, !!S.opt(m.id)?.waive) : f, P = c.points?.() || null;
    const list = ordersFor({ day, prs14: prs14(x, m.id, day), canPlace: !!fi && !fi.beg && fi.sh > 0, battled: S0.shots(day).length > 0 });
    const turn = S.turn(day + 1, m.id), pl = S.place(m.id), start = battleAt(day);
    const fact: Partial<Record<OrderKey, boolean>> = { "build:pr": (fi?.ars.pr || 0) > 0, "build:commit": (fi?.ars.c || 0) > 0,
      "fight:aim": S.aimsOf(day + 1, m.id).length > 0 || !!turn.strike, "fight:orders": turn.ordAt != null, "fight:place": pl.at != null && pl.at >= start };
    const has = (kind: string) => !!P && P.hasOrder(m.id, day, kind);
    return list.map(o => ({ ...o, points: POINTS_ORDER[o.kind], done: has(o.kind) || (o.kind !== "scout" && !!fact[o.key]) }));
  }
  /** pay the Build and Fight orders that are done (idempotent per order and day) */
  function payOrders(x: Ctx, m: GrowthMember, day: number, f?: Fighter | null) {
    const P = c.points?.(); if (!P || !m) return;
    for (const o of ordersOf(x, m, day, f)) if (o.kind !== "scout" && o.done) P.awardOrder(m.id, day, o.kind, o.text);
  }
  /** the rank name and the badges for the leaderboard row and the profile head (LOOP.md c.5); null outside the battles.
   *  Season scores after the newest resolved night, cached per night for 5 min */
  let stCache: { n: number; at: number; sc: Map<string, number>; b: Map<string, any>; ids: Set<string> } | null = null;
  function standing(id: string): { rank: string; level: number; badges: { k: string; name: string; gold?: 1 }[] } | null {
    const at = now(), lastN = shownNight(at);
    if (S.opt(id)?.out) return null;
    if (!stCache || stCache.n !== lastN || !fresh(stCache.at, 300_000)) { const x = ctxFor(); stCache = { n: lastN, at, sc: scoresAt(lastN, x), b: new Map(), ids: new Set(x.ms.map(m => m.id)) }; }
    if (!stCache.ids.has(id)) return null;
    const lv = levelOf(stCache.sc.get(id) || 0);
    if (!stCache.b.has(id)) stCache.b.set(id, badgesOf(id, lastN, lastN));
    return { rank: lv.name, level: lv.level, badges: stCache.b.get(id) };
  }
  function me(id: string) {
    const x = ctxFor(), m = x.byId.get(id); if (!m) return null;
    const at = now(), opt = S.ensure(id), n = lastNight(at), tn = turnNight(at), work = tn.night - 1, f = fighterOf(x, m, work, !!opt.waive);
    const on = warSet(Infinity, x), turn = S.turn(tn.night, id), pl = S.place(id), ord: Order = turn.ord, canPlace = !!f && !f.beg && f.sh > 0;
    const lastN = shownNight(at), lastShots = S.shots(lastN), riv = lastN === tn.night - 1 || tn.running ? rivalOf(id, lastShots) : null, rivOk = riv && on.has(riv.id) ? riv : null;
    const reach = f ? reachOf(f.ars, ord) : WAR.reach;
    const close = x.ms.filter(o => o.id !== id && on.has(o.id)).map(o => fighterOf(x, o, work, !!S.opt(o.id)?.waive)).filter((y): y is Fighter => !!y && targetable(y))
      .sort((a, b) => Math.abs(a.side - (f?.side || 2)) - Math.abs(b.side - (f?.side || 2)) || a.h.localeCompare(b.h));
    const rivals = close.slice(0, 12).map(y => ({ h: "@" + y.h, sh: y.sh, beg: y.beg ? 1 : 0 }));
    const aims = S.aimsOf(tn.night, id).map(t => x.handle(t));
    // the rows of step 2: the rival first, then the closest cities in reach, then any city already aimed at
    const rowIds = [...new Set([...(rivOk ? [rivOk.id] : []), ...close.slice(0, reach).map(y => y.id), ...S.aimsOf(tn.night, id)])];
    const rowOf = (rid: string) => { const y = close.find(c2 => c2.id === rid) || fighterOf(x, x.byId.get(rid)!, work, !!S.opt(rid)?.waive); return y ? { h: "@" + y.h, sh: Math.round(y.sh * 100), dome: y.beg ? 1 : 0, n: aims.filter(a => a === "@" + y.h).length } : null; };
    const repN = n < CLOCK_NIGHT ? n : lastN, nights = S.night(repN) ? reportOf(x, m, repN) : null, P = c.points?.() || null;
    // season: rank level by the season score after the newest night; place on the board
    const sc = scoresAt(lastN, x), lv = levelOf(sc.get(id) || 0), rk = rankOf(id, lastN, x);
    const fired = f ? firedOf(f.ars, ord).length : 0;
    const tonight = f ? { night: dayKey(tn.night), lockAt: lockAt(tn.night), startAt: battleAt(tn.night), running: tn.running, locked: at >= lockAt(tn.night),
      order: ord, place: canPlace ? pl.place : -1, strike: !!turn.strike && !!rivOk && turn.strike === rivOk.id, savedAt: Math.max(turn.at || 0, pl.at || 0) || null,
      towers: towersNamed(m), shield: Math.round(f.sh * 100), dome: f.beg ? 1 : 0, streak: snapOf(x.sims.get(id)!, work).streak || 0, canPlace,
      reach: f.ars.reach, reachTonight: reach, cap: WAR.manualCap,
      through: [0, 1, 2].map(lot => Math.round(100 * shieldAt({ sh: f.sh, beg: f.beg, order: ord, place: canPlace ? pl.place : -1 }, lot))),
      // each order's line (step 3): reach, the shield on a tower that is not the guarded one, the missiles that fire
      opts: Object.fromEntries((["atk", "bal", "tur"] as Order[]).map(o => [o, { reach: reachOf(f.ars, o), fired: firedOf(f.ars, o).length,
        shield: Math.round(100 * shieldAt({ sh: f.sh, beg: f.beg, order: o, place: canPlace ? pl.place : -1 }, canPlace && pl.place === 0 ? 1 : 0)) }])),
      rivals: rowIds.map(rowOf).filter(Boolean), rival: rivOk ? { h: x.handle(rivOk.id), usd: rivOk.usd, canStrike: rivOk.canStrike } : null,
      work: { commits: f.ars.c, prs: f.ars.pr, releases: f.ars.rel, ci: f.ars.ci, missiles: f.ars.shots.length, fired, usd: f.ars.usd } } : null;
    // the "Last night" summary (LOOP.md c.6): result, dollars, rank move, rank up, new badges, points, seen
    let last: any = nights ? { ...nights, ...lastBombs(x, id, repN) } : null;
    if (last && S.hasNight(lastN) && lastShots.length) {
      const o = nightOf(id, lastShots), prevLv = levelOf(scoresAt(lastN - 1, x).get(id) || 0), first = lastN === season(lastN, launch()).from;
      const nb = o.res === "QUIET" ? [] : (() => { const was = new Set(badgesOf(id, lastN - 1, lastN).map(b => b.k)); return badgesOf(id, lastN, lastN).filter(b => !was.has(b.k) && b.k !== "founding").map(b => b.name); })();
      const rows = P ? P.nightRows(id, lastN) : [];
      last = { ...last, date: dateLong(dayKey(lastN)), key: dayKey(lastN), res: o.res, dealt: o.dealt, took: o.took, held: o.held, rank: rk.rank, move: rk.move,
        rankUp: !first && lv.level > prevLv.level || first && lv.level > 1 ? { name: lv.name, level: lv.level, at: lv.at } : null, newBadges: nb,
        points: rows.map(r => ({ what: r.kind === "night" ? (r.note === "held" ? "Held night" : "Won night") : r.kind === "order" ? "Order: " + r.note : r.kind === "streak" ? "7-night streak" : r.note, n: r.amount })),
        seen: S.seen(id, lastN) ? 1 : 0, sum: summaryOf(lastN, x) ? { cities: summaryOf(lastN, x)!.cities, hits: summaryOf(lastN, x)!.hits, usd: summaryOf(lastN, x)!.usd } : null };
    }
    return { h: "@" + m.handle, ref: refParam(m.handle), chOn: c.challengeOn?.(id) ? 1 : 0, war: on.has(id) ? 1 : 0, waive: opt.waive, report: freqOf(opt), email: !!c.emailOf(id), emailLive: c.emailOn(),
      arsenal: f ? { usd: f.ars.usd, n: f.ars.n, tech: f.ars.tech, why: f.ars.techWhy, guide: f.ars.guide, cep: f.ars.cepX, reach: f.ars.reach, left: f.ars.left, ammo: f.ars.ammo, c: f.ars.c, pr: f.ars.pr, rel: f.ars.rel, ci: f.ars.ci, ai: f.ars.aiX, streak: f.ars.streakX, best: f.ars.best, shots: f.ars.shots.length } : null,
      shield: f?.sh ?? 0, beginner: f?.beg ? 1 : 0, next: battleAt(n + 1), lockAt: lockAt(n + 1), aims, aimCap: WAR.manualCap, rivals, last,
      tonight, orders: on.has(id) ? ordersOf(x, m, n).map(o => ({ kind: o.kind, key: o.key, text: o.text, points: o.points, done: o.done ? 1 : 0 })) : [],
      rank: { level: lv.level, name: lv.name, score: lv.score, next: lv.next, toNext: lv.toNext, pct: lv.pct, place: rk.rank }, badges: badgesOf(id, lastN, lastN),
      points: P ? P.balanceOf(id) : null,
      armory: on.has(id) ? armoryOf(x, id) : null, agent: c.agent && agentBattlesOn(AGB, id) ? agentMeOf(id, m.handle, tn.night) : null };
  }
  /** the Armory panel's state for one member (armory-design A7) */
  function armoryOf(x: Ctx, id: string) {
    const w = armoryNow(now()), on = warSet(Infinity, x), pr = PR.ensure(id), n = pubNight(now());   // w.lock: 19:45 PT (lockAt)
    const targets = x.ms.filter(o => o.id !== id && on.has(o.id)).map(o => "@" + o.handle).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
    return { opensAt: w.open, locksAt: w.lock, startAt: battleAt(w.night), state: w.state, now: now(), night: w.night, balance: A.balance(id), cap: ARMORY.perNight, wordMax: ARMORY.wordMax,
      kinds: ARMORY.types.map(t => ({ k: t.k, name: t.name, cost: t.cost, line: t.line })),
      bought: A.of(w.night, id).filter(b => b.state !== "refunded").map(b => ({ id: b.id, k: b.kind, word: b.word, target: b.target ? x.handle(b.target) : null })),
      targets,
      reward: A.rewarded(id, n), tz: pr.tz, alerts: { open: pr.open, remind: pr.remind } };
  }
  /** recap rows (armory-design C1): custom bombs that hit you last night, and how yours did */
  function lastBombs(x: Ctx, id: string, n: number) {
    const sh = S.shots(n).filter(s => s.x?.bk), hid = A.hiddenIds(sh.map(s => s.x!.bid!).filter(v => v != null));
    const word = (s: Shot) => hid.has(s.x!.bid!) ? (bombOf(s.x!.bk!)?.name || "").toUpperCase() : s.x!.word || "";
    const cost = (s: Shot) => bombOf(s.x!.bk!)?.cost || 0, hit = (s: Shot) => s.f > 0 && !s.blocked && !((s.x?.sh || 0) >= 1);
    const onMe = sh.filter(s => s.d === id).sort((a, b) => cost(b) - cost(a)), mine = sh.filter(s => s.a === id).sort((a, b) => cost(b) - cost(a)), top = mine.find(hit);
    return { bombs: onMe.map(s => ({ k: s.x!.bk!, word: word(s), from: x.handle(s.a), hit: hit(s) ? 1 : 0 })),
      mine: mine.length ? { n: mine.length, hit: mine.filter(hit).length, top: top ? { k: top.x!.bk!, word: word(top), on: x.handle(top.d) } : null } : null,
      reward: A.rewarded(id, n) };
  }
  /** "Armory open" alerts and the reminder, on the growth tick (about every 15 minutes). The bell goes at its time. The open
   *  EMAIL follows the one-morning-mail rule (paperMail): paper sent = no Armory email for that night; paper may still come =
   *  the email waits (mail_held) and a later tick decides; no paper = the email goes with the bell. */
  async function armoryAlerts() {
    const x = ctxFor(), on = warSet(Infinity, x), at = now(), n = pubNight(at), mailOn = !!c.armoryEmailOn?.(), w = armoryNow(at);
    if (!c.alertPost) return { sent: 0 };
    let sent = 0;
    for (const m of x.ms) {
      if (!on.has(m.id)) continue;
      const pr = PR.ensure(m.id), bal = A.balance(m.id), bought = A.held(w.night, m.id), reward = A.rewarded(m.id, n);
      const due = alertDue({ now: at, tz: pr.tz, open: pr.open, remind: pr.remind, sentOpen: pr.sentOpen, sentRemind: pr.sentRemind, balance: bal, bought, war: true });
      const fresh = !!due && PR.claim(m.id, due.kind, due.night);
      if (due && fresh) {
        const t = alertText(due.kind, { lock: w.lock, tz: pr.tz, balance: bal, reward });
        c.alertPost({ target: m.id, key: "armory:" + due.night, title: t.title, body: t.body, ctaLabel: t.ctaLabel, ctaUrl: t.ctaUrl, by: "armory" }); sent++;
      }
      const held = pr.held === w.night;
      if (!held && !(fresh && due!.kind === "open")) continue;
      // a held email is asked again in full: the member may have bought, switched it off or unsubscribed since the bell
      if (!mailOn || !pr.mail || !pr.open || at >= w.lock || bought > 0 || bal < ARMORY.minBuy) { if (held) PR.hold(m.id, 0); continue; }
      const paper = paperMail(m.id);
      if (paper === "wait") { if (!held) PR.hold(m.id, w.night); continue; }
      if (held) PR.hold(m.id, 0);
      if (paper === "sent") continue;
      if (!armoryMailDue({ night: w.night, idle: idleDays(c.lastSeen ? c.lastSeen(m.id) : undefined, at) })) continue;   // stop rule: no nightly mail to a member who stopped coming (armory.ts)
      const to = c.emailOf(m.id); if (!to || !claimAddr(to, w.night)) continue;
      const un = `${c.hub.replace(/\/$/, "")}/u/armory?t=${pr.token}`, mail = armoryEmail({ name: m.name || m.handle, lock: w.lock, tz: pr.tz, balance: bal, reward, hub: c.hub, unsubArmory: un, unsubAll: c.unsubAll?.(m.id) || un, postal: c.postal });
      await c.send({ to, subject: mail.subject, html: mail.html, text: mail.text, src: "armory-open", kind: "armory", learnProgram: "caldera_armory_open", clickOwner: m.id, headers: { "List-Unsubscribe": `<${un}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }).catch((e: any) => console.error("[armory] send", e?.message));
    }
    return { sent };
  }
  /** the Battles group in Settings > Notifications (frontier-design C) */
  function settingsHtml(id: string): string {
    const x = ctxFor(); if (!warSet(Infinity, x).has(id)) return "";
    const pr = PR.ensure(id), w = armoryNow(now()), short = new Date(openAlertAt(w.night, pr.tz)).getTime() && clockIn(openAlertAt(w.night, pr.tz), pr.tz);
    const city = pr.tz.split("/").pop()!.replace(/_/g, " "), e = (t: string) => t.replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
    const sw = (k: string, label: string, on: boolean, d: string) => `<div class="st-row"><label for="sw-${k}">${label}</label><button type="button" class="st-sw" id="sw-${k}" role="switch" aria-checked="${on}" data-k="${k}" aria-describedby="d-${k}"></button><p id="d-${k}">${d}</p></div>`;
    return `<style>.st-g{margin:14px 0 0;padding:14px 16px;border:1px solid var(--line,#2A2A2F);border-radius:12px}.st-gh{margin:0 0 6px;font:600 15px/1.3 inherit}.st-row{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"l s" "d d";align-items:center;gap:2px 12px;min-height:60px;padding:8px 0;border-top:1px solid var(--line,#2A2A2F)}.st-row:first-of-type{border-top:0}.st-row label{grid-area:l;font-weight:600}.st-row p{grid-area:d;margin:0;font-size:13px;opacity:.75}
.st-sw{grid-area:s;position:relative;width:48px;height:28px;border-radius:999px;border:0;background:#8A8A94;cursor:pointer}.st-sw::before{content:"";position:absolute;inset:-8px -2px}.st-sw::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s}.st-sw[aria-checked="true"]{background:#6E4FE0}.st-sw[aria-checked="true"]::after{transform:translateX(20px)}.st-sw:focus-visible{outline:2px solid #3DF2FF;outline-offset:2px}.st-sw[aria-busy="true"]{opacity:.6}
.st-row .st-l{grid-area:l;font-weight:600}.st-gb{grid-area:s;display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid var(--line,#2A2A2F);border-radius:10px;color:inherit;text-decoration:none;font-weight:600;font-size:13px;white-space:nowrap}.st-gb:hover{border-color:var(--accent,#8B6CF6)}.st-gb:focus-visible{outline:2px solid var(--accent,#8B6CF6);outline-offset:2px}
.st-foot{display:grid;gap:4px;margin-top:8px;font-size:12.5px;opacity:.75}.st-err{color:#E5484D;font-size:13px;margin:6px 0 0}@media (prefers-reduced-motion:reduce){.st-sw::after{transition:none}}</style>
<div class="st-g" role="group" aria-labelledby="st-battles"><h3 class="st-gh" id="st-battles">Battles</h3>
${sw("armory-open", "Armory open", pr.open, `One alert a day at ${e(short || "6:00 PM")} your time, when you can pick bombs for the next battle.`)}
${sw("armory-remind", "Reminder before lock", pr.remind, "One more alert 1 hour before the Armory locks, only if you picked no bombs. Never during your night.")}
${c.emailOf(id) ? "" : `<div class="st-row"><b class="st-l" id="st-nomail">No battle mail yet</b><a class="st-gb" href="#notifications" aria-describedby="d-nomail">Add an email</a><p id="d-nomail">You have no confirmed email. Add one to get the winners and your city's result after each battle.</p></div>
<div class="st-row"><b class="st-l" id="st-lastn">Last night</b><a class="st-gb" href="/world?view=battle&amp;summary=1" aria-describedby="d-lastn">Open the summary</a><p id="d-lastn">The same report is here each day, with the replay.</p></div>`}
<div class="st-foot"><span>Sent to: the bell${c.emailOf(id) ? ". Armory open also goes to your Caldera email" : ". Caldera email is off, so no Armory email"}.</span><span>Your time zone: ${e(city)}. The Armory locks at ${e(clockIn(w.lock, pr.tz))}.</span></div>
<p class="st-err" role="alert" hidden></p></div>
<script>(function(){var g=document.getElementById('st-battles').parentNode,er=g.querySelector('.st-err');g.querySelectorAll('.st-sw').forEach(function(b){b.onclick=function(){var on=b.getAttribute('aria-checked')!=='true';b.setAttribute('aria-checked',on);b.setAttribute('aria-busy','true');er.hidden=true;
var body={};body[b.dataset.k==='armory-open'?'armoryOpen':'armoryRemind']=on;fetch('/v1/world/battle/notify',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify(body)}).then(function(r){if(!r.ok)throw 0}).catch(function(){b.setAttribute('aria-checked',!on);er.textContent='Could not save. Your setting did not change. Try again.';er.hidden=false}).then(function(){b.removeAttribute('aria-busy')})}})})();</script>`;
  }
  /** the week up to night n for one member (weekly mail): battles that ran, nights the city won, nights it fought, lots, dollars;
   *  the season rank now and its move of the week (rank 7 nights before minus rank now; null when n-7 is before the season start
   *  or the city had no rank then) */
  function weekOf(x: Ctx, m: GrowthMember, n: number) {
    let battles = 0, won = 0, fought = 0, dealt = 0, took = 0;
    for (let k = n - 6; k <= n; k++) { const sh = S.shots(k); if (!sh.length) continue; battles++; const o = nightOf(m.id, sh); if (o.res === "WON") won++; if (o.res !== "QUIET") fought++; dealt += o.dealt; took += o.took; }
    const lots = (x.sims.get(m.id)?.stats || []).filter(s => s.d >= n - 7 && s.d < n).reduce((t, s) => t + s.top, 0);
    const rank = ranksAt(n, x).get(m.id) ?? null, before = rank && n - 7 >= season(n, launch()).from ? ranksAt(n - 7, x).get(m.id) ?? null : null;
    return { n: battles, w: won, fought, lots, dealt, took, rank, move: rank && before ? before - rank : null };
  }

  // ---------------------------------------------------------------- the battle mail (LOOP.md part a; spec 11-24 section 2; sends only with CALDERA_BATTLE_EMAIL=1)
  const unsubUrl = (t: string) => `${c.hub.replace(/\/$/, "")}/u/battle?t=${t}`;
  /** 08:10 PT, when the whole night is public (cal-day-night-v1 part 5). Nights before the clock: 20:10 PT, 10 minutes after the battle. Nights before the switch ran at 10:00 UTC and mailed 18 hours later,
   *  also 20:10 PT; on the switch evening that is the same moment as the 11-25 mail, and sendReports mails the newest night only. */
  const mailAt = (n: number) => n < SWITCH_NIGHT ? battleAt(n) + 18 * 3600_000 + 10 * 60_000 : openAt(n) + 10 * 60_000;
  /** the feed summary: 08:30 PT; nights before the clock 30 minutes after the battle (20:30 PT); before the switch 18.5 hours after the 10:00 UTC battle */
  const summaryAt = (n: number) => n < SWITCH_NIGHT ? battleAt(n) + 18.5 * 3600_000 : openAt(n) + 30 * 60_000;
  /** night n's battle ran on a Sunday, Pacific (WEEKLY.md 6.4): the day of the battle, not of the clock of the send */
  const sundayOf = sundayNight;
  // ---------------------------------------------------------------- the daily paper (paper.ts, cal-product-daily-paper-v1)
  /** CALDERA_PAPER=0: no lines on /world, no world lines in the mail, no first report after a quiet night, no mail held back */
  const paperOn = () => process.env.CALDERA_PAPER !== "0";
  const paperLines = (x: Ctx, n: number) => morningLines({ shotsOf: k => S.hasNight(n - k) ? S.shots(n - k) : [], who: id => x.byId.get(id)?.handle || null });
  /** the morning's lines: the newest PUBLIC night only (S gives no other night) */
  const paperMorning = () => { const n = pubNight(now()); return { n, lines: S.hasNight(n) ? paperLines(ctxFor(), n) : [] }; };
  function paperData(x: Ctx, m: GrowthMember, n: number, first: boolean): MailOpts["paper"] {
    if (!paperOn()) return null;
    let day: BuildDay | null = null; try { day = c.growth.buildRaw?.(wholeAt(n - 1), battleAt(n)) || null; } catch (e: any) { console.error("[battle] paper build", e?.message); }
    const at = new Map<string, number>(); for (const s of S.shots(n)) if (s.a === m.id && s.d !== RAIDERS) { const h = x.byId.get(s.d)?.handle; if (h) at.set(h, (at.get(h) || 0) + 1); }
    return { night: n - launch() + 1, date: paperDate(wholeAt(n)), battle: paperLines(x, n), build: day ? eveningLines(day, true) : [], at: [...at].sort((a, b) => b[1] - a[1]).map(y => y[0]),
      lots: day?.rows.find(r => r.h === m.handle)?.lots ?? 0, nightOne: !(first && S.hasNight(n - 1) && (S.night(n - 1)?.fighters || []).some((f: any) => f.id === m.id)) };
  }
  /** The one morning mail (server.ts asks before another mail of the morning goes): "sent" = this member got the paper of the
   *  newest public night; "wait" = the paper may still go to them this morning; null = no paper for them today. */
  const PAPER_BY = 50 * 60_000;   // 08:10 + the ticks after it: by 08:50 PT the pass is over
  function paperMail(id: string): "sent" | "wait" | null {
    if (!paperOn() || !c.emailOn()) return null;
    const at = now(), n = lastNight(at), whole = wholeAt(n); if (at >= battleAt(n + 1) || n < CLOCK_NIGHT) return null;
    const o = S.ensure(id); if (o.sent === dayKey(n) && at >= whole) return "sent";
    if (freqOf(o) === "off" || !c.emailOf(id) || !warSet(Infinity, ctxFor()).has(id)) return null;
    if (freqOf(o) === "weekly" && !sundayOf(n)) return null;
    return at >= whole - 2 * 3600_000 && at < whole + PAPER_BY ? "wait" : null;
  }
  function compose(x: Ctx, m: GrowthMember, night: number, weekly: boolean, o: { first?: boolean; why?: "quiet" | "chose" } = {}) {
    const r = { ...reportOf(x, m, night), ...lastBombs(x, m.id, night) }, opt = S.ensure(m.id), shots = S.shots(night), on = warSet(Infinity, x);
    const built = x.ms.map(o => [x.handle(o.id), x.sims.get(o.id)?.stats.find(s => s.d === night - 1)?.top || 0] as [string, number]).filter(y => y[1] > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const reb = x.ms.filter(o => on.has(o.id)).map(o => { const mine = shots.filter(s => s.d === o.id && s.f > 0), t = mine.reduce((a, s) => a + dmgAt(s, now()), 0), l = mine.reduce((a, s) => a + remaining(dmgAt(s, now()), s.t, now(), x.pts(o.id)), 0);
      return [x.handle(o.id), t > 0 ? Math.round(100 * (1 - l / t)) : -1] as [string, number]; }).filter(y => y[1] >= 0).sort((a, b) => b[1] - a[1]);
    const pairsByNight = [1, 2, 3, 4, 5, 6].map(k => new Set(S.shots(night - k).filter(s => s.a !== RAIDERS && s.d !== RAIDERS).map(s => [s.a, s.d].sort().join("|"))));
    const se = season(night, launch()), w = worldLines(shots, { handle: x.handle, built, rebuilt: reb, pairsByNight, season: se });
    const sum = summaryOf(night, x), mine = nightOf(m.id, shots), rk = rankOf(m.id, night, x), cn = sum ? cardNight(night, x, sum) : null, cm = cn ? cardMe(night, x, m.id) : null;
    const week = weekly ? weekOf(x, m, night) : null, podium = season(night + 1, launch()).n !== se.n ? podiumOf(night, x) : null;
    let promo: MailOpts["promo"] = null; try { promo = c.promo ? c.promo() || null : null; } catch (e: any) { console.error("[battle] promo", e?.message); }
    const base = { name: m.name, hub: c.hub, unsub: unsubUrl(opt.token), postal: c.postal, first: !!o.first, promo, podium: podium && podium.length ? podium : null };
    // the weekly mail (WEEKLY.md 3.3): the week's world, the member's week, the week picture
    const ws = weekly ? weekSumOf(night) : null;
    if (weekly && week && ws) {
      const cw = cardWeek(night, x, ws), me = cardWeekMe(night, x, m.id);
      const world = { range: cw.range, battles: ws.battles, hits: ws.hits, usd: ws.usd, tops: cw.tops.map(t => ({ h: t.h, usd: t.usd })), hard: cw.hard.map(t => ({ h: t.h, usd: t.usd, fell: t.fell })), leaders: podiumOf(night, x) };
      const mail = battleEmail(r, w, { ...base, weekly: true, why: o.why || "chose", week: { n: week.n, w: week.w, fought: week.fought, lots: week.lots, dealt: week.dealt, took: week.took, move: week.move },
        world, card: weekCardUrl(night, m.handle), alt: weeklyCardAlt(cw, me), rank: week.rank, res: mine.res, mine: ws.tops[0]?.id === m.id });
      return { r, mail, quiet: mine.res === "QUIET", res: mine.res, week, night: !!sum, weekly: true };
    }
    const mail = battleEmail(r, w, { ...base, card: cn ? cardUrl(night, cm ? m.handle : null) : null, alt: cn ? battleCardAlt(cn, cm) : undefined,
      paper: paperData(x, m, night, !!o.first), rank: rk.rank, move: rk.move, res: mine.res, winner: sum?.winner ? x.handle(sum.winner) : null, mine: !!sum && sum.winner === m.id, date: dateLong(dayKey(night)) });
    return { r, mail, quiet: mine.res === "QUIET", res: mine.res, week, night: !!sum, weekly: false };
  }
  /** One pass, once a night (WEEKLY.md 6.4): every city in the battles with a confirmed email gets one mail for the night.
   *  Daily: the daily mail when the city fought; a QUIET Sunday (also a Sunday with no shots in the world) gives the weekly
   *  mail instead (why "quiet"); a quiet weekday gives nothing, but a member who never got a report gets one, once (opt.first). Weekly: the weekly mail on Sunday (why "chose"), also on a quiet
   *  week. Off or no confirmed email: nothing. The weekly mail goes only when the week had a battle. Sunday = the battle of the
   *  night ran on a Sunday, Pacific. dry: compose only. force: skip the one-mail-a-night guard, the day test and the quiet test
   *  (operator). The shared mail guard and caps apply (c.send). */
  const QUIET_STOP = 4;
  async function sendReports(o: { dry?: boolean; only?: string; force?: boolean } = {}) {
    const n = pubNight(now()), x = ctxFor(), day = dayKey(n), sunday = sundayOf(n), out: any[] = [];
    if (!S.hasNight(n)) return { sent: 0, out: [{ skip: "no battle yet tonight" }] };
    const on = warSet(Infinity, x), shotsN = S.shots(n);
    for (const m of x.ms) {
      if (!on.has(m.id) || (o.only && m.id !== o.only)) continue;
      const opt = S.ensure(m.id), freq = freqOf(opt);
      if (freq === "off") continue;
      if (!o.force && opt.sent === day) continue;
      const quietNight = !shotsN.length || nightOf(m.id, shotsN).res === "QUIET";
      // which mail: daily (the city fought), weekly (a weekly member on Sunday, or a daily member after a quiet Sunday), or none
      const why: "quiet" | "chose" | null = freq === "weekly" ? (sunday || o.force ? "chose" : null) : quietNight && sunday ? "quiet" : null;
      if (freq === "weekly" && !why) continue;
      // the first report goes in the morning pass only: not at noon after a restart or a sign-up
      const firstNow = paperOn() && !opt.first && now() < wholeAt(n) + PAPER_BY;
      if (freq === "daily" && quietNight && !why && !o.force && !firstNow) { out.push({ h: m.handle, skip: "nothing to report" }); continue; }
      const to = c.emailOf(m.id); if (!to) { out.push({ h: m.handle, skip: "no confirmed email" }); continue; }
      // stop rule (GE 11-25): 4 weekly-quiet mails in a row with no open and no click stop that mail; the setting stays, and
      // the first night the city fights (a daily mail) ends the run, so the weekly-quiet mail comes back after it
      if (why === "quiet" && !o.force && BT.quietRun(m.id) >= QUIET_STOP) { out.push({ h: m.handle, skip: "weekly-quiet paused" }); continue; }
      const k = compose(x, m, n, !!why, { first: !opt.first, why: why || undefined }), mail = k.mail;
      if (why && !k.weekly) { out.push({ h: m.handle, skip: "no battle in the week" }); continue; }
      if (o.dry || !c.emailOn()) { out.push({ h: m.handle, dry: true, weekly: k.weekly, subject: mail.subject, text: mail.text }); continue; }
      try { if (k.weekly) await weekCardFor(n, m.id); else await cardFor(n, k.quiet ? null : m.id); } catch (e: any) { console.error("[battle] card", e?.message); }   // the picture exists before the mail does
      const un = unsubUrl(opt.token), tr = BT.wrap(mail.html, [un]);   // open pixel + click redirects (not the unsubscribe link)
      const ok = await c.send({ to, subject: mail.subject, html: tr.html, text: mail.text, src: "battle-report", kind: k.weekly ? "weekly" : "daily", learnProgram: "caldera_battle_report", headers: { "List-Unsubscribe": `<${un}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }).catch((e: any) => { console.error("[battle] send", e?.message); return false; });
      // freq in the row: "daily", "weekly" (chose weekly) or "weekly-quiet" (a daily member's weekly mail after a quiet Sunday)
      const tf = !k.weekly ? "daily" : freq === "weekly" ? "weekly" : "weekly-quiet";
      if (ok !== false) { try { BT.record({ token: tr.token, night: day, profile: m.id, freq: tf, links: tr.links }); } catch (e: any) { console.error("[battle] track", e?.message); }
        S.markSent(m.id, day); S.markFirst(m.id, day); out.push({ h: m.handle, sent: true, weekly: k.weekly, subject: mail.subject }); } else out.push({ h: m.handle, blocked: true });
    }
    return { sent: out.filter(y => y.sent).length, out };
  }
  /** operator test (admin.js battle-mail-test): one member's mail for the newest night, composed only; the caller decides where
   *  it goes. weekly: the weekly mail for any member, whatever the day (a weekly member's words, else the quiet-Sunday words) */
  async function mailTest(id: string, o: { weekly?: boolean } = {}) {
    const x = ctxFor(), m = x.byId.get(id); if (!m) return { error: "not a listed member" };
    const n = newest(); if (n === null) return { error: "no battle night yet" };
    const opt = S.ensure(id), freq = freqOf(opt), weekly = !!o.weekly || (freq === "weekly" && sundayOf(n));
    const k = compose(x, m, n, weekly, { first: !opt.first, why: freq === "weekly" ? "chose" : "quiet" });
    if (weekly && !k.weekly) return { error: "no battle in the week" };
    let png: Buffer | null = null; try { png = (k.weekly ? await weekCardFor(n, id) : await cardFor(n, k.quiet ? null : id))?.png || null; } catch (e: any) { console.error("[battle] card", e?.message); }
    return { night: dayKey(n), freq, weekly: k.weekly, res: k.res, quiet: k.quiet, subject: k.mail.subject, preheader: k.mail.preheader, html: k.mail.html, text: k.mail.text, png };
  }

  /** the daily feed post, once per battle day (sysposts key battle:<night>); dry: the text only */
  function postSummary(o: { dry?: boolean; night?: number } = {}) {
    const n = o.night ?? pubNight(now()), x = ctxFor(); if (!S.hasNight(n)) return { skip: "no battle yet" };
    const text = battleSummary(S.shots(n), { night: dayKey(n), handle: x.handle, hub: c.hub }); if (!text) return { skip: "no missiles today", night: dayKey(n) };
    if (o.dry || !c.systemPost) return { dry: true, night: dayKey(n), text };
    return { night: dayKey(n), ...c.systemPost("battle:" + dayKey(n), text, [c.hub.replace(/\/$/, "") + "/world?view=battle&replay=1"]) };
  }

  // ---------------------------------------------------------------- routes

  // ---------------------------------------------------------------- agent-run battles (agentbattle.ts, Studio order cal-product-agent-battles-v1)
  /** the Agent record: nights the member's agent moved in that have a result (won or held = W, lost or fell = L) */
  function agentRecord(id: string): { w: number; l: number } {
    let w = 0, l = 0;
    for (const n of AGB.nights(id)) { if (!S.hasNight(n)) continue; const r = nightOf(id, S.shots(n)).res; if (r === "WON" || r === "HELD") w++; else if (r === "LOST" || r === "FELL") l++; }
    return { w, l };
  }
  function agentMeOf(id: string, handle: string, night: number) {
    const mv = AGB.moves(night, id), last = mv[mv.length - 1], nt = AGB.note(night, id), recent = AGB.nights(id)[0];
    return { on: AGB.assigned(id) ? 1 : 0, names: c.agent!.names(id), night: dayKey(night), moves: mv.length, last: last ? { at: last.at, agent: last.agent } : null, note: nt?.note || null,
      page: mv.length ? `/a/${handle}/${dayKey(night)}` : recent != null ? `/a/${handle}/${dayKey(recent)}` : null, howto: agentHowTo(c.hub), record: agentRecord(id), ...doorView(id) };
  }
  /** the "my agent may invite" switch: null fields when invites are off on the server */
  const doorView = (id: string) => DH && invitesLive() && !D.banned(id) ? DH.view(id) : { mayInvite: null, left: 0 };
  /** the newest finished agent night, with the normal next choices (rematch tonight, invite one more agent) */
  function agentLast(id: string, handle: string | null) {
    const n = AGB.nights(id).find(x => S.hasNight(x)); if (n == null) return null;
    const o = nightOf(id, S.shots(n)); return { night: dayKey(n), result: o.res, dealt: o.dealt, took: o.took, page: handle ? `${c.hub.replace(/\/$/, "")}/a/${handle}/${dayKey(n)}` : null };
  }
  /** what the agent reads: tonight's turn in short keys */
  function agentState(id: string, name: string) {
    const m: any = me(id), T = m?.tonight, night = turnNight().night;
    const hub = c.hub.replace(/\/$/, ""), dv = doorView(id);
    return { you: m?.h ?? null, agent: name, world: m?.h ? hub + "/world?focus=" + encodeURIComponent(String(m.h).replace(/^@/, "")) : hub + "/world", ...(D.isTeam(id) ? { team: "Caldera team" } : {}), inBattle: !!m?.war, night: dayKey(night), lockAt: T?.lockAt ?? lockAt(night), battleAt: T?.startAt ?? battleAt(night),
      locked: !!T?.locked, running: !!T?.running, aims: (m?.aims || []).map((h: string) => "@" + String(h).replace(/^@/, "")), aimCap: WAR.manualCap,
      order: T?.order ?? null, place: T?.place ?? -1, canPlace: !!T?.canPlace, towers: T?.towers || [], strike: !!T?.strike, rival: T?.rival ? { ...T.rival, h: "@" + String(T.rival.h).replace(/^@/, "") } : null,
      targets: (T?.rivals || []).map((r: any) => ({ h: r.h, shield: r.sh, dome: r.dome })), reach: T?.reachTonight ?? null,
      note: AGB.note(night, id)?.note || null, moves: AGB.count(night, id), movesLeft: Math.max(0, AB.movesPerNight - AGB.count(night, id)),
      page: m?.h ? `${c.hub.replace(/\/$/, "")}/a/${String(m.h).replace(/^@/, "")}/${dayKey(night)}` : null,
      last: agentLast(id, m?.h ? String(m.h).replace(/^@/, "") : null),
      next: { rematch: "POST " + hub + "/v1/agent/battle/move before lockAt", practice: "POST " + hub + "/v1/agent/battle/practice (a script of the Caldera team, any time)", ...(dv.mayInvite ? { invite: "POST " + hub + "/v1/agent/invite (ask your user first)", invitesLeft: dv.left } : {}) } };
  }
  async function agentApi(req: http.IncomingMessage, res: http.ServerResponse, p: string): Promise<boolean> {
    res.setHeader("cache-control", "no-store");
    const t = c.agent!.tokenOf(req); if (!t) { c.json(res, 401, { error: "Missing, wrong or revoked token." }); return true; }
    if (!agentBattlesOn(AGB, t.owner)) { c.json(res, 403, { error: "Agent battles are not open for this account yet." }); return true; }
    if (!AGB.assigned(t.owner)) { c.json(res, 409, { error: "Turn on 'Let my agent fight tonight' on the battle screen first." }); return true; }
    if (req.method === "GET" && p === "/v1/agent/battle") { c.json(res, 200, agentState(t.owner, t.name)); return true; }
    if (req.method !== "POST" || p !== "/v1/agent/battle/move") { c.json(res, 405, { error: "Use GET /v1/agent/battle or POST /v1/agent/battle/move." }); return true; }
    let b: any = {}; try { b = await c.readBody(req); } catch { c.json(res, 400, { error: "bad body" }); return true; }
    if (!b || typeof b !== "object") b = {};
    const id = t.owner, tn = turnNight(), night = tn.night, done: string[] = [], first = !!DH?.isFirst(id);
    if (tn.running || now() >= lockAt(night)) { c.json(res, 409, { error: "locked", state: agentState(id, t.name) }); return true; }
    const aims = ([] as unknown[]).concat(b.aim ?? []).filter(v => typeof v === "string").slice(0, WAR.manualCap + 1) as string[];
    const unaims = ([] as unknown[]).concat(b.unaim ?? []).filter(v => typeof v === "string").slice(0, WAR.manualCap + 1) as string[];
    const n = (b.note !== undefined ? 1 : 0) + (b.order !== undefined ? 1 : 0) + (b.place !== undefined ? 1 : 0) + (b.strike !== undefined ? 1 : 0) + aims.length + unaims.length;
    if (!n) { c.json(res, 400, { error: "Send at least one of: note, order, place, strike, aim, unaim." }); return true; }
    if (AGB.count(night, id) + n > AB.movesPerNight) { c.json(res, 429, { error: `An agent can make ${AB.movesPerNight} moves a night.` }); return true; }
    const log = (kind: string, detail: string) => { AGB.log(night, id, t.name, kind, detail, now()); c.agent!.track(req, "agent_battle_move", kind, id); done.push(kind); };
    const step = (kind: string, detail: string, r: { s: number; error?: string }) => { if (r.s !== 200) return r; log(kind, detail); return null; };
    let err: { s: number; error?: string } | null = null;
    if (b.note !== undefined) { const note = agentNote(b.note); if (note.length < 3) err = { s: 400, error: "Write a plan of at least 3 characters." }; else { AGB.setNote(night, id, t.name, note, now()); log("note", ""); } }
    if (!err && b.order !== undefined) err = step("order", String(b.order), tonightAct(id, { order: b.order }));
    if (!err && b.place !== undefined) err = step("place", String(b.place), tonightAct(id, { place: b.place }));
    if (!err && b.strike !== undefined) err = step("strike", b.strike ? "1" : "0", tonightAct(id, { strike: !!b.strike }));
    for (const h of unaims) { if (err) break; const k = h.replace(/^@/, "").toLowerCase(); err = step("unaim", "@" + k, aimAct(id, { target: k, off: true })); }
    for (const h of aims) { if (err) break; const k = h.replace(/^@/, "").toLowerCase(); err = step("aim", "@" + k, aimAct(id, { target: k })); }
    cache = null; if (first && done.length) DH!.firstMove(req, id);
    if (err) { c.json(res, err.s, { error: err.error, done, state: agentState(id, t.name) }); return true; }
    c.json(res, 200, { ok: true, done, state: agentState(id, t.name) }); return true;
  }
  /** the homepage live strip (homebattle.ts): the newest real agent battles of listed members, each with its public page */
  function agentRecent(limit = 6): { h: string; date: string; agent: string; note: string | null; res: string | null; moves: number }[] {
    const x = ctxFor(), out: { h: string; date: string; agent: string; note: string | null; res: string | null; moves: number }[] = [];
    for (const r of AGB.recent(limit * 3)) {
      const m = x.byId.get(r.member); if (!m || D.isTeam(r.member)) continue;   // the Caldera team is never shown as a member agent
      const nt = AGB.note(r.night, r.member), res = S.hasNight(r.night) ? nightOf(r.member, S.shots(r.night)).res : null;
      out.push({ h: m.handle, date: dayKey(r.night), agent: agentNote(nt?.agent || r.agent).slice(0, 40), note: nt?.note ? agentNote(nt.note) : null, res, moves: r.n });
      if (out.length >= limit) break;
    }
    return out;
  }
  function agentView(req: http.IncomingMessage, id: string, handle: string, night: number): AgentPageView | null {
    const mv = AGB.moves(night, id), key = dayKey(night), ran = S.hasNight(night), x0 = ctxFor().byId;
    const ai = (ran ? BAI_S.moves("n:" + key, id) : null) || (ran ? [] : aiFor(ctxFor(), id, night - 1));
    if (!mv.length && !ai.length) return null;
    const rivals = !ran ? [] : [...new Set(S.shots(night).flatMap(s => s.a === id ? [s.d] : s.d === id ? [s.a] : []))].filter(r => r !== id && x0.has(r)).flatMap(r => BAI_S.moves("n:" + key, r) || []).sort((a, b) => a.at - b.at).slice(-12);
    const nt = AGB.note(night, id);
    let result: AgentPageView["result"] = null;
    if (ran) { const sh = S.shots(night), o = nightOf(id, sh); result = { res: o.res, dealt: o.dealt, took: o.took, hitsOut: sh.filter(s => s.a === id && s.f > 0).length, shotsOut: sh.filter(s => s.a === id).length }; }
    const hub = c.hub.replace(/\/$/, "");
    return { state: ran ? "after" : "before", handle, date: key, dateLong: dateLong(key), agent: nt?.agent || mv[mv.length - 1]?.agent || c.agent?.names(id)[0] || "Agent", note: nt?.note || null, ai, rivals,
      moves: mv.map(m => ({ at: m.at, kind: m.kind, detail: m.detail })), result, record: agentRecord(id),
      replay: `/world?view=battle&replay=1&night=${key}&city=${encodeURIComponent(handle)}`, url: `${hub}/a/${handle}/${key}`, card: `${hub}/a/${handle}/${key}.png`,
      signedIn: !!c.memberOf(req), battleAt: battleAt(night), team: D.isTeam(id), own: c.memberOf(req) === id };
  }
  async function agentPage(req: http.IncomingMessage, res: http.ServerResponse, h: string, date: string | undefined, png: boolean): Promise<boolean> {
    const miss = () => { res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=120", "x-robots-tag": "noindex" }); res.end("No agent moves here."); return true; };
    const m = ctxFor().ms.find(mm => mm.handle.toLowerCase() === h.toLowerCase()); if (!m) return miss();
    if (!date) { const n = AGB.nights(m.id)[0]; if (n == null || png) return miss(); res.writeHead(302, { location: `/a/${m.handle}/${dayKey(n)}`, "cache-control": "no-cache" }); res.end(); return true; }
    const night = Math.floor(Date.parse(date + "T00:00:00Z") / DAY); if (!Number.isFinite(night)) return miss();
    const v = agentView(req, m.id, m.handle, night); if (!v) return miss();
    if (!png && req.method !== "HEAD") c.agent?.track(req, "battle_ai_view", "night:" + ((v.ai?.length || 0) > 0 ? "moves" : "empty"), undefined);
    if (png) {
      let buf: Buffer; try { buf = await c.agent!.card(v); } catch (e: any) { console.error("[agent battle] card", e?.message); res.writeHead(500, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }); res.end("Could not draw the picture."); return true; }
      res.writeHead(200, { "content-type": "image/png", "content-length": String(buf.length), "cache-control": `public, max-age=${v.state === "after" ? 86400 : 300}` }); res.end(req.method === "HEAD" ? undefined : buf); return true;
    }
    if (req.method === "GET") c.agent!.track(req, "agent_battle_record_view", v.state);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" }); res.end(req.method === "HEAD" ? undefined : c.agent!.page(v)); return true;
  }
  function aimAct(id: string, b: any): { s: number; error?: string } {
      // the same rule as the picker's rivals and the night itself (Mike 11-22: "It's letting me choose cities not in the battle"):
      // every city is in unless it left, and a target must be hittable (towers, not idle)
      const x = ctxFor(), on = warSet(Infinity, x); if (!on.has(id)) { return { s: 409, error: "join the battles first" }; }
      const h = String(b.target || "").replace(/^@/, "").toLowerCase(), t = x.ms.find(m => m.handle.toLowerCase() === h);
      const tn = turnNight(), night = tn.night; if (tn.running || now() >= lockAt(night)) { return { s: 409, error: "locked" }; }
      const tf = t && t.id !== id && on.has(t.id) ? fighterOf(x, t, night - 1, !!S.opt(t.id)?.waive) : null;
      if (!t || (!b.off && (!tf || !targetable(tf))) || (b.off && t.id === id)) { return { s: 400, error: "that city isn't in tonight's battle" }; }
      if (b.off) S.unaim(night, id, t.id, !!b.all);
      else { if (S.aimsOf(night, id).length >= WAR.manualCap) { return { s: 409, error: `you've aimed all ${WAR.manualCap} shots for tonight` }; } S.aim(night, id, t.id, now()); }
      try { payOrders(x, x.byId.get(id)!, night - 1); } catch (e: any) { console.error("[points] orders", e?.message); }   // Fight: aim one shot
      return { s: 200 };
    }
  // the evening turn (LOOP.md c.10): tonight's orders, the guarded tower, strike back; refused after the lock (19:45 PT)
  function tonightAct(id: string, b: any): { s: number; error?: string } {
      const x = ctxFor(), on = warSet(Infinity, x), m = x.byId.get(id); if (!m || !on.has(id)) { return { s: 409, error: "join the battles first" }; }
      const tn = turnNight(), night = tn.night, at = now(); if (tn.running || at >= lockAt(night)) { return { s: 409, error: "locked" }; }
      const f = fighterOf(x, m, night - 1, !!S.opt(id)?.waive);
      if (b.order !== undefined) { if (!["atk", "bal", "tur"].includes(b.order)) { return { s: 400, error: "order must be atk, bal or tur" }; } S.setTurn(night, id, { ord: b.order }, at); }
      if (b.place !== undefined) {
        const pl = Number(b.place); if (!Number.isInteger(pl) || pl < -1 || pl > 2) { return { s: 400, error: "place must be -1 (whole city) or 0, 1, 2" }; }
        if (pl >= 0 && !(f && !f.beg && f.sh > 0 && pl < Math.min(3, f.towers))) { return { s: 409, error: "no shield to place yet" }; }
        S.setPlace(id, pl, at);
      }
      if (b.strike !== undefined) {
        const riv = rivalOf(id, S.shots(night - 1));
        if (b.strike) { if (!riv || !riv.canStrike || !on.has(riv.id)) { return { s: 409, error: "no rival to strike back at tonight" }; } S.setTurn(night, id, { strike: riv.id }, at); }
        else S.setTurn(night, id, { strike: null }, at);
      }
      try { payOrders(x, m, night - 1, f); } catch (e: any) { console.error("[points] orders", e?.message); }   // Fight: orders or placement
      return { s: 200 };
    }
  async function route(req: http.IncomingMessage, res: http.ServerResponse, p: string, url: URL): Promise<boolean> {
    if (p.startsWith("/email/")) return BT.route(req, res, p, url) || G.route(req, res, p, url);
    if (req.method === "GET" && p === "/v1/world/clock") {   // the hub's time and the city's clock: the page never trusts the device
      const at = now(); res.setHeader("cache-control", "no-store"); c.json(res, 200, { now: at, edge: nextEdge(at), ...clockOut(lastNight(at)) }); return true;
    }
    if (req.method === "GET" && p === "/v1/world/battle" && url.searchParams.has("night")) {   // the night of a mail's replay link
      const v = nightState(url.searchParams.get("night") || ""); res.setHeader("cache-control", v ? "public, max-age=300" : "no-store");
      if (v) c.json(res, 200, v); else c.json(res, 404, { error: "This night is not kept" }); return true; }
    if (req.method === "GET" && p === "/v1/world/battle") { const v = state(), at = now(), s = Math.max(0, Math.min(60, Math.floor((nextEdge(at) - at) / 1000)));
      res.setHeader("cache-control", s ? `public, max-age=${s}` : "no-store"); c.json(res, 200, { ...v, now: at }); return true; }
    if (p === "/u/battle" && (req.method === "GET" || req.method === "POST")) {
      const t = (url.searchParams.get("t") || "").replace(/[^\w-]/g, "");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      if (req.method === "GET") { res.end(c.page("Stop battle reports", `<form method="post" action="/u/battle?t=${t}"><p>Stop sending Caldera battle reports to this address. Your city stays in the battles; you can leave them from the World's Battle view.</p><button type="submit" style="font:600 15px/1 sans-serif;padding:12px 18px;border-radius:999px;border:0;background:#6E4FE0;color:#fff;cursor:pointer">Unsubscribe</button></form>`)); return true; }
      const row = t ? S.byToken(t) : null; if (row) { S.setReport(row.p, "off"); BT.unsub(row.p); }   // idempotent; also the RFC 8058 one-click POST
      res.end(c.page("You're unsubscribed", "<p>No more battle reports. You can turn them back on any time from the World's Battle view.</p>")); return true;
    }
    if (p === "/u/armory" && (req.method === "GET" || req.method === "POST")) {
      const t = (url.searchParams.get("t") || "").replace(/[^\w-]/g, ""), row = t ? PR.byToken(t) : null;
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      if (req.method === "GET") { res.end(c.page("Stop Armory emails", `<form method="post" action="/u/armory?t=${t}"><p>Stop the daily "Armory open" email to this address. The alert in your bell stays; you can change both in Settings.</p><button type="submit" style="font:600 15px/1 sans-serif;padding:12px 20px;border-radius:999px;border:0;background:#6E4FE0;color:#fff">Stop Armory emails</button></form>`)); return true; }
      if (row) PR.set(row.p, { mail: false });
      res.end(c.page("You're unsubscribed", "<p>No more Armory emails. The alert in your bell stays. You can turn the email back on in Settings.</p>")); return true;
    }
    if (DH && (p === "/skill.md" || p.startsWith("/agents") || p.startsWith("/v1/agent/") || p.includes("/practice/")) && await DH.route(req, res, p, url)) return true;
    if (c.agent && (p === "/v1/agent/battle" || p === "/v1/agent/battle/move")) return agentApi(req, res, p);
    const ma = c.agent && (req.method === "GET" || req.method === "HEAD") ? p.match(/^\/a\/([A-Za-z0-9-]{1,39})(?:\/(\d{4}-\d{2}-\d{2}))?(\.png)?$/) : null;
    if (ma) return agentPage(req, res, ma[1]!, ma[2], !!ma[3]);
    if (c.agent && p === "/a/share" && req.method === "POST") { c.agent.track(req, "agent_battle_record_share", ""); res.writeHead(204, { "cache-control": "no-store" }); res.end(); return true; }
    if (!p.startsWith("/v1/world/battle/")) return false;
    // the week picture (WEEKLY.md 6.3): {date} is the key of the week's last night; 404 when its 7 nights have no shots; a handle
    // that is not a member gets the public picture
    const mw = (req.method === "GET" || req.method === "HEAD") ? p.match(/^\/v1\/world\/battle\/card\/week\/(\d{4}-\d{2}-\d{2})(?:\/([A-Za-z0-9-]{1,39}))?\.png$/) : null;
    if (mw) {
      const night = Math.floor(Date.parse(mw[1] + "T00:00:00Z") / DAY);
      let who: string | null = null;
      if (mw[2]) { const h = mw[2].toLowerCase(), m = ctxFor().ms.find(mm => mm.handle.toLowerCase() === h); who = m ? m.id : null; }
      let card: { png: Buffer } | null = null;
      try { card = Number.isFinite(night) && S.hasNight(night) ? await weekCardFor(night, who) : null; } catch (e: any) { console.error("[battle] week card", e?.message); res.writeHead(500, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }); res.end("Could not draw the picture."); return true; }
      if (!card) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" }); res.end("No battle picture here."); return true; }
      res.writeHead(200, { "content-type": "image/png", "content-length": String(card.png.length), "cache-control": "public, max-age=604800" });
      res.end(req.method === "HEAD" ? undefined : card.png); return true;
    }
    // the nightly battle picture (LOOP.md a.6): public battle data only; rendered one time per night and city, then stored
    const mc = (req.method === "GET" || req.method === "HEAD") ? p.match(/^\/v1\/world\/battle\/card\/(\d{4}-\d{2}-\d{2})(?:\/([A-Za-z0-9-]{1,39})(\.story)?)?\.png$/) : null;
    if (mc) {
      const night = Math.floor(Date.parse(mc[1] + "T00:00:00Z") / DAY), miss = () => { res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" }); res.end("No battle picture here."); return true; };
      if (!Number.isFinite(night) || !S.hasNight(night)) return miss();
      let who: string | null = null;
      if (mc[2]) { const h = mc[2].toLowerCase(), m = ctxFor().ms.find(mm => mm.handle.toLowerCase() === h); if (!m) return miss(); who = m.id; }
      let card: { png: Buffer } | null = null;
      if (mc[3] && !who) return miss();
      try { card = mc[3] ? await storyFor(night, who!) : await cardFor(night, who); } catch (e: any) { console.error("[battle] card", e?.message); res.writeHead(500, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }); res.end("Could not draw the picture."); return true; }
      if (!card) return miss();
      res.writeHead(200, { "content-type": "image/png", "content-length": String(card.png.length), "cache-control": "public, max-age=604800" });
      res.end(req.method === "HEAD" ? undefined : card.png); return true;
    }
    const id = c.memberOf(req);
    if (req.method === "GET" && p === "/v1/world/battle/me") { res.setHeader("cache-control", "private, no-store"); c.json(res, 200, id ? me(id) : { h: null }); return true; }
    if (req.method !== "POST") return false;
    if (!c.sameOrigin(req)) { c.json(res, 403, { error: "cross-site request refused" }); return true; }
    if (!id) { c.json(res, 401, { error: "sign in first" }); return true; }
    let b: any = {}; try { b = await c.readBody(req); } catch { c.json(res, 400, { error: "bad body" }); return true; }
    if (p === "/v1/world/battle/opt") {
      if (typeof b.war === "boolean") S.setWar(id, b.war, now());
      if (typeof b.waive === "boolean") S.setWaive(id, b.waive);
      cache = null; c.json(res, 200, me(id)); return true;
    }
    if (p === "/v1/world/battle/agent") {   // "Let my agent fight tonight" (agentbattle.ts)
      if (!c.agent || !agentBattlesOn(AGB, id)) { c.json(res, 403, { error: "Agent battles are not open for this account yet." }); return true; }
      if (typeof b.on !== "boolean") { c.json(res, 400, { error: "on must be true or false" }); return true; }
      const place = abPlace(b.place);
      AGB.assign(id, b.on, now(), place); c.agent.track(req, "agent_battle_assign", `${b.on ? "on" : "off"}:${place}`); if (b.on) DH?.noteRef(req, id); c.json(res, 200, me(id)); return true;
    }
    if (p === "/v1/world/battle/agent/seen") {   // cal-product-agent-switch-place-v1: the switch came into view (once per member, page, day)
      if (!c.agent || !agentBattlesOn(AGB, id)) { c.json(res, 403, { error: "Agent battles are not open for this account yet." }); return true; }
      const place = abPlace(b.place);
      const first = AGB.seen(id, place, now()); if (first) c.agent.track(req, "agent_battle_switch_seen", place);
      c.json(res, 200, { ok: true, first }); return true;
    }
    if (p === "/v1/world/battle/aim" || p === "/v1/world/battle/tonight") {
      const r = p.endsWith("/aim") ? aimAct(id, b) : tonightAct(id, b); c.json(res, r.s, r.error ? { error: r.error } : me(id)); return true;
    }
    if (p === "/v1/world/battle/seen") {   // the "Last night" card was shown (one time a day, on every device)
      const d = String(b.date || ""), night = /^\d{4}-\d{2}-\d{2}$/.test(d) ? Math.floor(Date.parse(d + "T00:00:00Z") / DAY) : NaN;
      if (!Number.isFinite(night) || !S.hasNight(night)) { c.json(res, 400, { error: "no such night" }); return true; }
      S.setSeen(id, night, now()); c.json(res, 200, { ok: true }); return true;
    }
    if (p === "/v1/world/battle/order-done") {   // only Scout: Build and Fight are set by the server
      if (b.kind !== "scout") { c.json(res, 400, { error: "only the scout order" }); return true; }
      const x = ctxFor(), m = x.byId.get(id), P = c.points?.(); if (!m || !warSet(Infinity, x).has(id)) { c.json(res, 409, { error: "join the battles first" }); return true; }
      const day = lastNight(now()), o = ordersOf(x, m, day).find(y => y.kind === "scout")!;
      const paid = P ? P.awardOrder(id, day, "scout", o.text) : false; c.json(res, 200, { ok: true, paid, me: me(id) }); return true;
    }
    if (p === "/v1/world/battle/tz") { const z = cleanTz(b.tz); if (z) PR.setTz(id, z); c.json(res, 200, { ok: !!z }); return true; }
    if (p === "/v1/world/battle/notify") { PR.set(id, { open: typeof b.armoryOpen === "boolean" ? b.armoryOpen : undefined, remind: typeof b.armoryRemind === "boolean" ? b.armoryRemind : undefined }); const pr = PR.ensure(id); c.json(res, 200, { open: pr.open, remind: pr.remind }); return true; }
    if (p === "/v1/world/battle/armory") return buy(res, id, b);
    if (p === "/v1/world/battle/report-word") {
      const bid = Number(b.bid), row = Number.isInteger(bid) ? A.get(bid) : null;
      if (!row || row.state !== "fired") { c.json(res, 404, { error: "no such word" }); return true; }
      if (row.p === id) { c.json(res, 400, { error: "that's your own word" }); return true; }
      const n2 = A.report(bid, id, now()); cache = null; c.json(res, 200, { ok: true, reports: n2 }); return true;
    }
    if (p === "/v1/world/battle/report") {
      const f = String(b.freq || "") as ReportFreq; if (!["daily", "weekly", "off"].includes(f)) { c.json(res, 400, { error: "freq must be daily, weekly or off" }); return true; }
      if (f !== "off" && !c.emailOf(id)) { c.json(res, 409, { error: "confirm an email first", url: "/settings" }); return true; }
      S.setReport(id, f); if (f === "off") BT.unsub(id); c.json(res, 200, me(id)); return true;
    }
    return false;
  }
  /** Buy (armory-design A7): all or nothing; any refused word charges nothing; one result per idempotency key */
  function buy(res: http.ServerResponse, id: string, b: any): true {
    const key = typeof b.key === "string" ? id + ":" + b.key.slice(0, 64) : null, at = now();
    for (const [k, v] of idem) if (at - v.at > 600_000) idem.delete(k);
    if (key && idem.has(key)) { const v = idem.get(key)!.v; c.json(res, v.status, v.body); return true; }
    const done = (status: number, body: any) => { if (key) idem.set(key, { at, v: { status, body } }); c.json(res, status, body); return true as const; };
    const x = ctxFor(), on = warSet(Infinity, x); if (!on.has(id)) return done(409, { error: "Join the battles first." });
    const list = Array.isArray(b.bombs) ? b.bombs.slice(0, ARMORY.perNight + 1) : []; if (!list.length) return done(400, { error: "Add a bomb to start." });
    const lands = landNames(), handles = [...x.ms.map(m => m.handle), ...lands], byH = new Map(x.ms.map(m => [m.handle.toLowerCase(), m.id] as [string, string]));
    const rows: { i: number; error: string }[] = [], items: { kind: BombKind; word: string; target: string | null; named?: boolean }[] = [];
    list.forEach((it: any, i: number) => {
      const kind = String(it?.k || ""); if (!bombOf(kind)) { rows.push({ i, error: "Pick a bomb." }); return; }
      const w = checkWord(String(it?.word || "").toUpperCase(), handles); if (!w.ok) { rows.push({ i, error: w.why }); return; }
      let target: string | null = null; const th = String(it?.target || "").replace(/^@/, "").toLowerCase();
      if (th) { const tid = byH.get(th), land = tid ? null : lands.find(l => l.toLowerCase() === th);
        if (land) { rows.push({ i, error: `@${land} is not on Caldera, so their city can't be hit. Pick a member.` }); return; }
        if (!tid || tid === id || !on.has(tid)) { rows.push({ i, error: "That city isn't in the next battle. Pick another target." }); return; } target = tid; }
      items.push({ kind: kind as BombKind, word: w.word.toUpperCase(), target, named: !!(b.showName ?? b.show) && !!target });
    });
    if (rows.length) return done(422, { error: "Nothing was charged. Change the marked bomb and tap Buy again.", rows });
    const w = armoryNow(at); if (w.state === "locked") return done(409, { error: "locked" });
    const r = A.buy(id, w.night, items, at);
    if (!r.ok) { const cap = /at most/.test(r.error); return done(cap ? 409 : 402, { error: cap ? `You have ${ARMORY.perNight} bombs for tonight. That is the most per night.` : `Your balance is now ${r.balance} credits. Remove a bomb or pick a smaller one.`, balance: r.balance, cap }); }
    console.log(`[armory] ${x.handle(id)} bought ${items.length} for night ${w.night} (${items.map(i => i.kind).join(",")})`);
    // gift emails go after the reply: a slow mail service never holds up the Buy tap
    try { const rows = r.ids.map(i => A.get(i)).filter(Boolean) as any[]; G.afterBuy(id, w.night, rows).catch((e: any) => console.error("[gift] after buy", e?.message)); } catch (e: any) { console.error("[gift] after buy", e?.message); }
    return done(200, { ok: true, ids: r.ids, balance: r.balance, me: me(id) });
  }
  /** operator check: a night's stored shots run again through today's strike math (same geometry, shields and order). save:
   *  store them as the night (the same missiles, attackers, targets and times; the night's meta keeps its fighters and gets
   *  restruck = when). Nothing is sent: the report email and the feed post only go from the tick, once per night. */
  function restrikeNight(night: number, o: { save?: boolean } = {}) { try { return raw(() => restrikeRaw(night, o)); } finally { rankMemo.clear(); scoreMemo.clear(); histMemo = null; } }
  function restrikeRaw(night: number, o: { save?: boolean } = {}) {
    const x = ctxFor(), old = S.shots(night), now2 = S.night(night)?.mix ? restrike(old, firingOrder(night)) : restrike(old);
    if (o.save && old.length) { S.saveNight(night, { ...(S.night(night) || { night: dayKey(night), at: battleAt(night) }), restruck: now() }, now2.map(({ night: _n, ...s }: any) => s), now()); cache = null; dropCards(night); S.dropRanks(night); rankMemo.clear(); scoreMemo.clear(); }
    return { night: dayKey(night), n: old.length, old: old.reduce((t, s) => t + usdOf(s), 0), new: now2.reduce((t, s) => t + usdOf(s), 0),
      shots: now2.map((s, i) => ({ a: x.handle(s.a), d: x.handle(s.d), w: s.w, old: usdOf(old[i]!), new: usdOf(s), held: heldOf(s), sh: s.x?.sh || 0 })) };
  }
  /** a Frontier land left the map (claimed, removed or hidden): bombs aimed at it for the coming battle get their credits back */
  function landGone(login: string) {
    const t = "uc:" + login.toLowerCase(), w = armoryNow(now());
    for (const b of A.live(w.night)) if (b.state === "paid" && b.target && b.target.toLowerCase() === t) A.refund(b.id, "the land left the map", now());
    cache = null;
  }
  /** people who did not join are never a target (cal-product-no-hit-nonmembers-v1): a paid bomb still aimed at a "uc:" city, for
   *  any night, gives its credits back to its owner; it never moves to another city. Returns how many. */
  function landBombsBack(): number {
    let k = 0; try { for (const b of A.stale(Number.MAX_SAFE_INTEGER)) if (b.target && isUnclaimed(b.target) && A.refund(b.id, "that person is not on Caldera", now())) k++; } catch (e: any) { console.error("[armory] land bombs", e?.message); }
    if (k) { cache = null; console.log(`[armory] ${k} bombs at people who did not join: refunded`); }
    return k;
  }
  /** a member who just claimed a Frontier land is not put in the battles (frontier-design H5) */
  const leave = (id: string) => { S.setWar(id, false, now()); cache = null; };
  /** The farm recount (Mike 11-24, spec section 1d): for each stored night from `from`, the share of each fighter's budget that
   *  real work earned (the re-judged, capped count over the old count). The season score weights that night's damage by it;
   *  shots and replays stay as they were. apply = write the shares. Counts and shares only. */
  function fairRecount(from: number, apply: boolean): { night: number; id: string; x: number }[] {
    return raw(() => fairRaw(from, apply));
  }
  function fairRaw(from: number, apply: boolean): { night: number; id: string; x: number }[] {
    if (!c.growth.store) return [];
    const events = c.growth.store.events((from - 32) * DAY), ai = c.growth.store.ai(), reverted = new Set<string>(), evBy = new Map<string, GEvent[]>();
    for (const e of events) { if (e.x?.rv) reverted.add(e.x.rv.slice(0, 7)); if (!evBy.has(e.p)) evBy.set(e.p, []); evBy.get(e.p)!.push(e); }
    const out: { night: number; id: string; x: number }[] = [], last = lastNight(now());
    for (let n = from; n <= last; n++) {
      const j = S.night(n); if (!j) continue;
      for (const f of j.fighters || []) {
        if (!(Number(f.usd) > 0)) continue;
        const ev = evBy.get(f.id) || [], o = { ai: ai.get(f.id), reverted, dayOf: bdOf };
        const before = arsenal(ev.map(e => e.v === "farm" ? { ...e, v: "" } : e), n - 1, { ...o, cap: false }).raw, after = arsenal(ev, n - 1, o).raw;
        const x = before > 0 ? Math.round(Math.min(1, after / before) * 1000) / 1000 : 1;
        if (apply) S.setFair(n, f.id, x);
        if (x < 1) out.push({ night: n, id: f.id, x });
      }
    }
    if (apply) { cache = null; rankMemo.clear(); scoreMemo.clear(); S.dropRanks(); dropCards(); }   // ranks in the stored pictures may move
    return out;
  }
  /** the time from which work counts for the season in progress (the next night's season): the battle before its first night.
   *  Settings > Activity reads it (LOOP e). */
  const seasonStart = () => { const f = season(lastNight(now()) + 1, launch()).from; return f === SWITCH_NIGHT ? (SWITCH_NIGHT - 1) * DAY : f > SWITCH_NIGHT ? lockAt(f - 1) : battleAt(f - 1); };   // work of night f starts at the lock of night f-1 (bdOf)
  /** public agent battle pages for the sitemap: every agent with a night on record, its newest night (page /a/<handle>/<day>) */
  const agentPages = () => ctxFor().ms.map(m => { const n = AGB.nights(m.id).find(x => S.hasNight(x)); return n == null ? null : { id: m.id, handle: m.handle, day: dayKey(n), team: D.isTeam(m.id) }; }).filter(Boolean) as { id: string; handle: string; day: string; team: boolean }[];
  return { paperMorning, paperMail, launch, nightState, agentPages, crewOf, seasonStart, standing, orderCheck, route, tick, release, resolve, restrikeNight, fairRecount, state, worldDyn, filmNight, home, me, postSummary, sendReports, mailTest, summaryOf, newest, cardFor, og, store: S, raw: S0, armory: A, prefs: PR, armoryAlerts, gift: G, settingsHtml, landGone, landBombsBack, leave, track: BT, agentBattles: { store: AGB, recent: agentRecent, on: (id: string) => agentBattlesOn(AGB, id), counts: () => AGB.counts(turnNight().night),
    /** the switch on /settings/agents (cal-product-agent-switch-place-v1): null when agent battles are not open for this member */
    view: (id: string) => c.agent && agentBattlesOn(AGB, id) ? { on: AGB.assigned(id), names: c.agent.names(id), howto: agentHowTo(c.hub), ...doorView(id) } : null },
    /** admin battle-ai-stats <practice id | YYYY-MM-DD>: the moves with their source event kind; counts only, members as #1, #2 */
    battleAi: { store: BAI_S, stats: (bid: string) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(bid)) {   // the Pacific date of the 8 PM battle; its night key is the next UTC day (battleAt)
        const night = Math.floor(Date.parse(bid + "T12:00:00Z") / DAY) + 1, key = dayKey(night), rows = BAI_S.all("n:" + key), x = ctxFor();
        const inputs = x.ms.filter(m => AGB.assigned(m.id) && agentBattlesOn(AGB, m.id)).map((m, i) => { const mv = aiFor(x, m.id, night - 1);
          return { member: "#" + (i + 1), team: D.isTeam(m.id), movesFromWorkDay: mv.length, kinds: mv.reduce((o: any, v) => (o[v.kind] = (o[v.kind] || 0) + v.n, o), {}) }; });
        return { battle: bid + " 20:00 PT", nightKey: key, ran: S.hasNight(night), members: rows.length,
          moves: rows.reduce((t, r) => t + r.moves.length, 0), byMember: rows.map((r, i) => ({ member: "#" + (i + 1), team: D.isTeam(r.member), moves: readBack(r.moves) })), assignedNow: inputs }; }
      const p = D.practice(bid) as any; if (!p) return { error: "no such battle: give a practice id or a night as YYYY-MM-DD" };
      const mv: AiMove[] = p.moves || []; return { battle: "practice", res: p.res, team: !!p.team, moves: mv.length, fromAgentEvents: mv.filter(m => m.kind !== "orders").length, list: readBack(mv) }; },
      week: () => BAI_S.stats(now() - 7 * DAY) },
    agentDoor: { store: D, open: OP, openStats: (days?: number) => OP.stats(now(), days), stats: () => { const a = agentActs(); return { ...D.stats(now(), a.week), agentsWithAMove: a.all, newAgents14d: a.new14 }; }, ask: (id: string) => !!c.agent && agentBattlesOn(AGB, id) && !AGB.assigned(id) && !D.asked(id),
      /** "Let your agent play" (agentcard.ts): no agent move yet, not hidden by "Not now" */ card: (id: string) => !!c.agent && agentBattlesOn(AGB, id) && !D.isTeam(id) && !D.hasMove(id) && cardDue(D.cardState(id), now()) }, erase: (id: string) => { S.erase(id); AGB.erase(id); OP.erase(id); BAI_S.forget(id); D.erase(id); BT.erase(id); A.erase(id); PR.erase(id); cache = null; },
    /** operator: opt a member in; since (ms) backdates it so a seed night can include them */
    optIn: (id: string, o: { waive?: boolean; since?: number } = {}) => { S.setWar(id, true, o.since ?? now()); if (o.waive !== undefined) S.setWaive(id, o.waive); cache = null; } };
}

/** The world map's day from the Battle view's public state (cal-product-world-dynamic-v1): rows [@a, @d, weapon, f, t, lot,
 *  blocked, ...] become one row per pair of listed cities (a = the side that fired first; ha/hd = hits each side landed; shots
 *  as [seconds after 20:00 PT, 1 = a fired, -1 = d fired], flown shots only, at most 24, no weapons or words); open hits become the damage
 *  still showing per lot (0..1). Raiders, frontier lands and anyone not on the map are left out. */
export function worldDynOf(shots: any[], members: Record<string, any>, listed: Set<string>, t0: number, night: string | null, whole = 0): import("./growthhub").WorldDyn {
  const pairs = new Map<string, { a: string; d: string; ha: number; hd: number; shots: [number, 1 | -1][]; t: number }>();
  for (const r of shots) {
    const a = String(r[0]), d = String(r[1]); if (a === d || !listed.has(a) || !listed.has(d)) continue;
    const k = a < d ? a + "|" + d : d + "|" + a; let p = pairs.get(k);
    if (!p) { p = { a, d, ha: 0, hd: 0, shots: [], t: Number(r[4]) || 0 }; pairs.set(k, p); }
    const fwd = a === p.a; if (Number(r[3]) > 0 && !r[6]) { if (fwd) p.ha++; else p.hd++; }
    const sec = Math.max(0, Math.round(((Number(r[4]) || t0) - t0) / 1000)), same = p.shots.filter(x => x[0] >= sec && x[0] < sec + 600).length;
    p.shots.push([sec + same * 2, fwd ? 1 : -1]);   // a wave leaves one after the other, 2 s apart
  }
  const battles = [...pairs.values()].sort((x, y) => (y.ha + y.hd) - (x.ha + x.hd) || x.t - y.t).slice(0, 60).map(p => {
    p.shots.sort((x, y) => x[0] - y[0]); const st = p.shots.length > 24 ? p.shots.filter((_, i) => i % Math.ceil(p.shots.length / 24) === 0) : p.shots;
    return { a: p.a, d: p.d, ha: p.ha, hd: p.hd, shots: st };
  });
  const dmg: Record<string, [number, number][]> = {};
  for (const [h, m] of Object.entries(members)) {
    if (!listed.has(h)) continue; const by = new Map<number, number>();
    for (const x of (m?.hits || []) as any[]) { const lot = Number(x[0]), r = Math.round(Math.min(1, Number(x[1]) || 0) * 100) / 100; if (Number.isInteger(lot) && lot >= 0 && r > 0) by.set(lot, Math.max(by.get(lot) || 0, r)); }
    if (by.size) dmg[h] = [...by.entries()].sort((a, b) => a[0] - b[0]).slice(0, 30);
  }
  return { night: night ? { n: night, at: t0, whole: whole || t0 + 12 * 3600_000 } : null, battles, dmg, b: battles.length };
}
