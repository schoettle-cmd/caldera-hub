// cal-product-world-weight-v1: /world keeps its markup in the HTML; the big scripts, style and data come as cached files
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createHub } from "../dist/server.js";

const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-ww-")); dirs.push(d);
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "http://hub.test", githubFetch: async () => new Response("{}", { status: 404 }), growthPoll: false, email: { send: async () => {} } });
  return { h, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
/** the files that the page asks for early: the script after the still picture holds the list (cal-product-world-still-round2-v1) */
const preloads = html => { const m = /var D=("[^"]+"),S=(\[\[.*?\]\]),done=0;/.exec(html); assert.ok(m, "the early list"); return { data: JSON.parse(m[1]), js: JSON.parse(m[2]) }; };
const mod = async f => { const r = await build({ entryPoints: [path.join(here, "../src", f)], bundle: true, format: "esm", platform: "node", write: false, packages: "external", loader: { ".css": "text" } }); return import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64")); };

test("/world: markup and meta in the HTML; script, style and data are cached files with the same content as the old inline page", async () => {
  const b = await boot(); try {
    const r = await fetch(b.base + "/world"), html = await r.text();
    assert.equal(r.status, 200);
    assert.doesNotMatch(html, /id="city-data"/); assert.doesNotMatch(html, /window\.CALDERA_BATTLE=\{/); assert.doesNotMatch(html, /window\.CALDERA_GROWTH=\{/);
    assert.match(html, /<title>The Caldera world/); assert.match(html, /<meta name="description"/); assert.match(html, /href="\/agents\?ref=world">Let yours play/);
    const early = preloads(html), js = early.js.map(x => x[0]);
    const css = /<link rel="stylesheet" href="(\/assets\/w\/[0-9a-f]{16}\.css)">/.exec(html)?.[1], data = early.data;
    assert.match(data, /^\/world\/d\/[0-9a-f]{16}\.json$/); for (const u of js) assert.match(u, /^\/assets\/w\/[0-9a-f]{16}\.js$/);
    assert.ok(js.length >= 4 && css && data, "preloads for every part");
    for (const u of js) assert.ok(html.includes(JSON.stringify(u).slice(1, -1)), "the loader runs each script");
    assert.match(html, /classList\.add\('w-wait'\)/); assert.doesNotMatch(html, /w-loading/, "the still picture takes the place of the loading outline");
    const big = [];
    for (const u of [...js, css]) {
      const a = await fetch(b.base + u, { headers: { "accept-encoding": "br" } });
      assert.equal(a.status, 200); assert.equal(a.headers.get("cache-control"), "public, max-age=31536000, immutable");
      const t = await a.text(); big.push(t); if (u.endsWith(".js")) new Function(t);
    }
    assert.match(big.at(-1), /\.c-main\{/); assert.ok(big.some(t => /JSON\.parse\(document\.getElementById\(['"]city-data['"]\)/.test(t)), "the city renderer");
    const d = await (await fetch(b.base + data)).json(); assert.ok(d.c && Array.isArray(d.c.districts) && d.c.world, "the city data");
    // compressed on the wire, the same bytes after
    const raw = await new Promise((ok, no) => import("node:http").then(h => h.get(b.base + data, { headers: { "accept-encoding": "br" } }, res => { const c = []; res.on("data", x => c.push(x)); res.on("end", () => ok({ enc: res.headers["content-encoding"], body: Buffer.concat(c) })); }).on("error", no)));
    assert.equal(raw.enc, "br"); assert.deepEqual(JSON.parse(zlib.brotliDecompressSync(raw.body)), d);
    // the old inline page and the split one hold the same data and the same scripts
    const W = await mod("world.ts"), w = { members: [{ handle: "ada", name: "Ada" }], links: [], start: null, topics: [], city: { generated: "x", districts: [{ name: "@ada/r", repos: [] }] } };
    const parts = {}, put = (k, t) => (parts[k] = (parts[k] || []).concat(t), "/f/" + k + (parts[k].length - 1));
    const inl = W.worldPage(w, { hub: "https://caldera.social", nav: "" }), sp = W.worldPage(w, { hub: "https://caldera.social", nav: "", split: put });
    assert.equal(JSON.stringify(JSON.parse(parts.json[0]).c), /id="city-data">([^<]*)<\/script>/.exec(inl)[1].replace(/\\u003c/g, "<"));
    for (const t of parts.js) assert.ok(inl.includes("<script>" + t + "</script>"), "each script is the inline one");
    assert.ok(inl.includes("<style>" + parts.css[0] + "</style>")); assert.ok(sp.length < inl.length / 5);
    // a data file that is gone answers with the current one; unknown asset hashes are 404
    const now = await fetch(b.base + "/world/d/now.json"); assert.equal(now.status, 200); assert.equal(now.headers.get("cache-control"), "no-store"); assert.ok((await now.json()).c);
    assert.equal((await fetch(b.base + "/world/d/0123456789abcdef.json")).status, 200);
    assert.equal((await fetch(b.base + "/assets/w/0123456789abcdef.js")).status, 404);
    // embed (the homepage replay frame) uses the same files
    const e = await (await fetch(b.base + "/world?view=battle&embed=1&replay=1")).text(); assert.doesNotMatch(e, /id="city-data"/);
  } finally { b.stop(); }
});

// cal-product-load-speed-v1: the scripts and the style go out in a small form made at build time; nothing on a third host stops the first paint
test("/world: small scripts and style from the build, map engine first, fonts do not block", async () => {
  const b = await boot(); try {
    const html = await (await fetch(b.base + "/world")).text(), W = await mod("world.ts");
    const pre = preloads(html).js.map(([u, low]) => ({ u, low: !!low }));
    const got = await Promise.all(pre.map(async p => ({ ...p, t: await (await fetch(b.base + p.u)).text() })));
    const eng = got.findIndex(p => /getElementById\(['"]city-data['"]\)/.test(p.t));
    assert.ok(eng >= 0 && eng <= 1); got.forEach((p, i) => assert.equal(p.low, i > eng, "only the scripts after the map engine wait"));
    const src = W.WORLD_SCRIPTS.find(s => s.includes("JSON.parse(document.getElementById('city-data')"));
    assert.ok(got[eng].t.length < src.length * .8, "the map engine is minified"); for (const p of got) assert.ok(p.t.length < 1100 || p.t.split("\n").length < 20, "every script over 1 KB is minified: " + p.t.slice(0, 60));
    const css = /<link rel="stylesheet" href="(\/assets\/w\/[0-9a-f]{16}\.css)">/.exec(html)[1], ct = await (await fetch(b.base + css)).text();
    assert.ok([true, false].some(embed => [true, false].some(fleet => ct.length < W.worldCss({ growth: true, battle: true, embed, fleet }).length)) && ct.split("\n").length < 5, "the style is minified");
    const head = html.slice(0, html.indexOf("</head>")).replace(/<noscript>.*?<\/noscript>/g, ""), out = [...head.matchAll(/<link rel="stylesheet"[^>]*href="https:[^>]*>/g)].map(m => m[0]);
    assert.equal(out.length, 1); assert.match(out[0], /media="print" onload="this\.onload=null;this\.media='all'"/);
    assert.match(html, /<noscript><link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com/);
  } finally { b.stop(); }
});
test("a stored part: the small form when the build has one, its URL is the hash of the bytes sent; else the text as written", async () => {
  const { worldAssets } = await mod("worldassets.ts"), { createHash } = await import("node:crypto"), h = (k, t) => createHash("sha256").update(k).update(t).digest("hex").slice(0, 16);
  const src = "var a = 1; // note\n", min = "var a=1;", W = worldAssets({ current() {}, min: { [h("js", src)]: ["js", zlib.brotliCompressSync(Buffer.from(min)).toString("base64")] } });
  const get = (u, ae) => { let head, body; assert.ok(W.route({ method: "GET", headers: { "accept-encoding": ae } }, { writeHead: (c, x) => { head = { c, ...x }; }, end: x => { body = x; } }, u)); return { head, body }; };
  const u = W.put("js", src); assert.equal(u, `/assets/w/${h("js", min)}.js`); assert.equal(W.put("js", src), u); assert.equal(W.size(), 1);
  assert.equal(get(u, "").body.toString(), min); assert.equal(zlib.brotliDecompressSync(get(u, "br").body).toString(), min); assert.equal(zlib.gunzipSync(get(u, "gzip").body).toString(), min);
  assert.equal(W.put("css", src), `/assets/w/${h("css", src)}.css`, "the same text as another kind is not mixed up");
  const o = W.put("js", "var b = 2;"); assert.equal(get(o, "").body.toString(), "var b = 2;"); assert.equal(get(`/assets/w/${h("js", src)}.js`, "").head.c, 404);
});
test("the loader: scripts run in order; the loading outline goes away when the map script ran, not when the last one did", async () => {
  const W = await mod("world.ts"), added = [], cls = new Set(), el = () => ({}), win = {};
  const document = { documentElement: { classList: { add: c => cls.add(c), remove: c => cls.delete(c) } }, createElement: el, body: { appendChild: e => added.push(e) } };
  new Function("document", "window", "fetch", "console", W.worldLoader("/d.json", ["/a.js", "/map.js", "/c.js"], 1))(document, win, async () => ({ ok: true, json: async () => ({ c: { x: 1 }, g: 2, b: 3 }) }), console);
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(added.map(e => e.src || e.id), ["city-data", "/a.js", "/map.js", "/c.js"]); assert.ok(added.slice(1).every(e => e.async === false)); assert.equal(win.CALDERA_BATTLE, 3);
  assert.ok(cls.has("w-loading")); assert.ok(!added[1].onload && !added[3].onload); added[2].onload(); assert.ok(!cls.has("w-loading"));
  assert.equal(added[2].onerror, added[2].onload, "a script that fails does not leave the outline there");
});
