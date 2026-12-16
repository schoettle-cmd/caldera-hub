// Shared harness for the agent battle tests: a battle hub on an in-memory database with a fake clock.
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

export const load = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false }); return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
export const B = await load("battle.ts"), BH = await load("battlehub.ts"), AG = await load("agentbattle.ts"), BC = await load("battleclient.ts");
export const DAY = 86_400_000, H = 3600_000;
export const SW = Math.floor(Date.parse("2026-11-25T00:00:00Z") / DAY);

/** a battle hub on an in-memory database with a fake clock, 3 members with work every hour, and agent tokens */
export function hubAt(t0, agent = {}) {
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
      track: (req, step, detail, owner) => events.push([step, detail, owner || null]), page: v => AG.agentPageHtml(v), card: async v => Buffer.from(AG.agentCardSvg(v)), ...agent } });
  hub.store.setMeta("launch", String(SW - 20));
  const res = () => { const r = { status: 0, body: null, headers: {}, setHeader(k, v) { r.headers[k] = v; }, writeHead(s, h) { r.status = s; Object.assign(r.headers, h || {}); }, end(b) { if (b !== undefined) r.body = b; } }; return r; };
  const call = async (path, o = {}) => { const r = res(); const done = await hub.route({ method: o.method || "POST", who: o.who, body: o.body, headers: o.tok ? { authorization: "Bearer " + o.tok, ...o.headers } : { ...o.headers } }, r, path.split("?")[0], new URL("https://hub.test" + path)); return { done, ...r }; };
  return { hub, clock, ticks, call, events, db };
}
