// One Pacific clock (cal-day-night-v1): the hours, both daylight-saving nights, the waves, the film's words, and no spoiler:
// shots that have not launched change no answer the hub gives.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { execFileSync } from "node:child_process";
import { load } from "./agenthub.mjs";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
import { cityData, publicCity, renderCity } from "../../../../caldera/packages/plugin/test/city.build.mjs";
const B = await load("battle.ts"), F = await load("worldfilm.ts"), dayKey = (await load("growth.ts")).dayKey, DAY = 86_400_000, H = 3600_000, dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const at = s => Date.parse(s), hm = t => new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
const N = B.lastNight(at("2026-12-31T05:00:00Z"));   // the battle of Dec 30, 20:00 PT

test("the hours of the clock, and which half plays, from any device zone", () => {
  assert.deepEqual(B.wavesAt(N).map(hm), ["20:00", "22:00", "00:00", "02:00", "04:00"]);
  assert.equal(hm(B.dawnAt(N)), "06:00"); assert.equal(hm(B.wholeAt(N)), "08:00"); assert.equal(hm(B.lockAt(N + 1)), "19:45");
  const clock = t => { const n = B.lastNight(t), o = k => ({ t0: B.battleAt(k), whole: B.wholeAt(k) }); return { ...o(n), next: o(n + 1) }; };
  const pt = s => at(s + "-08:00"), half = s => F.filmHalf(clock(pt(s)), pt(s)).k;
  const want = { "2026-12-31T07:59:00": ["build", 1, N - 1], "2026-12-31T08:00:00": ["battle", 0, N], "2026-12-31T19:44:00": ["battle", 0, N], "2026-12-31T19:45:00": ["battle", 0, N], "2026-12-31T20:00:00": ["build", 1, N], "2027-01-01T05:59:00": ["build", 1, N], "2027-01-01T06:00:00": ["build", 1, N], "2027-01-01T08:00:00": ["battle", 0, N + 1] };
  for (const [s, [k, st, pub]] of Object.entries(want)) { assert.equal(half(s), k, s); assert.equal(B.pubNight(pt(s)), pub, "result public: " + s); const n = B.lastNight(pt(s)); assert.equal(Math.ceil(B.standing01(n, pt(s))), st, "damage at " + s); }
  assert.equal(B.standing01(N, B.dawnAt(N)), 1); assert.equal(B.standing01(N, B.dawnAt(N) + H), .5); assert.equal(B.standing01(N, B.wholeAt(N)), 0, "zero at 08:00");
  // one key per half: no second start by itself in the same half, also across midnight
  const key = s => F.filmHalf(clock(pt(s)), pt(s)).key;
  assert.equal(key("2026-12-31T20:01:00"), key("2027-01-01T07:59:00")); assert.equal(key("2027-01-01T08:00:00"), key("2027-01-01T19:59:00")); assert.notEqual(key("2026-12-31T19:00:00"), key("2027-01-01T19:00:00"));
});

test("a device in London or Tokyo reads the same hub clock and the same Pacific words", () => {
  const src = `const {build}=await import(${JSON.stringify(import.meta.resolve("esbuild"))});const L=async f=>{const o=await build({entryPoints:[f],bundle:true,platform:"node",format:"esm",packages:"external",write:false});return import("data:text/javascript;base64,"+Buffer.from(o.outputFiles[0].text).toString("base64"))};
    const B=await L(${JSON.stringify(new URL("../src/battle.ts", import.meta.url).pathname)}),n=${N};console.log(JSON.stringify([B.wavesAt(n),B.dawnAt(n),B.wholeAt(n),B.lockAt(n),B.wholeAt(n+73),B.wavesAt(n+73),B.pubNight(B.wholeAt(n)-1)]))`;
  const run = tz => execFileSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", src], { env: { ...process.env, TZ: tz }, cwd: new URL("..", import.meta.url).pathname }).toString();
  const [a, b, c] = ["America/Los_Angeles", "Europe/London", "Asia/Tokyo"].map(run); assert.equal(a, b); assert.equal(a, c);
});

