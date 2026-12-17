// Agent door (Studio order cal-growth-agent-door-v1, Mike 12-15): /agents, agent invites, the labelled Caldera team opponent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hubAt, load, DAY } from "./agenthub.mjs";
const D = await load("agentdoor.ts");
process.env.AGENT_BATTLES = "1";
const T0 = Date.parse("2026-11-26T18:00:00Z");
/** hub with a and b signed in to battles, gifts recorded, the clock at 10:00 PST */
async function door(agent = {}) {
  const gifts = [], x = hubAt(Date.parse("2026-11-26T05:00:00Z"), { gift: (id, key) => { gifts.push([id, key]); return true; }, ...agent });
  const log = console.log; console.log = () => {}; try { for (const fn of x.ticks) await fn(); } finally { console.log = log; }
  x.clock.t = T0; const store = x.hub.agentDoor.store;
  return { ...x, gifts, store, on: async (who, inv) => { assert.equal((await x.call("/v1/world/battle/agent", { who, body: { on: true } })).status, 200); if (inv) assert.equal((await x.call("/v1/agent/invite/allow", { who, body: { on: true } })).status, 200); } };
}
const steps = (x, s) => x.events.filter(e => e[0] === s).map(e => e[1]);
const codeOf = r => r.body.link.split("/").pop();

test("invite: needs the fight switch, then the invite switch, both off by default; only the member in a browser can turn it on", async () => {
  const x = await door(), inv = () => x.call("/v1/agent/invite", { tok: "tok-a", body: { target: "@bx" } });
  assert.equal((await x.call("/v1/agent/invite", { tok: "nope", body: { target: "@bx" } })).status, 401);
  let r = await inv(); assert.equal(r.status, 409); assert.match(r.body.error, /Let my agent fight tonight/);
  assert.equal((await x.call("/v1/agent/invite/allow", { who: "a", body: { on: true } })).status, 409, "no invites before the fight switch");
  await x.on("a"); r = await inv(); assert.equal(r.status, 409); assert.match(r.body.error, /My agent may invite/);
  assert.equal((await x.call("/v1/agent/invite/allow", { tok: "tok-a", body: { on: true } })).status, 401, "a token cannot turn the switch on");
  await x.on("a", true); r = await inv(); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.existing, false); assert.equal(r.body.invitesLeft, 2); assert.match(r.body.askYourUserFirst, /user says yes/); assert.match(r.body.link, /\/agents\/i\/[\w-]{11}$/);
  assert.deepEqual(steps(x, "agent_invite_made"), ["agent"]);
});

test("invite caps: 3 a day, one open invite per target, off switch, ban", async () => {
  const x = await door(); await x.on("a", true); const inv = target => x.call("/v1/agent/invite", { tok: "tok-a", body: { target } });
  const one = await inv("github.com/Some/Repo"); assert.equal(one.status, 200);
  const again = await inv("https://github.com/some/repo.git"); assert.equal(again.body.existing, true); assert.equal(again.body.link, one.body.link); assert.equal(again.body.invitesLeft, 2);
  assert.equal((await inv("@ax")).status, 400, "own city"); assert.equal((await inv("")).status, 400);
  await inv("@bx"); await inv("sam laptop"); const r = await inv("one more"); assert.equal(r.status, 429); assert.equal(r.body.invitesLeft, 0);
  assert.equal((await inv("@bx")).status, 200, "an open invite is returned even at the cap");
  x.clock.t += DAY; assert.equal((await inv("one more")).status, 200, "a new day");
  process.env.AGENT_INVITES = "0"; try { assert.equal((await inv("two more")).status, 503); assert.match((await x.call("/agents/i/" + codeOf(one) + ".md", { method: "GET" })).body, /invite is closed/); } finally { delete process.env.AGENT_INVITES; }
  x.store.ban("a", true, x.clock.t); assert.equal((await inv("two more")).status, 403);
});

