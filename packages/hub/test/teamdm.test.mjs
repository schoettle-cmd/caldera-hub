// ret-caldera-team-hello-dm (12-06): the Caldera team account and its one hello message (no email)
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
const ids = { ana: C.newIdentity(), bo: C.newIdentity() };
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
import { build } from "esbuild";
const o = await build({ entryPoints: [new URL("../src/teamdm.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const T = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));

test("nearest active neighbour and the words", () => {
  const act = new Map([["far", { handle: "far", kind: "post", text: "x" }], ["bo", { handle: "bo", kind: "commits", commits: 12, repo: "rocket" }]]);
  assert.equal(T.nearestActive(["a", "bo", "me", "c", "far"], "me", act).handle, "bo");
  assert.equal(T.nearestActive(["me", "a"], "me", act), null);
  assert.equal(T.nearestActive(["x"], "me", act), null);
  const t = T.teamText({ name: "Ana Lee", nb: act.get("bo"), hub: "https://hub.test" });
  assert.equal(t, "Hi Ana,\n\n@bo lives next to you on the Caldera map and pushed 12 commits to rocket this week.\n\nSee their city: https://hub.test/@bo/city.html?src=teamdm\n\nCaldera team");
  assert.match(T.teamText({ name: "", nb: { handle: "z", kind: "meetup", text: "Coffee Thursday?" }, hub: "h" }), /^Hi,\n\n@z lives next to you on the Caldera map and posted a meetup this week: "Coffee Thursday\?"/);
});

const city = week => `<html><head></head><body><script type="application/json" id="city-data">${JSON.stringify({ districts: [{ name: "P", repos: [{ name: "rocket", project: "P", public: true, language: "Go", commits: 40, weeks: [], week, today: 0 }] }], private: false })}</script></body></html>`;
before(async () => {
  dir = __mkdtemp(path.join(os.tmpdir(), "caldera-team-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  for (const who of Object.keys(ids)) {
    const m = C.sign(ids[who], "profile.manifest", { name: who === "ana" ? "Ana Lee" : who, handle: who, boxKey: ids[who].boxPublic, listed: true });
    await post(`/v1/profiles/${ids[who].id}/bundle`, { manifest: m, files: { "index.html": Buffer.from("<html><head></head><body><h1 class=\"title\">x</h1></body></html>").toString("base64"), "city.html": Buffer.from(city(who === "ana" ? 0 : 7)).toString("base64") } });
  }
});
after(() => { hub.server.close(); });

test("one hello from the team account to a quiet member, no email, events", async () => {
  const old = new Date(Date.now() - 10 * 86400000).toISOString();
  hub.db.prepare("UPDATE profiles SET created=? WHERE handle='ana'").run(old);
  const n = hub.teamRun();
  const team = hub.teamId(), tp = hub.db.prepare("SELECT handle, name FROM profiles WHERE id=?").get(team);
  assert.deepEqual({ ...tp }, { handle: "caldera", name: "Caldera team" });
  const sent = hub.db.prepare("SELECT owner, nb, kind FROM team_dm").all();
  assert.equal(n, sent.length);
  if (n) {
    assert.equal(sent.length, 1); assert.equal(sent[0].nb, "bo"); assert.equal(sent[0].kind, "commits");
    assert.equal(hub.teamRun(), 0, "one message per member, ever");
    const U = { "user-agent": "Mozilla/5.0 (Macintosh) Safari/605.1" }, ck = await ownerCookie(ids.ana);
    await fetch(base + "/messages/@caldera", { headers: { ...U, cookie: ck } }); await fetch(base + "/messages/@caldera", { headers: { ...U, cookie: ck } });
    await fetch(base + "/@bo/city.html?src=teamdm", { headers: { ...U, "sec-fetch-mode": "navigate" } });
    const ev = hub.db.prepare("SELECT step, count(*) n FROM funnel_events WHERE step LIKE 'ret_cal_team_dm_%' GROUP BY step").all().map(r => r.step + ":" + r.n);
    assert.deepEqual(ev.sort(), ["ret_cal_team_dm_open:1", "ret_cal_team_dm_sent:1", "ret_cal_team_dm_visit:1"]);
  } else console.log("# world order has no test members here: send path not exercised");
});

test("a message from the team account never sends email (instant alert, digest or 48 h ping)", async () => {
  const d = __mkdtemp(path.join(os.tmpdir(), "caldera-teammail-")); const sent = [];
  const h2 = createHub({ dataDir: d, publicUrl: "http://hub.test", limits: { newProfilesPerDay: 100 }, email: { send: async m => { sent.push(m); } } });
  const b2 = "http://127.0.0.1:" + await h2.listen(0);
  try {
    const id = C.newIdentity();
    await fetch(b2 + `/v1/profiles/${id.id}/bundle`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ manifest: C.sign(id, "profile.manifest", { name: "Ana", handle: "ana", boxKey: id.boxPublic }), files: { "index.html": Buffer.from("<html><body>x</body></html>").toString("base64") } }) });
    h2.mail.suggest(id.id, "ana@realmail.dev", true, "github");
    assert.equal(h2.messages.system(h2.teamId(), id.id, "Hi Ana"), true);
    assert.equal(await h2.messages.sweepAlerts(0), 0); assert.equal(sent.length, 0);
    const dg = h2.messages.digestFor(id.id, "2000-01-01T00:00:00Z"); assert.ok(!dg || !JSON.stringify(dg).includes("caldera"), "not in the digest");
    assert.equal(await h2.messages.sweepPings(Date.now() + 3 * 86400000), 0);
  } finally { h2.server.close(); }
});
