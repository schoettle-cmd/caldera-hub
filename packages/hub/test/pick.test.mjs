// "Pick the winner" (Studio order cal-product-pick-winner-v1): which duel shows, who may see it and when, the truth of each
// number and line, no result before the last screen, the day counts, and the off switch.
import test from "node:test"; import assert from "node:assert/strict"; import vm from "node:vm";
import { load } from "./agenthub.mjs";
import { streetHubAt, fillDays, B, N } from "./streethub.mjs";
const P = await load("pick.ts"), G = await load("pickpage.ts");
const AFTERNOON = Date.parse("2026-12-31T23:30:00Z"), UA = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1" };
const shot = (a, d, f, o = {}) => ({ night: N, k: 0, a, d, w: "cruise", f, lot: 0, t: 0, blocked: 0, x: {}, ...o });

/** a hub after one settled night whose duels are set by hand: [attacker, defender, share of a tower, more columns] */
async function hub(rows, o = {}) {
  const s = await streetHubAt(AFTERNOON, o);
  try { fillDays(s); s.night(); s.clock.t = AFTERNOON; if (rows) set(s, rows); return s; } catch (e) { await s.close(); throw e; }
}
function set(s, rows, n = N) {
  const like = s.db.prepare("SELECT * FROM battle_shots WHERE night=? ORDER BY k LIMIT 1").get(N); assert.ok(like, "the night has a shot to copy");
  s.db.prepare("DELETE FROM battle_shots WHERE night=?").run(n);
  rows.forEach(([a, d, f, more = {}], k) => { const r = { ...like, night: n, k, a: s.ids[a].id, d: s.ids[d].id, f, w: "cruise", lot: 1, blocked: 0, x: "{}", ...more }, c = Object.keys(r);
    s.db.prepare(`INSERT INTO battle_shots (${c.join(",")}) VALUES (${c.map(() => "?").join(",")})`).run(...c.map(q => r[q])); });
  s.clock.t += 61_000;
}
const dataIn = html => JSON.parse(/window\.PICK=(.*?)<\/script>/s.exec(html)[1]);
const with_ = async (rows, fn, o) => { const s = await hub(rows, o); try { await fn(s); } finally { await s.close(); } };

test("the result: only the other city's shots count, at two decimals, with a tie and a close result", () => {
  const r = P.resultOf([shot("x", "y", .1), shot("x", "y", .05, { x: { fi: .02 } }), shot("y", "x", .03), shot("z", "x", .9)], "x", "y");
  assert.deepEqual(r, { win: "a", near: false, a: 3, b: 17 });
  assert.deepEqual(P.resultOf([shot("x", "y", .02), shot("y", "x", .02)], "x", "y"), { win: null, near: false, a: 2, b: 2 });
  assert.equal(P.resultOf([shot("x", "y", .102), shot("y", "x", .1)], "x", "y").near, true);
  assert.equal(P.resultOf([shot("x", "y", .001), shot("y", "x", .005)], "x", "y").near, false, "five times the damage is not a close result");
});
test("a duel needs shots both ways; robots are out; the smallest difference is first", () => {
  const d = P.duelsOf([shot("p", "q", .3), shot("q", "p", .1), shot("p", "r", .2), shot("r", "p", .19), shot("q", "r", .5), shot("~bot", "p", .1), shot("p", "~bot", .1)]);
  assert.deepEqual(d.map(o => o.a + o.b), ["pr", "pq"]);
});
test("a tie comes after every duel with a winner, and still shows when there is nothing else", () => {
  const tie = [shot("a", "b", 0), shot("b", "a", 0)], won = [shot("c", "d", .4), shot("d", "c", .1)];
  assert.deepEqual(P.duelsOf([...tie, ...won]).map(o => o.a + o.b), ["cd", "ab"]);
  assert.deepEqual(P.duelsOf(tie).map(o => o.a + o.b), ["ab"]);
});
test("the film keeps the four shots with the most damage, in time order", () => {
  const s = [.1, .5, 0, .4, .3, .2, 0].map((f, t) => ({ f, t })); assert.deepEqual(P.filmShots(s).map(o => o.t), [1, 3, 4, 5]);
});

