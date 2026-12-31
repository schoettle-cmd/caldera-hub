// The agent crews: one aim for a city with none, and a panel whose sentences agree with the stored nights.
import test from "node:test"; import assert from "node:assert/strict";
import { streetHubAt, fillDays, priorNight, B, H, N } from "./streethub.mjs"; import { load } from "./agenthub.mjs";
const K = await load("crew.ts");
const shot = (a, d, w = "rocket", f = .01, x = {}) => ({ a, d, w, f, lot: 0, t: 1, aim: 0, blocked: 0, k: 0, x: { fi: 0, ...x } });
const rows = s => s.db.prepare("SELECT a, d, w, f, t FROM battle_shots WHERE night=? ORDER BY rowid").all(N).map(r => ({ ...r }));
const crews = s => s.db.prepare("SELECT profile, kind, rival, n, w FROM battle_crew WHERE night=? ORDER BY profile").all(N).map(r => ({ ...r }));
/** five cities with a settled night N-1; the clock stands in the build day before night N */
async function withCity(f, { off = false } = {}) {
  if (off) process.env.CALDERA_CREWS = "0";
  const s = await streetHubAt(B.battleAt(N) - 6 * H, { who: ["rae", "sam", "pat", "kim"] });
  try { fillDays(s); priorNight(s); s.clock.t = B.battleAt(N) - 6 * H; await f(s); } finally { delete process.env.CALDERA_CREWS; await s.close(); }
}
const planOf = (s, w) => s.h.admin.battle.crewOf(s.ids[w].id);
const view = async (s, w = "rae", v = "") => (await s.api("@" + w, v)).crew.views;

test("the scout's rule: most launches, then damage, then the older id; a city that may not be answered is passed over", () => {
  const last = [shot("b", "me"), shot("b", "me"), shot("c", "me", "shell", .5), shot("c", "me", "rocket"), shot("e", "me"), shot(B.RAIDERS, "me"), shot("uc:x", "me"), shot("b", "e"), shot("uc:x", "me"), shot("uc:x", "me")];
  assert.equal(K.scoutRival("me", last, () => true).rival, "c"); assert.equal(K.scoutRival("me", last, r => r !== "c").rival, "b");
  assert.deepEqual(K.scoutRival("me", last, r => r === "b"), { kind: "aim", rival: "b", reason: "answer_hit", n: 2, w: "rocket" });
  assert.equal(K.scoutRival("me", [shot("z", "me"), shot("a", "me")], () => true).rival, "a"); assert.equal(K.scoutRival("me", last, () => false), null); assert.equal(K.scoutRival("e", [], () => true), null);
});
test("a member's aim and strike back win over the crew's aim", () => {
  const plans = new Map([["a", { kind: "aim", rival: "x" }], ["b", { kind: "aim", rival: "x" }], ["c", { kind: "aim", rival: "x" }], ["d", { kind: "own", rival: null }]]), aims = new Map([["a", ["y"]]]);
  const out = K.withCrews(aims, new Map([["b", "z"]]), plans, () => true);
  assert.deepEqual([...out], [["a", ["y"]], ["c", ["x"]]]); assert.deepEqual([...aims], [["a", ["y"]]]); assert.equal(K.withCrews(aims, new Map(), plans, () => false).size, 1);
});
const DATES = { night: "Dec 30", last: "Dec 29", shown: "Dec 29" }, AIM = { kind: "aim", rival: "r", reason: "answer_hit", n: 2, w: "rocket" };
/** the panel for one state, with no hub: me = this city, r = the rival "rival-city12" (12 characters) */
const panel = (o = {}, last = {}) => K.crewViews({ me: "me", handle: "rae", film: "build", off: false, phase: "day", plan: AIM, ready: true, last: { plan: AIM, shots: [], ...last }, before: [], quiet: false, dates: DATES, name: id => id === "r" ? "rival-city12" : null, ...o }).views;
test("texts keep their lengths and carry no person words", () => {
  const long = "a-very-long-handle-of-thirty-nine-chars", base = { me: "me", handle: long, film: "build", off: false, phase: "day", plan: { kind: "aim", rival: "r", reason: "answer_hit", n: 12, w: "cruise" }, ready: true, last: null, before: [], quiet: false, dates: DATES, name: () => long }, all = [];
  for (const phase of ["day", "lock", "night", "morning"]) for (const plan of [base.plan, null, undefined, { kind: "own", rival: null }]) for (const off of [false, true]) for (const quiet of [false, true]) for (const shots of [[], [shot("me", "r", "rocket", .2, { sh: .1 }), shot("r", "me", "rocket", .0002, { sh: .5 })], [shot("me", "r", "rocket", .0002, { sh: .5 })]]) for (const film of ["build", "battle"])
    all.push(...K.crewViews({ ...base, film, phase, plan, off, quiet, last: { plan, shots } }).views);
  for (const v of all) { assert.ok(v.l.length <= 64 + 40, v.l); assert.ok(v.w.length <= 190, v.w); for (const r of v.rows) assert.ok(r.length <= 34, r); assert.doesNotMatch(v.l + v.w + v.rows, /\b(he|she|his|her|undefined|NaN|null)\b/); }
  assert.ok(all.some(v => v.st === "good") && all.some(v => v.st === "bad") && all.some(v => v.st === "noshot"));
});

