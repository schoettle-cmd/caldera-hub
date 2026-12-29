// The world's day (cal-product-world-dynamic-v1) and agent moves that grow a city (cal-growth-agent-onboard10-v1 part 5):
// the state feed's new fields (wk, ag, dmg, battles, night, totals.am, totals.b), privacy (counts and kinds only, no detail
// text), the Caldera team left out, and a real agent move growing the member's plot the same day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { load, hubAt, B, DAY, H } from "./agenthub.mjs";

const G = await load("growth.ts"), GH = await load("growthhub.ts");

test("growth: an agent move builds the next step of the plot, once a day, free; no move, no growth", () => {
  const T = G.dayOf(Date.parse("2026-12-16T12:00:00Z"));
  const seeds = [{ p: "a", day: T - 5, side: 2, lots: "4400" }, { p: "b", day: T - 5, side: 2, lots: "4400" }];
  const mv = (p, t, i) => ({ id: `abm:${p}${i}`, p, k: "move", repo: "caldera", ts: t, seen: t, n: 1, v: "" });
  const t = T * DAY + 15 * H, events = [mv("a", t, 1), mv("a", t + 60_000, 2), mv("a", t + 120_000, 3)];
  const out = G.simulate(seeds, events, T);
  const a = out.get("a"), b = out.get("b");
  assert.equal(b.lots, "4400", "no move: no growth");
  assert.equal(a.lots, "4410", "the first move of the day zones the next lot; later moves that day add only their point");
  assert.equal(a.log.filter(x => x[0] >= T * DAY).length, 1);
  assert.equal(a.stats.at(-1).z, 1, "counted as a lot that broke ground");
  // the next day another move takes the next step (same order as bought steps)
  const t2 = t + DAY, a2 = G.simulate(seeds, [...events, mv("a", t2, 4)], T + 1).get("a");
  assert.equal(a2.lots, "4420");
  const snap = a2.snaps.get(T); assert.equal(snap.lots, "4410", "yesterday's snapshot is the l0 of today: l > l0");
});

function growthAt(t0) {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql), clock = { t: t0 };
  for (const sql of [
    "CREATE TABLE agent_battle_moves (k INTEGER PRIMARY KEY AUTOINCREMENT, night INTEGER, member TEXT, agent TEXT, kind TEXT, detail TEXT, at INTEGER)",
    "CREATE TABLE agent_practice (id TEXT PRIMARY KEY, member TEXT NOT NULL, ts INTEGER NOT NULL, team INTEGER NOT NULL DEFAULT 0, json TEXT NOT NULL)",
    "CREATE TABLE agent_team (member TEXT PRIMARY KEY, ts INTEGER)",
    "CREATE TABLE agent_activity (k INTEGER PRIMARY KEY AUTOINCREMENT, member TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, team INTEGER NOT NULL DEFAULT 0)"]) q(sql).run();
  const repo = (name, week) => ({ name, commits: 50, week, public: true });
  const members = [
    { id: "pa", handle: "ann", name: "Ann", created: t0 - 40 * DAY, login: null, city: { districts: [{ name: "Work", repos: [repo("a1", 2), repo("a2", 0), repo("a3", 1), repo("a4", 0)] }] } },
    { id: "pb", handle: "bo", name: "Bo", created: t0 - 40 * DAY, login: null, city: { districts: [{ name: "Work", repos: [repo("b1", 0)] }] } },
    { id: "pt", handle: "team", name: "Team", created: t0 - 40 * DAY, login: null, city: null },
  ];
  const json = (r, s, b) => { r.status = s; r.body = b; };
  const g = GH.growthHub({ q, fetch: async () => { throw new Error("no GitHub in tests"); }, members: () => members, token: async () => null, landSide: () => null,
    memberOf: () => null, json, dataDir: "/nonexistent", poll: false, now: () => clock.t });
  return { db, q, g, clock, members };
}

