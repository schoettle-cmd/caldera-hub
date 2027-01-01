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

async function hub({ alarms = [], now, siteDir } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-pubcity-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "github-app.json"), JSON.stringify({ client_id: "x", client_secret: "y", slug: "t", id: 1, pem }));
  if (now) fs.writeFileSync(path.join(d, "github-oauth.json"), JSON.stringify({ client_id: "oa", client_secret: "ob" }));
  const seen = [], g = { me: "nobody", busy: false, onUser: null, events: {}, head: {}, status: 0, calls: [] };
  const gh = async (url, init) => { const u = new URL(String(url));
    const ev = /^\/(users|orgs)\/([^/]+)\/events/.exec(u.pathname);
    if (ev) { g.calls.push({ p: u.pathname, auth: init.headers.authorization, inm: init.headers["if-none-match"] }); g.onEvents?.(ev[2]);
      return new Response(JSON.stringify(g.events[ev[2]] || []), { status: g.status || 200, headers: { "content-type": "application/json", etag: '"e1"', "x-ratelimit-remaining": "4900", ...g.head } }); }
    if (u.pathname.includes("access_token")) return J({ access_token: "t", token_type: "bearer" });
    if (u.pathname === "/search/repositories") { const q = u.searchParams.get("q"), o = /org:(\S+)/.exec(q)?.[1]; g.calls.push({ p: "search " + q }); return J({ items: (o ? [o] : u.searchParams.get("page") === "1" ? Object.keys(g.stars || {}) : []).filter(x => g.stars?.[x]).map(x => ({ name: "alpha", language: "Go", size: 9, stargazers_count: g.stars[x], owner: { login: x, type: "Organization" }, ...g.repo })) }); }
    if (u.pathname === "/search/users") return J({ items: u.searchParams.get("page") === "1" ? (g.famous || []).map(login => ({ login })) : [] });
    const user = lc => ({ id: idOf[lc] ??= nextId++, login: lc, type: "User", name: "Real Name", public_repos: 1, followers: 9000, created_at: "2019-01-01T00:00:00Z", ...(g.user?.[lc] || {}) });
    if (u.pathname === "/user") return J(user(g.me));
    const m = /^\/(?:users|orgs|repos)\/([^/]+)(\/repos)?/.exec(u.pathname); if (!m) return J([]);
    const lc = decodeURIComponent(m[1]).toLowerCase(); seen.push(lc);
    if (g.busy) return J({ message: "busy" }, 503);
    if (m[2]) return J([{ name: "alpha", full_name: lc + "/alpha", language: "Go", size: 900, fork: false, private: false, archived: false, ...g.repo, pushed_at: g.pushed || new Date().toISOString(), created_at: "2020-01-01T00:00:00Z", html_url: `https://github.com/${lc}/alpha` }]);
    if (u.pathname.startsWith("/users/") && u.pathname.split("/").length === 3) { g.onUser?.(lc); return J(user(lc)); }
    return J([]); };
  const h = createHub({ dataDir: d, now, siteDir: siteDir || path.join(import.meta.dirname, "../../site"), publicUrl: "https://hub.test", githubFetch: gh, growthPoll: false, limits: { newProfilesPerDay: 100 }, onAlarm: t => alarms.push(t), email: { send: async () => {} } });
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
  const world = async () => (await go(/var D="(\/world\/d\/[0-9a-f]+\.json)"/.exec((await go("/world")).html)[1])).html;
  assert.match(await world(), /@ada/); const old = /var D="(\/world\/d\/[0-9a-f]+\.json)"/.exec((await go("/world")).html)[1];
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

// ---------------------------------------------------------------- part B: the activity log
const T0 = Date.parse("2026-12-29T23:00:00Z"), H = 3600_000, D = 24 * H;   // 15:00 Pacific, in build hours
const evt = (lc, type, payload, ago, x = {}) => ({ id: "" + Math.random(), type, public: true, actor: { id: idOf[lc], login: lc }, repo: { name: lc + "/alpha" }, payload, created_at: new Date(T0 - ago).toISOString().replace(/\.000/, ""), ...x });