test("both daylight-saving nights: wall times stay, the waves stay in order", () => {
  const spring = B.lastNight(at("2027-03-14T05:00:00Z")), autumn = B.lastNight(at("2027-11-07T04:00:00Z"));
  assert.deepEqual(B.wavesAt(spring).map(hm), ["20:00", "22:00", "00:00", "03:00", "04:00"], "02:00 does not exist that night: 03:00 PDT");
  assert.deepEqual(B.wavesAt(autumn).map(hm), ["20:00", "22:00", "00:00", "02:00", "04:00"]);
  for (const n of [spring, autumn]) { assert.equal(hm(B.dawnAt(n)), "06:00"); assert.equal(hm(B.wholeAt(n)), "08:00"); assert.equal(hm(B.battleAt(n + 1)), "20:00"); assert.ok(B.wavesAt(n).every((t, i, a) => !i || t > a[i - 1])); }
  assert.equal(B.wholeAt(spring) - B.battleAt(spring), 11 * H); assert.equal(B.wholeAt(autumn) - B.battleAt(autumn), 13 * H);
});

test("waves: pure, the largest hits first, few shots fill the early waves, nothing invented", () => {
  const S = n => Array.from({ length: n }, (_, k) => ({ k, a: "a", d: "b", w: "shell", f: ((k * 7) % n + 1) / (n + 1), t: 0, lot: k, x: null }));
  const W = B.wavesAt(N), count = n => W.map(t => B.launchTimes(N, S(n)).filter(x => x === t).length);
  assert.deepEqual(B.launchTimes(N, []), []); assert.deepEqual(count(1), [1, 0, 0, 0, 0]); assert.deepEqual(count(2), [1, 1, 0, 0, 0]); assert.deepEqual(count(50), [20, 8, 8, 7, 7]);
  const s = S(50), l = B.launchTimes(N, s); assert.deepEqual(l, B.launchTimes(N, s), "same shots, same times");
  assert.ok(Math.min(...s.filter((_, i) => l[i] === W[0]).map(x => x.f)) >= Math.max(...s.filter((_, i) => l[i] !== W[0]).map(x => x.f)), "the largest hits fly at 20:00");
  assert.deepEqual(S(50), s, "the rows do not change");
});

test("film words: counts and handles only, private work as a size, a quiet half says so; stills in order", () => {
  const from = B.wholeAt(N), f = { k: "build", from, to: from + 12 * H, ev: [[from + H, "com", "@ann", 5], [from + H, "priv", "", 14, 6], [from + 2 * H, "pr", "@bo", 1], [from + 3 * H, "rel", "@bo", 1]] };
  assert.deepEqual(F.filmCaptions(f, hm).map(x => x[1]), ["09:00 · @ann · 5 commits", "09:00 · 6 private sites at work · 14 commits of private work", "10:00 · Pull request merged in @bo's city", "11:00 · New release in @bo's city"]);
  assert.deepEqual(F.filmCaptions({ k: "build", from, ev: [] }, hm), [[from, "A quiet day. Nothing built."]]);
  const t0 = B.battleAt(N), nf = { k: "battle", from: t0, to: B.wholeAt(N), night: { at: t0, dawn: B.dawnAt(N), whole: B.wholeAt(N) }, battles: [{ a: "@ann", d: "@bo", shots: [[0, 1], [2, 1], [7200, -1]] }], n: [[0, 2], [7200, 1]] };
  assert.deepEqual(F.filmCaptions(nf, hm).map(x => x[1]), ["20:00 · 2 launches from @ann at @bo", "22:00 · 1 launch from @bo at @ann", "06:00 · Cranes rebuild the hits"]);
  assert.deepEqual(F.filmCaptions({ ...nf, battles: [] }, hm).map(x => x[1]), ["A quiet night. No launches."]);
  assert.deepEqual(F.filmStills(f).map(hm), ["08:00", "11:00", "14:00", "17:00", "20:00"]); assert.deepEqual(F.filmStills(nf).map(hm), ["20:20", "22:20", "07:00", "08:00"]);
});

