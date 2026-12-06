// daily feature caldera-meetup-posts (12-06): one-line meetups on /world, "I'm in", poster sees who is in
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
import { after as __afterAll } from "node:test";
const __tmpDirs = [];
const __mkdtemp = (p) => { const d = fs.mkdtempSync(p); __tmpDirs.push(d); return d; };
__afterAll(() => { for (const d of __tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });   // temp hubs are removed after the file's tests, even when one fails

let hub, base, dir;
const UA = { "user-agent": "Mozilla/5.0" };
const ids = { ana: C.newIdentity(), bo: C.newIdentity(), cy: C.newIdentity() };
const post = (p, body, h = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
async function login(id) {
  const { body } = await post("/v1/auth/challenge", { id: id.id });
  return (await post("/v1/auth/verify", C.sign(id, "message", { nonce: body.nonce }))).body.token;
}
async function ownerCookie(id) {
  const { body } = await post(`/v1/owner/${id.id}/link`, {}, { authorization: "Bearer " + await login(id) });
  const r = await fetch(body.url.replace("https://hub.test", base), { redirect: "manual" });
  return (r.headers.get("set-cookie") || "").split(";")[0];
}
before(async () => {
  dir = __mkdtemp(path.join(os.tmpdir(), "caldera-mu-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  for (const who of Object.keys(ids)) {
    const m = C.sign(ids[who], "profile.manifest", { name: who, handle: who, boxKey: ids[who].boxPublic });
    await post(`/v1/profiles/${ids[who].id}/bundle`, { manifest: m, files: { "index.html": Buffer.from(`<html><head></head><body><h1>${who}</h1></body></html>`).toString("base64") } });
  }
  const p3 = hub.db.prepare("INSERT INTO profile3 (profile_id, place, skipped) VALUES (?,?,1)");
  p3.run(ids.ana.id, "Berlin"); p3.run(ids.bo.id, "Berlin"); p3.run(ids.cy.id, "Oslo");
});
after(() => { hub.server.close(); });

test("meetups: post, I'm in, poster sees who, one open at a time, close; visitors see nothing", async () => {
  const ck = { ana: await ownerCookie(ids.ana), bo: await ownerCookie(ids.bo), cy: await ownerCookie(ids.cy) };
  const H = who => ({ "user-agent": "Mozilla/5.0 (" + who + ") Safari/605.1", cookie: ck[who] });
  const world = who => fetch(base + "/world", { headers: H(who) }).then(r => r.text());
  const form = (who, p, body = "", o = "https://hub.test") => fetch(base + p, { method: "POST", redirect: "manual", headers: { ...H(who), origin: o, "content-type": "application/x-www-form-urlencoded" }, body });
  assert.ok(!(await (await fetch(base + "/world", { headers: UA })).text()).includes('id="mu"'), "visitors: nothing");
  let w = await world("ana");
  assert.ok(w.includes('<section class="mu" id="mu"') && w.includes('placeholder="Coffee Thursday in Berlin?"') && w.includes("No meetups in Berlin yet."));
  assert.ok(w.indexOf('id="mu"') < w.indexOf('class="w-extras"'), "before the extras");
  assert.equal((await form("ana", "/v1/meetups", "text=x", "https://evil.example")).status, 403);
  assert.match((await form("ana", "/v1/meetups", "text=" + "x".repeat(81))).headers.get("location"), /mu=long/);
  assert.match((await form("ana", "/v1/meetups", "text=%20")).headers.get("location"), /mu=empty/);
  assert.equal((await form("ana", "/v1/meetups", "text=" + encodeURIComponent("Coffee Thursday at <Bonanza>?"))).headers.get("location"), "/world#mu");
  assert.match((await form("ana", "/v1/meetups", "text=again")).headers.get("location"), /mu=open/);
  await form("cy", "/v1/meetups", "text=Oslo+lunch");
  const id = hub.db.prepare("SELECT id FROM meetups WHERE text LIKE 'Coffee%'").get().id;
  w = await world("bo");
  assert.ok(w.includes("Coffee Thursday at &lt;Bonanza&gt;?") && w.includes(">In Berlin</h3>") && w.includes(">Other cities</h3>"));
  assert.ok(w.indexOf("Bonanza") < w.indexOf("Oslo lunch"), "own city first");
  assert.ok(!w.includes("In so far") && !w.includes("Nobody is in yet"), "only the poster sees who is in");
  const j = await (await fetch(base + `/v1/meetups/${id}/in`, { method: "POST", headers: { ...H("bo"), origin: "https://hub.test", accept: "application/json" } })).json();
  assert.deepEqual(j, { ok: true, in: true, count: 1 });
  assert.ok((await world("bo")).includes("You&rsquo;re in"));
  assert.match((await form("ana", `/v1/meetups/${id}/in`)).headers.get("location"), /mu=gone/, "no I'm in on your own");
  w = await world("ana");
  assert.ok(w.includes('In so far: <a href="/@bo/">@bo</a>') && w.includes("You have one open meetup") && !w.includes('class="mu-post"'));
  const steps = hub.db.prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'meetup_%'").all();
  assert.ok(steps.some(s => s.step === "meetup_post" && s.detail === "berlin") && steps.some(s => s.step === "meetup_join" && s.detail === String(id)), JSON.stringify(steps));
  await form("bo", `/v1/meetups/${id}/close`);
  assert.ok((await world("bo")).includes("Bonanza"), "only the poster can close");
  await form("ana", `/v1/meetups/${id}/close`);
  w = await world("ana");
  assert.ok(!w.includes("Bonanza") && w.includes('class="mu-post"'));
});
