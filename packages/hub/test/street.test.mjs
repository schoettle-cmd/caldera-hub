// cal-product-street-view-v1 (cal-day-night-v1): the street view shows real events only, and nothing private leaves the server
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite"; import vm from "node:vm";
import { load } from "./agenthub.mjs";
import { streetHubAt, fillDays, B, H, N, SECRET, SHUT } from "./streethub.mjs";
const UA = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36" };
const AFTERNOON = Date.parse("2026-12-31T23:30:00Z");   // 15:30 PT, the day after battle night N
const NAMES = new RegExp([SECRET, SHUT, "secret-vault"].join("|"), "i");

/** a hub with a full day, a settled night and both kinds of private repo in its log; always closed, also when a check fails */
async function withHub(t, f, o = {}) {
  const s = await streetHubAt(t, o);
  try {
    fillDays(s);
    for (const b0 of [B.wholeAt(N - 1), B.wholeAt(N)]) for (let j = 0; j < 5; j++) s.ev("rae", j === 3 ? "pr" : j === 4 ? "release" : "commit", `rae/${SHUT}`, b0 + (2 + j) * H, 4);   // public events of a repo that is private now
    s.night(); s.clock.t = t; s.recount(); await f(s);
  } finally { await s.close(); }
}
const everything = async (s, who = ["@rae", "@sam", "@pat", "@kim", "orla"]) => {
  const out = [];
  for (const w of who) for (const v of ["", "?v=build", "?v=battle"]) { out.push([`/v1/street/${w}${v}`, (await s.get(`/v1/street/${w}${v}`)).text], [`/street/${w}${v}`, (await s.get(`/street/${w}${v}`)).text]); }
  out.push(["/v1/streets", (await s.get("/v1/streets")).text]); return out;
};
const later = s => { s.clock.t += 61_000; };   // past the one-minute cache

test("street: private repos leave the server as site numbers and counts, never by name, in each privacy mode", async () => {
  await withHub(AFTERNOON, async s => {
    assert.ok(s.db.prepare("SELECT COUNT(*) n FROM growth_events WHERE repo LIKE ?").get("%" + SECRET).n > 10, "the log holds the private names");
    for (const mode of ["show", "named", "anonymous", "hidden"]) {
      s.h.privateModes.set(s.ids.rae.id, mode); s.recount(); later(s);
      for (const [p, text] of await everything(s)) assert.doesNotMatch(text, NAMES, `${mode} ${p}`);
      for (const v of ["build", "battle"]) {
        const d = await s.api("@rae", v), priv = d.ev.filter(e => e.k === "p"); assert.equal(d.v, v); assert.ok(d.ev.some(e => e.s === "rae/app"), "public work has its name");
        if (mode === "show" || mode === "named") { assert.ok(priv.length > 3); for (const e of priv) { assert.ok(Number.isInteger(e.s) && e.s >= 1); assert.deepEqual(Object.keys(e).sort(), ["h", "k", "n", "s"]); } }
        else assert.equal(priv.length, 0, `${mode}: no private work at all`);
      }
    }
  });
});

test("street: opt-out, removal, take-down and unlisted win at once, also over the cache, and take the name out of other films", async () => {
  await withHub(AFTERNOON, async s => {
    const d = await s.api("@rae", "battle"), foes = new Set(d.shots.map(x => x.who)); assert.ok(d.shots.length > 3); assert.ok(foes.has("sam")); assert.ok(foes.has("pat"));
    const gone = async (w, why) => { const p = await s.get(`/street/${w}`); assert.equal(p.status, 404, why); assert.equal((await s.get(`/v1/street/${w}`)).status, 404, why); assert.doesNotMatch((await s.get("/v1/streets")).text, new RegExp(`"${w.replace("@", "")}"`), why); };
    assert.equal((await s.get("/street/@sam")).status, 200);
    s.db.prepare("INSERT INTO moderation VALUES (?,?,?,?,?)").run("sam", s.ids.sam.id, "takedown", "test", "2026-12-31");
    assert.equal((await s.get("/street/@sam")).status, 404); assert.equal((await s.get("/v1/street/@sam")).status, 404);
    const e = await s.api("@rae", "battle"); assert.ok(!e.shots.some(x => x.who === "sam"), "no wait for the cache"); assert.equal(e.shots.length + e.omit, d.shots.length + d.omit, "the hit is still counted");
    s.db.prepare("DELETE FROM moderation").run(); later(s); assert.equal((await s.get("/street/@sam")).status, 200);
    // the land asks to go
    assert.equal((await s.get("/street/orla")).status, 200); assert.match((await s.get("/v1/streets")).text, /orla/);
    s.h.admin.optout.takeByFile("orla"); await gone("orla", "opt-out");
  });
  await withHub(AFTERNOON, async s => { assert.equal((await s.get("/street/orla")).status, 200); s.h.admin.frontier.takeOff("orla", "asked by mail"); assert.equal((await s.get("/street/orla")).status, 404); assert.equal((await s.get("/v1/street/orla")).status, 404); });
});

