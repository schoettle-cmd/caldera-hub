// cal-product-public-cities-v1, part A: one opt-out check before the first GitHub request in every path, removal deletes what we stored,
// a restore builds it again, the alarm at 5 a day, and the post tag from the first page through the GitHub sign-in to the claim.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto"; import fs from "node:fs"; import http from "node:http"; import os from "node:os"; import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
const dirs = []; after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const FORM = { "content-type": "application/x-www-form-urlencoded", origin: "https://hub.test" };
const UA = n => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_${n} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1`;
const pem = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs1", format: "pem" });
let nextId = 100; const idOf = {};

async function hub({ alarms = [] } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-pubcity-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "github-app.json"), JSON.stringify({ client_id: "x", client_secret: "y", slug: "t", id: 1, pem }));
  const seen = [], g = { me: "nobody", busy: false, onUser: null };
  const gh = async url => { const u = new URL(String(url));
    if (u.pathname.includes("access_token")) return J({ access_token: "t", token_type: "bearer" });
    const user = lc => ({ id: idOf[lc] ??= nextId++, login: lc, type: "User", name: "Real Name", public_repos: 1, followers: 9000, created_at: "2019-01-01T00:00:00Z" });
    if (u.pathname === "/user") return J(user(g.me));
    const m = /^\/(?:users|orgs|repos)\/([^/]+)(\/repos)?/.exec(u.pathname); if (!m) return J([]);
    const lc = decodeURIComponent(m[1]).toLowerCase(); seen.push(lc);
    if (g.busy) return J({ message: "busy" }, 503);
    if (m[2]) return J([{ name: "alpha", full_name: lc + "/alpha", language: "Go", size: 900, fork: false, private: false, archived: false, pushed_at: new Date().toISOString(), created_at: "2020-01-01T00:00:00Z", html_url: `https://github.com/${lc}/alpha` }]);
    if (u.pathname.startsWith("/users/") && u.pathname.split("/").length === 3) { g.onUser?.(lc); return J(user(lc)); }
    return J([]); };
  const h = createHub({ dataDir: d, siteDir: path.join(import.meta.dirname, "../../site"), publicUrl: "https://hub.test", githubFetch: gh, growthPoll: false, limits: { newProfilesPerDay: 100 }, onAlarm: t => alarms.push(t), email: { send: async () => {} } });
  const port = await h.listen(0);
  after(() => { h.server.closeAllConnections?.(); h.server.close(); h.privateServer?.close?.(); });
  // node:http: fetch() overwrites sec-fetch-mode
  const go = (p, hd = {}, method = "GET", body) => new Promise((ok, no) => { const r = http.request({ port, host: "127.0.0.1", path: p, method, headers: hd }, s => { let t = ""; s.on("data", c => t += c); s.on("end", () => ok({ status: s.statusCode, html: t, loc: s.headers.location, set: s.headers["set-cookie"] || [] })); }); r.on("error", no); r.end(body); });
  return { h, d, go, seen, g, alarms, FR: h.admin.frontier, OPT: h.admin.optout, db: h.db };
}
const jar = r => r.set.map(c => c.split(";")[0]).filter(c => !c.endsWith("=")).join("; ");

test("each opt-out list blocks the first GitHub request in every path; a restore undoes it", async () => {
  const { d, go, seen, FR, OPT, db } = await hub();
  const lists = {
    block: lc => FR.takeOff(lc, null), file: lc => OPT.takeByFile(lc),
    challenge: lc => OPT.take(lc, () => db.prepare("INSERT INTO challenge_optout (h, at) VALUES (?,?)").run(crypto.createHash("sha256").update("caldera-challenge:lg:" + lc).digest("hex"), Date.now())) };
  for (const [name, put] of Object.entries(lists)) {
    const lc = "out-" + name; put(lc); assert.equal(OPT.out(lc.toUpperCase()), true, name + ": any letter case");
    for (const p of ["", "/career", "/badge.svg", "/skyline.svg", "/card.png"]) { const r = await go(`/gh/${lc}${p}`); assert.ok(r.status >= 300, `${name} ${p} ${r.status}`); }
    assert.equal((await FR.look(lc, null)).st, "removed", name); assert.equal(await FR.seedSome([lc], 5), 0, name);
    assert.deepEqual(seen.filter(x => x === lc), [], name + ": GitHub was never asked");
    assert.equal(fs.existsSync(path.join(d, "gh-preview", lc + ".json")), false);
    const r = await FR.restore(lc); assert.deepEqual(r, { ok: true, land: false }); assert.equal(OPT.out(lc), false);
    assert.equal((await go("/gh/" + lc)).status, 200, name + ": back after a restore"); assert.ok(seen.includes(lc));
  }
});

