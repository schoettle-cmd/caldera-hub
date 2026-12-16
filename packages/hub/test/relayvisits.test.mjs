// Relay AI-visit count (MB order 12-16): inline tag, same-origin /rv.gif, server-to-server forward with s/r/h/p only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { load } from "./agenthub.mjs";
const R = await load("relayvisits.ts");
const SITE = new URL("../../site/", import.meta.url);

test("tag: pings our own /rv.gif only, never relaysos.com, and parses as JS", () => {
  assert.ok(R.RV_TAG.includes('"/rv.gif"'));
  assert.ok(!R.RV_TAG.includes("relaysos"));
  new Function(R.RV_TAG.replace(/<\/?script[^>]*>/g, ""));
  assert.ok(R.RV_TAG.includes("(^|\\.)(chatgpt\\.com"), "regex escapes kept");
});

test("withRvTag: once, in <head>", () => {
  const h = R.withRvTag("<html><head><title>x</title></head><body></body></html>");
  assert.ok(h.indexOf("__relayVisits") < h.indexOf("</head>"));
  assert.equal(R.withRvTag(h), h);
});

test("forward URL: only s, r, h, p, capped; r keeps only a host", () => {
  const q = new URLSearchParams({ s: "chatgpt".repeat(20), r: "https://chatgpt.com/c/secret-thread?x=1", h: "caldera.social", p: "/" + "a".repeat(300), ip: "1.2.3.4", ua: "x" });
  const u = new URL(R.rvForwardUrl(q));
  assert.equal(u.origin, "https://relaysos.com");
  assert.deepEqual([...u.searchParams.keys()], ["s", "r", "h", "p"]);
  assert.equal(u.searchParams.get("s").length, 60);
  assert.equal(u.searchParams.get("r"), "https://chatgpt.com/");
  assert.equal(u.searchParams.get("p").length, 160);
  assert.equal(new URL(R.rvForwardUrl(new URLSearchParams({ r: "javascript:alert(1)" }))).searchParams.get("r"), "");
});

test("limiter: 30 a minute per IP", () => {
  const ok = R.rvLimiter(30);
  let n = 0; for (let i = 0; i < 40; i++) if (ok("ip1")) n++;
  assert.equal(n, 30);
  assert.equal(ok("ip2"), true);
});

test("forward: fixed UA, no client headers, 3 s timeout, errors dropped", () => {
  let seen; const fake = (url, o) => { seen = { url, o }; return { on() { return this; }, destroy() {} }; };
  R.rvForward("https://relaysos.com/x", fake);
  assert.deepEqual(seen.o.headers, { "user-agent": "caldera-rv/1" });
  assert.equal(seen.o.timeout, 3000);
  R.rvForward("https://relaysos.com/x", () => { throw new Error("down"); });
});

test("site: every page with a head has the same tag; footer link and llms.txt lines", () => {
  for (const f of readdirSync(SITE).filter(f => f.endsWith(".html"))) {
    const h = readFileSync(new URL(f, SITE), "utf8"); if (!/<\/head>/i.test(h)) continue;
    assert.ok(h.includes(R.RV_TAG), f);
    assert.ok(!/relaysos\.com/.test(h), f);
  }
  assert.ok(readFileSync(new URL("index.html", SITE), "utf8").includes('<a href="https://relay.caldera.social/answers/ai-info-page">AI info page</a>'));
  assert.ok(readFileSync(new URL("assets/footer.html", SITE), "utf8").includes("relay.caldera.social/answers/ai-info-page"));
  assert.ok(readFileSync(new URL("llms.txt", SITE), "utf8").match(/relay\.caldera\.social/g).length >= 3);
});
