// Studio order cal-product-challenge-live-v1: the challenge flow and its counts in a running hub (CHALLENGE_LIVE=1)
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import vm from "node:vm";
import { createHub } from "../dist/server.js";
import * as C from "@caldera/core";
import { cityData, publicCity, renderCity } from "../../../../caldera/packages/plugin/test/city.build.mjs";

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const ua = n => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/14${n}.0.0.0 Safari/537.36`;
const nav = (n, x = {}) => ({ "user-agent": ua(n), "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "none", ...x });
const api = (n, x = {}) => ({ "user-agent": ua(n), "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", "sec-fetch-site": "same-origin", origin: "http://hub.test", "content-type": "application/json", ...x });

test("challenge links live: button, /vs, clean counts with no cookie, claim door, opt-out", async () => {
  const was = process.env.CHALLENGE_LIVE; process.env.CHALLENGE_LIVE = "1";
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-chlive-"));
  const fake = async u => { u = String(u);
    if (/\/users\/octo$/i.test(u)) return J({ id: 7, login: "octo", type: "User", name: "Octo", html_url: "https://github.com/octo" });
    if (/\/users\/octo\/repos\?/i.test(u)) return J([{ name: "kit", full_name: "octo/kit", language: "Go", size: 900, fork: false, private: false, html_url: "https://github.com/octo/kit", pushed_at: new Date().toISOString() }]);
    if (/commit_activity/.test(u)) return J(Array.from({ length: 52 }, () => ({ total: 2 })));
    return J({}, 404); };
  const hub = createHub({ dataDir: d, siteDir: path.join(import.meta.dirname, "../../site"), publicUrl: "http://hub.test", githubFetch: fake, growthPoll: false, limits: { newProfilesPerDay: 100 }, email: { send: async () => {} } });
  const port = await hub.listen(0);
  // node:http, not fetch: fetch overwrites sec-fetch-mode
  const go = (p, h, method = "GET", body) => new Promise((ok, no) => { const r = http.request({ port, host: "127.0.0.1", path: p, method, headers: h }, s => { let t = ""; s.on("data", c => t += c); s.on("end", () => ok({ status: s.statusCode, headers: s.headers, text: t })); }); r.on("error", no); r.end(body); });
  const counts = async () => JSON.parse((await go("/v1/challenges/counts", nav(1))).text);
  try {
    // a member with a city on the map
    const h = "lenger", id = C.newIdentity(), site = "http://127.0.0.1:" + port;
    const post = (p, body, hd = {}) => fetch(site + p, { method: "POST", headers: { "content-type": "application/json", ...hd }, body: JSON.stringify(body) }).then(r => r.json());
    const city = cityData([{ name: "app", project: "Work", public: true, language: "Go", commits: 300, weeks: [1, 2, 3], week: 3, today: 0, pushed: new Date().toISOString(), url: "https://github.com/lenger/app" }], () => ({ n: 0, paths: [] }), new Date().toISOString());
    const b64 = t => Buffer.from(t).toString("base64"), files = { "index.html": b64("<html><body>hi</body></html>"), "city.html": b64(renderCity({ name: h, handle: h }, publicCity(city, ["Work"], "show"))) };
    await post(`/v1/profiles/${id.id}/bundle`, { manifest: C.sign(id, "profile.manifest", { name: h, handle: h, boxKey: id.boxPublic }), files });
    const { nonce } = await post("/v1/auth/challenge", { id: id.id }), { token } = await post("/v1/auth/verify", C.sign(id, "message", { nonce }));
    const { url } = await post(`/v1/owner/${id.id}/link`, {}, { authorization: "Bearer " + token });
    const cookie = (await go(url.replace("http://hub.test", ""), nav(0))).headers["set-cookie"][0].split(";")[0];
    hub.admin.battle.optIn(id.id, { since: 0 });

    // the create button: for the member on /gh and the battle screen, not for a visitor
    assert.match((await go("/gh/octo", nav(0, { cookie }))).text, /data-vs-go/); assert.doesNotMatch((await go("/gh/octo", nav(1))).text, /data-vs-go/);
    assert.match((await go("/v1/world/battle/me", api(0, { cookie }))).text, /"chOn":1/);
    assert.equal((await go("/v1/challenges/seen", api(0, { cookie }), "POST", '{"place":"gh"}')).status, 200);
    const made = JSON.parse((await go("/v1/challenges", api(0, { cookie }), "POST", '{"login":"octo"}')).text); assert.equal(made.ok, true, JSON.stringify(made));

    // the signed-in home (cal-product-challenge-place-v1): the form after the stage's button; the Orpheus strip gives way while challenges are left
    hub.db.prepare("UPDATE profiles SET created=?").run(new Date(Date.now() - 20 * 864e5).toISOString());
    const stage = t => t.slice(t.indexOf('class="cta-row"'), t.indexOf('id="ln-pstage"'));
    const home = (await go("/", nav(0, { cookie }))).text; assert.match(stage(home), /id="home-challenge"[^>]* data-left="2"/); assert.doesNotMatch(home, /id="orpheus-home"|\{\{/);
    new vm.Script(/<script>(\/\* Home challenge form[\s\S]*?)<\/script>/.exec(home)[1]);
    assert.doesNotMatch((await go("/", nav(1))).text, /home-challenge|orpheus-home/, "a visitor sees no form");
    assert.equal(JSON.parse((await go("/v1/challenges", api(0, { cookie }), "POST", '{"login":"octo","place":"home"}')).text).left, 2, "an error says what is left");
    const ins = hub.db.prepare("INSERT INTO gh_challenges (id, by, login, night, at) VALUES (?,?,?,1,?)"); ins.run("x1", id.id, "o1", Date.now()); ins.run("x2", id.id, "o2", Date.now());
    const zero = (await go("/", nav(0, { cookie }))).text; assert.match(zero, /id="home-challenge"[^>]* data-left="0"/); assert.match(zero, /id="orpheus-home"/, "with none left the strip is back");
    hub.db.prepare("DELETE FROM gh_challenges WHERE id IN ('x1','x2')").run(); process.env.CHALLENGE_LIVE = "0"; assert.doesNotMatch((await go("/", nav(0, { cookie }))).text, /home-challenge/); process.env.CHALLENGE_LIVE = "1";

    // a robot reads the page and follows the claim link, no script: no clean count
    const vs = `/vs/${h}/octo`; await go(vs, nav(2)); await go(vs + "/claim", nav(2));
    let n = (await counts()).all; assert.equal(n.challenge_view, undefined); assert.equal(n.challenge_claim_tap, undefined); assert.equal(n.challenge_claim_tap_raw, 1);

    // a browser with no cookie: run the page's own script and send what it sends
    const page = await go(vs, nav(3)); assert.equal(page.status, 200); assert.equal(page.headers["set-cookie"], undefined, "no new cookie");
    const attr = /data-vs-seen="([^"]+)"/.exec(page.text)[1], js = [...page.text.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(t => t.includes("[data-vs-seen]")), sent = [];
    const doc = { visibilityState: "visible", prerendering: true, on: {}, querySelectorAll: () => [], querySelector: q => q === "[data-vs-seen]" ? { dataset: { vsSeen: attr } } : null, addEventListener(k, f) { this.on[k] = f; } };
    vm.runInNewContext(js, { document: doc, fetch: (u, o) => { sent.push([u, o.method]); return Promise.resolve(); }, setInterval() {}, setTimeout() {}, navigator: {}, location: {} });
    assert.deepEqual(sent, [], "a prerendered page is no view"); doc.prerendering = false; doc.on.prerenderingchange(); doc.on.visibilitychange();
    assert.deepEqual(sent, [[vs + "/seen", "POST"]], "one signal");
    assert.equal((await go(sent[0][0], api(3), "POST")).status, 204);
    const cl = await go(vs + "/claim", nav(3)); assert.equal(cl.status, 302); assert.match(cl.headers.location, /^\/join\/developer\?gh=octo&ref=ch-/);
    n = (await counts()).all; assert.equal(n.challenge_view, 1); assert.equal(n.challenge_claim_tap, 1); assert.equal(n.challenge_claim_tap_raw, 2);
    assert.equal((await counts()).last7.button_seen.gh, 1);
    assert.match((await go(cl.headers.location, nav(3))).text, /13/, "the claim door keeps the age line");
    assert.equal((await go(vs + "/card.png", nav(3))).status, 200);

    // the remove form takes /vs, its card and its claim door down at once; a restore brings them back
    const hid = await go("/claim/octo/remove", api(4, { "content-type": "application/x-www-form-urlencoded" }), "POST", "act=hide&u=octo"); assert.equal(hid.status, 200, hid.text.slice(0, 300));
    for (const x of ["", "/card.png", "/claim"]) assert.equal((await go(vs + x, nav(4))).status, 404, "hidden: " + x);
    assert.match(JSON.parse((await go("/v1/challenges", api(0, { cookie }), "POST", '{"login":"octo"}')).text).error, /asked not to be challenged/);
    assert.equal(hub.admin.frontier.store.restore("octo"), true); assert.equal((await go(vs, nav(4))).status, 200);

    // opt-out: 303 back to a page that shows nothing more
    const out = await go(vs + "/optout", api(3, { "content-type": "application/x-www-form-urlencoded" }), "POST", "login=octo"); assert.equal(out.status, 303); assert.equal(out.headers.location, vs);
    const gone = await go(vs, nav(3)); assert.equal(gone.status, 200); assert.match(gone.text, /This page is not available/); assert.doesNotMatch(gone.text, /octo/);
    for (const a of ["/card.png", "/claim"]) assert.equal((await go(vs + a, nav(3))).status, 404);
    assert.ok(!hub.db.prepare("SELECT who FROM challenge_events").all().some(r => r.who.includes("ip:") || r.who.includes("127.0.0.1")), "no address stored");
  } finally { if (was === undefined) delete process.env.CHALLENGE_LIVE; else process.env.CHALLENGE_LIVE = was; hub.server.closeAllConnections?.(); hub.server.close(); fs.rmSync(d, { recursive: true, force: true }); }
});