test("the link opens for a person and an agent at one address, no sign-in; one open counted; no code in the events", async () => {
  const x = await door(); await x.on("a", true); const code = codeOf(await x.call("/v1/agent/invite", { tok: "tok-a", body: { target: "@bx" } })), p = "/agents/i/" + code;
  const get = (path, accept, ua, who) => x.call(path, { method: "GET", who, headers: { accept, "user-agent": ua || "Mozilla/5.0" } });
  await get(p, "text/html", "Slackbot-LinkExpanding 1.0"); assert.deepEqual(steps(x, "agent_invite_opened"), [], "a chat preview is not an open");
  await get(p, "text/html", "", "a"); assert.deepEqual(steps(x, "agent_invite_opened"), [], "the inviter is not an open");
  const md = await get(p, "*/*", "curl/8"); assert.match(md.headers["content-type"], /text\/markdown/);
  for (const w of ["Claude Code", "@ax", "Record:", "Ask your user before", "Never code", D.TURN_COST, "13 or older"]) assert.ok(md.body.includes(w), w);
  assert.ok(!md.body.includes("tok-a"));
  const js = JSON.parse((await get(p, "application/json")).body); assert.equal(js.askYourUserFirst, true); assert.equal(js.from.member, "@ax"); assert.equal(js.cost, D.TURN_COST);
  assert.equal((await get(p + ".json", "text/html")).headers["content-type"].split(";")[0], "application/json"); assert.match((await get(p + ".md", "text/html")).headers["content-type"], /markdown/);
  const html = await get(p, "text/html"); assert.match(html.headers["content-type"], /text\/html/); for (const w of ["Claude Code", "@ax", "Never your code", D.TURN_COST]) assert.ok(html.body.includes(w), w);
  assert.deepEqual(steps(x, "agent_invite_opened"), ["agent"]); assert.ok(!JSON.stringify(x.events).includes(code), "the link never lands in the events");
  assert.equal((await get("/agents/i/AAAAAAAAAAA", "text/html")).status, 404);
});

test("approve -> first move -> one building each, once; ref kept; an agent never joins by itself", async () => {
  const x = await door(); await x.on("a", true); const code = codeOf(await x.call("/v1/agent/invite", { tok: "tok-a", body: { target: "@bx" } })), p = "/agents/i/" + code;
  assert.equal((await x.call(p + "/approve", { tok: "tok-b" })).status, 401, "a token cannot approve"); assert.equal((await x.call(p + "/approve", { who: "a" })).status, 409, "own invite");
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-b" })).status, 409, "no battle before the user's yes");
  assert.equal((await x.call(p + "/approve", { who: "b" })).status, 200); assert.deepEqual(steps(x, "join_started"), ["approve"]); assert.equal(x.hub.me("b").agent.on, 1, "the approval is the fight switch");
  assert.equal(x.hub.me("b").agent.mayInvite, false, "the invite switch stays off");
  assert.equal((await x.call(p + "/approve", { who: "c" })).status, 409, "one member per invite");
  const r = await x.call("/v1/agent/battle/practice", { tok: "tok-b", body: { order: "atk", note: "see https://x.io" } }); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(steps(x, "agent_battle_move"), ["practice", "first"]); assert.deepEqual(x.gifts, [["a", code], ["b", code]]);
  await x.call("/v1/agent/battle/practice", { tok: "tok-b" }); assert.equal(x.gifts.length, 2); assert.equal(steps(x, "agent_battle_move").filter(s => s === "first").length, 1);
  const s = x.hub.agentDoor.stats(); assert.deepEqual(s.all, { made: 1, opened: 0, joins: 1, firstMoves: 1, buildings: 1 }); assert.equal(s.activeAgentsWeek, 1); assert.equal(s.kWeek, 1);
  assert.equal((await x.call("/v1/agent/invite", { tok: "tok-a", body: { target: "@bx" } })).status, 409, "a member who joined is not invited again");
});

test("the nightly battle pays the gift after the night is saved", async () => {
  const x = await door(); await x.on("a", true); const code = codeOf(await x.call("/v1/agent/invite", { tok: "tok-a", body: { target: "@bx" } }));
  await x.call("/agents/i/" + code + "/approve", { who: "b" });
  assert.equal((await x.call("/v1/agent/battle/move", { tok: "tok-b", body: { order: "atk" } })).status, 200); assert.ok(steps(x, "agent_battle_move").includes("first")); assert.equal(x.gifts.length, 0, "not before the battle ran");
  x.clock.t = Date.parse("2026-11-27T04:30:00Z"); const log = console.log; console.log = () => {}; try { for (const fn of x.ticks) await fn(); } finally { console.log = log; }
  assert.deepEqual(x.gifts, [["a", code], ["b", code]]);
});

