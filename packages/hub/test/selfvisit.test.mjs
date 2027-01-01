import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createHub } = require("../dist/server.js");

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const NAV = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
async function hub() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "selfv-")), site = path.join(d, "site"); fs.mkdirSync(site);
  fs.writeFileSync(path.join(site, "index.html"), "<html><body><!--hb2-copy-->home</body></html>");
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "https://caldera.social", trustProxy: true, githubFetch: async () => new Response("[]", { status: 200 }), growthPoll: false, email: { send: async () => {} } });
  const base = "http://127.0.0.1:" + await h.listen(0);
  const get = async (ip, headers = {}, p = "/") => { const { request } = await import("node:http");
    return new Promise((ok, no) => request(base + p, { headers: { "user-agent": UA, "x-real-ip": ip, ...NAV, ...headers } }, r => { let b = ""; r.on("data", x => b += x).on("end", () => ok({ status: r.statusCode, body: b })); }).on("error", no).end()); };
  const rows = () => h.db.prepare("SELECT day, vid, step, detail FROM funnel_events ORDER BY step").all();
  return { h, get, rows, close: () => { h.server.closeAllConnections?.(); h.server.close(); fs.rmSync(d, { recursive: true, force: true }); } };
}
const count = (rows, s) => rows.filter(r => r.step === s).length;

test("a home hit from one of our other sites without a cookie is crawl_self, and the page is the same", async () => {
  const { get, rows, close } = await hub();
  try {
    const plain = await get("192.0.2.1");
    const base = [count(rows(), "view"), count(rows(), "cal_home_battle_v1_view")];
    assert.deepEqual(base, [1, 1], "a plain visit is one view and one test view");
    const robot = await get("192.0.2.2", { referer: "https://www.iconsai.com/" });
    assert.equal(robot.status, 200); assert.equal(robot.body, plain.body);
    assert.deepEqual([count(rows(), "view"), count(rows(), "cal_home_battle_v1_view")], base, "no view, no test view");
    assert.deepEqual(rows().filter(r => r.step === "crawl_self").map(r => r.detail), ["iconsai.com"]);
    await get("192.0.2.3", { referer: "https://iconsai.com/", cookie: "a=1" });
    await get("192.0.2.4", { referer: "https://news.ycombinator.com/" });
    await get("192.0.2.5", { referer: "https://caldera.social/world" });
    await get("192.0.2.6", { referer: "https://iconsai.com.example.org/" });
    assert.equal(count(rows(), "view"), base[0] + 4, "a cookie, an outside source and our own page stay views");
    assert.equal(count(rows(), "crawl_self"), 1);
  } finally { close(); }
});

test("self-visits: stored one-hit visits leave the counts, no row is deleted, a real visitor stays", async () => {
  const { h, get, rows, close } = await hub();
  try {
    await get("192.0.2.10"); await get("192.0.2.11"); await get("192.0.2.12");
    const before = rows(), n = before.length, now = new Date();
    const at = `${String(now.getUTCDate()).padStart(2, "0")}/${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][now.getUTCMonth()]}/${now.getUTCFullYear()}:${now.toISOString().slice(11, 19)} +0000`;
    const line = (ip, p, ref) => `${ip} - - [${at}] "GET ${p} HTTP/1.1" 200 100 "${ref}" "${UA}"`;
    const log = [line("192.0.2.10", "/", "https://iconsai.com/"), line("192.0.2.11", "/", "https://iconsai.com/"), line("192.0.2.11", "/site.js", "https://caldera.social/"), line("192.0.2.12", "/", "-"), "broken"];
    const dry = h.admin.selfVisits(log, false);
    assert.equal(dry.visitors, 1); assert.equal(dry.written, 0); assert.deepEqual(rows(), before);
    const r = h.admin.selfVisits(log, true);
    assert.equal(r.written, 1); assert.equal(rows().length, n, "no row deleted");
    assert.equal(h.db.prepare("SELECT COUNT(*) n FROM funnel_events e WHERE step='view' AND NOT EXISTS (SELECT 1 FROM flow_excluded x WHERE x.day=e.day AND x.vid=e.vid AND x.why='count list')").get().n, 2);
    assert.ok(h.db.prepare("SELECT vid FROM funnel_events e WHERE EXISTS (SELECT 1 FROM flow_excluded x WHERE x.day=e.day AND x.vid=e.vid)").all().every(x => x.vid[0] === "r"), "the re-key after 14 days leaves it alone");
    assert.equal(h.admin.selfVisits(log, true).written, 0, "a second run changes nothing");
  } finally { close(); }
});
