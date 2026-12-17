// Studio order cal-growth-ref-counter-v1: visits and sign-ups that member links bring; counts and the member hash only
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";

const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-ref-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" })); fs.writeFileSync(path.join(d, "google-first.json"), JSON.stringify({ on: true, obsidian: true }));
  const st = { claims: {} }; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(st.claims) }) : J({}, 404);
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "http://hub.test", githubFetch: fake, growthPoll: false, limits: { newProfilesPerDay: 100 }, email: { send: async () => {} } });
  return { h, d, st, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
const ua = n => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/14${n}.0.0.0 Safari/537.36`;
const nav = (n, x = {}) => ({ "user-agent": ua(n), "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "cross-site", ...x });
async function google(b, email, name, n, cookie = "", qs = "") {
  const s = await fetch(b.base + "/auth/google" + qs, { redirect: "manual", headers: nav(n) }), state = new URL(s.headers.get("location")).searchParams.get("state");
  b.st.claims = { iss: "https://accounts.google.com", aud: "cid", nonce: state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name };
  const r = await fetch(b.base + `/auth/google/callback?state=${state}&code=a`, { redirect: "manual", headers: nav(n, { cookie: [s.headers.get("set-cookie").split(";")[0], cookie].filter(Boolean).join("; ") }) });
  return r.headers.get("set-cookie").split(";")[0];
}
const db = b => new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite"));
// node:http, not fetch: fetch overwrites sec-fetch-mode
const go = (b, p, h) => new Promise((ok, no) => http.get(b.base + p, { headers: h }, r => { r.resume(); r.on("end", ok); }).on("error", no));
const asset = (b, n) => go(b, "/style.css", { "user-agent": ua(n), "sec-fetch-mode": "no-cors", "sec-fetch-dest": "style", "sec-fetch-site": "same-origin" });

test("member links: first visits by source, bots and scanners out, same-day and later sign-ups, erase", async () => {
  const b = await boot(); try {
    const own = await google(b, "agents+rf1@joininboxhero.com", "Ref Owner", 0);
    const { handle: h } = db(b).prepare("SELECT handle FROM profiles ORDER BY created DESC LIMIT 1").get();
    const page = await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": ua(0), cookie: own } })).text();
    const ref = /ref=([0-9a-f]{12})/.exec(page)?.[1]; assert.ok(ref, "the owner's links carry the hash"); assert.ok(!ref.includes(h));
    const today = () => b.h.admin.refStats(1).days[0];
    const zero = { challenge: 0, card: 0, badge: 0, invite: 0 };
    assert.deepEqual(today().ref_first_visit, zero, "the owner's own sign-up is no ref visit");

    // no follow-up request (a link scanner), a bot, a made-up hash, the member's own click, a click on our own page
    await go(b, `/@${h}/?from=${h}&ref=${ref}`, nav(1)); assert.deepEqual(today().ref_first_visit, zero);
    await go(b, `/i/${h}?ref=${ref}`, { ...nav(2), "user-agent": "Googlebot/2.1" }); await go(b, "/style.css", { "user-agent": "Googlebot/2.1", "sec-fetch-dest": "style" });
    await go(b, "/?ref=0123456789ab", nav(3)); await asset(b, 3);
    await go(b, `/i/${h}?ref=${ref}`, nav(0, { cookie: own })); await asset(b, 0);
    await go(b, `/?invite=${h}&ref=${ref}`, nav(4, { "sec-fetch-site": "same-origin" })); await asset(b, 4);
    assert.deepEqual(today().ref_first_visit, zero);

    await asset(b, 1); assert.deepEqual(today().ref_first_visit, { ...zero, card: 1 });   // the page's style came: a real browser
    await go(b, `/i/${h}?ref=${ref}`, nav(1)); await asset(b, 1); assert.deepEqual(today().ref_first_visit, { ...zero, card: 1 }, "one first visit per browser");
    await go(b, `/c/${h}?tp=badge`, nav(5)); await asset(b, 5);   // a badge made before the hash
    await go(b, `/i/${h}?ref=${ref}`, nav(6)); await asset(b, 6);
    await go(b, `/vs/${h}/octocat?ref=${ref}`, nav(7)); await asset(b, 7);
    assert.deepEqual(today().ref_first_visit, { challenge: 1, card: 1, badge: 1, invite: 1 });

    await google(b, "agents+rf2@joininboxhero.com", "Same Day", 6); assert.deepEqual(today().ref_signup, { ...zero, invite: 1 });
    await google(b, "agents+rf3@joininboxhero.com", "Later Day", 8, `cal_inv=${h}`); assert.equal(today().invite_signup_later, 1);
    await google(b, "agents+rf4@joininboxhero.com", "No Link", 9); assert.deepEqual(today().ref_signup, { ...zero, invite: 1 });

    const s = b.h.admin.refStats(7); assert.equal(s.days.length, 7); assert.equal(s.last7.ref_signups, 1); assert.equal(s.last7.ref_first_visits, 4);
    assert.ok(!JSON.stringify(s).includes(ref) && !JSON.stringify(s).includes(h), "counts only");
    const cols = db(b).prepare("PRAGMA table_info(ref_counts)").all().map(c => c.name); assert.deepEqual(cols, ["day", "ref", "src", "ev", "n"]);
    assert.ok(db(b).prepare("SELECT COUNT(*) n FROM ref_counts WHERE ref=?").get(ref).n > 0);
    b.h.admin.remove(h, "test"); assert.equal(db(b).prepare("SELECT COUNT(*) n FROM ref_counts WHERE ref=?").get(ref).n, 0, "a deleted member leaves no counts");
  } finally { b.stop(); }
});

test("cal-growth-share-ref-fix-v1: invited sign-ups come from the referrals table (form invite, no cookie), each person once", async () => {
  const b = await boot(); try {
    await google(b, "agents+rg1@joininboxhero.com", "Inviter One", 0);
    const { handle: h } = db(b).prepare("SELECT handle FROM profiles ORDER BY created DESC LIMIT 1").get();
    const st = () => b.h.admin.refStats(7), rows = () => db(b).prepare("SELECT COUNT(*) n FROM referrals").get().n;
    assert.equal(st().last7.invited_signups, 0); assert.equal(st().last7.viral_signups, 0);
    // the invite rides in the form and the sign-in state only: no visit, no cal_inv cookie
    await google(b, "agents+rg2@joininboxhero.com", "Form Invite", 2, "", `?invite=${h}`);
    const day = st().days.at(-1).day; db(b).prepare("INSERT OR IGNORE INTO member_days VALUES ('someone', ?, 'site')").run(day);   // one active player
    assert.equal(rows(), 1); let s = st();
    assert.equal(s.last7.ref_signups + s.last7.invite_signups_later, 0, "the visit counter misses it");
    assert.equal(s.last7.invited_signups, 1); assert.deepEqual(s.last7.invited_by_via, { email: 1 }); assert.equal(s.last7.inviters, 1);
    assert.deepEqual(s.days.at(-1).invited_signup, { email: 1 }); assert.equal(s.last7.viral_signups, 1); assert.ok(s.last7.viral_factor > 0);
    // a same-day visit AND a referrals row: one person, counted once
    await go(b, `/i/${h}`, nav(3)); await asset(b, 3); await google(b, "agents+rg3@joininboxhero.com", "Both Ways", 3, "", `?invite=${h}`);
    s = st(); assert.equal(rows(), 2); assert.equal(s.last7.ref_signups, 1); assert.equal(s.last7.viral_signups, 2); assert.equal(s.last7.invite_signups_later, 0);
    // a same-day visit with no invite: no referrals row, still a viral sign-up
    await go(b, `/@${h}/?from=${h}`, nav(4)); await asset(b, 4); await google(b, "agents+rg4@joininboxhero.com", "Card Only", 4);
    s = st(); assert.equal(rows(), 2); assert.equal(s.last7.ref_signups, 2); assert.equal(s.last7.viral_signups, 3);
    assert.deepEqual(s.referrals_all, { invited_signups: 2, by_via: { email: 2 }, inviters: 1 }); assert.ok(!JSON.stringify(s).includes(h), "counts only");
  } finally { b.stop(); }
});

test("share_menu_tap: each Share menu item is counted, once per visitor and day; unknown items are not", async () => {
  const b = await boot(); try {
    await google(b, "agents+rh1@joininboxhero.com", "Menu Owner", 0);
    const { handle: h } = db(b).prepare("SELECT handle FROM profiles ORDER BY created DESC LIMIT 1").get();
    const page = await (await fetch(`${b.base}/@${h}/`, { headers: { "user-agent": ua(1) } })).text();
    const js = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(x => x.includes("/go/share-menu?n=")); assert.ok(js, "the menu sends the tap"); new Function(js);
    assert.match(js, /method:'POST',mode:'no-cors'/);
    // exactly what a browser sends from the sandboxed profile page
    const tap = p => new Promise((ok, no) => http.request(b.base + p, { method: "POST", headers: { "user-agent": ua(1), origin: "null", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "empty", "sec-fetch-site": "cross-site", "content-length": 0 } }, r => { r.resume(); r.on("end", () => ok(r)); }).on("error", no).end());
    for (const n of ["copy", "whatsapp", "copy", "evil"]) { const r = await tap(`/go/share-menu?n=${n}`); assert.equal(r.statusCode, 204); assert.equal(r.headers["set-cookie"], undefined); }
    // Share my city: Copy and the share sheet use the same POST beacon (an image GET is dropped as automated)
    assert.equal((await tap(`/go/share?n=copy&h=${h}&b=1`)).statusCode, 204);
    assert.equal(db(b).prepare("SELECT detail FROM funnel_events WHERE step='share_city_click'").get()?.detail, "copy");
    const steps = db(b).prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'share_menu_tap%' ORDER BY step").all().map(r => r.step + "|" + r.detail);
    assert.deepEqual(steps, ["share_menu_tap|copy", "share_menu_tap:copy|", "share_menu_tap:whatsapp|"]);
  } finally { b.stop(); }
});
