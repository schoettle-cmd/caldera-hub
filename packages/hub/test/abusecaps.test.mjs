import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

// Studio order cal-product-abuse-caps-v1 (12-14): new accounts (under 7 days) open at most 10 new threads per LA day, replies free;
// at most 3 challenges per target login per LA day from all members; admin abuse-stats counts (engaged raw / without bursts).
const load = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const M = await load("messages.ts"), CH = await load("challenge.ts"), A = await load("abuse.ts");
const DAY = 86_400_000;

function msgCtx(created) {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  const people = new Map([["me", { id: "me", handle: "me", created }]]);
  for (let i = 0; i < 30; i++) people.set("p" + i, { id: "p" + i, handle: "p" + i, created: "2026-01-01T00:00:00.000Z" });
  let t = Date.parse("2026-12-10T18:00:00Z"), refused = 0;   // 10:00 PT
  const c = { q, now: () => new Date(t).toISOString(), hub: "https://x", profile: id => people.get(id), byHandle: h => people.get(h), body: () => ({}), modOf: () => null,
    areFriends: () => true, memberOf: () => null, sameOrigin: () => true, readBody: async () => ({}), json: () => {}, navify: h => h, tooMany: () => false,
    seal: s => s, unseal: s => s, onCapRefused: () => { refused++; } };
  return { m: M.messages(c), q, set: x => { t = x; }, refused: () => refused };
}
const NEW = "2026-12-05T00:00:00.000Z";   // 5 days before the test clock

test("thread cap: a new account opens 10 new threads a LA day; the 11th is refused with the plain line; replies are never capped", () => {
  const h = msgCtx(NEW);
  for (let i = 0; i < 10; i++) assert.equal(h.m.send("me", "p" + i, "hi").status, 200, "thread " + i);
  const r = h.m.send("me", "p10", "hi"); assert.equal(r.status, 429); assert.equal(r.body.state, "thread_cap");
  assert.equal(r.body.error, "You can start 10 new conversations a day while your account is new. Try again tomorrow.");
  assert.equal(h.refused(), 1);
  for (let k = 0; k < 5; k++) assert.equal(h.m.send("me", "p3", "again").status, 200, "more in an open thread");
  assert.equal(h.m.send("p11", "me", "hello").status, 200, "someone else opens a thread");
  assert.equal(h.m.send("me", "p11", "reply").status, 200, "a reply to their thread is not new");
  h.set(Date.parse("2026-12-11T07:59:00Z")); assert.equal(h.m.send("me", "p12", "hi").status, 429, "23:59 PT: same LA day");
  h.set(Date.parse("2026-12-11T08:01:00Z")); assert.equal(h.m.send("me", "p12", "hi").status, 200, "00:01 PT: a new LA day");
});

test("thread cap: the 7-day age edge, and an unknown date is not capped", () => {
  const t = Date.parse("2026-12-10T18:00:00Z");
  const young = msgCtx(new Date(t - 7 * DAY + 60_000).toISOString());
  for (let i = 0; i < 10; i++) young.m.send("me", "p" + i, "hi");
  assert.equal(young.m.send("me", "p10", "hi").status, 429, "6 days 23:59 old");
  const old = msgCtx(new Date(t - 7 * DAY - 60_000).toISOString());
  for (let i = 0; i < 12; i++) assert.equal(old.m.send("me", "p" + i, "hi").status, 200, "7 days and a minute old: " + i);
  const odd = msgCtx("not a date");
  for (let i = 0; i < 12; i++) assert.equal(odd.m.send("me", "p" + i, "hi").status, 200);
});

function chCtx() {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  const members = { m1: "alice", m2: "bob", m3: "carol", m4: "dan", m5: "eve" };
  let t = Date.parse("2026-12-10T18:00:00Z");
  const c = { q, now: () => t, live: () => true, memberOf: r => r.member || null, agentOwner: () => null, handleOf: id => members[id] || null,
    byHandle: h => Object.keys(members).find(k => members[k] === h) || null, memberByLogin: () => null, hidden: () => false,
    ghRepos: async () => [{ commits: 120, week: 2 }], sameOrigin: () => true, readBody: async () => ({}), json: () => {}, visitor: () => null,
    tooMany: () => false, ipOf: () => "x", page: () => "", card: async () => Buffer.from(""), shots: () => [], ran: () => false, notFound: () => {}, hub: () => "https://x" };
  return { H: CH.challengeHub(c), q, set: x => { t = x; } };
}

