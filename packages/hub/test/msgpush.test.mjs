// daily feature ret-caldera-web-push-messages (12-06): one browser alert per new message sender, 2 min wait, daytime only, 3 a day
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = async f => { const o = await build({ entryPoints: [new URL(f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const { pushModule } = await bundle("../src/neighbourpush.ts");
const { msgPushModule, alertWords, WAIT_MS } = await bundle("../src/msgpush.ts");
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");

function setup() {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  q("CREATE TABLE hub_meta (k TEXT PRIMARY KEY, v TEXT)").run(); q("CREATE TABLE profiles (id TEXT, handle TEXT, created TEXT)").run();
  let t = Date.parse("2026-12-06T18:00:00Z");   // 10:00 Pacific
  const counts = [], calls = [], unread = new Map();
  const fetchF = async (u, o) => { calls.push(u); return new Response(null, { status: 201 }); };
  const count = (o, st, d) => counts.push([o, st, d]);
  const P = pushModule({ q, order: () => [], byHandle: () => null, count, fetch: fetchF, now: () => t });
  const M = msgPushModule({ q, push: P, handleOf: id => id.replace("id-", ""), oldestUnread: (o, s) => unread.get(o + ">" + s) || null, skip: x => x === "id-caldera", count, now: () => t });
  const msg = (to, from, req = false) => { if (!unread.has(to + ">" + from)) unread.set(to + ">" + from, new Date(t).toISOString()); M.delivered(to, from, req); };
  return { P, M, q, counts, calls, unread, msg, adv: ms => { t += ms; }, set: v => { t = v; } };
}
const sub = (e = "https://push.example.com/a") => ({ endpoint: e, keys: { p256dh: "BPx", auth: "au" } });

test("kinds: message alerts and neighbour notes turn on and off apart; optin counted once each", () => {
  const s = setup();
  assert.ok(s.P.subscribe("id-a", sub(), "America/Los_Angeles", "msg"));
  assert.ok(s.P.msgOn("id-a") && !s.P.isOn("id-a"));
  s.P.subscribe("id-a", sub(), null, "msg"); s.P.subscribe("id-a", sub(), null, "nb");
  assert.deepEqual(s.counts.map(c => c[1]), ["ret_cal_push_optin", "ret_push_optin"]);
  s.P.unsubscribe("id-a", undefined, "msg"); assert.ok(!s.P.msgOn("id-a") && s.P.isOn("id-a"), "neighbour notes stay");
  s.P.unsubscribe("id-a", undefined, "nb"); assert.equal(s.q("SELECT COUNT(*) n FROM push_subs").get().n, 0, "nothing on: subscriptions go");
  // a member from before kinds existed (subs, no push_opt row) keeps neighbour notes only
  s.q("INSERT INTO push_subs (endpoint, owner, p256dh, auth, ts) VALUES ('https://p/old','id-o','k','a','x')").run();
  assert.ok(s.P.isOn("id-o") && !s.P.msgOn("id-o"));
});

test("alert: waits 2 minutes, one per sender until read, words name the sender only, open url tagged", async () => {
  const s = setup(); s.P.subscribe("id-a", sub(), "America/Los_Angeles", "msg");
  s.msg("id-a", "id-bo"); s.msg("id-a", "id-bo");
  assert.equal(await s.M.flush(), 0, "not before 2 minutes");
  s.adv(WAIT_MS); assert.equal(await s.M.flush(), 1); assert.equal(s.calls.length, 1);
  assert.deepEqual(s.P.latest("id-a"), { title: "@bo sent you a message", body: "Open Caldera to read it and reply.", url: "/messages/@bo?src=mpush", tag: "msg:bo" });
  s.adv(60_000); s.msg("id-a", "id-bo"); s.adv(WAIT_MS); assert.equal(await s.M.flush(), 0, "still unread: no second alert");
  s.unread.delete("id-a>id-bo"); s.adv(60_000); s.msg("id-a", "id-bo"); s.adv(WAIT_MS); assert.equal(await s.M.flush(), 1, "read, then a new one: alert");
  assert.deepEqual(s.counts.filter(c => c[1] === "ret_cal_push_sent").map(c => c[2]), ["message", "message"]);
  assert.equal(alertWords("bo", true).title, "@bo wants to message you");
});

test("no alert: read within 2 minutes, alerts off, the team sender", async () => {
  const s = setup(); s.P.subscribe("id-a", sub(), null, "msg");
  s.msg("id-a", "id-bo"); s.unread.delete("id-a>id-bo"); s.adv(WAIT_MS); assert.equal(await s.M.flush(), 0);
  s.msg("id-a", "id-caldera"); s.adv(WAIT_MS); assert.equal(await s.M.flush(), 0);
  s.msg("id-x", "id-bo"); s.adv(WAIT_MS); assert.equal(await s.M.flush(), 0, "id-x never turned alerts on");
  assert.equal(s.calls.length, 0); assert.equal(s.q("SELECT COUNT(*) n FROM push_msgq").get().n, 0);
});

test("quiet hours wait for 09:00; at most 3 in 24 hours", async () => {
  const s = setup(); s.P.subscribe("id-a", sub(), "America/Los_Angeles", "msg");
  s.set(Date.parse("2026-12-07T06:00:00Z"));   // 22:00 Pacific
  s.msg("id-a", "id-bo"); s.adv(WAIT_MS); assert.equal(await s.M.flush(), 0, "night");
  s.set(Date.parse("2026-12-07T17:05:00Z"));   // 09:05
  assert.equal(await s.M.flush(), 1, "morning");
  for (const h of ["c", "d", "e"]) s.msg("id-a", "id-" + h);
  s.adv(WAIT_MS); assert.equal(await s.M.flush(), 2, "cap 3 a day");
  assert.equal(s.q("SELECT COUNT(*) n FROM push_msgq").get().n, 1, "the fourth waits");
  s.adv(86_400_000); assert.equal(await s.M.flush(), 1);
});