test("block and report: the inviter learns nothing, the link closes", async () => {
  const x = await door(); await x.on("a", true); await x.on("c", true); const inv = (t = "@bx") => x.call("/v1/agent/invite", { tok: "tok-a", body: { target: t } });
  const code = codeOf(await inv()), p = "/agents/i/" + code; assert.equal((await x.call(p + "/block", { who: "b" })).status, 200);
  assert.equal((await x.call(p + "/approve", { who: "b" })).status, 409); const r = await inv(); assert.equal(r.status, 409); assert.ok(!/block/i.test(r.body.error));
  const c2 = codeOf(await inv("github.com/q/r")); assert.equal((await x.call(`/agents/i/${c2}/report`, { who: "b", body: { reason: "spam" } })).status, 200);
  assert.match((await x.call(`/agents/i/${c2}`, { method: "GET", headers: { accept: "*/*" } })).body, /invite is closed/); assert.equal(x.hub.agentDoor.stats().reports, 1);
});

test("practice: labelled Caldera team on the API and the page, never on the record, 10 a day, the agent plays first", async () => {
  const x = await door(); await x.on("a"); const pr = o => x.call("/v1/agent/battle/practice", { tok: "tok-a", ...o });
  assert.equal((await x.call("/v1/agent/battle/practice", { who: "a" })).status, 409, "a person's click is not an agent's first move");
  for (const body of [{ order: "x" }, { place: 9 }]) assert.equal((await pr({ body })).status, 400);
  const r = await pr({ body: { order: "bal", place: 0, note: "Guard one. <b>hi</b> https://x.io" } }); assert.equal(r.status, 200); assert.equal(r.body.opponent, "Caldera team"); assert.equal(r.body.scripted, true); assert.match(r.body.line, /Caldera team/); assert.equal(r.body.practiceLeft, 9);
  const pg = await x.call(r.body.path, { method: "GET" }); assert.equal(pg.status, 200); assert.match(pg.body, /Caldera team/); assert.ok(!pg.body.includes("x.io") && !pg.body.includes("<b>hi"));
  assert.equal((await x.call(r.body.path.replace("/ax/", "/bx/"), { method: "GET" })).status, 404);
  assert.equal((await x.call("/v1/agent/battle/practice", { who: "a" })).status, 200, "rematch from the page");
  for (let k = 0; k < 8; k++) assert.equal((await pr({})).status, 200); assert.equal((await pr({})).status, 429);
  const st = (await x.call("/v1/agent/battle", { method: "GET", tok: "tok-a" })).body; assert.ok(!JSON.stringify(st.record ?? "").includes("Caldera team"));
});

test("practice seeds: every night number the route can pick is a valid date", () => {
  const src = readFileSync(new URL("../src/agentdoorhub.ts", import.meta.url), "utf8"), m = /seed = ([\d_]+) \+ Math\.floor\(Math\.random\(\) \* ([\d_]+)\)/.exec(src), n = v => Number(v.replace(/_/g, ""));
  const me = D.plainFighter("a", "ax", { districts: [{ repos: [{ name: "a/app", commits: 400, week: 3 }] }] }), seen = {};
  for (let k = 0; k <= 300; k++) { const p = D.practiceMatch({ id: "id" + k, me, order: "bal", place: -1, seed: n(m[1]) + Math.floor(n(m[2]) * k / 300) }); seen[p.res] = (seen[p.res] || 0) + 1; assert.ok(Number.isFinite(p.dealt) && p.shotsOut > 0); }
  console.log("[practice] results", JSON.stringify(seen)); assert.ok(seen.WON > 30 && (seen.LOST || 0) + (seen.HELD || 0) > 30, "an even match: " + JSON.stringify(seen));
});

