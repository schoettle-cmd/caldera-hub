// daily feature caldera-people-to-meet (12-01): "Builders to meet" on the member home, one-tap Follow, suggest_shown / suggest_connect
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";
import { build } from "esbuild";
const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const { peopleCard, pickPeople } = await mod("homepeople.ts");
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-pm-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" })); fs.writeFileSync(path.join(d, "google-first.json"), JSON.stringify({ on: true, obsidian: true }));
  const st = { claims: {}, mails: [] }; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(st.claims) }) : J({}, 404);
  const pub = "http://hub.test", h = createHub({ dataDir: d, siteDir: site, publicUrl: pub, githubFetch: fake, growthPoll: false, limits: { newProfilesPerDay: 100 }, email: { send: async m => { st.mails.push(m); } } });
  return { h, d, st, pub, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
async function google(b, email, name, kind = "") {
  const s = await fetch(b.base + "/auth/google" + (kind ? "?type=" + kind : ""), { redirect: "manual" }), state = new URL(s.headers.get("location")).searchParams.get("state");
  b.st.claims = { iss: "https://accounts.google.com", aud: "cid", nonce: state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name };
  const r = await fetch(b.base + `/auth/google/callback?state=${state}&code=a`, { redirect: "manual", headers: { cookie: s.headers.get("set-cookie").split(";")[0] } });
  return r.headers.get("set-cookie").split(";")[0];
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
// 12-03: new members first get the 3-answers card (homeprofile3.ts), which holds back this card; these tests start after it
const p3done = b => { try { const x = new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite")); x.exec("CREATE TABLE IF NOT EXISTS profile3 (profile_id TEXT PRIMARY KEY, build TEXT, place TEXT, meet TEXT, skipped INTEGER NOT NULL DEFAULT 0, saved TEXT)"); x.prepare("INSERT OR IGNORE INTO profile3 (profile_id, skipped) SELECT id, 1 FROM profiles").run(); x.close(); } catch { /* no db yet */ } };
const home = async (b, cookie) => (p3done(b), await fetch(b.base + "/", { headers: { "user-agent": UA, ...(cookie ? { cookie } : {}) } })).text();
const db = b => new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite"));


test("pick and card: tags and kind rank first, reasons, escaping, 1 vs 3 headings, nothing for none", () => {
  const c = [
    { id: "1", handle: "plain", name: "", headline: "Makes tea", why: "On Caldera", score: 1 },
    { id: "2", handle: "tagged", name: "Tia <b>", why: "Active this week", score: 0.5, tags: ["rust", "wasm", "cli"] },
    { id: "3", handle: "des", name: "Dee", why: "New this week", score: 2, kind: "designer" },
    { id: "4", handle: "grp", name: "Gus", why: "Also in Acme", score: 4 },
  ];
  const p = pickPeople(c, "designer");
  assert.deepEqual(p.map(x => x.handle), ["tagged", "grp", "des"]);
  assert.equal(p[0].reason, "Also into rust"); assert.equal(p[1].reason, "Also in Acme"); assert.equal(p[2].reason, "Also a designer");
  assert.equal(pickPeople([c[0]])[0].reason, "Makes tea"); assert.equal(pickPeople([c[0]])[0].label, "@plain"); assert.equal(pickPeople([c[0]])[0].initial, "P");
  // look-check 12-01: no line twice on a card; each row names its own shared tag; a stable per-viewer draw from the top 9
  const t = pickPeople([{ handle: "a", why: "Active this week", score: 1, tags: ["go"] }, { handle: "b", why: "Active this week", score: 1, tags: ["go", "k8s"] }, { handle: "c", why: "Active this week", score: 1, headline: "" }, ]);
  assert.deepEqual(t.map(x => x.reason), ["Also into go", "Active this week", "@c"]);
  const d = pickPeople([{ handle: "a", why: "Active this week" }, { handle: "b", why: "Active this week" }, { handle: "c", why: "Active this week", headline: "Ships CLIs" }]);
  assert.deepEqual(d.map(x => x.reason), ["Active this week", "@b", "Ships CLIs"]);
  const many = Array.from({ length: 20 }, (_, i) => ({ id: String(i), handle: "m" + i, score: 20 - i }));
  const s1 = pickPeople(many, "", 3, "viewer1|2026-12-01").map(x => x.handle);
  assert.deepEqual(pickPeople(many, "", 3, "viewer1|2026-12-01").map(x => x.handle), s1, "stable on reload");
  assert.ok(s1.every(h => +h.slice(1) < 9), "from the top 9");
  const seen = new Set(); for (let v = 0; v < 30; v++) for (const x of pickPeople(many, "", 3, "v" + v + "|2026-12-01")) seen.add(x.handle);
  assert.ok(seen.size >= 7, "different viewers see different people: " + seen.size);
  const h = peopleCard(p);
  assert.match(h, /title="Tia &lt;b&gt;"/); assert.match(peopleCard([{ handle: "ph", label: "Ph", initial: "P", reason: "x", avatar: "/@ph/a.png" }]), /onerror="this.remove\(\)"/); assert.match(peopleCard(p), /inset:-5px 0/); assert.match(peopleCard(p), /object-fit:cover;background:var\(--bg-raised\)/, "look-check F5: see-through photos stay opaque");
  assert.match(h, /Builders to meet/); assert.equal((h.match(/class="pm-p"/g) || []).length, 3);
  assert.match(h, /action="\/v1\/friend\/tagged\?src=home"/); assert.match(h, /Tia &lt;b&gt;/); assert.doesNotMatch(h, /Tia <b>/);
  assert.match(peopleCard(p.slice(0, 1)), /A builder to meet/); assert.equal(peopleCard([]), "");
});

test("live: a member sees others with Follow; signed out sees none; JS and no-JS follow both work and are counted", async () => { const b = await boot(); try {
  const ann = await google(b, "ann@example.com", "Ann Home");
  assert.doesNotMatch(await home(b), /people-to-meet/, "signed out: no card");
  await google(b, "bob@example.com", "Bob Two"); await google(b, "cy@example.com", "Cy Three");
  db(b).prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true'))").run();   // email sign-ups start unlisted; 96 of 105 on prod are listed
  const page = await home(b, ann);
  assert.match(page, /id="people-to-meet"/); assert.match(page, /Bob Two/); assert.match(page, /Cy Three/); assert.doesNotMatch(page, /v1\/friend\/ann-home/, "not yourself");
  assert.ok(page.indexOf("connect-source") < page.indexOf("people-to-meet"), "after the connect card");
  const hs = [...page.matchAll(/\/v1\/friend\/([a-z0-9-]+)\?src=home/g)].map(m => m[1]);
  const j = await fetch(b.base + `/v1/friend/${hs[0]}?src=home`, { method: "POST", headers: { "user-agent": UA, cookie: ann, origin: b.pub, accept: "application/json" } });
  assert.equal(j.status, 200); assert.equal((await j.json()).ok, true);
  const f = await fetch(b.base + `/v1/friend/${hs[1]}?src=home`, { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie: ann, origin: b.pub, "content-type": "application/x-www-form-urlencoded" }, body: "" });
  assert.equal(f.status, 303); assert.equal(f.headers.get("location"), "/");
  assert.equal((await fetch(b.base + `/v1/friend/${hs[1]}?src=home`, { method: "POST", headers: { cookie: ann, origin: "https://evil.test", accept: "application/json" } })).status, 403);
  const after = await home(b, ann); assert.doesNotMatch(after, new RegExp(`/v1/friend/${hs[0]}\\?`), "a followed person leaves the card");
  const x = db(b), rows = x.prepare("SELECT step, detail FROM funnel_events WHERE step IN ('suggest_shown','suggest_connect') ORDER BY step, detail").all().map(r => r.step + ":" + r.detail);
  assert.ok(rows.includes("suggest_shown:2"), rows.join()); assert.equal(rows.filter(r => r.startsWith("suggest_connect")).length, 1, "one person per day per step: " + rows.join());
} finally { b.stop(); } });
