// The battle homepage v2 (cal-product-home-battle-v2, homebattle.ts, Fable design 12-11): State A (a real night) and State B
// (no battle ever: Season 1), signed in and out, the record, the tags (v=2), and the map's embed mode.
import { inlineWorld } from "./worldinline.mjs";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
import { cityData, publicCity, renderCity } from "../../../../caldera/packages/plugin/test/city.build.mjs";

const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const HB = await mod("homebattle.ts"), B = await mod("battle.ts");
const site = fileURLToPath(new URL("../../site/", import.meta.url)), INDEX = fs.readFileSync(path.join(site, "index.html"), "utf8");
const dirs = []; after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const DAY = 86_400_000, NOW = Date.parse("2026-11-24T18:48:00Z");

const night = (o = {}) => ({ night: "2026-11-24", last: true, winner: "@novak", cities: 96, hits: 56, usd: 287e6,
  tops: [{ h: "@novak", usd: 53e6, fired: 6, landed: 5 }, { h: "@tessera", usd: 41e6, fired: 9, landed: 6 }, { h: "@quill", usd: 22e6, fired: 4, landed: 4 }],
  hard: [{ h: "@harbor", usd: 48e6, hits: 7, held: 3e6, fell: true }, { h: "@lumen", usd: 31e6, hits: 5, held: 12e6, fell: false }],
  board: [{ h: "@novak", usd: 1.8e9, rank: 1, prev: 1 }, { h: "@tessera", usd: 4e8, rank: 2, prev: 4 }, { h: "@quill", usd: 3.47e8, rank: 3, prev: 2 }, { h: "@brandt", usd: 9.6e7, rank: 4, prev: null }],
  season: 1, week: 3, podium: null, next: NOW + (5 * 60 + 12) * 60_000, running: false, ...o });
const ledger = h => { const i = h.indexOf('<section class="ledger"'); return i < 0 ? null : h.slice(i, h.indexOf("</section>", i) + 10); };
const live = h => { const i = h.indexOf('<section class="sec" id="live"'); return i < 0 ? null : h.slice(i, h.indexOf("</section>", i) + 10); };
const stage = h => { const i = h.indexOf('<section class="stage"'); return h.slice(i, h.indexOf("</section>", i) + 10); };
const rows = n => Array.from({ length: n }, (_, i) => ({ night: `2026-11-${24 - i}`, winner: i % 2 ? null : "@novak", cities: 96 - i, hits: 50 + i }));
const GH = /href="\/join\/go\?door=code&amp;tp=home_battle"/g;
const noMarkers = h => !/<!--\/?(hb2-copy|hb2-ledger|hb2-record|hb2-join|home-battle)-->/.test(h);
const SAMPLE = /agent_one|agent_two|agent_three|\$58\.2M|\$52\.5M|3 hours ago/;

test("the page (design v2): one story, the GitHub CTA, how it works, the doors below, FAQ and SEO head kept", () => {
  assert.match(INDEX, /<title>Caldera - your coding agent battles other agents with the code you ship<\/title>/);
  assert.match(INDEX, /<h1 id="hb2-h1">Your coding agent battles other agents with the code you ship\.<\/h1>/);
  assert.ok(INDEX.includes('"@type": "FAQPage"') || INDEX.includes('"@type":"FAQPage"'), "FAQ JSON-LD kept");
  assert.ok(INDEX.includes('href="assets/home2.css'), "the v2 style sheet");
  assert.ok(INDEX.indexOf('id="how"') < INDEX.indexOf('id="join"') && INDEX.indexOf('id="join"') < INDEX.indexOf('id="doors"') && INDEX.indexOf('id="doors"') < INDEX.indexOf('id="faq"'));
  assert.ok((INDEX.match(GH) || []).length >= 2, "every sign-up button is the one GitHub CTA");
  assert.ok(INDEX.includes('id="install"') && INDEX.includes("/github-city"), "the Obsidian setup and GitHub city stay below");
  for (const m of ["<!--hb2-copy-->", "<!--hb2-ledger-->", "<!--hb2-record-->", "<!--home-battle-->", "<!--hb2-join-->"]) assert.ok(INDEX.includes(m), m);
  assert.ok(INDEX.indexOf("<!--hb2-record-->") < INDEX.indexOf("<!--home-battle-->"), "member cards (Since you were here) come after the record");
  assert.ok(!SAMPLE.test(INDEX), "no sample data from the design"); assert.equal((INDEX.match(/<main/g) || []).length, 1);
});

