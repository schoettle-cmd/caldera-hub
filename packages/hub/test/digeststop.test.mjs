// Stop rule for the daily summary: as before for a member seen (or newly subscribed) in the last 14 days, at most one mail
// in 7 days up to 30 days, then no mail until the member comes back. Mails about one event are not part of this rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as C from "@caldera/core";
import { createHub } from "../dist/server.js";

const src = f => fileURLToPath(new URL("../src/" + f, import.meta.url));
const out = await build({ entryPoints: [src("email.ts")], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const E = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));

const DAY = 86_400_000;
const laDay = n => new Date(Date.now() - n * DAY).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const iso = n => new Date(Date.now() - n * DAY).toISOString();

test("dailyMailDue: as before, then one in 7 days, then stop", () => {
  const due = (idle, sinceLast = null) => E.dailyMailDue({ idle, sinceLast });
  assert.equal(due(0, 1), true); assert.equal(due(14, 1), true, "seen in the last 14 days: every due day, as before");
  assert.equal(due(15, 1), false); assert.equal(due(15, 6), false); assert.equal(due(15, 7), true); assert.equal(due(30, 6.99), true, "the daily run is a few minutes early or late");
  assert.equal(due(22, null), true, "15 to 30 days and no summary sent yet: one mail");
  assert.equal(due(31, 400), false); assert.equal(due(31, null), false); assert.equal(due(400, 400), false, "over 30 days: no mail");
  assert.equal(due(null, 400), false, "no sign of the person on record: no mail");
  assert.equal(due(undefined, 0), true, "a hub that cannot tell mails as before");
  assert.equal(due(NaN, 400), false); assert.equal(due(-1, 400), false);
  // the whole path of one member who stops coming, with something to report every day: 15 daily mails, 2 weekly mails, then none
  let sent = 0, last = 0, lastSent = null;
  for (let d = 0; d < 120; d++) if (E.dailyMailDue({ idle: d, sinceLast: lastSent === null ? null : d - lastSent })) { sent++; last = d; lastSent = d; }
  assert.equal(sent, 17); assert.ok(last <= 30, "the last summary is at most 30 days after the last sign");
});

test("lastSignDay: the later of the last signed-in day and the day the member asked for the mail", () => {
  assert.equal(E.lastSignDay("2026-12-20", "2026-11-01T10:00:00.000Z"), "2026-12-20");
  assert.equal(E.lastSignDay("2026-11-01", "2026-12-20T10:00:00.000Z"), "2026-12-20", "a new subscriber with an old visit still gets the mail");
  assert.equal(E.lastSignDay(null, "2026-12-20T10:00:00.000Z"), "2026-12-20", "a new subscriber with no visit on record still gets the mail");
  assert.equal(E.lastSignDay(null, null), null); assert.equal(E.lastSignDay(null, "junk"), null); assert.equal(E.lastSignDay("", ""), null);
  assert.equal(E.lastSignDay(undefined, "2026-12-20T10:00:00.000Z"), undefined, "no hook: the hub cannot tell");
});