test("a removal on any list takes the land off the map and deletes its stored data; restore fetches it again, or keeps it off when GitHub is busy", async () => {
  const { d, go, g, FR, OPT, db } = await hub(), row = lc => db.prepare("SELECT * FROM frontier_lands WHERE lc=?").get(lc), live = () => FR.store.live().map(l => l.lc);
  assert.equal(await FR.seedSome(["ada", "bea", "cyd"], 5), 3);
  for (const lc of ["ada", "bea", "cyd"]) { const r = await go("/gh/" + lc); assert.equal(r.status, 200); assert.match(r.html, new RegExp(`href="/claim/${lc}/remove">Take me off</a>`)); await go(`/gh/${lc}/card.png`); assert.ok(fs.existsSync(path.join(d, "gh-preview", lc + ".json"))); }
  const world = async () => (await go(/href="(\/world\/d\/[0-9a-f]+\.json)"/.exec((await go("/world")).html)[1])).html;
  assert.match(await world(), /@ada/); const old = /href="(\/world\/d\/[0-9a-f]+\.json)"/.exec((await go("/world")).html)[1];
  FR.takeOff("ada", "please"); OPT.takeByFile("bea", row("bea").gh_id);
  assert.deepEqual(live(), ["cyd"]); assert.equal(row("ada").city, "[]"); assert.equal(row("ada").name, "ada", "no real name is kept");
  for (const lc of ["ada", "bea"]) { assert.equal(fs.readdirSync(path.join(d, "gh-preview")).some(f => f.startsWith(lc + ".")), false, lc); assert.equal((await go("/claim/" + lc)).status, 404); }
  assert.doesNotMatch(await world(), /@ada|@bea/); assert.doesNotMatch((await go(old)).html, /@ada|@bea/, "an old map data address shows the map of now");
  // the same account under a new name: the numeric id is on the list
  idOf["ada-two"] = row("ada").gh_id; assert.equal((await go("/gh/ada-two")).status >= 400, true); assert.equal(fs.existsSync(path.join(d, "gh-preview", "ada-two.json")), false);
  // busy GitHub: it stays off; then it comes back with fresh data
  g.busy = true; assert.equal((await FR.restore("ada")).ok, false); assert.equal(OPT.out("ada"), true); assert.ok(!live().includes("ada"));
  g.busy = false; assert.deepEqual(await FR.restore("ada"), { ok: true, land: true }); assert.ok(live().includes("ada")); assert.notEqual(row("ada").city, "[]");
  // a confirmed removal needs --force
  FR.takeOff("ada", null); assert.equal(row("ada").adder, "caldera"); db.prepare("UPDATE frontier_lands SET adder='someone', friend=1 WHERE lc='ada'").run(); FR.store.confirm("ada", Date.now());
  // what is left after a removal is what the Privacy Policy says: the username, the GitHub number, a date; nobody's name, note or adder
  { const r = row("ada"); assert.deepEqual([r.city, r.name, r.repos, r.adder, r.friend], ["[]", "ada", 0, "caldera", 0]); assert.equal(db.prepare("SELECT COUNT(*) n FROM frontier_block WHERE note IS NOT NULL OR lc IS NOT NULL").get().n, 0); }
  assert.match((await FR.restore("ada")).error, /--force/); assert.equal((await FR.restore("ada", true)).ok, OPT.out("ada") === false);
});

test("a removal while GitHub is answering stores nothing", async () => {
  const { d, go, g, FR } = await hub(); g.onUser = lc => { if (lc === "racer") FR.takeOff("racer", null); };
  assert.ok((await go("/gh/racer")).status >= 400); assert.equal(fs.existsSync(path.join(d, "gh-preview", "racer.json")), false);
});

test("the alarm: one line at the 5th removal of a Pacific day, a count and no name; the same login counts once", async () => {
  const { FR, OPT, alarms } = await hub();
  for (const n of [1, 2, 3, 4]) { FR.takeOff("gone-" + n, null); OPT.takeByFile("gone-" + n); }
  assert.equal(alarms.length, 0); assert.equal(FR.stats().removals.today, 4);
  FR.takeOff("gone-5", null); FR.takeOff("gone-6", null);
  assert.equal(alarms.length, 1); assert.match(alarms[0], /^For Caldera Lead: 5 /); assert.doesNotMatch(alarms[0], /gone-/); assert.equal(FR.stats().removals.today, 6);
});

