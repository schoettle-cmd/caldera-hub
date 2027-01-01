// The daily paper (cal-product-daily-paper-v1, paper.ts): three true lines on /world and in the morning mail. The night's result
// stays private until 08:00 PT; only cities of the night's battles in a battle line; "pushes" for a public city; a private repo is
// a size, never a name; no "@", "$" or streak; fewer events = fewer lines; one first report after a quiet night; one morning mail.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
import { load } from "./agenthub.mjs";
import { cityData, publicCity, renderCity } from "../../../../caldera/packages/plugin/test/city.build.mjs";

const P = await load("paper.ts"), B = await load("battle.ts"), WD = await load("worldday.ts"), LL = await load("landlog.ts");
const DAY = 86_400_000, H = 3_600_000, pt = s => Date.parse(s + "-08:00");   // January: PST
const dirs = []; after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const text = l => P.lineText(l), all = ls => ls.map(text).join("\n");
const X = (u, held = 0) => ({ u, fi: 0, fu: 0, sp: 0, m: 1, cep: 1, r: 1, kpa: 1, c: 0, fl: 1, v: 1, sh: 0, cd: 1, st: 1, pc: 1, raw: 1, held });
const shot = (a, d, u, o = {}) => ({ k: 0, a, d, w: "rocket", ammo: 2e5, roll: 0, f: o.f ?? (u > 0 ? 0.44 : 0), lot: 0, t: 0, aim: 0, blocked: 0, x: X(u, o.held || 0) });
const who = id => ({ a: "ann", b: "bo", c: "cy", d: "dee" })[id] || null;
const morning = (...nights) => P.morningLines({ shotsOf: k => nights[k] || [], who });
const BATTLE_KINDS = new Set(["won", "fell", "hit", "shield", "night", "rival", "cranes"]);
const BUILD_KINDS = new Set(["lots", "release", "pr", "private", "push", "site", "world"]);

// ---------------------------------------------------------------- the lines
test("morning lines: true counts, singular and plural, one city once, at most three", () => {
  const ls = morning([shot("a", "b", 900), shot("a", "c", 0), shot("c", "d", 50, { f: 0.1 })]), t = all(ls);
  assert.match(t, /^ann won the night: 1 of 2 shots landed\.$/m); assert.match(t, /^bo fell\.$/m);
  assert.match(t, /took 44% of a building in bo's city\.$/m); assert.match(t, /^cy's shield held: 1 shot came in, none landed\.$/m);
  assert.match(t, /^4 cities fought\. 2 shots landed, 1 was held\.$/m); assert.match(t, /^2 cities were rebuilt\./m);
  const p = P.pick(ls); assert.equal(p.length, 3); assert.equal(new Set(p.map(l => l.k)).size, 3);
  const names = p.flatMap(l => l.w || []); assert.equal(new Set(names).size, names.length, "a city is in one line only");
  assert.match(all(morning([shot("a", "b", 900)])), /ann won the night: 1 shot landed\./);
});

test("only cities of the night's battles are in a morning line; public cities, raiders and unlisted cities never", () => {
  assert.ok(B.isUnclaimed("uc:torvalds"));
  const t = all(morning([shot("a", "uc:torvalds", 9000), shot("uc:torvalds", "b", 9000), shot("~raiders", "c", 10), shot("gone", "a", 500), shot("a", "c", 100)]));
  assert.ok(t); assert.ok(!/torvalds|uc:|raider|gone|undefined|null|dee/i.test(t), t);
  assert.deepEqual(morning([shot("uc:x", "uc:y", 100)]), [], "a night of public cities only has no battle line");
});

test("a rivalry counts real nights in a row and stops at the first gap", () => {
  const ab = [shot("a", "b", 100)], ba = [shot("b", "a", 100)];
  assert.match(all(morning(ab, ba, ab, [], ab)), /ann and bo have fought 3 nights in a row\./);
  assert.ok(!all(morning(ab, [], ab)).includes("in a row"), "one night is no run");
});

