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
    json: (res, s, b) => { res.status = s; res.body = b; }, visitor: req => req.vid || null, signal: req => req.vid || null,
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
/** the signal the /vs page's own script sends */
const seen = (h, vid, req = {}) => call(h, "/vs/alice/octocat/seen", { method: "POST", vid, ...req });

test("challenge: the switch off answers 404 everywhere and no create button", async () => {
  const h = ctx({ live: false });
  for (const p of ["/vs/alice/octocat", "/vs/alice/octocat/card.png", "/v1/challenges"]) assert.equal((await call(h, p, { method: p === "/v1/challenges" ? "POST" : "GET", member: "m1" })).status, 404, p);
  assert.equal(h.H.canCreate("m1"), false);
  assert.deepEqual([...h.H.forNight(N, new Set(["m1"])).challenges], []);
});

test("challenge: create caps: 3 a LA day, same pair once in 7 days, opt-out, members, hidden, own login", async () => {
  const h = ctx({ claimed: [["bob-gh", { id: "m2", created: 0 }]] });
  const ok = await h.H.create("m1", "octocat"); assert.equal(ok.ok, true); assert.match(ok.share, /^https:\/\/caldera\.social\/vs\/alice\/octocat$/);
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
  const v = await call(h, "/vs/alice/octocat", { vid: "v1" }); assert.equal(v.status, 200); await seen(h, "v1"); assert.equal(v.body, "PAGE:before:alice>octocat");
  await call(h, "/vs/alice/octocat"); // a crawler: no count
  const cl = await call(h, "/vs/alice/octocat/claim", { vid: "v1" }); assert.equal(cl.status, 302); assert.match(cl.headers.location, /^\/join\/developer\?gh=octocat&ref=ch-/);
  const n = (await call(h, "/v1/challenges/counts")).body;
  assert.equal(n.tag, "cal-product-challenge-link-v1"); assert.deepEqual(n.all, { challenge_create: 1, challenge_view: 1, challenge_claim_tap: 1, challenge_claim_tap_raw: 1 });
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
  assert.equal(v.state, "after"); assert.deepEqual(v.result, { hits: 1, misses: 1, blocked: 0, fired: 2, usd: 1200, replay: "/world?view=battle&replay=1" });
});

// ---- cal-product-challenge-hits-v1 (12-12): hits from real shots only, the no-hits state, "left today", events
test("challenge hits: only the challenger's stored shots at this city count; blocked shots apart", async () => {
  const shots = [{ a: "m1", d: "uc:octocat", f: 0.5, usd: 300 }, { a: "m1", d: "uc:octocat", f: 0.2, usd: 100 }, { a: "m1", d: "uc:octocat", f: 0, usd: 0, blocked: 1 },
    { a: "m1", d: "uc:other", f: 1, usd: 5000 }, { a: "m2", d: "uc:octocat", f: 1, usd: 5000 }];
  const h = ctx({ shots, ran: true }); await h.H.create("m1", "octocat"); h.set(Date.parse("2026-12-12T12:00:00Z"));
  const v = h.H.view(h.H.find("alice", "octocat"), "alice");
  assert.deepEqual({ ...v.result, replay: 0 }, { hits: 2, misses: 0, blocked: 1, fired: 3, usd: 400, replay: 0 });
});

test("challenge hits: no stored shots = 0 hits, 0 fired; a night that did not run stays before, no result", async () => {
  const h = ctx({ shots: [], ran: true }); await h.H.create("m1", "octocat"); h.set(Date.parse("2026-12-12T12:00:00Z"));
  const v = h.H.view(h.H.find("alice", "octocat"), "alice");
  assert.equal(v.state, "after"); assert.equal(v.result.hits, 0); assert.equal(v.result.fired, 0);
  const h2 = ctx({ shots: [{ a: "m1", d: "uc:octocat", f: 1, usd: 9 }], ran: false }); await h2.H.create("m1", "octocat"); h2.set(Date.parse("2026-12-12T12:00:00Z"));
  const v2 = h2.H.view(h2.H.find("alice", "octocat"), "alice");
  assert.equal(v2.state, "before"); assert.equal(v2.result, null);
});