test("Take me off with a GitHub sign-in: the return page is kept, the proof is one use, and no account is made", async () => {
  const { go, g, FR, db } = await hub(), n = () => db.prepare("SELECT COUNT(*) n FROM profiles").get().n;
  await FR.seedSome(["dee"], 5); const before = n(); g.me = "dee";
  const a = await go("/auth/github?back=" + encodeURIComponent("/claim/dee/remove?go=1"), { "user-agent": UA(1) }), st = new URL(a.loc).searchParams.get("state");
  const b = await go(`/auth/github/callback?code=a&state=${st}`, { "user-agent": UA(1), cookie: jar(a) });
  assert.match(b.loc, /^(https:\/\/hub\.test)?\/claim\/dee\/remove\?go=1&k=[\w-]{24}$/); const p = b.loc.replace("https://hub.test", "");
  assert.match((await go(p)).html, /Remove your city now\?/);
  assert.equal((await go(p.replace(/k=.*/, "k=" + "x".repeat(24)), FORM, "POST", "act=remove")).status, 403, "a made-up proof");
  assert.match((await go(p, FORM, "POST", "act=remove")).html, /Your city is removed\./); assert.equal(FR.store.get("dee").state, "removed");
  assert.equal(n(), before, "no profile"); assert.equal(db.prepare("SELECT COUNT(*) n FROM gh_accounts").get().n, 0, "no account");
  assert.equal((await go(p, FORM, "POST", "act=remove")).status, 403, "used once");
});

test("the post tag: page, GitHub sign-in on another network, claim and join; odd values dropped; a page with no files loaded is no visit", async () => {
  const { h, go, g, FR, db } = await hub(), stats = () => h.admin.campaignStats(1).campaigns;
  await FR.seedSome(["eve"], 5); g.me = "eve";
  const nav = n => ({ "user-agent": UA(n), "accept-language": "en-US", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }), file = n => ({ "user-agent": UA(n), "accept-language": "en-US", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" });
  const tag = "utm_source=x&utm_medium=member&utm_campaign=post-my-city&utm_content=2&ref=ana";
  await go(`/gh/eve?${tag}`, nav(3)); assert.deepEqual(stats(), [], "not a visit yet");
  await go("/gh/eve/skyline.svg", file(3)); assert.deepEqual([stats()[0].campaign, stats()[0].content, stats()[0].visits], ["post-my-city", "2", 1]);
  await go(`/gh/eve?utm_campaign=${encodeURIComponent("<b>bad</b>")}`, nav(4)); await go("/gh/eve/skyline.svg", file(4)); assert.equal(stats().length, 1, "a value with other characters is dropped");
  const a = await go("/auth/github?back=" + encodeURIComponent("/claim/eve?go=1"), { ...nav(3), "sec-fetch-user": "?1", referer: "https://hub.test/claim/eve" }), st = new URL(a.loc).searchParams.get("state");
  assert.equal(stats()[0].claim_starts, 1);
  const moved = nav(5), b = await go(`/auth/github/callback?code=a&state=${st}`, { ...moved, cookie: jar(a) }); assert.ok(b.status === 302, String(b.status));
  let next = b.loc.replace("https://hub.test", ""), ck = jar(b); for (let i = 0; i < 4 && next; i++) { const r = await go(next, { ...moved, cookie: ck }); next = (r.loc || "").replace("https://hub.test", ""); if (/^\/claim\//.test(next) || !next) { if (next) await go(next, { ...moved, cookie: ck }); break; } }
  assert.equal(FR.store.get("eve").state, "claimed", "the sign-in comes back to the claim");
  assert.deepEqual([stats()[0].joins, stats()[0].claims, stats()[0].visits], [1, 1, 1]);
  assert.doesNotMatch(JSON.stringify(db.prepare("SELECT * FROM campaign_events").all()), /eve|Mozilla|127\.0/, "no login, browser or address");
});

test("Do not challenge me: a person who is not a member also leaves the map, and still sees the page that says so", async () => {
  const { go, FR, OPT, db } = await hub(); await FR.seedSome(["fay"], 5);
  const by = C.newIdentity(); db.prepare("INSERT INTO gh_challenges (id, by, login, night, at) VALUES (?,?,?,1,?)").run("c1", by.id, "fay", Date.now());
  const CH = db.prepare("SELECT tw FROM gh_challenges WHERE id='c1'"); assert.ok(CH.get());
  OPT.take("fay", () => {}); assert.equal(db.prepare("SELECT state FROM gh_challenges WHERE id='c1'").get().state, "gone"); assert.equal(CH.get().tw, "[]");
});
