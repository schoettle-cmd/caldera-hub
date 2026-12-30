// One hub on a fake clock for the street view: members with public and private work, a settled battle night, and a public land.
// Used by street.test.mjs; run by hand (node test/streethub.mjs <port> <iso time>) it serves the same invented cities for a look in a browser.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";
import { load } from "./agenthub.mjs";
import { cityData, publicCity, renderCity } from "../../../../caldera/packages/plugin/test/city.build.mjs";
export const B = await load("battle.ts"), H = 3600_000, N = B.lastNight(Date.parse("2026-12-31T05:00:00Z"));   // the battle of Dec 30, 20:00 PT
export const SECRET = "acme-secret-vault", SHUT = "was-public-now-private";
const J = o => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });

/** t: the hub's time. Everything in the hub reads this clock until close(). */
export async function streetHubAt(t, { who = ["rae", "sam", "pat", "kim"], port = 0 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "caldera-street-")), clock = { t: B.battleAt(N) - 6 * H }, ids = {}, RealDate = Date, log = console.log;
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(clock.t); } static now() { return clock.t; } };
  const gh = async url => { const p = new URL(String(url)).pathname, m = /^\/(?:users|orgs)\/([^/]+)(\/repos)?$/.exec(p); if (!m) return J([]); const lc = m[1].toLowerCase();
    return J(m[2] ? [{ name: "alpha", full_name: lc + "/alpha", language: "Go", size: 900, fork: false, private: false, archived: false, pushed_at: new RealDate(clock.t).toISOString(), created_at: "2020-01-01T00:00:00Z", html_url: `https://github.com/${lc}/alpha` }] : { id: 700 + lc.length, login: lc, type: "User", name: "Real Name", public_repos: 1, followers: 9000, created_at: "2019-01-01T00:00:00Z" }); };
  let h; const close = async () => { globalThis.Date = RealDate; console.log = log; if (h) await new Promise(r => { h.server.closeAllConnections?.(); h.server.close(r); h.privateServer?.close?.(); }); fs.rmSync(dir, { recursive: true, force: true }); };
  try {
    console.log = () => {};
    h = createHub({ dataDir: dir, publicUrl: port ? "http://127.0.0.1:" + port : "https://hub.test", siteDir: path.join(import.meta.dirname, "../../site"), githubFetch: gh, growthPoll: false, founder: "kim", now: () => clock.t, limits: { newProfilesPerDay: 100 }, email: { send: async () => {} } });
    const base = "http://127.0.0.1:" + await h.listen(port), post = (p, body, hd = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...hd }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const cookies = {};
    for (const handle of who) {
      const repo = (name, pub) => ({ name, project: "Work", public: pub, language: "TypeScript", commits: 300, weeks: [1, 2, 3], week: 3, today: 0, pushed: new Date(clock.t).toISOString(), url: `https://github.com/${handle}/${name}` });
      const full = cityData([repo("app", true), repo("site", true), repo(SHUT, false)], () => ({ n: 0, paths: [] }), new Date(clock.t).toISOString()), id = C.newIdentity(); ids[handle] = id;
      const files = { "index.html": Buffer.from(`<html><body>${handle}</body></html>`).toString("base64"), "city.html": Buffer.from(renderCity({ name: handle, handle }, publicCity(full, ["Work"], "named"))).toString("base64") };
      const r = await post(`/v1/profiles/${id.id}/bundle`, { manifest: C.sign(id, "profile.manifest", { name: handle, handle, boxKey: id.boxPublic }), files }); if (r.status !== 200) throw new Error("publish " + JSON.stringify(r));
      const ch = (await post("/v1/auth/challenge", { id: id.id })).body, tok = (await post("/v1/auth/verify", C.sign(id, "message", { nonce: ch.nonce }))).body.token, lk = await post(`/v1/owner/${id.id}/link`, {}, { authorization: "Bearer " + tok });
      cookies[handle] = ((await fetch(lk.body.url.replace(/^https?:\/\/[^/]+/, base), { redirect: "manual" })).headers.get("set-cookie") || "").split(";")[0];
    }
    const put = h.db.prepare("INSERT OR IGNORE INTO growth_events VALUES (?,?,?,?,?,?,?,?,?)"); let k = 0;
    /** one real event of a member, seen at time at */
    const ev = (w, kind, repo, at, n = 1, x = null) => put.run("t" + ++k, ids[w].id, kind, repo, at, at, n, "", x);
    who.forEach((w, i) => { for (let d = N - 40; d < N - 1; d++) for (let j = 0; j < 20 - i * 3; j++) ev(w, "commit", `${w}/app`, B.battleAt(d) - 9 * H + j * 60_000); });
    const recount = () => { h.admin.growth.recompute(); };
    await h.admin.frontier.seedSome(["orla"], 5);
    h.db.prepare("SELECT 1 FROM land_events LIMIT 1").get();
    const land = (lc, kind, repo, at) => h.db.prepare("INSERT INTO land_events (lc, ts, kind, repo) VALUES (?,?,?,?)").run(lc, at, kind, repo);
    recount(); for (const w of who) h.admin.battle.optIn(ids[w].id, { since: 0 });
    const night = (n = N) => { clock.t = B.battleAt(n) + 1000; recount(); h.admin.battle.resolve(n); };
    const get = (p, hd = {}) => fetch(base + p, { redirect: "manual", headers: hd }).then(async r => ({ status: r.status, text: await r.text(), loc: r.headers.get("location"), hd: r.headers })), api = async (w, v = "") => { const r = await get(`/v1/street/${w}${v ? "?v=" + v : ""}`); return r.status === 200 ? JSON.parse(r.text) : null; };
    clock.t = t; return { h, dir, db: h.db, base, clock, ids, cookies, ev, land, recount, night, get, api, close, log };
  } catch (e) { await close(); throw e; }
}