test("challenge hits: left today counts down, resets at midnight Los Angeles time; GET /v1/challenges", async () => {
  const h = ctx(); // 2026-12-10 10:00 PT
  assert.equal(h.H.leftToday("m1"), 3);
  assert.equal((await h.H.create("m1", "one")).left, 2);
  assert.equal((await h.H.create("m1", "two")).left, 1);
  const g = await call(h, "/v1/challenges", { method: "GET", member: "m1" });
  assert.equal(g.status, 200); assert.equal(g.body.left, 1); assert.equal(g.body.per_day, 3);
  assert.equal(g.body.resets_at, Date.parse("2026-12-11T08:00:00Z"), "next midnight PT");
  assert.equal((await h.H.create("m1", "three")).left, 0);
  const cap = await h.H.create("m1", "four"); assert.equal(cap.ok, false); assert.equal(cap.left, 0);
  assert.equal((await call(h, "/v1/challenges", { method: "GET" })).status, 401);
  h.set(Date.parse("2026-12-11T07:59:00Z")); assert.equal(h.H.leftToday("m1"), 0, "23:59 PT: same day");
  h.set(Date.parse("2026-12-11T08:00:00Z")); assert.equal(h.H.leftToday("m1"), 3, "00:00 PT: new day");
  assert.equal(h.H.leftToday("m2"), 3, "per member");
});

test("challenge hits: events carry left_today and hits_shown; counts report them; switch off GET is 404", async () => {
  const h = ctx({ shots: [{ a: "m1", d: "uc:octocat", f: 0.5, usd: 10 }], ran: true });
  await h.H.create("m1", "octocat");
  await seen(h, "v1");              // before the battle: hits_shown 0
  h.set(Date.parse("2026-12-12T12:00:00Z"));
  await seen(h, "v2");              // after: hits_shown 1
  const n = (await call(h, "/v1/challenges/counts")).body;
  assert.equal(n.hits_tag, "cal-product-challenge-hits-v1"); assert.equal(n.hits.views_hits_shown, 1); assert.equal(n.all.challenge_view, 2);
  assert.deepEqual(n.left_after_create, { 2: 1 });
  const off = ctx({ live: false });
  assert.equal((await call(off, "/v1/challenges", { method: "GET", member: "m1" })).status, 404);
  assert.equal((await call(off, "/vs/alice/octocat", { vid: "v1" })).status, 404);
});

test("challenge hits page: marks only from the result; plain no-hits and before lines; button count", async () => {
  const P = await load("challengepage.ts");
  const base = { id: "x", handle: "alice", login: "octocat", night: N, battleAt: 0, lockAt: 0, now: 1, claimed: false, towers: 5, challengerTowers: 4,
    url: "/vs/alice/octocat", card: "/vs/alice/octocat/card.png", claimUrl: "/vs/alice/octocat/claim", optoutUrl: "/vs/alice/octocat/optout" };
  const res = (o) => ({ hits: 0, misses: 0, blocked: 0, fired: 0, usd: 0, replay: "/world", ...o });
  const marks = html => (html.match(/class="vs-hit"/g) || []).length, blks = html => (html.match(/class="vs-blk"/g) || []).length;
  // before: no marks, the plain line, claim button unchanged
  const b = P.challengePage({ ...base, state: "before", result: null, battleAt: 10_000 });
  assert.equal(marks(b), 0); assert.match(b, /No hits yet\. The battle is at 20:00 PT\./); assert.match(b, /Claim your city to defend/);
  // after with hits: one mark per hit
  const a = P.challengePage({ ...base, state: "after", result: res({ hits: 4, misses: 2, fired: 6, usd: 50 }) });
  assert.equal(marks(a), 4); assert.match(a, /Hit 4 times · 2 missed/); assert.match(a, /Claim your city for tomorrow/);
  // more than 12: 12 marks, the true number in words
  const m = P.challengePage({ ...base, state: "after", result: res({ hits: 31, misses: 5, fired: 36 }) });
  assert.equal(marks(m), 12); assert.match(m, /Hit 31 times · 5 missed/); assert.match(m, /The city shows 12 marks/);
  // no hits, fired
  const z = P.challengePage({ ...base, state: "after", result: res({ misses: 3, fired: 3 }) });
  assert.equal(marks(z), 0); assert.match(z, /@alice fired 3 missiles\. None landed\./); assert.match(z, /No hits · 3 missed/);
  // no hits, nothing fired
  const n = P.challengePage({ ...base, state: "after", result: res({}) });
  assert.equal(marks(n), 0); assert.match(n, /@alice did not fire at this city\./); assert.match(n, /No missiles fired at it/);
  // claimed: blocked marks on the dome
  const c = P.challengePage({ ...base, claimed: true, state: "after", result: res({ hits: 2, misses: 1, blocked: 3, fired: 6 }) });
  assert.equal(marks(c), 2); assert.equal(blks(c), 3); assert.match(c, /Hit 2 times · 1 missed · 3 blocked/);
  // the button
  assert.match(P.challengeButton("octocat", 2), /2 of 3 left today/);
  const off = P.challengeButton("octocat", 0); assert.match(off, /data-vs-go disabled/); assert.match(off, /No challenges left today\. You get 3 more tomorrow\./);
  assert.doesNotMatch(P.challengeButton("octocat"), /vs-left pre/);
});