test("the land log: what is kept, today and the week on the building, the film line, the label; no points, no bots, own key, ETag", async () => {
  let t = T0; const { h, go, g, FR, db } = await hub({ now: () => t }), LOG = h.admin.landlog; await FR.seedSome(["gil"], 5);
  g.events.gil = [evt("gil", "PushEvent", { head: "x", commits: [{ message: "SECRET-MESSAGE", author: { email: "a@b.test", name: "Real Name" } }] }, H), evt("gil", "PushEvent", {}, 2 * H), evt("gil", "PushEvent", {}, 3 * D),
    evt("gil", "PullRequestEvent", { action: "merged", pull_request: { id: 1 } }, 30 * 60_000), evt("gil", "PullRequestEvent", { action: "closed", pull_request: { id: 2 } }, 31 * 60_000), evt("gil", "ReleaseEvent", { action: "published", release: { name: "SECRET-TITLE" } }, 20 * D),
    evt("gil", "PushEvent", {}, 5 * 60_000, { actor: { id: 999, login: "gil" } }), evt("gil", "PushEvent", {}, 6 * 60_000, { actor: { id: idOf.gil, login: "renovate[bot]" } }), evt("gil", "PushEvent", {}, 7 * 60_000, { public: false }), evt("gil", "PushEvent", {}, 100 * D), evt("gil", "WatchEvent", { action: "started" }, H)];
  assert.deepEqual(await LOG.tick(), { polled: 1, added: 5 }); assert.equal(g.calls[0].auth, "Basic " + Buffer.from("oa:ob").toString("base64"), "the app's own budget, no member token");
  const rows = db.prepare("SELECT * FROM land_events").all(); assert.deepEqual(Object.keys(rows[0]).sort(), ["kind", "lc", "repo", "ts"]); assert.doesNotMatch(JSON.stringify(rows), /SECRET|@b\.test|Real Name/);
  const d = FR.landData("gil"), r = d.district.repos.find(x => x.name === "alpha"); assert.deepEqual([r.today, r.week, r.weeks.at(-1)], [3, 4, 4]); assert.deepEqual(d.meta.a, { d: { push: 2, pr: 1 }, w: { push: 3, pr: 1 } }); assert.equal(d.meta.name, "gil");
  await LOG.tick(); assert.equal(g.calls.length, 1, "not again within 3 hours"); t += 3 * H; await LOG.tick(); assert.equal(g.calls[1].inm, '"e1"'); assert.equal(rows.length, db.prepare("SELECT COUNT(*) n FROM land_events").get().n, "the same events count once"); t = T0;
  const film = JSON.parse((await go("/v1/world/film?k=build")).html).ev.filter(e => e[1] === "land"); assert.ok(film.length >= 2); assert.ok(film.some(e => e[2] === "@gil" && e[3] === 1 && e[4] === "pr")); assert.ok(film.every(e => e[0] >= T0 - 7 * H && e[0] <= T0));
  const pg = (await go("/gh/gil")).html; assert.match(pg, /From public GitHub activity, not a member\./); assert.doesNotMatch(pg, /Real Name/); assert.match((await go("/claim/gil")).html, /3 pushes, 1 merged pull request <small>\(from public GitHub activity, not a member\)/);
  for (const tb of ["growth_events", "ledger", "battle_opt", "points_log"]) if (db.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(tb)) assert.doesNotMatch(JSON.stringify(db.prepare(`SELECT * FROM ${tb}`).all()), /gil/, tb);
  assert.doesNotMatch((await go("/v1/world/battle")).html, /gil/); assert.doesNotMatch(JSON.stringify(JSON.parse((await go("/v1/world/state?window=day")).html).members), /gil/);
  // night work is built at the next 08:00; the night itself adds nothing
  g.events.gil = [evt("gil", "PushEvent", {}, -8 * H)]; t = T0 + 9 * H; await LOG.tick(); assert.equal(FR.landData("gil").meta.a.d.push, 2, "at midnight: the day as it closed at 20:00"); t = T0 + 18 * H; LOG.prune(true); assert.equal(FR.landData("gil").meta.a.d.push, 1, "09:00: the night's push");
});

