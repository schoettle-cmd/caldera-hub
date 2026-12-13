// Studio order cal-growth-agent-record-ref-v1: the Share button on /a/<handle>/<date> gives the clean record URL with one ref
// of the page owner; og:url and canonical stay clean; a first visit from that link counts once, source "card".
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

const src = new URL("../src/", import.meta.url).pathname;
const o = await build({ stdin: { contents: 'export * as AG from "./agentbattle"; export * as RC from "./refcount";', resolveDir: src, loader: "ts" }, bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { AG, RC } = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));

const db = new DatabaseSync(":memory:"); const q = sql => db.prepare(sql);
q("CREATE TABLE profiles (id TEXT PRIMARY KEY, handle TEXT)").run(); q("CREATE TABLE member_days (day TEXT, owner TEXT)").run();
q("INSERT INTO profiles VALUES ('p-ax','ax')").run();
let t = Date.parse("2026-12-13T18:00:00Z");
const ctr = RC.refCounter({ q, ipOf: () => "198.51.100.7", idOf: h => (q("SELECT id FROM profiles WHERE handle=?").get(h) || {}).id || null, memberOf: () => null, now: () => t });
const ref = ctr.refOf("ax");
const view = { state: "before", handle: "ax", date: "2026-12-13", dateLong: "Sunday, 13 December 2026", agent: "Claude Code", note: null, moves: [], result: null,
  record: { w: 0, l: 0 }, replay: "/world?view=battle", url: "https://hub.test/a/ax/2026-12-13", card: "https://hub.test/a/ax/2026-12-13.png", signedIn: false, battleAt: t + 3600_000 };

test("share link: clean record URL, exactly one owner ref, an old ref replaced, other query parts and the hash dropped", () => {
  assert.match(ref, /^[0-9a-f]{12}$/);
  assert.equal(AG.shareUrl(view), `https://hub.test/a/ax/2026-12-13?ref=${ref}`);
  const u = AG.shareUrl({ ...view, url: "https://hub.test/a/ax/2026-12-13?ref=0123456789ab&from=x#top" });
  assert.equal(u, `https://hub.test/a/ax/2026-12-13?ref=${ref}`); assert.equal(u.match(/ref=/g).length, 1);
  assert.equal(AG.shareUrl({ ...view, handle: "nobody" }), "https://hub.test/a/ax/2026-12-13", "unknown owner: clean link, no ref");
});

test("page: the Share button carries the ref link; og:url and canonical stay clean; no visible change", () => {
  const html = AG.agentPageHtml(view);
  assert.match(html, new RegExp(`data-ap-share data-ap-url="https://hub\\.test/a/ax/2026-12-13\\?ref=${ref}"`));
  assert.match(html, /property="og:url" content="https:\/\/hub\.test\/a\/ax\/2026-12-13">/);
  assert.match(html, /rel="canonical" href="https:\/\/hub\.test\/a\/ax\/2026-12-13">/);
  assert.equal(html.match(/[?&]ref=/g).length, 1, "the ref is only on the Share button");
  assert.match(html, /getAttribute\('data-ap-url'\)/);
  assert.match(html, />[^<]*Share<\/button>/);
});

test("a first visit from the shared /a/ link counts once, source card", () => {
  const url = new URL(AG.shareUrl(view));
  assert.deepEqual(RC.refLink(url), { src: "card", handle: "" });
  const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
  const page = { method: "GET", headers: { "user-agent": ua, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "cross-site" } };
  const asset = { method: "GET", headers: { "user-agent": ua, "sec-fetch-mode": "no-cors", "sec-fetch-dest": "style", "sec-fetch-site": "same-origin" } };
  const css = new URL("https://hub.test/style.css");
  ctr.hit(page, url); assert.equal(ctr.stats(1).days[0].ref_first_visit.card, 0, "no follow-up yet: a scanner does not count");
  ctr.hit(asset, css); assert.equal(ctr.stats(1).days[0].ref_first_visit.card, 1);
  ctr.hit(page, url); ctr.hit(asset, css); assert.equal(ctr.stats(1).days[0].ref_first_visit.card, 1, "same browser, same day: once");
  assert.ok(!JSON.stringify(ctr.stats(1)).includes(ref), "counts only");
});