test("street: a block between two members takes their hits off both films", async () => {
  await withHub(AFTERNOON, async s => {
    const a = await s.api("@rae", "battle"), n = a.shots.filter(x => x.who === "sam").length; assert.ok(n > 0);
    s.db.prepare("INSERT INTO msg_blocks VALUES (?,?,?)").run(s.ids.sam.id, s.ids.rae.id, "2026-12-31");
    const b = await s.api("@rae", "battle"), c = await s.api("@sam", "battle"); assert.ok(!b.shots.some(x => x.who === "sam")); assert.equal(b.omit, a.omit + n); assert.ok(!c?.shots.some(x => x.who === "rae"));
    s.db.prepare("DELETE FROM msg_blocks").run(); s.db.prepare("INSERT INTO agent_invite_blocks VALUES (?,?,?)").run(s.ids.rae.id, s.ids.sam.id, 1);
    assert.ok(!(await s.api("@rae", "battle")).shots.some(x => x.who === "sam"), "an agent invite block counts too");
  });
});

test("street: a public land is build only, with its label and no crew, battle or damage", async () => {
  await withHub(AFTERNOON, async s => {
    for (const v of ["", "build", "battle"]) { const d = await s.api("orla", v); assert.equal(d.v, "build"); assert.equal(d.land, true); assert.deepEqual(d.shots, []); assert.equal(d.omit, 0); assert.equal(d.links.battle, undefined); assert.ok(d.ev.length > 3); assert.ok(d.ev.every(e => e.k !== "p" && e.k !== "a")); }
    const js = (await s.get((await s.get("/street/orla")).text.match(/<script src="([^"]*\/assets\/w\/[^"]+)"/)[1].replace(/^https?:\/\/[^/]+/, ""))).text;
    assert.ok(js.includes("from public GitHub activity, not a member"));
  });
});

test("street: no hit and no result before 08:00 PT; the night before stays up until then", async () => {
  const s = await streetHubAt(AFTERNOON);
  try {
    fillDays(s); s.night();
    for (const at of [B.battleAt(N) + 60_000, B.battleAt(N) + 3 * H, B.wholeAt(N) - 60_000]) {
      s.clock.t = at; for (const w of ["@rae", "@sam", "@pat", "@kim"]) { const r = await s.get(`/v1/street/${w}?v=battle`), d = r.status === 200 ? JSON.parse(r.text) : null; assert.ok(!d || (!d.shots.length && !d.links.battle && d.v === "build"), `${w} ${new Date(at).toISOString()}`);
        assert.doesNotMatch(r.text, /"(out|floors|sh)":/); }
    }
    s.clock.t = B.wholeAt(N) + 1000; const d = await s.api("@rae", "battle"); assert.equal(d.v, "battle"); assert.ok(d.shots.length > 0, "public at 08:00");
    assert.ok(d.shots.every(x => x.h >= 12 && x.h < 24), "hits lie in the night");
    assert.equal(d.buildLabel, "Yesterday's build", "no work yet today: the button of the battle view names the film it opens"); assert.equal((await s.api("@rae", "build")).buildLabel, d.buildLabel);
    s.clock.t = B.wholeAt(N) + 2 * H; assert.equal((await s.api("@rae", "battle")).buildLabel, "Today's build");
  } finally { await s.close(); }
});

