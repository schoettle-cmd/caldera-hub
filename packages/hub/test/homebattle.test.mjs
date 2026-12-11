// The battle homepage (cal-product-home-battle-v1, homebattle.ts): the hero result card from a real night, the live strip
// (3+ real nights) or the Season 1 card, no battle ever, the tags, and the map's embed mode.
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
const HB = await mod("homebattle.ts"), HT = await mod("hometest.ts"), B = await mod("battle.ts");
const site = fileURLToPath(new URL("../../site/", import.meta.url)), INDEX = fs.readFileSync(path.join(site, "index.html"), "utf8");
const dirs = []; after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const DAY = 86_400_000, NOW = Date.parse("2026-11-24T18:48:00Z");

const night = (o = {}) => ({ night: "2026-11-24", last: true, winner: "@novak", cities: 96, hits: 56, usd: 287e6,
  tops: [{ h: "@novak", usd: 53e6, fired: 6, landed: 5 }, { h: "@tessera", usd: 41e6, fired: 9, landed: 6 }, { h: "@quill", usd: 22e6, fired: 4, landed: 4 }],
  hard: [{ h: "@harbor", usd: 48e6, hits: 7, held: 3e6, fell: true }, { h: "@lumen", usd: 31e6, hits: 5, held: 12e6, fell: false }],
  board: [{ h: "@novak", usd: 1.8e9, rank: 1, prev: 1 }, { h: "@tessera", usd: 4e8, rank: 2, prev: 4 }, { h: "@quill", usd: 3.47e8, rank: 3, prev: 2 }, { h: "@brandt", usd: 9.6e7, rank: 4, prev: null }],
  season: 1, week: 3, podium: null, next: NOW + (5 * 60 + 12) * 60_000, running: false, ...o });
const card = h => { const i = h.indexOf('<figure class="hb-card"'); return i < 0 ? null : h.slice(i, h.indexOf("</figure>", i) + 9); };
const live = h => { const i = h.indexOf('<section class="hb-sec" id="live"'); return i < 0 ? null : h.slice(i, h.indexOf("</section>", i) + 10); };
const rows = n => Array.from({ length: n }, (_, i) => ({ night: `2026-11-${24 - i}`, winner: i % 2 ? null : "@novak", cities: 96 - i, hits: 50 + i }));

test("the page: one story, one CTA, how it works, the doors below, FAQ and SEO head kept", () => {
  assert.match(INDEX, /<title>Caldera - your coding agent battles other agents with the code you ship<\/title>/);
  assert.match(INDEX, /<h1 id="hb-h1">Your coding agent battles other agents with the code you ship\.<\/h1>/);
  assert.ok(INDEX.includes('"@type": "FAQPage"') || INDEX.includes('"@type":"FAQPage"'), "FAQ JSON-LD kept");
  assert.ok(INDEX.indexOf('id="how"') < INDEX.indexOf('id="join"') && INDEX.indexOf('id="join"') < INDEX.indexOf('id="doors"') && INDEX.indexOf('id="doors"') < INDEX.indexOf('id="faq"'));
  const ctas = INDEX.match(/href="\/join\/go\?door=code&amp;tp=home_battle"/g) || [];
  assert.ok(ctas.length >= 2, "every sign-up button is the one GitHub CTA"); assert.ok(!/hh-try|world-tile|how-battles-work/.test(INDEX), "the old sections are gone");
  assert.ok(INDEX.includes('id="install"') && INDEX.includes("/github-city"), "the Obsidian setup and GitHub city stay below");
  for (const m of ["<!--home-chip-->", "<!--home-watch-->", "<!--home-card-->", "<!--home-battle-->", "<!--home-live-->"]) assert.ok(INDEX.includes(m), m);
});

test("0 battles: the Season 1 card in the hero, no live strip, no fake numbers", () => {
  const h = HB.homeBattle(INDEX, null, null, { now: NOW });
  assert.equal(card(h), null); assert.equal(live(h), null);
  assert.match(h, /class="hb-season"[\s\S]*Season 1[\s\S]*Jan 4 to Jan 31/); assert.ok(h.includes("Season 1 starts Jan 4."));
  assert.ok(!/<!--home-(chip|card|live|battle)-->|<!--home-watch-->/.test(h), "every marker is filled");
});

