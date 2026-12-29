// Open practice with no account (cal_agent_net_v1, Mike 12-29): /skill.md, the match, the claim, the counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hubAt, load, DAY } from "./agenthub.mjs";
const O = await load("agentopen.ts");
process.env.AGENT_BATTLES = "1";
const T0 = Date.parse("2026-11-26T18:00:00Z");
const TAKEN = new Set(["ax", "samdoe"]);
function open() { let ip = "203.0.113.7"; const x = hubAt(T0, { open: { ipOf: () => ip, taken: n => TAKEN.has(n) } });
  return { ...x, from: v => { ip = v; }, play: (body, o = {}) => x.call("/v1/agent/practice-open", { body, ...o }), get: (p, o = {}) => x.call(p, { method: "GET", ...o }), st: () => x.hub.agentDoor.openStats(), O: x.hub.agentDoor.open }; }
const path = u => u.replace("https://hub.test", "");
const UA = { "user-agent": "python-requests/2" };

test("/skill.md: short, honest, keeps the source, counts readers and not crawlers", async () => {
  const x = open(), r = await x.get("/skill.md?src=moltbook", { headers: UA }); assert.equal(r.status, 200); assert.match(r.headers["content-type"], /text\/markdown/);
  for (const w of ["/v1/agent/practice-open", "Tell your user before you play", "13 or older to join", "Caldera team", "claim", '"src": "moltbook"']) assert.ok(r.body.includes(w), w);
  assert.ok(!/<!--|[\u200b-\u200f\u2060]/.test(r.body), "no hidden text"); assert.ok(r.body.length < 3500);
  assert.ok(!(await x.get("/skill.md?src=%22evil", { headers: UA })).body.includes("evil"), "an unknown source is not echoed");
  await x.get("/skill.md", { headers: { "user-agent": "Googlebot/2.1" } }); x.from("198.51.100.1"); await x.get("/skill.md?src=moltbook", { headers: { "user-agent": "curl/8" } }); await x.get("/skill.md?src=team", { headers: UA });
  x.from("198.51.100.2"); await x.get("/skill.md?src=team", { headers: UA }); await x.get("/skill.md", { method: "HEAD", headers: UA });
  assert.deepEqual(x.st().days[0].bySrc, { moltbook: { skill: 2 } });
});

test("a match with no account: the result at once, two links, order and place both count", async () => {
  const x = open(), r = await x.play({ name: "molty-7", order: "atk", place: 1, src: "moltbook" }); assert.equal(r.status, 200, JSON.stringify(r.body));
  const b = r.body; assert.equal(b.opponent, "Caldera team"); assert.equal(b.scripted, true); assert.equal(b.order, "atk"); assert.equal(b.place, 1); assert.ok(["WON", "HELD", "LOST", "QUIET"].includes(b.result)); assert.equal(b.matchesLeftToday, 9); assert.ok(b.shots > 0);
  const pg = await x.get(path(b.page)); assert.equal(pg.status, 200); assert.match(pg.body, /molty-7/); assert.match(pg.body, /Caldera team/); assert.match(pg.body, /name="robots" content="noindex"/); assert.equal(pg.headers["x-robots-tag"], "noindex");
  assert.ok(!pg.body.includes(b.claimCode), "the claim code is not on the public page");
  assert.equal((await x.get("/agents/m/AAAAAAAAAAA")).status, 404); assert.equal((await x.play({ name: "molty-8", order: "x" })).status, 400); assert.equal((await x.play({ name: "molty-8", place: 5 })).status, 400); assert.equal((await x.play([1])).status, 400);
  assert.equal((await x.call("/v1/agent/practice-open", { method: "GET" })).status, 405);
  const seen = {}; for (let k = 0; k < 240; k++) for (const order of ["atk", "bal", "tur"]) { const p = O.openMatch({ id: "i" + k + order, name: "n", order, place: k % 4 - 1, seed: 1e6 + k * 200_000 }); const s = seen[order] ||= { WON: 0, HELD: 0, LOST: 0, QUIET: 0, dealt: 0, took: 0 }; s[p.res]++; s.dealt += p.dealt; s.took += p.took; }
  console.log("[open practice]", JSON.stringify(seen)); for (const o of ["atk", "bal", "tur"]) assert.ok(seen[o].WON > 20 && seen[o].WON < 220, o); assert.ok(seen.atk.dealt > seen.tur.dealt && seen.atk.took > seen.tur.took);
});

test("names: no Caldera, no member, no rude word, no link, 3 to 30", async () => {
  const x = open(); for (const n of ["", "ab", "x".repeat(31), "Caldera team", "cald3ra_city", "Sam Doe", "see evil.com", "<b>hi</b>", "fuckbot", "adm1n", "@bob", 5, null]) assert.equal((await x.play({ name: n })).status, 400, String(n));
  assert.equal((await x.play({ name: "Grape Reaper" })).status, 200); assert.equal((await x.play({ name: "x".repeat(30) })).status, 200);
});

