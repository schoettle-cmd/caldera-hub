// engine actions 12-07 h09: fe-cal-first-hello-mail, ret-caldera-kudos-received-mail
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const o = await build({ entryPoints: [new URL("../src/lifemail.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const M = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const DAY = 86_400_000, T = Date.parse("2026-12-07T18:00:00Z"), iso = n => new Date(T - n * DAY).toISOString();
const TAGS = { me: ["rust", "obsidian"], a: ["rust"], b: [], c: ["go"], e: ["rust", "obsidian"], f: [], g: ["obsidian"] };

function setup() {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  q("CREATE TABLE profiles (id TEXT, handle TEXT, name TEXT, created TEXT)").run();
  q("CREATE TABLE msg_messages (sender TEXT)").run();
  q("CREATE TABLE kudos (sender TEXT, recipient TEXT, kind TEXT, ts TEXT, day TEXT, page TEXT)").run();
  const order = ["a", "b", "c", "me", "e", "f", "g"];
  for (const h of order) q("INSERT INTO profiles VALUES (?,?,?,?)").run("id-" + h, h, h.toUpperCase(), iso(h === "f" ? 1 : 5));
  const hello = [], kud = [], counts = [];
  const m = M.lifeModule({ q, order: () => order, byHandle: h => order.includes(h) ? { id: "id-" + h, handle: h, name: h.toUpperCase() } : null,
    profile: id => q("SELECT * FROM profiles WHERE id=?").get(id), tags: pr => new Set(TAGS[pr.handle] || []), skip: id => id === "id-g",
    sendHello: async (ow, a) => { hello.push([ow, a.people.map(p => p.handle + ":" + p.tags.join("+"))]); return true; },
    sendKudos: async (ow, a) => { kud.push([ow, a.from, a.n]); return true; }, count: (ow, s, d) => counts.push([ow, s, d]), now: () => T });
  return { m, q, hello, kud, counts };
}

test("helloPick: shared tags only, most shared first, then nearest", () => {
  const t = h => new Set(TAGS[h] || []);
  assert.deepEqual(M.helloPick(["a", "b", "c", "me", "e", "f", "g"], "me", t("me"), t).map(x => x.handle), ["e", "a"]);
  assert.deepEqual(M.helloPick(["a", "me"], "me", new Set(), t), []);
});

test("hello sweep: once per member, never to members who sent a message, nobody with a shared tag = no mail", async () => {
  const s = setup(); s.q("INSERT INTO msg_messages VALUES ('id-a')").run();
  await s.m.helloSweep();
  const by = Object.fromEntries(s.hello.map(([o, p]) => [o, p]));
  assert.deepEqual(by["id-me"], ["e:rust+obsidian", "a:rust"]);
  assert.ok(!by["id-a"], "already sent a message"); assert.ok(!by["id-f"], "joined under 2 days ago");
  assert.ok(!by["id-b"] && !by["id-c"], "no tags shared nearby"); assert.ok(!by["id-g"], "skipped account");
  const n = s.hello.length; await s.m.helloSweep(); assert.equal(s.hello.length, n, "never twice");
  assert.equal(s.counts.filter(c => c[1] === "fe_cal_hello_mail_sent").length, n);
});

test("kudos sweep: one mail a day per member, newest sender, count; old kudos not repeated", async () => {
  const s = setup(), k = (f, t, h) => s.q("INSERT INTO kudos VALUES (?,?,'heart',?,'',' ')").run("id-" + f, "id-" + t, new Date(T - h * 3600_000).toISOString());
  k("a", "me", 3); k("e", "me", 1); k("me", "me", 0.5); k("b", "c", 30);
  await s.m.kudosSweep(); assert.deepEqual(s.kud, [["id-me", "e", 2]]);
  k("c", "me", 0.2); await s.m.kudosSweep(); assert.equal(s.kud.length, 1, "max one a day");
  assert.deepEqual(s.counts.find(c => c[1] === "ret_cal_kudos_mail_sent"), ["id-me", "ret_cal_kudos_mail_sent", "2"]);
});

test("hello sweep: a member held by the daily mail cap is not marked, and gets it on a later run", async () => {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  q("CREATE TABLE profiles (id TEXT, handle TEXT, name TEXT, created TEXT)").run();
  q("CREATE TABLE msg_messages (sender TEXT)").run();
  for (const h of ["me", "e"]) q("INSERT INTO profiles VALUES (?,?,?,?)").run("id-" + h, h, h, iso(h === "me" ? 5 : 1));
  let held = false, calls = 0, ok = false;
  const m = M.lifeModule({ q, order: () => ["me", "e"], byHandle: h => ({ id: "id-" + h, handle: h, name: h }), profile: id => q("SELECT * FROM profiles WHERE id=?").get(id),
    tags: () => new Set(["rust"]), skip: () => false, held: () => held, sendHello: async () => { calls++; if (!ok) held = true; return ok; }, sendKudos: async () => true, count: () => {}, now: () => T });
  await m.helloSweep(); await m.helloSweep();
  assert.equal(calls, 1); assert.equal(m.helloDue().length, 1, "still due");
  held = false; ok = true; assert.equal(await m.helloSweep(), 1); assert.equal(m.helloDue().length, 0);
});