test("fix M1: a mixed night is counted in shots; rockets only when every one is a rocket", () => {
  const held = w => Array.from({ length: 5 }, (_, i) => shot("x" + i, "me", i ? "rocket" : w, .0002, { sh: .5 })), end = w => panel({ phase: "morning" }, { shots: [shot("me", "r"), ...held(w)] })[0];
  assert.match(end("shell").w, /Here: 5 shots in,/); assert.match(end("rocket").w, /Here: 5 rockets in,/);
  assert.match(end("shell").title[1], /^5 of 5 shots held/); assert.match(end("rocket").title[1], /^5 of 5 rockets held/);
  const am = w => panel({ film: "battle", before: held(w) }, { shots: [] })[0]; assert.match(am("shell").w, /^5 shots came in/); assert.match(am("rocket").w, /^5 rockets came in/);
});
test("fix M2: the closed line asks tonight's open question whole, and a past night has its date", () => {
  const q = (o, l) => panel(o, l).map(v => v.q), T = "Will this city take a hit tonight?";
  for (const phase of ["day", "lock", "night"]) assert.deepEqual(q({ phase }), ["Does the answer reach @rival-city12?"]);
  assert.deepEqual(q({ ready: false }), ["Will a rocket be ready for @rival-city12?"]);
  for (const o of [{ phase: "lock", ready: false }, { phase: "night", ready: false }, { plan: null }, { phase: "night", plan: null }, { plan: { kind: "own", rival: null } }, { plan: { ...AIM, rival: "hidden" } }, { plan: undefined }]) assert.deepEqual(q(o), [T], JSON.stringify(o));
  assert.deepEqual(q({ off: true }), [undefined]); assert.deepEqual(q({ quiet: true, plan: null }), [undefined]);
  const film = panel({ film: "battle" }, { shots: [shot("me", "r")] }); assert.deepEqual(film.map(v => [v.h, v.q]), [[0, "Dec 30: does the answer reach @rival-city12?"], [11.75, "Dec 30: does the answer reach @rival-city12?"], [12, "Dec 30: does the answer reach @rival-city12?"], [24, "Dec 29: 1 hit on @rival-city12."]]);
  assert.equal(panel({ film: "battle" }, { plan: null })[0].q, "Dec 30: will this city take a hit?");
  assert.equal(panel({ film: "battle" }, { plan: null, shots: [shot("me", "a"), shot("me", "b"), shot("me", "c")] }).at(-1).q, "Dec 29: 3 launches landed in 3 cities.");
  const long = "a-very-long-handle-of-thirty-nine-chars"; for (const phase of ["day", "lock", "night"]) for (const ready of [true, false]) { const x = panel({ phase, ready, name: () => long })[0].q; assert.match(x, /\?$/); assert.ok(x.length <= 44, x); }
});
test("fix S1: the kicker and the reason give the date of their night, never \"last night\" or \"Today\"", () => {
  assert.equal(panel()[0].k, "Tonight, Dec 30"); assert.match(panel()[0].w, /sent 2 (guided )?rockets at this city on Dec 29\./); assert.match(panel({ phase: "lock" })[0].k, /^Tonight, Dec 30 · plan locked/);
  assert.match(panel({ phase: "night" })[0].k, /^Night of Dec 30 · /); assert.match(panel({ phase: "morning" })[0].k, /^Night of Dec 29 · result/);
  for (const film of ["build", "battle"]) for (const phase of ["day", "lock", "night", "morning"]) for (const plan of [AIM, null, { kind: "own", rival: null }]) for (const v of panel({ film, phase, plan, before: [shot("r", "me")] }, { plan, shots: [shot("me", "r")] })) assert.doesNotMatch(JSON.stringify(v), /last night|today/i, film + " " + phase);
});
test("fix S5: with no named rival the battle headline says so, and shows no word about a closed target", () => {
  for (const plan of [null, undefined, { kind: "own", rival: null }, { ...AIM, rival: "hidden" }]) assert.equal(panel({ phase: "night", plan })[0].l, "No named rival tonight.");
  assert.equal(panel({ film: "battle" }, { plan: null }).find(v => v.h === 12).l, "No named rival on Dec 30.");
});
test("fix N6: the cast rows do not repeat the lead label", () => {
  for (const film of ["build", "battle"]) for (const phase of ["day", "lock", "night", "morning"]) for (const plan of [AIM, null]) for (const v of panel({ film, phase, plan }, { plan })) assert.doesNotMatch(v.rows.join("|"), /\bleads\b/);
});

