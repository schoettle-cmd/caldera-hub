// cal-product-world-still-first-v1: /world shows a still picture of the map until the first live frame
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createHub } from "../dist/server.js";

const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-wst-")); dirs.push(d);
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "http://hub.test", githubFetch: async () => new Response("{}", { status: 404 }), growthPoll: false, email: { send: async () => {} } });
  return { h, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
const mod = async f => { const r = await build({ entryPoints: [path.join(here, "../src", f)], bundle: true, format: "esm", platform: "node", write: false, packages: "external", loader: { ".css": "text" } }); return import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64")); };

test("/world has the four pictures as cached files, before the scripts; the embed has none", async () => {
  const b = await boot(); try {
    const html = await (await fetch(b.base + "/world")).text(), urls = [...new Set(html.match(/\/assets\/w\/[0-9a-f]{16}\.webp/g))];
    assert.equal(urls.length, 4);
    for (const u of urls) {
      const r = await fetch(b.base + u, { headers: { "accept-encoding": "br" } }), t = Buffer.from(await r.arrayBuffer());
      assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/webp"); assert.equal(r.headers.get("content-encoding"), null);
      assert.equal(r.headers.get("cache-control"), "public, max-age=31536000, immutable"); assert.equal(t.toString("latin1", 8, 12), "WEBP"); assert.ok(t.length <= 50 * 1024);
    }
    assert.ok(html.indexOf("CALDERA_STILL=") < html.indexOf("CALDERA_STILL_IN=go"), "the picture is asked for before the scripts");
    assert.doesNotMatch(html, /<link rel="preload" as="(script|fetch)"/, "no script or data shares the line with the picture");
    const st = html.indexOf('class="c-stage" id="stage"'); assert.ok(html.indexOf('id="w-still"') > st && html.indexOf('id="w-still"') < html.indexOf("<canvas", st));
    assert.match(html, /Still picture &middot; live map loading/);
    assert.equal((await fetch(b.base + "/assets/w/0123456789abcdef.webp")).status, 404);
    const e = await (await fetch(b.base + "/world?view=battle&embed=1&replay=1")).text(); assert.doesNotMatch(e, /\.webp|w-still|w-wait/); assert.match(e, /w-loading/); assert.match(e, /<link rel="preload" as="fetch"/, "no picture: the embed asks for all at once");
  } finally { b.stop(); }
});

test("the tone: the sky the person chose, else the time in California", async () => {
  const W = await mod("world.ts"), tone = new Function("return (" + W.STILL_TONE_JS + ")")();
  const at = (h, m) => new Date(Date.UTC(2026, 11, 31, h + 8, m));   // PST
  assert.deepEqual([[7, 29], [7, 30], [18, 9], [18, 10], [0, 5]].map(([h, m]) => tone("", at(h, m))), ["night", "day", "day", "night", "night"]);
  assert.equal(tone("auto", at(12, 0)), "day"); assert.equal(tone("", new Date(Date.UTC(2026, 6, 1, 14, 30))), "day", "summer time");
  for (const k of ["day", "dawn"]) assert.equal(tone(k, at(23, 0)), "day");
  for (const k of ["night", "evening", "dusk", "grid"]) assert.equal(tone(k, at(12, 0)), "night");
});

/** the loader in a small stand-in page, with a clock the test moves */
async function page({ fetchOk = true, hidden = false } = {}) {
  const W = await mod("world.ts"), added = [], cls = new Set(["w-wait"]), on = {}, win = {}, timers = new Map(); let id = 0;
  const node = () => ({ removed: false, innerHTML: "", style: { v: {}, setProperty(k, v) { this.v[k] = v; } }, remove() { this.removed = true; } });
  const still = node(), cap = node(), sweep = node();
  const document = { hidden, documentElement: { classList: { add: c => cls.add(c), remove: (...c) => c.forEach(x => cls.delete(x)) } }, createElement: () => ({}), body: { appendChild: e => added.push(e) },
    getElementById: i => ({ "w-still": still, "w-cap": cap })[i], querySelector: () => sweep, addEventListener: (k, f) => { on[k] = f; } };
  const fire = ms => { for (const [k, t] of [...timers]) if (t.ms === ms) { timers.delete(k); t.f(); } };
  new Function("document", "window", "fetch", "console", "setTimeout", "clearTimeout", "matchMedia", W.worldLoader("/d.json", ["/map.js", "/c.js"], 0, true))(
    document, win, async () => ({ ok: fetchOk, status: 500, json: async () => ({ c: {} }) }), { error() {} }, (f, ms) => (timers.set(++id, { f, ms }), id), i => timers.delete(i), () => ({ matches: false }));
  await new Promise(r => setTimeout(r, 20));
  return { document, cls, on, still, cap, sweep, timers, fire, js: added.filter(e => e.src) };
}
test("the live map takes over at its first frame, not when its script ran", async () => {
  const p = await page(); p.js[0].onload(); p.js[1].onload(); assert.ok(p.cls.has("w-wait")); assert.equal([...p.timers.values()][0].ms, 20000);
  p.on["caldera:firstframe"]({ detail: { z: .16 } }); assert.ok(!p.cls.has("w-wait")); assert.equal(p.still.style.v["--w-still-s"], 2);
  assert.ok(!p.still.removed); p.fire(420); assert.ok(p.still.removed && p.cap.removed && p.sweep.removed); assert.equal(p.timers.size, 0, "no late failure");
});
test("no live map: the page says so and keeps the picture; a late first frame still wins", async () => {
  const p = await page(); p.js[1].onload(); p.fire(20000); assert.ok(p.cls.has("w-fail")); assert.match(p.cap.innerHTML, /^Live map did not load\.<a href="">Reload<\/a>$/); assert.ok(!p.still.removed);
  p.on["caldera:firstframe"]({}); assert.ok(!p.cls.has("w-fail") && !p.cls.has("w-wait"));
  const s = await page(); assert.ok(!s.js[1].onerror, "another script that fails is not a map failure"); s.js[0].onerror(); assert.ok(s.cls.has("w-fail"));
  assert.ok((await page({ fetchOk: false })).cls.has("w-fail"), "no city data");
});
test("a hidden tab draws no frame, so it does not count to the failure", async () => {
  const p = await page({ hidden: true }); p.js[1].onload(); assert.equal(p.timers.size, 0);
  p.document.hidden = false; p.on.visibilitychange(); assert.equal(p.timers.size, 1); p.document.hidden = true; p.on.visibilitychange(); assert.equal(p.timers.size, 0);
});
test("the map engine tells the page about its first frame, one time, in both drawing paths", async () => {
  const js = (await mod("world.ts")).WORLD_SCRIPTS.find(s => s.includes("function firstFrame()"));
  assert.ok(js); assert.equal(js.split("firstFrame()").length - 1, 3); assert.match(js, /if\(FIRSTF\|\|LOST\)return;FIRSTF=true/);
});

test("while the map loads, the status line is at the top of the map and the tool buttons are hidden", async () => {
  const src = await (await import("node:fs/promises")).readFile(new URL("../src/world.ts", import.meta.url), "utf8");
  assert.match(src, /\.w-cap\{position:absolute;left:10px;top:52px;/, "below the World | Battle switch, on the first screen");
  assert.match(src, /html\.w-fail \.w-cap\{top:10px;/, "the switch is hidden after a failure");
  assert.match(src, /html\.w-wait \.c-tools\{visibility:hidden\}/);
});

// cal-product-world-still-round2-v1
test("the data and scripts are asked for when the picture is in, or after a short time; one time only", async () => {
  const W = await mod("world.ts"), code = W.preloadAfterStill("/d.json", [["/map.js", 0], ["/c.js", 1]]);
  const run = state => { const links = [], win = { ...state }; let t; const document = { createElement: () => ({ setAttribute(k, v) { this[k] = v; } }), head: { appendChild: l => links.push(l) } };
    new Function("window", "document", "setTimeout", code)(win, document, (f, ms) => { t = { f, ms }; }); return { links, win, t }; };
  const a = run({}); assert.equal(a.links.length, 0); assert.ok(a.t.ms > 0 && a.t.ms <= 400, "a slow picture does not hold the live map");
  a.win.CALDERA_STILL_IN(); assert.deepEqual(a.links.map(l => [l.rel, l.as, l.href, l.fetchpriority, l.crossOrigin]), [["preload", "fetch", "/d.json", undefined, "anonymous"], ["preload", "script", "/map.js", undefined, undefined], ["preload", "script", "/c.js", "low", undefined]]);
  a.t.f(); assert.equal(a.links.length, 3);
  const b = run({}); b.t.f(); assert.equal(b.links.length, 3, "the time limit alone starts them");
  assert.equal(run({ CALDERA_STILL_IN: 1 }).links.length, 3, "the picture was already in");
});
