// order caldera-add-to-home-screen (12-04): the add-to-home-screen card on a member's 2nd visit, once; src=homescreen launches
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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-a2-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" })); fs.writeFileSync(path.join(d, "google-first.json"), JSON.stringify({ on: true, obsidian: true }));
  const st = { claims: {} }; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(st.claims) }) : J({}, 404);
  const pub = "http://hub.test", h = createHub({ dataDir: d, siteDir: site, publicUrl: pub, githubFetch: fake, growthPoll: false, limits: { newProfilesPerDay: 100 }, email: { send: async () => {} } });
  return { h, d, st, pub, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
async function google(b, email, name) {
  const s = await fetch(b.base + "/auth/google", { redirect: "manual" }), state = new URL(s.headers.get("location")).searchParams.get("state");
  b.st.claims = { iss: "https://accounts.google.com", aud: "cid", nonce: state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name };
  const r = await fetch(b.base + `/auth/google/callback?state=${state}&code=a`, { redirect: "manual", headers: { cookie: s.headers.get("set-cookie").split(";")[0] } });
  return r.headers.get("set-cookie").split(";")[0];
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const NAV = { "user-agent": UA, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "cross-site", referer: "https://github.com/" };
const db = b => new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite"));

test("add to home screen: 2nd visit only, hub pages only, once; dismiss and events; home screen launches counted", async () => {
  const b = await boot(); try {
    const me = await google(b, "agents+a2hs1@joininboxhero.com", "Ana Home");
    const H = { "user-agent": UA, cookie: me }, page = async p => (await fetch(b.base + p, { headers: H })).text();
    const id = db(b).prepare("SELECT id FROM profiles ORDER BY created DESC LIMIT 1").get().id, h = db(b).prepare("SELECT handle FROM profiles WHERE id=?").get(id).handle;
    await page("/"); assert.doesNotMatch(await page("/feed"), /id="a2"/, "first visit: no card");
    db(b).prepare("UPDATE home_visits SET last=last-7200000 WHERE profile_id=?").run(id); await page("/");   // back 2 hours later: visit 2
    const f = await page("/feed"); assert.match(f, /id="a2" class="a2"/); assert.match(f, /Add Caldera to your home screen/); assert.match(f, /beforeinstallprompt/);
    assert.doesNotMatch(await page(`/@${h}/`), /id="a2"/, "never on member pages");
    assert.doesNotMatch(await (await fetch(b.base + "/feed", { headers: { "user-agent": UA } })).text(), /id="a2"/, "never signed out");
    const ev = (body, o = b.pub) => fetch(b.base + "/v1/a2hs/ev", { method: "POST", headers: { ...H, "content-type": "text/plain", origin: o }, body });
    assert.equal((await ev("shown", "https://evil.test")).status, 403);
    assert.match(await page("/people"), /id="a2"/, "a refused event changes nothing");
    assert.equal((await ev("shown")).status, 204); await ev("nonsense");
    assert.doesNotMatch(await page("/people"), /id="a2"/, "offered once");
    await ev("dismiss"); assert.equal(db(b).prepare("SELECT done FROM a2hs WHERE profile_id=?").get(id).done, "dismiss");
    await ev("added"); assert.equal(db(b).prepare("SELECT done FROM a2hs WHERE profile_id=?").get(id).done, "dismiss", "the first end stays");
    await fetch(b.base + "/feed?src=homescreen", { headers: { ...H, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "none" } });
    const steps = db(b).prepare("SELECT step FROM funnel_events WHERE step LIKE 'a2hs_%' OR step='homescreen_open'").all().map(r => r.step);
    for (const x of ["a2hs_shown", "a2hs_dismiss", "a2hs_added", "homescreen_open"]) assert.ok(steps.includes(x), x + " in " + steps.join());
    assert.ok(!steps.includes("a2hs_nonsense"));
  } finally { b.stop(); }
});