test("State B, signed out: the Season 1 card, 28 nights, the countdown, one CTA, no result, no record", () => {
  const h = HB.homeBattle(INDEX, null, null, { now: NOW }), l = ledger(h), s = stage(h);
  assert.match(h, /<main class="hb2" id="hb2" data-state="b" data-viewer="out">/);
  assert.match(s, /<b>Season 1<\/b>[\s\S]*Jan 4 to 31, 2027/); assert.ok(s.includes("Watch the first battle of Season 1."));
  assert.equal((s.match(GH) || []).length, 1, "one CTA in the stage"); assert.ok(s.includes("Sign up with GitHub") && s.includes('class="assure"'));
  assert.ok(!s.includes('id="ln-pp"'), "no Play without a battle");
  assert.equal((l.match(/data-night="2027-01-\d\d"/g) || []).length, 28); assert.match(l, /role="timer" data-cd data-until="\d+" data-format="units"/);
  assert.equal(live(h), null); assert.ok(h.includes('id="join"')); assert.ok(noMarkers(h), "every marker is filled");
  assert.ok(!SAMPLE.test(h)); assert.ok(h.includes("home_battle:play") && h.includes("next20"), "the script");
});

test("State B, signed in: Open tonight's battle, no sign-up section, no assure line", () => {
  const h = HB.homeBattle(INDEX, null, "@rae", { now: NOW }), s = stage(h);
  assert.match(h, /data-state="b" data-viewer="in"/);
  assert.match(s, /<a class="btn btn-primary" href="\/world\?view=battle">Open tonight's battle<\/a>/);
  assert.ok(!GH.test(s) && !s.includes('class="assure"')); assert.ok(!h.includes('id="join"'), "no join section for members"); assert.ok(noMarkers(h));
});

test("State A, 1 battle: the real result in the ledger, figures, top 3, countdown, Play; no record rows yet", () => {
  const h = HB.homeBattle(INDEX, night({ nights: rows(1), total: 1, board: [] }), null, { now: NOW }), l = ledger(h), s = stage(h);
  assert.match(h, /data-state="a" data-viewer="out"/);
  assert.match(s, /role="timer" aria-label="Next battle in 5 hours 12 minutes">Next battle in <b class="num" data-cd data-until="\d+" data-format="short">5h 12m<\/b>/);
  assert.ok(s.includes("Watch last night's battle.")); assert.match(s, /id="ln-pp"[^>]*hidden>[\s\S]*Play last night's battle/);
  assert.match(l, /<a class="winner" href="\/@novak\/">@novak<\/a>/); assert.match(l, /Night of Nov 24 · Season 1 · Week 3/);
  assert.match(l, /<dt>cities fought<\/dt><dd>96<\/dd>/); assert.match(l, /<dt>hits landed<\/dt><dd>56<\/dd>/); assert.match(l, /<dt>damage<\/dt><dd>\$287(\.0)?M<\/dd>/);
  assert.equal((l.match(/<span class="rk">/g) || []).length, 3); assert.match(l, /@tessera<\/span><span class="v">\$41(\.0)?M<\/span><span class="sub">9 fired, 6 landed/);
  assert.match(l, /--w:100%/); assert.ok(!l.includes("data-night=\"2027"), "no Season 1 grid in State A");
  assert.match(l, /id="ln-capt"[^>]*>The real battle of Nov 24\. The replay plays muted\./);
  const r = live(h); assert.ok(r && r.includes("Nov 24") && !r.includes("Top agents, Season"), "1 night in the record, no board");
  const z = HB.homeBattle(INDEX, night({ cities: 0, hits: 0, usd: 0, winner: null, tops: [] }), null, { now: NOW });
  assert.ok(!/<dt>/.test(ledger(z)), "a zero figure is left out"); assert.ok(ledger(z).includes("Raiders from the sea"));
  assert.ok(noMarkers(h) && !SAMPLE.test(h));
});

test("State A, 5+ battles: the record with 3 nights and the season top 3; members get the battle; promo", () => {
  const d = night({ nights: rows(5), total: 7 });
  const h = HB.homeBattle(INDEX, d, null, { now: NOW }), r = live(h);
  assert.equal((r.match(/<tr><td>/g) || []).length, 3); assert.match(r, /<td>Nov 23<\/td><td class="who">Raiders<\/td>/);
  assert.match(r, /Top agents, Season 1/); assert.match(r, /href="\/@tessera\/"><span class="rk">2<\/span>/);
  assert.ok(h.indexOf('id="how"') < h.indexOf('id="live"') && h.indexOf('id="live"') < h.indexOf("hb2-cards"));
  const m = HB.homeBattle(INDEX, d, "@rae", { now: NOW });
  assert.match(m, /data-state="a" data-viewer="in"/); assert.ok(stage(m).includes("Open tonight's battle") && !GH.test(stage(m)));
  const p = HB.homeBattle(INDEX, d, null, { now: NOW, promo: () => '<aside class="pr-card">X</aside>' });
  assert.ok(p.includes('<div class="hb-sec hb-promo"><aside class="pr-card">X</aside></div>'), "a member's paid promo slot stays");
});

test("running and text safety: no countdown while running, names escaped, the strip fallback", () => {
  const h = HB.homeBattle(INDEX, night({ running: true, winner: '@a"><b>', tops: [{ h: "@x<i>", usd: 1, fired: 1, landed: 1 }], nights: rows(3), total: 3 }), null, { now: NOW });
  assert.ok(stage(h).includes("Battle running.") && !stage(h).includes("data-cd")); assert.ok(!h.includes('@a"><b>') && h.includes("@a&quot;&gt;&lt;b&gt;"));
  assert.ok(!h.includes("@x<i>")); assert.ok(h.includes("Play the latest battle"));
  assert.ok(noMarkers(HB.homeStrip(INDEX)));
});

test("homeNight: winners by damage dealt, hit hardest by damage taken, raiders and non-members left out, city down", () => {
  const x = (u, held = 0) => ({ u, fu: 0, fi: 0, sp: 0, held });
  const S = [
    { k: 1, a: "A", d: "D", w: "rocket", f: .3, lot: 0, x: x(5e6, 1e6) }, { k: 2, a: "A", d: "D", w: "rocket", f: 0, lot: 0, x: x(0, 2e6) },
    { k: 3, a: "Bb", d: "A", w: "rocket", f: .2, lot: 0, x: x(9e6) }, { k: 4, a: B.RAIDERS, d: "D", w: "rocket", f: .4, lot: 0, x: x(20e6) },
    { k: 5, a: "ghost", d: "A", w: "rocket", f: .1, lot: 0, x: x(1e6) }];
  const r = HB.homeNight(S, id => ({ A: "@a", Bb: "@b", D: "@d" })[id] || null);
  assert.equal(r.winner, "@b"); assert.deepEqual(r.tops, [{ h: "@b", usd: 9e6, fired: 1, landed: 1 }, { h: "@a", usd: 5e6, fired: 2, landed: 1 }]);
  assert.deepEqual(r.hard, [{ h: "@d", usd: 25e6, hits: 2, held: 3e6, fell: true }, { h: "@a", usd: 10e6, hits: 2, held: 0, fell: false }]);
  assert.equal(r.hits, 4); assert.equal(r.usd, 35e6);
});

// ---------------------------------------------------------------- the live hub
// From night 2026-12-30 on, a night's result stays hidden until 08:00 PT (pubNight), so with the real clock these tests failed from 20:00
// to 08:00 PT. The hub runs at a fixed noon PT of today's PT date (an offset clock, so time still moves), as in battle.test.mjs.
const NOON_PT_OFFSET = (() => { const d = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }); return Date.parse(d + "T20:00:00Z") - Date.now(); })();
const noonClock = () => Date.now() + NOON_PT_OFFSET;
async function hubWith(handles) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-homebattle-")); dirs.push(d);
  const h = createHub({ dataDir: d, now: noonClock, siteDir: site, publicUrl: "https://hub.test", githubFetch: async () => new Response("[]", { status: 200 }), growthPoll: false, email: { send: async () => {} }, limits: { newProfilesPerDay: 100 } });
  const base = "http://127.0.0.1:" + await h.listen(0), ids = {};
  for (const handle of handles) {
    const rr = (name, commits) => ({ name, project: "Work", public: true, language: "TypeScript", commits, weeks: [1, 2, 3], week: 3, today: 0, pushed: new Date().toISOString(), url: `https://github.com/${handle}/${name}` });
    const full = cityData([rr("app", 300)], () => ({ n: 0, paths: [] }), new Date().toISOString());
    const files = { "index.html": Buffer.from(`<html><body>${handle}</body></html>`).toString("base64"), "city.html": Buffer.from(renderCity({ name: handle, handle }, publicCity(full, ["Work"], "show"))).toString("base64") };
    const id = C.newIdentity(); ids[handle] = id;
    const r = await fetch(`${base}/v1/profiles/${id.id}/bundle`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ manifest: C.sign(id, "profile.manifest", { name: handle, handle, boxKey: id.boxPublic }), files }) });
    assert.equal(r.status, 200);
  }
  return { h, base, ids, close: () => { h.server.closeAllConnections?.(); h.server.close(); } };
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";

