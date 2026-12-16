// Battle moves from real agent work (Studio order caldera_battle_ai_v1): agent commits, reported tasks and notes, Obsidian notes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hubAt, load, DAY, H } from "./agenthub.mjs";
const A = await load("battleai.ts"), G = await load("growth.ts"), BT = await load("battle.ts");
process.env.AGENT_BATTLES = "1";
const T0 = Date.parse("2026-11-26T18:00:00Z");
async function hub() {
  const x = hubAt(Date.parse("2026-11-26T05:00:00Z"));
  const log = console.log; console.log = () => {}; try { for (const fn of x.ticks) await fn(); } finally { console.log = log; }
  x.clock.t = T0; return x;
}
const on = async (x, who) => assert.equal((await x.call("/v1/world/battle/agent", { who, body: { on: true } })).status, 200);
const act = (x, body, tok = "tok-a") => x.call("/v1/agent/activity", { tok, body });

test("agent commit trailer: a flag from Co-Authored-By lines of coding agents, nothing else", () => {
  for (const m of ["fix\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>", "x\n\nco-authored-by: Codex <codex@openai.com>", "y\n\n🤖 Generated with [Claude Code](https://claude.com)", "z\n\nCo-authored-by: Copilot <x@github.com>"])
    assert.ok(G.isAgentCommit(m), m);
  for (const m of ["fix claude bug", "Co-Authored-By: Sam <sam@x.io>", "", null, "mention: co-authored-by claude in body text\nnot a trailer"]) assert.ok(!G.isAgentCommit(m), String(m));
});

test("moves: agent commits grouped by hour (Attack), tasks (Build), notes (Defend, 5% at most); judged and other-day events left out", () => {
  const d = 100, inDay = t => Math.floor(t / DAY) === d, t = d * DAY + 10 * H;
  const ev = [
    { id: "c:1", p: "a", k: "commit", repo: "a/x", ts: t, seen: t, n: 1, v: "", x: { ag: 1 } },
    { id: "c:2", p: "a", k: "commit", repo: "a/x", ts: t + 60_000, seen: t, n: 1, v: "", x: { ag: 1 } },
    { id: "c:3", p: "a", k: "commit", repo: "a/x", ts: t + 120_000, seen: t, n: 1, v: "", x: { ag: 1 } },
    { id: "c:4", p: "a", k: "commit", repo: "a/x", ts: t, seen: t, n: 1, v: "" },                 // a person's commit: no move
    { id: "c:5", p: "a", k: "commit", repo: "a/x", ts: t, seen: t, n: 1, v: "empty", x: { ag: 1 } }, // judged out
    { id: "c:6", p: "a", k: "commit", repo: "a/x", ts: t - DAY, seen: t, n: 1, v: "", x: { ag: 1 } }, // another day
    { id: "note:a:s", p: "a", k: "note", repo: "caldera", ts: t + 2 * H, seen: t, n: 1, v: "" },
  ];
  const acts = [{ kind: "task", at: t + 3 * H, team: 0 }, { kind: "task", at: t + 4 * H, team: 1 }, ...Array.from({ length: 7 }, (_, k) => ({ kind: "note", at: t + 5 * H + k, team: 0 }))];
  const mv = A.aiMovesOf(ev, acts, inDay);
  assert.deepEqual(mv.map(m => [m.kind, m.n, m.type, m.from]), [["commit", 3, "attack", "github"], ["note", 1, "defend", "obsidian"], ["task", 1, "build", "api"], ["note", 7, "defend", "api"]]);
  assert.deepEqual(A.moveWords(mv[0]), ["3 agent commits", "Attack", "+$150k munitions"]);
  assert.deepEqual(mv.map(m => m.sh), [0, 0.01, 0, 0.04], "shield capped at 5 notes");
  assert.deepEqual(A.aiPower(mv), { usd: 50_000, sh: 0.05 }, "commits are counted in the arsenal already");
  assert.equal(A.aiMovesOf(ev, acts, inDay, { practice: true }).filter(m => m.src === "team").length, 1, "team rows count in practice only");
  assert.ok(!JSON.stringify(A.readBack(mv)).includes("a/x"), "no repo names in the read-back");
});

