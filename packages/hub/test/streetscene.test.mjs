// cal-product-street-fix-v1: the scene of the street view, run without a browser. Every number, day and time on screen is checked against the events.
import { test } from "node:test";
import assert from "node:assert/strict"; import vm from "node:vm";
import { load } from "./agenthub.mjs";
import { streetHubAt, fillDays, B, H, N } from "./streethub.mjs";
const PAGE = await load("streetpage.ts"), JS = PAGE.streetScript();

/** runs the scene on a page with no pixels: small canvases keep a grid of the last colour, every draw call is kept in `log` */
function film(d, size = [1346, 800]) {
  const made = [], ids = new Map(), log = [];
  const canvas = () => {
    const cv = { width: 1, height: 1, grid: new Map(), rects: [], clientWidth: size[0], clientHeight: size[1], getContext: () => ctx }, st = {};
    const put = (x, y, w, h, col) => { cv.rects.push({ x, y, w, h, col }); if (cv.width > 200) return; for (let i = Math.round(x); i < Math.round(x + w); i++) for (let j = Math.round(y); j < Math.round(y + h); j++) col ? cv.grid.set(i + "," + j, col) : cv.grid.delete(i + "," + j); };
    const grad = { addColorStop() {} };
    const ctx = new Proxy(st, { set: (o, k, v) => { o[k] = v; return true; }, get: (o, k) => {
      if (k === "canvas") return cv; if (k in o) return o[k];
      if (k === "fillRect") return (x, y, w, h) => { if (cv.live) log.push(["rect", o.fillStyle, x, y, w, h]); else put(x, y, w, h, o.fillStyle); };
      if (k === "clearRect") return (x, y, w, h) => { if (!cv.live) put(x, y, w, h, null); };
      if (k === "setTransform") return (...a) => { if (cv.live) log.push(["tf", ...a]); };
      if (k === "drawImage") return (img, ...a) => { log.push(["img", img, ...a]); };
      if (/^create.*Gradient$|^createPattern$/.test(k)) return () => grad;
      if (k === "getImageData" || k === "createImageData") return (...a) => ({ data: new Uint8ClampedArray(4 * (a[2] || a[0]) * (a[3] || a[1])) });
      if (k === "measureText") return () => ({ width: 10 });
      return () => {};
    } });
    return cv;
  };
  const el = id => {
    const c = canvas(), kids = [];
    return Object.assign(c, { id, live: id === "c", kids, style: {}, dataset: {}, hidden: false, textContent: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, addEventListener() {}, appendChild: k => kids.push(k), getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }), set innerHTML(_v) { kids.length = 0; } });
  };
  const get = id => ids.get(id) || (ids.set(id, el(id)), ids.get(id));
  const document = { getElementById: get, createElement: k => { const e = el(k); if (k === "canvas") made.push(e); return e; }, addEventListener() {}, body: el("body"), documentElement: el("html"), hidden: false };
  const w = { STREET: d, document, location: { search: "?freeze=1&lite=0", assign() {} }, navigator: { deviceMemory: 8, hardwareConcurrency: 8 }, URLSearchParams, matchMedia: () => ({ matches: false, addEventListener() {} }), performance, requestAnimationFrame() {}, addEventListener() {}, setTimeout: () => 0, innerWidth: size[0], innerHeight: size[1], devicePixelRatio: 1 };
  w.window = w; vm.runInNewContext(JS, w);
  const text = id => get(id).textContent;
  return { made, text, seek: t => { log.length = 0; w.seek(t); return log.slice(); }, paper: t => { w.seek(t); return get("ppL").kids.map(k => k.textContent); },
    /** every caption of the film with the clock it first shows at */
    captions: (from, to) => { const out = new Map(); for (let t = from; t < to; t += .05) { w.seek(t); const c = text("cap0"); if (c && !out.has(c)) out.set(c, text("tm")); } return out; } };
}
const ev = (k, s, h, n, x) => ({ k, s, h, n, ...(x ? { x } : {}) });
const shot = (out, who, h, f, o = {}) => ({ out, who, w: "rocket", f, h, sh: 0, lot: 0, ...(out ? { floors: 33 } : {}), ...o });
const data = (v, evs, shots = [], o = {}) => ({ v, handle: "rae", land: false, live: false, hEnd: 12, d: ["Wed Dec 30", "Thu Dec 31"], ev: evs, shots, omit: 0, links: { build: "/street/@rae?v=build", battle: "/street/@rae?v=battle" }, buildLabel: "Today's build", battleLabel: "Last night's battle", ...o });
const DAY = [ev("c", "rae/alpha", .5, 40), ev("c", "rae/beta", 1, 30), ev("c", "rae/gamma", 2, 9), ev("r", "rae/gamma", .7, 3), ev("r", "rae/beta", 3, 2), ev("r", "rae/gamma", 6, 4), ev("r", "rae/beta", 9, 1)];

