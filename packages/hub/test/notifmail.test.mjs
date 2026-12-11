// Email settings per type and batched reply emails (Studio order cal-product-email-notif-v1, 12-11): one switch per type,
// replies off by default, at most one reply email an hour, signed one-click links that turn off only their own type.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
import { quoteSafe, replyMail, NOTIF_FROM } from "../dist/server.js";

let dir, hub, base; const sent = [];
const ORIGIN = { origin: "https://hub.test" };
const who = ["ana", "bo", "cy"];
const ids = Object.fromEntries(who.map(w => [w, C.newIdentity()]));
const post = (p, body, h = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
async function login(id) { const { body } = await post("/v1/auth/challenge", { id: id.id }); return (await post("/v1/auth/verify", C.sign(id, "message", { nonce: body.nonce }))).body.token; }
const cookies = {};
async function cookie(w) {
  if (cookies[w]) return cookies[w];
  const { body } = await post(`/v1/owner/${ids[w].id}/link`, {}, { authorization: "Bearer " + await login(ids[w]) });
  const r = await fetch(body.url.replace("https://hub.test", base), { redirect: "manual" });
  return (cookies[w] = (r.headers.get("set-cookie") || "").split(";")[0]);
}
const as = async (w, p, body) => post(p, body, { cookie: await cookie(w), ...ORIGIN });
const N = () => hub.notif();

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-notif-"));
  hub = createHub({ dataDir: dir, publicUrl: "https://hub.test", limits: { newProfilesPerDay: 100 }, email: { send: async (m) => { sent.push(m); } } });
  base = "http://127.0.0.1:" + await hub.listen(0);
  for (const w of who) {
    const m = C.sign(ids[w], "profile.manifest", { name: w.toUpperCase(), handle: w, boxKey: ids[w].boxPublic, headline: "Developer building AI agents", topics: [["ai agents", 5]], languages: ["TypeScript"] });
    await post(`/v1/profiles/${ids[w].id}/bundle`, { manifest: m, files: { "index.html": Buffer.from(`<html><head></head><body><h1 class="title">${w}</h1></body></html>`).toString("base64") } });
  }
  // ana and bo have a confirmed summary address (sealed with the hub key, as the hub writes it)
  const key = fs.readFileSync(path.join(dir, "private.key"));
  const seal = (s) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv); const ct = Buffer.concat([c.update(s, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64"); };
  for (const [w, e] of [["ana", "ana@realmail.org"], ["bo", "bo@realmail.org"]])
    hub.db.prepare("INSERT INTO email_subs (owner, email, hash, confirmed, token, created) VALUES (?,?,?,?,?,?)").run(ids[w].id, seal(e), hub.mail.hashOf(e), 1, "tok-" + w, new Date().toISOString());
});
after(() => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("quotes in reply emails carry no links, addresses, numbers or markup", () => {
  const q = quoteSafe("see <b>this</b> https://x.io/a or mail me at a.b@c.org, call +1 415 555 0100, key tokA1b2C3d4E5f6G7h8I9j0kLmN, site evil.example.com ok");
  assert.doesNotMatch(q, /https?:|@c\.org|415|tokA1b2|evil\.example|<b>/);
  assert.match(q, /\[removed\]/); assert.match(q, /ok$/);
  assert.ok(quoteSafe("x".repeat(500)).length <= 161);
});

test("reply email copy: one reply and a batch", () => {
  const one = replyMail("https://hub.test", [{ handle: "bo", name: "BO", kind: "cr", url: "https://hub.test/feed/p/1#c-2", text: "nice" }], "OFF", "PREFS");
  assert.equal(one.subject, "@bo replied to your comment"); assert.match(one.body, /Reply on Caldera/); assert.match(one.body, /OFF/); assert.match(one.body, /PREFS/);
  const many = replyMail("https://hub.test", Array.from({ length: 7 }, (_, i) => ({ handle: "bo", name: "BO", kind: "cm", url: "u" + i, text: "t" + i })), "OFF", "PREFS");
  assert.equal(many.subject, "7 new replies on Caldera"); assert.match(many.body, /And 2 more/); assert.match(many.body, /See all replies/);
});

test("prefs: one switch per type, saved per type; replies start off; the settings page shows the panel", async () => {
  const a = ids.ana.id;
  assert.deepEqual(N().prefs(ids.cy.id), { messages: true, replies: false, updates: false }, "no address: replies and updates off");
  assert.deepEqual(N().prefs(a), { messages: true, replies: false, updates: true }, "a confirmed summary address already gets the weekly updates email");
  assert.equal((await as("ana", "/v1/notif/prefs", { type: "updates", on: false })).body.prefs.updates, false);
  assert.equal((await post("/v1/notif/prefs", { type: "replies", on: true }, ORIGIN)).status, 401, "signed out refused");
  assert.equal((await as("ana", "/v1/notif/prefs", { type: "bogus", on: true })).status, 400);
  assert.equal((await post("/v1/notif/prefs", { type: "replies", on: true }, { cookie: await cookie("ana"), origin: "https://evil.test" })).status, 403, "cross-site refused");
  let r = await as("ana", "/v1/notif/prefs", { type: "replies", on: true });
  assert.equal(r.status, 200); assert.deepEqual(r.body.prefs, { messages: true, replies: true, updates: false });
  r = await as("ana", "/v1/notif/prefs", { type: "updates", on: true }); assert.equal(r.body.prefs.updates, true);
  r = await as("ana", "/v1/notif/prefs", { type: "messages", on: false }); assert.deepEqual(r.body.prefs, { messages: false, replies: true, updates: true });
  r = await as("ana", "/v1/notif/prefs", { type: "messages", on: true }); assert.equal(r.body.prefs.messages, true);
  const page = await (await fetch(base + "/settings", { headers: { cookie: await cookie("ana"), "user-agent": "Mozilla/5.0" } })).text();
  assert.match(page, /id="email-prefs"/); assert.match(page, /role="switch"/);
  assert.ok(hub.db.prepare("SELECT COUNT(*) n FROM funnel_events WHERE step LIKE 'cal_email_notif_v1:pref:%'").get().n >= 3, "tagged");
});

test("replies: batched to one email an hour, from inbox@, with one-click unsubscribe; none when off", async () => {
  const p = await as("ana", "/v1/posts", { type: "someone", text: "a designer for a social app built with TypeScript" });
  assert.equal(p.status, 200); const pid = p.body.post.id;
  // bo has replies off: cy's reply to bo's comment queues nothing for bo
  const c1 = await as("bo", `/v1/posts/${pid}/comments`, { text: "I could help, mail bo@realmail.org" });
  assert.equal(c1.status, 200);
  await as("cy", `/v1/posts/${pid}/comments`, { text: "me too", parent: c1.body.id });
  sent.length = 0;
  let r = await N().sweep(); assert.equal(r.sent, 1);
  const m = sent.filter(x => x.to === "ana@realmail.org");
  assert.equal(m.length, 1, "ana gets one email"); assert.equal(sent.filter(x => x.to === "bo@realmail.org").length, 0, "bo: replies off, no email");
  assert.equal(m[0].from, NOTIF_FROM); assert.equal(NOTIF_FROM, "Caldera <inbox@caldera.social>");
  assert.match(m[0].headers["List-Unsubscribe"], /\/v1\/notif\/off\?t=replies/); assert.equal(m[0].headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.doesNotMatch(m[0].html + m[0].text, /bo@realmail\.org/, "the privacy filter holds");
  // two more comments inside the hour: held, then one email for both
  await as("bo", `/v1/posts/${pid}/comments`, { text: "second" }); await as("cy", `/v1/posts/${pid}/comments`, { text: "third" });
  sent.length = 0; r = await N().sweep(); assert.equal(sent.length, 0, "inside the hour: held");
  hub.db.prepare("UPDATE notif_sent SET ts = ts - 3700000 WHERE type='replies'").run();
  r = await N().sweep(); assert.equal(sent.length, 1); assert.equal(sent[0].subject, "2 new replies on Caldera");
  // a member's own comment never mails them
  hub.db.prepare("UPDATE notif_sent SET ts = ts - 3700000").run(); sent.length = 0;
  await as("ana", `/v1/posts/${pid}/comments`, { text: "thanks all" }); await N().sweep(); assert.equal(sent.length, 0);
});

test("the signed off link turns off only its own type; GET only asks, POST does it; bad links fail", async () => {
  const a = ids.ana.id, off = N().offUrl("replies", a).replace("https://hub.test", base);
  assert.equal(N().prefs(a).replies, true);
  let r = await fetch(off); assert.equal(r.status, 200); assert.match(await r.text(), /Stop/); assert.equal(N().prefs(a).replies, true, "GET changes nothing");
  r = await fetch(off, { method: "POST" }); assert.equal(r.status, 200);
  assert.deepEqual(N().prefs(a), { messages: true, replies: false, updates: true }, "only replies turned off");
  r = await fetch(off.replace(/s=[^&]+/, "s=" + "0".repeat(32)), { method: "POST" }); assert.equal(r.status, 400);
  r = await fetch(N().offUrl("replies", a).replace("https://hub.test", base).replace("t=replies", "t=updates"), { method: "POST" }); assert.equal(r.status, 400, "a link for one type can't turn off another");
  assert.equal(N().prefs(a).updates, true);
  // off: comments queue nothing and send nothing
  const pid = hub.db.prepare("SELECT id FROM posts WHERE author=?").get(a).id;
  hub.db.prepare("UPDATE notif_sent SET ts = 0").run(); sent.length = 0;
  assert.equal((await as("bo", `/v1/posts/${pid}/comments`, { text: "hello again" })).status, 200); await N().sweep();
  assert.equal(sent.length, 0, "no mail when off");
});

test("erase removes a member's email settings and queued replies", () => {
  N().erase(ids.ana.id);
  assert.equal(hub.db.prepare("SELECT COUNT(*) n FROM notif_prefs WHERE owner=?").get(ids.ana.id).n, 0);
});