// ---- cal-product-challenge-live-v1 (12-27): clean views come from the page's script, claims are clean after a view, the button is counted
test("challenge counts: a load without the script is no view; a claim is clean only after a counted view; raw stays", async () => {
  const h = ctx(); await h.H.create("m1", "octocat");
  const all = async () => (await call(h, "/v1/challenges/counts")).body.all;
  await call(h, "/vs/alice/octocat", { vid: "robot" }); await call(h, "/vs/alice/octocat/claim", { vid: "robot" });
  assert.deepEqual(await all(), { challenge_create: 1, challenge_claim_tap_raw: 1 });
  assert.equal((await call(h, "/vs/alice/octocat/seen", { vid: "robot" })).status, 404, "GET is no signal");
  assert.equal((await seen(h, "robot", { origin: false })).status, 403, "another site cannot send it");
  await seen(h, null); await seen(h, "own", { member: "m1" });   // a crawler's agent; the challenger on their own link
  assert.equal((await all()).challenge_view, undefined);
  assert.equal((await seen(h, "v1")).status, 204); await seen(h, "v1"); await call(h, "/vs/alice/octocat/claim", { vid: "v1" });
  assert.deepEqual(await all(), { challenge_create: 1, challenge_view: 1, challenge_claim_tap: 1, challenge_claim_tap_raw: 2 });
  await call(h, "/vs/alice/octocat/optout", { method: "POST" }); assert.equal((await seen(h, "v2")).status, 404, "nothing after an opt-out");
});

test("challenge counts: the button is counted once per member, place and LA day; last7 counts people", async () => {
  const h = ctx(), hit = (member, place, o = {}) => call(h, "/v1/challenges/seen", { method: "POST", member, body: { place }, ...o });
  assert.equal((await hit(null, "gh")).status, 401); assert.equal((await hit("m1", "gh", { origin: false })).status, 403); assert.equal((await hit("m1", "x")).status, 400);
  await hit("m1", "gh"); await hit("m1", "gh"); await hit("m1", "battle"); await hit("m2", "gh");
  let n = (await call(h, "/v1/challenges/counts")).body; assert.equal(n.all.challenge_button_seen, 3);
  h.set(Date.parse("2026-12-11T08:30:00Z")); await hit("m1", "gh");   // 00:30 PT: the next day
  await h.H.create("m1", "one"); await h.H.create("m1", "two");
  n = (await call(h, "/v1/challenges/counts")).body; assert.equal(n.all.challenge_button_seen, 4); assert.equal(n.days["2026-12-11"].challenge_button_seen, 1);
  assert.deepEqual(n.last7, { since: "2026-12-05", made: 2, makers: 1, button_seen: { gh: 2, battle: 1, home: 0, members: 2 } });
  const off = ctx({ live: false }); assert.equal((await call(off, "/v1/challenges/seen", { method: "POST", member: "m1", body: { place: "gh" } })).status, 404);
});

