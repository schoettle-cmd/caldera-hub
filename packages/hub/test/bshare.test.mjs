// daily feature vir-cal-my-building-share-image (12-06): Share my building, its picture and the landing tag
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
import { after as __afterAll } from "node:test";
const __tmpDirs = [];
const __mkdtemp = (p) => { const d = fs.mkdtempSync(p); __tmpDirs.push(d); return d; };
__afterAll(() => { for (const d of __tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });   // temp hubs are removed after the file's tests, even when one fails

let hub, base, dir;
const UA = { "user-agent": "Mozilla/5.0" };
const ids = { ana: C.newIdentity(), bo: C.newIdentity() };
const post = (p, body, h = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
async function login(id) {
  const { body } = await post("/v1/auth/challenge", { id: id.id });
  return (await post("/v1/auth/verify", C.sign(id, "message", { nonce: body.nonce }))).body.token;
}
async function ownerCookie(id) {
  const { body } = await post(`/v1/owner/${id.id}/link`, {}, { authorization: "Bearer " + await login(id) });
  const r = await fetch(body.url.replace("https://hub.test", base), { redirect: "manual" });
  return (r.headers.get("set-cookie") || "").split(";")[0];
}
import { build } from "esbuild";
const o = await build({ entryPoints: [new URL("../src/bshare.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const B = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
const cityData = { districts: [{ name: "Caldera", repos: [
  { name: "caldera-hub", project: "Caldera", public: true, language: "TypeScript", commits: 1204, weeks: [], week: 9, today: 0 },
  { name: "tiny", project: "Caldera", public: true, language: "Go", commits: 1, weeks: [], week: 0, today: 0 },
  { name: "secret", project: "Caldera", public: false, locked: true, language: "", commits: 9999, weeks: [], week: 5, today: 0 },
  { name: "Shop", kind: "app", project: "Caldera", public: true, commits: 0, weeks: [], week: 0, today: 0 }] }], private: false };
const cityHtml = `<html><head></head><body><h1 class="c-title">City</h1><script type="application/json" id="city-data">${JSON.stringify(cityData)}</script></body></html>`;

test("towers: public repos only, tallest first, claimed floors added; image and words", () => {
  const t = B.towers(cityData);
  assert.deepEqual(t.map(x => x.repo), ["caldera-hub", "tiny"]);
  assert.equal(B.towers(cityData, { "caldera-hub": 2 })[0].floors, t[0].floors + 2);
  assert.equal(B.floorsLine({ ...t[1], floors: 1, commits: 1 }), "1 floor from 1 commit in the last 12 months");
  assert.match(B.floorsLine(t[0]), /^\d+ floors from 1,204 commits in the last 12 months$/);
  const svg = B.bsImage({ tower: { ...t[0], repo: "a<b>" }, handle: "ana", name: "Ana Lee", logo: "<g/>" });
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"') && svg.includes(">a&lt;b&gt;</text>") && svg.includes(">@ana</text>") && svg.includes(">caldera.social</text>"));
  assert.equal(B.sbBox({ handle: "ana", name: "", api: "", towers: [] }), "", "no public tower: no box");
  const box = B.sbBox({ handle: "ana", name: "Ana", api: "https://hub.test", towers: t });
  assert.ok(box.includes('<option value="caldera-hub" data-f="') && box.includes(" selected>caldera-hub, ") && box.includes(">Share my building</button>"));
  assert.ok(box.includes("An image of one tower") && !box.includes("You shared a building"));
  assert.ok(B.sbBox({ handle: "ana", name: "Ana", api: "https://hub.test", towers: t, done: true }).includes("&#10003; You shared a building. Share another any time."), "done line once shared");
  const tag = B.sblTag({ handle: "ana", viewer: "out", api: "https://hub.test", towers: t });
  assert.ok(tag.includes('data-h="ana" data-v="out" data-api="https://hub.test"') && tag.includes(`data-b='{"caldera-hub":[`) && tag.includes("/join?tp=bshare&from="));
});

before(async () => {
  dir = __mkdtemp(path.join(os.tmpdir(), "caldera-bs-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  for (const who of Object.keys(ids)) {
    const m = C.sign(ids[who], "profile.manifest", { name: who, handle: who, boxKey: ids[who].boxPublic });
    await post(`/v1/profiles/${ids[who].id}/bundle`, { manifest: m, files: { "index.html": Buffer.from("<html><head></head><body><h1 class=\"title\">x</h1></body></html>").toString("base64"), "city.html": Buffer.from(cityHtml).toString("base64") } });
  }
});
after(() => { hub.server.close(); });

test("over HTTP: owner box, landing tag for all, picture for public towers only, events", async () => {
  const U = { "user-agent": "Mozilla/5.0 (Macintosh) Safari/605.1" }, own = await ownerCookie(ids.ana);
  const city = c => fetch(base + "/@ana/city.html", { headers: { ...U, ...(c ? { cookie: c } : {}) } }).then(r => r.text());
  const mine = await city(own), out = await city();
  assert.ok(mine.includes('<section class="sb" data-h="ana"') && mine.includes('data-v="own"'));
  assert.ok(!out.includes('<section class="sb"') && out.includes('<aside class="sbl" hidden data-h="ana" data-v="out"'));
  assert.ok(!out.includes('"secret"'), "private tower never named");
  const png = await fetch(base + "/@ana/b/caldera-hub.png?dl=1");
  if (png.status === 200) { assert.equal(png.headers.get("content-type"), "image/png"); assert.match(png.headers.get("content-disposition"), /attachment; filename="caldera-hub-caldera.png"/); }
  else assert.equal(png.status, 503, "no renderer here: not ready");
  assert.equal((await fetch(base + "/@ana/b/secret.png")).status, 404);
  assert.equal((await fetch(base + "/@nobody/b/x.png")).status, 404);
  const ev = body => fetch(base + "/v1/bshare/ev", { method: "POST", headers: { ...U, origin: "null" }, body: JSON.stringify(body) });
  assert.equal((await ev({ ev: "bshare_copy", h: "ana", repo: "caldera-hub" })).status, 204);
  await fetch(base + "/v1/bshare/ev", { method: "POST", headers: { "user-agent": "Mozilla/5.0 (iPhone) Safari/604.1", origin: "null" }, body: JSON.stringify({ ev: "bshare_open", h: "ana", repo: "caldera-hub" }) });
  await ev({ ev: "bshare_copy", h: "nobody" });
  const steps = hub.db.prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'cal_bld_%'").all();
  assert.deepEqual(steps.map(s => s.step + ":" + s.detail).sort(), ["cal_bld_land:ana", "cal_bld_share:copy"]);
  assert.equal(hub.db.prepare("SELECT COUNT(*) n FROM hub_meta WHERE k LIKE 'sb_done:%'").get().n, 1, "the copy marks ana's building share done");
  const j = await fetch(base + "/join/go?door=email&tp=bshare&from=ana", { headers: U, redirect: "manual" });
  const ck = String(j.headers.get("set-cookie") || "");
  assert.match(ck, /cal_tp=bshare/); assert.ok(!/cal_inv=/.test(ck), "no referral, no giver reward");
});

test("event beacons from sandboxed pages (Sec-Fetch-Mode no-cors POST) are counted; no-cors GETs are not", async () => {
  const H = { "user-agent": "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", "sec-fetch-mode": "no-cors", "sec-fetch-site": "cross-site", origin: "null" };
  const before = hub.db.prepare("SELECT COUNT(*) n FROM funnel_events WHERE step IN ('badge_copy','cal_bld_share')").get().n;
  await fetch(base + "/v1/badge/ev", { method: "POST", headers: H, body: JSON.stringify({ ev: "copy", h: "ana" }) });
  await fetch(base + "/v1/bshare/ev", { method: "POST", headers: { ...H, "user-agent": H["user-agent"] + " x" }, body: JSON.stringify({ ev: "bshare_download", h: "ana" }) });
  assert.equal(hub.db.prepare("SELECT COUNT(*) n FROM funnel_events WHERE step IN ('badge_copy','cal_bld_share')").get().n, before + 2);
  const { looksAutomated } = await import("data:text/javascript;base64," + Buffer.from((await build({ entryPoints: [new URL("../src/funnel.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false })).outputFiles[0].text).toString("base64"));
  assert.equal(looksAutomated({ method: "GET", headers: { "user-agent": H["user-agent"], "sec-fetch-mode": "no-cors" } }), true);
  assert.equal(looksAutomated({ method: "POST", headers: { "user-agent": H["user-agent"], "sec-fetch-mode": "no-cors" } }), false);
});
