// order caldera-follow-button (12-04): follow_click, session_return, the /world strip "From people you follow" and its click
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHub } from "../dist/server.js";

const site = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const jwt = o => "x." + Buffer.from(JSON.stringify(o)).toString("base64url") + ".x";
async function boot() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-ff-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" })); fs.writeFileSync(path.join(d, "google-first.json"), JSON.stringify({ on: true, obsidian: true }));
  const st = { claims: {} }; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(st.claims) }) : J({}, 404);
  const pub = "http://hub.test", h = createHub({ dataDir: d, siteDir: site, publicUrl: pub, githubFetch: fake, growthPoll: false, limits: { newProfilesPerDay: 100 }, email: { send: async () => {} } });
  return { h, d, st, pub, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
async function google(b, email, name) {
  const s = await fetch(b.base + "/auth/google", { redirect: "manual" }), state = new URL(s.headers.get("location")).searchParams.get("state");
  b.st.claims = { iss: "https://accounts.google.com", aud: "cid", nonce: state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name };
  const r = await fetch(b.base + `/auth/google/callback?state=${state}&code=a`, { redirect: "manual", headers: { cookie: s.headers.get("set-cookie").split(";")[0] } });
  return r.headers.get("set-cookie").split(";")[0];
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const NAV = { "user-agent": UA, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "cross-site", referer: "https://github.com/" };
const db = b => new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite"));

test("follow strip: a returning member sees what people they follow added; events logged", async () => {
  const b = await boot(); try {
    const bob = await google(b, "agents+ffb@joininboxhero.com", "Bob Builder");
    const bid = db(b).prepare("SELECT id FROM profiles ORDER BY created DESC LIMIT 1").get().id, bh = db(b).prepare("SELECT handle FROM profiles WHERE id=?").get(bid).handle;
    const ann = await google(b, "agents+ffa@joininboxhero.com", "Ann Follower");
    const aid = db(b).prepare("SELECT id FROM profiles ORDER BY created DESC LIMIT 1").get().id;
    const H = { "user-agent": UA, cookie: ann }, page = async p => (await fetch(b.base + p, { headers: H })).text();
    await page("/world"); assert.doesNotMatch(await page("/world"), /id="ff"/, "first session: nothing yet");
    const f = await fetch(b.base + "/v1/friend/" + bh, { method: "POST", headers: { ...H, origin: b.pub, "content-type": "application/json" }, body: "{}" });
    assert.equal(f.status, 200);
    const t = Date.now();
    db(b).prepare("UPDATE member_sessions SET last=last-7200000 WHERE profile_id=?").run(aid);
    const x = db(b);
    x.prepare("INSERT INTO growth_events (id, profile, kind, repo, ts, seen, n, void, x) VALUES (?,?,?,?,?,?,?,?,?)").run("g1", bid, "commit", "bob/repo", t - 1000, t, 1, "", null);
    x.prepare("INSERT INTO growth_events (id, profile, kind, repo, ts, seen, n, void, x) VALUES (?,?,?,?,?,?,?,?,?)").run("g2", bid, "release", "bob/repo", t - 900, t, 1, "", null);
    x.prepare("INSERT INTO growth_events (id, profile, kind, repo, ts, seen, n, void, x) VALUES (?,?,?,?,?,?,?,?,?)").run("g3", bid, "commit", "bob/repo", t - 9e6, t, 1, "", null);
    { const m = JSON.parse(x.prepare("SELECT manifest FROM profiles WHERE id=?").get(bid).manifest); m.body = { ...(m.body || {}), listed: true }; x.prepare("UPDATE profiles SET manifest=? WHERE id=?").run(JSON.stringify(m), bid); }
    x.prepare("INSERT INTO posts (id, author, type, fields, detail, tags, status, ts, closed) VALUES (?,?,?,?,?,?,?,?,?)").run("p1", bid, "recommend", JSON.stringify({ type: "recommend", rec: "tool", name: "Zed <b>editor</b>", simple: true, detail: "Fast" }), "", "", "open", new Date(t - 500).toISOString(), null);
    x.prepare("INSERT INTO posts (id, author, type, fields, detail, tags, status, ts, closed) VALUES (?,?,?,?,?,?,?,?,?)").run("p2", bid, "recommend", JSON.stringify({ type: "recommend", rec: "tool", name: "Gone" }), "", "", "hidden", new Date(t - 100).toISOString(), null);
    const w = await page("/world");
    assert.match(w, /id="ff"/); assert.match(w, /From people you follow/); assert.match(w, /Bob Builder/);
    assert.match(w, /1 commit and 1 release/, "only growth since the last session");
    assert.match(w, /class="ff-s">Posted: [^<]+</, "the newest visible post"); assert.doesNotMatch(w, /Gone|<b>editor/, "hidden posts and raw html never show");
    assert.match(w, new RegExp(`data-ff="${bh}"`));
    assert.ok(w.indexOf('id="ff"') < w.indexOf('class="w-maps"'), "above the map");
    assert.doesNotMatch(await (await fetch(b.base + "/world", { headers: { "user-agent": UA } })).text(), /id="ff"/, "never signed out");
    const ev = (body, o = b.pub) => fetch(b.base + "/v1/ff/ev", { method: "POST", headers: { ...H, "content-type": "text/plain", origin: o }, body });
    assert.equal((await ev(JSON.stringify({ ev: "click", h: bh }), "https://evil.test")).status, 403);
    assert.equal((await ev(JSON.stringify({ ev: "click", h: bh }))).status, 204);
    await ev(JSON.stringify({ ev: "click", h: "nobody-here" }));
    const rows = db(b).prepare("SELECT step, detail FROM funnel_events WHERE step IN ('follow_click','follow_strip_view','follow_strip_click','session_return')").all();
    const has = (s, d) => rows.some(r => r.step === s && (d == null || r.detail === d));
    assert.ok(has("follow_click", "web"), JSON.stringify(rows)); assert.ok(has("session_return")); assert.ok(has("follow_strip_view", "1/1")); assert.ok(has("follow_strip_click", bh));
    assert.ok(!has("follow_strip_click", "nobody-here"));
    // an unlisted member never shows
    { const m = JSON.parse(x.prepare("SELECT manifest FROM profiles WHERE id=?").get(bid).manifest); m.body.listed = false; x.prepare("UPDATE profiles SET manifest=? WHERE id=?").run(JSON.stringify(m), bid); }
    db(b).prepare("UPDATE member_sessions SET last=last-7200000 WHERE profile_id=?").run(aid);
    assert.doesNotMatch(await page("/world"), /id="ff"/, "unlisted: hidden");
    void bob;
  } finally { b.stop(); }
});
