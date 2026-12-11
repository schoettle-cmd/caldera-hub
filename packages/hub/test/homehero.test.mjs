// The hero tests (home2, pb1, heroSwap, ghButton) run on the old homepage, kept as a fixture: the battle home (cal-product-home-battle-v1,
// 12-11) has no hh-try hero, so on the live page these tests no-op and every visitor gets control.
// daily feature conv-caldera-sample-city-hero (12-06): the homepage tile shows a rotating public member city
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const out = await build({ entryPoints: [new URL("../src/homehero.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { heroSwap, heroPick, ghButton } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const page = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/home-old/index.html"), "utf8");

test("heroSwap: tile shows the member, caption names them, box carries hero=sample", () => {
  const s = heroSwap(page, { handle: "ada-l", name: "Ada <L>" });
  assert.ok(s.includes('href="/c/ada-l?tp=hero"'));
  assert.ok(s.includes('src="/@ada-l/card.png"') && s.includes('src="/@ada-l/city.html#mini"'));
  assert.ok(s.includes("This is @ada-l. Type your GitHub username to see yours."));
  assert.ok(s.includes("Ada &lt;L&gt;") && !s.includes("Ada <L>"));
  assert.ok(s.includes('<input type="hidden" name="hero" value="sample">'));
  assert.ok(!s.includes('<a class="hh-city" href="/@mike/city.html"'));
  // the message test's swap targets are untouched
  for (const t of ['<h1>The social network for GitHub and Obsidian.</h1>', 'class="eyebrow"', 'class="lead"']) assert.ok(s.includes(t));
});
test("heroSwap: no pick, a bad handle or an edited page leave the page as it is", () => {
  assert.equal(heroSwap(page, null), page);
  assert.equal(heroSwap(page, { handle: "<x>" }), page);
  assert.equal(heroSwap("<p>no tile</p>", { handle: "ada" }), "<p>no tile</p>");
});
test("heroPick: stable per seed, spreads across members", () => {
  const c = ["a", "b", "c", "d", "e"].map(handle => ({ handle }));
  assert.equal(heroPick([], "x"), null);
  assert.equal(heroPick(c, "v1|2026-12-06"), heroPick(c, "v1|2026-12-06"));
  const seen = new Set(); for (let i = 0; i < 50; i++) seen.add(heroPick(c, "v" + i).handle);
  assert.ok(seen.size >= 4);
});

// order conv-caldera-github-no-typing (12-06): "Use my GitHub" beside the typed box
import os from "node:os";
import { createHub } from "../dist/server.js";
const ARM_TARGETS = ['<div class="eyebrow">Free and open source / GitHub + Obsidian</div>', "<h1>The social network for GitHub and Obsidian.</h1>", '<p class="fine consent" style="margin-top:8px">By signing up you agree'];
test("ghButton: inside the box after the input row, once; the typed box and every test target stay", () => {
  const g = ghButton(page);
  assert.match(g, /<\/span><div class="gb"><span class="gb-or">or<\/span><a class="gb-btn" href="\/auth\/github\?tp=ghbtn" rel="nofollow" data-gb>[\s\S]*?<\/div><\/form><script>/);
  for (const t of ARM_TARGETS) assert.ok(g.includes(t), t);
  assert.ok(g.includes('<input id="hh-u" name="u"') && g.includes("Show my city &rarr;"));
  assert.equal(ghButton(g), g, "never twice");
  assert.equal(ghButton("<html></html>"), "<html></html>");
  assert.ok(ghButton(heroSwap(page, { handle: "ana" })).includes('name="hero" value="sample"'), "works with the sample hero");
});
test("home over HTTP: visitors see the button (cal_gh_btn_view); the tap is counted and marks the browser", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-gb-")), site = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/home-old");
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "http://hub.test", growthPoll: false });
  const base = "http://127.0.0.1:" + await h.listen(0), UA = { "user-agent": "Mozilla/5.0 (Macintosh) Safari/605.1" };
  try {
    const html = await (await fetch(base + "/", { headers: UA })).text();
    assert.ok(html.includes('class="gb-btn"'));
    const r = await fetch(base + "/auth/github?tp=ghbtn", { headers: UA, redirect: "manual" });
    assert.match(String(r.headers.get("set-cookie")), /cal_ghbtn=1/);
    const steps = h.db.prepare("SELECT step FROM funnel_events").all().map(x => x.step);
    assert.ok(steps.includes("cal_gh_btn_view") && steps.includes("cal_gh_btn_tap"), steps.join());
  } finally { h.server.close(); fs.rmSync(d, { recursive: true, force: true }); }
});