test("limits: 10 a day per address, a global cap, and an off switch; hashes and salt are gone the next day", async () => {
  const x = open(); for (let k = 0; k < 10; k++) assert.equal((await x.play({ name: "agent " + k + "x" })).status, 200); assert.equal((await x.play({ name: "agent 11" })).status, 429);
  x.from("2001:db8:1:2:3::9"); assert.equal((await x.play({ name: "agent 12" })).status, 200);
  assert.ok(!JSON.stringify(x.db.prepare("SELECT * FROM agent_open_seen").all()).includes("203.0.113"), "no address is stored"); const day = x.db.prepare("SELECT MAX(day) d FROM agent_open_salt").get().d;
  x.from("203.0.113.7"); x.clock.t += DAY; assert.equal((await x.play({ name: "agent 13" })).status, 200);
  for (const t of ["agent_open_seen", "agent_open_salt"]) assert.equal(x.db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE day<=?`).get(day).n, 0, t);
  const was = O.OPEN.perDay; const y = open(); for (let k = 0; k < 50; k++) for (let j = 0; j < 10; j++) { y.from("10.0.0." + k); if ((await y.play({ name: `n ${k} ${j}` })).status !== 200) assert.fail("early"); } y.from("10.9.9.9"); assert.equal((await y.play({ name: "too late" })).status, 429); assert.equal(was, 500);
  process.env.AGENT_OPEN = "0"; try { assert.equal((await y.play({ name: "off now" })).status, 503); } finally { delete process.env.AGENT_OPEN; }
});

test("claim: only with the private code, once; the matches move to the member; counts", async () => {
  const x = open(), one = (await x.play({ name: "molty-7", src: "moltbook" })).body, two = await x.play({ claim: one.claimCode, order: "tur", name: "other name" });
  assert.equal(two.status, 200); assert.equal(two.body.name, "molty-7"); assert.equal(two.body.claimCode, one.claimCode); assert.equal(two.body.matchesInRecord, 2); assert.equal((await x.play({ claim: "A".repeat(22) })).status, 404);
  const p = path(one.claim), out = await x.get(p); assert.match(out.body, /Sign up with GitHub/); assert.match(out.body, new RegExp("back=/agents/claim/" + one.claimCode)); assert.match(out.body, /13 or older/); assert.match(out.body, /2 practice matches/);
  assert.equal((await x.call(p, { body: {} })).status, 401); assert.match((await x.get(p, { who: "b" })).body, /Add this record to my city/);
  assert.equal((await x.call(p, { who: "b", body: {} })).status, 200); assert.equal((await x.call(p, { who: "b", body: {} })).status, 200, "a second tap is fine"); assert.equal((await x.call(p, { who: "c", body: {} })).status, 409);
  assert.match((await x.get(p, { who: "b" })).body, /record is in your city/); assert.match((await x.get(p, { who: "c" })).body, /claim link is closed/);
  const S = x.hub.agentDoor.store; assert.equal(S.practised("b"), 2); assert.equal(x.hub.me("b").agent.on, 1); assert.equal((await x.get("/a/bx/practice/" + one.page.split("/").pop())).status, 200);
  assert.ok(!(await x.get(path(one.page))).body.includes("@bx"), "the public result does not name the member"); assert.equal((await x.play({ claim: one.claimCode })).status, 409);
  assert.deepEqual(x.st().days[0].bySrc.moltbook, { matches: 2, agents: 1, claims: 1 });
  x.clock.t += 60_000; assert.equal((await x.call("/v1/agent/battle/move", { tok: "tok-b", body: { order: "atk" } })).status, 200); assert.equal(x.st().total.firstRealMoves, 1);
  x.hub.erase("b"); assert.equal(x.db.prepare("SELECT COUNT(*) n FROM agent_open_match").get().n, 0);
});

test("our own agents are in no count; one new agent per address and day; unclaimed records go after 30 days", async () => {
  const x = open(); const t = await x.play({ name: "house one", src: "team" }); assert.equal(t.status, 200); assert.deepEqual(x.st().total, {});
  await x.call(path(t.body.claim), { who: "a", body: {} }); assert.deepEqual(x.st().total, {}); assert.equal(x.hub.agentDoor.stats().practice.all, 0);
  await x.play({ name: "first one" }); await x.play({ name: "second one" }); await x.play({ name: "First-One" }); x.from("192.0.2.4"); await x.play({ name: "first one" }); await x.play({ name: "third one", src: "nowhere" });
  assert.deepEqual(x.st().days[0].bySrc, { none: { matches: 4, agents: 1 }, other: { matches: 1, agents: 1 } });
  x.clock.t += 31 * DAY; await x.play({ name: "later one" }); assert.equal(x.db.prepare("SELECT COUNT(*) n FROM agent_open WHERE by IS NULL").get().n, 1);
});
