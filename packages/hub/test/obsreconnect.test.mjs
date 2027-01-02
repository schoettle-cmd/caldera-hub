// engine action ret-caldera-obsidian-reconnect-mail (12-07): one mail per member whose vault went quiet 7-60 days
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const o = await build({ entryPoints: [new URL("../src/obsreconnect.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { obsModule } = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const DAY = 86_400_000, T = Date.parse("2026-12-07T12:00:00Z"), ago = d => new Date(T - d * DAY).toISOString();

function setup() {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  q("CREATE TABLE profiles (id TEXT, handle TEXT, updated TEXT)").run(); q("CREATE TABLE member_days (owner TEXT, day TEXT, via TEXT, PRIMARY KEY (owner, day))").run();
  const sent = [], counts = [], reach = new Set(["a", "b", "c", "e", "mike"]);
  const m = obsModule({ q, founderId: () => "mike", send: async (id, h, d) => { if (!reach.has(id)) return false; sent.push([h, d]); return true; }, count: (o, st, d) => counts.push([o, st, d]), now: () => T });
  const add = (id, updated, obsDay) => { q("INSERT INTO profiles VALUES (?,?,?)").run(id, id, updated); if (obsDay != null) q("INSERT INTO member_days VALUES (?,?,'obsidian')").run(id, ago(obsDay).slice(0, 10)); };
  return { m, q, sent, counts, add };
}

test("due: vault members quiet 7-60 days; not active ones, never-vault ones, long-gone ones or the founder", () => {
  const s = setup();
  s.add("a", ago(10), 10);     // quiet 10 days: due
  s.add("b", ago(2), 12);      // page updated 2 days ago: still syncing
  s.add("c", ago(90), 90);     // gone 90 days: no
  s.add("d", ago(20), null);   // never had a vault: no
  s.add("mike", ago(10), 10);  // founder: no
  s.add("e", ago(30), 30);
  assert.deepEqual(s.m.due().map(x => x.id), ["a", "e"]);
  s.m.seen("a"); assert.deepEqual(s.m.due().map(x => x.id), ["e"], "the plugin talked today");
});

test("sweep: once per member ever, unreachable members marked too, event logged with the days", async () => {
  const s = setup(); s.add("a", ago(9), 9); s.add("x", ago(8), 8);   // x has no address
  assert.equal(await s.m.sweep(), 1); assert.deepEqual(s.sent, [["a", 8]], "days counted from the end of the last sync day");
  assert.deepEqual(s.counts, [["a", "ret_cal_obsidian_reconnect", "8"]]);
  assert.equal(await s.m.sweep(), 0, "never twice"); assert.equal(s.q("SELECT COUNT(*) n FROM obs_reconnect").get().n, 2);
});

test("the mail is released (2027-01-01): not on hold; the ended hello mail stays on hold", async () => {
  const { HELD } = await import("../dist/server.js"); const was = process.env.CALDERA_HOLD_OFF; delete process.env.CALDERA_HOLD_OFF;
  try { assert.equal(HELD("obsidian-reconnect-mail"), false); assert.equal(HELD("first-hello-mail"), true); } finally { if (was !== undefined) process.env.CALDERA_HOLD_OFF = was; }
});
