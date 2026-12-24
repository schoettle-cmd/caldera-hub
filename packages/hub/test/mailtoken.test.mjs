// Per-send click record: the daily summary carries one opaque token (mt) on its own links; a real reader's click marks
// that send also when the reader is signed out. A scanner, an unknown token and an unsubscribe mark nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";

const UA = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15" };

async function setup(sendImpl) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cal-mt-"));
  const sent = [];
  const hub = createHub({ dataDir: dir, publicUrl: "http://hub.test", limits: { newProfilesPerDay: 100, writesPerMinute: 1000, perMinute: 5000 },
    email: { send: async m => { sent.push(m); return sendImpl ? sendImpl(m) : undefined; } } });
  const base = "http://127.0.0.1:" + await hub.listen(0);
  const post = (p, body) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const ann = C.newIdentity(), bo = C.newIdentity();
  for (const [id, name, handle] of [[ann, "Ann Lee", "ann"], [bo, "Bo", "bo"]]) {
    const m = C.sign(id, "profile.manifest", { name, handle, boxKey: id.boxPublic });
    await post(`/v1/profiles/${id.id}/bundle`, { manifest: m, files: { "index.html": Buffer.from("<html><body>hi</body></html>").toString("base64") } });
  }
  hub.db.prepare("INSERT INTO email_suggest VALUES (?,?,?,?,?,?)").run(ann.id, "x", hub.mail.hashOf("ann@realmail.org"), 1, "test", new Date().toISOString());
  await hub.mail.subscribe(ann.id, "ann@realmail.org");
  await post("/v1/envelopes", C.sign(bo, "friend.request", { to: ann.id, note: "hello" }));   // something happened: Ann has a new follower
  const rows = () => hub.db.prepare("SELECT token, owner, src, clicked FROM mail_tokens").all();
  return { hub, base, sent, ann, rows, done: () => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test("the daily summary: one token per send on every own link, in both parts; the unsubscribe link has none", async () => {
  const S = await setup();
  try {
    const r = await S.hub.mail.runDigest(true);
    assert.equal(r.sent, 1); assert.equal(S.sent.length, 1);
    const rows = S.rows(); assert.equal(rows.length, 1);
    assert.equal(rows[0].owner, S.ann.id); assert.match(rows[0].src, /^email-/); assert.equal(rows[0].clicked, null);
    const { html, text } = S.sent[0], mt = rows[0].token;
    assert.ok(html.includes("&amp;mt=" + mt), "html links carry the token");
    assert.ok(text.includes("&mt=" + mt), "text links carry the token");
    for (const u of (html + " " + text).match(/http:\/\/hub\.test\/v1\/email\/unsub[^\s"'<]*/g) || []) assert.ok(!/[?&](amp;)?mt=/.test(u), "the unsubscribe link has no token");
    assert.ok(!/utm_campaign|[?&]lt=/.test(html + text), "no learning params without an arm");
    assert.ok(Buffer.byteLength(html) < 100 * 1024, "the mail stays under 100 KB");
  } finally { S.done(); }
});

test("a signed-out reader's click marks the send once; a scanner, an unknown token and an unsubscribe do not", async () => {
  const S = await setup();
  try {
    await S.hub.mail.runDigest(true);
    const mt = S.rows()[0].token;
    await fetch(`${S.base}/feed?src=email-digest&mt=${mt}`, { headers: { "user-agent": "Mozilla/5.0 (compatible; Barracuda Sentinel link scanner)" } });
    await fetch(`${S.base}/feed?src=email-digest&mt=${mt}`, { headers: { "user-agent": "curl/8.4.0" } });
    await fetch(`${S.base}/feed?src=email-digest&mt=${mt}`, { method: "HEAD", headers: UA });
    await fetch(`${S.base}/u/armory?t=x&src=armory-open&mt=${mt}`, { headers: UA });
    await fetch(`${S.base}/feed?src=email-digest&mt=AAAAAAAAAAAA`, { headers: UA });
    assert.equal(S.rows()[0].clicked, null, "nothing marked yet");
    await fetch(`${S.base}/feed?src=email-digest&mt=${mt}`, { headers: UA });   // signed out, a real browser
    const first = S.rows()[0].clicked; assert.ok(first, "the send is marked");
    await fetch(`${S.base}/people?src=email-digest&mt=${mt}`, { headers: UA });
    assert.equal(S.rows()[0].clicked, first, "the first click time stays");
    assert.equal(S.hub.db.prepare("SELECT COUNT(*) n FROM email_clicks").get().n, 0, "the signed-in visit table is unchanged: no row for a signed-out reader");
    const st = S.hub.mail.tokenStats("2000-01-01");
    assert.deepEqual(st.map(x => [x.sent, x.clicked, x.members]), [[1, 1, 1]]);
    const res = await fetch(`${S.base}/feed?src=email-digest&mt=${mt}`, { headers: UA, redirect: "manual" });
    assert.ok(!/cal_own=|cal_s=/.test(String(res.headers.get("set-cookie") || "")), "the token signs nobody in");
  } finally { S.done(); }
});

test("a mail the guard refused leaves no send row", async () => {
  const S = await setup(() => false);
  try {
    const r = await S.hub.mail.runDigest(true);
    assert.equal(r.sent, 0); assert.equal(S.rows().length, 0);
  } finally { S.done(); }
});
