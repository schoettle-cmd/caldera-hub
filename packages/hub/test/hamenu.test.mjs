// Growth Engine HA order (12-03, rule 18 a): one Human Architecture item in the signed-in account menu, no "free"
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const o = await build({ entryPoints: [new URL("../src/header.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", packages: "external", write: false });
const { appHeader } = await import("data:text/javascript;base64," + Buffer.from(o.outputFiles[0].text).toString("base64"));
test("account menu: the HA item sits after Guide, before Sign out; exact words and link; new tab; signed out has none", () => {
  const h = appHeader({ hub: "https://caldera.social", viewer: { handle: "ann", name: "Ann", avatar: null, alerts: [], unread: 0 } });
  const item = '<a class="ch-mi ch-xp" href="https://humanarchitecture.ai/r/caldera/account" target="_blank" rel="noopener">';
  assert.ok(h.includes(item)); assert.match(h, /<span><small>Human Architecture<\/small>Take the personality and compatibility quiz<\/span><\/a>/);
  assert.ok(h.indexOf("/guide") < h.indexOf(item) && h.indexOf(item) < h.indexOf("Sign out"));
  assert.equal(h.split("humanarchitecture.ai").length - 1, 1, "one item"); assert.doesNotMatch(h.slice(h.indexOf(item), h.indexOf("Sign out")), /free/i);
  assert.doesNotMatch(appHeader({ hub: "https://caldera.social", viewer: null }), /humanarchitecture/);
});
