// Review 2026-12-24: a signed envelope must not be usable a second time by somebody who holds a copy of it.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";

let hub, base, dir;
const mike = C.newIdentity(), ana = C.newIdentity();
const post = (p, body) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
const get = p => fetch(base + p).then(async r => ({ status: r.status, body: r.headers.get("content-type")?.includes("json") ? await r.json() : await r.text() }));
const manifest = (id, handle, name, ts) => C.sign(id, "profile.manifest", { name, handle, boxKey: id.boxPublic, headline: "", daily: [], page: "index.html" }, ts);
const b64 = s => Buffer.from(s).toString("base64");
const ago = ms => new Date(Date.now() - ms).toISOString();

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-hub-replay-"));
  hub = createHub({ privateNamedSince: "9999-12-31T00:00:00Z", privateModeSince: "2999-01-01T00:00:00Z", dataDir: dir, publicUrl: "" });
  base = "http://127.0.0.1:" + await hub.listen(0);
});
after(() => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("bundle: a copy of the public manifest cannot replace the page files", async () => {
  const old = manifest(mike, "mike", "Mike v1", ago(60_000));
  assert.equal((await post(`/v1/profiles/${mike.id}/bundle`, { manifest: old, files: { "index.html": b64("<h1>one</h1>") } })).status, 200);
  const cur = manifest(mike, "mike", "Mike v2", ago(30_000));
  assert.equal((await post(`/v1/profiles/${mike.id}/bundle`, { manifest: cur, files: { "index.html": b64("<h1>two</h1>") } })).status, 200);
  // what everybody can read
  const pub = (await get(`/v1/profiles/mike`)).body.manifest;
  assert.equal(pub.sig, cur.sig);
  const same = await post(`/v1/profiles/${mike.id}/bundle`, { manifest: pub, files: { "index.html": b64("<h1>hacked</h1>") } });
  assert.equal(same.status, 409);
  assert.equal((await post(`/v1/profiles/${mike.id}/bundle`, { manifest: { ...pub, extra: 1 }, files: { "index.html": b64("<h1>hacked</h1>") } })).status, 409);
  const older = await post(`/v1/profiles/${mike.id}/bundle`, { manifest: old, files: { "index.html": b64("<h1>hacked</h1>") } });
  assert.equal(older.status, 409);
  assert.equal((await post("/v1/envelopes", old)).status, 409, "an old manifest does not put back the old name");
  const page = (await get("/@mike/")).body;
  assert.ok(page.includes("<h1>two</h1>") && !page.includes("hacked"));
  assert.equal((await get(`/v1/profiles/mike`)).body.name, "Mike v2");
  // the owner's next publish still works
  assert.equal((await post(`/v1/profiles/${mike.id}/bundle`, { manifest: manifest(mike, "mike", "Mike v3"), files: { "index.html": b64("<h1>three</h1>") } })).status, 200);
});

test("envelopes: a follow that was removed cannot be put back with a copy of the old request", async () => {
  assert.equal((await post("/v1/envelopes", manifest(ana, "ana", "Ana"))).status, 200);
  const reqEnv = C.sign(mike, "friend.request", { to: ana.id, note: "" });
  const first = await post("/v1/envelopes", reqEnv);
  assert.equal(first.status, 200); assert.ok(first.body.request);
  assert.equal((await post("/v1/envelopes", C.sign(mike, "friend.remove", { to: ana.id }))).status, 200);
  const again = await post("/v1/envelopes", reqEnv);
  assert.equal(again.status, 200); assert.equal(again.body.duplicate, true);
  assert.ok(!again.body.request, "the old request was not stored again");
  // an added key (not signed) or a new spelling of the signature does not make it a new envelope
  const padded = await post("/v1/envelopes", { ...reqEnv, extra: 1 });
  assert.equal(padded.status, 200); assert.equal(padded.body.duplicate, true);
});

test("delete: a manifest signed before the delete does not bring the profile back", async () => {
  const before = manifest(ana, "ana", "Ana old", ago(1000));
  assert.equal((await post("/v1/envelopes", C.sign(ana, "profile.delete", {}))).status, 200);
  assert.equal((await get(`/v1/profiles/ana`)).status, 404);
  assert.equal((await post(`/v1/profiles/${ana.id}/bundle`, { manifest: before, files: { "index.html": b64("x") } })).status, 409);
  assert.equal((await get(`/v1/profiles/ana`)).status, 404);
  await new Promise(r => setTimeout(r, 5));
  assert.equal((await post("/v1/envelopes", manifest(ana, "ana", "Ana new"))).status, 200, "the owner can publish again");
});