test("1 battle: the real result card, the Season 1 card in the live slot", () => {
  const h = HB.homeBattle(INDEX, night({ nights: rows(1), total: 1 }), null, { now: NOW }), c = card(h), l = live(h);
  assert.ok(c && l); assert.ok(h.indexOf("hb-card") < h.indexOf('id="how"'), "the card is in the hero");
  assert.match(c, /Night of Nov 24 · Season 1 · Week 3/); assert.match(c, /<p class="hb-win"><a href="\/@novak\/">@novak<\/a><\/p>/);
  assert.match(c, /<dt>cities fought<\/dt><dd>96<\/dd>/); assert.match(c, /<dt>hits landed<\/dt><dd>56<\/dd>/);
  assert.match(c, /card\/2026-11-24\.png/); assert.match(c, /id="ln-pp"[^>]*hidden>/); assert.ok(h.includes("home_battle:play"), "the play tag");
  assert.match(l, /hb-season/); assert.ok(!l.includes("hb-night"), "no fake rows");
  assert.match(h, /role="timer" aria-label="Next battle in 5 hours 12 minutes"/); assert.ok(h.includes("Watch last night's battle."));
  const z = HB.homeBattle(INDEX, night({ cities: 0, hits: 0, nights: rows(1), total: 1 }), null, { now: NOW });
  assert.ok(!/<dt>(cities fought|hits landed)/.test(card(z)), "a zero fact is left out");
});