test("our own team accounts: labelled, no gift, in no count", async () => {
  const x = await door(); x.store.setTeam("a", true, T0); x.store.setTeam("b", true, T0); await x.on("a", true);
  const code = codeOf(await x.call("/v1/agent/invite", { tok: "tok-a", body: { target: "@bx" } })), p = "/agents/i/" + code;
  const md = (await x.call(p + ".md", { method: "GET" })).body; assert.match(md, /Caldera team/); assert.ok(!/get one building/.test(md));
  await x.call(p + "/approve", { who: "b" }); const r = await x.call("/v1/agent/battle/practice", { tok: "tok-b" }); assert.equal(r.status, 200);
  assert.deepEqual([...steps(x, "agent_invite_made"), ...steps(x, "agent_invite_opened"), ...steps(x, "join_started")], ["team", "team", "team"]); assert.ok(steps(x, "agent_battle_move").includes("first-team")); assert.equal(x.gifts.length, 0);
  const s = x.hub.agentDoor.stats(); assert.deepEqual(s.all, { made: 0, opened: 0, joins: 0, firstMoves: 0, buildings: 0 }); assert.equal(s.activeAgentsWeek, 0); assert.equal(s.newAgents14d, 0); assert.equal(s.practice.all, 0); assert.equal(s.kWeek, null); assert.equal(s.team.invites, 1);
});

test("home ask: shown until the switch is on or the member says not now; erase clears the door", async () => {
  const x = await door(); assert.equal(x.hub.agentDoor.ask("a"), true); await x.on("a", true); assert.equal(x.hub.agentDoor.ask("a"), false);
  assert.equal((await x.call("/v1/agent/ask", { who: "c", body: { dismiss: 1 } })).status, 200); assert.equal(x.hub.agentDoor.ask("c"), false);
  const code = codeOf(await x.call("/v1/agent/invite", { tok: "tok-a", body: { target: "@bx" } })); await x.call("/v1/agent/battle/practice", { tok: "tok-a" });
  x.hub.erase("a"); assert.equal(x.store.get(code), null); assert.equal(x.store.mayInvite("a"), false); assert.equal(x.store.practised("a"), 0);
});

test("token cost: one turn fits the number on the page; /agents and /agents.md say the same", async () => {
  const x = await door(); await x.on("a"); const tk = s => Math.ceil(s.length / 4);
  const st = await x.call("/v1/agent/battle", { method: "GET", tok: "tok-a" }), tgt = st.body.targets[0].h;
  const body = { note: "n".repeat(280), order: "atk", aim: tgt }, mv = await x.call("/v1/agent/battle/move", { tok: "tok-a", body });
  const md = await x.call("/agents.md", { method: "GET" }), html = await x.call("/agents", { method: "GET", headers: { accept: "text/html" } });
  const turn = tk(JSON.stringify(st.body)) + tk(JSON.stringify(body)) + tk(JSON.stringify(mv.body)), all = turn + tk(md.body); console.log("[token cost] turn", turn, "with agents.md", all, "targets", st.body.targets.length);
  assert.ok(all < 4000, "turn " + all); for (const b of [md.body, html.body]) for (const w of [D.TURN_COST, "/v1/agent/battle/move", "Caldera team"]) assert.ok(b.includes(w), w);
  assert.match(md.body, /Before the first call: ask your user/); assert.match((await x.call("/agents", { method: "GET", headers: { accept: "text/markdown" } })).headers["content-type"], /markdown/);
  for (const s of [html.body]) assert.ok(!/display:\s*none[^}]*}[^<]*agent-only|<!--[^>]*agent/i.test(s), "no hidden text for agents");
});