test("street scene: merges in captions and in the evening paper are the sum of the events, not of the rows", () => {
  const f = film(data("build", DAY)), caps = [...f.captions(0, 31).keys()];
  const merged = caps.filter(c => /merged into/.test(c)); assert.equal(merged.length, 4, caps.join("\n"));
  assert.equal(merged[0], "08:42 · 3 pull requests merged into rae/gamma"); assert.match(merged[1], /· 2 pull requests merged into rae\/beta$/);
  assert.match(f.paper(33).join("\n"), /^10 pull requests merged\.$/m);
});

test("street scene: only a repo's first merge is a new building", () => {
  const f = film(data("build", [ev("r", "rae/solo", 1, 1), ev("r", "rae/solo", 6, 1)])), c = [...f.captions(0, 31).keys()].filter(x => /merged/.test(x));
  assert.deepEqual(c, ["09:00 · Pull request merged into rae/solo · a new building", "14:00 · Pull request merged into rae/solo"]);
});

test("street scene: agent events, closed issues, releases and test runs show their full count", () => {
  const f = film(data("build", [ev("a", "rae/solo", 1, 6), ev("x", "rae/solo", 3, 3, "issue"), ev("x", "rae/solo", 5, 2, "rel"), ev("x", "rae/solo", 7, 4, "ci_green"), ev("x", "rae/solo", 9, 2, "ci_red"), ev("x", "rae/solo", 11, 1, "issue")]));
  assert.deepEqual([...f.captions(0, 31).keys()].map(c => c.slice(8)), ["6 agent events", "3 issues closed in rae/solo", "2 new releases in rae/solo", "CI passed 4 times in rae/solo", "CI failed 2 times in rae/solo", "Issue closed in rae/solo"]);
});

test("street scene: the evening paper leads with the repo that did the most, merges before pushes", () => {
  const lead = evs => film(data("build", evs)).paper(33);
  assert.match(lead(DAY)[0], /^gamma gained \d+ floors? from 9 public commits\.$/);
  assert.match(lead([ev("c", "rae/alpha", .5, 40), ev("c", "rae/beta", 1, 30), ev("c", "rae/gamma", 2, 9)])[0], /^alpha gained \d+ floors from 40 /);
  const only = lead([ev("c", "rae/alpha", .5, 40), ev("r", "rae/zeta", 3, 2), ev("r", "rae/alpha", 4, 1)]); assert.equal(only[0], "3 pull requests merged, 2 of them into rae/zeta."); assert.match(only[1], /^alpha gained /);
  assert.equal(lead([ev("r", "rae/zeta", 3, 2)])[0], "2 pull requests merged into rae/zeta.");
  assert.equal(lead([ev("r", "rae/zeta", 3, 1)])[0], "1 pull request merged into rae/zeta: one new building.");
});

test("street scene: the clock of a build film stops at 20:00", () => {
  const f = film(data("build", DAY)); for (let t = 0; t < 36; t += .1) { f.seek(t); assert.ok(f.text("tm") <= "20:00", `${f.text("tm")} at ${t.toFixed(1)}`); } f.seek(35.9); assert.equal(f.text("tm"), "20:00");
});

test("street scene: through the chase the clock and the caption show the same time, at any hour of the night", () => {
  for (const h of [12, 12.02, 14, 18.5, 20]) {
    const f = film(data("battle", DAY, [shot(true, "sam", h, .034), shot(false, "pat", Math.min(20, h + .3), .01)])); let seen = 0, last = -1;
    for (let t = 46.5; t < 55.5; t += .1) { f.seek(t); const m = /^(\d\d:\d\d) · .*@sam/.exec(f.text("cap0")); if (m) { seen++; assert.equal(f.text("tm"), m[1], `h ${h}, film second ${t.toFixed(1)}`); } }
    assert.ok(seen > 40, `${seen} frames with the caption`);
    for (let t = 31; t < 72; t += .1) { f.seek(t); const [a, b] = f.text("tm").split(":").map(Number), m = ((a + 16) % 24 || (t > 60 ? 24 : 0)) * 60 + b; assert.ok(m >= last, `the clock never runs back (h ${h}, ${t.toFixed(1)})`); last = m; }
  }
});

