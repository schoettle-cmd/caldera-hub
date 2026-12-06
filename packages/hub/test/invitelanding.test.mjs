// daily feature vir-cal-invite-landing-join (12-06): /i/<handle> shows the inviter's card; the invite tag reaches the sign-up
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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-il-")); dirs.push(d);
  fs.writeFileSync(path.join(d, "google-oauth.json"), JSON.stringify({ client_id: "cid", client_secret: "s" })); fs.writeFileSync(path.join(d, "google-first.json"), JSON.stringify({ on: true, obsidian: true }));
  const st = { claims: {} }; const fake = async u => String(u).includes("oauth2.googleapis.com/token") ? J({ id_token: jwt(st.claims) }) : J({}, 404);
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "http://hub.test", githubFetch: fake, growthPoll: false, limits: { newProfilesPerDay: 100 }, email: { send: async () => {} } });
  return { h, d, st, base: "http://127.0.0.1:" + await h.listen(0), stop() { h.server.closeAllConnections?.(); h.server.close(); } };
}
async function google(b, email, name, extra = "", ua = " il") {
  const s = await fetch(b.base + "/auth/google", { redirect: "manual" }), state = new URL(s.headers.get("location")).searchParams.get("state");
  b.st.claims = { iss: "https://accounts.google.com", aud: "cid", nonce: state, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, email, name };
  const r = await fetch(b.base + `/auth/google/callback?state=${state}&code=a`, { redirect: "manual", headers: { cookie: s.headers.get("set-cookie").split(";")[0] + extra, "user-agent": UA + ua } });
  return r.headers.get("set-cookie").split(";")[0];
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const NAV = { "user-agent": UA, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const db = b => new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(b.d, "hub.sqlite"));

test("invite landing: card, one-tap join with the tag, cookies, counts; colleague variant; members and unknown handles redirect", async () => {
  const b = await boot(); try {
    const ck = await google(b, "agents+il1@joininboxhero.com", "Ada Lovelace");
    const h = db(b).prepare("SELECT handle FROM profiles").get().handle; assert.ok(h);
    b.h.db.prepare("UPDATE profiles SET manifest=json_set(manifest,'$.body.listed',json('true'))").run();
    const r = await fetch(`${b.base}/i/${h}`, { headers: NAV, redirect: "manual" }), t = await r.text();
    assert.equal(r.status, 200);
    assert.match(t, new RegExp(`<b>@${h}</b> invited you<`));
    assert.match(t, /Ada Lovelace built a city on Caldera/);
    assert.ok(t.includes(`src="/@${h}/card.png"`) && t.includes(`href="/@${h}/city.html"`));
    assert.ok(t.includes(`/join/go?door=code&amp;tp=invite&amp;from=${h}`) && t.includes(`Join @${h} on Caldera`));
    assert.ok(t.includes(`og:image" content="http://hub.test/@${h}/card.png"`));
    assert.match(r.headers.get("x-robots-tag"), /noindex/);
    const sc = r.headers.getSetCookie().join("|"); assert.match(sc, /cal_tp=invite/); assert.match(sc, new RegExp(`cal_inv=${h}`));
    const c = await (await fetch(`${b.base}/i/${h}?via=colleague`, { headers: { ...NAV, "user-agent": UA + " c" } })).text();
    assert.match(c, /invited you as a colleague/); assert.ok(c.includes("tp=colleague"));
    // the door keeps the tag and the inviter
    const g = await fetch(`${b.base}/join/go?door=code&tp=invite&from=${h}`, { headers: NAV, redirect: "manual" });
    assert.equal(g.headers.get("location"), `/auth/github?invite=${h}`); assert.match(g.headers.getSetCookie().join("|"), /cal_tp=invite.*\|cal_inv=/);
    // members go to the inviter's page; unknown handles to /join
    assert.equal((await fetch(`${b.base}/i/${h}`, { headers: { cookie: ck }, redirect: "manual" })).headers.get("location"), `/@${h}/`);
    assert.equal((await fetch(`${b.base}/i/nobody-here`, { redirect: "manual" })).headers.get("location"), "/join?tp=invite");
    // a sign-up that carries cal_inv (no cal_tp) is credited to the invite
    await google(b, "agents+il2@joininboxhero.com", "Bo", `; cal_inv=${h}`);
    await google(b, "agents+il3@joininboxhero.com", "Cy", `; cal_tp=colleague; cal_inv=${h}`, " il3");
    const x = db(b), steps = x.prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'cal_invite%' OR step LIKE 'colleague%' ORDER BY step").all().map(r => r.step + ":" + (r.detail || ""));
    assert.ok(steps.includes(`cal_invite_land_view:${h}`) && steps.includes(`cal_invite_land_view:${h}:colleague`), steps.join());
    assert.ok(steps.includes("cal_invite_join_click:invite") && steps.includes("cal_invite_signup:invite") && steps.includes("cal_invite_signup:colleague") && steps.includes("colleague_join:"), steps.join());
    const g2 = x.prepare("SELECT tp, ev FROM gate_events WHERE tp IN ('invite','colleague')").all().map(r => r.tp + ":" + r.ev);
    assert.ok(g2.includes("invite:visit") && g2.includes("colleague:visit") && g2.includes("invite:signup") && g2.includes("colleague:signup"), g2.join());
  } finally { b.stop(); }
});
