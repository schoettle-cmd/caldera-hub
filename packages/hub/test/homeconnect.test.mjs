// daily feature caldera-connect-source-home (11-29): the home card for members with no source; hidden after a connect or 2 "Not now"
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";
import { build } from "esbuild";
const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const { connectSourceCard } = await mod("homeconnect.ts");
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-cs-")); dirs.push(d);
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

test("the card: three variants by the server's facts, escaped, one filled button", () => {
  const a = connectSourceCard({ handle: "ann", kind: "", ghLogin: "", obsidian: true, again: false });
  assert.match(a, /Connect a source so your city grows/); assert.match(a, /href="\/auth\/github\?back=\/"/); assert.match(a, /action="\/settings\/obsidian"/); assert.match(a, />Not now</);
  assert.equal((a.match(/class="btn gh"/g) || []).length, 1); assert.doesNotMatch(a, /class="cs one"/);
  const v = connectSourceCard({ handle: "bo", kind: "", ghLogin: "bo<x>", obsidian: true, again: true });
  assert.match(v, /Verify @bo&lt;x&gt; so your city counts/); assert.doesNotMatch(v, /<x>/); assert.match(v, /Don't show again/); assert.match(v, /This is the last time we ask/);
  assert.match(connectSourceCard({ handle: "c", kind: "", ghLogin: "a-very-long-github-login-x", obsidian: true, again: false }), />Verify on GitHub</);
  const t = connectSourceCard({ handle: "biz", kind: "business", ghLogin: "", obsidian: false, again: false });
  assert.match(t, /class="cs one"/); assert.match(t, /Connect GitHub so your city grows/); assert.doesNotMatch(t, /settings\/obsidian/);
  assert.equal(connectSourceCard(null), "");
});

test("live: a no-source member sees it on the home page; signed out sees nothing; Not now twice hides it for good; a verified GitHub hides it", async () => { const b = await boot(); try {
  assert.doesNotMatch(await home(b), /connect-source/, "signed out: no card");
  const own = await google(b, "ann@example.com", "Ann Home"); let page = await home(b, own);
  assert.match(page, /id="connect-source"/); assert.ok(page.indexOf("connect-source") > page.indexOf('id="how"'), "home v2 (12-11): member cards sit below the story and the record");
  const no = (accept) => fetch(b.base + "/v1/home/connect-dismiss", { method: "POST", redirect: "manual", headers: { cookie: own, origin: b.pub, ...(accept ? { accept } : {}) } });
  assert.equal((await fetch(b.base + "/v1/home/connect-dismiss", { method: "POST", headers: { origin: b.pub } })).status, 403, "signed out");
  assert.equal((await fetch(b.base + "/v1/home/connect-dismiss", { method: "POST", headers: { cookie: own, origin: "https://evil.test" } })).status, 403, "other site");
  const r1 = await no(); assert.equal(r1.status, 303); assert.equal(r1.headers.get("location"), "/");
  assert.doesNotMatch(await home(b, own), /connect-source/, "hidden for 3 days");
  const x = db(b); x.prepare("UPDATE connect_card SET until=0").run();
  page = await home(b, own); assert.match(page, /Don't show again/, "the second showing says it is the last");
  assert.deepEqual(await (await no("application/json")).json(), { ok: true, gone: true });
  x.prepare("UPDATE connect_card SET until=0").run(); assert.doesNotMatch(await home(b, own), /connect-source/, "gone for good");
  const own2 = await google(b, "gus@example.com", "Gus Gh"); assert.match(await home(b, own2), /connect-source/);
  const id2 = x.prepare("SELECT profile_id FROM email_accounts WHERE handle LIKE 'gus%'").get().profile_id;
  x.prepare("INSERT INTO gh_links (profile_id, login, ts) VALUES (?,?,?)").run(id2, "gus", Date.now());
  assert.doesNotMatch(await home(b, own2), /connect-source/, "verified GitHub: a source");
  x.prepare("UPDATE email_accounts SET key_sealed='' WHERE profile_id=?").run(id2); x.close();
  const wk = b.h.connectReport(new Date(Date.now() - 86400000).toISOString().slice(0, 10), 1)[0];   // weekly read, rule 13 e: counts only
  assert.equal(wk.seen, 2); assert.equal(wk.github, 1); assert.equal(wk.connected, 1); assert.equal(wk.notNow2, 1); assert.equal(wk.notNow1, 0); assert.equal(wk.views, 3);
  assert.doesNotMatch(JSON.stringify(wk), /@|ann|gus/i, "no names or addresses");
} finally { b.stop(); } });

test("events: connect_source_card_shown on a home view with the card, connect_source_card_click from the card's script (11-30 order)", async () => { const b = await boot(); try {
  const own = await google(b, "cara@example.com", "Cara Ev"); p3done(b); const nav = { "user-agent": UA, "sec-fetch-mode": "navigate", "sec-fetch-site": "same-origin", cookie: own };
  const page = await (await fetch(b.base + "/", { headers: nav })).text();
  assert.match(page, /\/v1\/home\/connect-click/, "the card's script sends the tap");
  await fetch(b.base + "/", { headers: { ...nav, cookie: "" } });   // signed out: no card, no event
  const click = (body, h = {}) => fetch(b.base + "/v1/home/connect-click", { method: "POST", headers: { "user-agent": UA, "sec-fetch-mode": "cors", origin: b.pub, cookie: own, "content-type": "text/plain", ...h }, body });
  assert.equal((await click("github")).status, 204); assert.equal((await click("obsidian")).status, 204); assert.equal((await click("other")).status, 204);
  assert.equal((await click("github", { cookie: "" })).status, 403, "signed out");
  assert.equal((await click("github", { origin: "https://evil.test" })).status, 403, "other site");
  const x = db(b), rows = x.prepare("SELECT step, detail, count(*) n FROM funnel_events WHERE step LIKE 'connect_source_card_%' GROUP BY 1,2 ORDER BY 1,2").all().map(r => `${r.step}:${r.detail}:${r.n}`); x.close();
  assert.deepEqual(rows, ["connect_source_card_click:github:1", "connect_source_card_shown:first:p3:1"], "the funnel counts people: one row per member per step per day (the first tap)");
} finally { b.stop(); } });
