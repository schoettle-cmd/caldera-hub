// Agent-run battles (Studio order cal-product-agent-battles-v1, Mike 12-09): a member's own agent takes the nightly turn through
// the member API with the same rules and caps; every move is stored and shown on /a/<handle>/<date>; flag AGENT_BATTLES + allowlist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

const load = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false }); return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const B = await load("battle.ts"), BH = await load("battlehub.ts"), AG = await load("agentbattle.ts"), BC = await load("battleclient.ts");
const DAY = 86_400_000, H = 3600_000;
const SW = Math.floor(Date.parse("2026-11-25T00:00:00Z") / DAY);

test("agentNote: plain text, no links, mail, keys or phone numbers, 280 chars at most", () => {
  assert.equal(AG.agentNote("Hit <b>@bob</b> first, then guard tower 2."), "Hit @bob first, then guard tower 2.");
  const n = AG.agentNote("see https://evil.example/x and www.x.io, mail me a@b.co, key sk_live_abc123DEF456ghi789JKL, call +1 415 555 0100, site evil.com/path");
  for (const bad of ["https", "www.", "a@b.co", "sk_live", "415", "evil.com"]) assert.ok(!n.includes(bad), bad + " in " + n);
  assert.equal(AG.agentNote("x".repeat(400)).length, 280);
  assert.equal(AG.agentNote("@bob-dev has 3 towers"), "@bob-dev has 3 towers", "handles and short numbers stay");
});

/** a battle hub on an in-memory database with a fake clock, 3 members with work every hour, and agent tokens */
function hubAt(t0) {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql), clock = { t: t0 }, ticks = [], events = [];
  const ids = ["a", "b", "c"], E = [];
  for (const p of ids) for (let t = Date.parse("2026-11-20T00:00:00Z"); t < Date.parse("2026-11-28T00:00:00Z"); t += H) E.push({ id: `c:${p}${t}`, p, k: "commit", repo: p + "/app", ts: t, seen: t, n: 1, v: "" });
  const members = ids.map((id, i) => ({ id, handle: id + "x", name: id, created: Date.parse("2026-09-01T00:00:00Z"), login: id, city: { districts: [{ repos: [{ name: id + "/app", commits: 400 - i * 50, week: 3 }, { name: id + "/web", commits: 120, week: 1 }, { name: id + "/cli", commits: 60, week: 1 }] }] } }));
  const stats = Array.from({ length: 120 }, (_, k) => ({ d: SW - 100 + k, pts: 5, c: 5, pr: 0, rel: 0, st: 0, z: 0, top: 1, up: 0, ring: 0, ai: 0, nc: 0 }));
  const sim = p => ({ side: 4, lots: "4444", bank: 0, streak: p === "a" ? 20 : 3, tier: 0, idle: null, stats, snaps: new Map() });
  const tokens = { "tok-a": { owner: "a", name: "Claude Code" }, "tok-b": { owner: "b", name: "Codex" } };
  const hub = BH.battleHub({ q, hub: "https://hub.test", postal: "x", now: () => clock.t,
    growth: { sim: () => ({ sims: new Map(ids.map(p => [p, sim(p)])), events: E.filter(e => e.ts <= clock.t), ai: new Map() }), onTick: fn => ticks.push(fn) },
    members: () => members, memberOf: req => req.who || null, sameOrigin: () => true, readBody: async req => req.body || {},
    json: (r, s, b) => { r.status = s; r.body = b; }, page: (t, h) => h, emailOf: () => null, send: async () => true, emailOn: () => false,
    agent: { tokenOf: req => tokens[String(req.headers?.authorization || "").replace(/^Bearer /, "")] || null, names: o => Object.values(tokens).filter(t => t.owner === o).map(t => t.name),
      track: (req, step, detail, owner) => events.push([step, detail, owner || null]), page: v => AG.agentPageHtml(v), card: async v => Buffer.from(AG.agentCardSvg(v)) } });
  hub.store.setMeta("launch", String(SW - 20));
  const res = () => { const r = { status: 0, body: null, headers: {}, setHeader(k, v) { r.headers[k] = v; }, writeHead(s, h) { r.status = s; Object.assign(r.headers, h || {}); }, end(b) { if (b !== undefined) r.body = b; } }; return r; };
  const call = async (path, o = {}) => { const r = res(); const done = await hub.route({ method: o.method || "POST", who: o.who, body: o.body, headers: o.tok ? { authorization: "Bearer " + o.tok } : {} }, r, path, new URL("https://hub.test" + path)); return { done, ...r }; };
  return { hub, clock, ticks, call, events, db };
}

