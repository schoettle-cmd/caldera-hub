// MB order 2026-12-28: a new email page can't post for 3 days; it hears the true time, keeps its draft, and never "Settings"
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";

const DAY = 86400_000, ORIGIN = "http://hub.test"; let hub, base, dir; const mails = [];
const sql = (s, ...a) => { const d = new DatabaseSync(path.join(dir, "hub.sqlite")); try { return /^SELECT/.test(s) ? d.prepare(s).all(...a) : d.prepare(s).run(...a); } finally { d.close(); } };
const jar = r => (r.headers.getSetCookie?.() || []).map(x => x.split(";")[0]).filter(x => !x.endsWith("=")).join("; ");
const form = (p, body, cookie = "") => fetch(base + p, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, cookie }, body: new URLSearchParams(body).toString() });
const post = (p, body, cookie = "", h = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie, ...h }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const feedOf = async cookie => (await fetch(base + "/feed", { headers: { cookie } })).text();
const TEXT = n => ({ type: "other", text: `a few people to trade notes with on topic ${n}` });
let n = 0;
async function email(age = 0) {
  const k = ++n; await form("/start", { text: `name: Mail Person ${k}\nheadline: Builds things`, email: `p${k}@realmail.test` });
  const r = await form("/start/confirm", { t: mails.at(-1).text.match(/confirm\?t=([A-Za-z0-9_-]+)/)[1] }); assert.equal(r.status, 302);
  const a = sql("SELECT profile_id id, handle, created FROM email_accounts ORDER BY rowid DESC LIMIT 1")[0];
  if (age) { a.created = new Date(Date.now() - age).toISOString(); sql("UPDATE email_accounts SET created=? WHERE profile_id=?", a.created, a.id); }
  return { ...a, cookie: jar(r) };
}
async function vault(handle, extra = {}) {   // a page whose owner decides about the listing (Obsidian; GitHub pages carry the same flag)
  const id = C.newIdentity();
  await post(`/v1/profiles/${id.id}/bundle`, { manifest: C.sign(id, "profile.manifest", { name: handle, handle, boxKey: id.boxPublic, headline: "x", ...extra }), files: { "index.html": Buffer.from("<html><head></head><body><h1>x</h1></body></html>").toString("base64") } });
  const ch = await post("/v1/auth/challenge", { id: id.id }), tk = (await post("/v1/auth/verify", C.sign(id, "message", { nonce: ch.body.nonce }))).body.token;
  const l = await post(`/v1/owner/${id.id}/link`, {}, "", { authorization: "Bearer " + tk });
  return { id: id.id, handle, cookie: jar(await fetch(l.body.url.replace(ORIGIN, base), { redirect: "manual" })) };
}
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-postwait-"));
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  fs.writeFileSync(path.join(dir, "github-app.json"), JSON.stringify({ id: 1, slug: "t", client_id: "cid", client_secret: "s", pem: privateKey.export({ type: "pkcs1", format: "pem" }) }));
  const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
  const u0 = { id: 991, login: "MailDev", type: "User", name: "Mail Dev", html_url: "https://github.com/MailDev", public_repos: 1, followers: 3, created_at: "2019-01-01T00:00:00Z" };
  const fake = async u => { u = String(u);
    if (u.endsWith("/access_token")) return J({ access_token: "tok", expires_in: 28800 });
    if (u.endsWith("/user") || /\/users\/maildev$/i.test(u)) return J(u0);
    if (/\/users\/maildev\/repos/i.test(u)) return J([{ name: "tool", full_name: "MailDev/tool", fork: false, private: false, language: "Go", pushed_at: new Date().toISOString(), created_at: "2020-01-01T00:00:00Z", size: 10, html_url: "https://github.com/MailDev/tool", stargazers_count: 4 }]);
    if (/\/repos\?|\/events|\/emails/.test(u)) return J([]); return J({}, 404); };
  hub = createHub({ founder: "mike", dataDir: dir, publicUrl: ORIGIN, githubFetch: fake, limits: { newProfilesPerDay: 100 }, email: { send: async m => { mails.push(m); } } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  await vault("mike");   // every new page gets an automatic friend link with the founder: that must not end the wait
});
after(() => { hub.server.closeAllConnections?.(); hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

let other, askId;
test("email page, day 0: the box says when, a refusal gives the time and keeps the text, and never uses up the hourly tries", async () => {
  other = await vault("olive"); const a = await post("/v1/posts", TEXT("x"), other.cookie); assert.equal(a.status, 200); askId = a.body.post.id;
  const m = await email(), opens = new Date(Date.parse(m.created) + 3 * DAY).toISOString();
  assert.ok(sql("SELECT COUNT(*) n FROM friends WHERE b=? AND kind='founder'", m.id)[0].n, "the automatic founder link is there");
  await form("/settings/page", { do: "update", text: "now:\n- Building a menu planner" }, m.cookie); await hub.emailPagesDaily();   // neither a save nor the nightly run lists it early
  const html = await feedOf(m.cookie);
  assert.match(html, /You can post from <time/); assert.ok(html.includes(`data-opens="${opens}"`)); assert.match(html, />Save draft<\/button>/);
  assert.doesNotMatch(html.match(/<p class="fd-wait">[\s\S]*?<\/p>/)[0], /GitHub|Settings/);
  for (const s of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(s[1]);   // every inline script still parses
  for (let i = 0; i < 14; i++) { const r = await post("/v1/posts", TEXT(i), m.cookie); assert.equal(r.status, 403, `try ${i + 1}`); assert.equal(r.body.opens, opens); assert.ok(r.body.error.includes(r.body.opens_text)); assert.doesNotMatch(r.body.error, /Settings/); }
  for (const [p, b] of [[`/v1/posts/${askId}/comments`, { text: "nice idea" }], [`/v1/posts/${askId}/help`, {}]]) { const r = await post(p, b, m.cookie); assert.equal(r.status, 403, p); assert.equal(r.body.opens, opens, p); assert.doesNotMatch(r.body.error, /Settings/); }
  assert.match(await feedOf(m.cookie), /data-draft="[^"]*topic 13/, "the refused text is the draft");
  assert.equal(sql("SELECT COUNT(*) n FROM posts WHERE author=?", m.id)[0].n, 0);
  assert.doesNotMatch(await feedOf(other.cookie), /topic 13/, "nobody else sees it");
  // the tries weren't used up: once the 3 days are over the first post goes through, at once and without the nightly run
  sql("UPDATE email_accounts SET created=? WHERE profile_id=?", new Date(Date.now() - 3 * DAY - 1000).toISOString(), m.id);
  const open = await feedOf(m.cookie); assert.doesNotMatch(open, /class="fd-wait"/); assert.match(open, /data-draft="[^"]*topic 13/); assert.equal(sql("SELECT COUNT(*) n FROM posts WHERE author=?", m.id)[0].n, 0, "a draft never posts itself");
  assert.equal((await post("/v1/posts", TEXT(13), m.cookie)).status, 200);
  assert.doesNotMatch(await feedOf(m.cookie), /data-draft=/, "posted: the draft is gone");
});
test("email page, just under and just over 3 days", async () => {
  const young = await email(3 * DAY - 60_000), old = await email(3 * DAY + 1000);
  assert.equal((await post("/v1/posts", TEXT("y"), young.cookie)).status, 403);
  assert.equal((await post("/v1/posts", TEXT("o"), old.cookie)).status, 200);
});
test("email page, day 0 with a follower: listed, can post", async () => {
  const m = await email(); assert.equal((await post("/v1/posts", TEXT("f"), m.cookie)).status, 403);
  await hub.emailPagesDaily(); sql("INSERT INTO friend_intents (owner, target, kind, ts) VALUES (?,?,'add',?)", other.id, m.id, new Date().toISOString());
  assert.equal((await post("/v1/posts", TEXT("f"), m.cookie)).status, 200);
  sql("DELETE FROM friend_intents WHERE target=?", m.id); await hub.emailPagesDaily();
  assert.match(await feedOf(m.cookie), />Post<\/button>/, "a page that was listed stays listed");
});
test("email page, day 0, GitHub connected: still waits, so the page doesn't offer it as a way in", async () => {
  const m = await email(), s = await fetch(base + "/auth/github", { redirect: "manual", headers: { cookie: m.cookie } }), st = new URL(s.headers.get("location")).searchParams.get("state");
  const cb = await fetch(base + `/auth/github/callback?state=${st}&code=x`, { redirect: "manual", headers: { cookie: m.cookie + "; " + jar(s) } });
  assert.match(cb.headers.get("location"), /gh=connected/); assert.equal(sql("SELECT profile_id p FROM gh_links WHERE gh_id=991")[0].p, m.id);
  assert.equal((await post("/v1/posts", TEXT("g"), m.cookie)).status, 403);
});
test("listing switched off by its owner: the Settings text stays; a moderated page gets no date; drafts go with the account", async () => {
  const off = await vault("offy", { listed: false }), r = await post("/v1/posts", TEXT("s"), off.cookie);
  assert.equal(r.status, 403); assert.equal(r.body.error, "List your page in People to post (Settings)."); assert.equal(r.body.opens, undefined);
  assert.doesNotMatch(await feedOf(off.cookie), /class="fd-wait"/);
  const m = await email(); assert.equal((await post("/v1/posts/draft", TEXT("keep"), m.cookie)).status, 200);
  assert.equal((await post("/v1/posts/draft", TEXT("keep"))).status, 401);
  sql("INSERT INTO moderation VALUES (?,?,?,?,?)", m.handle, m.id, "hidden", "test", new Date().toISOString());
  const h = await post("/v1/posts", TEXT("m"), m.cookie); assert.equal(h.status, 403); assert.equal(h.body.opens, undefined); assert.doesNotMatch(h.body.error, /Settings|from/);
  assert.doesNotMatch(await feedOf(m.cookie), /class="fd-wait"/);
  sql("DELETE FROM moderation WHERE id=?", m.id); await form("/settings/page", { do: "delete", sure: "on" }, m.cookie);
  assert.equal(sql("SELECT COUNT(*) n FROM post_drafts WHERE member=?", m.id)[0].n, 0);
});