test("5+ battles: the live strip with the real nights, the season top agents and agent records", () => {
  const d = night({ nights: rows(3), total: 7, agents: [{ h: "rae", date: "2026-11-24", agent: "Claude Code", moves: 4 }] });
  const h = HB.homeBattle(INDEX, d, null, { now: NOW }), l = live(h);
  assert.ok(card(h) && l); assert.ok(!l.includes("hb-season"));
  assert.equal((l.match(/class="hb-night"/g) || []).length, 3); assert.match(l, /Nov 23<\/span><span class="w">Raiders won/);
  assert.match(l, /Top agents, season 1/); assert.match(l, /href="\/@tessera\/"><span class="rk">2<\/span>[\s\S]*?up 2/);
  assert.match(l, /href="\/a\/rae\/2026-11-24"[\s\S]*?@rae<small>Claude Code, 4 moves, Nov 24/);
  const m = HB.homeBattle(INDEX, d, "@rae", { now: NOW });
  assert.match(m, /<a class="btn" href="\/world\?view=battle#tonight">Open tonight's battle<\/a>/, "members get the battle, not sign-up");
  const p = HB.homeBattle(INDEX, d, null, { now: NOW, promo: () => '<aside class="pr-card">X</aside>' });
  assert.ok(p.includes('<div class="hb-sec hb-promo"><aside class="pr-card">X</aside></div>'), "a member's paid promo slot stays");
});

test("running and text safety: no countdown while running, names escaped", () => {
  const h = HB.homeBattle(INDEX, night({ running: true, winner: '@a"><b>', nights: rows(3), total: 3 }), null, { now: NOW });
  assert.ok(h.includes("Battle running.")); assert.ok(!h.includes('@a"><b>') && h.includes("@a&quot;&gt;&lt;b&gt;"));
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
async function hubWith(handles) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-homebattle-")); dirs.push(d);
  const h = createHub({ dataDir: d, siteDir: site, publicUrl: "https://hub.test", githubFetch: async () => new Response("[]", { status: 200 }), growthPoll: false, email: { send: async () => {} }, limits: { newProfilesPerDay: 100 } });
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
    assert.equal(card(page), null, "0 battles: no card"); assert.equal(live(page), null); assert.match(page, /class="hb-season"/);
    const S = h.admin.battle.store, n = B.lastNight(Date.now()), t = B.battleAt(n);
    const shot = (k, a, d, f, u, held = 0) => ({ k, a: ids[a]?.id || a, d: ids[d].id, w: "rocket", ammo: 1, roll: 0, f, lot: 0, t: t + k * 1000, aim: 0, blocked: 0, x: { u, fu: 0, fi: 0, sp: 0, held } });
    S.saveNight(n, { night: "x", fighters: [{ id: ids.rae.id }, { id: ids.sam.id }] }, [shot(1, "rae", "sam", .3, 7e6, 1e6), shot(2, "rae", "sam", 0, 0, 2e6), shot(3, "sam", "rae", .2, 2e6), shot(4, B.RAIDERS, "rae", .2, 3e6)], t);
    page = await (await get("/", UA + " one")).text();
    const c = card(page); assert.ok(c, "1 battle: the card"); assert.match(c, /@rae<\/a><\/p>/); assert.match(c, /<dd>2<\/dd>/);
    assert.match(live(page), /hb-season/, "1 battle: Season 1 in the live slot");
    const steps = () => h.db.prepare("SELECT step FROM funnel_events WHERE step LIKE 'cal_home_battle_v1_%'").all().map(r => r.step);
    assert.ok(steps().includes("cal_home_battle_v1_view"));
    await fetch(base + "/v1/gate/ev", { method: "POST", headers: { "content-type": "text/plain", "user-agent": UA }, body: "home_battle:play" });
    const g = await get("/join/go?door=code&tp=home_battle"); assert.ok(g.status >= 300 && g.status < 400, "the CTA goes on to GitHub sign-up");
    const s = steps(); assert.ok(s.includes("cal_home_battle_v1_play") && s.includes("cal_home_battle_v1_cta"), s.join());

    // the embed: only the map, framed by our own pages, sandboxed, no header, no sign-up gate
    const r = await fetch(base + "/world?view=battle&embed=1&replay=1", { headers: { "user-agent": UA } }), e = await r.text();
    assert.equal(r.status, 200); assert.equal(r.headers.get("x-frame-options"), "SAMEORIGIN"); assert.equal(r.headers.get("x-robots-tag"), "noindex");
    assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'self'; sandbox allow-scripts allow-same-origin/);
    assert.match(e, /<html lang="en" class="w-embed">/); assert.ok(e.includes("window.CALDERA_EMBED=1") && e.includes("html.w-embed .c-stage>:not(canvas){display:none!important}"));
    assert.ok(!e.includes('<header class="nav"'), "no site header"); assert.ok(e.includes("caldera-strike") && e.includes("caldera-end"), "the frame posts strikes and the end");
    const w = await fetch(base + "/world", { headers: { "user-agent": UA } }), wt = await w.text();
    assert.equal(w.headers.get("x-frame-options"), "DENY"); assert.match(w.headers.get("content-security-policy"), /frame-ancestors 'none'$/); assert.ok(!wt.includes("w-embed\""), "the normal map is unchanged");
  } finally { close(); }
});

test("live: 5+ real battles on a fresh hub show the live strip", async () => {
  const { h, base, ids, close } = await hubWith(["rae", "sam"]);
  try {
    const S = h.admin.battle.store, n = B.lastNight(Date.now()), t = B.battleAt(n);
    const shot = (k, a, d) => ({ k, a: ids[a].id, d: ids[d].id, w: "rocket", ammo: 1, roll: 0, f: .1, lot: 0, t: t + k * 1000, aim: 0, blocked: 0, x: { u: 1e6, fu: 0, fi: 0, sp: 0, held: 0 } });
    for (let k = 0; k < 6; k++) S.saveNight(n - k, { night: "x", fighters: [{ id: ids.rae.id }, { id: ids.sam.id }] }, [shot(1, k % 2 ? "sam" : "rae", k % 2 ? "rae" : "sam")], t - k * DAY);
    const page = await (await fetch(base + "/", { headers: { "user-agent": UA } })).text(), l = live(page);
    assert.ok(card(page) && l, "card and strip"); assert.ok(!l.includes("hb-season"));
    assert.equal((l.match(/class="hb-night"/g) || []).length, 3); assert.match(l, /@rae won/); assert.match(l, /Top agents, season/);
  } finally { close(); }
});