test("street: real events only: counts match the log, a quiet day is empty, no street without an event in 48 hours", async () => {
  const s = await streetHubAt(AFTERNOON, { who: ["rae", "sam", "pat", "lil"] });
  try {
    const b0 = B.wholeAt(N); s.ev("rae", "commit", "rae/app", b0 + H, 3); s.ev("rae", "commit", "rae/app", b0 + 5 * H, 4); s.ev("rae", "commit", "rae/app", AFTERNOON + H, 50); s.ev("rae", "pr", "rae/site", b0 + 2 * H); s.ev("lil", "commit", "lil/app", B.battleAt(N) + 3 * H, 2);
    s.recount(); const d = await s.api("@rae", "build");
    assert.equal(d.ev.filter(e => e.k === "c").reduce((a, e) => a + e.n, 0), 7, "work of a later hour is not shown"); assert.equal(d.ev.length, 3); assert.equal(d.live, true); assert.equal(d.hEnd, 7.5); assert.ok(d.ev.every(e => e.h <= d.hEnd));
    const q = await s.api("@lil"); assert.equal(q.v, "build"); assert.deepEqual(q.ev, []); assert.deepEqual(q.shots, []);
    assert.equal((await s.get("/v1/street/@sam")).status, 404); const r = await s.get("/street/@sam"); assert.equal(r.status, 302); assert.equal(r.loc, "/@sam/city.html");
    assert.equal((await s.get("/street/@nobody")).status, 404); assert.equal((await s.get("/street/nobody-here")).status, 404);
    assert.deepEqual(JSON.parse((await s.get("/v1/streets")).text), { m: ["rae", "lil"], l: [] });
  } finally { await s.close(); }
});

test("street: a raider or a stranger in the battle result is counted, not named", async () => {
  const { streetHub } = await load("street.ts"), db = new DatabaseSync(":memory:"), at = AFTERNOON, t0 = B.battleAt(N), listed = { rae: 1, sam: 1 };
  const shot = (a, b, h) => [a, b, "shell", .2, t0 + h * H, 1, 0, 0, { sh: 0, fi: 0 }];
  const S = streetHub({ q: x => db.prepare(x), now: () => at, dataDir: "/nonexistent", hub: "", events: () => [{ p: "rae", k: "commit", repo: "rae/app", seen: at - H, n: 1 }], battle: () => ({ t0, live: false, shots: [shot("raider:Storm Clan", "@rae", 1), shot("@ghost", "@rae", 2), shot("@sam", "@rae", 3), shot("@rae", "@sam", 4), shot("@sam", "@ghost", 5)] }),
    member: h => listed[h] ? { id: h, handle: h } : null, logins: () => [], modeOf: () => "show", land: () => null, out: () => false, memberOfLogin: () => null, team: () => false, ipOf: () => "", put: () => "", json: () => {} });
  const d = S.data("@rae", "battle"); assert.deepEqual(d.shots.map(x => [x.out, x.who]), [[false, "sam"], [true, "sam"]]); assert.equal(d.omit, 2); assert.doesNotMatch(JSON.stringify(d), /storm|ghost/i);
});

