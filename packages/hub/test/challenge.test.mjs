import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

// Challenge links (Studio order cal-product-challenge-link-v1, 12-09): a member challenges a GitHub login; its preview city is a
// target for that challenger only; claim before the lock = a member with the beginner dome; CHALLENGE_LIVE off = 404.
const load = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const CH = await load("challenge.ts"), B = await load("battle.ts");
const DAY = 86_400_000, N = Math.floor(Date.parse("2026-12-10T12:00:00Z") / DAY);

function ctx(o = {}) {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  const members = { m1: "alice", m2: "bob", m3: "carol" }, claimed = new Map(o.claimed || []);
  let t = o.t ?? Date.parse("2026-12-10T18:00:00Z");   // 10:00 PT
  const c = {
    q, now: () => t, live: () => o.live ?? true,
    memberOf: req => req.member || null, agentOwner: req => req.agent || null,
    handleOf: id => members[id] || null, byHandle: h => Object.keys(members).find(k => members[k] === h) || null,
    memberByLogin: l => claimed.get(l.toLowerCase()) || null, hidden: l => l === "hiddenone",
    ghRepos: async l => l === "nobody" ? null : l === "empty" ? [] : [{ commits: 120, week: 2 }, { commits: 30 }],
    sameOrigin: req => req.origin !== false, readBody: async req => req.body || {},
    json: (res, s, b) => { res.status = s; res.body = b; }, visitor: req => req.vid || null,
    tooMany: () => false, ipOf: () => "1.2.3.4",
    page: v => "PAGE:" + v.state + ":" + v.handle + ">" + v.login, card: async () => Buffer.from("png"),
    shots: () => o.shots || [], ran: () => !!o.ran,
    notFound: res => { res.status = 404; }, hub: () => "https://caldera.social",
  };
  const H = CH.challengeHub(c);
  return { H, set: x => { t = x; }, claimed, c };
}
const res = () => { const r = { status: 0, headers: {}, body: null, writeHead(s, h) { r.status = s; r.headers = h || {}; }, end(b) { if (b !== undefined) r.body = b; } }; return r; };
const call = async (h, p, req = {}) => { const r = res(); const done = await h.H.route({ method: "GET", headers: {}, ...req }, r, new URL("http://x" + p), p); return { done, ...r }; };

test("challenge: the switch off answers 404 everywhere and no create button", async () => {
  const h = ctx({ live: false });
  for (const p of ["/vs/alice/octocat", "/vs/alice/octocat/card.png", "/v1/challenges"]) assert.equal((await call(h, p, { method: p === "/v1/challenges" ? "POST" : "GET", member: "m1" })).status, 404, p);
  assert.equal(h.H.canCreate("m1"), false);
  assert.deepEqual([...h.H.forNight(N, new Set(["m1"])).challenges], []);
});

test("challenge: create caps: 3 a LA day, same pair once in 7 days, opt-out, members, hidden, own login", async () => {
  const h = ctx({ claimed: [["bob-gh", { id: "m2", created: 0 }]] });
  const ok = await h.H.create("m1", "octocat"); assert.equal(ok.ok, true); assert.match(ok.share, /^https:\/\/caldera\.social\/vs\/alice\/octocat\?ref=ch-/);
  assert.equal((await h.H.create("m1", "octocat")).ok, false, "same pair again");
  assert.equal((await h.H.create("m1", "bob-gh")).ok, false, "a claimed city (member)");
  assert.equal((await h.H.create("m1", "bob")).ok, false, "a member's handle");
  assert.equal((await h.H.create("m1", "alice")).ok, false, "own handle");
  assert.equal((await h.H.create("m1", "hiddenone")).ok, false, "hidden");
  assert.equal((await h.H.create("m1", "nobody")).status, 404);
  assert.equal((await h.H.create("m1", "empty")).ok, false, "no towers");
  assert.equal((await h.H.create("m1", "bad_name!")).ok, false);
  assert.equal((await h.H.create("m1", "two")).ok, true); assert.equal((await h.H.create("m1", "three")).ok, true);
  const cap = await h.H.create("m1", "four"); assert.equal(cap.ok, false); assert.match(cap.error, /3 challenges a day/);
  assert.equal((await h.H.create("m2", "four")).ok, true, "the cap is per member");
  h.set(Date.parse("2026-12-11T09:00:00Z")); assert.equal((await h.H.create("m1", "four")).ok, true, "a new LA day (01:00 PT)");
  assert.equal((await h.H.create("m1", "octocat")).ok, false, "still inside 7 days");
  h.set(Date.parse("2026-12-18T09:00:00Z")); assert.equal((await h.H.create("m1", "octocat")).ok, true, "after 7 days");
  // opt-out: no new challenges from anyone, and the page shows nothing more
  const o = await call(h, "/vs/alice/octocat/optout", { method: "POST" }); assert.equal(o.status, 303);
  assert.equal((await h.H.create("m3", "octocat")).ok, false);
  assert.equal((await call(h, "/vs/alice/octocat")).body, "PAGE:optout:alice>octocat");
  assert.equal((await call(h, "/vs/alice/octocat/card.png")).status, 404);
  assert.equal(h.H.counts().all.challenge_optout, 1);
});