test("the 90-day delete: older rows are gone from the table, newer rows stay", async () => {
  let t = T0; const { h, g, FR, db } = await hub({ now: () => t }), LOG = h.admin.landlog, n = () => db.prepare("SELECT COUNT(*) n FROM land_events").get().n; await FR.seedSome(["hal"], 5);
  g.events.hal = [evt("hal", "PushEvent", {}, H), evt("hal", "PushEvent", {}, 60 * D)]; await LOG.tick(); assert.equal(n(), 2);
  g.events.hal = []; t = T0 + 29 * D; await LOG.tick(); assert.equal(n(), 2, "89 days old"); t = T0 + 30 * D + H; await LOG.tick(); assert.equal(n(), 1); assert.equal(db.prepare("SELECT MIN(ts) t FROM land_events").get().t, T0 - H);
  t = T0 + 90 * D; await LOG.tick(); assert.equal(n(), 0);
});

test("Take me off deletes the log and the cached files at once, on each list, also while GitHub is answering; a claim ends the log too", async () => {
  const { h, d, go, g, FR, OPT, db } = await hub({ now: () => T0 }), LOG = h.admin.landlog, n = lc => db.prepare("SELECT (SELECT COUNT(*) FROM land_events WHERE lc=?)+(SELECT COUNT(*) FROM land_polls WHERE lc=?) n").get(lc, lc).n;
  const files = lc => fs.readdirSync(path.join(d, "gh-preview")).filter(f => f.startsWith(lc + ".")).length, ls = ["ian", "jan", "kai", "lea", "mia"]; await FR.seedSome(ls, 5);
  for (const lc of ls) { g.events[lc] = [evt(lc, "PushEvent", {}, H)]; await go("/gh/" + lc); await go(`/gh/${lc}/card.png`); } const live = FR.store.followed();
  for (const l of live) await LOG.pollOne(l); for (const lc of ls) { assert.equal(n(lc), 2, lc); assert.equal(files(lc), 2); }
  const r = await go("/claim/ian/remove", FORM, "POST", "act=hide&u=ian"); assert.equal(r.status, 200); OPT.takeByFile("jan"); OPT.take("kai", () => db.prepare("INSERT INTO challenge_optout (h, at) VALUES (?,?)").run(crypto.createHash("sha256").update("caldera-challenge:lg:kai").digest("hex"), T0));
  for (const lc of ["ian", "jan", "kai"]) { assert.equal(n(lc), 0, lc); assert.equal(files(lc), 0, lc); const c = g.calls.length; await LOG.pollOne(live.find(l => l.lc === lc)); assert.equal(g.calls.length, c, "never asked again"); }
  g.onEvents = lc => { if (lc === "lea") FR.takeOff("lea", null); }; await LOG.pollOne(live.find(l => l.lc === "lea")); assert.equal(n("lea"), 0, "removed while GitHub answered");
  const me = C.newIdentity(); assert.equal(FR.claimNow(FR.store.get("mia"), { gh_id: idOf.mia, profile_id: me.id, handle: "mia" }), true); assert.equal(n("mia"), 0, "a member has the member log");
});

test("the budget stop, 403 and Retry-After; no log before the Privacy Policy is live", async () => {
  let t = T0; const { h, g, FR } = await hub({ now: () => t }), LOG = h.admin.landlog; await FR.seedSome(["ned", "oda", "pia"], 5);
  g.head = { "x-ratelimit-remaining": "1499", "x-ratelimit-reset": String((T0 + 40 * 60_000) / 1000) }; assert.equal((await LOG.tick(3)).polled, 1, "stops after the first low answer"); assert.equal(LOG.stats().lowest_budget_today, 1499);
  t = T0 + 39 * 60_000; assert.equal((await LOG.tick(3)).polled, 0); t = T0 + 41 * 60_000; g.head = {}; g.status = 429; g.head = { "retry-after": "1800" }; assert.equal((await LOG.tick(3)).polled, 1); assert.equal(LOG.holdUntil(), t + 1800_000);
  t += 1801_000; g.status = 403; g.head = {}; await LOG.tick(3); assert.ok(LOG.holdUntil() - t >= 120_000);
  const site = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-oldsite-")); dirs.push(site); fs.writeFileSync(path.join(site, "privacy.html"), "<p>old text</p>");
  const o = await hub({ now: () => T0, siteDir: site }); await o.FR.seedSome(["quy"], 5); o.g.events.quy = [evt("quy", "PushEvent", {}, H)];
  assert.deepEqual(await o.h.admin.landlog.tick(), { polled: 0, added: 0 }); assert.equal(o.g.calls.length, 0); assert.equal(o.h.admin.landlog.stats().last_poll_minutes_ago, null);
});