test("the answer waits: the rule keeps a rival for 3 nights in all, and only while no shot went out", () => {
  const ok = () => true, one = K.keepRival("me", AIM, [], ok), two = K.keepRival("me", one, [], ok);
  assert.deepEqual(one, { ...AIM, reason: "answer_wait_1" }); assert.deepEqual(two, { ...AIM, reason: "answer_wait_2" }); assert.equal(K.keepRival("me", two, [], ok), null, "no fourth night");
  assert.equal(K.keepRival("me", AIM, [shot("me", "r")], ok), null); assert.equal(K.keepRival("me", AIM, [shot("me", "r", "rocket", 0)], ok), null, "a shot that did not land closes the plan too");
  assert.ok(K.keepRival("me", AIM, [shot("me", "x"), shot("x", "r")], ok), "only this city's shots at this rival count"); assert.equal(K.keepRival("me", AIM, [], () => false), null);
  for (const p of [null, undefined, { kind: "own", rival: null, reason: null, n: 0, w: "" }]) assert.equal(K.keepRival("me", p, [], ok), null);
});
test("the answer waits: the words give the attack date and the night, and promise tonight only when tonight's plan has the rival", () => {
  const w1 = { ...AIM, reason: "answer_wait_1" }, w2 = { ...AIM, reason: "answer_wait_2" }, D1 = { ...DATES, attack: "Dec 28" }, D2 = { ...DATES, attack: "Dec 27" };
  assert.equal(panel({ plan: w1, dates: D1, ready: false })[0].w, "Why: @rival-city12 sent 2 guided rockets at this city on Dec 28. Night 2 of 3 for the answer. No rocket is ready yet.");
  assert.match(panel({ plan: w2, dates: D2 })[0].w, /on Dec 27\. Night 3 of 3 for the answer\. Open until/); assert.doesNotMatch(panel()[0].w, /of 3/); assert.match(panel({ film: "battle", dates: D1 }, { plan: w1 })[0].w, /on Dec 28\. Night 2 of 3/);
  assert.equal(panel({ plan: w2, dates: D2 })[0].rival, undefined, "no 0 : 0 when the attack is older than the nights shown");
  const end = (plan, next, shots = []) => panel({ phase: "morning", next }, { plan, shots })[0].w, T = p => ({ plan: p, tonight: true }), again = /The crew tries again tonight\.$/, go = /The crew lets this one go\.$/, none = /tries again|lets this/;
  assert.match(end(AIM, T(w1)), again); assert.match(end(w1, T(w2)), again); assert.match(end(w2, T(null)), go); assert.match(end(w2, T(AIM)), again, "the same rival attacked again");
  for (const next of [T(null), T({ kind: "own", rival: null, reason: null, n: 0, w: "" }), T({ ...AIM, rival: "x" }), undefined, { plan: w1, tonight: false }]) assert.doesNotMatch(end(AIM, next), none);
  assert.doesNotMatch(end(AIM, T(w1), [shot("me", "r")]), none, "an answer went out");
  const long = "a-very-long-handle-of-thirty-nine-chars"; for (const film of ["build", "battle"]) for (const phase of ["day", "lock", "night", "morning"]) for (const ready of [true, false]) for (const p of [w1, w2]) for (const next of [T(p), T(null)])
    for (const v of panel({ film, phase, ready, plan: { ...p, n: 12, w: "cruise" }, dates: D2, next, name: () => long }, { plan: { ...p, n: 12, w: "cruise" }, shots: [shot("x", "me", "rocket", .023, { sh: .5 })] })) assert.ok(v.w.length <= 215, v.w.length + " " + v.w);
});
/** nights after N-1 with no launch at all but `shots` ([from, to, landed]): how a city without a weapon looks in the store */
function quietNight(s, n, shots = []) {
  s.night(n); const all = s.db.prepare("SELECT rowid id FROM battle_shots WHERE night=? ORDER BY rowid").all(n); assert.ok(all.length >= shots.length);
  shots.forEach(([a, d, f = .01], i) => s.db.prepare("UPDATE battle_shots SET a=?, d=?, f=? WHERE rowid=?").run(s.ids[a].id, s.ids[d].id, f, all[i].id)); for (const r of all.slice(shots.length)) s.db.prepare("DELETE FROM battle_shots WHERE rowid=?").run(r.id);
  s.clock.t = B.wholeAt(n) + 3 * H; s.recount();
}
/** rae's first plan is an answer to kim, on night N */
async function withWait(f) { await withCity(async s => { s.db.prepare("DELETE FROM battle_shots WHERE night=? AND NOT (a=? AND d=?)").run(N - 1, s.ids.kim.id, s.ids.rae.id); s.clock.t += 61_000; const p = planOf(s, "rae").plan; assert.equal(p.rival, s.ids.kim.id); assert.equal(p.reason, "answer_hit"); await f(s, p); }); }
const day = n => new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" }).format(B.battleAt(n)), crewRow = (s, n) => ({ ...s.db.prepare("SELECT rival, reason, n, w FROM battle_crew WHERE night=? AND profile=?").get(n, s.ids.rae.id) });
test("the answer waits: the same rival on nights 2 and 3 with the attack date, none on night 4", async () => withWait(async (s, p) => {
  quietNight(s, N); assert.deepEqual(planOf(s, "rae").plan, { ...p, reason: "answer_wait_1" }); let v = (await view(s, "rae", "build"))[0]; assert.ok(v.w.includes(` on ${day(N - 1)}. Night 2 of 3 for the answer.`), v.w);
  s.clock.t = B.wholeAt(N) + 60_000; v = (await view(s, "rae", "build"))[0]; assert.equal(v.st, "noshot"); assert.match(v.w, /The crew tries again tonight\.$/);
  quietNight(s, N + 1); assert.deepEqual(planOf(s, "rae").plan, { ...p, reason: "answer_wait_2" }); v = (await view(s, "rae", "build"))[0]; assert.ok(v.w.includes(` on ${day(N - 1)}. Night 3 of 3 for the answer.`), v.w); const first = crewRow(s, N);
  quietNight(s, N + 2); assert.equal(planOf(s, "rae").plan, null); assert.equal(crewRow(s, N + 2).reason, "answer_wait_2"); assert.deepEqual(crewRow(s, N), first, "a stored night does not change"); assert.equal(first.reason, "answer_hit");
  s.clock.t = B.wholeAt(N + 2) + 60_000; v = (await view(s, "rae", "build"))[0]; assert.match(v.w, /The crew lets this one go\.$/);
  quietNight(s, N + 3); assert.equal(planOf(s, "rae").plan, null, "it does not come back");
}));
test("the answer waits: a new attacker takes its place and the count starts again", async () => {
  await withWait(async s => { quietNight(s, N, [["sam", "rae"]]); const q = planOf(s, "rae").plan; assert.equal(q.rival, s.ids.sam.id); assert.equal(q.reason, "answer_hit"); quietNight(s, N + 1); assert.deepEqual([planOf(s, "rae").plan.rival, planOf(s, "rae").plan.reason], [s.ids.sam.id, "answer_wait_1"]); });
});
for (const f of [.01, 0]) test(`the answer waits: a shot at the rival closes the plan (${f ? "landed" : "did not land"})`, async () => withWait(async s => { quietNight(s, N, [["rae", "kim", f]]); assert.equal(planOf(s, "rae").plan, null); }));
test("the answer waits: an own target ends the plan for good", async () => {
  await withWait(async s => { s.db.prepare("INSERT INTO battle_aimq (attacker, night, target, ts) VALUES (?,?,?,?)").run(s.ids.rae.id, N + 1, s.ids.pat.id, s.clock.t); quietNight(s, N); assert.equal(planOf(s, "rae").plan.kind, "own"); quietNight(s, N + 1); assert.equal(planOf(s, "rae").plan, null); });
});
test("the answer waits: a block ends the plan for good", async () => {
  await withWait(async s => { quietNight(s, N); s.db.exec("CREATE TABLE IF NOT EXISTS msg_blocks (blocker TEXT, blocked TEXT, at INTEGER)"); const cols = s.db.prepare("PRAGMA table_info(msg_blocks)").all().map(c => c.name);
    s.db.prepare(`INSERT INTO msg_blocks (${cols.join()}) VALUES (${cols.map(() => "?")})`).run(...cols.map(c => c === "blocker" ? s.ids.kim.id : c === "blocked" ? s.ids.rae.id : 1)); assert.equal(planOf(s, "rae").plan, null); quietNight(s, N + 1); s.db.prepare("DELETE FROM msg_blocks").run(); s.clock.t += 61_000; assert.equal(planOf(s, "rae").plan, null, "it does not come back"); });
});
test("the answer waits: a rival that left the battles ends the plan", async () => {
  await withWait(async s => { quietNight(s, N); s.h.admin.battle.leave(s.ids.kim.id); s.clock.t += 61_000; assert.equal(planOf(s, "rae").plan, null); });
});
test("the answer waits: the kept rival gets the first shot, and no city fires more or less", async () => withWait(async s => {
  quietNight(s, N); for (let j = 0; j < 40; j++) s.ev("rae", "commit", "rae/app", B.wholeAt(N) + j * 15 * 60_000, 2); s.recount(); s.night(N + 1);
  const at = n => s.db.prepare("SELECT a, d, ammo FROM battle_shots WHERE night=? ORDER BY rowid").all(n).map(r => ({ ...r })), count = l => Object.fromEntries(Object.values(s.ids).map(i => [i.id, l.filter(r => r.a === i.id).map(r => r.ammo).sort().join()])), a = at(N + 1);
  assert.equal(crewRow(s, N + 1).reason, "answer_wait_1"); assert.ok(a.some(r => r.a === s.ids.rae.id && r.d === s.ids.kim.id), "the answer goes out");
  process.env.CALDERA_CREWS = "0"; s.db.prepare("DELETE FROM battle_crew").run(); s.db.prepare("DELETE FROM battle_meta WHERE k LIKE 'crew:%'").run(); s.h.admin.battle.resolve(N + 1, { force: true }); delete process.env.CALDERA_CREWS; assert.deepEqual(count(at(N + 1)), count(a));
}));