test("challenge target cap: 3 a LA day per target login from all members together; the per-member cap and pair rule stay", async () => {
  const h = chCtx();
  for (const m of ["m1", "m2", "m3"]) assert.equal((await h.H.create(m, "OctoCat")).ok, true, m);
  const r = await h.H.create("m4", "octocat"); assert.equal(r.ok, false); assert.equal(r.error, "@octocat has enough challenges today. Try tomorrow.");
  assert.equal((h.q("SELECT COUNT(*) n FROM challenge_events WHERE kind='challenge_target_cap_refused'").get()).n, 1);
  await h.H.create("m5", "octocat");
  assert.equal((h.q("SELECT COUNT(*) n FROM challenge_events WHERE kind='challenge_target_cap_refused'").get()).n, 2, "each refusal counts");
  assert.equal((await h.H.create("m4", "other")).ok, true, "other targets still open");
  h.set(Date.parse("2026-12-11T09:00:00Z")); assert.equal((await h.H.create("m4", "octocat")).ok, true, "a new LA day");
  assert.equal((await h.H.create("m1", "octocat")).ok, false, "pair rule: m1 inside 7 days");
  for (const l of ["a1", "a2", "a3"]) assert.equal((await h.H.create("m2", l)).ok, true);
  assert.match((await h.H.create("m2", "a4")).error, /3 challenges a day/, "per-member cap");
});

test("admin abuse-stats: engaged raw and without a burst sender, bursts, cap refusals (counts only)", () => {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  q("CREATE TABLE msg_messages (id TEXT PRIMARY KEY, thread TEXT, sender TEXT, body TEXT, ts TEXT, read_at TEXT)").run();
  q("CREATE TABLE challenge_events (day TEXT, kind TEXT, ch TEXT, who TEXT, x TEXT, PRIMARY KEY (day, kind, ch, who))").run();
  const now = Date.parse("2026-12-14T20:00:00Z"); let n = 0;
  const msg = (thread, sender, at) => q("INSERT INTO msg_messages VALUES (?,?,?,?,?,NULL)").run("m" + n++, thread, sender, "x", new Date(at).toISOString());
  for (let i = 0; i < 12; i++) msg("b" + i, "spam", now - 2 * DAY + i * 60_000);                 // 12 new threads in 12 minutes, 0 replies: a burst
  for (let i = 0; i < 11; i++) msg("r" + i, "busy", now - 3 * DAY + i * 60_000);                 // 11 in 11 minutes but one is answered: not a burst
  msg("r0", "friend", now - 3 * DAY + 3_600_000);
  msg("t1", "alice", now - DAY); msg("t1", "bob", now - DAY + 1000);
  msg("old", "carol", now - 10 * DAY);                                                           // the week before
  A.abuseTables(q); A.countRefusal(q, "thread_cap_refused", now - DAY); A.countRefusal(q, "thread_cap_refused", now - DAY);
  q("INSERT INTO challenge_events VALUES (?,?,?,?,NULL)").run("2026-12-13", "challenge_target_cap_refused", "c1", "m1");
  const s = A.abuseStats(q, now, 2), w = s.weeks[0];
  assert.equal(w.engaged, 5); assert.equal(w.engaged_without_bursts, 4);
  assert.equal(w.bursts, 1); assert.equal(w.burst_senders, 1);
  assert.equal(w.thread_cap_refused, 2); assert.equal(w.target_cap_refused, 1);
  assert.equal(s.weeks[1].engaged, 1); assert.equal(s.weeks[1].bursts, 0);
  assert.doesNotMatch(JSON.stringify(s), /spam|busy|alice|carol/, "no member names");
  assert.equal(A.burstsOf(Array.from({ length: 11 }, (_, i) => ({ at: i * 6 * 60_000, replied: false }))), 1, "11 threads inside one hour");
  assert.equal(A.burstsOf(Array.from({ length: 10 }, (_, i) => ({ at: i * 60_000, replied: false }))), 0, "10 is not more than 10");
  assert.equal(A.burstsOf(Array.from({ length: 11 }, (_, i) => ({ at: i * 7 * 60_000, replied: false }))), 0, "11 over 70 minutes");
});
