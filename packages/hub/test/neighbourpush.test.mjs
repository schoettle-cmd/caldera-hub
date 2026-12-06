// daily feature ret-caldera-neighbour-push (12-06): one note a week at most, only for a new member next to you on the map
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { build } from "esbuild";
const out = await build({ entryPoints: [new URL("../src/neighbourpush.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { pushModule, SW_JS, NEAR, daytime, nbRow, nbPage } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");

function setup() {
  const db = new DatabaseSync(":memory:"), q = sql => db.prepare(sql);
  q("CREATE TABLE hub_meta (k TEXT PRIMARY KEY, v TEXT)").run(); q("CREATE TABLE profiles (id TEXT, handle TEXT, created TEXT)").run();
  let t = Date.parse("2026-12-06T18:00:00Z"); const P = {}, counts = [], calls = [];
  const add = (h, created) => { P[h] = { id: "id-" + h, handle: h, created }; q("INSERT INTO profiles VALUES (?,?,?)").run("id-" + h, h, created); };
  const order = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
  for (const h of order) add(h, "2026-10-01T00:00:00Z");
  const fetchF = async (u, o) => { calls.push({ u, o }); return new Response(null, { status: u.includes("gone") ? 410 : 201 }); };
  const m = pushModule({ q, order: () => order, byHandle: h => P[h] || null, count: (o, st, d) => counts.push([o, st, d]), fetch: fetchF, now: () => t });
  return { m, q, P, add, order, counts, calls, set: v => { t = v; }, get t() { return t; } };
}
const sub = (e = "https://push.example.com/abc") => ({ endpoint: e, keys: { p256dh: "BPx", auth: "au" } });

test("subscribe: https only, keys checked, optin counted once", () => {
  const s = setup();
  assert.equal(s.m.subscribe("id-a", { endpoint: "http://x/y", keys: { p256dh: "x", auth: "y" } }), false);
  assert.equal(s.m.subscribe("id-a", { endpoint: "https://x/y" }), false);
  assert.ok(s.m.subscribe("id-a", sub()) && s.m.subscribe("id-a", sub("https://push.example.com/2")));
  assert.deepEqual(s.counts.map(c => c[1]), ["ret_push_optin"]);
  assert.ok(s.m.isOn("id-a")); s.m.unsubscribe("id-a"); assert.ok(!s.m.isOn("id-a"));
});

test("run: a new member within NEAR places gets one note; nothing again for 7 days; far members get none", async () => {
  const s = setup();
  s.m.subscribe("id-a", sub()); s.m.subscribe("id-i", sub("https://push.example.com/i"));
  assert.equal(await s.m.run(), 0, "no new neighbour yet");
  s.set(s.t + 3600_000); s.P.c.created = new Date(s.t).toISOString();   // c moves in, 2 places from a, far from i
  assert.equal(await s.m.run(), 1);
  assert.equal(s.calls.length, 1); assert.equal(s.calls[0].u, "https://push.example.com/abc");
  assert.match(s.calls[0].o.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=B[\w-]{86}$/);
  assert.deepEqual(s.m.latest("id-a"), { title: "Someone moved in next to you", body: "@c just built a city beside yours. Come see.", url: "/@c/city.html?src=npush" });
  assert.equal(s.m.latest("id-i"), null);
  s.set(s.t + 3600_000); s.P.b.created = new Date(s.t).toISOString();
  assert.equal(await s.m.run(), 0, "max 1 a week");
  s.set(s.t + 7 * 86400_000); assert.equal(await s.m.run(), 1, "after a week the next newcomer counts");
  assert.equal(s.m.latest("id-a").url, "/@b/city.html?src=npush");
  assert.deepEqual(s.counts.filter(c => c[1] === "ret_push_sent").map(c => c[2]), ["c", "b"]);
  assert.equal(NEAR, 3);
});

test("vapid JWT verifies with the public key; gone subscriptions are removed", async () => {
  const s = setup(); s.m.subscribe("id-a", sub("https://push.example.com/gone"));
  const [t, k] = s.m.vapid("https://fcm.googleapis.com/fcm/send/x").replace("vapid t=", "").split(", k=");
  const [h, p, sig] = t.split("."); const pl = JSON.parse(Buffer.from(p, "base64url"));
  assert.equal(pl.aud, "https://fcm.googleapis.com"); assert.equal(pl.sub, "https://caldera.social");
  const raw = Buffer.from(k, "base64url"), key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") }, format: "jwk" });
  assert.ok(crypto.verify("sha256", Buffer.from(h + "." + p), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url")));
  s.set(s.t + 3600_000); s.P.b.created = new Date(s.t).toISOString();
  assert.equal(await s.m.run(), 0); assert.ok(!s.m.isOn("id-a"));
  assert.match(SW_JS, /\/v1\/push\/latest/); assert.match(SW_JS, /notificationclick/);
});

test("notes go out 09:00-20:00 in the member's time; the row and page never ask on load", () => {
  assert.equal(daytime(Date.parse("2026-12-06T18:00:00Z"), "America/Los_Angeles"), true);    // 10:00 PT
  assert.equal(daytime(Date.parse("2026-12-06T12:00:00Z"), "America/Los_Angeles"), false);   // 04:00 PT
  assert.equal(daytime(Date.parse("2026-12-06T12:00:00Z"), "Europe/Berlin"), true);          // 13:00 Berlin
  assert.equal(daytime(Date.parse("2026-12-06T12:00:00Z"), "Not/AZone"), false);             // unknown zone: Pacific
  const off = nbRow("https://caldera.social", false), on = nbRow("https://caldera.social", true);
  assert.ok(off.includes('href="https://caldera.social/u/neighbours?from=city" target="_blank"') && off.includes("Tell me when someone moves in next to me"));
  assert.ok(on.includes("Turn off") && !on.includes("Tell me when"));
  const pg = nbPage("/@ana/city.html", false);
  assert.ok(pg.includes('data-s="ask"') && pg.includes('href="/@ana/city.html">Not now'));
  // requestPermission only inside the Turn on / Try again handler
  assert.equal((pg.match(/requestPermission/g) || []).length, 1);
  assert.match(pg, /function turnOn\(v,btn\)\{[^]*Notification\.requestPermission\(\)/);
});
