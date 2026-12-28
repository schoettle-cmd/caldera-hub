// cal-product-signup-browser-limit-v1: 2 new accounts per browser in 24 hours on every web door, and the list of accounts the counts skip.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createHub } from "../dist/server.js";
const dirs = []; after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
const UA = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.1 Safari/605.1.15" };
async function boot(d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-blimit-"))) {
  dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid.apps", client_secret: "shh" }));
  fs.writeFileSync(path.join(d, "github-app.json"), JSON.stringify({ client_id: "cid", client_secret: "sec", slug: "caldera-test" }));
  const st = { claims: {}, mails: [], gh: null };
  const fake = async (u) => { u = String(u);
    if (u.includes("oauth2.googleapis.com/token")) return J({ id_token: jwt(st.claims) });
    if (u.includes("github.com/login/oauth/access_token")) return J({ access_token: "tok-" + st.gh.id, token_type: "bearer" });
    if (/api\.github\.com\/user$/.test(u)) return J(st.gh);
    if (/\/user\/emails/.test(u)) return J([]);
    if (/\/repos/.test(u)) return J([]);
    return J({}, 404); };
  const h = createHub({ dataDir: d, publicUrl: "http://hub.test", githubFetch: fake, limits: { newProfilesPerDay: 100, newProfilesPerMinute: 100 }, email: { send: async m => { st.mails.push(m); } } });
  const base = "http://127.0.0.1:" + await h.listen(0);
  return { h, d, st, base, stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
/** a browser: keeps cookies across requests */
const browser = () => { const jar = new Map(); return { jar,
  async go(b, p, init = {}) {
    const r = await fetch(b.base + p, { redirect: "manual", ...init, headers: { ...UA, ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}), ...init.headers } });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(";"), i = kv.indexOf("="); if (/Max-Age=0(;|$)/.test(c)) jar.delete(kv.slice(0, i)); else jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return r; },
  signOut() { for (const k of ["cal_own", "cal_s"]) jar.delete(k); } }; };
const google = async (b, w, email) => {
  const s = await w.go(b, "/auth/google"), state = new URL(s.headers.get("location")).searchParams.get("state");
  b.st.claims = { iss: "https://accounts.google.com", aud: "cid.apps", nonce: state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name: email.split("@")[0] };
  return w.go(b, `/auth/google/callback?state=${state}&code=abc`); };
const github = async (b, w, id) => {
  b.st.gh = { id, login: "dev" + id, name: "Dev " + id, created_at: "2015-01-01T00:00:00Z", public_repos: 3, followers: 3, html_url: "https://github.com/dev" + id };
  const s = await w.go(b, "/auth/github"), state = new URL(s.headers.get("location")).searchParams.get("state");
  return w.go(b, `/auth/github/callback?state=${state}&code=c${id}${Math.random()}`); };