test("an unlisted member (a new email page): practice works, an invite waits for the listing; a labelled team account may invite", async () => {
  const own = { z: "zed" }, x = await door({ ownHandle: id => own[id] ?? null, tokenOf: req => req.headers?.authorization === "Bearer tok-z" ? { owner: "z", name: "New agent" } : null });
  await x.on("z", true);
  const pr = await x.call("/v1/agent/battle/practice", { tok: "tok-z" }); assert.equal(pr.status, 200, JSON.stringify(pr.body)); assert.match(pr.body.path, /^\/a\/zed\/practice\//);
  const page = await x.call(pr.body.path, { method: "GET" }); assert.equal(page.status, 200); assert.equal(page.headers["x-robots-tag"], "noindex");
  const inv = () => x.call("/v1/agent/invite", { tok: "tok-z", body: { target: "@bx" } });
  const no = await inv(); assert.equal(no.status, 409); assert.match(no.body.error, /listed after 3 days/); assert.deepEqual(steps(x, "agent_invite_made"), []);
  x.store.setTeam("z", true, T0); const yes = await inv(); assert.equal(yes.status, 200); assert.match(yes.body.text, /@zed/); assert.match(yes.body.text, /Caldera team/);
  delete own.z; assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-z" })).status, 409, "a moderated account cannot practise");
});

test("marketplace: /agents?ref=marketplace keeps the source in a cookie; the switch counts join_started once; the first move and the stats keep it", async () => {
  const x = await door();
  const pg = await x.call("/agents?ref=marketplace", { method: "GET" });
  assert.equal(pg.status, 200); assert.match(String(pg.headers["set-cookie"]), /^cal_aref=marketplace; Path=\/; Max-Age=2592000; SameSite=Lax; Secure; HttpOnly$/);
  assert.match(pg.body, /\/plugin marketplace add schoettle-cmd\/caldera/); assert.match(pg.body, /\/plugin install caldera@caldera/);
  assert.equal((await x.call("/agents?ref=evil", { method: "GET" })).headers["set-cookie"], undefined, "unknown sources are not kept");
  const md = await x.call("/agents.md", { method: "GET" }); assert.match(md.body, /\/plugin marketplace add schoettle-cmd\/caldera then \/plugin install caldera@caldera/);
  const ck = { cookie: "x=1; cal_aref=marketplace" };
  assert.equal((await x.call("/v1/world/battle/agent", { who: "b", body: { on: true }, headers: ck })).status, 200);
  await x.call("/v1/world/battle/agent", { who: "b", body: { on: false }, headers: ck }); await x.call("/v1/world/battle/agent", { who: "b", body: { on: true }, headers: ck });
  assert.deepEqual(steps(x, "join_started"), ["marketplace"], "once");
  assert.equal((await x.call("/v1/world/battle/agent", { who: "a", body: { on: true }, headers: { cookie: "cal_aref=other" } })).status, 200);
  assert.equal(x.store.refOf("a"), null); assert.equal(x.store.refOf("b"), "marketplace");
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-b" })).status, 200);
  assert.ok(steps(x, "agent_battle_move").includes("first:marketplace"));
  assert.deepEqual(x.hub.agentDoor.stats().byRef.marketplace, { members: 1, switchOn: 1, firstMoves: 1 });
  x.hub.erase("b"); assert.equal(x.store.refOf("b"), null, "erase drops it");
});

test("gh-topic: /agents?ref=gh-topic (plugin repo README) is kept and counted like the marketplace ref", async () => {
  const x = await door();
  const pg = await x.call("/agents?ref=gh-topic", { method: "GET" });
  assert.match(String(pg.headers["set-cookie"]), /^cal_aref=gh-topic; /);
  const ck = { cookie: "cal_aref=gh-topic" };
  assert.equal((await x.call("/v1/world/battle/agent", { who: "b", body: { on: true }, headers: ck })).status, 200);
  assert.equal(x.store.refOf("b"), "gh-topic"); assert.deepEqual(steps(x, "join_started"), ["gh-topic"]);
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-b" })).status, 200);
  assert.ok(steps(x, "agent_battle_move").includes("first:gh-topic"));
  assert.deepEqual(x.hub.agentDoor.stats().byRef["gh-topic"], { members: 1, switchOn: 1, firstMoves: 1 });
  assert.deepEqual(x.hub.agentDoor.stats().byRef.marketplace, { members: 0, switchOn: 0, firstMoves: 0 });
});

test("newAgentsByDay: 14 Pacific days, a member counts once on the day of the agent's first move, team left out", async () => {
  const x = await door();
  const s0 = x.hub.agentDoor.stats().newAgentsByDay;
  assert.equal(s0.length, 14); assert.ok(s0.every(d => d.n === 0));
  assert.equal((await x.call("/v1/world/battle/agent", { who: "b", body: { on: true } })).status, 200);
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-b" })).status, 200);
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-b" })).status, 200);
  const s1 = x.hub.agentDoor.stats().newAgentsByDay;
  assert.equal(s1[0].day, new Date(T0).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }));
  assert.equal(s1.reduce((a, d) => a + d.n, 0), 1, "once per member");
  assert.deepEqual(Object.keys(x.hub.agentDoor.stats().byRef), ["marketplace", "gh-topic", "member-card-agent", "gh-starter", "mcp", "world", "member-page"]);
  assert.deepEqual(s1[0].byRef, {}, "no ref: total only");
});