test("street scene: at night nothing shows through a sign, and no tree stands in front of one", () => {
  const f = film(data("battle", DAY.concat(ev("r", "rae/cubby-arcade", 1.5, 1)), [shot(true, "sam", 14, .05)]));
  const back = c => c.rects.find(r => r.col === "#14202b" && r.h === 7 && r.w > 10), day = f.made.filter(back); assert.equal(day.length, 3);
  const at = new Map();
  for (let t = 0; t < 72; t += .5) for (const [k, img, ...a] of f.seek(t)) if (k === "img" && img && day.includes(img)) at.set(img, a.length === 2 ? a[0] : a[4]);
  assert.equal(at.size, 3, "each sign is on the street");
  for (const c of day) {
    const s = back(c), i = f.made.indexOf(c), [lit, few] = [f.made[i + 1], f.made[i + 2]];
    for (const [name, l] of [["lit", lit], ["few", few]]) { assert.ok(l.rects.length > 0); for (let x = s.x; x < s.x + s.w; x++) for (let y = s.y; y < s.y + s.h; y++) { const v = l.grid.get(x + "," + y); assert.ok(!v || v === "#ffe9b0", `${name}: a window (${v}) in the sign`); } }
  }
  let trees = 0;
  for (let t = 0; t < 72; t += .5) for (const [k, img, x, y] of f.seek(t)) if (k === "img" && img && img.width === 16 && img.height === 20 && y === -13) { trees++; for (const [c, bx] of at) { const s = back(c); assert.ok(x + 16 <= bx + s.x || x >= bx + s.x + s.w, `tree at ${x} on the sign at ${bx + s.x}`); } }
  assert.ok(trees > 100);
});

test("street scene: the tower top breaks off only for a loss of 15% or more; a smaller hit leaves the small fire", () => {
  const look = share => {
    const f = film(data("battle", DAY, [shot(true, "sam", 14, share)])), log = f.seek(54.5), tower = f.made.filter(c => c.height === 33 * 8 + 5 && c.width === 68); assert.ok(tower.length >= 1);
    const parts = log.filter(([k, img, ...a]) => k === "img" && img === tower[0] && a.length > 2).length, whole = log.filter(([k, img, ...a]) => k === "img" && img === tower[0] && a.length === 2).length;
    return { parts, whole, fire: log.filter(([k, col, , , w]) => k === "rect" && col === "rgba(12,10,14,.6)" && w === 9).length };
  };
  for (const s of [.034, .149]) assert.deepEqual(look(s), { parts: 0, whole: 1, fire: 1 }, `${s}`);
  for (const s of [.15, .4]) assert.deepEqual(look(s), { parts: 2, whole: 0, fire: 0 }, `${s}`);
});

test("street scene: the crew's count calls a shell a shot, as the paper does", () => {
  const view = { h: 0, k: "Plan", l: "Line", w: "Watch.", st: "battle", rows: ["a", "b", "c"], lead: 0, count: true };
  const run = w => { const f = film(data("battle", DAY, [shot(true, "sam", 14, .05), shot(false, "pat", 13, .01, { w })], { crew: { off: false, views: [view] } })); f.seek(64); return f.text("plW"); };
  assert.match(run("shell"), /1 launch away\. 1 shot in\./); assert.match(run("rocket"), /1 rocket in\./);
});