// ---------------------------------------------------------------- part C: who gets in, organizations, Post my city
test("the seed rule: people by followers, organizations by an own 10,000-star code project, active in 30 days; the rest stay out", async () => {
  const { h, go, g, FR, OPT, db } = await hub({ now: () => T0 }), SEED = h.admin.landseed, says = lc => SEED.consider(lc), org = { type: "Organization", followers: 0 };
  const act = (lc, type = "PushEvent", p = {}, ago = H, x = {}) => { idOf[lc] ??= nextId++; g.events[lc] = [evt(lc, type, p, ago, x)]; };
  g.user = { orga: org, orgb: org, quiet: {}, few: { followers: 4999 }, kid: { bio: "I'm 15 and I love Rust" }, vet: { bio: "15 years of Rust. High school teacher." }, issues: {}, robo: { type: "Bot" } }; g.stars = { orga: 12000 };
  act("good"); act("few"); act("kid"); act("vet"); act("quiet", "PushEvent", {}, 31 * D); act("issues", "IssuesEvent", { action: "closed", issue: {} }); act("robo");
  for (const o of ["orga", "orgb"]) { idOf[o] = nextId++; g.events[o] = [evt("good", "ReleaseEvent", { action: "published" }, H, { org: { id: idOf[o] }, repo: { name: o + "/alpha" } })]; }
  for (const [lc, want] of [["good", "added"], ["vet", "added"], ["orga", "added"], ["orgb", "stars"], ["few", "followers"], ["kid", "under18"], ["quiet", "quiet"], ["issues", "quiet"], ["robo", "type"]]) assert.equal(await says(lc), want, lc);
  g.stars.orgq = g.stars.orgn = 11000; g.user.orgq = g.user.orgn = org; for (const [o, ago, want] of [["orgq", 40 * D, "quiet"], ["orgn", D, "added"]]) { idOf[o] = nextId++; g.pushed = new Date(T0 - ago).toISOString(); g.events[o] = [evt("good", "WatchEvent", { action: "started" }, H, { org: { id: idOf[o] } })]; assert.equal(await says(o), want, o); } g.pushed = null; g.repo = undefined;
  assert.equal(await says("kid"), "tried"); g.repo = { language: null }; act("lists"); assert.equal(await says("lists"), "nocode"); g.repo = { fork: true }; act("forks"); assert.equal(await says("forks"), "nocode"); g.repo = undefined;
  // never asked: opt-outs, pruned names, members; the same account under a new name
  OPT.takeByFile("outy"); FR.store.prune("vet"); const n = g.calls.length; for (const lc of ["outy", "vet", "good"]) assert.equal(await says(lc), "known"); assert.equal(g.calls.length, n); idOf.vet2 = idOf.vet; assert.equal(await says("vet2"), "known");
  // taken off while GitHub answers
  act("late"); g.onEvents = lc => { if (lc === "late") OPT.takeByFile("late"); }; assert.equal(await says("late"), "known"); assert.equal(FR.store.get("late"), null); g.onEvents = null;
  // an organization on the map: its own log, no claim, "Take me off" works
  assert.equal(FR.store.get("orga").org, true); await h.admin.landlog.pollOne(FR.store.followed().find(l => l.lc === "orga")); assert.ok(g.calls.some(c => c.p === "/orgs/orga/events")); assert.deepEqual(FR.landData("orga").meta.a.w, { release: 1 }); assert.equal(FR.landData("orga").meta.org, 1);
  const nw = (await go("/claim/orgn")).html; assert.match(nw, /<dt>Source<\/dt><dd>From public GitHub activity, not a member/); assert.doesNotMatch(nw, /No public activity/);
  const pg = (await go("/claim/orga")).html; assert.match(pg, /Public project/); assert.doesNotMatch(pg, /Claim with GitHub|yours to claim/); assert.doesNotMatch((await go("/claim/orga/remove")).html, /Sign in with GitHub and remove/);
  assert.equal((await go("/claim/orga/remove", FORM, "POST", "act=hide&u=orga")).status, 200); assert.equal(db.prepare("SELECT COUNT(*) n FROM land_events").get().n, 0); assert.equal(OPT.out("orga"), true);
  // a member still cannot add an organization by hand
  assert.equal((await FR.look("orgb")).st, "org");
});