/** a full invented day for all members and the land: the build day before night N, and the day after it */
export function fillDays(s) {
  for (const b0 of [B.wholeAt(N - 1), B.wholeAt(N)]) {
    [["rae", 1], ["sam", .7], ["pat", .5], ["kim", .4]].forEach(([w, size]) => { for (let m = 6; m < 710; m += Math.round(17 / size)) { const at = b0 + m * 60_000, j = Math.floor(m / 6);
      s.ev(w, "commit", `${w}/${j % 3 ? "app" : "site"}`, at, 1 + j % 5); if (j % 4 === 1) s.ev(w, "private", (j % 8 === 1 ? "" : "b-") + SECRET, at + 60_000, 3); if (j % 7 === 2) s.ev(w, "pr", `${w}/app`, at + 120_000); if (j % 9 === 3) s.ev(w, "agent", "", at + 30_000); if (j % 23 === 4) s.ev(w, "release", `${w}/app`, at + 200_000); if (j % 19 === 5) s.ev(w, "ci_green", `${w}/app`, at + 240_000); } });
    for (let m = 20; m < 700; m += 35) s.land("orla", m % 4 ? "push" : "pr", m % 3 ? "orla/alpha" : "orla/beta", b0 + m * 60_000);
  }
  s.recount();
}

/** work on the build day before night N-1, so that night has launches and the crews have a rival to answer */
export function priorNight(s) {
  Object.keys(s.ids).forEach((w, i) => { for (let j = 0; j < 40 - i * 6; j++) s.ev(w, "commit", `${w}/app`, B.wholeAt(N - 2) + (j * 15 + i) * 60_000, 2); });
  s.recount(); s.night(N - 1);
  // four cities all fire at each other, and a crew never answers a city its own hit last night: here kim fires at rae only, rae not at kim, sam not at pat
  const { rae, sam, pat, kim } = s.ids; s.db.prepare("UPDATE battle_shots SET d=? WHERE night=? AND a=?").run(rae.id, N - 1, kim.id);
  for (const [a, d] of [[rae, kim], [sam, pat]]) s.db.prepare("DELETE FROM battle_shots WHERE night=? AND a=? AND d=?").run(N - 1, a.id, d.id);
}

if (process.argv[1] === import.meta.filename) {
  const s = await streetHubAt(Date.parse(process.argv[3]), { port: Number(process.argv[2]), who: ["rae", "sam", "pat", "kim", "lil"] }); const t = s.clock.t; fillDays(s); priorNight(s); s.ev("lil", "commit", "lil/app", B.battleAt(N) + 3 * H); s.night(); s.clock.t = t; s.recount();
  s.log("ready " + s.base, process.pid, JSON.stringify(await s.get("/v1/streets").then(r => r.text)));
}