test("a crew's aim gives the first shot, adds none, is stored apart and is the same twice", async () => withCity(async s => {
  const BA = s.h.admin.battle, plans = Object.fromEntries(["rae", "sam", "pat", "kim"].map(w => [w, planOf(s, w).plan])), who = Object.keys(plans).filter(w => plans[w]?.kind === "aim"); assert.ok(who.length, "a crew has a rival");
  const last = new Set(s.db.prepare("SELECT a, d FROM battle_shots WHERE night=? AND f>0").all(N - 1).map(r => r.a + ">" + r.d));
  for (const w of who) assert.ok(!last.has(s.ids[w].id + ">" + plans[w].rival), "not the city hit last night");
  assert.equal(crews(s).length, 0, "open until the lock"); s.clock.t = B.lockAt(N) + 1000; BA.clockTick?.(); planOf(s, "rae");
  const locked = crews(s); assert.equal(locked.filter(r => r.kind === "aim").length, who.length); assert.equal(s.db.prepare("SELECT count(*) n FROM battle_aimq WHERE night=?").get(N).n, 0, "a member's own list stays empty");
  s.night(); const a = rows(s); assert.deepEqual(crews(s), locked, "the plan does not change after the lock");
  for (const w of who) { const mine = a.filter(r => r.a === s.ids[w].id); if (mine.length) assert.ok(mine.some(r => r.d === plans[w].rival), w + " fires at the rival"); }
  BA.resolve(N, { force: true }); assert.deepEqual(rows(s), a, "the same input gives the same night");
  // the same night with no crews: the same count of shots for each city
  process.env.CALDERA_CREWS = "0"; s.db.prepare("DELETE FROM battle_crew").run(); s.db.prepare("DELETE FROM battle_meta WHERE k LIKE 'crew:%'").run(); BA.resolve(N, { force: true }); const b = rows(s); delete process.env.CALDERA_CREWS;
  const count = l => Object.fromEntries(Object.values(s.ids).map(i => [i.id, l.filter(r => r.a === i.id).length])); assert.deepEqual(count(a), count(b), "no extra shot");
}));
test("a member's aim, battles off, a rival with battles off and a block", async () => withCity(async s => {
  const BA = s.h.admin.battle, w = ["rae", "sam", "pat", "kim"].find(x => planOf(s, x).plan?.kind === "aim"), rival = planOf(s, w).plan.rival, later = () => { s.clock.t += 61_000; }, id = s.ids[w].id;
  s.db.exec("CREATE TABLE IF NOT EXISTS msg_blocks (blocker TEXT, blocked TEXT, at INTEGER)"); const cols = s.db.prepare("PRAGMA table_info(msg_blocks)").all().map(c => c.name);
  s.db.prepare(`INSERT INTO msg_blocks (${cols.join()}) VALUES (${cols.map(() => "?")})`).run(...cols.map(c => c === "blocker" ? rival : c === "blocked" ? id : 1)); later();
  assert.notEqual(planOf(s, w).plan?.rival, rival, "a block, either way"); s.db.prepare("DELETE FROM msg_blocks").run(); later(); assert.equal(planOf(s, w).plan.rival, rival);
  const other = Object.values(s.ids).map(i => i.id).find(i => i !== id && i !== rival); s.db.prepare("INSERT INTO battle_aimq (attacker, night, target, ts) VALUES (?,?,?,?)").run(id, N, other, s.clock.t); later();
  assert.equal(planOf(s, w).plan.kind, "own"); const v = (await view(s, w))[0]; assert.equal(v.st, "own"); assert.ok(!JSON.stringify(v).includes("@"), "a member's target stays closed"); s.db.prepare("DELETE FROM battle_aimq").run(); later();
  BA.leave(rival); later(); assert.notEqual(planOf(s, w).plan?.rival, rival, "a rival with battles off is never chosen");
  const rh = Object.keys(s.ids).find(k => s.ids[k].id === rival), o = planOf(s, rh); assert.equal(o.off, true); assert.equal(o.plan, null); assert.equal((await view(s, rh))[0].st, "off");
  s.night(); assert.ok(!crews(s).some(r => r.profile === rival || r.rival === rival)); assert.ok(!rows(s).some(r => r.d === rival));
}));
test("the panel: hidden until 08:00 PT, then as the stored shots say; none on a public land", async () => withCity(async s => {
  const w = ["rae", "sam", "pat", "kim"].find(x => planOf(s, x).plan?.kind === "aim"), plan = planOf(s, w).plan, id = s.ids[w].id, rh = Object.keys(s.ids).find(k => s.ids[k].id === plan.rival);
  let v = (await view(s, w, "build"))[0]; assert.equal(v.st, "plan"); assert.match(v.l, new RegExp(`answers? @${rh}\\.`)); assert.equal(v.rival[0], rh);
  s.clock.t = B.lockAt(N) + 60_000; v = (await view(s, w, "build"))[0]; assert.equal(v.st, "lock");
  s.night(); s.clock.t = B.battleAt(N) + 3 * H; v = (await view(s, w, "build"))[0]; assert.equal(v.st, "battle"); assert.equal(v.lead, 1); assert.doesNotMatch(v.l + v.w + v.rows, /landed|hits?\b|\d+ (launch|rocket)/);
  s.clock.t = B.wholeAt(N) - 1000; const t = JSON.stringify((await s.api("@" + w)).crew); assert.doesNotMatch(t, /"(good|bad|noshot)"/);
  s.clock.t = B.wholeAt(N) + 60_000; const film = await view(s, w, "battle"), end = film.at(-1), hit = rows(s).filter(r => r.a === id && r.d === plan.rival); assert.deepEqual(film.map(x => x.h), [...film.map(x => x.h)].sort((a, b) => a - b));
  const nx = s.db.prepare("SELECT * FROM battle_shots WHERE night=? AND a=? AND d=?").all(N, id, plan.rival), dmg = r => { const x = typeof r.x === "string" ? JSON.parse(r.x || "{}") : r.x || {}; return r.f + (x.fi || 0); }, k = nx.filter(r => dmg(r) >= .001).length;
  assert.equal(end.st, !hit.length ? "noshot" : k ? "good" : "bad"); if (k) assert.match(end.l, new RegExp(`${k} hits? on @${rh}`));
  assert.equal(film.find(x => x.h === 12).st, "battle"); assert.equal((await view(s, w, "build"))[0].st, end.st, "the first two hours show the result");
  s.clock.t = B.wholeAt(N) + 3 * H; assert.notEqual((await view(s, w, "build"))[0].st, end.st);
  const land = await s.api("orla"); assert.ok(land); assert.equal(land.crew, undefined);
}));
test("fix S1, M2: the page gives the PT dates of the real nights", async () => withCity(async s => {
  const w = ["rae", "sam", "pat", "kim"].find(x => planOf(s, x).plan?.kind === "aim"), day = n => new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" }).format(B.battleAt(n));
  let v = (await view(s, w, "build"))[0]; assert.equal(v.k, "Tonight, " + day(N)); assert.ok(v.w.includes(" on " + day(N - 1) + ".")); assert.match(v.q, /\?$/);
  s.night(); s.clock.t = B.wholeAt(N) + 60_000; const f = await view(s, w, "battle"); assert.ok(f.at(-1).q.startsWith(day(N) + ": ")); assert.ok(f.at(-1).k.startsWith("Night of " + day(N))); assert.ok(f.find(x => x.st === "plan").w.includes(" on " + day(N - 1) + "."));
  s.clock.t = B.wholeAt(N) + 3 * H; assert.equal((await view(s, w, "build"))[0].k.slice(0, 15), "Tonight, " + day(N + 1).slice(0, 6));
}));
test("the off switch: no crew aim, no plan, no panel; a night from before the crews keeps its result", async () => {
  await withCity(async s => { s.night(); assert.equal(crews(s).length, 0); assert.equal(planOf(s, "rae"), null); assert.equal((await s.api("@rae")).crew, undefined); }, { off: true });
  await withCity(async s => { assert.equal(planOf(s, "rae").lastPlan === undefined || planOf(s, "rae").lastPlan === null, true); s.db.prepare("DELETE FROM battle_meta WHERE k='crew:" + (N - 1) + "'").run(); s.db.prepare("DELETE FROM battle_crew").run(); process.env.CALDERA_CREWS = "0"; s.h.admin.battle.resolve(N - 1, { force: true }); delete process.env.CALDERA_CREWS; const a = s.db.prepare("SELECT a, d, w, f FROM battle_shots WHERE night=? ORDER BY rowid").all(N - 1); s.h.admin.battle.resolve(N - 1, { force: true }); assert.deepEqual(s.db.prepare("SELECT a, d, w, f FROM battle_shots WHERE night=? ORDER BY rowid").all(N - 1), a); });
});
test("the page: the panel is one closed line at first, for a member only; the off switch gives the plain panel back", async () => {
  const has = /<button[^>]*id="crewT"[^>]*>/, line = html => html.match(has)?.[0] ?? "";
  await withCity(async s => {
    const page = await s.get("/street/@rae"), land = await s.get("/street/orla"); assert.equal(page.status, 200); assert.equal(land.status, 200);
    assert.match(line(page.text), /aria-expanded="false"/); assert.match(page.text, /href="\/world\?view=battle"[^>]*>Take command/); assert.match(page.text, /crew_plan_seen/); assert.match(page.text, /crew_watch60/); assert.ok(page.text.length < 60_000);
    assert.equal(line(land.text), ""); assert.doesNotMatch(land.text, /Take command/);
  });
  await withCity(async s => { const page = await s.get("/street/@rae"); assert.equal(page.status, 200); assert.equal(line(page.text), ""); assert.doesNotMatch(page.text, /Take command/); }, { off: true });
});
