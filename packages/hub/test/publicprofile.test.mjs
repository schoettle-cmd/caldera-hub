// daily feature caldera-public-profile-pages (12-06): an opt-in public page with only the ticked fields
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";

const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-pp-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" })); fs.writeFileSync(path.join(d, "google-first.json"), JSON.stringify({ on: true, obsidian: true }));
  const st = { claims: {} }; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(st.claims) }) : J({}, 404);
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "http://hub.test", githubFetch: fake, growthPoll: false, limits: { newProfilesPerDay: 100 }, email: { send: async () => {} } });
  return { h, d, st, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
async function google(b, email, name, extra = "", ua = " il") {
  const s = await fetch(b.base + "/auth/google", { redirect: "manual" }), state = new URL(s.headers.get("location")).searchParams.get("state");
  b.st.claims = { iss: "https://accounts.google.com", aud: "cid", nonce: state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name };
  const r = await fetch(b.base + `/auth/google/callback?state=${state}&code=a`, { redirect: "manual", headers: { cookie: s.headers.get("set-cookie").split(";")[0] + extra, "user-agent": UA + ua } });
  return r.headers.get("set-cookie").split(";")[0];
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const NAV = { "user-agent": UA, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const db = b => new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite"));


test("public profile page: off by default (404), on shows only ticked fields, title rule, sitemap, settings card, events", async () => {
  const b = await boot(); try {
    const ck = await google(b, "agents+pp1@joininboxhero.com", "Ada Lovelace");
    const x = db(b), pr = x.prepare("SELECT id, handle FROM profiles").get(), h = pr.handle;
    b.h.db.prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true'))").run();
    b.h.db.prepare("INSERT INTO profile3 (profile_id, build, place, meet, skipped, city_optin) VALUES (?,?,?,?,0,0)").run(pr.id, JSON.stringify(["ai agents", "developer tools", "rust"]), "Berlin", JSON.stringify(["designer", "business"]));
    assert.equal((await fetch(`${b.base}/people/${h}`)).status, 404, "off by default");
    assert.equal((await fetch(`${b.base}/people/nobody`)).status, 404);
    const set = await (await fetch(b.base + "/settings", { headers: { cookie: ck } })).text();
    assert.ok(set.includes('id="public-profile"') && set.includes('aria-checked="false"'), "settings card, off");
    const post = (o, origin = "http://hub.test") => fetch(b.base + "/v1/settings/public-profile", { method: "POST", headers: { cookie: ck, origin, "content-type": "application/json", "user-agent": UA + " set" }, body: JSON.stringify(o) });
    assert.equal((await post({ on: true }, "https://evil.example")).status, 403);
    const r1 = await (await post({ on: true })).json();
    // first time on: the place stays off (they never ticked "show me on my city's page"), meet off
    assert.equal(r1.title, "Ada Lovelace, AI agents and Developer tools");
    let t = await (await fetch(`${b.base}/people/${h}`, { headers: NAV })).text();
    assert.match(t, /<h1 class="pp-h1">Ada Lovelace, AI agents and Developer tools<\/h1>/);
    assert.ok(!t.includes("Berlin") && !t.includes("Wants to meet"));
    assert.ok(t.includes("Join Caldera to connect with Ada") && t.includes("/join?tp=profile-page&amp;pp=" + h));
    assert.ok(t.includes('<meta name="robots" content="index,follow'));
    const r2 = await (await post({ field: "place", show: true })).json(); assert.equal(r2.title, "Ada Lovelace, AI agents and Developer tools in Berlin");
    await post({ field: "meet", show: true }); await post({ field: "name", show: false });
    t = await (await fetch(`${b.base}/people/${h}`, { headers: { ...NAV, "user-agent": UA + " 2" } })).text();
    assert.match(t, new RegExp(`<h1 class="pp-h1">@${h}, AI agents and Developer tools in Berlin</h1>`));
    assert.ok(!t.includes("Ada Lovelace") && t.includes("Designers, company builders") && t.includes("Based in"));
    assert.match(t, /<title>[^<]{1,60}<\/title>/);
    assert.equal((await post({ field: "email", show: true })).status, 400);
    const sm = await (await fetch(b.base + "/sitemap-profiles.xml")).text(); assert.ok(sm.includes(`/people/${h}<`));
    await post({ on: false });
    assert.equal((await fetch(`${b.base}/people/${h}`)).status, 404, "off again");
    assert.ok(!(await (await fetch(b.base + "/sitemap-profiles.xml")).text()).includes(`/people/${h}<`));
    const steps = x.prepare("SELECT step FROM funnel_events WHERE step LIKE 'public_profile%'").all().map(r => r.step);
    assert.ok(steps.includes("public_profile_on") && steps.includes("public_profile_view"), steps.join());
    // the join button's tag reaches the sign-up as join_from_profile
    await google(b, "agents+pp2@joininboxhero.com", "Bo", "; cal_tp=profile-page", " pp2");
    assert.ok(x.prepare("SELECT 1 FROM funnel_events WHERE step='join_from_profile'").get());
    assert.ok(!x.prepare("SELECT 1 FROM referrals").get(), "no referral credit from a profile page");
  } finally { b.stop(); }
});

test("neighbour notes over HTTP: page for members only, subscribe same-origin, key, service worker", async () => {
  const b = await boot(); try {
    const ck = await google(b, "agents+nb1@joininboxhero.com", "Nia", "", " nb1");
    assert.match((await fetch(b.base + "/u/neighbours", { redirect: "manual" })).headers.get("location"), /^\/signin\?back=/);
    const pg = await (await fetch(b.base + "/u/neighbours?from=city", { headers: { cookie: ck, ...NAV } })).text();
    assert.ok(pg.includes('id="nbp"') && pg.includes('data-on="0"'));
    const sw = await fetch(b.base + "/sw.js"); assert.equal(sw.status, 200); assert.match(sw.headers.get("content-type"), /javascript/);
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "BPx", auth: "au" } };
    const P = (p, o, origin = "http://hub.test") => fetch(b.base + p, { method: "POST", headers: { cookie: ck, origin, "content-type": "application/json", "user-agent": UA }, body: JSON.stringify(o) });
    assert.equal((await P("/v1/push/sub", { sub }, "https://evil.example")).status, 403);
    assert.deepEqual(await (await P("/v1/push/sub", { sub, tz: "Europe/Berlin" })).json(), { on: true });
    const k = await (await fetch(b.base + "/v1/push/key", { headers: { cookie: ck } })).json(); assert.equal(k.on, true); assert.match(k.key, /^B[\w-]{86}$/);
    assert.equal((await fetch(b.base + "/v1/push/latest", { headers: { cookie: ck } })).status, 204);
    assert.ok((await (await fetch(b.base + "/u/neighbours", { headers: { cookie: ck, ...NAV } })).text()).includes('data-on="1"'));
    assert.deepEqual(await (await P("/v1/push/unsub", {})).json(), { on: false });
    assert.ok(db(b).prepare("SELECT 1 FROM funnel_events WHERE step='ret_push_optin'").get());
  } finally { b.stop(); }
});
