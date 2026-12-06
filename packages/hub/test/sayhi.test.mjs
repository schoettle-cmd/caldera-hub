// order caldera-say-hi-starters (12-05): Say hi with 3 editable starter lines on Builders to meet rows; sayhi_open, sayhi_sent, sayhi_reply_7d
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";
import { build } from "esbuild";
const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const { peopleCard, pickPeople, sayHiStarters } = await mod("homepeople.ts");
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

test("starters: place, work, interest from shared fields; fallbacks; no repeats; escaped on the card", () => {
  const s = sayHiStarters({ handle: "a", place: "Austin", tags: ["typescript"], topic: "ai agents", kind: "developer" }, "developer");
  assert.deepEqual(s, ["Hi! I see you're in Austin too. What are you building there?", "Hey, we're both building with typescript. What are you working on now?", "Hi! We're both into ai agents. Any project you'd point me to?"]);
  assert.match(sayHiStarters({ handle: "a", tags: ["go"] })[0], /building with GO/);
  const k = sayHiStarters({ handle: "a", kind: "designer" }, "designer"); assert.equal(k.length, 3); assert.match(k[0], /fellow designer/);
  const none = sayHiStarters({ handle: "a" }); assert.equal(none.length, 3); assert.equal(new Set(none).size, 3);
  assert.match(sayHiStarters({ handle: "a", group: "Acme" })[0], /fellow Acme member/);
  assert.ok(sayHiStarters({ handle: "a", place: "x".repeat(200) })[0].length <= 90);
  const p = pickPeople([{ handle: "bo", name: "Bo", place: "<Rome>", score: 1 }]);
  const h = peopleCard(p);
  assert.match(h, /class="pm-hi-b" href="\/messages\/@bo" data-c="pm-hi-c0">Say hi</); assert.equal((h.match(/class="pm-hi-o"/g) || []).length, 3);
  assert.match(h, /in &lt;Rome&gt; too/); assert.doesNotMatch(h, /<Rome>/); assert.match(h, /@bo sees it as a message request/);
  assert.match(h, /src:'sayhi'/); assert.doesNotMatch(h, /pm-hi-c0" method="post"/, "no-JS never posts");
  assert.match(peopleCard([{ handle: "ph", label: "Ph", initial: "P", reason: "x", avatar: null }]), /href="\/messages\/@ph">Say hi</, "no starters: plain link");
});

test("live: card shows Say hi; open, send (src sayhi) and a reply within 7 days are logged once", async () => { const b = await boot(); try {
  const ann = await google(b, "ann@example.com", "Ann Hi"), bob = await google(b, "bob@example.com", "Bob Hi");
  db(b).prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true'))").run();
  const page = await home(b, ann); assert.match(page, /class="pm-hi-b" href="\/messages\/@bob-hi"/); assert.match(page, /Start with a line, then make it yours/);
  const H = c => ({ "user-agent": UA, cookie: c, origin: b.pub, "content-type": "application/json", accept: "application/json" });
  for (const [c, h] of [[ann, "bob-hi"], [bob, "ann-hi"]]) await fetch(b.base + `/v1/friend/${h}`, { method: "POST", headers: H(c) });   // friends: new accounts message friends at once
  assert.equal((await fetch(b.base + "/v1/sayhi/ev", { method: "POST", headers: { ...H(ann), origin: "https://evil.test" }, body: "bob-hi" })).status, 403);
  assert.equal((await fetch(b.base + "/v1/sayhi/ev", { method: "POST", headers: H(ann), body: "bob-hi" })).status, 204);
  await fetch(b.base + "/v1/sayhi/ev", { method: "POST", headers: H(ann), body: "nobody-here" });
  const send = (c, to, text, src) => fetch(b.base + "/v1/messages/send", { method: "POST", headers: H(c), body: JSON.stringify({ to, text, src }) }).then(r => r.status);
  assert.equal(await send(ann, "bob-hi", "Hi! What are you building?", "sayhi"), 200);
  assert.equal(await send(ann, "bob-hi", "again", "sayhi"), 200);
  assert.equal(await send(bob, "ann-hi", "Hey Ann!"), 200);
  assert.equal(await send(bob, "ann-hi", "more"), 200);
  const rows = db(b).prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'sayhi_%' ORDER BY step").all().map(r => r.step + ":" + r.detail);
  assert.deepEqual(rows, ["sayhi_open:bob-hi", "sayhi_reply_7d:ann-hi", "sayhi_sent:bob-hi"]);
  assert.ok(db(b).prepare("SELECT replied FROM sayhi").get().replied > 0);
} finally { b.stop(); } });
