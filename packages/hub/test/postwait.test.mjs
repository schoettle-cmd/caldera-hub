// MB orders 2026-12-28: a new email page posts from day 0 (1 text post a day, no links, the page stays unlisted); with the
// switch on it waits 3 days, hears the true time, keeps its draft, and never "Settings"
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

const DAY = 86400_000, ORIGIN = "http://hub.test"; let hub, base, dir; const mails = [], alarms = [];
const sql = (s, ...a) => { const d = new DatabaseSync(path.join(dir, "hub.sqlite")); try { return /^SELECT/.test(s) ? d.prepare(s).all(...a) : d.prepare(s).run(...a); } finally { d.close(); } };
const jar = r => (r.headers.getSetCookie?.() || []).map(x => x.split(";")[0]).filter(x => !x.endsWith("=")).join("; ");
const form = (p, body, cookie = "", ip = "10.1.0.1") => fetch(base + p, { method: "POST", redirect: "manual", headers: { "x-real-ip": ip, "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, cookie }, body: new URLSearchParams(body).toString() });
const post = (p, body, cookie = "", h = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie, ...h }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const feedOf = async cookie => (await fetch(base + "/feed", { headers: { cookie } })).text();
const TEXT = n => ({ type: "other", text: `a few people to trade notes with on topic ${n}` });
let n = 0;
async function email(age = 0) {
  const k = ++n; await form("/start", { text: `name: Mail Person ${k}\nheadline: Builds things`, email: `p${k}@realmail.test` }, "", "10.2.0." + k);
  const r = await form("/start/confirm", { t: mails.at(-1).text.match(/confirm\?t=([A-Za-z0-9_-]+)/)[1] }, "", "10.2.0." + k); assert.equal(r.status, 302);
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
  hub = createHub({ trustProxy: true, onAlarm: (text, urgent) => alarms.push({ text, urgent }), founder: "mike", dataDir: dir, publicUrl: ORIGIN, githubFetch: fake, limits: { newProfilesPerDay: 100 }, email: { send: async m => { mails.push(m); } } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  await vault("mike");   // every new page gets an automatic friend link with the founder: that must not end the wait
});
after(() => { hub.server.closeAllConnections?.(); hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

let other, askId;
const LINK = "honest feedback on my onboarding https://example.com/start", anon = p => fetch(base + p).then(async r => ({ status: r.status, text: await r.text() }));
const reset = () => { sql("DELETE FROM new_posts"); sql("DELETE FROM hub_meta WHERE k='post_wait'"); alarms.length = 0; };
test("address not confirmed: no page, no session, no post", async () => {
  const pages = sql("SELECT COUNT(*) n FROM email_accounts")[0].n, r = await form("/start", { text: "name: Not Yet\nheadline: Builds things", email: "notyet@realmail.test" });
  assert.equal((await post("/v1/posts", TEXT("u"), jar(r))).status, 401); assert.equal(sql("SELECT COUNT(*) n FROM email_accounts")[0].n, pages);
});
test("day 0 text: posted and seen by everyone, while the page stays out of People, search, sitemap and map; one post in 24 hours", async () => {
  other = await vault("olive"); const m = await email();
  const box = await feedOf(m.cookie); assert.match(box, /You can post now\.<\/b> New pages can post once in 24 hours, text only\. Links work from <time/); assert.match(box, />Post<\/button>/);
  for (const s of box.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(s[1]);
  const UA = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0", "sec-fetch-mode": "cors" };
  const r = await post("/v1/posts", { type: "other", text: "a few people to trade zebra notes with, @olive too" }, m.cookie, UA); assert.equal(r.status, 200); assert.deepEqual(r.body.notified, []); assert.equal(r.body.matches, undefined);
  assert.deepEqual(sql("SELECT detail d FROM funnel_events WHERE step='first_post'").map(x => x.d), ["email:0"]);
  assert.equal(sql("SELECT COUNT(*) n FROM alerts WHERE target=? AND body LIKE '%zebra%'", other.id)[0].n, 0, "no alert to the person it names");
  const id = r.body.post.id, page = await anon(`/feed/p/${id}`);
  assert.match((await anon("/feed")).text, /zebra notes/); assert.match(await feedOf(other.cookie), /zebra notes/); assert.equal(page.status, 200); assert.match(page.text, /name="robots" content="noindex"/);
  await hub.emailPagesDaily();
  assert.equal(JSON.parse(sql("SELECT manifest FROM profiles WHERE id=?", m.id)[0].manifest).body.listed, false);
  const items = JSON.parse((await anon("/v1/feed")).text).items; assert.deepEqual(items.filter(i => i.who?.handle === m.handle), [], "no joined or city item");
  for (const p of ["/people", "/sitemap-profiles.xml", `/people?q=${m.handle}`, "/v1/search?q=" + m.handle, "/world"]) assert.ok(!(await anon(p)).text.includes(`/@${m.handle}`), p);
  assert.equal((await post(`/v1/posts/${id}/comments`, { text: "count me in" }, other.cookie)).status, 200, "a member can answer it");
  assert.equal((await post(`/v1/posts/${id}/send`, { to: ["olive"] }, m.cookie)).status, 403);
  const two = await post("/v1/posts", { type: "work", text: "second text of the day" }, m.cookie); assert.equal(two.status, 403); assert.match(two.body.error, /once in 24 hours\. You can post again from/);
  assert.ok(Math.abs(Date.parse(two.body.opens) - Date.now() - DAY) < 60_000); assert.match(await feedOf(m.cookie), /You can post again from <time[\s\S]*data-draft|data-draft="[^"]*second text/);
  assert.equal((await post(`/v1/posts/${id}/delete`, {}, m.cookie)).status, 200); assert.equal((await post("/v1/posts", TEXT("again"), m.cookie)).status, 403, "deleting it does not free another");
  sql("UPDATE new_posts SET ts=? WHERE post=?", new Date(Date.now() - DAY - 1000).toISOString(), id); assert.equal((await post("/v1/posts", TEXT("next day"), m.cookie)).status, 200);
  assert.equal(sql("SELECT COUNT(*) n FROM funnel_events WHERE step='first_post'")[0].n, 1);
});
test("day 0 link: said before sending, refused in every form with the text kept, tries not used up; day 3: present limits", async () => {
  const m = await email(), opens = new Date(Date.parse(m.created) + 3 * DAY).toISOString(); assert.ok((await feedOf(m.cookie)).includes(`data-nolinks="${opens}"`));
  for (const t of [LINK, "see www.example.com for more", "my tool example.com needs testers", "write me on t.me/someone now", "try exam\u200bple.com today", "testers for http://example.org/x"]) { const r = await post("/v1/posts", { type: "feedback", text: t }, m.cookie); assert.equal(r.status, 400, t); assert.match(r.body.error, /^Links work from /); assert.equal(r.body.opens, opens); }
  assert.equal((await post("/v1/posts", { type: "clients", offer: "my tool", audience: ["devs"], stage: "beta", link: "https://example.com" }, m.cookie)).status, 400, "the old form too");
  for (let i = 0; i < 8; i++) await post("/v1/posts", { type: "feedback", text: LINK }, m.cookie);
  assert.match(await feedOf(m.cookie), /data-draft="[^"]*https:\/\/example\.com\/start/, "kept as the draft");
  const ok = await post("/v1/posts", { type: "recommend", rec: "tool", text: "Next.js and Socket.io, best pair for live apps e.g. chat" }, m.cookie); assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const old = await email(3 * DAY + 1000); for (const [t, x] of [["feedback", LINK], ["other", "notes on topic one"], ["work", "contract work in TypeScript"]]) assert.equal((await post("/v1/posts", { type: t, text: x }, old.cookie)).status, 200);
  assert.match((await post("/v1/posts", TEXT("four"), old.cookie)).body.error, /3 posts today/);
});
test("a report hides a new page's post at once until a person looks; other posts are not hidden by a report", async () => {
  reset(); const m = await email(), id = (await post("/v1/posts", TEXT("quokka"), m.cookie)).body.post.id;
  await post(`/v1/posts/${id}/report`, {}, m.cookie); assert.equal((await anon(`/feed/p/${id}`)).status, 200, "not by its own writer");
  assert.equal((await post(`/v1/posts/${id}/report`, {}, other.cookie)).status, 200);
  assert.equal((await anon(`/feed/p/${id}`)).status, 404); assert.doesNotMatch((await anon("/feed")).text, /quokka/);
  assert.equal(alarms.length, 1); assert.equal(alarms[0].urgent, false); assert.ok(alarms[0].text.includes(id) && !alarms[0].text.includes(m.handle));
  assert.equal((await post(`/v1/posts/${id}/close`, {}, m.cookie)).status, 404); assert.equal((await anon(`/feed/p/${id}`)).status, 404, "its writer can't bring it back");
  hub.admin["post-show"](id); assert.equal((await anon(`/feed/p/${id}`)).status, 200);
  await post(`/v1/posts/${id}/report`, {}, other.cookie); assert.equal((await anon(`/feed/p/${id}`)).status, 200, "checked: stays"); assert.equal(hub.admin["post-wait"]().flagged7d, 0);
  const lid = (await post("/v1/posts", { type: "code", text: "a parser for vault graphs" }, other.cookie)).body.post.id; await post(`/v1/posts/${lid}/report`, {}, m.cookie); assert.equal((await anon(`/feed/p/${lid}`)).status, 200);
});
test("3 reported or removed posts in 7 days switch the wait on, once, and a person can switch it off", async () => {
  reset(); const ids = []; for (let i = 0; i < 4; i++) { const m = await email(); ids.push((await post("/v1/posts", TEXT("s" + i), m.cookie)).body.post.id); }
  sql("UPDATE new_posts SET flagged=? WHERE post=?", new Date(Date.now() - 8 * DAY).toISOString(), ids[3]);   // an old one doesn't count
  await post(`/v1/posts/${ids[0]}/report`, {}, other.cookie); hub.admin["post-hide"](ids[0]); hub.admin["post-delete"](ids[1]); assert.equal(hub.admin["post-wait"]().on, false);
  hub.admin["post-hide"](ids[2]); assert.equal(hub.admin["post-wait"]().on, true); assert.equal(alarms.filter(a => a.urgent).length, 1);
  const m = await email(); assert.equal((await post("/v1/posts", TEXT("w"), m.cookie)).status, 403);
  await new Promise(r => setTimeout(r, 5)); assert.deepEqual([hub.admin["post-wait"]("off").on, hub.admin["post-wait"]().flagged7d], [false, 0]); assert.equal((await post("/v1/posts", TEXT("w"), m.cookie)).status, 200);
});
test("switch on: email page, day 0: the box says when, a refusal gives the time and keeps the text, and never uses up the hourly tries", async () => {
  reset(); hub.admin["post-wait"]("on"); const a = await post("/v1/posts", TEXT("x"), other.cookie); assert.equal(a.status, 200); askId = a.body.post.id;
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
test("switch on: email page, just under and just over 3 days", async () => {
  const young = await email(3 * DAY - 60_000), old = await email(3 * DAY + 1000);
  assert.equal((await post("/v1/posts", TEXT("y"), young.cookie)).status, 403);
  assert.equal((await post("/v1/posts", TEXT("o"), old.cookie)).status, 200);
});
test("switch on: email page, day 0 with a follower: listed, can post", async () => {
  const m = await email(); assert.equal((await post("/v1/posts", TEXT("f"), m.cookie)).status, 403);
  await hub.emailPagesDaily(); sql("INSERT INTO friend_intents (owner, target, kind, ts) VALUES (?,?,'add',?)", other.id, m.id, new Date().toISOString());
  assert.equal((await post("/v1/posts", TEXT("f"), m.cookie)).status, 200);
  sql("DELETE FROM friend_intents WHERE target=?", m.id); await hub.emailPagesDaily();
  assert.match(await feedOf(m.cookie), />Post<\/button>/, "a page that was listed stays listed");
});
test("switch on: email page, day 0, GitHub connected: still waits, so the page doesn't offer it as a way in", async () => {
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
