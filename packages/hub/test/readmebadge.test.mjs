// order caldera-github-readme-badge (12-04): the "See my Caldera city" README badge, its /c/<handle>?tp=badge link and the copy box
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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-rb-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" })); fs.writeFileSync(path.join(d, "google-first.json"), JSON.stringify({ on: true, obsidian: true }));
  const st = { claims: {}, readme: null }; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(st.claims) })
    : /raw\.githubusercontent\.com\/Octo-Ria\/Octo-Ria\/HEAD\/README\.md$/.test(String(u)) ? new Response(st.readme ?? `hi [![See my Caldera city](https://caldera.social/v1/badge/${st.h}.svg)](x)`, { status: 200 }) : J({}, 404);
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

test("badge image, /c/<handle>?tp=badge landing with counts and the tp cookie, owner copy box and copy count", async () => {
  const b = await boot(); try {
    const own = await google(b, "agents+rb1@joininboxhero.com", "Ria Badge");
    const h = db(b).prepare("SELECT handle FROM profiles ORDER BY created DESC LIMIT 1").get().handle; b.st.h = h;
    const nr = await fetch(`${b.base}/v1/badge/nobody-here.svg`); assert.equal(nr.status, 200); const nb = await nr.text();   // unknown handle: the same image, never a broken README
    assert.match(nb, /^<svg [^>]*width="196" height="32"/); assert.doesNotMatch(nb, /<script|<style|href=/);
    const img = await fetch(`${b.base}/v1/badge/${h}.svg`); assert.match(img.headers.get("content-type"), /image\/svg\+xml/); assert.match(await img.text(), /See my Caldera city/);
    assert.match(await (await fetch(`${b.base}/v1/badge/${h}.svg?style=flat`)).text(), /GitHub city/);
    // the owner's page: the copy box with the markdown, under Share my city
    const page = await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA, cookie: own } })).text();
    assert.match(page, /class="rb"/); assert.match(page, /Add your city to your GitHub README/);
    assert.match(page, new RegExp(`\\(https://caldera\\.social/v1/badge/${h}\\.svg\\)\\]\\(https://caldera\\.social/c/${h}\\?tp=badge(&|&amp;)ref=[0-9a-f]{12}\\)`));
    const other = await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA } })).text(); assert.doesNotMatch(other, /class="rb"/, "owner only");
    // MB order 12-11: never the Caldera handle as the repo; no linked GitHub yet = a placeholder and GitHub's help page
    assert.doesNotMatch(page, new RegExp(`<code>${h}/${h}</code>`)); assert.match(page, /&lt;github-name&gt;\/&lt;github-name&gt;<\/code> profile repo/); assert.match(page, /docs\.github\.com\/[^"]*managing-your-profile-readme/);
    const pid = db(b).prepare("SELECT id FROM profiles WHERE handle=?").get(h).id; db(b).prepare("INSERT INTO gh_links VALUES (?,?,?,?)").run(991, "Octo-Ria", pid, Date.now());
    const linked = await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA, cookie: own } })).text();
    assert.match(linked, /<code>Octo-Ria\/Octo-Ria<\/code> repo/); assert.doesNotMatch(linked, /github-name/);
    // MB order 12-11: done state. The first owner view checks the linked README in the background; with the badge there, the next view shows one line
    for (let i = 0; i < 40 && !db(b).prepare("SELECT 1 FROM hub_meta WHERE k=?").get("rb_done:" + pid); i++) await new Promise(r => setTimeout(r, 25));
    const done = await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA, cookie: own } })).text();
    assert.match(done, /rb-done/); assert.match(done, /Your city is on your GitHub README/); assert.doesNotMatch(done, /class="rb-md"/);
    // badge removed from the README: after the daily recheck the ask comes back
    b.st.readme = "# hi"; db(b).prepare("UPDATE hub_meta SET v=? WHERE k=?").run(JSON.stringify({ on: true, ts: 0, via: "readme" }), "rb_done:" + pid);
    await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA, cookie: own } });
    for (let i = 0; i < 40 && JSON.parse(db(b).prepare("SELECT v FROM hub_meta WHERE k=?").get("rb_done:" + pid).v).on; i++) await new Promise(r => setTimeout(r, 25));
    assert.match(await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA, cookie: own } })).text(), /class="rb-md"/);
    // a click from GitHub: 302 to the city, counted, cookie credits a later sign-up
    const c = await fetch(`${b.base}/c/${h}?tp=badge`, { redirect: "manual", headers: NAV });
    assert.equal(c.status, 302); assert.equal(c.headers.get("location"), `/@${h}/city.html`); assert.match(c.headers.get("set-cookie") || "", /cal_tp=badge/);
    await fetch(`${b.base}/c/${h}?tp=badge`, { redirect: "manual", headers: { ...NAV, "user-agent": "Googlebot/2.1" } });
    await fetch(`${b.base}/c/${h}?tp=badge`, { redirect: "manual", headers: { ...NAV, cookie: own } });   // the owner's own click is not counted
    const g = db(b).prepare("SELECT COUNT(*) n FROM gate_events WHERE tp='badge' AND ev='visit'").get().n; assert.equal(g, 1);
    assert.equal((await fetch(`${b.base}/c/nobody-here?tp=badge`, { redirect: "manual", headers: NAV })).headers.get("location"), "/");
    // copy count: from the box (no cookie on a sandboxed page), real handles only
    const ev = body => fetch(`${b.base}/v1/badge/ev`, { method: "POST", headers: { "user-agent": UA, "content-type": "text/plain" }, body });
    assert.equal((await ev(JSON.stringify({ ev: "copy", h }))).status, 204); await ev(JSON.stringify({ ev: "copy", h: "nobody-here" })); await ev(JSON.stringify({ ev: "x", h }));
    const steps = db(b).prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'badge_%'").all().map(r => r.step + ":" + r.detail);
    assert.ok(steps.includes(`badge_copy:${h}`), steps.join()); assert.ok(steps.includes(`badge_visit:${h}`), steps.join());
    assert.equal(steps.filter(s => s.startsWith("badge_copy")).length, 1);
  } finally { b.stop(); }
});

test("README card done by GitHub camo: a badge fetch from GitHub's image proxy marks the owner done", async () => {
  const b = await boot(); try {
    const own = await google(b, "agents+rb2@joininboxhero.com", "Cam O");
    const h = db(b).prepare("SELECT handle FROM profiles ORDER BY created DESC LIMIT 1").get().handle;
    assert.match(await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA, cookie: own } })).text(), /class="rb-md"/);
    await fetch(`${b.base}/v1/badge/${h}.svg`, { headers: { "user-agent": "github-camo (876de43e)" } });
    const page = await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": UA, cookie: own } })).text();
    assert.match(page, /Your city is on your GitHub README/); assert.doesNotMatch(page, /class="rb-md"/);
  } finally { b.stop(); }
});