test("world state: wk, agent moves today by type, totals.am; team left out; never the detail; the move grows the plot today", async () => {
  const t0 = Date.parse("2026-12-16T22:00:00Z");   // 14:00 PT
  const { q, g, clock } = growthAt(t0);
  const err = console.error; console.error = () => {};
  try {
    await g.tick();
    let s = g.worldState("day");
    assert.equal(s.members["@ann"].wk, 0.5, "2 of 4 buildings worked on this week");
    assert.equal(s.members["@bo"].wk, undefined, "no work this week: no lit windows");
    assert.equal(s.members["@ann"].ag, undefined, "no move yet: no agent marker");
    assert.equal(s.totals.am, 0); assert.equal(s.totals.b, 0); assert.deepEqual(s.battles, []);
    const l0 = s.members["@ann"].l;
    // real moves today (Pacific): battle moves with a private detail, a practice match, a reported task; yesterday's move is not today
    const SECRET = "secret-project-zeta meeting with Dana at Blue Bottle";
    const ins = q("INSERT INTO agent_battle_moves (night, member, agent, kind, detail, at) VALUES (?,?,?,?,?,?)");
    ins.run(1, "pa", "Claude Code", "aim", "@bo " + SECRET, t0 - H); ins.run(1, "pa", "Claude Code", "order", SECRET, t0 - H + 1);
    ins.run(1, "pa", "Claude Code", "place", "2", t0 - 30 * 60_000); ins.run(0, "pa", "Claude Code", "aim", SECRET, t0 - 20 * H);
    q("INSERT INTO agent_practice VALUES (?,?,?,?,?)").run("p1", "pa", t0 - 10 * 60_000, 0, JSON.stringify({ note: SECRET }));
    q("INSERT INTO agent_activity (member, kind, at, team) VALUES (?,?,?,?)").run("pa", "task", t0 - 5 * 60_000, 0);
    // the Caldera team: its moves never count or grow a city
    q("INSERT INTO agent_team VALUES (?,?)").run("pt", t0 - DAY);
    ins.run(1, "pt", "Script", "aim", "@ann", t0 - H);
    q("INSERT INTO agent_practice VALUES (?,?,?,?,?)").run("p2", "pt", t0 - H, 1, "{}");
    q("INSERT INTO agent_activity (member, kind, at, team) VALUES (?,?,?,?)").run("pt", "task", t0 - H, 1);
    clock.t += 61_000; await g.tick();
    s = g.worldState("day");
    const ann = s.members["@ann"];
    assert.deepEqual(ann.ag, { n: 5, t: { attack: 2, orders: 1, defend: 1, build: 1 } }, JSON.stringify(ann.ag));
    assert.equal(s.totals.am, 5);
    assert.equal(s.members["@team"]?.ag, undefined, "the team's moves are left out");
    assert.ok(ann.l !== l0 && [...ann.l].some((c, i) => +c > +(ann.l0[i] || 0)), `the move grew the plot today: ${ann.l0} -> ${ann.l}`);
    assert.ok(!(s.members["@team"] && [...s.members["@team"].l].some((c, i) => +c > +(s.members["@team"].l0[i] || 0))), "the team's plot does not grow from moves");
    const txt = JSON.stringify(s);
    for (const bad of ["secret-project", "Dana", "Blue Bottle", "Claude Code", "Script", "detail", "note"]) assert.ok(!txt.includes(bad), "no text leaks: " + bad);
    // the route serves the same fields
    const r = {}; r.setHeader = () => {}; await g.route({ method: "GET" }, r, "/v1/world/state", new URL("http://x/v1/world/state?window=day"));
    assert.equal(r.status, 200); assert.equal(r.body.members["@ann"].ag.n, 5); assert.equal(r.body.totals.am, 5);
  } finally { console.error = err; }
});

