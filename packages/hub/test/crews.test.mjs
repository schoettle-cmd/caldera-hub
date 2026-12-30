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
test("texts keep their lengths and carry no person words", () => {
  const long = "a-very-long-handle-of-thirty-nine-chars", base = { me: "me", handle: long, film: "build", off: false, phase: "day", plan: { kind: "aim", rival: "r", reason: "answer_hit", n: 12, w: "cruise" }, ready: true, last: null, before: [], quiet: false, name: () => long }, all = [];
  for (const phase of ["day", "lock", "night", "morning"]) for (const plan of [base.plan, null, undefined, { kind: "own", rival: null }]) for (const off of [false, true]) for (const quiet of [false, true]) for (const shots of [[], [shot("me", "r", "rocket", .2, { sh: .1 }), shot("r", "me", "rocket", .0002, { sh: .5 })], [shot("me", "r", "rocket", .0002, { sh: .5 })]]) for (const film of ["build", "battle"])
    all.push(...K.crewViews({ ...base, film, phase, plan, off, quiet, last: { plan, shots } }).views);
  for (const v of all) { assert.ok(v.l.length <= 64 + 40, v.l); assert.ok(v.w.length <= 190, v.w); for (const r of v.rows) assert.ok(r.length <= 34, r); assert.doesNotMatch(v.l + v.w + v.rows, /\b(he|she|his|her|undefined|NaN|null)\b/); }
  assert.ok(all.some(v => v.st === "good") && all.some(v => v.st === "bad") && all.some(v => v.st === "noshot"));
});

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
