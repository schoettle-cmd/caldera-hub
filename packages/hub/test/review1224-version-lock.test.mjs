// Review 2026-12-24: a request with no valid signature must not record a client version for a member.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";

let hub, base, dir;
const mike = C.newIdentity();
const post = (p, body) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
const get = p => fetch(base + p).then(async r => ({ status: r.status, body: r.headers.get("content-type")?.includes("json") ? await r.json() : await r.text() }));
const manifest = (id, handle, name, ts) => C.sign(id, "profile.manifest", { name, handle, boxKey: id.boxPublic, headline: "", daily: [], page: "index.html" }, ts);
const b64 = s => Buffer.from(s).toString("base64");
const ago = ms => new Date(Date.now() - ms).toISOString();

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-hub-vlock-"));
  hub = createHub({ privateNamedSince: "9999-12-31T00:00:00Z", privateModeSince: "2999-01-01T00:00:00Z", dataDir: dir, publicUrl: "" });
  base = "http://127.0.0.1:" + await hub.listen(0);
});
after(() => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("bundle: an unsigned request cannot lock the owner out with a high client version", async () => {
  assert.equal((await post(`/v1/profiles/${mike.id}/bundle`, { manifest: manifest(mike, "mike", "Mike v1"), files: { "index.html": b64("<h1>one</h1>") }, v: "0.5.0" })).status, 200);
  await new Promise(r => setTimeout(r, 5));
  const bad = await post(`/v1/profiles/${mike.id}/bundle`, { manifest: { from: mike.id }, files: {}, v: "999.0.0" });
  assert.equal(bad.status, 400);
  await new Promise(r => setTimeout(r, 5));
  const ok = await post(`/v1/profiles/${mike.id}/bundle`, { manifest: manifest(mike, "mike", "Mike v4"), files: { "index.html": b64("<h1>four</h1>") }, v: "0.5.0" });
  assert.equal(ok.status, 200);
});

