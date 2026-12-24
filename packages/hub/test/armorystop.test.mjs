// Stop rule for the "Armory open" email: nightly for a member seen in the last 14 days, one night in seven up to 30 days,
// then no email until the member comes back. The bell alert is not part of this rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const src = f => fileURLToPath(new URL("../src/" + f, import.meta.url));
const out = await build({ entryPoints: [src("armory.ts")], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const A = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));

test("armoryMailDue: nightly, then weekly, then stop; a visit starts it again", () => {
  const nights = Array.from({ length: 28 }, (_, i) => 20800 + i);
  const count = idle => nights.filter(night => A.armoryMailDue({ night, idle })).length;
  assert.equal(count(0), 28); assert.equal(count(14), 28, "seen in the last 14 days: every night");
  assert.equal(count(15), 4); assert.equal(count(30), 4, "15 to 30 days: one night in seven");
  assert.equal(count(31), 0); assert.equal(count(400), 0, "over 30 days: no email");
  assert.equal(count(null), 0, "no visit on record: no email");
  assert.equal(count(undefined), 28, "a hub that cannot tell mails as before");
  assert.equal(count(NaN), 0); assert.equal(count(-1), 0);
  // the whole path of one member who stops coming: 90 nights give 15 nightly mails, then 2 weekly mails, then nothing
  let sent = 0, last = 0; for (let d = 0; d < 90; d++) if (A.armoryMailDue({ night: 20800 + d, idle: d })) { sent++; last = d; }
  assert.ok(sent >= 17 && sent <= 18, String(sent)); assert.ok(last <= 30, "the last email is at most 30 days after the last visit");
});

test("idleDays: whole Los Angeles days since the last visit", () => {
  const now = Date.parse("2026-12-24T07:30:00Z");   // 23:30 on 12-23 in Los Angeles
  assert.equal(A.idleDays("2026-12-23", now), 0);
  assert.equal(A.idleDays("2026-12-09", now), 14);
  assert.equal(A.idleDays("2026-11-22", now), 31);
  assert.equal(A.idleDays("2026-12-25", now), 0, "a day ahead of the clock is not negative");
  assert.equal(A.idleDays(null, now), null); assert.equal(A.idleDays("", now), null); assert.equal(A.idleDays("junk", now), null);
  assert.equal(A.idleDays(undefined, now), undefined);
});

test("the alert loop asks the rule before it claims the address, and the hub gives it the last signed-in day", () => {
  const hubSrc = fs.readFileSync(src("battlehub.ts"), "utf8"), srv = fs.readFileSync(src("server.ts"), "utf8");
  const rule = hubSrc.indexOf("armoryMailDue({ night: due.night"), claim = hubSrc.indexOf("claimAddr(to, due.night)");
  assert.ok(rule > 0 && claim > rule, "rule first: a skipped night does not use the member's one mail slot");
  assert.match(srv, /lastSeen: id => \{ try \{ return \(\(q\("SELECT MAX\(day\) d FROM member_days WHERE owner=\?"\)/);
});