test("street: a shared link shows this city's own picture as a large card, and keeps its tags", async () => {
  await withHub(AFTERNOON, async s => {
    for (const [path, pic] of [["/street/@rae", "/@rae/card.png"], ["/street/orla", "/gh/orla/card.png"]]) {
      const p = await s.get(path), og = k => p.text.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)">`))?.[1]; assert.equal(p.status, 200);
      assert.ok(og("og:image").endsWith(pic), og("og:image")); assert.equal(og("twitter:image"), og("og:image")); assert.equal(og("twitter:card"), "summary_large_image"); assert.ok(og("og:url").endsWith(path));
      assert.equal(p.text.split('property="og:image"').length, 2, "one picture only"); assert.match(p.hd.get("x-robots-tag"), /noindex/);
      const c = await s.get(pic); assert.equal(c.status, 200); assert.match(c.hd.get("content-type"), /^image\//);
    }
    assert.match((await s.get("/street/orla")).text, /og:description" content="A city drawn from public GitHub activity\./); assert.doesNotMatch((await s.get("/street/orla")).text.match(/og:description" content="([^"]*)/)[1], /member/i);
  });
});

test("street: counts are numbers per day; bots, other sites and our own accounts are left out", async () => {
  await withHub(AFTERNOON, async s => {
    const ev = (body, hd = {}) => fetch(s.base + "/v1/gate/ev", { method: "POST", headers: { "content-type": "text/plain", ...UA, ...hd }, body }).then(r => r.status);
    assert.equal(await ev("street_view"), 204); await ev("street_view"); await ev("street_watch20", { "sec-fetch-site": "same-origin" }); await ev("street_watch60"); await ev("street_other"); await ev("street_view x");
    await ev("street_view", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }); await ev("street_view", { "sec-fetch-site": "cross-site" });
    s.db.prepare("INSERT INTO count_excluded VALUES (?,?,?)").run(s.ids.kim.id, "team", "2026-12-31"); await ev("street_view", { cookie: s.cookies.kim }); await ev("world_v1:view");
    const [r] = s.h.admin.streetWatch(2); assert.deepEqual([r.street_view, r.street_watch20, r.street_watch60, r.watch20Pct], [2, 1, 1, 50]);
    assert.deepEqual(s.db.prepare("PRAGMA table_info(street_watch)").all().map(x => x.name), ["day", "ev", "n"], "no visitor, no device"); assert.equal(s.h.admin.worldWatch(2)[0].view, 1, "the World's own count still works");
    // robots have their own number, for us only: no street page or street data shows it
    await ev("street_view", { "user-agent": UA["user-agent"].replace("145", "99") }); assert.deepEqual([s.h.admin.streetWatch(1)[0].street_view, s.h.admin.streetWatch(1)[0].robots.street_view], [2, 1]);
    for (const p of ["/street/@rae", "/v1/street/@rae", "/v1/streets"]) assert.doesNotMatch((await s.get(p)).text, /robotRule|robots"|watch_robots/);
    // the page's own clock: visible time only, one of each, nothing on our picture runs
    const js = [...(await s.get("/street/@rae")).text.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(x => x.includes("watch20")); assert.equal(js.length, 1);
    const run = (vis, search = "") => { let now = 5, tick = null; const sent = [], doc = { visibilityState: vis, addEventListener() {}, removeEventListener() {} };
      vm.runInNewContext(js[0], { window: {}, location: { search }, document: doc, performance: { now: () => now }, setInterval: f => { tick = f; return 1; }, clearInterval: () => { tick = null; }, Math, fetch: (u, o) => { sent.push(o.body); return Promise.resolve(); } });
      for (let i = 0; i < 90; i++) { now += 1000; tick?.(); } return sent; };
    assert.deepEqual(run("visible"), ["street_view", "street_watch20", "street_watch60"]); assert.deepEqual(run("hidden"), []); assert.deepEqual(run("visible", "?v=build&t=14"), []);
  });
});

test("street: the scene is its own file on this page only; ways in from the city, the GitHub page and the World", async () => {
  await withHub(AFTERNOON, async s => {
    const page = await s.get("/street/@rae"), src = page.text.match(/<script src="([^"]*\/assets\/w\/[^"]+)"/)[1]; assert.match(page.hd.get("content-security-policy"), /default-src 'none'/); assert.match(page.hd.get("x-robots-tag"), /noindex/);
    assert.equal(page.text.split("/estrace/t.js").length, 2, "the session tracer is on every public page (Mike 11-21)"); assert.match(page.hd.get("content-security-policy"), /script-src [^;]*https:\/\/mjonesone\.com/); assert.match(page.hd.get("content-security-policy"), /connect-src 'self' https:\/\/mjonesone\.com/);
    assert.match((await s.get("/street/orla")).text, /src="[^"]*\/assets\/w\//); assert.match((await s.get(src.replace(/^https?:\/\/[^/]+/, ""))).text, /Build day ends 20:00 PT/);
    const js = await s.get(src.replace(/^https?:\/\/[^/]+/, "")); assert.equal(js.status, 200); assert.match(js.hd.get("content-type"), /javascript/); assert.match(js.hd.get("cache-control"), /immutable/); assert.ok(js.text.length > 20_000); assert.ok(page.text.length < 60_000);
    assert.match(page.text, /href="\/world">World map/); assert.match(page.text, /href="\/@rae\/city\.html"/);
    const city = await s.get("/@rae/city.html"), gh = await s.get("/gh/orla"), world = await s.get("/world");
    assert.match(city.text, /\/street\/@rae"[^>]*>Watch the street view/); assert.match(gh.text, /href="\/street\/orla">Watch the street view/);
    for (const x of [city, gh, world]) { assert.ok(!x.text.includes(src)); assert.doesNotMatch(x.text, new RegExp(SECRET, "i")); }
  });
});

test("street: the World card gets the link for a member's card and for a public land's claim card, only with a street now", async () => {
  const { STREET_CARD_JS } = await load("streetpage.ts");
  const card = async href => {
    const added = [], a = { isConnected: true, getAttribute: () => href, closest: () => ({ insertAdjacentElement: (_w, p) => added.push(p) }) };
    const el = () => ({ style: {}, kids: [], appendChild(k) { this.kids.push(k); } }), cd = { hidden: false, querySelector: () => null, querySelectorAll: () => [a] };
    vm.runInNewContext(STREET_CARD_JS, { window: {}, document: { getElementById: () => cd, createElement: el }, MutationObserver: class { observe() {} }, fetch: async () => ({ json: async () => ({ m: ["rae"], l: ["orla"] }) }), Date });
    await new Promise(r => setTimeout(r, 20)); return added.map(p => p.kids[0].href);
  };
  assert.deepEqual(await card("https://h/@rae/city.html"), ["/street/@rae"]); assert.deepEqual(await card("https://h/claim/orla"), ["/street/orla"]); assert.deepEqual(await card("https://h/gh/orla"), ["/street/orla"]);
  assert.deepEqual(await card("https://h/claim/nobody"), []); assert.deepEqual(await card("https://h/@orla/city.html"), []);
});

test("a start draws /world and the street list once, before any visitor", async () => {
  const s = await streetHubAt(AFTERNOON);
  try {
    fillDays(s); s.night(); s.clock.t = AFTERNOON; const m = await s.h.warm();
    for (const k of ["cities", "growth", "battle", "world", "streets"]) assert.match(m, new RegExp(k + " \\d+"), "step " + k + " ran");
    const r = await s.get("/world"); assert.equal(r.status, 200);
  } finally { await s.close(); }
});

test("the street list reads each member's city at most once a minute, not once per member, and a changed file or mode is read again", async () => {
  const fs = (await import("node:fs")).default, real = fs.readFileSync; let reads = 0;
  await withHub(AFTERNOON, async s => {
    assert.equal((await s.get("/v1/streets")).status, 200);
    fs.readFileSync = (f, ...a) => { if (String(f).endsWith("city.html")) reads++; return real(f, ...a); };
    try {
      const streets = JSON.parse((await s.get("/v1/streets")).text).m; assert.ok(streets.length > 3);
      s.h.privateModes.set(s.ids.rae.id, "hidden"); later(s); reads = 0; await s.get("/v1/streets"); const first = reads; assert.ok(first >= 1, "a new mode is read");
      later(s); reads = 0; await s.get("/v1/streets"); assert.ok(reads <= 10, `city files read: ${reads}`);
      const f = `${s.dir}/profiles/rae/city.html`; assert.ok((await s.api("@rae", "build")).ev.some(e => e.s === "rae/app"));
      fs.writeFileSync(f, real(f, "utf8").replaceAll(/("name":"app"[^}]*?)"public":true/g, '$1"public":false')); later(s);
      assert.ok(!(await s.api("@rae", "build")).ev.some(e => e.s === "rae/app"), "a repo that turned private is out with the next file");
    } finally { fs.readFileSync = real; }
  });
});

test("street: a redirect keeps ref and utm tags of 80 characters or less, encoded, and nothing else (cal-product-crews-fix-v1)", async () => {
  await withHub(AFTERNOON, async s => {
    const t = "ref=rae&utm_source=x&utm_campaign=a%26b%0d%0ac", loc = async p => { const r = await s.get(p); assert.equal(r.status, 302, p); return r.loc; }, login = "rae-on-git"; s.db.prepare("INSERT INTO gh_accounts (gh_id, login, profile_id, handle) VALUES (991, ?, ?, 'rae')").run(login, s.ids.rae.id);
    const keep = "ref=rae&utm_source=x&utm_campaign=a%26b%0D%0Ac", junk = "&next=//evil.example&utm_evil=1&utm_medium=" + "m".repeat(81) + "&utm_content=";
    assert.equal(await loc(`/street/${login}?${t}${junk}`), `/street/@rae?${keep}`);
    assert.equal(await loc(`/street/${login}?v=battle&${t}`), `/street/@rae?v=battle&${keep}`);
    assert.equal(await loc(`/v1/street/${login}?v=build&${t}`), `/v1/street/@rae?v=build&${keep}`);
    assert.equal(await loc(`/street/${login}?v=other`), "/street/@rae");
    s.clock.t += 4 * 24 * H;   // no event in 48 hours: the city page
    assert.equal(await loc(`/street/@rae?${t}`), `/@rae/city.html?${keep}`); assert.equal(await loc("/street/@rae"), "/@rae/city.html");
  });
});