const row = (h, o = {}) => ({ h, lots: 0, rel: [], pr: [], priv: 0, sites: 0, fresh: [], ...o });
const day = (rows, o = {}) => ({ rows, c: 0, z: 0, up: 0, push: null, ...o });
test("evening lines: plurals; private work is a size; 'across n sites' only when the count is real", () => {
  const t = all(P.eveningLines(day([row("ann", { lots: 1, pr: [["ann/app", 1]] }), row("bo", { lots: 3, priv: 12, sites: 3 }), row("cy", { priv: 1, sites: 1 })], { c: 1, z: 4, up: 1 })));
  for (const s of ["ann broke ground on 1 lot.", "bo broke ground on 3 lots.", "1 pull request merged into ann/app: one new building.", "bo put up 12 commits of private work across 3 sites.", "cy put up 1 commit of private work.", "Across the world today: 1 commit, 4 new lots, 1 building grew."]) assert.ok(t.includes(s), s + "\n" + t);
});

test("a private repo name never reaches a line", () => {
  const S = "secret-zeta";
  const t = JSON.stringify(P.eveningLines(day([row("ann", { rel: ["private:" + S], pr: [["private:ann/" + S, 2]], fresh: [S, "private:x/" + S], priv: 3, sites: 1 })], { push: { login: "x", repo: "private:" + S, n: 5 } })));
  assert.ok(!t.includes(S) && !t.includes("private:"), t); assert.ok(t.includes("private work"));
});

test("a public city says 'pushes': never commits or floors", () => {
  const f = (n, past) => text(P.eveningLines(day([], { push: { login: "torvalds", repo: "torvalds/linux", n } }), past)[0]);
  assert.equal(f(214), "torvalds/linux took 214 pushes today."); assert.equal(f(1), "torvalds/linux took 1 push today."); assert.equal(f(2, true), "torvalds/linux took 2 pushes.");
  assert.ok(!/commit|floor/.test(f(214)));
});

test("no @, no $, no usd, no streak, no price in any line; a bad handle makes no line", () => {
  const ls = [...morning([shot("a", "b", 9e6), shot("b", "a", 3e6), shot("c", "d", 5e6)], [shot("a", "b", 1)]),
    ...P.eveningLines(day([row("ann", { lots: 2, rel: ["ann/app"], pr: [["ann/app", 3]], priv: 4, sites: 2, fresh: ["ann/new"] })], { c: 9, z: 2, up: 3, push: { login: "gh", repo: "gh/x", n: 2 } }))];
  assert.ok(ls.length > 9);
  for (const l of ls) assert.ok(!/@|\$|usd|streak|price/i.test(JSON.stringify(l)), text(l));
  assert.deepEqual(P.eveningLines(day([row("<img src=x>", { lots: 2 })])), []);
});

test("fewer events = fewer lines; zero events = zero lines", () => {
  assert.deepEqual(morning([]), []); assert.deepEqual(P.eveningLines(day([])), []);
  assert.equal(P.pick(P.eveningLines(day([row("ann", { lots: 1 })]))).length, 1);
});

test("the edition: 07:59 is still the evening paper, 08:00 the morning one, 20:00 the evening one", () => {
  const e = s => P.editionAt(pt(s));
  assert.equal(e("2027-01-05T07:59:59").ed, "pm"); assert.equal(e("2027-01-05T08:00:00").ed, "am"); assert.equal(e("2027-01-05T19:59:59").ed, "am"); assert.equal(e("2027-01-05T20:00:00").ed, "pm");
  assert.equal(e("2027-01-05T08:00:00").date, "Tue, Jan 5"); assert.equal(e("2027-01-06T03:00:00").date, "Tue, Jan 5", "the evening paper keeps its build day after midnight");
});

test("most pushes: only a land on the map today that did not opt out", () => {
  const src = fs.readFileSync(new URL("../src/landlog.ts", import.meta.url), "utf8"); assert.match(src, /if \(login && !c\.out\(login\)\) return/);
  assert.equal(typeof LL.buildDay, "function");
});

