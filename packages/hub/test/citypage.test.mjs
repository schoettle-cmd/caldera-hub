// MB order caldera-city-optin (12-03): "Show me on my city's page" and /city/<slug> at 3+ opted-in members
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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-cy-")); dirs.push(d);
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




const { cySlug, cyCities, cyMeta, cyRef, cyMain } = await mod("citypage.ts");
const post = (b, p, cookie, body) => fetch(b.base + p, { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie, origin: b.pub, "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body });
const m = (h, place, build = [], kind = "developer") => ({ handle: h, name: h.toUpperCase(), headline: "", place, build, kind });

test("slug, grouping, meta and referrer", () => {
  assert.equal(cySlug("Austin, TX"), "austin"); assert.equal(cySlug("  São Paulo "), "sao-paulo"); assert.equal(cySlug(","), "");
  const two = [m("a", "Austin"), m("b", "austin, tx")];
  assert.deepEqual(cyCities(two), []);   // 2 opted in: no page
  const c = cyCities([...two, m("c", "Austin", ["ai agents"]), m("d", "Berlin")])[0];
  assert.equal(c.slug, "austin"); assert.equal(c.name, "Austin"); assert.equal(c.members.length, 3);
  let x = cyMeta(c); assert.equal(x.h1, "3 developers in Austin on Caldera"); assert.equal(x.title, "3 developers in Austin | Caldera");   // a tag only 1 shares: no tag title
  const t = cyCities([m("a", "Austin", ["ai agents", "rust"]), m("b", "Austin", ["AI agents"]), m("c", "Austin", ["rust"], "designer")])[0];
  x = cyMeta(t); assert.equal(x.title, "Builders in Austin who build AI agents | Caldera"); assert.match(x.desc, /^3 builders based in Austin list themselves on Caldera\. Shared work: AI agents, rust\./);
  const long = cyCities([0, 1, 2].map(i => m("l" + i, "Llanfairpwllgwyngyll and the very long name of a place here")))[0];
  x = cyMeta(long); assert.ok(x.title.length <= 60, x.title); assert.ok(x.desc.length <= 160);
  assert.equal(cyRef("https://www.google.com/", "caldera.social"), "search"); assert.equal(cyRef("", "caldera.social"), "direct");
  assert.equal(cyRef("https://caldera.social/people", "caldera.social"), "internal"); assert.equal(cyRef("https://chatgpt.com/", "x"), "ai");
  assert.match(cyMain(c, { signedIn: false }), /Join Caldera/); assert.doesNotMatch(cyMain(c, { signedIn: true }), /Join Caldera/);
  assert.match(cyMain(c, { signedIn: true, viewerUnlisted: true }), /tick "Show me on my city's page"/);
});

test("card and settings opt-in; page only at 3, only opted-in members; untick drops; sitemap; events", async () => {
  const b = await boot(); try {
    const card = await (await fetch(b.base + "/", { headers: { "user-agent": UA, cookie: await google(b, "agents+cy0@joininboxhero.com", "Zed Zero") } })).text();
    assert.match(card, /id="p3-show" name="show" value="1" aria-describedby/);   // default off
    const cs = [];
    for (const [i, n] of ["Ann Austin", "Bob Austin", "Cy Austin", "Dee Austin"].entries()) cs.push(await google(b, `agents+cy${i + 1}@joininboxhero.com`, n));
    db(b).prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true'))").run();   // new pages list after 3 days (emailpages.ts); here at once
    const save = (ck, place, show, build = "AI agents") => post(b, "/v1/home/profile3", ck, `build=${encodeURIComponent(build)}&place=${encodeURIComponent(place)}${show ? "&show=1" : ""}`);
    assert.deepEqual(await (await save(cs[0], "Austin, TX", true)).json(), { ok: true });
    await save(cs[1], "austin", true); await save(cs[3], "Austin", false);   // Dee: same place, not opted in
    assert.equal((await fetch(b.base + "/city/austin")).status, 404);   // 2 opted in
    assert.equal((await fetch(b.base + "/city/nowhere")).status, 404);
    await save(cs[2], "Austin", true, "Rust");
    let r = await fetch(b.base + "/city/austin", { headers: { "user-agent": UA, referer: "https://www.google.com/" } }), html = await r.text();
    assert.equal(r.status, 200);
    assert.match(html, /<h1>3 builders in Austin on Caldera<\/h1>|<h1>3 developers in Austin on Caldera<\/h1>/);
    assert.match(html, /<title>(Developers|Builders) in Austin who build AI agents \| Caldera<\/title>/);
    assert.match(html, /<meta name="description" content="3 /); assert.match(html, /rel="canonical" href="http:\/\/hub\.test\/city\/austin"/);
    assert.equal((html.match(/class="cy-c"/g) || []).length, 3); assert.doesNotMatch(html, /Dee Austin/); assert.match(html, /Join Caldera/);
    assert.match(await (await fetch(b.base + "/sitemap-profiles.xml")).text(), /\/city\/austin<\/loc>/);
    const viewer = await (await fetch(b.base + "/city/austin", { headers: { "user-agent": UA, cookie: cs[3] } })).text();
    assert.doesNotMatch(viewer, /Join Caldera/); assert.match(viewer, /You're based in Austin too/);
    const st = await (await fetch(b.base + "/settings", { headers: { "user-agent": UA, cookie: cs[3] } })).text();
    assert.match(st, /id="city-page"/); assert.match(st, /name="show" value="1" >/);   // Dee: off
    await fetch(b.base + "/settings", { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie: cs[3], origin: b.pub, "content-type": "application/x-www-form-urlencoded" }, body: "do=city&place=Austin&show=1" });
    assert.equal((html = await (await fetch(b.base + "/city/austin")).text()).match(/class="cy-c"/g).length, 4); assert.match(html, /4 (builders|developers) in Austin/);
    await fetch(b.base + "/settings", { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie: cs[3], origin: b.pub, "content-type": "application/x-www-form-urlencoded" }, body: "do=city&place=Austin" });
    await save(cs[2], "Austin", false, "Rust");   // untick on the card: drops at once
    assert.equal((await fetch(b.base + "/city/austin")).status, 404);
    assert.doesNotMatch(await (await fetch(b.base + "/sitemap-profiles.xml")).text(), /\/city\//);
    const ev = db(b).prepare("SELECT step, detail FROM funnel_events WHERE step IN ('city_optin_saved','city_landing')").all().map(e => e.step + ":" + e.detail);
    assert.ok(ev.includes("city_optin_saved:card:austin"), ev.join());   // one per visitor per day; the test shares one IP and agent assert.ok(ev.includes("city_landing:austin:search"), ev.join());
  } finally { b.stop(); }
});

// MB order fe-cal-ask-me-about-tags (12-06): up to 5 "Ask me about" tags in Settings; the city page lists people by tag
test("ask me about: parse, chips and filter on the city page", async () => {
  const { askParse, askTags, askFilter } = await mod("citypage.ts");
  assert.deepEqual(askParse(" Rust, rust ,#Fundraising,, "), { ok: ["Rust", "Fundraising"] });
  assert.ok("error" in askParse("a,b,c,d,e,f")); assert.ok("error" in askParse("x".repeat(33)));
  const ms = [{ ...m("a", "Austin"), ask: ["Rust", "Hiring"] }, { ...m("b", "Austin"), ask: ["rust"] }, m("c", "Austin")];
  assert.deepEqual(askTags(ms).map(t => `${t.t}:${t.n}`), ["Rust:2", "Hiring:1"]); assert.equal(askFilter(ms, "rust").length, 2);
  const c = cyCities(ms)[0];
  let h = cyMain(c, { signedIn: false });
  assert.match(h, /class="cy-ask" id="ask"/); assert.match(h, /href="\/city\/austin\?ask=rust#ask">Rust <span class="cy-k">2<\/span>/); assert.match(h, /Ask me about: <span class="cy-at">Rust · Hiring/);
  h = cyMain(c, { signedIn: false, ask: "hiring" });
  assert.match(h, /1 person to ask about Hiring/); assert.equal((h.match(/class="cy-c"/g) || []).length, 1); assert.match(h, /<mark class="cy-hit">Hiring<\/mark> · Rust/);
  assert.match(cyMain(c, { signedIn: false, ask: "go" }), /No one in Austin lists go yet/);
  assert.doesNotMatch(cyMain(cyCities([m("a", "X"), m("b", "X"), m("c", "X")])[0], { signedIn: false }), /cy-ask/);   // no tags: no row
  const b = await boot(); try {
    const cs = []; for (const [i, n] of ["Ann Ask", "Bob Ask", "Cy Ask"].entries()) cs.push(await google(b, `agents+ask${i}@joininboxhero.com`, n));
    db(b).prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true'))").run();
    const set = (ck, body) => fetch(b.base + "/settings", { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie: ck, origin: b.pub, "content-type": "application/x-www-form-urlencoded" }, body });
    await set(cs[0], "do=city&place=Austin&show=1&ask=" + encodeURIComponent("Rust, Obsidian plugins"));
    await set(cs[1], "do=city&place=Austin&show=1&ask=rust"); await set(cs[2], "do=city&place=Austin&show=1");
    assert.match(await (await fetch(b.base + "/settings", { headers: { "user-agent": UA, cookie: cs[0] } })).text(), /name="ask" value="Rust, Obsidian plugins"/);
    await set(cs[1], "do=city&place=Austin&show=1&ask=" + encodeURIComponent("a,b,c,d,e,f"));   // too many: kept as it was
    let html = await (await fetch(b.base + "/city/austin")).text();
    assert.match(html, />Rust <span class="cy-k">2<\/span>/); assert.match(html, /Obsidian plugins/);
    html = await (await fetch(b.base + "/city/austin?ask=rust", { headers: { "user-agent": UA } })).text();
    assert.match(html, /2 people to ask about Rust/); assert.equal((html.match(/class="cy-c"/g) || []).length, 2);
    assert.match(await (await fetch(b.base + "/city/austin", { headers: { "user-agent": UA, cookie: cs[2] } })).text(), /Tell people what to ask you about/);
    const ev = db(b).prepare("SELECT step, detail FROM funnel_events WHERE step IN ('fe_cal_tag_add','fe_cal_tag_filter')").all().map(e => e.step + ":" + e.detail);
    assert.ok(ev.includes("fe_cal_tag_add:2:2"), ev.join()); assert.ok(ev.includes("fe_cal_tag_filter:austin:rust"), ev.join());
  } finally { b.stop(); }
});