const NIGHT = [{ h: 0, st: "plan", k: "Night of Dec 30 · plan locked 19:45 PT", l: "The general answers @a-b-c.", w: "Why.", q: "Dec 30: does the answer reach @a-b-c?", lead: 0, rows: ["", "plans", "tracks @a-b-c"] }, { h: 12, st: "battle", k: "Night of Dec 30 · battle runs", l: "Battle.", w: "Result at 08:00 PT.", q: "Dec 30: does the answer reach @a-b-c?", lead: 1, rows: ["rests until 08:00 PT", "on watch", "waits"] }, { h: 24, st: "result", k: "Night of Dec 30 · result 08:00 PT", l: "1 launch landed in 1 city.", w: "Here.", q: "Dec 30: 1 launch landed in 1 city.", lead: 0, rows: ["opens", "on watch", "looks"] }];
const night = (evs = DAY, views = NIGHT, v = "battle", size = undefined) => film(data(v, evs, [shot(true, "sam", 14, .05), shot(false, "pat", 13, .01)], { crew: { views } }), size);
/** the screen height of the general (its belt) or the mayor (the hard hat), from the draw log */
const stands = (log, r) => { let y = null; for (const [i, e] of log.entries()) if (e[0] === "rect" && r.every((n, j) => e[2 + j] === n)) for (let j = i; j >= 0; j--) if (log[j][0] === "tf") { y = log[j][6]; break; } return y; }, BELT = [-3, -6, 7, 1], HAT = [-4, -12, 9, 1];