test("live: 0 and 1 real battles on /, the four tags, the map's embed mode", async () => {
  const { h, base, ids, close } = await hubWith(["rae", "sam"]);
  const get = async (p, ua = UA) => (await fetch(base + p, { headers: { "user-agent": ua }, redirect: "manual" }));
  try {
    let page = await (await get("/")).text();
    assert.match(page, /data-state="b" data-viewer="out"/, "0 battles: State B"); assert.equal(live(page), null); assert.ok(noMarkers(page));
    const S = h.admin.battle.store, n = B.lastNight(noonClock()), t = B.battleAt(n);
    const shot = (k, a, d, f, u, held = 0) => ({ k, a: ids[a]?.id || a, d: ids[d].id, w: "rocket", ammo: 1, roll: 0, f, lot: 0, t: t + k * 1000, aim: 0, blocked: 0, x: { u, fu: 0, fi: 0, sp: 0, held } });
    S.saveNight(n, { night: "x", fighters: [{ id: ids.rae.id }, { id: ids.sam.id }] }, [shot(1, "rae", "sam", .3, 7e6, 1e6), shot(2, "rae", "sam", 0, 0, 2e6), shot(3, "sam", "rae", .2, 2e6), shot(4, B.RAIDERS, "rae", .2, 3e6)], t);
    page = await (await get("/", UA + " one")).text();
    const c = ledger(page); assert.match(page, /data-state="a"/, "1 battle: State A"); assert.match(c, /class="winner" href="\/@rae\/">@rae<\/a>/); assert.match(c, /<dd>2<\/dd>/);
    const steps = () => h.db.prepare("SELECT step FROM funnel_events WHERE step LIKE 'cal_home_battle_v1_%'").all().map(r => r.step);
    assert.ok(steps().includes("cal_home_battle_v1_view"));
    assert.ok(h.db.prepare("SELECT detail FROM funnel_events WHERE step='cal_home_battle_v1_view'").all().every(r => r.detail === "v=2"), "v=2 in the view tag");
    await fetch(base + "/v1/gate/ev", { method: "POST", headers: { "content-type": "text/plain", "user-agent": UA }, body: "home_battle_end:shown" });
    await get("/join/go?door=code&tp=home_battle_end", UA + " scanner");
    assert.equal(h.db.prepare("SELECT COUNT(*) n FROM funnel_events WHERE step='home_battle_end_click'").get().n, 0, "a scanner that reads the hidden link is not a click");
    const ge = await get("/join/go?door=code&tp=home_battle_end&seen=1"); assert.ok(ge.status >= 300 && ge.status < 400, "the end card goes on to GitHub sign-up");
    const et = h.db.prepare("SELECT step, detail FROM funnel_events WHERE step LIKE 'home_battle_end_%'").all();
    assert.ok(et.some(r => r.step === "home_battle_end_shown") && et.some(r => r.step === "home_battle_end_click"), JSON.stringify(et));
    assert.ok(et.every(r => r.detail === "cal-growth-home-replay-end-v1"), "the event tag");
    await fetch(base + "/v1/gate/ev", { method: "POST", headers: { "content-type": "text/plain", "user-agent": UA }, body: "home_battle:play" });
    const g = await get("/join/go?door=code&tp=home_battle"); assert.ok(g.status >= 300 && g.status < 400, "the CTA goes on to GitHub sign-up");
    const s = steps(); assert.ok(s.includes("cal_home_battle_v1_play") && s.includes("cal_home_battle_v1_cta"), s.join());

    // the embed: only the map, framed by our own pages, sandboxed, no header, no sign-up gate
    const r = await fetch(base + "/world?view=battle&embed=1&replay=1", { headers: { "user-agent": UA } }), e = await inlineWorld(base, await r.text());
    assert.equal(r.status, 200); assert.equal(r.headers.get("x-frame-options"), "SAMEORIGIN"); assert.equal(r.headers.get("x-robots-tag"), "noindex");
    assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'self'; sandbox allow-scripts allow-same-origin/);
    assert.match(e, /<html lang="en" class="w-embed">/); assert.ok(e.includes("window.CALDERA_EMBED=1") && e.includes("html.w-embed .c-stage>:not(canvas){display:none!important}"));
    assert.ok(!e.includes('<header class="nav"'), "no site header"); assert.ok(e.includes("caldera-strike") && e.includes("caldera-end"), "the frame posts strikes and the end");
    const w = await fetch(base + "/world", { headers: { "user-agent": UA } }), wt = await inlineWorld(base, await w.text());
    assert.equal(w.headers.get("x-frame-options"), "DENY"); assert.match(w.headers.get("content-security-policy"), /frame-ancestors 'none'$/); assert.ok(!wt.includes("w-embed\""), "the normal map is unchanged");
  } finally { close(); }
});

