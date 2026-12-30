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
test("a tower's top breaks off only at a loss of 15% or more, as on the street; a smaller loss leaves marks", () => {
  const m = /const dm\s*=\s*(\{\s*brk:[\s\S]*?\})\s*;\s*d\.n1\s*=/.exec(G.pickScript()); assert.ok(m, "the scene sets the damage picture");
  const look = f => vm.runInNewContext(`(d=>(${m[1]}))({f:${f},fl:40})`);
  for (const f of [.018, .034, .1074, .149]) assert.equal(look(f).brk, 0, `${f}`);
  for (const f of [.15, .4]) assert.equal(look(f).brk, Math.round(f * 40), `${f}`);
  assert.equal(look(.1074).scorch.length, 3); assert.equal(look(.034).scorch.length, 1);
});
