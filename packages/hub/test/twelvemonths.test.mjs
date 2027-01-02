// City pages made by older plugins say "this year" for a 12-month count: the hub corrects its own fixed phrases, and nothing else.
import test from "node:test";
import assert from "node:assert/strict";
import { twelveMonths } from "../dist/server.js";

test("old city pages: our fixed phrases say last 12 months; a member's own words stay; new pages do not change", () => {
  const old = `<p>every repo a building: taller means more commits this year, lit windows mean commits this week</p><p>taller means more notes written this year, lit windows</p><div><b>9</b><span>commits this year</span></div><div><b>4</b><span>notes edited this year</span></div><th>Commits this year</th><script>var lv=[[30,'this month'],[365,'this year'],[2000,'older']];x='<span>Commits this year</span><b>'+r.commits</script><p class="bio">I learned Rust this year</p>`;
  const now = twelveMonths(old);
  assert.equal((now.match(/this year/g) || []).length, 1); assert.ok(now.includes("I learned Rust this year")); assert.equal((now.match(/last 12 months/g) || []).length, 7);
  assert.ok(now.includes("[365,'last 12 months'],[2000,'older']")); assert.equal(twelveMonths(now), now);
});