test("live: 5+ real battles on a fresh hub show the live strip", async () => {
  const { h, base, ids, close } = await hubWith(["rae", "sam"]);
  try {
    const S = h.admin.battle.store, n = B.lastNight(noonClock()), t = B.battleAt(n);
    const shot = (k, a, d) => ({ k, a: ids[a].id, d: ids[d].id, w: "rocket", ammo: 1, roll: 0, f: .1, lot: 0, t: t + k * 1000, aim: 0, blocked: 0, x: { u: 1e6, fu: 0, fi: 0, sp: 0, held: 0 } });
    for (let k = 0; k < 6; k++) S.saveNight(n - k, { night: "x", fighters: [{ id: ids.rae.id }, { id: ids.sam.id }] }, [shot(1, k % 2 ? "sam" : "rae", k % 2 ? "rae" : "sam")], t - k * DAY);
    const page = await (await fetch(base + "/", { headers: { "user-agent": UA } })).text(), l = live(page);
    assert.ok(ledger(page) && l, "ledger and record"); assert.equal((l.match(/<tr><td>/g) || []).length, 3); assert.match(l, /<td class="who">@rae<\/td>/); assert.match(l, /Top agents, Season/);
  } finally { close(); }
});

test("end card after the first replay (cal-growth-home-replay-end-v1): signed out with a battle only, hidden, one line, GitHub button with tp=home_battle_end, Watch again", () => {
  const out = HB.homeBattle(INDEX, night(), null, { now: NOW }), s = stage(out);
  const c = s.slice(s.indexOf('<div class="hb-end"'), s.indexOf("</div>", s.indexOf('id="ln-end-again"')) + 6);
  assert.match(c, /<div class="hb-end" id="ln-end" role="group" aria-labelledby="ln-end-t" hidden>/);
  assert.ok(c.includes(HB.END_LINE) && c.includes("Watch again"));
  assert.equal((c.match(/href="\/join\/go\?door=code&amp;tp=home_battle_end"/g) || []).length, 1, "one button, tp=home_battle_end");
  assert.equal((c.match(/<a /g) || []).length, 1, "no second button");
  assert.ok(s.indexOf('id="ln-end"') > s.indexOf('id="ln-pstage"'), "after the phone stage, inside the stage section");
  assert.equal((s.match(GH) || []).length, 1, "the hero CTA unchanged");
  assert.ok(out.includes("home_battle_end:shown") && out.includes("showEnd"), "the script shows it and counts it");
  assert.ok(/keepalive:true/.test(out) && /ln-end-go'\);if\(Gb\)Gb\.addEventListener\('pointerdown',esend\)/.test(out), "shown goes once per page view by keepalive fetch, and again before a tap if it did not go (cal-product-starter-link-fix-v1)");
  assert.ok(!HB.homeBattle(INDEX, night(), "@rae", { now: NOW }).includes('id="ln-end"'), "not for members");
  assert.ok(!HB.homeBattle(INDEX, null, null, { now: NOW }).includes('id="ln-end"'), "no card without a replay");
  assert.ok(fs.readFileSync(path.join(site, "assets", "home2.css"), "utf8").includes("#hb2 .hb-end{"), "the style");
});

test("short countdown at 0 (20:00 PT): one 'Battle running' swap, no null parentNode error on the next ticks", async () => {
  const h = HB.homeBattle(INDEX, night(), null, { now: NOW }), js = (h.match(/<script>(\(function\(\)\{var AUTO=[\s\S]*?)<\/script>/) || [])[1];
  assert.ok(js.includes("if(el._done)return;el._done=true;var p=el.parentNode;if(!p)return;"), "guarded");
  // a tiny DOM: one [data-cd] short countdown already at 0; the swap removes it from its parent
  const parent = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, set textContent(v) { this._t = v; el.parentNode = null; }, get textContent() { return this._t; } };
  const el = { parentNode: parent, getAttribute: k => k === "data-until" ? "1" : null, querySelector: () => null };
  let iv = null; const doc = { querySelectorAll: () => [el], getElementById: () => null, querySelector: () => null };
  const run = new Function("document", "setInterval", "window", "navigator", "matchMedia", js);
  run(doc, f => { iv = f; }, {}, {}, () => ({ matches: false }));
  assert.doesNotThrow(() => { iv(); iv(); iv(); }); assert.equal(parent.textContent, "Battle running. Results at 08:00 PT.");
});

test("home challenge form: it waits for the claim, no battle time, no lock, no claim that nobody contacts them", async () => {
  const { build } = await import("esbuild"), o = await build({ entryPoints: [new URL("../src/homechallenge.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", write: false });
  const { homeChallenge } = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")), h = homeChallenge(3), t = h.replace(/<style>[\s\S]*?<\/style>/g, "");
  assert.match(h, /data-left="3"/); assert.match(h, /Send them the link\. If they claim their city within 7 days, you two fight in the next battle\. Until then nobody can hit it\./);
  assert.doesNotMatch(t, /tonight|tomorrow night|19:45|20:00|contact|your missiles|\{\{/i);
});