test("challenge counts: visitor hashes are re-keyed after 14 days, member rows stay; a deleted member leaves nothing", async () => {
  const h = ctx(); await h.H.create("m1", "octocat"); await seen(h, "v1"); await call(h, "/vs/alice/octocat/claim", { vid: "v1" });
  const S = h.H.store, who = () => h.c.q("SELECT kind, who FROM challenge_events ORDER BY kind").all().map(r => r.kind + ":" + r.who);
  S.prune(Date.parse("2026-12-20T18:00:00Z")); assert.ok(who().includes("challenge_view:v1"), "10 days: kept");
  S.prune(Date.parse("2026-12-30T18:00:00Z"));
  assert.ok(!who().some(x => x.endsWith(":v1"))); assert.ok(who().includes("challenge_create:m1")); assert.equal((await call(h, "/v1/challenges/counts")).body.all.challenge_view, 1);
  h.H.erase("m1"); assert.deepEqual(who(), []); assert.equal(h.H.find("alice", "octocat"), null);
});

test("challenge place (cal-product-challenge-place-v1): a link stores where it was made; home is its own place", async () => {
  const h = ctx(), mk = (login, place, o = {}) => call(h, "/v1/challenges", { method: "POST", member: "m1", body: { login, place }, ...o });
  await mk("one", "home"); await mk("two", "battle"); await mk("three", "nowhere"); await mk("one", "gh", { member: "m2" }); await mk("two", undefined, { member: undefined, agent: "m3" });
  assert.equal((await call(h, "/v1/challenges/seen", { method: "POST", member: "m1", body: { place: "home" } })).status, 200);
  const n = (await call(h, "/v1/challenges/counts")).body;
  assert.deepEqual(n.made_by_place, { gh: 1, battle: 1, home: 1, other: 2 }); assert.deepEqual(n.last7.button_seen, { gh: 0, battle: 0, home: 1, members: 1 }); assert.equal(n.last7.made, 5);
});

test("challenge night words: tonight on the battle's LA day, tomorrow night before it; the card and preview use the date", async () => {
  const P = await load("challengepage.ts"), at = Date.parse("2026-12-29T04:00:00Z");   // Dec 28, 20:00 PT
  const v = now => ({ id: "x", handle: "alice", login: "octocat", night: N, battleAt: at, lockAt: at - 900_000, now, state: "before", claimed: false, towers: 5, challengerTowers: 4, result: null,
    url: "/vs/alice/octocat", card: "/vs/alice/octocat/card.png", claimUrl: "/vs/alice/octocat/claim", optoutUrl: "/vs/alice/octocat/optout" });
  const eve = v(Date.parse("2026-12-28T07:16:00Z")), day = v(Date.parse("2026-12-28T18:00:00Z"));   // Dec 27, 23:16 PT; Dec 28, 10:00 PT
  for (const claimed of [false, true]) {
    const a = P.challengePage({ ...eve, claimed }), c = P.challengeCardSvg({ ...eve, claimed });
    assert.doesNotMatch(a.replace(/<(script|style)>[\s\S]*?<\/\1>/g, ""), /tonight/i); assert.match(a, /tomorrow night/i); assert.match(a, /<title>@alice challenged @octocat\. Dec 28, 20:00 PT\./);
    assert.doesNotMatch(c, /tonight/i); assert.match(c, /DEC 28, 20:00 PT/);
    assert.doesNotMatch(P.challengePage({ ...day, claimed }), /tomorrow night/i); assert.match(P.challengeCardSvg({ ...day, claimed }), /TONIGHT 20:00 PT/);
  }
  const h = ctx(); assert.equal((await h.H.create("m1", "one")).when, "tonight"); h.set(Date.parse("2026-12-11T03:50:00Z")); assert.equal((await h.H.create("m1", "two")).when, "tomorrow night");
});