// ---------------------------------------------------------------- the page block, drawn from the state
function draw(paper, hm = "2027-01-05T12:00:00") {
  const el = () => ({ children: [], innerHTML: "", hidden: false, a: {}, cls: new Set(), classList: { toggle() {} }, setAttribute(k, v) { this.a[k] = v; }, removeAttribute(k) { delete this.a[k]; }, addEventListener() {}, appendChild(c) { this.children.push(c); }, removeChild(c) { this.children.splice(this.children.indexOf(c), 1); }, querySelector: () => null, querySelectorAll: () => [] });
  const box = el(), t = pt(hm); class D extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const G = { members: {}, totals: {}, now: t, ...(paper === undefined ? {} : { paper }) };
  const win = { CALDERA_GROWTH: G, CALDERA_BATTLE_ON: 1, addEventListener() {} };
  new Function("window", "document", "Date", "setInterval", "setTimeout", "fetch", "localStorage", WD.WORLD_DAY_JS)(win, { getElementById: id => id === "w-today" ? box : null, createElement: el, addEventListener() {}, visibilityState: "visible" }, D, () => 0, () => 0, () => new Promise(() => {}), { getItem: () => null, setItem() {} });
  return { box, html: box.children.map(c => c.innerHTML).join("") };
}
test("the page escapes every part of a line and takes only a path as its link", () => {
  const { html } = draw({ ed: "am", date: "Tue, Jan 5", night: 7, lines: [{ k: "won", t: ["", "<img src=x onerror=alert(1)>", " won."], href: "javascript:alert(1)", go: "x" }, { k: "fell", t: ["", "bo", " fell."], href: "//evil.test", go: "x" }, { k: "hit", t: ["ok"], href: "/c/bo", go: "Open bo's city" }] });
  assert.ok(html.includes("&lt;img") && !html.includes("<img"), html); assert.ok(!html.includes("javascript:") && !html.includes("evil.test")); assert.ok(html.includes('href="/c/bo"'));
});
test("the page states: quiet night, quiet day, failed, switched off", () => {
  assert.ok(draw({ ed: "am", date: "x", night: 1, lines: [] }).html.includes("A quiet night. No city fired."));
  assert.ok(draw({ ed: "pm", date: "x", night: 1, lines: [] }, "2027-01-05T21:00:00").html.includes("A quiet day so far. Nothing built yet."));
  const bad = draw(null).html, badPm = draw(null, "2027-01-06T07:30:00").html; assert.ok(bad.includes("Try again") && bad.includes("Morning paper") && bad.includes("Tue, Jan 5"), bad); assert.ok(badPm.includes("Evening paper") && badPm.includes("Tue, Jan 5"), "the evening paper keeps its build day: " + badPm); assert.equal(draw(undefined).box.hidden, true);
});

// ---------------------------------------------------------------- a whole hub on a clock
async function hubWith(handles, at) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-paper-")); dirs.push(d);
  const sent = [], clock = { t: at }, keys = {};
  const h = createHub({ dataDir: d, now: () => clock.t, publicUrl: "https://hub.test", githubFetch: async () => new Response("[]", { status: 200 }), growthPoll: false, email: { send: async m => { sent.push(m); } } });
  const base = "http://127.0.0.1:" + await h.listen(0), ids = {};
  for (const handle of handles) {
    const rr = (name, commits) => ({ name, project: "Work", public: true, language: "TypeScript", commits, weeks: [1, 2, 3], week: 3, today: 0, pushed: new Date().toISOString(), url: `https://github.com/${handle}/${name}` });
    const full = cityData([rr("app", 300)], () => ({ n: 0, paths: [] }), new Date().toISOString());
    const files = { "index.html": Buffer.from(`<html><body>${handle}</body></html>`).toString("base64"), "city.html": Buffer.from(renderCity({ name: handle, handle }, publicCity(full, ["Work"], "show"))).toString("base64") };
    const id = keys[handle] = C.newIdentity(); ids[handle] = id.id;
    const r = await fetch(`${base}/v1/profiles/${id.id}/bundle`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ manifest: C.sign(id, "profile.manifest", { name: handle, handle, boxKey: id.boxPublic }), files }) });
    assert.equal(r.status, 200);
  }
  const today = Math.floor(at / DAY), ev = h.db.prepare("INSERT OR IGNORE INTO growth_events VALUES (?,?,?,?,?,?,?,?,?)");
  const ins = (id, owner, kind, repo, t, n = 1) => ev.run(id, owner, kind, repo, t, t, n, "", null);
  for (const [handle, id] of Object.entries(ids)) for (let dd = today - 40; dd <= today; dd++) for (let k = 0; k < 20; k++) { const t = dd * DAY + 18 * H + k * 60_000; if (t < at) ins(`c:${handle}${dd}x${k}`, id, "commit", `${handle}/app`, t); }
  h.admin.growth.recompute();
  const BT = h.admin.battle; for (const w of handles) BT.optIn(ids[w], { since: 0, waive: true });
  const confirm = (w, email) => h.db.prepare("INSERT OR REPLACE INTO email_subs (owner, email, hash, confirmed, token, created) VALUES (?,?,?,?,?,?)").run(ids[w], h.admin.seal(email), "h" + ids[w].slice(0, 6), 1, "t" + ids[w].slice(0, 6), new Date().toISOString());
  const get = async p => { const r = await fetch(base + p); return { status: r.status, text: await r.text() }; };
  return { h, base, ids, keys, sent, clock, BT, ins, confirm, get, reports: () => sent.filter(m => m.src === "battle-report"), done: () => { h.server?.close?.(); } };
}
const keyOf = n => new Date(n * DAY).toISOString().slice(0, 10);

