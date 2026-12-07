// daily feature ret-caldera-friend-suggest-day2 (12-07): 3 active neighbours on the own city page from the second visit
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const o = await build({ entryPoints: [new URL("../src/friendsuggest.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const M = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const DAY = 86_400_000, T = Date.parse("2026-12-07T18:00:00Z"), d = n => new Date(T - n * DAY).toISOString().slice(0, 10);

function setup() {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  q("CREATE TABLE member_days (owner TEXT, day TEXT, via TEXT, PRIMARY KEY (owner, day))").run();
  const order = ["a", "b", "c", "me", "e", "f", "g", "h"], st = {}, counts = [], adds = [];
  for (const h of order) if (h !== "me") q("INSERT INTO member_days VALUES (?,?,'site')").run("id-" + h, d(1));
  const m = M.fsModule({ q, order: () => order, byHandle: h => order.includes(h) ? { id: "id-" + h, handle: h, name: h.toUpperCase() } : null,
    stateOf: (me, to) => st[to] || "none", week: h => h === "e" ? 4 : 0, avatar: () => null, skip: id => id === "id-h",
    add: (me, to) => { adds.push(to); return "requested"; }, count: (ow, s, x) => counts.push([s, x]), now: () => T });
  const me = { id: "id-me", handle: "me", created: new Date(T - 3 * DAY).toISOString() };
  return { m, q, st, counts, adds, me, visit: n => q("INSERT OR IGNORE INTO member_days VALUES ('id-me',?,'site')").run(d(n)) };
}

test("nearest: closest places first", () => {
  assert.deepEqual(M.nearest(["a", "b", "c", "me", "e", "f"], "me", () => true), ["c", "e", "b"]);
});

test("pick: only from the second visit, first 14 days, active and not yet friends", () => {
  const s = setup();
  s.visit(2); assert.deepEqual(s.m.pick(s.me), [], "first visit only");
  s.visit(0); assert.deepEqual(s.m.pick(s.me).map(x => x.handle), ["c", "e", "b"]);
  s.st["id-c"] = "friends"; s.q("DELETE FROM member_days WHERE owner='id-b'").run();
  assert.deepEqual(s.m.pick(s.me).map(x => x.handle), ["e", "f", "a"], "friends and quiet people skipped");
  assert.equal(s.m.pick(s.me)[0].week, 4);
  assert.deepEqual(s.m.pick({ ...s.me, created: new Date(T - 20 * DAY).toISOString() }), [], "older members: no card");
});

test("taps: page key, only listed handles, done after 3 adds; Not now ends it; view counted once a day", () => {
  const s = setup(); s.visit(2); s.visit(0);
  const list = s.m.pick(s.me), k = s.m.shown("id-me", list, () => "k".repeat(20)); s.m.shown("id-me", list, () => "j".repeat(20));
  assert.deepEqual(s.counts, [["ret_cal_friend_suggest_view", "3"]]);
  assert.equal(s.m.tap(k, "g"), null, "not on the card"); assert.equal(s.m.tap("bad", "c"), null);
  for (const h of ["c", "e", "b"]) assert.equal(s.m.tap(k, h), "requested");
  assert.deepEqual(s.adds, ["c", "e", "b"]); assert.equal(s.counts.filter(x => x[0] === "ret_cal_friend_suggest_add").length, 3);
  assert.deepEqual(s.m.pick(s.me), [], "done after 3");
  const s2 = setup(); s2.visit(2); s2.visit(0); const k2 = s2.m.shown("id-me", s2.m.pick(s2.me), () => "z".repeat(20));
  assert.ok(s2.m.no(k2)); assert.deepEqual(s2.m.pick(s2.me), []);
});

test("card: escaped, page key and api on the root, mutual flag, reason with the real count", () => {
  const h = M.fsCard({ api: "https://caldera.social/", handle: "me", key: "k".repeat(20), list: [{ handle: "bo", name: "<Bo>", avatar: "/@bo/a.png", week: 1, m: true }, { handle: "cy", name: "Cy", avatar: null, week: 0 }] });
  assert.match(h, /data-api="https:\/\/caldera.social" data-h="me" data-k="k{20}"/);
  assert.ok(h.includes("&lt;Bo&gt;") && !h.includes("<Bo>"));
  assert.match(h, /data-to="bo" data-m="1"/); assert.match(h, /src="https:\/\/caldera.social\/@bo\/a.png"/);
  assert.ok(h.includes("pushed 1 commit this week") && h.includes("active this week"));
  new Function(M.FS_JS);
});