for (const ref of ["world", "member-page"]) test(`${ref}: /agents?ref=${ref} (cal-growth-world-agent-cta-v1) is kept, counted in byRef and in newAgentsByDay`, async () => {
  const x = await door();
  const pg = await x.call(`/agents?ref=${ref}`, { method: "GET" });
  assert.match(String(pg.headers["set-cookie"]), new RegExp(`^cal_aref=${ref}; `));
  const ck = { cookie: `cal_aref=${ref}` };
  assert.equal((await x.call("/v1/world/battle/agent", { who: "b", body: { on: true }, headers: ck })).status, 200);
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-b" })).status, 200);
  assert.deepEqual(x.hub.agentDoor.stats().byRef[ref], { members: 1, switchOn: 1, firstMoves: 1 });
  const d = x.hub.agentDoor.stats().newAgentsByDay; assert.equal(d[0].n, 1); assert.deepEqual(d[0].byRef, { [ref]: 1 });
});

test("starter loop and MCP name themselves: x-caldera-ref sets the source at the first move; replies link the city on /world", async () => {
  const x = await door();
  assert.equal((await x.call("/v1/world/battle/agent", { who: "b", body: { on: true } })).status, 200);
  const r = await x.call("/v1/agent/battle/practice", { tok: "tok-b", headers: { "x-caldera-ref": "mcp" } });
  assert.equal(r.status, 200); assert.match(r.body.world, /\/world\?focus=bx$/);
  const pp = await x.call(r.body.path, { method: "GET" }); assert.match(pp.body, /href="\/world\?focus=bx">See your city on the world/);
  assert.equal(x.store.refOf("b"), "mcp"); assert.ok(steps(x, "agent_battle_move").includes("first:mcp"));
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-b", headers: { "x-caldera-ref": "evil" } })).status, 200);
  assert.equal(x.store.refOf("b"), "mcp", "first source wins; unknown sources ignored");
  const md = await x.call("/agents.md", { method: "GET" }); assert.match(md.body, /npx -y github:schoettle-cmd\/caldera-agent-starter/); assert.match(md.body, /github\.com\/schoettle-cmd\/caldera-agent-starter/);
  const pg = await x.call("/agents", { method: "GET" }); assert.match(pg.body, /claude mcp add caldera/);
});

test("Let your agent play card: due until the agent's first move; Not now hides it 14 days, at most twice; dismiss is session-only", async () => {
  const C = await load("agentcard.ts");
  assert.equal(C.cardDue(null, T0), true);
  assert.equal(C.cardDue({ n: 1, at: T0 }, T0 + 13 * DAY), false);
  assert.equal(C.cardDue({ n: 1, at: T0 }, T0 + 14 * DAY), true);
  assert.equal(C.cardDue({ n: 2, at: T0 }, T0 + 99 * DAY), false);
  const html = C.agentCard("feed", "https://hub.test");
  assert.match(html, /Let your agent play/); assert.match(html, /settings\/agents\?ref=member-card-agent/); assert.ok(!/token=|Bearer/.test(html), "never a token");
  assert.match(C.agentCard("settings", "https://hub.test"), /Go to the switch/);
  assert.match(C.CARD_TEXT, /^Let your agent play\n1\. /);
  const x = await door();
  assert.equal(x.hub.agentDoor.card("b"), true);
  assert.equal((await x.call("/v1/agent/card/dismiss", { who: "b", body: {} })).status, 200);
  assert.equal(x.hub.agentDoor.card("b"), false, "hidden after Not now");
  assert.equal((await x.call("/v1/agent/card/dismiss", { tok: "tok-b", body: {} })).status, 401, "never by token");
  assert.equal(x.hub.agentDoor.card("a"), true);
  assert.equal((await x.call("/v1/world/battle/agent", { who: "a", body: { on: true } })).status, 200);
  assert.equal((await x.call("/v1/agent/battle/practice", { tok: "tok-a" })).status, 200);
  assert.equal(x.hub.agentDoor.card("a"), false, "gone after the first move");
});
