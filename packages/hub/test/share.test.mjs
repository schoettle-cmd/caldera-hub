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
const page = (h, cookie) => fetch(`${base}/@${h}/`, { headers: { ...UA, ...(cookie ? { cookie } : {}) } }).then(r => r.text());

before(async () => {
  dir = __mkdtemp(path.join(os.tmpdir(), "caldera-share-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  for (const who of Object.keys(ids)) {
    const m = C.sign(ids[who], "profile.manifest", { name: who === "ana" ? "Ana <Lee>" : who, handle: who, boxKey: ids[who].boxPublic });
    await post(`/v1/profiles/${ids[who].id}/bundle`, { manifest: m, files: { "index.html": Buffer.from(`<html><head></head><body><h1 class="title">${who}</h1><p>hi</p></body></html>`).toString("base64") } });
  }
});
after(() => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("every viewer gets a Share button with the profile's public address", async () => {
  const anon = await page("ana");
  assert.match(anon, /class="cb-shb"[^>]*data-url="https:\/\/hub\.test\/@ana\/"/, "anonymous visitor can share");
  assert.match(anon, /data-nm="Ana &lt;Lee&gt;"/, "name is escaped");
  assert.ok(anon.includes("Copy link") && anon.includes("sms:?&body=") && anon.includes("mailto:?subject="), "menu script ships with the page");
  const member = await page("ana", await ownerCookie(ids.bo));
  assert.match(member, /class="cb-shb"[^>]*data-url="https:\/\/hub\.test\/@ana\/"/, "signed-in member can share");
  const owner = await page("ana", await ownerCookie(ids.ana));
  // the owner: one "Share my city" card in place of the menu (daily feature caldera-share-city-card, Fable design share-city)
  assert.doesNotMatch(owner, /class="cb-shb"/, "one share entry point for the owner");
  assert.match(owner, /<section class="sc"[^>]*data-url="https:\/\/hub\.test\/@ana\/\?from=ana&amp;ref=[0-9a-f]{12}"/);
  assert.match(owner, /<img class="sc-img" src="https:\/\/hub\.test\/@ana\/card\.png"[^>]*alt="Preview picture of your city"/);
  assert.match(owner, />Share my city<\/h2><p class="sc-p">Post your city\. People who join from your link count as your invites\.<\/p><\/div>/, "no count line at 0");
  assert.match(owner, /href="https:\/\/hub\.test\/go\/share\?n=x&amp;h=ana"/); assert.match(owner, /href="https:\/\/hub\.test\/go\/share\?n=linkedin&amp;h=ana"/);
  assert.match(owner, /data-n="copy">Copy link</); assert.doesNotMatch(member, /class="sc"/, "visitors keep the menu");
});

test("Share my city: /go/share counts the tap and builds the network link itself; invited count and invited_signup", async () => {
  const BR = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15" };
  const x = await fetch(`${base}/go/share?n=x&h=ana`, { redirect: "manual", headers: BR });
  assert.equal(x.status, 302); const lx = new URL(x.headers.get("location"));
  assert.equal(lx.origin + lx.pathname, "https://twitter.com/intent/tweet"); const city = lx.searchParams.get("url"); assert.match(city, /^https:\/\/hub\.test\/@ana\/\?from=ana&ref=[0-9a-f]{12}$/);
  assert.equal(lx.searchParams.get("text"), "This is my city on Caldera. It grows with my work. Come see it and build your own.");
  const li = await fetch(`${base}/go/share?n=linkedin&h=ana`, { redirect: "manual", headers: BR });
  assert.equal(li.headers.get("location"), "https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(city));
  assert.equal((await fetch(`${base}/go/share?n=copy&h=ana&b=1`, { headers: BR })).status, 204);
  assert.equal((await fetch(`${base}/go/share?n=x&h=${encodeURIComponent("//evil.test")}`, { redirect: "manual", headers: BR })).headers.get("location"), "https://twitter.com/intent/tweet?text=" + encodeURIComponent("This is my city on Caldera. It grows with my work. Come see it and build your own.") + "&url=" + encodeURIComponent("https://hub.test/"));
  const { DatabaseSync } = await import("node:sqlite"), db = new DatabaseSync(path.join(dir, "hub.sqlite"));
  assert.deepEqual(db.prepare("SELECT detail FROM funnel_events WHERE step='share_city_click'").all().map(r => r.detail), ["x"], "one row per visitor per day: the first tap");
  const anaId = db.prepare("SELECT id FROM profiles WHERE handle='ana'").get().id, boId = db.prepare("SELECT id FROM profiles WHERE handle='bo'").get()?.id;
  assert.ok(boId, "bo has a page"); db.prepare("INSERT OR IGNORE INTO referrals VALUES (?,?,?,?)").run(boId, anaId, new Date().toISOString(), "email");
  db.close();
  const done = await page("ana", await ownerCookie(ids.ana));   // shared: one short done line, no big ask again (MB order 12-11)
  assert.match(done, /<section class="sc sc-done"[^>]*data-url="https:\/\/hub\.test\/@ana\/\?from=ana/);
  assert.match(done, /&#10003; You shared your city &middot; <span class="sc-n">1 person joined from your link<\/span>\. <button type="button" class="sc-l" data-n="copy">Copy link<\/button>/);
  assert.doesNotMatch(done, /Share my city<\/h2>|class="sc-img"|go\/share\?n=x/, "the ask is gone");
  const bo = await page("bo", await ownerCookie(ids.bo));
  assert.match(bo, /<section class="sc"[^>]*>/); assert.doesNotMatch(bo, /class="sc sc-done"/, "bo has not shared yet");
  await fetch(`${base}/go/share?n=copy&h=bo&b=1`, { headers: BR });   // a copy alone marks it done
  assert.match(await page("bo", await ownerCookie(ids.bo)), /class="sc sc-done"[\s\S]*You shared your city\. <button/);
});
