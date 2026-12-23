// cal-growth-auth-outcome-v1: one row per GitHub/Google callback (new, returning, error), no_callback after 10 minutes, nothing personal but the member id
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import http from "node:http";
import { createHub } from "../dist/server.js";
const dirs = []; after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1";
const H = (x = {}) => ({ "user-agent": UA, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", ...x });
// a page load as a browser sends it (fetch() always says sec-fetch-mode: cors)
const open = (url, ua = UA) => new Promise((ok, no) => http.get(url, { headers: H({ "user-agent": ua }) }, r => { r.resume(); r.on("end", () => ok(r.statusCode)); }).on("error", no));
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";

test("auth outcome: GitHub and Google, new, returning, error, replay once, no callback, erase", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-autho-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "github-app.json"), JSON.stringify({ client_id: "x", client_secret: "y", slug: "t", id: 1, pem: crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs1", format: "pem" }) }));
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" }));
  let claims = {};
  const fake = async u => { u = String(u);
    if (u.includes("oauth2.googleapis.com/token")) return J({ id_token: jwt(claims) });
    if (u.includes("login/oauth/access_token")) return J({ access_token: "t", token_type: "bearer" });
    if (/\/user$/.test(u)) return J({ id: 7, login: "newbie", name: "N", public_repos: 1, followers: 1, created_at: "2019-01-01T00:00:00Z" });
    if (u.includes("/repos") || u.includes("/events") || u.includes("/emails")) return J([]);
    return J({}, 404); };
  const h = createHub({ dataDir: d, publicUrl: "http://hub.test", githubFetch: fake, limits: { newProfilesPerDay: 100 } }), base = "http://127.0.0.1:" + await h.listen(0);
  const rows = () => h.db.prepare("SELECT provider, outcome, detail, member FROM auth_outcomes ORDER BY rowid").all().map(r => ({ ...r }));
  const starts = () => h.db.prepare("SELECT COUNT(*) n FROM auth_starts").get().n;
  const go = (p, x) => fetch(base + p, { redirect: "manual", headers: H(x) });
  const begin = async (prov, x) => { const a = await go("/auth/" + prov, x); return { state: new URL(a.headers.get("location")).searchParams.get("state"), cookie: a.headers.getSetCookie().map(c => c.split(";")[0]).filter(c => !c.endsWith("=")).join("; ") }; };
  const settle = () => new Promise(r => setTimeout(r, 40));
  try {
    let s = await begin("github"); await settle(); assert.equal(starts(), 1);
    const cb = `/auth/github/callback?code=one&state=${s.state}`;
    await go(cb, { cookie: s.cookie }); await go(cb, { cookie: s.cookie }); await settle();
    assert.equal(starts(), 0); let r = rows(); assert.equal(r.length, 1, "a replayed callback is not a second row: " + JSON.stringify(r));
    assert.equal(r[0].provider + r[0].outcome, "githubnew"); assert.ok(r[0].member);
    s = await begin("github"); await go(`/auth/github/callback?code=two&state=${s.state}`, { cookie: s.cookie }); await settle();
    assert.equal(rows()[1].outcome, "returning"); assert.equal(rows()[1].member, r[0].member);
    s = await begin("github"); await go(`/auth/github/callback?error=access_denied&state=${s.state}`, { cookie: s.cookie }); await settle();
    assert.deepEqual(rows()[2], { provider: "github", outcome: "error", detail: "cancel", member: "" });
    for (const want of ["new", "returning"]) { s = await begin("google");
      claims = { iss: "https://accounts.google.com", aud: "cid", nonce: s.state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email: "ann@real.test", name: "Ann" };
      await go(`/auth/google/callback?code=a&state=${s.state}`, { cookie: s.cookie }); await settle(); assert.equal(rows().at(-1).provider + rows().at(-1).outcome, "google" + want); }
    await go("/auth/google/callback?code=a&state=zz"); await settle(); assert.equal(rows().at(-1).detail, "nocookie");
    const n = rows().length; await go("/auth/github/callback"); await go("/auth/github/callback?code=q&state=z", { "user-agent": "curl/8" }); await settle(); assert.equal(rows().length, n, "probes and scripts are not callbacks");
    await open(base + "/signin"); await begin("github", { "sec-fetch-user": "?1" }); await settle(); assert.equal(starts(), 1);
    const authOutcome = h.admin.authOutcome;
    assert.equal(authOutcome.sweep(), 0, "not before 10 minutes"); h.db.prepare("UPDATE auth_starts SET at = at - 601000").run();
    assert.equal(authOutcome.sweep(), 1); assert.deepEqual(rows().at(-1), { provider: "github", outcome: "no_callback", detail: "tap", member: "" });
    assert.ok(!/ann@|newbie|Mozilla|127\.0/.test(JSON.stringify(h.db.prepare("SELECT * FROM auth_outcomes").all())), "no address, login, browser or IP");
    authOutcome.erase(r[0].member); assert.equal(rows().filter(x => x.member === r[0].member).length, 0);
  } finally { h.server.closeAllConnections?.(); h.server.close(); }
});

test("start detail: tap and nav only from our own page after a page view, the rest direct; a completed start keeps its detail", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-autho-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" }));
  let claims = {}; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(claims) }) : J({}, 404);
  const h = createHub({ dataDir: d, publicUrl: "http://hub.test", githubFetch: fake, limits: { newProfilesPerDay: 100 } }), base = "http://127.0.0.1:" + await h.listen(0);
  const br = n => UA.replace("18_7", "18_" + n);   // each browser string is its own visitor
  const go = (p, n, x) => fetch(base + p, { redirect: "manual", headers: H({ "user-agent": br(n), ...x }) });
  const settle = () => new Promise(r => setTimeout(r, 40)), own = { referer: "http://hub.test/join" }, tap = { "sec-fetch-user": "?1" };
  const last = () => h.db.prepare("SELECT detail FROM auth_starts ORDER BY rowid DESC LIMIT 1").get().detail;
  const start = async (n, x, p = "/auth/google") => { const a = await go(p, n, x); await settle();
    return { detail: last(), state: new URL(a.headers.get("location")).searchParams.get("state"), cookie: a.headers.getSetCookie().map(c => c.split(";")[0]).filter(c => !c.endsWith("=")).join("; ") }; };
  const finish = async (s, n, email) => { claims = { iss: "https://accounts.google.com", aud: "cid", nonce: s.state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name: "Ann" };
    await go(`/auth/google/callback?code=a&state=${s.state}`, n, { cookie: s.cookie }); await settle(); return { ...h.db.prepare("SELECT outcome, detail FROM auth_outcomes ORDER BY rowid DESC LIMIT 1").get() }; };
  try {
    assert.equal((await start(1, { ...own, ...tap })).detail, "direct", "our Referer but no page view: a robot");
    await open(base + "/join", br(2)); assert.equal((await start(2, { ...own, ...tap })).detail, "tap"); assert.equal((await start(2, own)).detail, "nav");
    assert.equal((await start(2, tap)).detail, "direct", "no Referer after a page that sends one");
    assert.equal((await start(2, { ...tap, referer: "https://evil.test/hub.test" })).detail, "direct");
    await open(base + "/signin", br(3)); assert.equal((await start(3, tap, "/auth/google?from=signin")).detail, "tap", "/signin sends no Referer on purpose");
    await open(base + "/v1/world", br(4)); assert.equal((await start(4, { ...own, ...tap })).detail, "direct", "data is not a page view");
    assert.deepEqual(await finish(await start(5, tap), 5, "a@real.test"), { outcome: "new", detail: "direct" }, "a direct start still signs in and counts");
    await open(base + "/join", br(6)); assert.deepEqual(await finish(await start(6, { ...own, ...tap }), 6, "a@real.test"), { outcome: "returning", detail: "tap" });
    await open(base + "/join", br(7)); const real = Date.now; Date.now = () => real() + 61 * 60_000; try { assert.equal((await start(7, { ...own, ...tap })).detail, "direct", "the page view is older than 60 minutes"); } finally { Date.now = real; }
  } finally { h.server.closeAllConnections?.(); h.server.close(); }
});

test("llms.txt leads with the agent battle: /agents.md in the first 5 lines, then /agents and the switch; the rest is kept", () => {
  const t = fs.readFileSync(new URL("../../site/llms.txt", import.meta.url), "utf8"), top = t.split("\n").slice(0, 5).join("\n");
  assert.match(top, /cities battle each night/); assert.match(top, /https:\/\/caldera\.social\/agents\.md/);
  assert.ok(t.indexOf("/settings/agents") < t.indexOf("> Caldera is the social network")); assert.match(t, /relay\.caldera\.social\/llms\.txt/);
});
