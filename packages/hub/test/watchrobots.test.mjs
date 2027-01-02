// cal-product-watch-robots-v1: robots that wear a browser name have their own number in the /world and /street watch counts
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { createHub } from "../dist/server.js";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/";
const chrome = v => `${MAC}${v}.0.0.0 Safari/537.36`;
const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
/** what a browser adds to the page's own fetch('/v1/gate/ev', {method:'POST', keepalive:true}) */
const PAGE = { "content-type": "text/plain", "sec-fetch-mode": "cors", "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty" };
const NOMODE = { "content-type": "text/plain" };

async function withHub(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-robots-")); let now = Date.parse("2027-01-02T20:00:00Z"), h, port;
  const start = async () => { h = createHub({ dataDir: dir, publicUrl: "http://hub.test", growthPoll: false, now: () => now, email: { send: async () => {} } }); port = await h.listen(0); };
  const ev = (body, ua, hd = PAGE) => new Promise((ok, no) => { const r = http.request({ port, host: "127.0.0.1", path: "/v1/gate/ev", method: "POST", headers: { ...hd, ...(ua ? { "user-agent": ua } : {}) } }, s => { s.resume(); s.on("end", () => ok(s.statusCode)); }); r.on("error", no); r.end(body); });
  await start();
  try { await fn({ ev, hub: () => h, day: n => { now += n * 86_400_000; }, restart: async () => { h.server.close(); await start(); } }); } finally { h.server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}

for (const [name, body, rep, view, table] of [["world", "world_v2:view", "worldWatch", "view", "world_watch"], ["street", "street_view", "streetWatch", "street_view", "street_watch"]]) {
  test(`${name}: each kind of browser goes to the right number; nothing is lost`, async () => {
    await withHub(async s => {
      const num = () => { const r = s.hub().admin[rep](1)[0]; return r ? [r[view], r.robots[view]] : [0, 0]; };
      const adds = async (ua, hd, want, why) => { const a = num(); assert.equal(await s.ev(body, ua, hd), 204); const b = num(); assert.deepEqual([b[0] - a[0], b[1] - a[1]], want, why); };
      await adds(chrome(145), PAGE, [1, 0], "the live page's own event is a person");
      await adds(chrome(99), PAGE, [0, 1], "Chrome 99 with normal headers"); await adds(chrome(119), PAGE, [0, 1], "Chrome 119"); await adds(chrome(120), PAGE, [1, 0], "Chrome 120");
      await adds(chrome(145), NOMODE, [0, 1], "a new Chrome without Sec-Fetch-Mode");
      for (const ua of [SAFARI, IPHONE, FIREFOX]) await adds(ua, PAGE, [1, 0], ua);
      // what was dropped before stays dropped: in no number
      await adds("Mozilla/5.0 (compatible; Googlebot/2.1)", PAGE, [0, 0], "a robot name"); await adds("", PAGE, [0, 0], "no browser name"); await adds(chrome(99), { ...PAGE, "sec-fetch-site": "cross-site" }, [0, 0], "another site");
      for (const t of [table, table + "_robots"]) assert.deepEqual(s.hub().db.prepare(`PRAGMA table_info(${t})`).all().map(x => x.name).filter(x => x !== "v"), ["day", "ev", "n"], "counts only");
    });
  });

  test(`${name}: a day is marked before, mixed or after; an old day keeps its number`, async () => {
    await withHub(async s => {
      await s.ev(body, chrome(145)); await s.ev(body, chrome(99));
      const db = s.hub().db; db.prepare(name === "world" ? "INSERT INTO world_watch VALUES ('2027-01-01',2,'view',16)" : "INSERT INTO street_watch VALUES ('2027-01-01','street_view',16)").run();
      s.day(1); await s.restart(); await s.ev(body, chrome(99));
      assert.deepEqual(s.hub().admin[rep](7).map(r => [r.day, r.robotRule, r[view], r.robots && r.robots[view]]), [["2027-01-03", "after", 0, 1], ["2027-01-02", "mixed", 1, 1], ["2027-01-01", "before", 16, null]]);
    });
  });
}

test("robots do not use up the daily limit of a person at the same address", async () => {
  await withHub(async s => {
    for (let i = 0; i < 105; i++) await s.ev("world_v2:view", chrome(145), NOMODE); await s.ev("world_v2:view", chrome(145));
    const [r] = s.hub().admin.worldWatch(1); assert.deepEqual([r.view, r.robots.view], [1, 100]);
  });
});
