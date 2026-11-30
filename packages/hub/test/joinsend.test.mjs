// The email door of /join/<kind>: the whole path finishes (form, mail, confirm, live page), and a failed send
// shows plain words, never the mail provider's raw reply (11-29 sign-up check: a test address got the provider's JSON).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHub } from "../dist/server.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-joinsend-")), mails = [];
const hub = createHub({ dataDir: dir, publicUrl: "http://hub.test", limits: { newProfilesPerDay: 100 }, email: { send: async m => {
  if (/@reject\.test$/.test(m.to)) throw new Error('email send failed (422): {"message":"Invalid `to` field.","name":"validation_error"}');
  if (/@down\.test$/.test(m.to)) throw new Error("email send failed (503): upstream");
  mails.push(m);
} } });
const base = "http://127.0.0.1:" + await hub.listen(0);
after(() => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";
const post = (p, body) => fetch(base + p, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", origin: "http://hub.test", "user-agent": UA }, body: new URLSearchParams(body) });
const stampOf = h => h.match(/name="stamp" value="([^"]+)"/)[1];
async function join(kind, fields) {
  let r = await post("/join/" + kind, { ...fields, stamp: stampOf(await (await fetch(base + "/join/" + kind, { headers: { "user-agent": UA } })).text()) }), pg = await r.text();
  if (!/Check your email|couldn(&#39;|')t send/.test(pg)) { r = await post("/join/" + kind, { ...fields, stamp: stampOf(pg) }); pg = await r.text(); }   // under 4 s: one more tap
  return { status: r.status, pg };
}

test("email door: form, mail, confirm and the page goes live", async () => {
  const { status, pg } = await join("developer", { name: "Path Test", email: "path@mail.test" });
  assert.equal(status, 200); assert.match(pg, /Check your email/);
  const t = new URL(mails.at(-1).text.match(/https?:\/\/\S+start\/confirm\?t=\S+/)[0]).searchParams.get("t");
  const c = await post("/start/confirm", { t });
  assert.equal(c.status, 302); assert.match(c.headers.get("set-cookie") || "", /=/);
  const page = await fetch(base + "/@path-test/", { headers: { "user-agent": "Mozilla/5.0" } });
  assert.equal(page.status, 200); assert.match(await page.text(), /Path Test/);
});

test("a rejected address gets plain words and a 400, not the provider's JSON", async () => {
  const { status, pg } = await join("developer", { name: "Bad Addr", email: "x@reject.test" });
  assert.equal(status, 400);
  assert.match(pg, /couldn(&#39;|')t send to that address\. Check it for a typo and try again\./);
  assert.doesNotMatch(pg, /validation_error|422|Invalid `to`|\{&quot;|\{"/);
  assert.match(pg, /name="email"/, "the form comes back so they can fix the address");
});

test("a mail outage says try again in a minute, with a 502", async () => {
  const { status, pg } = await join("designer", { name: "Down Test", a: "Brand", email: "y@down.test" });
  assert.equal(status, 502); assert.match(pg, /Try again in a minute/); assert.doesNotMatch(pg, /upstream|503/);
});