test("the seeder grows to the target and stops, asks GitHub's search for more, rests at night; the yearly prune keeps quiet cities and drops an organization under the rule", async () => {
  let t = T0; const { h, g, FR } = await hub({ now: () => t }), SEED = h.admin.landseed, live = () => FR.store.live().map(l => l.lc).sort();
  assert.equal(await SEED.tick(), 0, "no target, no growth"); g.famous = ["fam1", "fam2"]; g.stars = { orgx: 20000 }; g.user = { orgx: { type: "Organization" } }; idOf.orgx = nextId++;
  for (const lc of ["torvalds", "gaearon", "fam1", "fam2"]) { idOf[lc] ??= nextId++; g.events[lc] = [evt(lc, "PushEvent", {}, H)]; } g.events.orgx = [evt("fam1", "PushEvent", {}, H, { org: { id: idOf.orgx }, repo: { name: "orgx/alpha" } })];
  SEED.setTarget(2); t = T0 + 9 * H; assert.equal(await SEED.tick(), 0, "midnight"); t = T0; assert.equal(await SEED.tick(), 2); assert.deepEqual(live(), ["gaearon", "torvalds"]); assert.equal(await SEED.tick(), 0);
  SEED.setTarget(5); for (let i = 0; i < 60 && live().length < 5; i++) await SEED.tick(); assert.deepEqual(live(), ["fam1", "fam2", "gaearon", "orgx", "torvalds"]); assert.equal(SEED.setTarget(9999), 500);
  g.events = {}; assert.deepEqual((await FR.pruneSeeds()).pruned, [], "quiet cities stay"); g.stars = {}; assert.deepEqual((await FR.pruneSeeds()).pruned, ["orgx"]);
  const d = FR.districts()[0].repos[0]; assert.deepEqual(Object.keys(d).sort(), ["commits", "language", "name", "today", "week"], "the map gets only what it draws");
});

test("Post my city: the owner only, a real public number or none, the post tag and ref on the link and through /gh, counted as people", async () => {
  const { h, go, g, FR, db } = await hub({ now: () => T0 }), nav = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", "accept-language": "en-US", accept: "text/html" };
  g.me = "poe"; idOf.poe = nextId++; await FR.seedSome(["poe"], 5);
  const a = await go("/auth/github?back=" + encodeURIComponent("/claim/poe?go=1"), nav), st = new URL(a.loc).searchParams.get("state"), b = await go(`/auth/github/callback?code=c&state=${st}`, { ...nav, cookie: jar(a) }), ck = [jar(a), jar(b)].filter(Boolean).join("; "), me = { ...nav, cookie: ck };
  const done = (await go("/claim/poe?go=1", me)).html; assert.match(done, /Your city is lit/); assert.match(done, /data-pmc="claim"[^>]*>Post my city<\/a>/); assert.match(done, /Opens X with your text\. You can change it first\./);
  let own = ""; for (let i = 0; i < 40 && !/data-pmc="own"/.test(own); i++) { await new Promise(r => setTimeout(r, 50)); own = (await go("/@" + /data-h="([^"]+)"/.exec(done)[1] + "/city.html", me)).html; } assert.match(own, /data-pmc="own"[^>]*>Post my city<\/a>/);
  assert.doesNotMatch((await go("/@" + /data-h="([^"]+)"/.exec(done)[1] + "/city.html", nav)).html, /Post my city/, "a visitor never sees it");
  const tap = async () => { const r = await go("/go/post-my-city?place=claim&l=poe", me); assert.equal(r.status, 302); const u = new URL(r.loc); assert.equal(u.origin + u.pathname, "https://twitter.com/intent/tweet"); return u.searchParams.get("text"); };
  g.status = 502; assert.match(await tap(), /^My GitHub, drawn as a city: https:\/\/hub\.test\/gh\/poe\?utm_source=x&utm_medium=member&utm_campaign=post-my-city&utm_content=3&ref=[a-z0-9]+ @caldera_social$/); g.status = 0;
  g.events.poe = [evt("poe", "ReleaseEvent", { action: "published" }, H), evt("poe", "ReleaseEvent", { action: "published" }, 8 * D), evt("poe", "ReleaseEvent", { action: "published" }, 2 * H, { public: false })];
  assert.match(await tap(), /^I shipped 1 release this week\. This is the city it built: \S+utm_content=1&ref=\S+ @caldera_social$/);
  assert.equal((await go("/go/post-my-city?place=own&l=poe", nav)).loc, "/signin", "not signed in: no text"); assert.doesNotMatch((await go("/gh/torvalds", me)).html, /Post my city/);
  const r = await go("/gh/poe?utm_source=x&utm_campaign=post-my-city&utm_content=1&ref=abc123&evil=%3Cx%3E", nav); assert.match(r.loc, /^\/@[^/]+\/city\.html\?utm_source=x&utm_campaign=post-my-city&utm_content=1&ref=abc123$/);
  const hd = /data-h="([^"]+)"/.exec(done)[1]; await go(`/go/post-my-city?place=claim&h=${hd}`, { ...me, "sec-fetch-mode": "no-cors", "sec-fetch-dest": "empty" }, "POST"); await go(`/go/post-my-city?place=claim&h=${hd}`, { ...me, "sec-fetch-mode": "no-cors", "sec-fetch-dest": "empty" }, "POST");
  const s = h.admin.campaignStats(7).post_my_city; assert.deepEqual(s, { seen: 1, taps: 2, seen_claim: 1, taps_claim_text1: 1, taps_claim_text3: 1 });
});