test("/pick opens the closest duel of the night and keeps every other parameter", () => with_([["rae", "sam", .3], ["sam", "rae", .1], ["pat", "kim", .11], ["kim", "pat", .1]], async s => {
  const r = await s.get("/pick?ref=world&utm_source=x&p=a", UA); assert.equal(r.status, 302); assert.equal(r.loc, `/pick/${N}-kim-pat?ref=world&utm_source=x`);
  const w = await s.get(`/pick/${N}-pat-kim?p=a&utm_source=x`, UA); assert.equal(w.status, 302);
  const u = new URL(w.loc, "https://h"); assert.equal(u.pathname, `/pick/${N}-kim-pat`); assert.equal(u.searchParams.get("p"), "b", "the friend's pick follows its city"); assert.equal(u.searchParams.get("utm_source"), "x");
  const pg = await s.get(`/pick/${N}-kim-pat?p=b`, UA); assert.equal(pg.status, 200); assert.equal(dataIn(pg.text).friend, "b");
  assert.equal((await s.get(`/pick/${N}-rae-sam`, UA)).status, 200, "a duel that is not the closest has a page too");
  assert.equal((await s.get(`/pick/${N}-rae-kim`, UA)).status, 404, "these two did not fire at each other");
  assert.ok(!/close|closest|chosen/i.test(pg.text.replace(/<(script|style)[\s\S]*?<\/\1>/g, "")), "the page does not say why this battle shows");
}));
test("no result in the title, the description, the picture's address, the share text or the first screen", () => with_([["rae", "sam", .1234], ["sam", "rae", .0567]], async s => {
  const { text } = await s.get(`/pick/${N}-rae-sam`, UA), d = dataIn(text); assert.deepEqual([d.res.a, d.res.b, d.res.win], [5.67, 12.34, "a"]);
  const shown = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ""); assert.ok(!/12\.34|5\.67|\d%|less damage\. |took less damage(?!\?)/.test(shown.replace(/Shield: \d+%/g, "")), "no result in the markup");
  for (const t of [G.pickTitle(d), G.pickDesc(d)]) assert.ok(!/%|\d\.\d|won|lost/i.test(t), t);
  assert.match(text, new RegExp(`og:image" content="https://hub\\.test/pick/${N}-rae-sam\\.png`));
  const png = await fetch(s.base + `/pick/${N}-rae-sam.png`, { headers: UA }), b = Buffer.from(await png.arrayBuffer());
  assert.equal(png.status, 200); assert.equal(png.headers.get("content-type"), "image/png"); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630]);
}));
test("the last screen: the meta line says what the number is, and a tie says so", () => {
  const js = G.pickScript(); new vm.Script(js);
  assert.ok(js.includes("Share of a tower each city lost to the other city")); assert.ok(js.includes("The shield of ")); assert.ok(js.includes("No damage to ")); assert.ok(js.includes("A tie. Both cities lost the same share"));
  assert.ok(!/Sample|picks so far/.test(js));
});
test("a stopped shot and a shot without damage are never a hit; more than four shots are counted in full", () => with_([["rae", "sam", 0, { blocked: 1 }], ["sam", "rae", .1], ["rae", "sam", 0]], async s => {
  let d = dataIn((await s.get(`/pick/${N}-rae-sam`, UA)).text); assert.equal(d.total, 3);
  assert.deepEqual(d.shots.map(o => [o.from, o.hit, o.stop]).sort(), [["a", false, false], ["a", false, true], ["b", true, false]]);
  set(s, [...Array(6)].map((_, i) => ["rae", "sam", .01 * (i + 1)]).concat([["sam", "rae", .2]]));
  d = dataIn((await s.get(`/pick/${N}-rae-sam`, UA)).text); assert.equal(d.total, 7); assert.equal(d.shots.length, 4); assert.equal(d.res.b, 21, "all seven shots count in the result");
}));
test("weapon words and facts come from the rows; a value that is not stored is left out", () => with_([["rae", "sam", .1, { w: "rocket", lot: 0, x: JSON.stringify({ fl: 22 }) }], ["sam", "rae", .1]], async s => {
  let d = dataIn((await s.get(`/pick/${N}-rae-sam`, UA)).text); assert.equal(d.teaser, false, "one side fired no rocket"); assert.equal(d.b.floors, null, "one city's value alone would hint at the result"); assert.equal(d.a.floors, null); assert.equal(d.res.win, null);
  assert.deepEqual(d.shots.map(o => o.w).sort(), ["cruise", "rocket"]);
  set(s, [["rae", "sam", .1, { w: "rocket" }], ["sam", "rae", .1, { w: "rocket" }]]); d = dataIn((await s.get(`/pick/${N}-rae-sam`, UA)).text); assert.equal(d.teaser, true);
  const x = fl => ({ lot: 0, x: JSON.stringify({ fl }) }); set(s, [["rae", "sam", .1, x(22)], ["sam", "rae", .1, x(19)]]); d = dataIn((await s.get(`/pick/${N}-rae-sam`, UA)).text); assert.equal(d.b.floors, 22); assert.equal(d.a.floors, 19);
}));