const email = async (b, w, address) => {
  const f = await w.go(b, "/start", { method: "POST", headers: { origin: "http://hub.test", "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ email: address, text: "name: Person\nheadline: Hello", profile: "name: Person\nheadline: Hello" }).toString() });
  const m = b.st.mails.at(-1), t = /[?&]t=([A-Za-z0-9_-]+)/.exec(m?.text || JSON.stringify(m || {}))?.[1];
  assert.ok(t, "no confirm link, form said " + f.status);
  return w.go(b, "/start/confirm", { method: "POST", headers: { origin: "http://hub.test", "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ t }).toString() }); };
const db = b => { const x = new DatabaseSync(path.join(b.d, "hub.sqlite")); x.exec("PRAGMA busy_timeout=5000"); return x; };
const n = b => { const x = db(b); try { return x.prepare("SELECT (SELECT COUNT(*) FROM email_accounts) + (SELECT COUNT(*) FROM gh_accounts) n").get().n; } finally { x.close(); } };

test("the third account in 24 hours is refused on every door; signing in is not; another browser on the same network joins", async () => {
  const b = await boot(), w = browser();
  try {
    assert.equal((await google(b, w, "one@example.com")).status, 302); w.signOut();
    assert.equal((await email(b, w, "two@example.com")).status, 302); w.signOut();
    assert.equal(n(b), 2);
    for (const r of [await google(b, w, "three@example.com"), await email(b, w, "four@example.com"), await github(b, w, 5)]) {
      assert.equal(r.status, 429); assert.match(await r.text(), /<h1>Too many tries<\/h1>/); }
    assert.equal(n(b), 2);
    const x = db(b); assert.deepEqual(x.prepare("SELECT door, n FROM signup_refused ORDER BY door").all().map(r => ({ ...r })), [{ door: "email", n: 1 }, { door: "github", n: 1 }, { door: "google", n: 1 }]);
    assert.equal(x.prepare("SELECT COUNT(*) n FROM signup_throttle WHERE k LIKE ?").get("%" + w.jar.get("cal_nb") + "%").n, 0, "the id itself is not stored"); x.close();
    assert.equal((await google(b, w, "one@example.com")).status, 302, "sign-in to an existing account"); w.signOut();
    assert.equal((await google(b, w, "one@example.com")).status, 302, "and again");
    assert.equal((await google(b, browser(), "five@example.com")).status, 302, "same address, other browser"); assert.equal(n(b), 3);
  } finally { b.stop(); }
});

test("the GitHub door counts too, the limit survives a restart and ends after 24 hours", async () => {
  let b = await boot(); const w = browser(), d = b.d;
  try {
    assert.equal((await github(b, w, 11)).status, 302); w.signOut();
    assert.equal((await github(b, w, 12)).status, 302); w.signOut();
    b.stop(); b = await boot(d);
    assert.equal((await github(b, w, 13)).status, 429);
    assert.equal((await github(b, w, 11)).status, 302, "sign-in still works"); w.signOut();
    const x = db(b); x.prepare("UPDATE signup_throttle SET ts=ts-?").run(24 * 3600_000 + 1000); x.close();
    assert.equal((await github(b, w, 13)).status, 302);
  } finally { b.stop(); }
});

test("accounts on the list are not counted, keep working, and a wrong time changes nothing", async () => {
  const b = await boot(), a = browser(), c = browser();
  try {
    await email(b, a, "keep@example.com"); await new Promise(r => setTimeout(r, 1100)); await email(b, c, "skip@example.com");
    const x = db(b), rows = x.prepare("SELECT id, created FROM profiles ORDER BY created").all(), t = rows[1].created.slice(0, 19), day = b.h.admin["funnel-report"](1)[0];
    assert.equal(day.members.length, 2);
    x.prepare("INSERT OR IGNORE INTO member_days VALUES (?,?,'site')").run(rows[0].id, day.day); x.prepare("INSERT OR IGNORE INTO member_days VALUES (?,?,'site')").run(rows[1].id, day.day);
    x.prepare("INSERT INTO referrals (invitee, inviter, ts, via) VALUES (?,?,?,'email')").run(rows[1].id, rows[0].id, rows[1].created);
    const s0 = b.h.admin.refStats(7).last7; assert.equal(s0.active_players, 2); assert.equal(s0.invited_signups, 1);
    assert.ok(b.h.admin.countExclude([t, "2020-01-01T00:00:00"], "x").error);
    assert.equal(x.prepare("SELECT COUNT(*) n FROM count_excluded").get().n, 0);
    const r = b.h.admin.countExclude([t], "test case"); assert.equal(r.added, 1); assert.equal(r.listed, 1); assert.doesNotMatch(JSON.stringify(r), /cal:|@/);
    assert.equal(b.h.admin.countExclude([t], "again").added, 0);
    assert.equal(b.h.admin["funnel-report"](1)[0].members.length, 1);
    const s1 = b.h.admin.refStats(7).last7; assert.equal(s1.active_players, 1); assert.equal(s1.invited_signups, 0); assert.equal(s1.viral_factor, 0);
    assert.equal((await (await fetch(b.base + "/v1/info")).json()).profiles, 1);
    assert.equal(x.prepare("SELECT COUNT(*) n FROM profiles").get().n, 2, "the account stays");
    assert.equal((await c.go(b, "/settings")).status, 200, "and its session works"); x.close();
  } finally { b.stop(); }
});
