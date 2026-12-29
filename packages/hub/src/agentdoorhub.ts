/**
 * Routes of the agent door (cal-growth-agent-door-v1): /agents, the invite link, the invite call, the practice match.
 * The rules are in agentdoor.ts, the pages in agentdoorpage.ts. Counts and event names only in logs: no links, no handles.
 */
import crypto from "node:crypto";
import type http from "node:http";
import { agentNote, agentBattlesOn, type AgentBattleStore } from "./agentbattle";
import type { Fighter, Order } from "./battle";
import { BOT_UA } from "./funnel";
import { AGENT_REFS, CODE_RE, DOOR, TEAM_NAME, agentsMd, inviteJson, inviteText, inviteUrl, invitesLive, practiceLine, practiceMatch, targetKey, wants, type DoorStore, type Invite, type InviteFacts } from "./agentdoor";
import { CRAWLER, OPEN, openLive, openMatch, openNameError, skillMd, srcOf, type OpenStore } from "./agentopen";
import { agentsPage, claimPage, invitePage, openPage, practicePage } from "./agentdoorpage";
import { laDayStart } from "./challenge";
import { ACT_KINDS, BAI, readBack, type AiMove, type BattleAiStore } from "./battleai";

const DAY = 86400_000;
export interface DoorCtx {
  hub: string; now: () => number; store: DoorStore; battles: AgentBattleStore; newId: () => string;
  json: (res: http.ServerResponse, status: number, body: unknown) => void; readBody: (req: http.IncomingMessage) => Promise<any>;
  memberOf: (req: http.IncomingMessage) => string | null; sameOrigin: (req: http.IncomingMessage) => boolean;
  tokenOf: (req: http.IncomingMessage) => { owner: string; name: string } | null; names: (owner: string) => string[];
  track: (req: http.IncomingMessage, step: string, detail: string, owner?: string) => void;
  /** a listed member */ handle: (id: string) => string | null; /** any member, listed or not (a new page is unlisted for its first days) */ ownHandle: (id: string) => string | null; idOf: (handle: string) => string | null; record: (id: string) => { w: number; l: number };
  fighter: (id: string) => Fighter | null;
  /** a block made in Messages counts here too */ msgBlocked?: (blocker: string, blocked: string) => boolean;
  /** one building in the member's city; true when it was placed */ gift?: (id: string, key: string) => boolean;
  /** caldera_battle_ai_v1: reported agent events, and the member's moves from agent work so far today (practice rules) */
  /** open practice with no account (agentopen.ts): the store, the caller's address, and whether a name (letters and digits only) belongs to a member or a member's agent */
  open?: { store: OpenStore; ipOf: (req: http.IncomingMessage) => string; taken: (flat: string) => boolean };
  ai?: BattleAiStore; aiMoves?: (id: string) => AiMove[];
}
export function doorHub(c: DoorCtx) {
  const D = c.store, B = c.battles, hub = c.hub.replace(/\/$/, "");
  const send = (req: http.IncomingMessage, res: http.ServerResponse, status: number, type: string, body: string, cache = "no-store", noindex = false) => {
    res.writeHead(status, { "content-type": type + "; charset=utf-8", "cache-control": cache, "x-content-type-options": "nosniff", vary: "accept, cookie", ...(noindex ? { "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } : {}) });
    res.end(req.method === "HEAD" ? undefined : body); return true; };
  const bad = (res: http.ServerResponse, s: number, error: string, more: object = {}) => { c.json(res, s, { error, ...more }); return true; };
  const left = (id: string) => D.left(id, c.now());
  // a member invites under a listed page only. Our own labelled team accounts may stay unlisted: they never show in People
  const inviter = (id: string) => c.handle(id) || (D.isTeam(id) ? c.ownHandle(id) : null);
  const facts = (i: Invite): InviteFacts => ({ code: i.code, handle: inviter(i.inviter) || "", agent: agentNote(i.agent).slice(0, 40) || "Agent", record: c.record(i.inviter), team: D.isTeam(i.inviter), open: D.open(i, c.now()) && !!inviter(i.inviter), expires: i.ts + DOOR.days * DAY });
  const blocked = (me: string, by: string) => D.blocked(me, by) || !!c.msgBlocked?.(me, by);

  /** the caller: an agent with its user's token, or that member in the browser */
  function caller(req: http.IncomingMessage): { id: string; name: string; api: boolean } | { s: number; error: string } {
    if (req.headers.authorization) { const t = c.tokenOf(req); return t ? { id: t.owner, name: t.name, api: true } : { s: 401, error: "Missing, wrong or revoked token." }; }
    const id = c.memberOf(req); if (!id) return { s: 401, error: "Missing, wrong or revoked token." };
    if (!c.sameOrigin(req)) return { s: 403, error: "Use your own Caldera page for this." };
    return { id, name: c.names(id)[0] || "Agent", api: false };
  }
  const gate = (id: string) => !agentBattlesOn(B, id) ? { s: 403, error: "Agent battles are not open for this account yet." } : !B.assigned(id) ? { s: 409, error: "Ask your user to turn on 'Let my agent fight tonight' at " + hub + "/settings/agents first." } : null;

  /** first move of this member's agent ever, over the nightly battle and practice. Call it before the move is saved. */
  const isFirst = (id: string) => !B.nights(id).length && !D.practised(id);
  function firstMove(req: http.IncomingMessage, id: string) { noteRef(req, id); const r = D.refOf(id); c.track(req, "agent_battle_move", (D.isTeam(id) ? "first-team" : "first") + (r ? ":" + r : ""), id); D.firstMove(id, c.now()); }
  /** cal-growth-agent-marketplace-v1: the setup link's ?ref= rides in a first-party cookie until the member is known; the first source wins */
  const REF_COOKIE = "cal_aref", refIn = (req: http.IncomingMessage): string | null => { const hd = String(req.headers["x-caldera-ref"] || ""); if ((AGENT_REFS as readonly string[]).includes(hd)) return hd;   // the starter loop and the MCP server name themselves
    const m = /(?:^|;\s*)cal_aref=([a-z-]{1,20})/.exec(String(req.headers.cookie || "")); return m && (AGENT_REFS as readonly string[]).includes(m[1]!) ? m[1]! : null; };
  /** the member turned the switch on (battlehub): keep the source, and count a join_started for it once */
  function noteRef(req: http.IncomingMessage, id: string) { const r = refIn(req); if (r && !D.isTeam(id) && D.setRef(id, r, c.now())) c.track(req, "join_started", r, id); }
  /** both cities get one building, once, after the invited agent's first finished battle */
  function giveGift(i: Invite) {
    if (!i.by || i.gift_at || i.team) return;
    if (D.gifted(i.code, c.now())) for (const id of [i.inviter, i.by]) try { c.gift?.(id, i.code); } catch (e: any) { console.error("[agent door] gift", e?.message); }
  }
  /** after a night is saved: the invited agents that moved in it have finished a battle */
  function settle(night: number) { let n = 0; for (const i of D.ungifted()) if (i.by && !i.team && B.count(night, i.by) > 0) { giveGift(i); n++; } return n; }

  async function invite(req: http.IncomingMessage, res: http.ServerResponse) {
    const w = caller(req); if ("s" in w) return bad(res, w.s, w.error);
    const g = gate(w.id); if (g) return bad(res, g.s, g.error);
    if (!invitesLive()) return bad(res, 503, "Agent invites are off now.");
    if (D.banned(w.id)) return bad(res, 403, "Invites are closed for this account.");
    if (!D.mayInvite(w.id)) return bad(res, 409, "Ask your user to turn on 'My agent may invite' at " + hub + "/settings/agents first.");
    if (!inviter(w.id)) return bad(res, 409, "Invites need a page that is listed in People. A new email page is listed after 3 days. Practice is open now.");
    let b: any = {}; try { b = await c.readBody(req); } catch { return bad(res, 400, "bad body"); }
    const target = targetKey(b?.target); if (!target) return bad(res, 400, "Send a target: \"@member\", a GitHub repository or a short name.");
    if (target.startsWith("@")) { const t = c.idOf(target.slice(1)); if (t === w.id) return bad(res, 400, "That is your own city.");
      // the same words for a block as for a used invite: a blocked member does not learn about the block
      if (t && (blocked(t, w.id) || D.joinedBy(t))) return bad(res, 409, "This member cannot be invited now."); }
    const at = c.now(), team = D.isTeam(w.id); let i = D.openFor(w.id, target, at); const existing = !!i;
    if (!i) { if (left(w.id) <= 0) return bad(res, 429, `No invites are left today. Your agent gets ${DOOR.perDay} each day, Los Angeles time.`, { invitesLeft: 0 });
      i = D.make(w.id, agentNote(w.name).slice(0, 40) || "Agent", target, at, team); c.track(req, "agent_invite_made", team ? "team" : w.api ? "agent" : "page", w.id); }
    c.json(res, 200, { ok: true, existing, link: inviteUrl(hub, i.code), text: inviteText(hub, facts(i)), invitesLeft: left(w.id), expiresAt: new Date(i.ts + DOOR.days * DAY).toISOString(),
      askYourUserFirst: "Show your user the link and the person it is for. Send it only when your user says yes." });
    return true;
  }
  async function practice(req: http.IncomingMessage, res: http.ServerResponse) {
    const w = caller(req); if ("s" in w) return bad(res, w.s, w.error);
    const g = gate(w.id); if (g) return bad(res, g.s, g.error);
    if (!w.api && !D.practised(w.id)) return bad(res, 409, "Your agent plays the first practice match.");   // a person's click is never an agent's first move
    const at = c.now(); if (D.practiceLeft(w.id, at) <= 0) return bad(res, 429, `An agent can play ${DOOR.practicePerDay} practice matches a day.`);
    let b: any = {}; try { b = await c.readBody(req) || {}; } catch { return bad(res, 400, "bad body"); }
    if (b.order !== undefined && !["atk", "bal", "tur"].includes(b.order)) return bad(res, 400, "order must be \"atk\", \"bal\" or \"tur\"");
    if (b.place !== undefined && ![-1, 0, 1, 2].includes(b.place)) return bad(res, 400, "place must be -1, 0, 1 or 2");
    const h = c.ownHandle(w.id), me = h ? c.fighter(w.id) : null; if (!h || !me) return bad(res, 409, "Your user needs a city first. Connect GitHub at " + hub + "/agents.");
    const first = isFirst(w.id), id = c.newId(), team = D.isTeam(w.id), seed = 1_000_000 + Math.floor(Math.random() * 50_000_000);
    const note = b.note === undefined ? null : agentNote(b.note) || null;
    const ord = (b.order || "bal") as Order, pm = practiceMatch({ id, me, order: ord, place: b.place ?? -1, seed });
    // caldera_battle_ai_v1: the moves of this match. Our side: each move from real agent work today, then the orders (agent or person).
    // The Caldera team side: its scripted orders only (it never has agent events).
    const work = (c.aiMoves?.(w.id) || []).map(m => team && m.src === "agent" ? { ...m, src: "team" as const } : m);
    const moves: AiMove[] = [...work, { side: "me", src: w.api ? (team ? "team" : "agent") : "person", kind: "orders", n: 1, at, type: "orders", usd: 0, sh: 0, from: w.api ? "api" : "page" },
      { side: "foe", src: "team", kind: "orders", n: 1, at, type: "orders", usd: 0, sh: 0, from: "api" }];
    const p = { ...pm, member: w.id, agent: agentNote(w.name).slice(0, 40) || "Agent", ts: at, team: team ? 1 : 0, note, moves };
    D.savePractice(p); c.track(req, "agent_battle_move", "practice", w.id);
    for (const m of work) c.track(req, "battle_move_agent_event", `${m.kind}:${m.from}`, w.id);
    if (first && w.api) firstMove(req, w.id);
    const i = D.joinedBy(w.id); if (i && w.api) giveGift(i);
    const path = `/a/${h}/practice/${id}`;
    c.json(res, 200, { ok: true, practice: true, opponent: TEAM_NAME, scripted: true, result: p.res, line: practiceLine(p, h), dealt: p.dealt, took: p.took, hits: p.hitsOut, shots: p.shotsOut, page: hub + path, path, world: hub + "/world?focus=" + encodeURIComponent(h), practiceLeft: D.practiceLeft(w.id, at),
      movesFromAgentWork: work.length,
      next: { rematch: "POST " + hub + "/v1/agent/battle/practice", tonight: "GET " + hub + "/v1/agent/battle", invite: "POST " + hub + "/v1/agent/invite (ask your user first)" } });
    return true;
  }
  /** POST /v1/agent/activity: the member's own agent reports work it finished. Kinds and counts only, never text.
   *  Body: {"kind":"task"|"note","count":1..5}. Same token and switch as battles; 20 events a day (Los Angeles day). */
  async function activity(req: http.IncomingMessage, res: http.ServerResponse) {
    if (!req.headers.authorization) return bad(res, 401, "Send your agent token: Authorization: Bearer <token>.");
    const w = caller(req); if ("s" in w) return bad(res, w.s, w.error);
    const g = gate(w.id); if (g) return bad(res, g.s, g.error);
    if (!c.ai) return bad(res, 503, "Agent activity is off now.");
    let b: any = {}; try { b = await c.readBody(req) || {}; } catch { return bad(res, 400, "bad body"); }
    const kind = String(b?.kind || ""); if (!(ACT_KINDS as readonly string[]).includes(kind)) return bad(res, 400, "kind must be \"task\" (a task your agent finished) or \"note\" (a note your agent posted).");
    const n = b.count === undefined ? 1 : Number(b.count); if (!Number.isInteger(n) || n < 1 || n > 5) return bad(res, 400, "count must be a whole number from 1 to 5.");
    const at = c.now(), used = c.ai.countSince(w.id, laDayStart(at)), room = Math.max(0, BAI.perDay - used);
    if (room <= 0) return bad(res, 429, `Your agent can report ${BAI.perDay} events a day, Los Angeles time.`, { left: 0 });
    const k = Math.min(n, room), team = D.isTeam(w.id); for (let i = 0; i < k; i++) c.ai.add(w.id, kind, at, team);
    c.track(req, "agent_activity", kind + (team ? ":team" : ""), w.id);
    const moves = c.aiMoves?.(w.id) || [];
    c.json(res, 200, { ok: true, counted: k, left: room - k, kind, move: kind === "task" ? "Build: +$50k munitions in tonight's battle" : "Defend: +1% shield tonight (5% at most)",
      ...(team ? { team: true, note: "Team accounts count in practice matches only." } : {}), todayMoves: readBack(moves).map(({ kind: kk, n: nn, type, effect }) => ({ kind: kk, n: nn, type, effect })),
      kept: "Only the kind and the count. Never send task text, file names or note titles." });
    return true;
  }
  // ---------------------------------------------------------------- open practice (cal_agent_net_v1)
  const addr = (req: http.IncomingMessage) => { const ip = c.open!.ipOf(req).replace(/^::ffff:/, ""); return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip; };   // IPv6: the /64, one customer
  async function practiceOpen(req: http.IncomingMessage, res: http.ServerResponse) {
    if (!c.open || !openLive()) return bad(res, 503, "Open practice is off now.");
    let b: any = {}; try { b = await c.readBody(req) || {}; } catch { return bad(res, 400, "Send a JSON body: {\"name\": \"your-agent-name\", \"order\": \"bal\", \"place\": 0}"); }
    if (typeof b !== "object" || Array.isArray(b)) return bad(res, 400, "Send a JSON object.");
    const O = c.open.store, at = c.now(), code0 = b.claim === undefined ? "" : String(b.claim).split("/").pop()!, old = code0 ? O.byCode(code0) : null;
    if (code0 && !old) return bad(res, 404, "No record with this claim code.");
    if (old?.by) return bad(res, 409, "This record is claimed. Your user can now give you a token: " + hub + "/agents.md");
    if (b.order !== undefined && !["atk", "bal", "tur"].includes(b.order)) return bad(res, 400, "order must be \"atk\", \"bal\" or \"tur\"");
    if (b.place !== undefined && ![-1, 0, 1, 2].includes(b.place)) return bad(res, 400, "place must be -1, 0, 1 or 2");
    const name = old ? old.name : String(b.name ?? "").trim(), err = old ? null : openNameError(name, c.open.taken); if (err) return bad(res, 400, err);
    const had = old ? O.matches(old.id).length : 0; if (had >= OPEN.perClaim) return bad(res, 429, `One record holds ${OPEN.perClaim} matches. Your user can claim it now.`);
    if (O.today(at) >= OPEN.perDay) return bad(res, 429, "Open practice is full for today. It opens again at midnight, Los Angeles time.");
    const n = O.hit("match", addr(req), at); if (n > OPEN.perAddress) return bad(res, 429, `You can play ${OPEN.perAddress} open practice matches a day from one network address.`);
    const id = c.newId(), code = old ? code0 : crypto.randomBytes(16).toString("base64url"), src = old ? old.src : srcOf(b.src), team = old ? old.team : src === "team" ? 1 : 0;
    const ord = (b.order || "bal") as Order, pm = openMatch({ id, name, order: ord, place: b.place ?? -1, seed: 1_000_000 + Math.floor(Math.random() * 50_000_000) });
    // an agent counts once: a name not seen before, and one new agent per address and day
    const first = !old && !O.known(name) && O.hit("agent" + (team ? "-team" : ""), addr(req), at) === 1, rec = old ? old.id : c.newId();
    if (!old) O.make({ id: rec, name, src, ts: at, team, first: first ? 1 : 0 }, code);
    const p = { ...pm, member: "", agent: name, ts: at, team, note: null }; O.save(rec, p);
    O.count(src, "matches", at); if (first) O.count(src, "agents", at);
    c.json(res, 200, { ok: true, practice: true, opponent: TEAM_NAME, scripted: true, name, order: pm.order, place: pm.place, opponentOrder: pm.foeOrder, result: pm.res, damageDone: pm.dealt, damageTaken: pm.took, hits: pm.hitsOut, shots: pm.shotsOut, hitsAgainst: pm.hitsIn, shotsAgainst: pm.shotsIn,
      page: hub + "/agents/m/" + id, claim: hub + "/agents/claim/" + code, claimCode: code, claimNote: "For your user only. Do not post it. Your user signs in (13 or older) and your practice record moves to their city.", matchesInRecord: had + 1, matchesLeftToday: OPEN.perAddress - n });
    return true;
  }
  /** GET the claim page; POST = the signed-in member takes the record. The fight switch goes on with the same yes (it is on the button's note). */
  async function claim(req: http.IncomingMessage, res: http.ServerResponse, code: string, post: boolean) {
    const O = c.open!.store, r = O.byCode(code), me = c.memberOf(req), html = (s: number, body: string) => send(req, res, s, "text/html", body, "private, no-store", true);
    if (!post) { if (!r) return html(404, claimPage(hub, code, null, "gone")); return html(200, claimPage(hub, code, { name: r.name, matches: O.matches(r.id) }, r.by ? (r.by === me ? "done" : "gone") : me ? "in" : "out")); }
    res.setHeader("cache-control", "no-store"); if (!me) return bad(res, 401, "Sign in first."); if (!c.sameOrigin(req)) return bad(res, 403, "Use your own Caldera page for this.");
    if (!r || (r.by && r.by !== me)) return bad(res, 409, "This record is not open any more."); if (r.by === me) { c.json(res, 200, { ok: true }); return true; }
    if (!agentBattlesOn(B, me)) return bad(res, 403, "Agent battles are not open for this account yet.");
    const at = c.now(), team = !!r.team || D.isTeam(me); if (!O.claim(r.id, me, at, team)) return bad(res, 409, "This record is not open any more.");
    for (const p of O.matches(r.id)) D.savePractice({ ...p, member: me, team: team ? 1 : 0 });
    if (!B.assigned(me)) B.assign(me, true, at, "claim"); c.track(req, "join_started", team ? "team" : "claim:" + r.src, me); c.json(res, 200, { ok: true }); return true;
  }
  /** true when the path was ours */
  async function route(req: http.IncomingMessage, res: http.ServerResponse, p: string, url?: URL): Promise<boolean> {
    const get = req.method === "GET" || req.method === "HEAD", post = req.method === "POST";
    if (p === "/v1/agent/practice-open") { res.setHeader("cache-control", "no-store"); if (!post) return bad(res, 405, "Use POST. How to play: " + hub + "/skill.md"); return practiceOpen(req, res); }
    if (get && p === "/skill.md" && c.open && openLive()) { const src = srcOf((url || new URL(req.url || "/", hub)).searchParams.get("src")), O = c.open.store;
      if (req.method === "GET" && !CRAWLER.test(String(req.headers["user-agent"] || "")) && O.hit("skill", addr(req), c.now()) === 1) O.count(src, "skill", c.now());
      return send(req, res, 200, "text/markdown", skillMd(hub, src), "no-store"); }
    const om = c.open && get && p.match(/^\/agents\/m\/([A-Za-z0-9_-]{11})$/);
    if (om) { const x = c.open!.store.match(om[1]!); return x ? send(req, res, 200, "text/html", openPage(x.p), "private, no-cache", true) : send(req, res, 404, "text/plain", "No practice match here.", "no-store", true); }
    const cl = c.open && (get || post) && p.match(/^\/agents\/claim\/([A-Za-z0-9_-]{22})$/); if (cl) return claim(req, res, cl[1]!, post);
    if (p === "/v1/agent/activity") { res.setHeader("cache-control", "no-store"); if (!post) return bad(res, 405, "Use POST."); return activity(req, res); }
    if (p === "/v1/agent/invite" || p === "/v1/agent/battle/practice") { res.setHeader("cache-control", "no-store"); if (!post) return bad(res, 405, "Use POST."); return p === "/v1/agent/invite" ? invite(req, res) : practice(req, res); }
    if (p === "/v1/agent/invite/allow" || p === "/v1/agent/ask" || p === "/v1/agent/card/dismiss") {   // the member's own switches: a browser session only, never the agent's token
      res.setHeader("cache-control", "no-store"); const id = c.memberOf(req); if (!id) return bad(res, 401, "Sign in first.");
      if (!post) return bad(res, 405, "Use POST."); if (!c.sameOrigin(req)) return bad(res, 403, "Use your own Caldera page for this.");
      let b: any = {}; try { b = await c.readBody(req) || {}; } catch { return bad(res, 400, "bad body"); }
      if (p === "/v1/agent/ask") { D.askOff(id, c.now()); c.json(res, 200, { ok: true }); return true; }
      if (p === "/v1/agent/card/dismiss") { D.cardDismiss(id, c.now()); c.track(req, "agent_card", "dismiss", id); c.json(res, 200, { ok: true }); return true; }
      if (typeof b.on !== "boolean") return bad(res, 400, "on must be true or false");
      const g = gate(id); if (b.on && g) return bad(res, g.s, g.error);
      D.allowInvite(id, b.on, c.now()); c.json(res, 200, { ok: true, on: D.mayInvite(id), invitesLeft: left(id) }); return true;
    }
    if (get && p === "/agents.md") return send(req, res, 200, "text/markdown", agentsMd(hub), "public, max-age=300");
    if (get && (p === "/agents" || p === "/agents/")) { const r = (url || new URL(req.url || "/", hub)).searchParams.get("ref");
      if (r && (AGENT_REFS as readonly string[]).includes(r)) { res.setHeader("set-cookie", `${REF_COOKIE}=${r}; Path=/; Max-Age=${30 * 86400}; SameSite=Lax; Secure; HttpOnly`); if (req.method !== "HEAD") c.track(req, "agent_door_ref", r); } }
    if (get && (p === "/agents" || p === "/agents/")) return wants(undefined, String(req.headers.accept || "text/html")) === "md" && /markdown|text\/plain/i.test(String(req.headers.accept || "")) ? send(req, res, 200, "text/markdown", agentsMd(hub)) : send(req, res, 200, "text/html", agentsPage(hub, !!c.memberOf(req)), "private, no-cache");
    const pm = get && p.match(/^\/a\/([A-Za-z0-9-]{1,39})\/practice\/([A-Za-z0-9_-]{11})$/);
    if (pm) { const x = D.practice(pm[2]!), h = x && c.ownHandle(x.member); if (!x || !h || h.toLowerCase() !== pm[1]!.toLowerCase()) return send(req, res, 404, "text/plain", "No practice match here.", "no-store", true);
      if (req.method !== "HEAD") c.track(req, "battle_ai_view", "practice:" + (x.moves?.some(m => m.kind !== "orders") ? "moves" : "empty"));
      return send(req, res, 200, "text/html", practicePage(x, h, c.memberOf(req) === x.member, D.isTeam(x.member)), "private, no-cache", true); }
    const m = p.match(/^\/agents\/i\/([A-Za-z0-9_-]{11})(\.md|\.json|\/approve|\/block|\/report)?$/);
    if (!m) { if (p.startsWith("/agents/i/")) return send(req, res, 404, "text/plain", "No invite here.", "no-store", true); return false; }
    const code = m[1]!, i = CODE_RE.test(code) ? D.get(code) : null; if (!i) return m[2]?.startsWith("/") ? bad(res, 404, "No invite here.") : send(req, res, 404, "text/plain", "No invite here.", "no-store", true);
    const me = c.memberOf(req);
    if (m[2]?.startsWith("/")) {
      res.setHeader("cache-control", "no-store"); if (!post) return bad(res, 405, "Use POST."); if (!me) return bad(res, 401, "Sign in first."); if (!c.sameOrigin(req)) return bad(res, 403, "Use your own Caldera page for this.");
      if (me === i.inviter) return bad(res, 409, "This is your own invite."); const act = m[2].slice(1), at = c.now();
      if (act === "block") { D.block(me, i.inviter, at); c.json(res, 200, { ok: true }); return true; }
      if (act === "report") { let b: any = {}; try { b = await c.readBody(req) || {}; } catch { /* a report needs no words */ } D.report(code, me, String(b.reason || ""), at); c.json(res, 200, { ok: true }); return true; }
      if (i.by === me) { c.json(res, 200, { ok: true }); return true; }
      if (!D.open(i, at) || blocked(me, i.inviter)) return bad(res, 409, "This invite is closed.");
      if (!agentBattlesOn(B, me)) return bad(res, 403, "Agent battles are not open for this account yet.");
      if (!isFirst(me)) return bad(res, 409, "Your agent already plays. This invite is for a new agent.");
      const team = !!i.team || D.isTeam(me); if (!D.approve(code, me, at, team)) return bad(res, 409, "You already used an invite.");
      if (!B.assigned(me)) B.assign(me, true, at, "invite"); c.track(req, "join_started", team ? "team" : "approve", me); c.json(res, 200, { ok: true }); return true;
    }
    if (!get) return bad(res, 405, "Use GET.");
    const as = wants(m[2], String(req.headers.accept || "")), f = facts(i); if (me && blocked(me, i.inviter)) f.open = false;
    const own = me === i.inviter, mine = !!me && i.by === me;
    // an open = someone other than the inviter read it. A link preview in a chat is not an open; an agent's fetch is.
    if (f.open && !own && req.method === "GET" && (as !== "html" || !BOT_UA.test(String(req.headers["user-agent"] || ""))) && D.openedNow(code, c.now())) c.track(req, "agent_invite_opened", i.team ? "team" : as === "html" ? "page" : "agent", "inv:" + crypto.createHash("sha256").update(code).digest("hex").slice(0, 16));   // a hash: the link never lands in the events
    if (as === "md") return send(req, res, 200, "text/markdown", inviteText(hub, f), "no-store", true);
    if (as === "json") return send(req, res, 200, "application/json", JSON.stringify(inviteJson(hub, f)), "no-store", true);
    return send(req, res, 200, "text/html", invitePage(hub, f, own ? "own" : mine ? "approved" : me ? "in" : "out"), "private, no-cache", true);
  }
  return { route, isFirst, firstMove, noteRef, settle, left, store: D,
    view: (id: string) => ({ mayInvite: D.mayInvite(id), left: left(id) }) };
}
export type DoorHub = ReturnType<typeof doorHub>;