const confirm = (h, id, email) => h.db.prepare("INSERT OR REPLACE INTO email_subs (owner, email, hash, confirmed, token, created) VALUES (?,?,?,?,?,?)").run(id, h.admin.seal(email), "h" + id.slice(0, 6), 1, "t" + id.slice(0, 6), new Date().toISOString());
// ---------------------------------------------------------------- no spoiler, on the whole hub
test("no spoiler: at 20:01 and 23:00 no public or member answer moves when the shots that have not launched change; at 08:00 it does; mails go once, after 08:00", { timeout: 240_000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-clock-")); dirs.push(dir);
  const clock = { t: B.battleAt(N) - 6 * H }, ids = {}, log = console.log, sent = []; let h, base;
  const open = async () => { h = createHub({ dataDir: dir, publicUrl: "https://hub.test", githubFetch: async () => new Response("[]", { status: 200 }), growthPoll: false, founder: "kim", now: () => clock.t, email: { send: async m => { sent.push(m); } } }); base = "http://127.0.0.1:" + await h.listen(0); };
  const shut = () => new Promise(r => { h.server.closeAllConnections?.(); h.server.close(r); });
  const RealDate = Date; globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(clock.t); } static now() { return clock.t; } };   // every part of the hub reads this clock
  const who = ["rae", "sam", "pat", "kim"], cookies = {}, env = process.env.CALDERA_BATTLE_EMAIL; process.env.CALDERA_BATTLE_EMAIL = "1"; console.log = () => {};
  try {
    await open();
    const post = (p, body, hd = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...hd }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    for (const handle of who) {
      const rr = { name: "app", project: "Work", public: true, language: "TypeScript", commits: 300, weeks: [1, 2, 3], week: 3, today: 0, pushed: new Date(clock.t).toISOString(), url: `https://github.com/${handle}/app` };
      const full = cityData([rr], () => ({ n: 0, paths: [] }), new Date(clock.t).toISOString()), id = C.newIdentity(); ids[handle] = id;
      const files = { "index.html": Buffer.from(`<html><body>${handle}</body></html>`).toString("base64"), "city.html": Buffer.from(renderCity({ name: handle, handle }, publicCity(full, ["Work"], "show"))).toString("base64") };
      assert.equal((await post(`/v1/profiles/${id.id}/bundle`, { manifest: C.sign(id, "profile.manifest", { name: handle, handle, boxKey: id.boxPublic }), files })).status, 200);
      const ch = (await post("/v1/auth/challenge", { id: id.id })).body, tok = (await post("/v1/auth/verify", C.sign(id, "message", { nonce: ch.nonce }))).body.token, lk = await post(`/v1/owner/${id.id}/link`, {}, { authorization: "Bearer " + tok });
      cookies[handle] = ((await fetch(lk.body.url.replace("https://hub.test", base), { redirect: "manual" })).headers.get("set-cookie") || "").split(";")[0];
    }
    const today = Math.floor(clock.t / DAY), ins = h.db.prepare("INSERT OR IGNORE INTO growth_events VALUES (?,?,?,?,?,?,?,?,?)");
    who.forEach((w, i) => { for (let d = today - 40; d <= today; d++) for (let k = 0; k < 20 - i * 3; k++) { const t = d * DAY + 12 * H + k * 60_000; ins.run(`c:${w}${d}x${k}`, ids[w].id, "commit", `${w}/app`, t, t, 1, "", null); } });
    h.admin.growth.recompute(); for (const w of who) h.admin.battle.optIn(ids[w].id, { since: 0 });
    // two nights before it, so last night's values exist
    // the switch day: the last night of the old clock mails in its evening, the first night of the new one after 08:00 PT; each once, none lost
    assert.equal(N - 1, B.CLOCK_NIGHT); confirm(h, ids.rae.id, "rae@x.io"); confirm(h, ids.pat.id, "pat@x.io");
    const src = k => sent.filter(m => m.src === k).length, posts = () => h.db.prepare("SELECT COUNT(*) n FROM sys_posts WHERE key LIKE 'battle:%'").get().n;
    const tickAt = async (t, mails, sum, why) => { clock.t = t; await h.admin.battle.tick(); await h.admin.battle.tick(); assert.deepEqual([src("battle-report"), posts()], [mails, sum], why); };
    const Q = 15 * 60_000, D0 = B.battleAt(N - 2), D1 = B.battleAt(N - 1);
    await tickAt(D0 + Q, 2, 0, "the old clock: mail in the evening"); await tickAt(D0 + 3 * Q, 2, 1, "its feed summary"); await tickAt(D0 + 16 * H, 2, 1, "the next noon: nothing twice");
    await tickAt(D1 + 2 * Q, 2, 1, "the first night in waves: no mail in the evening"); await tickAt(D1 + 10 * H, 2, 1, "06:00: not yet"); await tickAt(B.wholeAt(N - 1) + Q, 4, 1, "after 08:00"); await tickAt(B.wholeAt(N - 1) + 3 * Q, 4, 2, "its feed summary"); await tickAt(B.wholeAt(N - 1) + 6 * H, 4, 2, "once");
    clock.t = B.battleAt(N) + 1000; h.admin.battle.resolve(N);
    const rows = h.db.prepare("SELECT * FROM battle_shots WHERE night=? ORDER BY k").all(N), flown = t => new Set(B.launchTimes(N, h.admin.battle.raw.shots(N)).flatMap((x, i) => x <= t ? [h.admin.battle.raw.shots(N)[i].k] : []));
    assert.ok(rows.length >= 8, "a real night: " + rows.length);
    const later = rows.filter(r => !flown(B.battleAt(N) + 60_000).has(r.k)); assert.ok(later.length >= 3, "some shots fly later: " + later.length);
    const K = dayKey(N), U = ["/", "/world", "/world?view=battle", "/leaderboard", "/feed", "/v1/leaderboard", "/v1/leaderboard/rows", "/v1/world/battle", "/v1/world/live", "/v1/world/state?window=day", "/v1/world/state?window=week", "/v1/world/film?k=battle", "/v1/world/film?k=build", "/v1/world/today", "/v1/world/clock",
      "/@rae/", "/@sam/", "/@rae/city.html", "/@rae/badge.svg", "/v1/badge/rae.svg", `/v1/world/battle/card/${K}.png`, `/v1/world/battle/card/${K}/rae.png`, `/v1/world/battle/card/${K}/sam.story.png`, "/world/preview.png", "/agents", "/sitemap-profiles.xml"], M = ["/v1/world/battle/me", "/", "/world", "/leaderboard", "/feed", "/v1/leaderboard", "/@rae/", "/v1/world/live", "/v1/mentions", "/settings"];
    const inner = async (t, pages) => { let o = t; if (pages) for (const m of new Set(t.match(/\/world\/d\/[^"' ]*\.json/g) || [])) o += await (await fetch(base + m)).text(); return o; };
    const snap = async t => { clock.t = t; const o = {}; for (const u of U) { const r = await fetch(base + u, { redirect: "manual" }), b = Buffer.from(await r.arrayBuffer()); o[u] = r.status + (/image\/png/.test(r.headers.get("content-type") || "") ? b.toString("base64") : await inner(b.toString(), 1)); }
      const Bt = h.admin.battle; o["home()"] = JSON.stringify(Bt.home()); o["summary"] = JSON.stringify(Bt.summaryOf(N)); o["standing"] = JSON.stringify(who.map(w => Bt.standing(ids[w].id)));
      for (const u of M) { const r = await fetch(base + u, { redirect: "manual", headers: { cookie: cookies.sam } }); o["me " + u] = r.status + await r.text(); } return o; };
    const norm = s => s.replace(/\/world\/d\/\w+\.json/g, "/world/d/#.json").replace(/nonce="[^"]*"/g, "").replace(/\b[A-Za-z0-9_-]{22,}\b/g, x => /\d/.test(x) && /[a-z]/i.test(x) && s.length < 4e6 && !s.startsWith("200iVBOR") ? "#" : x);
    const t1 = B.battleAt(N) + 60_000, t2 = B.battleAt(N) + 3 * H, t3 = B.wholeAt(N) + 60_000;
    await shut(); await open(); await snap(t1); await snap(t2); await shut();   // first visits write their own rows (views, seen)
    const run = async change => { await open(); if (change) change(); await shut(); await open(); const a = await snap(t1), b = await snap(t2), c = await snap(t3); await shut(); return [a, b, c]; };
    const A = await run(null), A2 = await run(null), noisy = new Set();
    for (const i of [0, 1]) for (const u of Object.keys(A[i])) if (norm(A[i][u]) !== norm(A2[i][u])) noisy.add(u);
    assert.deepEqual([...noisy], [], "the same rows give the same answers (else the check below proves nothing)");
    const X = await run(() => {   // later shots go the other way (attacker and target change places) with other money, damage and shield numbers (the order of sizes stays, so the times stay), and another stored result
      const f1 = flown(t2), usd = r => { const x = JSON.parse(r.x); return x.u + x.fu; }; let low = 0;
      for (const r of [...rows].sort((a, b) => usd(a) - usd(b) || a.f - b.f || b.k - a.k)) { if (f1.has(r.k)) { low = usd(r); continue; }
        const x = JSON.parse(r.x); low += 1; Object.assign(x, { u: low, fu: 0, fi: x.fi / 3, held: Math.round((x.held || 0) / 5), pot: Math.round((x.pot || 0) / 5), st: 0 }); h.db.prepare("UPDATE battle_shots SET f=?, x=?, a=?, d=? WHERE night=? AND k=?").run(r.f / 2, JSON.stringify(x), r.d, r.a, N, r.k); }
      const j = h.db.prepare("SELECT json FROM battle_nights WHERE night=?").get(N).json; h.db.prepare("UPDATE battle_nights SET json=? WHERE night=?").run(j.replace(/"fallen":"[^"]*"/, '"fallen":"nobody"').replace(/"winner":"[^"]*"/, '"winner":"nobody"'), N); });
    const diff = (p, q) => { let k = 0; const n = Math.max(p.length, q.length); while (k < n && p[k] === q[k]) k++; return k < n ? "\n  " + p.slice(Math.max(0, k - 160), k + 60) + "\n  " + q.slice(Math.max(0, k - 160), k + 60) : ""; };
    for (const i of [0, 1]) for (const u of Object.keys(A[i])) assert.ok(norm(A[i][u]) === norm(X[i][u]), diff(norm(A[i][u]), norm(X[i][u])) + `${i ? "23:00" : "20:01"} ${u} changed with shots that have not launched`);
    if (process.env.DBG) console.error(Object.entries(A[2]).map(([u, v]) => u + " " + v.slice(0, 3) + " " + A[0][u].slice(0, 3) + " " + v.length).join("\n"));
    for (const i of [0, 1]) for (const u of U.filter(u => u.includes("/card/"))) assert.ok(A[i][u].startsWith("404"), "no picture of the night before 08:00: " + u);
    assert.ok(U.every(u => A[1][u].startsWith("200") || u.includes("/card/")), U.filter(u => !A[1][u].startsWith("200")).join(" "));
    const moved = Object.keys(A[2]).filter(u => norm(A[2][u]) !== norm(X[2][u]));
    // (the leaderboard shows rounded dollars, so there the same change is not always visible: 5 of 6 random worlds)
    for (const u of ["/world", "/v1/world/battle", "/v1/world/state?window=day", "/v1/world/film?k=battle", "me /v1/world/battle/me", "home()", "summary"]) assert.ok(moved.includes(u), "at 08:00 the same change shows in " + u + " (the check above can see a leak); moved: " + moved.join(" "));
    // the raw rows never carry a later launch time
    await open(); for (const t of [t1, t2]) { clock.t = t; const s = await (await fetch(base + "/v1/world/battle")).json(); assert.equal(s.live, 1); assert.equal(s.fallen, null); assert.equal(s.shots.length, flown(t).size); assert.ok(s.shots.every(x => x[4] <= t), "no future launch"); }
    // 08:00 PT: the whole night, whole cities; the mails once
    await tickAt(B.battleAt(N) + 60_000, 4, 2, "no battle mail in the evening");
    clock.t = t3; const s = await (await fetch(base + "/v1/world/battle")).json(); assert.equal(s.live, 0); assert.equal(s.shots.length, rows.length); assert.ok(s.fallen); assert.ok(Object.values(s.members).every(m => !m.hits.length), "damage zero at 08:00");
    const f = await (await fetch(base + "/v1/world/film?k=battle")).json(); assert.equal(f.night.n, K); assert.equal(f.n.reduce((a, x) => a + x[1], 0), rows.length);
    await tickAt(B.wholeAt(N) + 3 * Q, 6, 3, "after 08:00, once");
  } finally { globalThis.Date = RealDate; console.log = log; if (env === undefined) delete process.env.CALDERA_BATTLE_EMAIL; else process.env.CALDERA_BATTLE_EMAIL = env; try { await shut(); } catch {} }
});
