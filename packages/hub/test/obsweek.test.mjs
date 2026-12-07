// MB order ret-caldera-obsidian-week-summary (12-06): "N new notes under your city this week" on the owner's city page
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const o = await build({ entryPoints: [new URL("../src/obsweek.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { owStats, owStore, owRow } = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
const DAY = 86_400_000, now = Date.parse("2026-12-06T12:00:00Z");
const page = d => `<html><script type="application/json" id="city-data">${JSON.stringify(d)}</script></html>`;
test("stats from the city page, weekly rise from snapshots, row variants", () => {
  assert.equal(owStats(page({ districts: [] }), now), null);   // no Underground: no row
  const gen = new Date(now - 2 * DAY).toISOString();
  const s = owStats(page({ generated: gen, under: { total: 40, nodes: [{ a: 1 }, { a: 5 }, { a: 6 }, { a: 30 }] } }), now);
  assert.deepEqual(s, { total: 40, recent: 2 });   // made 3 and 7 days ago count; 8 and 32 do not
  const db = new (process.getBuiltinModule("node:sqlite").DatabaseSync)(":memory:"), q = sql => db.prepare(sql), st = owStore(q);
  assert.equal(st.week("o1", { total: 30, recent: 0 }, now - 5 * DAY), 0);
  assert.equal(st.week("o1", { total: 34, recent: 1 }, now - 2 * DAY), 4);
  assert.equal(st.week("o1", { total: 40, recent: 2 }, now), 10);   // 40 - 30 (5 days ago)
  assert.equal(st.week("o1", { total: 41, recent: 0 }, now + 6 * DAY), 1);   // the oldest row in the window is 40 (rows 8+ days old drop out)
  let h = owRow(10, 40); assert.match(h, /<b>10 new notes<\/b> under your city this week/); assert.match(h, /40 in all/); assert.match(h, /href="#underground"/);
  assert.match(owRow(1, 0), /<b>1 new note<\/b>/); assert.doesNotMatch(owRow(1, 0), /in all/);
  h = owRow(0, 412); assert.match(h, /No new notes this week/); assert.match(h, /412 under your city/); assert.doesNotMatch(h, /See them/);
  assert.match(owRow(0, 0), /Notes you write in Obsidian show up under your city/);
});
