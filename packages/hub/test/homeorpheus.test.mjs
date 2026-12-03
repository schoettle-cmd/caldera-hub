// order 20261201-2346: the Orpheus badge with agents this week (profile, feed) and the home strip for developer members
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";
import { build } from "esbuild";
const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const { orpheusHomeCard, orpheusCardDue } = await mod("homeorpheus.ts");
const { fleetAgents, fleetProfileBadge, fleetFeedBadge } = await mod("fleet.ts");
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-oc-")); dirs.push(d);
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


const NOW = Date.parse("2026-12-01T20:00:00Z"), fresh = new Date(NOW - 86400000).toISOString(), old = new Date(NOW - 9 * 86400000).toISOString();
const F = (o = {}) => ({ handle: "ada", founding: false, linkedAt: fresh, agentsWeek: 4, accounts: 2, sessionsWeek: 9, busiestDay: "Tue", syncedAt: fresh, ...o });
test("badge: honest weekly words when fresh, today's words when stale or 0, gold keeps Founding Fleet, counted link", () => {
  assert.equal(fleetAgents(F(), NOW), 4); assert.equal(fleetAgents(F({ syncedAt: old }), NOW), 0); assert.equal(fleetAgents(F({ agentsWeek: 0 }), NOW), 0); assert.equal(fleetAgents(F({ syncedAt: null }), NOW), 0);
  const b = fleetProfileBadge(F(), "https://hub.test", NOW);
  assert.match(b, /4 agents this week<span aria-hidden="true" style="opacity:.55">&middot;<\/span>Orpheus/); assert.match(b, /href="https:\/\/hub.test\/go\/orpheus\?from=badge&amp;h=ada"/);
  assert.doesNotMatch(b, /Running|\bnow\b/i, "weekly counts, never 'running now'");
  assert.match(fleetProfileBadge(F({ agentsWeek: 1 }), "https://hub.test", NOW), />1 agent this week/);
  assert.match(fleetProfileBadge(F({ founding: true }), "https://hub.test", NOW), /Founding Fleet<span[^>]*>&middot;<\/span>4 agents this week/);
  assert.match(fleetProfileBadge(F({ syncedAt: old }), "https://hub.test", NOW), />Runs on Orpheus</);
  assert.match(fleetProfileBadge(F({ founding: true, agentsWeek: 0 }), "https://hub.test", NOW), />Founding Fleet</);
  const fd = fleetFeedBadge("ada", 1204, true); assert.match(fd, /class="fd-of gold"/); assert.match(fd, /1,204 agents this week/); assert.match(fd, /href="\/go\/orpheus\?from=badge&amp;h=ada&amp;at=feed"/);
  assert.equal(fleetFeedBadge("ada", 0, false), "");
});
test("home strip: words, no price or free days, counted link; due rule", () => {
  const h = orpheusHomeCard("ada");
  assert.match(h, /Run Claude Code agents\? See them all in Orpheus/); assert.match(h, /One board for every Claude Code agent and account you run\./);
  assert.match(h, /href="\/go\/orpheus\?from=home&amp;h=ada"/); assert.match(h, /action="\/v1\/home\/orpheus-dismiss"/); assert.match(h, />Not now</);
  assert.doesNotMatch(h, /free|\$|card|trial/i);
  assert.equal(orpheusCardDue(undefined, "d"), true); assert.equal(orpheusCardDue({ dismissed: 1, days: 0, last_day: null }, "d"), false);
  assert.equal(orpheusCardDue({ dismissed: 0, days: 5, last_day: "c" }, "d"), false, "5 days shown"); assert.equal(orpheusCardDue({ dismissed: 0, days: 5, last_day: "d" }, "d"), true, "the rest of the 5th day");
});
test("live: developer members get the strip after day 1 and only without the connect card; Not now hides it; designers never; clicks counted", async () => { const b = await boot(); try {
  const own = await google(b, "dev@example.com", "Dev One"), x = db(b);
  const id = x.prepare("SELECT profile_id FROM email_accounts WHERE handle LIKE 'dev-one%'").get().profile_id;
  x.prepare("INSERT INTO connect_card (profile_id, dismissed, until) VALUES (?,2,0)").run(id);
  assert.doesNotMatch(await home(b, own), /orpheus-home/, "day 0: the first-value card of tie.ts is enough");
  x.prepare("UPDATE profiles SET created=? WHERE id=?").run(new Date(Date.now() - 2 * 86400000).toISOString(), id);
  assert.match(await home(b, own), /id="orpheus-home"/);
  x.prepare("DELETE FROM connect_card WHERE profile_id=?").run(id);
  const both = await home(b, own); assert.match(both, /connect-source/); assert.doesNotMatch(both, /orpheus-home/, "one ask at a time");
  x.prepare("INSERT INTO connect_card (profile_id, dismissed, until) VALUES (?,2,0)").run(id);
  const g = await fetch(b.base + "/go/orpheus?from=home&h=dev-one", { redirect: "manual", headers: { "user-agent": UA } });
  assert.equal(g.status, 302); assert.match(g.headers.get("location"), /^https:\/\/useorpheus\.com\/\?ref=caldera-home&/);
  const gb = await fetch(b.base + "/go/orpheus?from=badge&h=dev-one", { redirect: "manual", headers: { "user-agent": UA } });
  assert.match(gb.headers.get("location"), /^https:\/\/useorpheus\.com\/\?ref=caldera-badge&/);
  assert.equal((await fetch(b.base + "/v1/home/orpheus-dismiss", { method: "POST", headers: { origin: "https://evil.test", cookie: own } })).status, 403);
  const d = await fetch(b.base + "/v1/home/orpheus-dismiss", { method: "POST", redirect: "manual", headers: { origin: b.pub, cookie: own, "user-agent": UA } });
  assert.equal(d.status, 303); assert.doesNotMatch(await home(b, own), /orpheus-home/, "gone for good");
  const steps = x.prepare("SELECT step FROM funnel_events WHERE step IN ('card_shown','card_click','card_dismiss','badge_click') ORDER BY step").all().map(r => r.step);
  assert.deepEqual(steps, ["badge_click", "card_click", "card_dismiss", "card_shown"]);
  const des = await google(b, "des@example.com", "Des Igner", "designer"), did = x.prepare("SELECT profile_id FROM email_accounts WHERE handle LIKE 'des-igner%'").get().profile_id;
  x.prepare("INSERT INTO connect_card (profile_id, dismissed, until) VALUES (?,2,0)").run(did); x.prepare("UPDATE profiles SET created=? WHERE id=?").run(new Date(Date.now() - 2 * 86400000).toISOString(), did);
  assert.doesNotMatch(await home(b, des), /orpheus-home/, "designers: not a developer card");
} finally { b.stop(); } });
