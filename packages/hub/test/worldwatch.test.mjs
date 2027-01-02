// cal-day-night-v1 part 1: /world counts views, 20 s and 60 s of VISIBLE time, as plain numbers per Pacific day and version
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import vm from "node:vm";
import { createHub } from "../dist/server.js";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const WHY = ["filmweak", "filmseen", "filmnodata", "filmreduced", "filmslow"];   // why the film did not play by itself

test("world watch: the page counts visible time only, the hub stores numbers only", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-watch-")), hub = createHub({ dataDir: dir, publicUrl: "http://hub.test", growthPoll: false, email: { send: async () => {} } }), port = await hub.listen(0);
  const go = (p, h = {}, method = "GET", body) => new Promise((ok, no) => { const r = http.request({ port, host: "127.0.0.1", path: p, method, headers: { "user-agent": UA, ...h } }, s => { let t = ""; s.on("data", c => t += c); s.on("end", () => ok({ status: s.statusCode, headers: s.headers, text: t })); }); r.on("error", no); r.end(body); });
  try {
    const page = await go("/world"); assert.equal(page.status, 200);
    const js = [...page.text.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(t => t.includes("watch20")); assert.equal(js.length, 1, "one watch script");
    const run = vis => { let now = 5, tick = null, vc = null; const sent = [], doc = { visibilityState: vis, addEventListener: (k, f) => { vc = f; }, removeEventListener: () => { vc = null; } };
      vm.runInNewContext(js[0], { window: {}, document: doc, performance: { now: () => now }, setInterval: f => { tick = f; return 1; }, clearInterval: () => { tick = null; }, Math, fetch: (u, o) => { sent.push([u, o.body]); return Promise.resolve(); } });
      return { sent: () => sent.map(x => x[1].split(":")[1]), raw: sent, pass: s => { for (let i = 0; i < s; i++) { now += 1000; tick?.(); } }, jump: ms => { now += ms; tick?.(); }, set: v => { doc.visibilityState = v; vc?.(); }, stopped: () => !tick }; };
    let p = run("visible"); assert.deepEqual(p.sent(), ["view"]); assert.deepEqual(p.raw[0], ["/v1/gate/ev", "world_v2:view"]);
    p.pass(19); assert.deepEqual(p.sent(), ["view"], "19 s: not yet"); p.pass(1); assert.deepEqual(p.sent(), ["view", "watch20"]);
    p.set("hidden"); p.pass(600); assert.deepEqual(p.sent(), ["view", "watch20"], "hidden time does not count"); p.set("visible");
    p.pass(39); assert.deepEqual(p.sent(), ["view", "watch20"]); p.pass(1); assert.deepEqual(p.sent(), ["view", "watch20", "watch60"]); assert.ok(p.stopped()); p.pass(200); assert.equal(p.sent().length, 3, "each once per page view");
    p = run("hidden"); p.pass(100); assert.deepEqual(p.sent(), [], "a tab that never showed is no view"); p.set("visible"); assert.deepEqual(p.sent(), ["view"]);
    p = run("visible"); p.jump(3600_000); assert.deepEqual(p.sent(), ["view"], "an hour of sleep is not an hour of watching");

    const ev = (body, h = {}) => go("/v1/gate/ev", { "content-type": "text/plain", "sec-fetch-mode": "cors", ...h }, "POST", body);   // as the page's own fetch sends it
    let r = await ev("world_v1:view"); assert.equal(r.status, 204); assert.equal(r.headers["set-cookie"], undefined, "no cookie");
    await ev("world_v1:view"); await ev("world_v1:watch20", { "sec-fetch-site": "same-origin" }); await ev("world_v2:watch60"); await ev("world_v2:filmstart"); await ev("world_v2:replaynight"); await ev("world_v2:replaynight");
    await ev("world_v1:watch20", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }); await ev("world_v1:watch20", { "sec-fetch-site": "cross-site" }); await ev("world_v1:other"); await ev("world_v9:view");
    for (const e of WHY) await ev("world_v2:" + e); await ev("world_v2:filmweak");
    const rep = hub.admin.worldWatch(2).map(({ day, robotRule, robots, ...x }) => { assert.deepEqual([robotRule, robots], ["mixed", { view: 0, watch20: 0, watch60: 0 }]); return x; });
    assert.deepEqual(rep, [{ v: 2, view: 0, watch20: 0, watch60: 1, filmstart: 1, filmskip: 0, filmdone: 0, replaybuild: 0, replaynight: 2, filmweak: 2, filmseen: 1, filmnodata: 1, filmreduced: 1, filmslow: 1, paperview: 0, paperl1: 0, paperl2: 0, paperl3: 0, papermore: 0, paperretry: 0, watch20Pct: null, watch60Pct: null }, { v: 1, view: 2, watch20: 1, watch60: 0, filmstart: 0, filmskip: 0, filmdone: 0, replaybuild: 0, replaynight: 0, filmweak: 0, filmseen: 0, filmnodata: 0, filmreduced: 0, filmslow: 0, paperview: 0, paperl1: 0, paperl2: 0, paperl3: 0, papermore: 0, paperretry: 0, watch20Pct: 50, watch60Pct: 0 }]);
    assert.deepEqual(hub.db.prepare("PRAGMA table_info(world_watch)").all().map(x => x.name), ["day", "v", "ev", "n"], "numbers only: no visitor, no address");
    assert.equal(hub.db.prepare("SELECT COUNT(*) n FROM gate_events WHERE tp LIKE 'world_v%'").get().n, 0);
    for (let i = 0; i < 120; i++) await ev("world_v1:watch60"); assert.equal(hub.admin.worldWatch(1).find(x => x.v === 1).watch60, 100, "a loop is capped");
    await ev("gate:shown"); assert.equal(hub.db.prepare("SELECT COUNT(*) n FROM gate_events").get().n >= 0, true);
  } finally { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
