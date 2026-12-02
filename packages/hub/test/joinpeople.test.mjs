// order caldera-join-people-preview (12-02): 2 or 3 real public members on /join, true words for each basis
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const mod = async f => { const o = await build({ entryPoints: [new URL("../src/" + f, import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
  return import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64")); };
const { jpPick, jpSection } = await mod("joinpeople.ts");
const P = (h, kind, week, o = {}) => ({ handle: h, name: h.toUpperCase() + " Lee", headline: "Builds " + h, kind, avatar: null, tags: ["rust", "go", "zig"], week, updated: "2026-12-0" + (week % 9 + 1), ...o });
test("pick: invite, type, mix (one per kind, in door order), fill; never one card", () => {
  const all = [P("d1", "developer", 9), P("d2", "developer", 5), P("s1", "designer", 3), P("s2", "designer", 2), P("b1", "business", 4), P("q", "developer", 0)];
  let r = jpPick(all, { type: "", inviterFriends: [P("f1", "developer", 1), P("f2", "designer", 0)] }); assert.equal(r.basis, "invite"); assert.deepEqual(r.people.map(p => p.handle), ["f1", "f2"]);
  r = jpPick(all, { type: "designer", inviterFriends: [P("f1", "developer", 1)] }); assert.equal(r.basis, "type"); assert.deepEqual(r.people.map(p => p.handle), ["s1", "s2"]);
  r = jpPick(all, { type: "", inviterFriends: [] }); assert.equal(r.basis, "mix"); assert.deepEqual(r.people.map(p => p.handle), ["d1", "s1", "b1"]);
  r = jpPick([P("a", "developer", 0), P("b", "designer", 0)], { type: "", inviterFriends: [] }); assert.equal(r.basis, "fill"); assert.equal(r.people.length, 2);
  assert.equal(jpPick([P("a", "developer", 3)], { type: "", inviterFriends: [] }).people.length, 0);
  assert.equal(jpPick([P("a", "developer", 3, { name: "" }), P("b", "developer", 3, { headline: "", tags: [] })], { type: "", inviterFriends: [] }).people.length, 0, "needs a name and a headline or tags");
});
test("section: honest headings, escaped values, click route, nothing under 2", () => {
  const ps = [P("d1", "developer", 9, { name: "<Ann>" }), P("s1", "designer", 3), P("b1", "business", 4)];
  const h = jpSection({ basis: "mix", people: ps }, { type: "", inviterName: "" });
  assert.match(h, /<h2 class="jp-h" id="jp-h">On Caldera this week<\/h2><p class="jp-sub">Three members with public pages\. Each was active in the last 7 days\.<\/p>/);
  assert.match(h, /&lt;Ann&gt;/); assert.doesNotMatch(h, /<Ann>/);
  assert.match(h, /href="\/go\/join-person\?h=d1&amp;b=mix&amp;i=1"/); assert.match(h, /<span class="jp-av" aria-hidden="true">&lt;L<\/span>|<span class="jp-av" aria-hidden="true">[^<]*<\/span>/);
  assert.match(h, /Developer<span class="jp-tg"> &middot; rust &middot; go<\/span>/); assert.doesNotMatch(h, /zig|near you/);
  assert.match(jpSection({ basis: "type", people: ps.slice(1) }, { type: "designer", inviterName: "" }), /Designers on Caldera this week<\/h2><p class="jp-sub">Two members/);
  assert.match(jpSection({ basis: "invite", people: ps }, { type: "", inviterName: "Bo" }), /People Bo knows here<\/h2><p class="jp-sub">Public pages from Bo&#39;s friends on Caldera\./);
  assert.match(jpSection({ basis: "fill", people: ps }, { type: "", inviterName: "" }), /Members on Caldera<\/h2><p class="jp-sub">Three members with public pages\.<\/p>/);
  assert.equal(jpSection({ basis: "mix", people: ps.slice(0, 1) }, { type: "", inviterName: "" }), "");
});