test("before 08:00 PT and before the night is settled: 404", () => with_([["rae", "sam", .1], ["sam", "rae", .2]], async s => {
  const u = `/pick/${N}-rae-sam`; s.clock.t = B.openAt(N) - 60_000; assert.equal((await s.get(u, UA)).status, 404); assert.equal((await s.get(u + ".png", UA)).status, 404);
  assert.notEqual((await s.get("/pick", UA)).loc, u);
  s.clock.t = B.openAt(N) + 60_000; assert.equal((await s.get(u, UA)).status, 200);
  assert.equal((await s.get(`/pick/${N + 1}-rae-sam`, UA)).status, 404);
}));
test("no duel at all: /pick goes to the world map and the links are gone", () => with_([["rae", "sam", .1]], async s => {
  const r = await s.get("/pick?ref=a", UA); assert.equal(r.status, 302); assert.equal(r.loc, "/world?ref=a");
  assert.ok(!(await s.get("/world", UA)).text.includes('href="/pick')); assert.ok(!(await s.get("/street/@rae", UA)).text.includes('href="/pick'));
}));
test("a city that is taken down or opted out: 404 at once, and never picked", () => with_([["rae", "sam", .1], ["sam", "rae", .11], ["pat", "kim", .3], ["kim", "pat", .1]], async s => {
  const u = `/pick/${N}-rae-sam`; assert.equal((await s.get(u, UA)).status, 200); assert.equal((await s.get(u + ".png", UA)).status, 200);
  s.db.prepare("INSERT INTO moderation VALUES (?,?,'takedown','test',?)").run("sam", s.ids.sam.id, new Date(s.clock.t).toISOString());
  assert.equal((await s.get(u, UA)).status, 404); assert.equal((await s.get(u + ".png", UA)).status, 404, "the picture that was made before is closed too");
  assert.equal((await s.get("/pick", UA)).loc, `/pick/${N}-kim-pat`);
  // a member's opt-out goes by the GitHub login they proved
  const cols = s.db.prepare("PRAGMA table_info(gh_links)").all(), row = { login: "pat-gh", profile_id: s.ids.pat.id }, use = cols.filter(c => c.name in row || (c.notnull && c.dflt_value == null) || c.pk);
  s.db.prepare(`INSERT INTO gh_links (${use.map(c => c.name)}) VALUES (${use.map(() => "?")})`).run(...use.map(c => row[c.name] ?? 77));
  assert.equal((await s.get(`/pick/${N}-kim-pat`, UA)).status, 200);
  s.h.admin.optout.takeByFile("pat-gh"); assert.equal((await s.get(`/pick/${N}-kim-pat`, UA)).status, 404); assert.equal((await s.get("/pick", UA)).loc, "/world");
}));
test("no private name leaves the hub", () => with_(null, async s => {
  const r = await s.get("/pick", UA); if (!r.loc.startsWith("/pick/")) return; const t = (await s.get(r.loc, UA)).text;
  assert.ok(!/acme-secret-vault|was-public-now-private/.test(t));
}));
test("counts are a number per day and event: no visitor, no cookie; the friend's link once per visitor", () => with_([["rae", "sam", .1], ["sam", "rae", .2]], async s => {
  const u = `/pick/${N}-rae-sam`, p = await s.get(u + "?p=a", UA); await s.get(u + "?p=a", UA); await s.get(u, UA); assert.equal(p.hd.get("set-cookie"), null);
  assert.deepEqual(s.db.prepare("SELECT * FROM pick_watch").all().map(r => [r.ev, r.n]), [["pick_link_visit", 1]]);
  assert.deepEqual(s.db.prepare("PRAGMA table_info(pick_watch)").all().map(c => c.name), ["day", "ev", "n"]);
  const path = "/v1/gate/ev"; assert.ok(G.pickScript().includes(path), "the page sends its counts");
  const send = (ev, hd = UA) => fetch(s.base + path, { method: "POST", headers: { ...hd }, body: ev });
  for (const e of ["pick_view", "pick_made", "pick_watched", "pick_share_tap"]) await send(e); await send("pick_view", { "user-agent": "Googlebot/2.1" }); await send("pick_result_for_rae");
  const o = s.h.admin.pickWatch(1)[0]; assert.deepEqual([o.pick_view, o.pick_made, o.pick_watched, o.pick_share_tap, o.pick_link_visit], [1, 1, 1, 1, 1]);
}));
test("one quiet link on /world and on a street; CALDERA_PICK=0 closes the page and hides both", () => with_([["rae", "sam", .1], ["sam", "rae", .2]], async s => {
  for (const [p, ref] of [["/world", "world"], ["/street/@rae", "street"]]) assert.equal((await s.get(p, UA)).text.split(`href="/pick?ref=${ref}"`).length, 2, p);
  process.env.CALDERA_PICK = "0";
  try { for (const p of ["/pick", `/pick/${N}-rae-sam`, `/pick/${N}-rae-sam.png`]) assert.equal((await s.get(p, UA)).status, 404, p); s.clock.t += 600_000; for (const p of ["/world", "/street/@rae"]) assert.ok(!(await s.get(p, UA)).text.includes('href="/pick'), p); }
  finally { delete process.env.CALDERA_PICK; }
}));
const ASK = "Which city took less damage? Pick one.", links = t => t.match(/<a [^>]*href="[^"]*\/pick\?ref=[^>]*>[^<]*/g) || [];
test("cal-product-pick-door-v1: one link on the home, member and /gh pages, with no name and no result, and none without a duel", () => with_([["rae", "sam", .1], ["sam", "rae", .2]], async s => {
  const at = [["/", "home"], ["/@rae/", "member"], ["/@rae/city.html", "member"], ["/gh/orla", "gh"]];
  for (const [p, ref] of at) { const r = await s.get(p, UA), l = links(r.text); assert.equal(r.status, 200, p); assert.equal(l.length, 1, p);
    assert.ok(l[0].endsWith(">" + ASK), p); assert.match(l[0], new RegExp(`href="[^"]*/pick\\?ref=${ref}"`)); assert.match(l[0], /min-height:44px/); }
  const home = (await s.get("/", UA)).text, led = home.slice(home.indexOf('<section class="ledger"')); assert.ok(led.indexOf("ledger-foot") < led.indexOf("/pick?ref=home") && led.indexOf("/pick?ref=home") < led.indexOf("</section>"), "last line of the ledger");
  const gh = (await s.get("/gh/orla", UA)).text, k = gh.indexOf("/pick?ref=gh"); assert.ok(k > gh.lastIndexOf("</main>"), "after the city and every text about it");
  const city = (await s.get("/@rae/city.html", UA)).text, c = city.indexOf("/pick?ref=member"); assert.ok(c > city.indexOf('class="c-stage"') && c < city.indexOf('<div class="c-table-wrap"'), "under the map, above the table");
  const mem = (await s.get("/@rae/", UA)).text; assert.match(mem, /querySelector\('\.cal-door'\);if\(dr\)page\.insertBefore\(dr,kids\[cut\]\)/, "under the join card, not blurred");
  assert.equal((await s.get("/pick?ref=home", UA)).loc, `/pick/${N}-rae-sam?ref=home`, "the redirect keeps the door");
  const pg = (await s.get(`/pick/${N}-rae-sam?ref=home`, UA)).text; assert.equal(dataIn(pg).url, `https://hub.test/pick/${N}-rae-sam`, "the share link has no door"); assert.doesNotMatch(pg, /ref=home/);
  set(s, [["rae", "sam", .1]]); s.clock.t += 600_000; for (const [p] of at) assert.equal(links((await s.get(p, UA)).text).length, 0, p + " with no duel");
}));
test("cal-product-pick-door-v1: an open is counted per door, only from the list, with the filter of pick_view", () => with_([["rae", "sam", .1], ["sam", "rae", .2]], async s => {
  const send = (ev, hd = UA) => fetch(s.base + "/v1/gate/ev", { method: "POST", headers: { ...hd }, body: ev });
  for (const e of ["pick_view:home", "pick_view:home", "pick_view:member", "pick_view:gh", "pick_view:world", "pick_view:street", "pick_view:", "pick_view", "pick_view:rae", "pick_view:Home", "pick_view:a:b"]) await send(e);
  await send("pick_view:home", { "user-agent": "Googlebot/2.1" }); await send("pick_view:home", { ...UA, "sec-fetch-site": "cross-site" }); await send("pick_made:home"); await send("pick_from_home");
  const o = s.h.admin.pickWatch(1)[0]; assert.deepEqual(o.from, { home: 2, member: 1, gh: 1, world: 1, street: 1, none: 5 });
  assert.equal(o.pick_view, 11); assert.equal(o.pick_made, 0); assert.ok(!s.db.prepare("SELECT ev FROM pick_watch").all().some(r => /rae|Home/.test(r.ev)), "no free text is stored");
}));
test("a tower's top breaks off only at a loss of 15% or more, as on the street; a smaller loss leaves marks", () => {
  const m = /const dm\s*=\s*(\{\s*brk:[\s\S]*?\})\s*;\s*d\.n1\s*=/.exec(G.pickScript()); assert.ok(m, "the scene sets the damage picture");
  const look = f => vm.runInNewContext(`(d=>(${m[1]}))({f:${f},fl:40})`);
  for (const f of [.018, .034, .1074, .149]) assert.equal(look(f).brk, 0, `${f}`);
  for (const f of [.15, .4]) assert.equal(look(f).brk, Math.round(f * 40), `${f}`);
  assert.equal(look(.1074).scorch.length, 3); assert.equal(look(.034).scorch.length, 1);
});