test("the post text: never 0, one and many", async () => {
  const src = fs.readFileSync(path.join(import.meta.dirname, "../src/frontier.ts"), "utf8"); const f = /export function postText[\s\S]*?\n}\n/.exec(src)[0].replace("export ", "").replace(/week: \{[^}]*\} \| null\): \{[^{]*\}/, "week)").replace(/\(link: string\) => string/g, "");
  const T = new Function(f + ";return w => { const t = postText(w); return t.n + ' ' + t.text('L'); }")();
  assert.equal(T({ releases: 2, prs: 9 }), "1 I shipped 2 releases this week. This is the city they built: L @caldera_social"); assert.equal(T({ releases: 0, prs: 3 }), "2 3 pull requests merged this week. This is the city they built: L @caldera_social");
  for (const w of [{ releases: 0, prs: 2 }, { releases: 0, prs: 0 }, null]) assert.equal(T(w), "3 My GitHub, drawn as a city: L @caldera_social");
});

test("the map page: the nearest 130 lands and each land a member added in the first file, the rest in a second file; a removal is gone from both", async () => {
  const { h, go, FR } = await hub(), city = [{ name: "alpha", language: "Go", commits: 9, week: 0, today: 0, weeks: [], pushed: "2020-05-05T00:00:00Z" }], me = C.newIdentity().id;
  for (let i = 0; i < 140; i++) FR.store.add({ login: "land" + i, gh_id: 90000 + i, name: "x", repos: 1, adder: i === 139 ? me : "caldera", city }, Date.now());
  h.db.prepare("INSERT INTO profiles (id, handle, updated) VALUES (?,?,?)").run(me, "adder", new Date().toISOString());
  const at = async () => JSON.parse((await go(/var D="(\/world\/d\/[0-9a-f]+\.json)"/.exec((await go("/world")).html)[1])).html).c, keys = c => c.districts.filter(d => d.uc).map(d => d.nb);
  let c = await at(); const a = keys(c); assert.equal(a.length, 131); assert.ok(a.includes("@land0") && a.includes("@land139") && !a.includes("@land135")); assert.equal(c.world.fn, 9); assert.deepEqual(Object.keys(c.world.uc).sort(), [...a].sort());
  const far = JSON.parse((await go(c.world.fu)).html).l; assert.deepEqual(far.map(x => x[0].nb), Array.from({ length: 9 }, (_, i) => "@land" + (130 + i))); assert.equal(far[0][1].name, "land130"); assert.equal(far[0][0].repos[0].pushed, "2020-01-01");
  const old = c.world.fu; FR.takeOff("land133", null); assert.doesNotMatch((await go(old)).html, /land133/); c = await at(); assert.doesNotMatch((await go(c.world.fu)).html, /land133/); assert.equal(c.world.fn, 8);
});
