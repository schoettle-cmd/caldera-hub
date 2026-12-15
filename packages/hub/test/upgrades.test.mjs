// daily feature ret-caldera-daily-upgrade-claim (12-06): one upgrade a day from public work, claimed on the city page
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
const o = await build({ entryPoints: [new URL("../src/upgrades.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const U = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
const T0 = Date.parse("2026-12-06T18:00:00Z");
const cityData = (pushed, today = 0) => ({ districts: [{ name: "Caldera", repos: [
  { name: "caldera-hub", project: "Caldera", public: true, language: "TypeScript", commits: 400, weeks: [], week: 9, today, pushed },
  { name: "old", project: "Caldera", public: true, language: "Go", commits: 10, weeks: [], week: 0, today: 0, pushed: "2024-01-01T00:00:00Z" },
  { name: "secret", project: "Caldera", public: false, locked: true, language: "", commits: 99, weeks: [], week: 5, today: 5 }] }], private: false });
const cityHtml = d => `<html><head></head><body><h1 class="c-title">City</h1><script type="application/json" id="city-data">${JSON.stringify(d)}</script></body></html>`;

test("workedOn: the public repo worked on most in the last day; private and stale work never count", () => {
  assert.deepEqual(U.workedOn(cityData("2026-12-06T10:00:00Z"), T0), { repo: "caldera-hub", district: "Caldera" });
  assert.equal(U.workedOn(cityData("2026-12-01T10:00:00Z"), T0), null);
  assert.equal(U.workedOn(null, T0), null);
});
test("store: one a day, at most 7 waiting, kinds rotate, a page key claims once", async () => {
  const { DatabaseSync } = await import("node:sqlite"); const db = new DatabaseSync(":memory:"); const q = sql => db.prepare(sql);
  const s = U.upgradeStore(q, () => T0), w = { repo: "r", district: "D" };
  assert.equal(s.earn("a", "2026-12-01", null), null);
  const kinds = []; for (let i = 1; i <= 9; i++) { const u = s.earn("a", `2026-12-0${i}`, w); if (u) kinds.push(u.kind); }
  assert.equal(s.earn("a", "2026-12-01", w), null, "one per day");
  assert.equal(s.pending("a").length, 7); assert.deepEqual(kinds.slice(0, 4), ["floor", "tree", "floor", "light"]);
  const k = s.token("a", () => "k".repeat(24));
  assert.deepEqual(s.claim(k), { owner: "a", n: 7 }); assert.equal(s.claim(k), null, "single use");
  assert.equal(s.pending("a").length, 0); assert.equal(s.claimed("a").length, 7);
  assert.match(U.upScript(s.claimed("a")), /^<script>window\.CALDERA_UPGRADES=\{"floors":\{"r":4\},"trees":\{"r":2\},"lights":\{"r":1\},"buildings":\{\}\}<\/script>$/);
});
test("ugRow: the words of each state", () => {
  const p = [{ id: 1, kind: "floor", repo: "caldera-hub", district: "Caldera", day: "" }, { id: 2, kind: "tree", repo: "x", district: "Caldera", day: "" }, { id: 3, kind: "light", repo: "y", district: "Orpheus", day: "" }, { id: 4, kind: "floor", repo: "z", district: "Z", day: "" }];
  const r = U.ugRow({ handle: "ana", api: "https://caldera.social", token: "tok", pending: p });
  assert.ok(r.includes(">4 upgrades waiting</h3>") && r.includes("A floor on caldera-hub, a tree in Caldera, a light in Orpheus and 1 more") && r.includes('data-k="tok"') && r.includes('aria-label="Claim 4 upgrades"'));
  assert.ok(U.ugRow({ handle: "ana", api: "", token: "t", pending: p.slice(0, 1) }).includes("It waits here until you claim it"));
  const none = U.ugRow({ handle: "ana", api: "", token: "", pending: [] });
  assert.ok(none.includes('data-s="none"') && none.includes("Next upgrade: tomorrow, from the work you push today") && !none.includes("<button"));
});

before(async () => {
  dir = __mkdtemp(path.join(os.tmpdir(), "caldera-ug-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  for (const who of Object.keys(ids)) {
    const m = C.sign(ids[who], "profile.manifest", { name: who, handle: who, boxKey: ids[who].boxPublic });
    await post(`/v1/profiles/${ids[who].id}/bundle`, { manifest: m, files: { "index.html": Buffer.from("<html><head></head><body><h1 class=\"title\">x</h1></body></html>").toString("base64"),
      "city.html": Buffer.from(cityHtml(cityData(new Date().toISOString(), 3))).toString("base64") } });
  }
  hub.db.prepare("INSERT INTO gh_accounts (gh_id, login, profile_id, handle, key_sealed, token_sealed, edits, cache, created) VALUES (?,?,?,?,?,?,?,?,?)").run(1, "ana", ids.ana.id, "ana", "", "", "{}", "{}", new Date().toISOString());
});
after(() => { hub.server.close(); });

test("over HTTP: the job earns, the owner sees the row with a key, the claim lands, everyone sees the pieces", async () => {
  if (!fs.existsSync(path.join(dir, "profiles", "ana", "city.html"))) return assert.fail("bundle did not publish city.html");
  assert.equal(hub.upgradesRun(), 1, "ana (GitHub) earns; bo (no GitHub) does not"); assert.equal(hub.upgradesRun(), 0, "once a day");
  const own = await ownerCookie(ids.ana), B = { "user-agent": "Mozilla/5.0 (Macintosh) Safari/605.1" };
  const city = c => fetch(base + "/@ana/city.html", { headers: { ...B, ...(c ? { cookie: c } : {}) } }).then(r => r.text());
  const mine = await city(own), k = (mine.match(/class="ug" data-s="wait"[^>]*data-k="([\w-]+)"/) || [])[1];
  assert.ok(k && mine.includes(">1 upgrade waiting</h3>") && mine.includes("A floor on caldera-hub"), "owner row");
  assert.ok(!(await city()).includes('class="ug"'), "visitors: no row");
  assert.ok(!(await city(await ownerCookie(ids.bo))).includes('class="ug"'), "another member: no row");
  const r = await fetch(base + "/v1/upgrades/claim", { method: "POST", headers: { ...B, origin: "null" }, body: JSON.stringify({ h: "ana", k, ids: ["1"] }) });
  assert.equal(r.status, 204);
  assert.ok((await city()).includes('window.CALDERA_UPGRADES={"floors":{"caldera-hub":1}'), "visitors see the claimed floor");
  assert.ok((await city(own)).includes('data-s="none"'), "nothing waiting now");
  const steps = hub.db.prepare("SELECT step FROM funnel_events WHERE vid LIKE 'up:%'").all().map(x => x.step);
  for (const s of ["ret_upgrade_pending", "ret_return_with_pending", "ret_upgrade_claim"]) assert.ok(steps.includes(s), s + " in " + steps);
});