test("challenge: create API: cookie needs same origin, a bearer agent token does not; counts", async () => {
  const h = ctx();
  assert.equal((await call(h, "/v1/challenges", { method: "POST", body: { login: "octocat" } })).status, 401);
  assert.equal((await call(h, "/v1/challenges", { method: "POST", member: "m1", origin: false, body: { login: "octocat" } })).status, 403);
  assert.equal((await call(h, "/v1/challenges", { method: "POST", agent: "m1", origin: false, body: { login: "octocat" } })).status, 200);
  const v = await call(h, "/vs/alice/octocat", { vid: "v1" }); assert.equal(v.status, 200); assert.equal(v.body, "PAGE:before:alice>octocat");
  await call(h, "/vs/alice/octocat"); // a crawler: no count
  const cl = await call(h, "/vs/alice/octocat/claim", { vid: "v1" }); assert.equal(cl.status, 302); assert.match(cl.headers.location, /^\/join\/developer\?gh=octocat&ref=ch-/);
  const n = (await call(h, "/v1/challenges/counts")).body;
  assert.equal(n.tag, "cal-product-challenge-link-v1"); assert.deepEqual(n.all, { challenge_create: 1, challenge_view: 1, challenge_claim_tap: 1 });
  assert.equal((await call(h, "/vs/alice/nosuch")).status, 404);
});

test("challenge: the night time: before 19:45 PT tonight, after it tomorrow", () => {
  const n = B.lastNight(Date.parse("2026-12-10T18:00:00Z")) + 1;
  assert.equal(CH.nightFor(Date.parse("2026-12-10T18:00:00Z")), n);
  assert.equal(CH.nightFor(Date.parse("2026-12-11T03:50:00Z")), n + 1, "19:50 PT: past the lock");
});

const ARS = usd => ({ ammo: usd / 50_000, usd, shots: B.shotsFor(usd, "rocket"), best: "rocket", cepX: 1, reach: 3 });
const F = (id, o = {}) => ({ id, h: id, towers: o.towers ?? 3, ars: ARS(o.usd ?? 3_000_000), sh: o.sh ?? 0, beg: !!o.beg, lots: "5555444400000000", side: 4, out7: 100, heads: 1, idle: 0 });

test("challenge: a preview city is a target for its challenger only, and fires nothing", async () => {
  const h = ctx(); await h.H.create("m1", "octocat");
  const night = CH.nightFor(Date.parse("2026-12-10T18:00:00Z"));
  const t = h.H.forNight(night, new Set(["m1", "m2", "m3"]));
  assert.deepEqual([...t.challenges.keys()], ["m1"]); assert.equal(t.challenges.get("m1")[0].id, "uc:octocat");
  const fighters = [F("m1"), F("m2"), F("m3")];
  const r = B.resolveNight({ night, fighters, challenges: t.challenges });
  const at = r.shots.filter(s => s.d === "uc:octocat");
  assert.ok(at.length > 0, "the challenger fires at it"); assert.ok(at.every(s => s.a === "m1"), "only the challenger");
  assert.ok(!r.shots.some(s => s.a === "uc:octocat"), "it fires nothing");
  // without the challenger in the battle there is no target
  assert.equal(h.H.forNight(night, new Set(["m2"])).challenges.size, 0);
});

test("challenge: claimed before the lock = a duel both ways, the new member under the beginner dome", async () => {
  const h = ctx(); await h.H.create("m1", "octocat");
  const night = CH.nightFor(Date.parse("2026-12-10T18:00:00Z"));
  h.claimed.set("octocat", { id: "m9", created: Date.parse("2026-12-10T20:00:00Z") });
  const t = h.H.forNight(night, new Set(["m1", "m9"]));
  assert.equal(t.challenges.size, 0); assert.deepEqual(t.duels, [["m1", "m9"], ["m9", "m1"]]);
  assert.equal(h.H.counts().all.challenge_join, 1);
  assert.equal(B.isBeginner({ joinedDays: 0, activeDays: 0 }), true, "a new member gets the dome");
  const aims = CH.withDuels(new Map([["m1", ["x"]]]), t.duels); assert.deepEqual(aims.get("m1"), ["m9", "x"]); assert.deepEqual(aims.get("m9"), ["m1"]);
  const r = B.resolveNight({ night, fighters: [F("m1"), F("m9", { beg: true, sh: 0.99 }), F("m2")], aims });
  assert.ok(r.shots.some(s => s.a === "m9" && s.d === "m1"), "the claimed city fires back");
  // claimed after the lock: nothing tonight
  h.claimed.set("octocat", { id: "m9", created: B.lockAt(night) + 60_000 });
  assert.deepEqual(h.H.forNight(night, new Set(["m1", "m9"]), false).duels, []);
});

test("challenge: after the night the page shows the result from the challenger's shots", async () => {
  const shots = [{ a: "m1", d: "uc:octocat", f: 0.4, usd: 1200 }, { a: "m1", d: "uc:octocat", f: 0, usd: 0 }, { a: "m2", d: "uc:octocat", f: 1, usd: 999 }];
  const h = ctx({ shots, ran: true }); await h.H.create("m1", "octocat");
  h.set(Date.parse("2026-12-12T12:00:00Z"));
  const v = h.H.view(h.H.find("alice", "octocat"), "alice");
  assert.equal(v.state, "after"); assert.deepEqual(v.result, { hits: 1, usd: 1200, replay: "/world?view=battle&replay=1" });
});