test("agent battles: flag and allowlist, assign, the agent's turn with the same rules, the public page, erase", async () => {
  delete process.env.AGENT_BATTLES;
  const { hub, clock, ticks, call, events } = hubAt(Date.parse("2026-11-26T05:00:00Z"));
  const log = console.log; console.log = () => {};
  try {
    for (const fn of ticks) await fn();
    clock.t = Date.parse("2026-11-26T18:00:00Z");   // 10:00 PST, the turn for night SW+2
    // off: no switch on the battle screen, the API refuses, the assign route refuses
    assert.equal(hub.me("a").agent, null);
    assert.equal((await call("/v1/agent/battle", { method: "GET", tok: "tok-a" })).status, 403);
    assert.equal((await call("/v1/world/battle/agent", { who: "a", body: { on: true } })).status, 403);
    assert.equal((await call("/v1/agent/battle", { method: "GET", tok: "nope" })).status, 401, "a wrong token");
    // the allowlist (admin agent-battles-allow): @ax only
    hub.agentBattles.store.allow("a", true, clock.t);
    let me = hub.me("a"); assert.ok(me.agent); assert.equal(me.agent.on, 0); assert.deepEqual(me.agent.names, ["Claude Code"]); assert.match(me.agent.howto, /CALDERA_AGENT_TOKEN/); assert.ok(!me.agent.howto.includes("tok-a"));
    assert.equal(hub.me("b").agent, null, "not on the allowlist");
    assert.equal((await call("/v1/agent/battle", { method: "GET", tok: "tok-a" })).status, 409, "not assigned yet");
    let r = await call("/v1/world/battle/agent", { who: "a", body: { on: true } }); assert.equal(r.status, 200); assert.equal(r.body.agent.on, 1);
    assert.deepEqual(events.at(-1), ["agent_battle_assign", "on:world", null]);
    // the agent reads tonight
    r = await call("/v1/agent/battle", { method: "GET", tok: "tok-a" }); assert.equal(r.status, 200);
    const st = r.body; assert.equal(st.you, "@ax"); assert.equal(st.agent, "Claude Code"); assert.equal(st.aimCap, B.WAR.manualCap); assert.equal(st.locked, false); assert.ok(st.targets.length > 0, JSON.stringify(st));
    // moves: note (filtered), orders, an aim; one bad order stops the rest and says why
    const tgt = st.targets[0].h;
    r = await call("/v1/agent/battle/move", { tok: "tok-a", body: { note: "Hit " + tgt + " hard, see https://x.io", order: "atk", aim: tgt } });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.deepEqual(r.body.done, ["note", "order", "aim"]);
    assert.equal(r.body.state.order, "atk"); assert.deepEqual(r.body.state.aims, [tgt]); assert.ok(!r.body.state.note.includes("x.io"));
    assert.equal(hub.me("a").tonight.order, "atk", "the same turn a person sees");
    r = await call("/v1/agent/battle/move", { tok: "tok-a", body: { order: "nope" } }); assert.equal(r.status, 400); assert.match(r.body.error, /atk, bal or tur/);
    r = await call("/v1/agent/battle/move", { tok: "tok-a", body: {} }); assert.equal(r.status, 400);
    r = await call("/v1/agent/battle/move", { tok: "tok-a", body: { aim: "@nobody" } }); assert.equal(r.status, 400, "same target rule as a person");
    assert.ok(events.filter(e => e[0] === "agent_battle_move").every(e => e[2] === "a"), "moves count by member (agents call from curl)");
    me = hub.me("a"); assert.equal(me.agent.moves, 3); assert.equal(me.agent.last.agent, "Claude Code"); assert.match(me.agent.page, /^\/a\/ax\/\d{4}-\d{2}-\d{2}$/);
    // the public page before the battle
    const date = st.night;
    r = await call(`/a/ax/${date}`, { method: "GET" }); assert.equal(r.status, 200);
    assert.match(r.body, /Claude Code fights for @ax tonight/); assert.match(r.body, /The battle starts at 8 PM PT/); assert.match(r.body, /Put your agent in tonight/);
    assert.match(r.body, /og:image" content="https:\/\/hub\.test\/a\/ax\/\d{4}-\d{2}-\d{2}\.png"/); assert.match(r.body, /Orders: <b>All-in attack<\/b>/); assert.ok(!r.body.includes("x.io"));
    assert.deepEqual(events.at(-1), ["agent_battle_record_view", "before", null]);
    r = await call(`/a/ax/${date}`, { method: "GET", who: "b" }); assert.ok(!r.body.includes("Put your agent in tonight"), "signed in: no join call");
    r = await call(`/a/ax/${date}.png`, { method: "GET" }); assert.equal(r.status, 200); assert.equal(r.headers["content-type"], "image/png"); assert.match(String(r.body), /AGENT BATTLE/);
    r = await call("/a/ax", { method: "GET" }); assert.equal(r.status, 302); assert.equal(r.headers.location, `/a/ax/${date}`);
    assert.equal((await call(`/a/bx/${date}`, { method: "GET" })).status, 404, "no agent moves: no page");
    assert.equal((await call(`/a/nobody/${date}`, { method: "GET" })).status, 404);
    r = await call("/a/share", {}); assert.equal(r.status, 204); assert.deepEqual(events.at(-1), ["agent_battle_record_share", "", null]);
    // the lock: the agent is refused like a person
    clock.t = B.lockAt(SW + 2);
    r = await call("/v1/agent/battle/move", { tok: "tok-a", body: { order: "bal" } }); assert.equal(r.status, 409); assert.equal(r.body.error, "locked");
    // the night runs; the page shows the result and the record
    clock.t = B.battleAt(SW + 2) + 60_000; for (const fn of ticks) await fn();
    assert.ok(hub.store.hasNight(SW + 2));
    r = await call(`/a/ax/${date}`, { method: "GET" }); assert.equal(r.status, 200); assert.match(r.body, /Agent record: \d+-\d+/); assert.match(r.body, /Watch the replay/); assert.match(r.body, /Hits landed/);
    assert.ok(hub.agentBattles.counts().moves >= 3);
    // switching off stops the API; erase drops every row
    r = await call("/v1/world/battle/agent", { who: "a", body: { on: false } }); assert.equal(r.body.agent.on, 0);
    hub.erase("a"); assert.equal(hub.agentBattles.store.nights("a").length, 0); assert.equal(hub.agentBattles.store.allowed("a"), false);
    // AGENT_BATTLES=1 opens it to everyone
    process.env.AGENT_BATTLES = "1"; assert.ok(hub.me("b").agent);
    // flag on: a member not on the allowlist starts a battle (cal-product-battles-open-v1)
    assert.equal(hub.agentBattles.store.allowed("b"), false);
    clock.t = B.battleAt(SW + 2) + 12 * 3600_000; for (const fn of ticks) await fn();
    r = await call("/v1/world/battle/agent", { who: "b", body: { on: true } }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.agent.on, 1);
    r = await call("/v1/agent/battle", { method: "GET", tok: "tok-b" }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.agent, "Codex");
    r = await call("/v1/agent/battle/move", { tok: "tok-b", body: { order: "tur" } }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.state.order, "tur");
  } finally { console.log = log; delete process.env.AGENT_BATTLES; }
});

test("agent page and card: escaped text, the result words, no join call for members", () => {
  const v = { state: "after", handle: "ax", date: "2026-12-10", dateLong: "Thursday, December 10, 2026", agent: "Claude <Code>", note: "Hit \"@bx\" <script>", moves: [{ at: Date.parse("2026-12-11T02:12:00Z"), kind: "aim", detail: "@bx" }, { at: Date.parse("2026-12-11T02:13:00Z"), kind: "place", detail: "-1" }],
    result: { res: "WON", dealt: 6300, took: 2180, hitsOut: 7, shotsOut: 9 }, record: { w: 3, l: 1 }, replay: "/world?view=battle&replay=1&night=2026-12-10&city=ax", url: "https://hub.test/a/ax/2026-12-10", card: "https://hub.test/a/ax/2026-12-10.png", signedIn: true, battleAt: 0 };
  const html = AG.agentPageHtml(v);
  assert.ok(!html.includes("<script>\""), "the note is escaped"); assert.ok(!html.includes("Claude <Code>"));
  assert.match(html, /won the night for @ax/); assert.match(html, /Agent record: 3-1/); assert.match(html, /\$6,300/); assert.match(html, /18:12 PT/);
  assert.match(html, /Aimed at <a href="\/@bx\/">@bx<\/a>/); assert.match(html, /Shield: <b>cover all towers<\/b>/); assert.ok(!html.includes("Put your agent in tonight"));
  const svg = AG.agentCardSvg(v); assert.match(svg, /WON THE NIGHT/); assert.match(svg, />DEC 10</); assert.match(svg, /AIM @BX/); assert.match(svg, /3-1/); assert.ok(!svg.includes("<Code>"));
  assert.match(AG.agentCardSvg({ ...v, state: "before", result: null }), /FIGHTS TONIGHT 20:00 PT/);
});

test("battle client: the agent step renders only with me.agent", () => {
  assert.match(BC.BATTLE_CLIENT_JS, /data-ab-sw/); assert.match(BC.BATTLE_CLIENT_JS, /\/v1\/world\/battle\/agent/); assert.match(BC.BATTLE_CSS, /\.ab-step\{/);
});

test("agent switch place (cal-product-agent-switch-place-v1): one shared state from both pages, seen once per member, page and day, counts by place, erase", async () => {
  process.env.AGENT_BATTLES = "1";
  const { hub, clock, call, events } = hubAt(Date.parse("2026-11-26T18:00:00Z"));
  try {
    // on from settings, off from world, on again from world: one state
    let r = await call("/v1/world/battle/agent", { who: "a", body: { on: true, place: "settings" } }); assert.equal(r.status, 200); assert.equal(r.body.agent.on, 1);
    assert.deepEqual(events.at(-1), ["agent_battle_assign", "on:settings", null]);
    assert.equal(hub.me("a").agent.on, 1, "the world screen sees the settings switch");
    r = await call("/v1/world/battle/agent", { who: "a", body: { on: false, place: "world" } }); assert.equal(r.body.agent.on, 0);
    assert.deepEqual(events.at(-1), ["agent_battle_assign", "off:world", null]);
    r = await call("/v1/world/battle/agent", { who: "a", body: { on: true, place: "bogus" } }); assert.equal(r.body.agent.on, 1);
    assert.deepEqual(events.at(-1), ["agent_battle_assign", "on:world", null], "unknown place counts as world");
    await call("/v1/world/battle/agent", { who: "b", body: { on: true, place: "settings" } });
    // signed out: refused
    assert.equal((await call("/v1/world/battle/agent", { body: { on: true } })).status, 401);
    assert.equal((await call("/v1/world/battle/agent/seen", { body: { place: "world" } })).status, 401);
    // seen: once per member, page and day
    const seen = () => events.filter(e => e[0] === "agent_battle_switch_seen");
    r = await call("/v1/world/battle/agent/seen", { who: "a", body: { place: "world" } }); assert.equal(r.status, 200); assert.equal(r.body.first, true);
    r = await call("/v1/world/battle/agent/seen", { who: "a", body: { place: "world" } }); assert.equal(r.body.first, false);
    await call("/v1/world/battle/agent/seen", { who: "a", body: { place: "settings" } });
    await call("/v1/world/battle/agent/seen", { who: "b", body: { place: "settings" } });
    assert.deepEqual(seen().map(e => e[1]), ["world", "settings", "settings"]);
    clock.t += 86_400_000;
    await call("/v1/world/battle/agent/seen", { who: "a", body: { place: "world" } });
    assert.equal(seen().length, 4, "a new day counts again");
    assert.deepEqual(hub.agentBattles.store.placeCounts(), { settings: { seen: 2, on: 1 }, world: { seen: 1, on: 1 } });
    // flag off and not allowed: seen is refused too
    delete process.env.AGENT_BATTLES;
    assert.equal((await call("/v1/world/battle/agent/seen", { who: "c", body: { place: "world" } })).status, 403);
    hub.erase("a");
    assert.deepEqual(hub.agentBattles.store.placeCounts(), { settings: { seen: 1, on: 1 }, world: { seen: 0, on: 0 } });
  } finally { delete process.env.AGENT_BATTLES; }
});
