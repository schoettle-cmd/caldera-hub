// daily feature conv-caldera-sample-city-hero (12-06): the homepage tile shows a rotating public member city
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const out = await build({ entryPoints: [new URL("../src/homehero.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { heroSwap, heroPick } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const page = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site/index.html"), "utf8");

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
