// daily feature caldera-bring-a-colleague (12-06): "Invite one person you work with" on /world for members with a full profile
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
const CITY = `<div class="city-peek"><svg viewBox="0 0 10 10">${Array.from({ length: 6 }, (_, i) => `<polygon fill="#334455" points="${i},0 ${i + 1},0 ${i + 1},1"/>`).join("")}</svg></div>`;
before(async () => {
  dir = __mkdtemp(path.join(os.tmpdir(), "caldera-cw-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  for (const who of Object.keys(ids)) {
    const m = C.sign(ids[who], "profile.manifest", { name: who === "ana" ? "Ana Lee" : who, headline: who === "ana" ? "Builds agent tools" : "", handle: who, boxKey: ids[who].boxPublic });
    await post(`/v1/profiles/${ids[who].id}/bundle`, { manifest: m, files: { "index.html": Buffer.from(`<html><head></head><body><h1 class="title">${who}</h1>${CITY}</body></html>`).toString("base64") } });
  }
});
after(() => { hub.server.close(); });

test("colleague card: full profile only, plain world view, copy counted, close hides it for good", async () => {
  for (const id of [ids.ana.id, ids.bo.id]) hub.db.prepare("INSERT OR REPLACE INTO private_modes VALUES (?,?,?)").run(id, "show", new Date().toISOString());
  const ana = await ownerCookie(ids.ana), bo = await ownerCookie(ids.bo), B = { ...UA, "user-agent": "Mozilla/5.0 (Macintosh) Chrome/145.0" };
  const w = await (await fetch(base + "/world", { headers: { ...B, cookie: ana } })).text();
  assert.ok(w.includes('<section class="cw" id="cw"'), "shown to a member with a name, headline and city");
  assert.ok(/data-url="https:\/\/hub\.test\/i\/ana\?via=colleague&amp;ref=[0-9a-f]{12}"/.test(w) && w.includes(">Invite one person you work with</h2>"));
  assert.ok(!w.includes('class="cw-n"'), "no count at 0");
  assert.ok(w.indexOf('id="cw"') > w.lastIndexOf("</canvas>"), "after the map in the DOM");
  assert.ok(!(await (await fetch(base + "/world", { headers: { ...B, cookie: bo } })).text()).includes('id="cw"'), "no headline: no card");
  assert.ok(!(await (await fetch(base + "/world?view=battle", { headers: { ...B, cookie: ana } })).text()).includes('id="cw"'), "not on the battle view");
  assert.ok(!(await (await fetch(base + "/world", { headers: B })).text()).includes('id="cw"'), "not for visitors");
  const ev = (body, o = "https://hub.test") => fetch(base + "/v1/colleague/ev", { method: "POST", headers: { ...B, cookie: ana, origin: o, "content-type": "text/plain" }, body });
  assert.equal((await ev("copy", "https://evil.example")).status, 403);
  assert.equal((await ev("copy")).status, 204);
  assert.ok(hub.db.prepare("SELECT 1 FROM funnel_events WHERE step='colleague_invite_copy' AND detail='copy'").get());
  assert.ok(hub.db.prepare("SELECT 1 FROM funnel_events WHERE step='colleague_card_shown'").get());
  hub.db.prepare("INSERT INTO referrals VALUES (?,?,?,?)").run("cal:x", ids.ana.id, new Date().toISOString(), "colleague");
  assert.match(await (await fetch(base + "/world", { headers: { ...B, cookie: ana } })).text(), /class="cw-n">1 colleague joined from your link</);
  await ev("close");
  assert.ok(!(await (await fetch(base + "/world", { headers: { ...B, cookie: ana } })).text()).includes('id="cw"'), "closed for good");
});