test("world state: battles and damage, handles only, both sides on the map; raiders and strangers left out", async () => {
  const BH = await load("battlehub.ts"), t0 = Date.parse("2026-12-16T04:00:00Z"), m = 60_000;
  const rows = [["@ann", "@bo", "cruise", 0.4, t0 + 2 * m, 3, 0, 0, { word: "SECRET" }], ["@bo", "@ann", "shell", 0.1, t0 + 5 * m, 1, 0, 0, null],
    ["@ann", "@bo", "rocket", 0, t0 + 9 * m, 2, 0, 0, null], ["@bo", "@ann", "shell", 0.2, t0 + 20 * m, 0, 1, 0, null],
    ["@ann", "raiders from the sea", "shell", 1, t0 + m, -1, 0, 0, null], ["@ann", "@hidden", "shell", 1, t0 + m, 0, 0, 0, null]];
  const mem = { "@ann": { hits: [[1, 0.0911, 0.1, t0, "@bo"], [1, 0.2, 0.3, t0, "@bo"], [-1, 1, 1, t0, "raiders"], [4, 0.001, 0.1, t0, "@bo"]] }, "@bo": { hits: [[3, 0.35, 0.4, t0, "@ann"]] }, "@hidden": { hits: [[0, 1, 1, t0, "@ann"]] } };
  const w = BH.worldDynOf(rows, mem, new Set(["@ann", "@bo"]), t0, "2026-12-16");
  assert.deepEqual(w.night, { n: "2026-12-16", at: t0, whole: 1797436800000 });
  assert.equal(w.b, 1); assert.deepEqual(w.battles, [{ a: "@ann", d: "@bo", ha: 1, hd: 1, shots: [[120, 1], [300, -1], [540, 1], [1200, -1]] }], JSON.stringify(w.battles));
  assert.deepEqual(w.dmg, { "@ann": [[1, 0.2]], "@bo": [[3, 0.35]] }, "the worst open hit per lot; under 1% and unlisted left out");
  assert.ok(!JSON.stringify(w).includes("SECRET") && !JSON.stringify(w).includes("cruise") && !JSON.stringify(w).includes("raiders"));
  const many = Array.from({ length: 60 }, (_, i) => ["@ann", "@bo", "shell", 0, t0 + i * 30_000, 0, 0, 0, null]);
  assert.ok(BH.worldDynOf(many, {}, new Set(["@ann", "@bo"]), t0, null).battles[0].shots.length <= 24, "at most 24 shots a pair");
});

test("world state: the battle hub's live night feeds the world's day", async () => {
  const { hub, clock, ticks } = hubAt(Date.parse("2026-11-26T05:00:00Z"));
  const log = console.log; console.log = () => {};
  try {
    for (const fn of ticks) await fn();
    const night = B.lastNight(Date.parse("2026-11-26T18:00:00Z")) + 1;
    clock.t = B.battleAt(night) + 60_000; hub.resolve(night); clock.t = B.battleAt(night) + 3600_000;
    const w = hub.worldDyn();
    assert.ok(w.night && /^\d{4}-\d{2}-\d{2}$/.test(w.night.n) && w.night.at === B.battleAt(night), JSON.stringify(w.night));
    assert.ok(Object.keys(w.dmg).length > 0, "open damage from the night before shows");
    for (const [h, list] of Object.entries(w.dmg)) { assert.match(h, /^@[a-z]+$/); for (const [lot, r] of list) assert.ok(Number.isInteger(lot) && lot >= 0 && r > 0 && r <= 1); }
    assert.equal(w.b, w.battles.length);
  } finally { console.log = log; }
});

test("since your last visit: the snapshot rolls over each Pacific day; the renderer gets the last earlier day's levels", async () => {
  const WD = await load("worldday.ts"), store = {};
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  globalThis.window = { CALDERA_GROWTH: { members: { "@ann": { l: "4410" }, "@bo": { l: "44" } } } };
  try {
    WD.worldSeen();
    assert.equal(window.CALDERA_SEEN, undefined, "a first visit has no since line");
    const o = JSON.parse(store["caldera.world.seen"]); assert.deepEqual(o.cur.l, { "@ann": "4410", "@bo": "44" }); assert.ok(!o.prev);
    o.cur.day = "2026-01-01"; o.cur.l = { "@ann": "4400" }; store["caldera.world.seen"] = JSON.stringify(o);
    window.CALDERA_GROWTH.members["@ann"].l = "4420"; WD.worldSeen();
    assert.deepEqual(window.CALDERA_SEEN.l, { "@ann": "4400" }, "yesterday's levels: the gold outlines and the since counts");
    const o2 = JSON.parse(store["caldera.world.seen"]); assert.equal(o2.prev.day, "2026-01-01"); assert.deepEqual(o2.cur.l["@ann"], "4420");
    assert.ok(!JSON.stringify(o2).match(/repo|commit|note/), "levels only");
    assert.match(WD.worldDayMarkup(), /Today in the world/); assert.match(WD.worldChangedMarkup(), /Cities that changed today/);
    assert.match(WD.WORLD_DAY_JS, /A quiet day so far\. Nothing built yet\./); assert.match(WD.WORLD_DAY_JS, /Battle at 8 PM PT, in /);
  } finally { delete globalThis.localStorage; delete globalThis.window; }
});