test("the night is private until 08:00 PT: at 20:01, 23:59 and 07:59 nothing of it is in the paper, the page or the night API", async () => {
  const S = await hubWith(["ana", "bo", "cy"], pt("2027-01-05T12:00:00"));
  try {
    const n0 = B.lastNight(S.clock.t), run = n0 + 1; S.BT.resolve(n0);
    S.clock.t = pt("2027-01-05T20:01:00"); S.h.admin.growth.recompute();
    const paper = async () => JSON.parse((await S.get("/v1/world/state?window=day")).text).paper, before = await paper();
    S.BT.resolve(run); assert.ok(S.h.db.prepare("SELECT COUNT(*) n FROM battle_shots WHERE night=?").get(run).n > 0, "the running night has shots");
    for (const at of ["2027-01-05T20:01:30", "2027-01-05T23:59:00", "2027-01-06T07:59:00"]) {
      S.clock.t = pt(at); const p = await paper();
      assert.equal(p.ed, "pm", at); assert.ok(p.lines.every(l => BUILD_KINDS.has(l.k) && !BATTLE_KINDS.has(l.k)), at + JSON.stringify(p));
      assert.deepEqual(p, before, at + ": the paper is the same as before the battle ran");
      const v = await S.get("/v1/world/battle?night=" + keyOf(run)); assert.equal(v.status, 404, at); assert.ok(!v.text.includes("shots"), v.text);
      const page = await S.get("/world"); assert.equal(page.status, 200);
      const du = page.text.match(/\/world\/d\/[^"'.]+\.json/); assert.ok(du, "the page names its data file");
      for (const u of [du[0], "/world/d/now.json"]) { const d = await S.get(u); assert.equal(d.status, 200, u); assert.deepEqual(JSON.parse(d.text).g.paper, before, at + ": " + u); }
      const og = await S.get(`/world?view=battle&replay=1&city=ana&night=${keyOf(run)}`); assert.ok(!og.text.includes(`/card/${keyOf(run)}`), at + ": link preview");
      assert.equal(S.BT.paperMorning().n, n0, at + ": the morning lines come from the night before");
    }
    S.clock.t = pt("2027-01-06T08:00:00"); const p = await paper();
    assert.equal(p.ed, "am"); assert.ok(p.lines.length && p.lines.every(l => BATTLE_KINDS.has(l.k)), JSON.stringify(p)); assert.ok(!JSON.stringify(p).includes('"w"'));
    assert.equal((await S.get("/v1/world/battle?night=" + keyOf(run))).status, 200);
  } finally { S.done(); }
});

test("an old mail's replay link plays its own night while it is kept, else the newest one; the picture is of that night", async () => {
  const S = await hubWith(["ana", "bo"], pt("2027-01-05T12:00:00"));
  try {
    const n1 = B.lastNight(S.clock.t), n0 = n1 - 1; S.BT.resolve(n0); S.BT.resolve(n1);
    const v = await S.get("/v1/world/battle?night=" + keyOf(n0)); assert.equal(v.status, 200); const j = JSON.parse(v.text);
    assert.equal(j.night, keyOf(n0)); assert.equal(j.t0, B.battleAt(n0)); assert.ok(j.shots.length);
    const own = await S.get(`/world?view=battle&replay=1&night=${keyOf(n0)}&city=ana`); assert.equal(own.status, 200); assert.ok(own.text.includes(`/card/${keyOf(n0)}/ana.png`));
    const lost = await S.get("/world?view=battle&replay=1&night=2026-01-01&city=ana"); assert.equal(lost.status, 200); assert.ok(lost.text.includes(`/card/${keyOf(n1)}/ana.png`));
    for (const bad of ["2026-01-01", "x", "2027-02-31", "%27--"]) assert.equal((await S.get("/v1/world/battle?night=" + bad)).status, 404, bad);
    const old = await S.get("/world?view=battle&replay=1&city=ana"); assert.ok(old.text.includes(`/card/${keyOf(n1)}/ana.png`), "a link of an old mail has no night: the newest one");
  } finally { S.done(); }
});

test("build lines from real events: a private repo's name is not in the state, the page or the mail", async () => {
  const S = await hubWith(["ana", "bo"], pt("2027-01-05T21:00:00")), SECRET = "secret-zeta"; process.env.CALDERA_BATTLE_EMAIL = "1";
  try {
    const t = pt("2027-01-05T10:00:00");
    for (let i = 0; i < 30; i++) S.ins("pv" + i, S.ids.ana, "private", "private:" + SECRET, t + i, 1);
    S.ins("rel1", S.ids.bo, "release", "bo/app", t); S.ins("pr1", S.ids.bo, "pr", "private:bo/" + SECRET, t); S.ins("nr1", S.ids.bo, "newrepo", "private:" + SECRET, t);
    S.h.admin.growth.recompute();
    const st = await S.get("/v1/world/state?window=day"), page = await S.get("/world"), p = JSON.parse(st.text).paper;
    assert.ok(p.lines.length > 0 && p.lines.length <= 3); assert.ok(!st.text.includes(SECRET) && !page.text.includes(SECRET) && !(await S.get("/world/d/now.json")).text.includes(SECRET));
    const raw = JSON.stringify(P.eveningLines(S.h.admin.growth.buildRaw(pt("2027-01-05T08:00:00"), pt("2027-01-05T20:00:00")))); assert.ok(raw.includes("private work") && !raw.includes(SECRET), raw);
    S.confirm("ana", "ana@x.io"); const n = B.lastNight(S.clock.t); S.BT.resolve(n); S.clock.t = pt("2027-01-06T08:10:00");
    await S.BT.sendReports(); const m = S.reports(); assert.equal(m.length, 1); assert.ok(!(m[0].html + m[0].text).includes(SECRET));
    assert.ok(!/@|\$/.test(m[0].subject) && /Yesterday's build/.test(m[0].html));
  } finally { delete process.env.CALDERA_BATTLE_EMAIL; S.done(); }
});

/** a night with no shots: every city is quiet */
const quiet = (S, n) => { S.BT.resolve(n); S.h.db.prepare("DELETE FROM battle_shots WHERE night=?").run(n); };
test("the first report after a quiet night: once, daily and confirmed only; off, weekly and unconfirmed get none", async () => {
  const S = await hubWith(["ana", "bo", "cy", "dee"], pt("2027-01-06T08:10:00")); process.env.CALDERA_BATTLE_EMAIL = "1";   // Tuesday's battle, a Wednesday morning
  try {
    const n = B.lastNight(S.clock.t); quiet(S, n); assert.equal(S.BT.store.shots(n).length, 0);
    for (const w of ["ana", "cy", "dee"]) S.confirm(w, w + "@x.io"); S.BT.store.setReport(S.ids.cy, "off"); S.BT.store.setReport(S.ids.dee, "weekly");
    const r = await S.BT.sendReports(); assert.deepEqual(S.reports().map(m => m.to), ["ana@x.io"], JSON.stringify(r));
    const m = S.reports()[0]; assert.match(m.subject, /quiet/); assert.match(m.text, /No missiles in or out of your city\./); assert.match(m.text, /You get this after each nightly battle\./);
    await S.BT.sendReports(); assert.equal(S.reports().length, 1, "one mail a night");
    S.clock.t += DAY; quiet(S, n + 1); await S.BT.sendReports(); assert.equal(S.reports().length, 1, "the next quiet weekday night: nothing");
  } finally { delete process.env.CALDERA_BATTLE_EMAIL; S.done(); }
});

test("the first report after a quiet night goes in the morning pass only: at noon nothing, the next morning one", async () => {
  const S = await hubWith(["ana"], pt("2027-01-06T12:00:00")); process.env.CALDERA_BATTLE_EMAIL = "1";
  try {
    const n = B.lastNight(S.clock.t); quiet(S, n); S.confirm("ana", "ana@x.io");
    await S.BT.sendReports(); assert.equal(S.reports().length, 0, "noon");
    S.clock.t = pt("2027-01-07T08:10:00"); quiet(S, n + 1); await S.BT.sendReports(); assert.deepEqual(S.reports().map(m => m.to), ["ana@x.io"]);
  } finally { delete process.env.CALDERA_BATTLE_EMAIL; S.done(); }
});

test("the style of the world page closes every block, so the paper's phone rules do not take the desktop rules with them", async () => {
  const S = await hubWith(["ana"], pt("2027-01-06T12:00:00"));
  try {
    const page = (await S.get("/world")).text, css = page.match(/\/assets\/w\/[0-9a-f]+\.css/g) || []; assert.ok(css.length, "the page links its style file");
    for (const u of css) { const t = (await S.get(u)).text.replace(/\/\*[\s\S]*?\*\//g, ""); let d = 0, desk = false; for (let i = 0; i < t.length; i++) { if (d === 0 && t.startsWith(".w-addb{", i)) desk = true; if (t[i] === "{") d++; else if (t[i] === "}") d--; assert.ok(d >= 0, "a block closes twice"); } assert.ok(desk, "a desktop rule after the paper is outside every media block"); assert.equal(d, 0, "every block is closed"); }
  } finally { S.done(); }
});

test("one morning mail: 'wait' before the paper, 'sent' after it, null for a member with no paper; the switches", async () => {
  const S = await hubWith(["ana", "bo", "cy"], pt("2027-01-06T07:30:00")); process.env.CALDERA_BATTLE_EMAIL = "1";
  try {
    S.BT.resolve(B.lastNight(S.clock.t)); for (const w of ["ana", "cy"]) S.confirm(w, w + "@x.io"); S.BT.store.setReport(S.ids.cy, "off");
    const st = w => S.BT.paperMail(S.ids[w]);
    assert.equal(st("ana"), "wait"); assert.equal(st("bo"), null, "no confirmed email"); assert.equal(st("cy"), null, "off: the other mails go at once");
    S.clock.t = pt("2027-01-06T08:10:00"); await S.BT.sendReports(); assert.equal(st("ana"), "sent"); assert.equal(S.reports().length, 1);
    process.env.CALDERA_PAPER = "0"; assert.equal(st("ana"), null, "switched off: nothing is held"); delete process.env.CALDERA_PAPER;
    delete process.env.CALDERA_BATTLE_EMAIL; assert.equal(st("ana"), null, "no battle mail: nothing is held");
  } finally { delete process.env.CALDERA_BATTLE_EMAIL; delete process.env.CALDERA_PAPER; S.done(); }
  const T = await hubWith(["ana"], pt("2027-01-06T08:49:00")); process.env.CALDERA_BATTLE_EMAIL = "1";
  try { T.confirm("ana", "ana@x.io"); assert.equal(T.BT.paperMail(T.ids.ana), "wait"); T.clock.t = pt("2027-01-06T08:50:00"); assert.equal(T.BT.paperMail(T.ids.ana), null, "the pass is over and no paper went: the summary may go"); }
  finally { delete process.env.CALDERA_BATTLE_EMAIL; T.done(); }
});

test("one morning mail: the daily summary waits for the paper, goes once when no paper came, and does not go on a day with one", async () => {
  process.env.CALDERA_BATTLE_EMAIL = "1"; const S = await hubWith(["ana", "bo", "cy"], pt("2027-01-06T07:05:00"));
  try {
    const n = B.lastNight(S.clock.t); S.BT.resolve(n);
    for (const w of ["ana", "bo", "cy"]) {
      S.confirm(w, w + "@realmail.org");
      const from = w === "ana" ? "bo" : "ana", r = await fetch(S.base + "/v1/envelopes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(C.sign(S.keys[from], "friend.request", { to: S.ids[w], note: "hello" })) });
      assert.ok(r.ok, await r.text());   // something to report for each of them
    }
    S.BT.store.setReport(S.ids.cy, "off");   // no paper for cy: the summary goes at its usual time
    const dig = () => S.sent.filter(m => m.src !== "battle-report" && /@realmail/.test(m.to)).map(m => m.to[0]).sort().join(""), last = w => S.h.db.prepare("SELECT last_sent v FROM email_subs WHERE owner=?").get(S.ids[w]).v;
    S.sent.length = 0;
    await S.h.mail.runDigest(); assert.equal(dig(), "c", "ana and bo wait, cy does not");
    await S.h.mail.runDigest(); assert.equal(dig(), "c", "still waiting, and nobody twice");
    // ana gets the paper; bo's send is blocked (no paper reached bo)
    S.clock.t = pt("2027-01-06T08:12:00"); S.BT.store.setReport(S.ids.bo, "off"); await S.BT.sendReports(); S.BT.store.setReport(S.ids.bo, "daily");
    assert.deepEqual(S.reports().map(m => m.to), ["ana@realmail.org"]);
    await S.h.mail.runDigest(); assert.equal(dig(), "c", "ana has the paper; bo may still get one");
    S.clock.t = pt("2027-01-06T08:55:00");
    await S.h.mail.runDigest(); assert.equal(dig(), "bc", "no paper came: bo gets the summary, so no one silently gets nothing");
    await S.h.mail.runDigest(); assert.equal(dig(), "bc", "once");
    assert.equal(last("ana"), null, "ana's next summary covers this day too"); assert.ok(last("bo"));
    // account and sign-in mail does not ask the rule
    const before = S.sent.length; await S.h.mail.subscribe(S.ids.ana, "new@realmail.org"); assert.equal(S.sent.length, before + 1, "a confirm mail goes at once on a paper day");
  } finally { delete process.env.CALDERA_BATTLE_EMAIL; S.done(); }
});

test("one morning mail: the Armory bell goes at its time; its email waits for the paper, never comes on top of it, and goes once when no paper came", async () => {
  process.env.CALDERA_BATTLE_EMAIL = "1"; process.env.CALDERA_ARMORY_EMAIL = "1"; const S = await hubWith(["ana", "bo", "cy", "di"], pt("2027-01-06T08:02:00"));
  try {
    const n = B.lastNight(S.clock.t), T = w => S.ids[w]; S.BT.resolve(n);
    for (const w of ["ana", "bo", "cy", "di"]) {
      S.confirm(w, w + "@realmail.org");
      S.h.db.prepare("INSERT INTO ledger VALUES (?,?,?,?,?)").run(T(w), 100, "test", "", new Date(S.clock.t).toISOString());
      S.h.db.prepare("INSERT OR IGNORE INTO member_days (owner, day) VALUES (?,?)").run(T(w), "2027-01-06");
    }
    S.h.db.prepare("UPDATE armory_prefs SET tz='America/Los_Angeles'").run(); S.BT.store.setReport(T("cy"), "off");   // cy gets no paper
    const arm = () => S.sent.filter(m => m.src === "armory-open").map(m => m.to[0]).sort().join(""), bells = () => S.h.db.prepare("SELECT COUNT(*) v FROM alerts WHERE dkey LIKE 'armory:%'").get().v;
    const held = () => S.h.db.prepare("SELECT COUNT(*) v FROM armory_prefs WHERE mail_held>0").get().v;
    S.sent.length = 0;
    await S.BT.armoryAlerts(); assert.equal(bells(), 4, "every bell at its time"); assert.equal(arm(), "c", "cy has no paper: the email goes with the bell"); assert.equal(held(), 3);
    await S.BT.armoryAlerts(); assert.equal(bells(), 4, "no second bell"); assert.equal(arm(), "c");
    // ana gets the paper; no paper reaches bo and di
    S.clock.t = pt("2027-01-06T08:12:00"); for (const w of ["bo", "di"]) S.BT.store.setReport(T(w), "off");
    await S.BT.sendReports(); for (const w of ["bo", "di"]) S.BT.store.setReport(T(w), "daily");
    assert.deepEqual(S.reports().map(m => m.to), ["ana@realmail.org"]);
    await S.BT.armoryAlerts(); assert.equal(arm(), "c", "ana has the paper; bo and di may still get one"); assert.equal(held(), 2);
    // di switches the Armory mail off while it waits
    S.h.db.prepare("UPDATE armory_prefs SET mail_on=0 WHERE p=?").run(T("di"));
    S.clock.t = pt("2027-01-06T08:55:00");
    await S.BT.armoryAlerts(); assert.equal(arm(), "bc", "no paper came: bo gets the Armory email"); assert.equal(held(), 0);
    await S.BT.armoryAlerts(); assert.equal(arm(), "bc", "once"); assert.equal(bells(), 4);
  } finally { delete process.env.CALDERA_BATTLE_EMAIL; delete process.env.CALDERA_ARMORY_EMAIL; S.done(); }
});

test("one morning mail: a whole tick at 08:12 sends the paper first, so no Armory email comes with it", async () => {
  process.env.CALDERA_BATTLE_EMAIL = "1"; process.env.CALDERA_ARMORY_EMAIL = "1"; const S = await hubWith(["ana", "bo"], pt("2027-01-06T08:12:00"));
  try {
    S.BT.resolve(B.lastNight(S.clock.t)); S.confirm("ana", "ana@realmail.org");
    S.h.db.prepare("INSERT INTO ledger VALUES (?,?,?,?,?)").run(S.ids.ana, 100, "test", "", new Date(S.clock.t).toISOString());
    S.h.db.prepare("INSERT OR IGNORE INTO member_days (owner, day) VALUES (?,?)").run(S.ids.ana, "2027-01-06");
    S.sent.length = 0; await S.BT.tick(); await S.BT.tick();
    assert.equal(S.reports().length, 1); assert.equal(S.sent.filter(m => m.src === "armory-open").length, 0);
    assert.equal(S.h.db.prepare("SELECT COUNT(*) v FROM alerts WHERE dkey LIKE 'armory:%' AND target=?").get(S.ids.ana).v, 1, "the bell still goes");
  } finally { delete process.env.CALDERA_BATTLE_EMAIL; delete process.env.CALDERA_ARMORY_EMAIL; S.done(); }
});

test("one morning mail: What's new waits for a member with today's paper, but not on its last day", async () => {
  const ed = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-paper-ed-")); dirs.push(ed); process.env.CALDERA_FEATURE_MAIL_DIR = ed;
  process.env.CALDERA_BATTLE_EMAIL = "1"; const S = await hubWith(["ana", "bo"], pt("2027-01-06T08:12:00"));
  const edition = to => { const u = "https://caldera.social/world?utm_campaign=feature_weekly_caldera&utm_content=2027-01-04";
    fs.writeFileSync(path.join(ed, "caldera.json"), JSON.stringify({ edition: "2027-01-04", send_from: new Date(Date.now() - H).toISOString(), expires: new Date(Date.now() + to).toISOString(), subject: "New on Caldera", preheader: "x", features: [] }));
    fs.writeFileSync(path.join(ed, "caldera.html"), `<!doctype html><html><body><p><a href="${u}">the World</a></p><p>%%WHY_LINE%%</p><p><a href="%%UNSUB_URL%%">Unsubscribe</a> %%UNSUB_URL%%</p></body></html>`);
    fs.writeFileSync(path.join(ed, "caldera.txt"), `Subject: New on Caldera\n\nNew: ${u}\n\n%%WHY_LINE%%\nUnsubscribe: %%UNSUB_URL%%\n`); };
  try {
    S.BT.resolve(B.lastNight(S.clock.t)); S.confirm("ana", "ana@realmail.org"); await S.BT.sendReports(); S.confirm("bo", "bo@realmail.org"); S.BT.store.setReport(S.ids.bo, "off");
    assert.equal(S.BT.paperMail(S.ids.ana), "sent"); assert.equal(S.BT.paperMail(S.ids.bo), null);
    S.sent.length = 0; edition(3 * DAY); let r = await S.h.featureMail.run();
    assert.equal(r.sent, 1, JSON.stringify(r)); assert.equal(r.skipped.paper, 1); assert.deepEqual(S.sent.map(m => m.to), ["bo@realmail.org"]);
    edition(20 * H); r = await S.h.featureMail.run(); assert.equal(r.sent, 1, JSON.stringify(r)); assert.equal(S.sent.at(-1).to, "ana@realmail.org", "the last day: it goes, so ana does not lose it");
  } finally { delete process.env.CALDERA_FEATURE_MAIL_DIR; delete process.env.CALDERA_BATTLE_EMAIL; S.done(); }
});

test("CALDERA_PAPER=0: no paper in the state, the block hides, no first report after a quiet night", async () => {
  process.env.CALDERA_PAPER = "0"; process.env.CALDERA_BATTLE_EMAIL = "1"; const S = await hubWith(["ana"], pt("2027-01-06T08:10:00"));
  try {
    const n = B.lastNight(S.clock.t); quiet(S, n); S.confirm("ana", "ana@x.io");
    assert.ok(!("paper" in JSON.parse((await S.get("/v1/world/state?window=day")).text))); await S.BT.sendReports(); assert.equal(S.reports().length, 0);
  } finally { delete process.env.CALDERA_PAPER; delete process.env.CALDERA_BATTLE_EMAIL; S.done(); }
});
