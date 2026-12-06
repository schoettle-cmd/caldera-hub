// order caldera-profile-three-fields-prompt (12-02 h21): the "Who should you meet here" home card
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";
import { build } from "esbuild";
const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-p3-")); dirs.push(d);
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
const home = async (b, cookie) => (await fetch(b.base + "/", { headers: { "user-agent": UA, ...(cookie ? { cookie } : {}) } })).text();
const db = b => new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite"));



const { p3Parse, p3Chips, p3Card } = await mod("homeprofile3.ts");
const post = (b, p, cookie, body, json = true) => fetch(b.base + p, { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie, origin: b.pub, "content-type": "application/x-www-form-urlencoded", ...(json ? { accept: "application/json" } : {}) }, body });

test("parse, chips and card words", () => {
  assert.deepEqual(p3Parse({ build: " Rust, rust ,AI agents,", place: "  Berlin  ", meet: ["designer", "x"] }), { ok: { build: ["rust", "ai agents"], place: "Berlin", meet: ["designer"], city: false } });
  assert.equal(p3Parse({ place: "Austin", show: "1" }).ok.city, true); assert.equal(p3Parse({ build: "rust", show: "1" }).ok.city, false);   // the opt-in needs a place
  assert.deepEqual(p3Parse({ show: "1" }), { error: "empty" });
  assert.deepEqual(p3Parse({}), { error: "empty" }); assert.deepEqual(p3Parse({ build: "a,b,c,d,e,f" }), { error: "tags" });
  assert.deepEqual(p3Parse({ build: "x".repeat(33) }), { error: "long" }); assert.deepEqual(p3Parse({ place: "y".repeat(61) }), { error: "long" });
  assert.deepEqual(p3Chips(["rust", "go", "zig", "wasm"], "designer"), ["rust", "go", "zig", "Product design", "UI design", "Brand"]);
  assert.deepEqual(p3Chips([], "business"), ["SaaS", "AI products", "E-commerce", "Marketplaces", "Consumer apps", "Fintech"]);
  const c = p3Card({ chips: ["<x>"], err: "empty" });
  assert.match(c, /<h2 id="p3-h">Who should you meet here<\/h2>/); assert.match(c, /data-t="&lt;x&gt;">&lt;x&gt;<\/button>/);
  assert.match(c, /role="alert">Fill in at least one, or tap Skip\.<\/p>/); assert.match(c, /Where you're based/); assert.doesNotMatch(c, /Settings|—/);
  assert.match(c, /action="\/v1\/home\/profile3"/); assert.match(c, /action="\/v1\/home\/profile3-skip"/);
});
test("live: new member sees the card (not .cs/.pm); save stores and hides it; place matches; skip hides it", async () => { const b = await boot(); try {
  const own = await google(b, "p3a@example.com", "Pia Three"), x = db(b);
  let h = await home(b, own); assert.match(h, /id="profile-three"/); assert.doesNotMatch(h, /id="connect-source"|id="people-to-meet"/);
  let r = await post(b, "/v1/home/profile3", own, "build=&place="); assert.deepEqual(await r.json(), { ok: false, error: "empty" });
  r = await post(b, "/v1/home/profile3", own, new URLSearchParams([["build", "Rust, AI agents"], ["place", "Berlin"], ["meet[]", "designer"]]).toString());
  assert.deepEqual(await r.json(), { ok: true });
  const id = x.prepare("SELECT profile_id FROM email_accounts WHERE handle LIKE 'pia-three%'").get().profile_id;
  const row = x.prepare("SELECT build, place, meet FROM profile3 WHERE profile_id=?").get(id); assert.deepEqual([JSON.parse(row.build), row.place, JSON.parse(row.meet)], [["rust", "ai agents"], "Berlin", ["designer"]]);
  assert.doesNotMatch(await home(b, own), /id="profile-three"/);
  const steps = x.prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'profile3_%' ORDER BY step").all().map(s => s.step + ":" + (s.detail || ""));
  assert.ok(steps.includes("profile3_saved:b,c,m") && steps.some(s => s.startsWith("profile3_shown:")), steps.join(" "));
  // another member in Berlin shows up with the place reason
  const two = await google(b, "p3b@example.com", "Bo Berlin"), id2 = x.prepare("SELECT profile_id FROM email_accounts WHERE handle LIKE 'bo-berlin%'").get().profile_id;
  x.prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true')), headline='Makes apps' WHERE id=?").run(id2);
  r = await post(b, "/v1/home/profile3", two, "place=berlin"); assert.deepEqual(await r.json(), { ok: true });
  x.prepare("INSERT INTO connect_card (profile_id, dismissed, until) VALUES (?,2,0)").run(id);
  assert.match(await home(b, own), /Also based in berlin/);
  // skip (no-JS form) hides for good
  const three = await google(b, "p3c@example.com", "Cy Skip");
  r = await post(b, "/v1/home/profile3-skip", three, "", false); assert.equal(r.status, 303);
  assert.doesNotMatch(await home(b, three), /id="profile-three"/);
  r = await post(b, "/v1/home/profile3", three, "build=" + "x".repeat(40), false); assert.equal(r.headers.get("location"), "/?p3err=long");
} finally { b.stop(); } });

test("GitHub prefill (caldera-github-prefill-profile): place from the GitHub location, build from top topics, marked for gh_prefill_saved", async () => {
  const { p3Prefill, p3Card } = await mod("homeprofile3.ts");
  assert.deepEqual(p3Prefill([["Company", "X"], ["Location", "  Berlin,   Germany "]], ["ai agents", "typescript", "cli", "games"]), { build: "ai agents, typescript, cli", place: "Berlin, Germany", meet: [] });
  assert.equal(p3Prefill([], []), null);
  assert.equal(p3Prefill(null, ["rust"]).place, "");
  const c = p3Card({ chips: [], v: { build: "rust", place: "Oslo <x>", meet: [] }, gh: true });
  assert.ok(c.includes("Filled in from your GitHub profile") && c.includes('name="prefill" value="gh"') && c.includes('value="Oslo &lt;x&gt;"'));
  assert.ok(!p3Card({ chips: [] }).includes('name="prefill"'));
});
