// The first-screen sign-up buttons on a member's page and city (cal-growth-member-first-screen-join-v1).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";

let hub, base, dir;
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const NAV = { "user-agent": CHROME, "sec-fetch-mode": "navigate", "sec-fetch-site": "none", accept: "text/html" };
const ids = { mike: C.newIdentity(), ana: C.newIdentity() };
const post = (p, body, token) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, headers: r.headers, body: await r.json().catch(() => null) }));
const page = (p, headers = {}) => fetch(base + p, { redirect: "manual", headers: { ...NAV, ...headers } });
const go = (q, headers = {}) => page("/join/go?" + q, headers);
const details = step => hub.db.prepare("SELECT detail FROM funnel_events WHERE step=?").all(step).map(r => r.detail);
const MF = 'id="cmf"';

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-mf-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  const html = Buffer.from('<html><head></head><body><header class="nav">x</header><h1>hi</h1></body></html>').toString("base64");
  for (const who of ["mike", "ana"]) {
    const m = C.sign(ids[who], "profile.manifest", { name: who, handle: who, boxKey: ids[who].boxPublic });
    await post(`/v1/profiles/${ids[who].id}/bundle`, { manifest: m, files: { "index.html": html, "city.html": html, "about.html": html } });
  }
});
after(() => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("signed out: one group on the profile and on the city, with the page owner in both links", async () => {
  for (const p of ["/@mike/", "/@mike/city.html"]) {
    const r = await page(p), t = await r.text();
    assert.equal(r.status, 200, p);
    assert.equal(t.split(MF).length - 1, 1, p + ": one group");
    const sec = t.slice(t.indexOf(MF), t.indexOf("</aside>", t.indexOf(MF)));
    for (const d of ["google", "code"]) assert.ok(sec.includes(`/join/go?door=${d}&#38;tp=member-first&#38;from=mike"`), `${p}: ${d}`);
    assert.ok(!/<form/i.test(sec), "plain links only");
    const city = p.endsWith("city.html");
    assert.ok(sec.includes(`data-cmf="${city ? "city" : "profile"}"`), p + ": page type");
    assert.ok(sec.includes("Make your own page") && sec.includes("Sign up with Google") && sec.includes("Sign up with GitHub"), p + ": words");
    assert.equal(sec.includes("GitHub adds your city"), city, p + ": the city promise is on city pages only");
    assert.match(t, /<\/header><aside class="cmf" id="cmf"/, p + ": directly after the site header");
    assert.ok(t.includes(".cmf{--ch-bg"), p + ": styles are on the page");
    assert.match(r.headers.get("vary") || "", /Cookie/, p + ": the cache keeps signed-in and signed-out apart");
  }
});

test("inside the Facebook and Instagram browsers GitHub is the one button", async () => {
  for (const x of [" Instagram 361.0.0.35.82", " [FBAN/FBIOS;FBAV/490.0.0.1]"]) assert.ok((await (await page("/@mike/", { "user-agent": CHROME + x })).text()).includes('class="cmf cmf-inapp"'), x);
});

test("no group: crawlers, other pages, unknown members, the owner view", async () => {
  assert.ok(!(await (await page("/@mike/", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" })).text()).includes(MF));
  for (const p of ["/@mike/about.html", "/@nobody/", "/people", "/@mike/?caldera=owner"]) { const r = await page(p); assert.ok(r.status < 500, p); assert.ok(!(await r.text()).includes(MF), p); }
});

test("no group for a signed-in member, on their own page or another's", async () => {
  const t = crypto.randomBytes(32).toString("hex"), cookie = "cal_own=" + t;
  hub.db.prepare("INSERT INTO owner_sessions VALUES (?,?,?,?)").run(crypto.createHash("sha256").update(t).digest("hex"), ids.ana.id, new Date().toISOString(), Date.now() + 86_400_000);
  assert.ok(!(await (await page("/@mike/", { cookie })).text()).includes('data-state="out"'), "the test is signed in");
  for (const p of ["/@ana/", "/@mike/", "/@mike/city.html"]) assert.ok(!(await (await page(p, { cookie })).text()).includes(MF), p);
});

test("a tap goes to the door with the inviter, sets both cookies and counts once per door; a prefetch does not count", async () => {
  const g = await go("door=google&tp=member-first&from=mike"), c = await go("door=code&tp=member-first&from=mike", { "user-agent": CHROME + " Edg/145" });   // a second person: one count per person and day
  assert.equal(g.headers.get("location"), "/auth/google?invite=mike");
  assert.equal(c.headers.get("location"), "/auth/github?invite=mike");
  const ck = g.headers.getSetCookie().join("\n");
  assert.match(ck, /cal_tp=member-first;/); assert.match(ck, /cal_inv=mike;/);
  await go("door=google&tp=member-first&from=mike", { "sec-purpose": "prefetch" });
  assert.deepEqual(details("member_first_click").sort(), ["code", "google"]);
  const bad = await go("door=google&tp=member-first&from=%3Cx%3E");
  assert.equal(bad.status, 302); assert.equal(bad.headers.get("location"), "/auth/google?invite=x", "only handle characters pass");
});

test("shown counts with the event tag", async () => {
  await fetch(base + "/v1/gate/ev", { method: "POST", headers: { "user-agent": CHROME, "content-type": "text/plain", "sec-fetch-mode": "cors" }, body: "member-first:shown" });
  assert.deepEqual(details("member_first_shown"), ["cal-growth-member-first-screen-join-v1"]);
});
