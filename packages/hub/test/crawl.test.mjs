// Studio order cal-product-crawl-focus-v1 + cal-growth-agent-indexnow-v1 (12-18): /agents, /agents.md, /leaderboard and agent battle
// pages in the sitemap; robots Disallow /join/go in every group; IndexNow key file and pings (changed URLs, once per URL per day).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";
import { createHub } from "../dist/server.js";

const src = new URL("../src/", import.meta.url).pathname, site = fileURLToPath(new URL("../../site/", import.meta.url));
const o = await build({ stdin: { contents: 'export * as IX from "./indexnow";', resolveDir: src, loader: "ts" }, bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { IX } = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
const dirs = []; after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

test("robots.txt: Disallow /join/go in every group, every other line kept", () => {
  const r = fs.readFileSync(path.join(site, "robots.txt"), "utf8"), groups = r.split(/\n(?=User-agent:)/).filter(g => g.startsWith("User-agent:"));
  assert.equal(groups.length, 19); for (const g of groups) assert.ok(g.includes("\nDisallow: /join/go\n") && g.includes("\nDisallow: /messages\n") && g.includes("\nDisallow: /auth/\n"), g.split("\n")[0]);
  assert.ok(r.includes("Sitemap: https://caldera.social/sitemap.xml") && r.includes("Sitemap: https://caldera.social/sitemap-profiles.xml"));
});

test("IndexNow: key kept, new and changed URLs only, once per URL per day, count + status logged, no other host", async () => {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql); q("CREATE TABLE hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
  let t = Date.parse("2026-12-18T20:00:00Z"), urls = [{ loc: "https://caldera.social/agents", mod: "2026-12-18" }, { loc: "https://caldera.social/a/x/2026-12-18", mod: "2026-12-18" }, { loc: "https://other.test/x", mod: "2026-12-18" }];
  const sent = []; let status = 200;
  const ix = IX.indexNow({ q, pub: () => "https://caldera.social", urls: () => urls, post: async b => { sent.push(b); return status; }, now: () => t });
  assert.match(ix.key(), /^[0-9a-f]{32}$/); assert.equal(ix.keyFile(`/${ix.key()}.txt`), ix.key()); assert.equal(ix.keyFile("/nope.txt"), null);
  assert.deepEqual(await ix.ping(), { n: 2, status: 200 });
  assert.equal(sent[0].host, "caldera.social"); assert.equal(sent[0].keyLocation, `https://caldera.social/${ix.key()}.txt`); assert.deepEqual(sent[0].urlList, urls.slice(0, 2).map(u => u.loc));
  assert.deepEqual(await ix.ping(), { n: 0, status: 0 }, "nothing new");
  urls = [...urls, { loc: "https://caldera.social/a/y/2026-12-18", mod: "2026-12-18" }]; urls[0] = { ...urls[0], mod: "2026-12-19" };
  assert.deepEqual(await ix.ping(), { n: 1, status: 200 }, "the new battle page; /agents changed but was sent today"); assert.deepEqual(sent[1].urlList, ["https://caldera.social/a/y/2026-12-18"]);
  t += 86400_000; assert.deepEqual(await ix.ping(), { n: 1, status: 200 }, "next day: the changed /agents"); assert.deepEqual(sent[2].urlList, ["https://caldera.social/agents"]);
  urls.push({ loc: "https://caldera.social/z", mod: "2026-12-19" }); status = 429; assert.deepEqual(await ix.ping(), { n: 1, status: 429 }); assert.deepEqual(ix.due(), ["https://caldera.social/z"], "a failed ping is tried again");
  assert.deepEqual(ix.log().map(r => [r.n, r.status]), [[1, 429], [1, 200], [1, 200], [2, 200]]);
  assert.ok(q("SELECT tag FROM indexnow_log").all().every(r => r.tag === "cal-growth-agent-indexnow-v1"));
  const ix2 = IX.indexNow({ q, pub: () => "https://caldera.social", urls: () => [], post: async () => 200 }); assert.equal(ix2.key(), ix.key(), "the same key after a restart");
});

test("live hub: sitemap has /agents, /agents.md, /leaderboard; the key file is served; noindex member pages stay out", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-crawl-")); dirs.push(d);
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "https://hub.test", githubFetch: async () => new Response("[]", { status: 200 }), growthPoll: false, email: { send: async () => {} }, indexNowPost: async () => 200 });
  const base = "http://127.0.0.1:" + await h.listen(0);
  try {
    const x = await (await fetch(base + "/sitemap-profiles.xml")).text();
    for (const u of ["/agents", "/agents.md", "/leaderboard"]) assert.ok(x.includes(`<loc>https://hub.test${u}</loc>`), u);
    assert.ok(/<url><loc>https:\/\/hub\.test\/agents<\/loc><lastmod>\d{4}-\d\d-\d\d<\/lastmod><\/url>/.test(x));
    assert.ok(!x.includes("/join/go"));
    const k = h.db.prepare("SELECT v FROM hub_meta WHERE k='indexnow_key'").get().v;
    const r = await fetch(`${base}/${k}.txt`); assert.equal(r.status, 200); assert.equal(await r.text(), k);
    assert.notEqual((await fetch(`${base}/${"0".repeat(32)}.txt`)).status, 200);
  } finally { h.server.closeAllConnections?.(); h.server.close(); }
});
