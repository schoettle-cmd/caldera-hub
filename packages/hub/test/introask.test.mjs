// order caldera-ask-for-intro (PS slot 12-03 h09): "Ask for an intro" on Builders to meet, in-app only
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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-ia-")); dirs.push(d);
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





const { iaCard, iaMsg, iaRowParts, iaNote } = await mod("homeintro.ts");
const post = (b, p, cookie, body = "", json = true) => fetch(b.base + p, { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie, origin: b.pub, "content-type": "application/x-www-form-urlencoded", ...(json ? { accept: "application/json" } : {}) }, body });

test("note, words and card", () => {
  assert.equal(iaNote(" hi there\n\n you "), "hi there you"); assert.equal(iaNote("x".repeat(200)).length, 140);
  assert.equal(iaMsg("cap", "ann"), "You can ask for 5 intros a day. Try again tomorrow."); assert.match(iaMsg("sent", "ann"), /^Sent\. @ann sees it next time they visit\.$/);
  assert.match(iaRowParts({ handle: "ann", n: 0, state: "pending" }).ask, /aria-disabled="true">Intro asked</);
  const one = iaCard([{ id: "0123456789abcdef", handle: "ann", name: "Ann <b>", headline: "", note: "<script>x</script>", ts: new Date().toISOString() }]);
  assert.match(one, /@ann asked for an intro/); assert.match(one, /Ann &lt;b&gt;/); assert.match(one, /&ldquo;&lt;script&gt;x&lt;\/script&gt;&rdquo;/);
  assert.match(one, /No email goes out for this\. Not now hides it, and @ann is not told\./); assert.match(one, /href="\/go\/intro\/ann"/);
  const two = iaCard([1, 2].map(i => ({ id: "0123456789abcde" + i, handle: "u" + i, note: "", ts: new Date(Date.now() - 3 * 86400000).toISOString() })));
  assert.match(two, /2 people asked for an intro/); assert.doesNotMatch(two, /class="ia-q"/); assert.match(two, /3 days ago/); assert.equal(iaCard([]), "");
});

test("ask, see on next visit, reply, not now, blocks, new accounts, cap; no email", async () => {
  const b = await boot(); try {
    const ck = {}; for (const n of ["ann", "bob", "cat", "dan", "eve", "fay", "gus", "hal"]) ck[n] = await google(b, `agents+ia-${n}@joininboxhero.com`, n[0].toUpperCase() + n.slice(1) + " Test");
    const x = db(b), old = new Date(Date.now() - 5 * 86400000).toISOString();
    x.prepare("UPDATE profiles SET created=? WHERE handle<>'hal-test'").run(old);
    x.prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true'))").run();   // listed, as members in Builders to meet are   // hal stays a new account
    for (const r of x.prepare("SELECT id FROM profiles").all()) x.prepare("INSERT OR REPLACE INTO profile3 (profile_id, skipped) VALUES (?,1)").run(r.id);   // past the 3-answers card
    const mails = b.st.mails.length;
    assert.deepEqual(await (await post(b, "/v1/home/intro/bob-test", ck.ann, "note=" + encodeURIComponent("We both build AI agents. Open to a chat?"))).json(), { ok: true });
    assert.deepEqual(await (await post(b, "/v1/home/intro/bob-test", ck.ann, "")).json(), { ok: false, error: "pending" });
    assert.deepEqual(await (await post(b, "/v1/home/intro/ann-test", ck.hal, "")).json(), { ok: false, error: "new" });
    assert.deepEqual(await (await post(b, "/v1/home/intro/bob-test", ck.ann, "note=" + "y".repeat(141))).json(), { ok: false, error: "long" });
    assert.equal((await post(b, "/v1/home/intro/bob-test", ck.cat, "", false)).headers.get("location"), "/?ia=sent&ih=bob-test#people-to-meet");
    const bob = x.prepare("SELECT id FROM profiles WHERE handle='bob-test'").get().id, dan = x.prepare("SELECT id FROM profiles WHERE handle='dan-test'").get().id;
    x.prepare("INSERT INTO msg_blocks VALUES (?,?,?)").run(bob, dan, old);   // bob blocked dan: dan's ask "sends" but bob never sees it
    assert.deepEqual(await (await post(b, "/v1/home/intro/bob-test", ck.dan, "")).json(), { ok: true });
    let h = await home(b, ck.bob);
    assert.match(h, /id="intro-asks"/); assert.match(h, /2 people asked for an intro/); assert.match(h, /We both build AI agents\. Open to a chat\?/); assert.doesNotMatch(h.slice(h.indexOf('id="intro-asks"'), h.indexOf("</section>", h.indexOf('id="intro-asks"'))), /dan-test/);
    const ids = [...h.matchAll(/href="\/go\/intro\/([a-z0-9-]+)"/g)].map(m => m[1]);
    await fetch(b.base + "/go/intro/" + ids[0], { redirect: "manual", headers: { "user-agent": UA, cookie: ck.eve } });   // not the recipient: nothing closes
    assert.match(await home(b, ck.bob), /2 people asked for an intro/);
    const r2 = await fetch(b.base + "/go/intro/" + ids[0], { redirect: "manual", headers: { "user-agent": UA, cookie: ck.bob } });
    assert.match(r2.headers.get("location"), /^\/messages\/@(ann|cat)-test$/);
    assert.deepEqual(await (await post(b, `/v1/home/intro/${ids[1]}/dismiss`, ck.bob)).json(), { ok: true });
    assert.doesNotMatch(await home(b, ck.bob), /id="intro-asks"/);
    const fr = x.prepare("SELECT COUNT(*) n FROM friends").get().n; assert.ok(fr >= 1, "Reply makes them friends so the reply lands");
    assert.equal(x.prepare("SELECT COUNT(*) n FROM intros WHERE src='home'").get().n, 2);
    for (const t of ["cat", "dan", "eve", "fay"]) assert.deepEqual(await (await post(b, `/v1/home/intro/${t}-test`, ck.ann, "")).json(), { ok: true });
    assert.deepEqual(await (await post(b, "/v1/home/intro/gus-test", ck.ann, "")).json(), { ok: false, error: "cap" });   // 5 a day
    assert.equal(b.st.mails.length, mails);   // in-app only
    const steps = x.prepare("SELECT step FROM funnel_events WHERE step LIKE 'intro_%'").all().map(s => s.step);
    for (const s of ["intro_ask", "intro_seen", "intro_reply", "intro_dismiss"]) assert.ok(steps.includes(s), s + " " + steps.join());
  } finally { b.stop(); }
});