test("fix S2: the general leads until 08:00 PT on the film clock, then the result is there and the clock holds", () => {
  const f = night(); let result = 0;
  for (let t = 36; t < 72; t += .1) { f.seek(t); const am = f.text("tm") === "08:00"; assert.match(f.text("crewT1"), am ? /^Mayor/ : /^General/, `${f.text("tm")} at ${t.toFixed(1)}`); assert.equal(f.text("plL"), am ? NIGHT[2].l : NIGHT[1].l); if (am) result++; }
  assert.ok(result > 50, `${result} frames at 08:00`); f.seek(71.9); assert.equal(f.text("tm"), "08:00");
});
test("fix S3: at night the general stands on a roof, also in a city with no public repo that day", () => {
  for (const [evs, size] of [...[[1346, 900], [669, 951], [466, 678], [390, 844]].map(z => [[ev("p", 3, 1, 5)], z]), [DAY, [1346, 900]]]) {
    const f = night(evs, NIGHT, "battle", size); let up = 0, all = 0; for (const t of [36, 40, 44, 48, 52, 56, 60, 64]) { const log = f.seek(t), g = stands(log, BELT), m = stands(log, HAT); if (g === null || m === null) continue; all++; if (g < m - 20) up++; }
    assert.ok(all > 0 && up === all, `${evs.length} events, ${size}: on a roof in ${up} of ${all}`);
  }
});
test("fix M2: the closed phone line is the question that the server chose, whole; with none, the headline", () => {
  const f = night(); f.seek(20); assert.equal(f.text("crewT2").replace(/\u2060/g, ""), NIGHT[0].q); f.seek(70); assert.equal(f.text("crewT2"), NIGHT[2].q);
  const g = film(data("build", DAY, [], { crew: { off: 1, views: [{ h: 0, st: "off", k: "Battles are off", l: "Battles are off for this city.", w: "No rival.", lead: 0, rows: ["", "off duty", "maps"] }] } })); g.seek(5); assert.equal(g.text("crewT2"), "Battles are off for this city.");
});
test("fix N3: the lead label says of what: the day, the night or the search", () => {
  const f = night(); f.seek(20); assert.equal(f.text("crewT1"), "Mayor leads the day"); f.seek(50); assert.equal(f.text("crewT1"), "General leads the night");
  const g = night(DAY, [{ ...NIGHT[0], lead: 2 }]); g.seek(5); assert.equal(g.text("crewT1"), "Scout leads the search");
});
test("fix N5: PT stays with its time and a handle has no break at its hyphens", () => {
  const f = night(); f.seek(20); assert.equal(f.text("plK"), "Night of Dec 30 · plan locked 19:45\u00a0PT"); assert.equal(f.text("plL"), "The general answers @a-\u2060b-\u2060c."); assert.equal(f.text("cr2"), "tracks @a-\u2060b-\u2060c"); f.seek(50); assert.equal(f.text("cr0"), "rests until 08:00\u00a0PT");
});
const phoneCss = () => { const src = PAGE.streetPage(data("build", DAY, [], { crew: { views: NIGHT } }), { js: "/x.js", city: "/@rae", hub: "https://h" }), css = src.slice(0, src.indexOf("</style>")); return { css, none: [...css.matchAll(/([^{}]*)\{display:none(?:!important)?\}/g)].flatMap(m => m[1].split(",").map(x => x.trim())) }; };
test("fix S4: the open phone panel hides the paper", () => { assert.ok(phoneCss().none.includes("body.crewo #paper")); });
test("fix N1: the open phone panel shows its title on a low screen too", () => { assert.match(phoneCss().css, /#crew\.open #crewH\{display:block\}/); });
test("fix N2: the open phone panel has one headline", () => { assert.ok(phoneCss().none.includes("#crew.open #crewT2")); });

test("street page: a public land keeps its label on low screens", () => {
  const src = PAGE.streetPage(data("build", DAY, [], { land: true, handle: "orla" }), { js: "/x.js", city: "/gh/orla", hub: "https://h" });
  const css = src.slice(0, src.indexOf("</style>")), low = css.slice(css.indexOf("(max-height:700px)")); assert.match(css, /#crew\.land h2/);
  for (const [, sel] of css.matchAll(/([^{}]*)\{display:none(?:!important)?\}/g)) assert.ok(!/#crew h2\s*$/.test(sel), "no rule hides every title: " + sel.trim());
  assert.match(low, /#crew:not\(\.land\) h2\{display:none\}/);
});

test("street: the button names the day of the build it opens", async () => {
  for (const [iso, want, opens] of [["2026-12-31T16:10:00Z", "Yesterday's build", "Wed Dec 30"], ["2026-12-31T23:30:00Z", "Today's build", "Thu Dec 31"], ["2026-12-31T09:30:00Z", "Yesterday's build", "Wed Dec 30"]]) {
    const t = Date.parse(iso), s = await streetHubAt(t);
    try {
      const from = B.wholeAt(N - 1); for (let j = 0; j < 4; j++) s.ev("rae", "commit", "rae/app", from + (1 + j) * H, 2);
      if (want === "Today's build") s.ev("rae", "commit", "rae/app", B.wholeAt(N) + 2 * H, 2);
      s.night(); s.clock.t = t; s.recount();
      for (const v of ["", "build", "battle"]) assert.equal((await s.api("@rae", v)).buildLabel, want, `${iso} ${v}`);
      assert.equal((await s.api("@rae", "build")).d[0], opens, iso);
    } finally { await s.close(); }
  }
  // before 08:00 a city that did nothing yesterday shows the build of the day before: that is not "yesterday"
  const t = Date.parse("2026-12-31T09:30:00Z"), s = await streetHubAt(t);
  try { for (let j = 0; j < 4; j++) s.ev("rae", "commit", "rae/app", B.wholeAt(N - 2) + (6 + j) * H, 2); s.clock.t = t; s.recount(); const d = await s.api("@rae", "build"); assert.equal(d.d[0], "Tue Dec 29"); assert.equal(d.buildLabel, "Build of Dec 29"); }
  finally { await s.close(); }
});

test("street: on the World card the link stands directly under the city's name", async () => {
  const card = async heading => {
    const put = [], name = { insertAdjacentElement: (w, p) => put.push(["name", w, p.kids[0].href]) }, a = { isConnected: true, getAttribute: () => "https://h/@rae/city.html", closest: () => ({ insertAdjacentElement: w => put.push(["button", w]) }) };
    const el = () => ({ style: {}, kids: [], appendChild(k) { this.kids.push(k); } }), cd = { hidden: false, querySelector: q => heading && q.split(",").includes(heading) ? name : null, querySelectorAll: () => [a] };
    vm.runInNewContext(PAGE.STREET_CARD_JS, { window: {}, document: { getElementById: () => cd, createElement: el }, MutationObserver: class { observe() {} }, fetch: async () => ({ json: async () => ({ m: ["rae"], l: [] }) }), Date });
    await new Promise(r => setTimeout(r, 20)); return put;
  };
  assert.deepEqual(await card("h3"), [["name", "afterend", "/street/@rae"]]); assert.deepEqual(await card("h2.uc-n"), [["name", "afterend", "/street/@rae"]]);
  assert.deepEqual(await card(null), [["button", "beforebegin"]], "a card with no name keeps the old place");
});

test("street scene: a night with nothing incoming says no shots came in, not no rockets (cal-product-crews-fix-v1)", () => {
  const p = film(data("battle", DAY, [shot(true, "sam", 14, .05)])).paper(68).join("\n"); assert.match(p, /No shots came in\./); assert.doesNotMatch(p, /rocket[s]? came in/);
});
