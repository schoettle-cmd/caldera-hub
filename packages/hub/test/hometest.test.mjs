// The hero tests (home2, pb1, heroSwap, ghButton) run on the old homepage, kept as a fixture: the battle home (cal-product-home-battle-v1,
// 12-11) has no hh-try hero, so on the live page these tests no-op and every visitor gets control.
// Homepage message test (home2, 10 arms): every arm serves, swaps only the hero copy, each view is recorded per arm,
// crawlers get control and are not counted.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";
import { after as __afterAll } from "node:test";
const __tmpDirs = [];
const __mkdtemp = (p) => { const d = fs.mkdtempSync(p); __tmpDirs.push(d); return d; };
__afterAll(() => { for (const d of __tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });   // temp hubs are removed after the file's tests, even when one fails
const HEADS = { a: "The social network for GitHub and Obsidian.", b: "Show your work as a living city.", c: "Your GitHub, as a city.", d: "Find developers, designers and partners by their real work.", e: "Watch your AI agents build, live.", f: "Meet developers by what they actually build.", g: "Find your next co-founder by what they've built.", h: "What does your code look like as a city?", i: "Find designers and developers who show the work.", j: "Connect with the people making what you care about." };

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures/home-old");
let hub, base, dir;
const NAV = { "sec-fetch-mode": "navigate", "sec-fetch-site": "none", accept: "text/html" };
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
before(async () => {
  dir = __mkdtemp(path.join(os.tmpdir(), "caldera-home-"));
  hub = createHub({ dataDir: dir, siteDir: site, publicUrl: "http://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
});
after(() => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("home2: only kept arm h serves (round 3 ended FLAT, b48fdad), views recorded per arm", async () => {
  const seen = {};
  for (let i = 0; i < 160; i++) {
    const r = await fetch(base + "/", { headers: { ...NAV, "user-agent": CHROME + " v" + i } });
    assert.equal(r.status, 200); assert.equal(r.headers.get("cache-control"), "private, max-age=0");
    const h = await r.text();
    assert.match(h, /<title>Caldera - the social network for GitHub and Obsidian<\/title>/);   // SEO unchanged
    assert.match(h, /href="\/join\?tp=home"/); assert.match(h, /action="\/gh"/);                 // same sign-up paths
    const arm = Object.keys(HEADS).filter(k => h.includes("<h1>" + HEADS[k] + "</h1>"));
    assert.equal(arm.length, 1, "exactly one headline"); seen[arm[0]] = (seen[arm[0]] || 0) + 1;
    if (arm[0] === "b") assert.match(h, /Build your city, two ways\./); else assert.match(h, /Two doors, one network\./);
  }
  assert.deepEqual(Object.keys(seen).sort(), ["h"], JSON.stringify(seen));   // round 3 ended FLAT: h kept, j off (b48fdad)
  const rows = Object.fromEntries(hub.db.prepare("SELECT step, COUNT(*) n FROM funnel_events WHERE step LIKE 'h2-%' OR step LIKE 'view%' GROUP BY step").all().map(r => [r.step, r.n]));
  for (const k of Object.keys(seen)) assert.equal(rows["h2-" + k], seen[k], k);
  assert.equal((rows.view || 0) + (rows.view_filtered || 0), 160);   // Node's fetch can't send a browser's Sec-Fetch navigation, so these land as view_filtered (people-only views, 2026-11-03)
});

test("home2: crawlers always get control and are not counted", async () => {
  const before = hub.db.prepare("SELECT COUNT(*) n FROM funnel_events").get().n;
  for (let i = 0; i < 6; i++) {
    const h = await (await fetch(base + "/", { headers: { "user-agent": "Googlebot/2.1 x" + i } })).text();
    assert.match(h, /<h1>The social network for GitHub and Obsidian\.<\/h1>/);
  }
  assert.equal(hub.db.prepare("SELECT COUNT(*) n FROM funnel_events").get().n, before);
});

test("pb1: b drops the hero button, keeps sign-up and consent, both arms counted, bots get control", async () => {
  const realSite = fileURLToPath(new URL("fixtures/home-old/", import.meta.url));
  const dataDir = __mkdtemp(path.join(os.tmpdir(), "caldera-pb1-"));
  const h = createHub({ dataDir, siteDir: realSite, publicUrl: "http://hub.test", limits: { newProfilesPerDay: 100 } });
  try {
    const base2 = "http://127.0.0.1:" + await h.listen(0);
    const CH = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
    const seen = { a: 0, b: 0 };
    for (let i = 0; i < 30; i++) {
      const page = await (await fetch(base2 + "/", { headers: { "sec-fetch-mode": "navigate", "sec-fetch-site": "none", ...(i % 2 ? { "sec-fetch-user": "?1" } : {}), accept: "text/html", "user-agent": CH + " p" + i } })).text();
      assert.match(page, /Show my city/);
      if (page.includes('class="cta hh-cta"')) seen.a++; else { seen.b++; assert.match(page, />Or sign up<\/a>\. By signing up you agree/); }
    }
    assert.ok(seen.a && seen.b, "both arms served: the hero still matches the swap");
    const rows = Object.fromEntries(h.db.prepare("SELECT step, COUNT(*) n FROM funnel_events WHERE step LIKE 'pb-%' GROUP BY step").all().map(r => [r.step, r.n]));
    assert.equal(rows["pb-a"], seen.a); assert.equal(rows["pb-b"], seen.b);
    // human views (Growth Conversion 11-03): only the navigations a person activated (Sec-Fetch-User ?1), half of the 30
    assert.equal((rows["pb-a-h"] || 0) + (rows["pb-b-h"] || 0), 15);
    const bot = await (await fetch(base2 + "/", { headers: { "user-agent": "Googlebot/2.1" } })).text();
    assert.match(bot, /class="cta hh-cta"/);
  } finally { h.server.close(); fs.rmSync(dataDir, { recursive: true, force: true }); }
});