test("POST /v1/agent/activity: token and switch, kinds and counts only, 20 a day, then moves in a practice match and the read-back", async () => {
  const x = await hub();
  assert.equal((await x.call("/v1/agent/activity", { who: "a", body: { kind: "task" } })).status, 401, "a browser session cannot report");
  assert.equal((await act(x, { kind: "task" })).status, 409, "switch off");
  await on(x, "a");
  for (const body of [{ kind: "x" }, { kind: "task", count: 0 }, { kind: "task", count: 6 }, { kind: "task", count: 1.5 }]) assert.equal((await act(x, body)).status, 400, JSON.stringify(body));
  let r = await act(x, { kind: "task", count: 2, text: "secret task title" }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.counted, 2); assert.equal(r.body.left, 18);
  assert.ok(!JSON.stringify(x.db.prepare("SELECT * FROM agent_activity").all()).includes("secret"), "no text kept");
  r = await act(x, { kind: "note" }); assert.equal(r.body.todayMoves.length, 3);
  const before = (await x.call("/v1/agent/battle/practice", { tok: "tok-a" })); assert.equal(before.status, 200); assert.equal(before.body.movesFromAgentWork, 3);
  const st = x.hub.battleAi.stats(before.body.path.split("/").pop());
  assert.equal(st.battle, "practice"); assert.equal(st.fromAgentEvents, 3);
  assert.deepEqual(st.list.map(m => [m.side, m.src, m.kind]), [["me", "agent", "task"], ["me", "agent", "task"], ["me", "agent", "note"], ["me", "agent", "orders"], ["foe", "team", "orders"]]);
  assert.deepEqual(x.events.filter(e => e[0] === "battle_move_agent_event").map(e => e[1]), ["task:api", "task:api", "note:api"]);
  for (let k = 0; k < 3; k++) await act(x, { kind: "task", count: 5 });
  r = await act(x, { kind: "task", count: 5 }); assert.equal(r.body.counted, 2, "only the room left today");
  r = await act(x, { kind: "task" }); assert.equal(r.status, 429); x.clock.t += DAY; assert.equal((await act(x, { kind: "task" })).status, 200, "a new day");
  const pg = await x.call(before.body.path, { method: "GET", who: "a" }); assert.equal(pg.status, 200); assert.match(pg.body, /Your agent did this/); assert.match(pg.body, /Caldera team \(scripted\)/);
  assert.match(pg.body, /2 tasks done|Task done/); assert.match(pg.body, /Note published/); assert.ok(!pg.body.includes("secret"));
  const pub = await x.call(before.body.path, { method: "GET" }); assert.match(pub.body, /Their agent did this/); assert.ok(!pub.body.includes("Your agent did this"));
  assert.ok(x.events.some(e => e[0] === "battle_ai_view" && e[1] === "practice:moves"));
});

test("nightly: tasks add munitions and notes add shield to that night's fighter; moves saved with the night; team rows never count", async () => {
  const x = await hub(); await on(x, "a"); await on(x, "b"); x.hub.agentDoor.store.setTeam("b", true, T0);
  const night = BT.lastNight(T0) + 1;
  const dry0 = x.hub.resolve(night, { dry: true }), usd0 = dry0.fighters.find(f => f.id === "a").usd;
  await act(x, { kind: "task", count: 4 }); await act(x, { kind: "note", count: 2 }); await act(x, { kind: "task", count: 3 }, "tok-b");
  const dry = x.hub.resolve(night, { dry: true }), fa = dry.fighters.find(f => f.id === "a"), fb = dry.fighters.find(f => f.id === "b");
  assert.equal(fa.usd, usd0 + 200_000); assert.equal(fb.usd, dry0.fighters.find(f => f.id === "b").usd, "team rows: practice only");
  x.clock.t = BT.battleAt(night) + 60_000; const log = console.log; console.log = () => {}; try { x.hub.resolve(night); } finally { console.log = log; }
  const st = x.hub.battleAi.stats(new Date((night - 1) * DAY).toISOString().slice(0, 10));   // the Pacific date of the 8 PM battle
  assert.equal(st.nightKey, new Date(night * DAY).toISOString().slice(0, 10)); assert.equal(st.ran, true);
  assert.equal(x.hub.battleAi.stats(new Date(night * DAY).toISOString().slice(0, 10)).ran, false, "the next evening has not run");
  assert.equal(st.members, 1); assert.equal(st.moves, 5); assert.ok(!JSON.stringify(st).includes("ax"), "no handles");
  const key = new Date(night * DAY).toISOString().slice(0, 10), pg = await x.call(`/a/ax/${key}`, { method: "GET", who: "a" });
  assert.equal(pg.status, 200, "a night with agent work has a record page"); assert.match(pg.body, /Moves from agent work/); assert.match(pg.body, /Rivals tonight/);
  assert.equal((pg.body.match(/Your agent did this/g) || []).length, 5); assert.match(pg.body, /Build/); assert.match(pg.body, /\+1% shield|\+2% shield/);
  assert.equal((await x.call(`/a/cx/${key}`, { method: "GET" })).status, 404, "no agent work, no page");
});

test("the server sends POST /v1/agent/activity to the battle hub", async () => {
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("../src/server.ts", import.meta.url), "utf8"), /p === "\/v1\/agent\/activity"/);
});

test("own repo commits: no GitHub author filter, kept by author login (agent commits with another git email)", async () => {
  const { commitsUrl, byMember, isAgentCommit } = G;
  assert.ok(!commitsUrl("Rae/app", "rae", 0, 1).includes("author="), "own repo: no filter");
  assert.ok(commitsUrl("other/app", "rae", 0, 1).includes("author=rae"), "other repo: filter stays");
  const c = (login) => ({ sha: "a", author: login ? { login } : null, commit: { message: "x\n\nCo-Authored-By: Claude <noreply@anthropic.com>" } });
  assert.equal(byMember(c("RAE"), "rae/app", "rae"), true);
  assert.equal(byMember(c("someone"), "rae/app", "rae"), false, "a collaborator's commit is not the member's");
  assert.equal(byMember(c(null), "rae/app", "rae"), false, "unlinked author: not counted");
  assert.equal(byMember(c("dependabot[bot]"), "rae/app", "rae"), true, "bots pass to the judge (void)");
  assert.ok(isAgentCommit(c("rae").commit.message));
});