// ---- cal-product-pick-fix-v1 ----
const O = await load("oldcity.ts"), ST = await load("streetpage.ts"), SC = await load("pickscene.ts");
const row = (from, w, f, o = {}) => ({ from, w, f, hit: f > 0 && !o.stop, stop: false, ...o });
/** the data of a duel for the scene and the page, without a hub */
function duel(shots, o = {}) {
  const list = shots.map(s => ({ tw: 0, clock: "22:00", ...s })), a = P.skyline("rae", [], o.fa ?? 23), b = P.skyline("sam", [], o.fb ?? 31); P.toScale(a, b);
  const total = o.total ?? list.length, res = o.res || { win: "a", near: false, a: .27, b: .53 };
  return { key: "1-rae-sam", dateShort: "Wed Dec 30", dateLong: "Wed Dec 30, 2026", clock: true, older: false, total, teaser: false, film: P.filmLen(list.length), res, why: o.why ?? null, url: "http://x/pick/1-rae-sam", friend: o.friend ?? null, alt: false,
    a: { h: "rae", col: "#e9a820", shield: o.sa ?? null, floors: 23, b: a }, b: { h: "sam", col: "#2e86de", shield: o.sb ?? null, floors: 31, b }, shots: list };
}
/** a canvas that keeps what is drawn: fills by colour, lines with their alpha, and the colours of the glows made */
function canvas(log) {
  const g = { addColorStop: (_, c) => log.push(["stop", c]) }, st = { globalAlpha: 1 }, cv = { width: 0, height: 0, style: {}, getContext: () => ctx };
  const ctx = new Proxy(st, { set: (o, k, v) => { o[k] = v; return true; }, get: (o, k) => k === "canvas" ? cv : k in o ? o[k] : /Gradient$|Pattern$/.test(k) ? () => g
    : k === "fillRect" ? (x, y, w, h) => log.push(["rect", o.fillStyle, x, y, w, h]) : k === "stroke" ? () => log.push(["line", o.strokeStyle, o.globalAlpha])
    : /ImageData$/.test(k) ? (...a) => ({ data: new Uint8ClampedArray(4 * (a[2] || a[0]) * (a[3] || a[1])) }) : k === "measureText" ? () => ({ width: 10 }) : () => {} });
  return cv;
}
/** one picture of the scene at `t` seconds: what was drawn, and the colours of the glows made for it */
function frame(d, t, mode = "film", now = 0) {
  const log = [], made = [], S = SC.pickScene(d, (w, h) => { const c = canvas(made); c.width = w; c.height = h; return [c, c.getContext()]; }), cv = canvas(log); made.length = 0;
  S.drawScene({ c: cv.getContext(), cv, W: 500, H: 330, GY: 262, CA: 110, CB: 390, RX: 58 }, t, mode, now);
  return { S, log, made, has: c => log.some(l => l[0] === "rect" && l[1] === c), glow: c => made.some(m => m[1] === c), domes: log.filter(l => l[0] === "line" && l[1] === "#9fe8ff") };
}
/** the page's own script in a small fake page, one call of tick() for each picture */
function page(d, o = {}) {
  const els = new Map(), events = [], node = id => { const kids = new Map(), c = canvas([]); return Object.assign(c, { id, dataset: {}, hidden: false, textContent: "", innerHTML: "", className: "", offsetHeight: o.high?.[id] ?? 80, appendChild() {}, setAttribute() {},
    querySelector: q => kids.get(q) || kids.set(q, node(id + q)).get(q), getBoundingClientRect: () => ({ top: 500, bottom: 200 }) }); };
  const get = id => els.get(id) || els.set(id, node(id)).get(id), body = node("body"); let raf, ms = 0; body.dataset = {};
  const document = { documentElement: node("html"), body, title: "t", getElementById: get, createElement: () => node("new"), querySelector: q => q === "body" ? body : get(q), addEventListener() {} };
  const ctx = { document, innerWidth: 390, innerHeight: 844, addEventListener() {}, matchMedia: q => ({ matches: /reduce/.test(q) && !!o.rm, addEventListener() {} }), navigator: {}, requestAnimationFrame: f => { raf = f; }, fetch: (_, r) => { events.push(r.body); return Promise.resolve(); }, performance: { now: () => ms }, console, URLSearchParams, location: { search: o.search || "" } };
  ctx.window = ctx; ctx.PICK = d; vm.createContext(ctx); vm.runInContext(G.pickScript(), ctx);
  return { get, body, events, tick: (step = 50) => { ms += step; raf(ms); } };
}