async function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cal-dstop-"));
  const sent = [];
  const hub = createHub({ dataDir: dir, publicUrl: "http://hub.test", limits: { newProfilesPerDay: 100, writesPerMinute: 1000, perMinute: 5000 }, email: { send: async m => { sent.push(m); } } });
  const base = "http://127.0.0.1:" + await hub.listen(0);
  const post = (p, body) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const ann = C.newIdentity(), bo = C.newIdentity();
  for (const [id, name, handle] of [[ann, "Ann Lee", "ann"], [bo, "Bo", "bo"]]) {
    const m = C.sign(id, "profile.manifest", { name, handle, boxKey: id.boxPublic });
    await post(`/v1/profiles/${id.id}/bundle`, { manifest: m, files: { "index.html": Buffer.from("<html><body>hi</body></html>").toString("base64") } });
  }
  hub.db.prepare("INSERT INTO email_suggest VALUES (?,?,?,?,?,?)").run(ann.id, "x", hub.mail.hashOf("ann@realmail.org"), 1, "test", new Date().toISOString());
  await hub.mail.subscribe(ann.id, "ann@realmail.org");
  await post("/v1/envelopes", C.sign(bo, "friend.request", { to: ann.id, note: "hello" }));   // something to report on every run: Ann has a request
  // one run for a member in a given state: when she subscribed, her last signed-in day, and her last summary
  const run = async ({ created, seen, lastSent }) => {
    hub.db.prepare("UPDATE email_subs SET created=?, last_sent=?, last_quiet=NULL WHERE owner=?").run(created, lastSent ?? null, ann.id);
    hub.db.prepare("DELETE FROM member_days WHERE owner=?").run(ann.id);
    if (seen != null) hub.db.prepare("INSERT INTO member_days VALUES (?,?,?)").run(ann.id, laDay(seen), "site");
    hub.db.prepare("DELETE FROM mail_tokens").run(); sent.length = 0;
    const r = await hub.mail.runDigest(true);
    return { ...r, mails: sent.length, tokens: hub.db.prepare("SELECT COUNT(*) n FROM mail_tokens").get().n, lastSent: hub.db.prepare("SELECT last_sent FROM email_subs WHERE owner=?").get(ann.id).last_sent };
  };
  return { hub, run, done: () => { hub.server.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test("the daily run: a member who stopped coming gets one summary a week, then none; a visit starts it again", async () => {
  const S = await setup();
  try {
    // a new subscriber with no visit on record: the mail goes
    let r = await S.run({ created: iso(0), seen: null });
    assert.equal(r.mails, 1, "the day they asked for the mail counts as a sign"); assert.equal(r.tokens, 1);
    // seen 3 days ago, a summary yesterday: as before (the request is still something to report)
    r = await S.run({ created: iso(200), seen: 3, lastSent: iso(1) }); assert.equal(r.mails, 1, "an active member gets the mail every due day");
    // seen 20 days ago: at most one summary in 7 days
    r = await S.run({ created: iso(200), seen: 20, lastSent: iso(2) });
    assert.equal(r.mails, 0, "a summary 2 days ago: not again this week"); assert.equal(r.skipped, 1); assert.equal(r.tokens, 0, "no send row for a mail that did not go");
    assert.ok(Math.abs(Date.parse(r.lastSent) - (Date.now() - 2 * DAY)) < 60_000, "last_sent stays, so the next mail covers the gap");
    r = await S.run({ created: iso(200), seen: 20, lastSent: iso(8) }); assert.equal(r.mails, 1, "8 days after the last summary: one mail");
    // seen 45 days ago, or never: no mail, also with a request waiting (the request has its own mail)
    r = await S.run({ created: iso(200), seen: 45, lastSent: iso(40) }); assert.equal(r.mails, 0, "over 30 days away: no summary"); assert.equal(r.errors, 0);
    r = await S.run({ created: iso(200), seen: null, lastSent: iso(40) }); assert.equal(r.mails, 0, "no visit on record and an old subscription: no summary");
    r = await S.run({ created: iso(40), seen: null }); assert.equal(r.mails, 0);
    // the member comes back today: the summary starts again at once
    r = await S.run({ created: iso(200), seen: 0, lastSent: iso(40) }); assert.equal(r.mails, 1, "a visit starts the mail again"); assert.equal(r.tokens, 1);
    // the subscription itself is not touched by a skipped run
    assert.equal(S.hub.db.prepare("SELECT confirmed FROM email_subs").get().confirmed, 1);
  } finally { S.done(); }
});

test("the run asks the rule before it builds the summary, and the hub gives it the last signed-in day", () => {
  const mail = fs.readFileSync(src("email.ts"), "utf8"), srv = fs.readFileSync(src("server.ts"), "utf8");
  const loop = mail.indexOf('for (const r of q("SELECT * FROM email_subs WHERE confirmed=1")'), rule = mail.indexOf("dailyMailDue({ idle", loop), digest = mail.indexOf("ctx.digest(r.owner, since)", loop), arm = mail.indexOf("learnArm(program", loop);
  assert.ok(loop > 0 && rule > loop && digest > rule, "rule first: no summary is built for a member the rule stops");
  assert.ok(arm > rule, "the rule runs before the learning arm is drawn, so every arm and the holdout lose the same members");
  assert.match(srv, /rank: \{ active: d => ext\.digestActive\(d\), subject: d => ext\.digestSubject\(d\) \},\s+lastSeen: id => \{ try \{ return \(\(q\("SELECT MAX\(day\) d FROM member_days WHERE owner=\?"\)/);
});
