// daily feature caldera-since-last-visit (12-01): the "Since you were here" home strip
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";
import { build } from "esbuild";
const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const { sinceStrip, sinceWhen, cityWords, names, sinceTarget } = await mod("homesince.ts");
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-sl-")); dirs.push(d);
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



const P = (h, o = {}) => ({ handle: h, name: h.toUpperCase(), avatar: null, ...o });
test("words: when, names, city, rows and detail; nothing = no strip", () => {
  assert.equal(sinceWhen(5 * 60000), "5 minutes ago"); assert.equal(sinceWhen(3600000), "1 hour ago"); assert.equal(sinceWhen(30 * 3600000), "yesterday");
  assert.equal(sinceWhen(3 * 86400000), "3 days ago"); assert.equal(sinceWhen(20 * 86400000), "2 weeks ago"); assert.equal(sinceWhen(60 * 86400000), "");
  assert.equal(names([P("a")]), "<b>A</b>"); assert.equal(names([P("a"), P("b")]), "<b>A</b> and <b>B</b>"); assert.equal(names([P("a"), P("b"), P("c")]), "<b>A</b> and 2 others");
  assert.equal(cityWords({ commit: 12, pr: 2, release: 1 }), "12 commits, 2 merged PRs and 1 release"); assert.equal(cityWords({ commit: 1 }), "1 commit");
  assert.equal(cityWords({ commit: 3, private: 5, agent: 9 }), "3 commits and 5 private contributions");
  const now = Date.now(), d = { since: now - 2 * 86400000, followers: [P("ann", { mutual: true }), P("bo")], members: [P("cy", { tags: ["rust", "go"] })], city: { commit: 4 } };
  const s = sinceStrip(d, "me", now);
  assert.match(s.html, /Since you were here <span class="sl-w">2 days ago<\/span>/); assert.equal(s.detail, "f2,c4,m1");
  assert.match(s.html, /<b>ANN<\/b> and <b>BO<\/b> followed you<\/span><span class="sl-s">1 followed you back, so you&#39;re friends/);
  assert.match(s.html, /href="\/go\/since\?l=f&amp;to=%2Fpeople"/); assert.match(s.html, /href="\/go\/since\?l=c&amp;to=%2F%40me%2F"/); assert.match(s.html, /href="\/go\/since\?l=m&amp;to=%2F%40cy%2F"/);
  assert.match(s.html, /<b>CY<\/b> joined Caldera<\/span><span class="sl-s">Also into rust and go/);
  assert.ok(s.html.indexOf("l=f") < s.html.indexOf("l=c") && s.html.indexOf("l=c") < s.html.indexOf("l=m"), "order: followers, city, members");
  assert.match(sinceStrip({ ...d, followers: [P("ann", { mutual: true })], members: [], city: {} }, "me", now).html, /<b>ANN<\/b> followed you back<\/span><span class="sl-s">You&#39;re friends now/);
  assert.deepEqual(sinceStrip({ since: now, followers: [], members: [], city: { agent: 3 } }, "me", now), { html: "", detail: "" });
  assert.equal(sinceTarget("/@ann/"), "/@ann/"); assert.equal(sinceTarget("/people"), "/people"); assert.equal(sinceTarget("//evil.test/"), "/"); assert.equal(sinceTarget("https://evil.test"), "/");
});
test("live: first visit nothing; a later visit shows a new follower; same visit keeps it; click counted and safe", async () => { const b = await boot(); try {
  const own = await google(b, "me@example.com", "Mia Home"), x = db(b);
  const id = x.prepare("SELECT profile_id FROM email_accounts WHERE handle LIKE 'mia-home%'").get().profile_id, h = x.prepare("SELECT handle FROM profiles WHERE id=?").get(id).handle;
  x.prepare("INSERT INTO connect_card (profile_id, dismissed, until) VALUES (?,2,0)").run(id);
  assert.doesNotMatch(await home(b, own), /since-home/, "first visit: nothing");
  const fan = await google(b, "fan@example.com", "Fan Two"), fid = x.prepare("SELECT profile_id FROM email_accounts WHERE handle LIKE 'fan-two%'").get().profile_id;
  x.prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true')) WHERE id=?").run(fid);
  x.prepare("UPDATE home_visits SET last=last-7200000 WHERE profile_id=?").run(id);
  x.prepare("INSERT INTO friend_intents VALUES (?,?,?,?,?)").run(fid, id, "add", null, new Date().toISOString());
  const p = await home(b, own); assert.match(p, /id="since-home"/); assert.match(p, /<b>Fan Two<\/b> followed you/); assert.match(p, /2 hours ago/);
  assert.ok(!p.includes("connect-source") || p.indexOf("since-home") < p.indexOf("connect-source"), "first on the page");
  assert.match(await home(b, own), /<b>Fan Two<\/b> followed you/, "same visit: still there");
  const g = await fetch(b.base + "/go/since?l=f&to=%2F%2Fevil.test%2F", { redirect: "manual", headers: { "user-agent": UA } }); assert.equal(g.headers.get("location"), "/");
  const g2 = await fetch(b.base + "/go/since?l=f&to=" + encodeURIComponent("/@fan-two/"), { redirect: "manual", headers: { "user-agent": UA } }); assert.equal(g2.headers.get("location"), "/@fan-two/");
  const steps = x.prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'since_%' ORDER BY step").all().map(r => r.step + ":" + r.detail);
  assert.deepEqual(steps, ["since_strip_click:f", "since_strip_shown:f1"]);
  void h; void fan;
} finally { b.stop(); } });