test("1: the old buildings: the handle decides them, two cities differ, and /street and /pick use the same ones", () => {
  const names = ["rae", "sam", "pat", "kim", "jvh", "orion", "ada", "lin"], look = names.map(h => O.oldBuildings(h).map(b => b.slice(0, 3).join()).join("|"));
  names.forEach((h, i) => { const l = O.oldBuildings(h); assert.equal(l.map(b => b.slice(0, 3).join()).join("|"), look[i], "the same each time"); assert.equal(l.length, 5); for (const b of l) assert.ok(b[2] >= 6 && b[2] <= 17 && b[1] >= 38 && b[1] <= 50); });
  assert.equal(new Set(look).size, names.length);
  assert.ok(new Set(names.map(h => O.oldBuildings(h).map(b => b[0]).join())).size > 4, "the order of the styles changes"); assert.ok(new Set(names.map(h => O.oldBuildings(h).map(b => b[2]).join())).size > 4, "the heights change");
  const js = ST.streetScript(); assert.ok(js.includes(O.oldBuildings.toString())); assert.doesNotThrow(() => new vm.Script(js));
  for (const h of names) { const own = O.oldBuildings(h).sort((x, y) => y[2] - x[2]); assert.deepEqual(P.skyline(h, []).map(b => [b.st, b.fl, b.seed]), own.map(b => [b[0], b[2], b[3]])); }
});
test("1: the tallest tower has its stored floors, on one scale for both cities, and a shot still names its tower by size", () => {
  const ev = Array.from({ length: 8 }, (_, h) => ({ h, k: "c", s: "big", n: 9 }));
  for (const [fa, fb] of [[23, 31], [4, 9], [31, 62], [12, 100]]) { const a = P.skyline("rae", ev, fa), b = P.skyline("sam", [], fb); P.toScale(a, b);
    const hi = Math.max(1, fb / 31); assert.equal(a[0].fl, Math.max(2, Math.round(fa / hi))); assert.equal(b[0].fl, Math.round(fb / hi)); assert.ok(b[0].fl <= 31);
    for (const l of [a, b]) l.forEach((o, i) => assert.ok(!i || o.fl <= l[i - 1].fl, "in the order of size")); }
  const S = frame(duel([row("a", "shell", .1, { tw: 1 }), row("b", "rocket", .1, { tw: 0 })]), 10).S;
  assert.equal(S.SH[0].X.fl, P.skyline("sam", [], 31)[1].fl); assert.equal(S.SH[1].X.fl, 23);
});
test("1: the page of a real duel carries the stored floors as heights", () => with_([["rae", "sam", .1, { lot: 0, x: '{"fl":19}' }], ["sam", "rae", .2, { lot: 0, x: '{"fl":22}' }]], async s => {
  const d = dataIn((await s.get(`/pick/${N}-rae-sam`, UA)).text); assert.deepEqual([d.a.b[0].fl, d.b.b[0].fl], [22, 19]); assert.deepEqual([d.a.floors, d.b.floors], [22, 19]);
}));
test("2: a shield at 0 or with no value has no dome and no flash; above 0 the dome is stronger with the value", () => {
  const shots = [row("a", "rocket", 0), row("b", "shell", .1)], all = d => { let hit = false, dome = 0; for (let t = 0; t < d.film; t += .25) { const f = frame(d, t); hit ||= f.has("#bff2ff"); dome += f.domes.length; } return { hit, dome }; };
  assert.deepEqual(all(duel(shots, { sa: 0, sb: 0 })), { hit: false, dome: 0 }); assert.deepEqual(all(duel(shots)), { hit: false, dome: 0 });
  const one = duel(shots, { sa: 0, sb: 40 }); assert.equal(frame(one, 7).domes.length, 1); assert.ok(all(one).hit);
  const first = { ...duel(shots, { sa: 0, sb: 0 }), teaser: true }; for (let n = 0; n < 9; n += .25) { const f = frame(first, 0, "first", n); assert.ok(!f.has("#bff2ff") && !f.domes.length); }
  const lines = [5, 30, 60, 100].map(v => frame(duel(shots, { sa: v, sb: v }), 7).domes[0][2]); lines.forEach((v, i) => assert.ok(!i || v > lines[i - 1], lines.join()));
});
test("3 and 5: the friend's label and the result bars use neutral colours, the same for both cities", () => {
  const h = G.pickPage(duel([row("a", "shell", .1)]), { js: "x", hub: "http://x", friend: "b", alt: false });
  assert.match(h, /\.pick \.tag\{[^}]*background:#f4efe6;color:#0a0e18/); assert.match(h, /html\[data-theme=light\] \.pick \.tag\{background:#1b1a17;color:#f4efe6;box-shadow:0 0 0 1px #f4efe6\}/);
  assert.ok(!/\.dm\.less/.test(h)); assert.ok(!G.pickScript().includes("' less'"));
});
test("4: a shell is a round ball with no flame and no smoke; the other weapons keep theirs in their own colour", () => {
  const at = w => { const d = duel([row("a", w, .1)]), S = frame(d, 0).S; return frame(d, S.SH[0].st + S.SH[0].dur * .6); };
  const s = at("shell"); assert.ok(s.has("#FFD24A")); for (const c of ["#b9bfce", "#ffd9a0", "#7c869a", "#e8ecf4"]) assert.ok(!s.has(c), c); assert.ok(!s.glow("#ffb060"));
  for (const [w, c] of [["rocket", "#9FD8FF"], ["tactical", "#FF7A1F"], ["cruise", "#B9A6FF"]]) { const f = at(w); assert.ok(f.has(c) && f.has("#b9bfce") && f.glow("#ffb060"), w); assert.ok(!f.has("#FFD24A"), w); }
});
test("cal-product-pick-door-v1: the page sends its door from the address, once", () => {
  for (const [search, want] of [["?ref=home", "pick_view:home"], ["?p=a&ref=gh&utm_source=x", "pick_view:gh"], ["", "pick_view:"], ["?ref=" + "z".repeat(90), "pick_view:" + "z".repeat(20)]]) {
    const p = page(duel([row("a", "shell", .1), row("b", "rocket", .2)]), { search }); p.tick(); assert.deepEqual(p.events, [want]); }
});
test("6: 11 seconds for each shot, one length for the film, its text and its last event", () => {
  assert.deepEqual([1, 2, 3, 4, 9].map(P.filmLen), [27, 38, 49, 60, 60]);
  for (const n of [1, 2, 3, 4]) { const d = duel(Array.from({ length: n }, (_, i) => row(i % 2 ? "b" : "a", "rocket", .1))), S = frame(d, 0).S; assert.equal(S.FILM, d.film); assert.equal(S.SLOT, 11); assert.ok(S.SH.every((s, i) => s.st === 8 + 11 * i));
    assert.ok(G.pickDesc(d).endsWith(`then watch ${d.film} seconds`)); }
  assert.ok(!/60 seconds/.test(G.pickScript()));
  const p = page(duel([row("a", "shell", .1), row("b", "rocket", .2)], { why: "One hit each. The rocket did more damage than the shell." })); p.tick(); p.get("pa").onclick(); let t = 0;
  while (p.body.dataset.state === "film" && t < 90) { assert.ok(!p.events.includes("pick_watched")); assert.equal(p.get("why").textContent, "", "no reason before the result"); p.tick(20); t += .02; }
  assert.ok(Math.abs(t - 38) < .3, `ended at ${t}`); assert.equal(p.events.filter(e => e === "pick_watched").length, 1); assert.equal(p.get("why").textContent, "One hit each. The rocket did more damage than the shell."); assert.equal(p.get("why").hidden, false);
});
test("6: the day comes before the end of every film, and a hit that breaks a tower burns at the break", () => {
  // the first three colours of a picture are its sky: at the end of the film it is the sky of the result
  for (const n of [1, 2, 4]) { const d = duel(Array.from({ length: n }, () => row("a", "rocket", .01))), sky = (t, m) => frame(d, t, m).log.filter(l => l[0] === "stop").slice(0, 3).join();
    assert.equal(sky(d.film - .5, "film"), sky(d.film, "res")); assert.notEqual(sky(d.film - 9, "film"), sky(d.film, "res")); }
  const R = f => { const d = duel([row("a", "rocket", f)]), log = [], S = SC.pickScene(d, (w, h) => { const c = canvas(log); c.width = w; c.height = h; return [c, c.getContext()]; }), g = { c: canvas(log).getContext(), W: 500, H: 330, GY: 262, CA: 110, CB: 390, RX: 58 }; S.drawScene(g, 1, "film", 0); return { y: g.path(S.SH[0]).b.y, X: S.SH[0].X, top: g.pos("b", S.SH[0].X).top }; };
  const small = R(.01), big = R(.5); assert.equal(small.X.brk, 0); assert.ok(big.X.brk > 10); assert.ok(big.y > big.top + big.X.brk * big.X.h / big.X.fl, "at the new top, not in the air"); assert.ok(small.y < big.y);
});
test("6: the reason line is true for each kind of battle, or there is none", () => {
  const h = { a: "rae", b: "sam" }, why = (win, ...s) => P.whyOf(s, win, h), stop = { stop: true };
  assert.equal(why("a", row("a", "rocket", .5), row("b", "shell", .2)), "One hit each. The rocket did more damage than the shell.");
  assert.equal(why("b", row("a", "tactical", .1), row("b", "cruise", .2)), "One hit each. The cruise missile did more damage than the tactical missile.");
  assert.equal(why("a", row("a", "shell", .5), row("b", "shell", .2)), "One hit each. The hit on @sam did more damage.");
  assert.equal(why("a", row("a", "shell", .5), row("a", "shell", .5), row("b", "shell", .2)), "@sam took 2 hits. @rae took 1.");
  assert.equal(why("a", row("a", "cruise", .9), row("b", "shell", .1), row("b", "shell", .1)), "@sam took fewer hits, but they did more damage.");
  assert.equal(why("a", ...[1, 2, 3].flatMap(() => [row("a", "rocket", .3), row("b", "rocket", .1)])), "3 hits each. The hits on @sam did more damage.", "all six shots count, not only the four of the film");
  assert.equal(why("a", row("a", "rocket", .3), row("b", "rocket", 0, stop)), "The shield of @rae stopped every shot.");
  assert.equal(why("a", row("a", "rocket", .3), row("b", "rocket", 0, stop), row("b", "shell", 0)), "No shot at @rae did damage.");
  assert.equal(why(null, row("a", "rocket", 0, stop), row("b", "rocket", 0, stop)), "The shields stopped every shot.");
  assert.equal(why(null, row("a", "rocket", 0), row("b", "rocket", 0, stop)), "No shot did damage.");
  assert.equal(why(null, row("a", "rocket", .2), row("b", "shell", .2)), null, "a tie with hits"); assert.equal(why("a"), null);
  assert.equal(why("a", row("a", "rocket", .2), row("b", "shell", .1, stop)), null, "a stopped shot with damage");
});
test("6: the reason comes from the settled rows and is not on the page outside its data", () => with_([["rae", "sam", .5, { w: "rocket" }], ["sam", "rae", .2, { w: "shell" }]], async s => {
  const h = (await s.get(`/pick/${N}-rae-sam`, UA)).text, d = dataIn(h); assert.equal(d.why, "One hit each. The rocket did more damage than the shell."); assert.equal(d.film, 38);
  assert.ok(!h.replace(/<script>window\.PICK=.*?<\/script>/s, "").includes("One hit each")); assert.match(h, /content="A real battle from [^"]*then watch 38 seconds"/);
}));
test("8, 9 and 10: cards of one height; the last still has only Show result; a slow device says Showing stills", () => {
  const two = () => duel([row("a", "shell", .1), row("b", "rocket", .2)]), p = page(two(), { rm: true, high: { pa: 96, pb: 78 } });
  assert.deepEqual([p.get("pa").style.minHeight, p.get("pb").style.minHeight], ["96px", "96px"]);
  p.tick(); p.get("pa").onclick(); p.tick(); assert.equal(p.get("fnote").textContent, "Motion is off. Stills only"); assert.equal(p.get("skip").hidden, false); assert.equal(p.get("next").textContent, "Next shot");
  p.get("next").onclick(); p.tick(); assert.equal(p.get("skip").hidden, true); assert.equal(p.get("next").hidden, false); assert.equal(p.get("next").textContent, "Show result");
  p.get("next").onclick(); assert.equal(p.body.dataset.mode, "res"); assert.ok(p.events.includes("pick_watched"));
  const q = page(two()); q.tick(); q.get("pb").onclick(); for (let i = 0; i < 20 && q.body.dataset.state === "film"; i++) q.tick(200);
  assert.equal(q.body.dataset.state, "stills"); assert.equal(q.get("fnote").textContent, "Showing stills");
  const one = page(duel([row("a", "shell", .1)]), { rm: true }); one.tick(); one.get("pa").onclick(); one.tick(); assert.equal(one.get("skip").hidden, true);
});
test("7: the link on /world is 44 px high and directly below the map", () => with_([["rae", "sam", .1], ["sam", "rae", .2]], async s => {
  const h = (await s.get("/world", UA)).text, i = h.indexOf('href="/pick?ref=world"'); assert.ok(i > 0); assert.match(h.slice(i, i + 120), /min-height:44px/);
  const map = h.indexOf('id="stage"'), next = ['id="g-bar"', 'id="b-bar"', 'class="w-extras"'].map(q => h.indexOf(q)).filter(n => n > 0); assert.ok(map > 0 && map < i && next.every(n => n > i));
}));
