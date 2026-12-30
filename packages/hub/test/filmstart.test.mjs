// cal-product-film-start-v1: which devices start the time-lapse by themselves, and the count of why it did not start.
// The page's own two scripts run in a small fake page: the watch counter (WATCH_JS) and the film (WORLD_FILM_JS).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { load } from "./agenthub.mjs";
const { WORLD_FILM_JS } = await load("worldfilm.ts"), { WATCH_JS } = await load("worldwatch.ts");
const H = 3600_000, NOW = Date.parse("2027-01-05T20:00:00Z");   // noon PT: the battle half
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

function el() {
  const kids = new Map();
  return { style: {}, textContent: "", innerHTML: "", className: "", classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, appendChild() {}, remove() {}, focus() {},
    querySelector(q) { if (!kids.has(q)) kids.set(q, el()); return kids.get(q); }, querySelectorAll() { return []; } };
}
/** one page view; returns the film events it sent and the page's handles */
async function visit(o = {}) {
  const T0 = NOW - 16 * H, whole = T0 + 12 * H, film = o.film ?? { k: "battle", from: T0, to: whole, end: whole, night: { at: T0, dawn: T0 + 10 * H }, n: [], ev: [], c: [] };
  const sent = [], timers = [], frames = [], on = {}, store = o.store || new Map(), renderer = { started: 0, stopped: 0 };
  let slow = false, playing = false;
  const doc = { hidden: !!o.hidden, get visibilityState() { return this.hidden ? "hidden" : "visible"; }, documentElement: el(), activeElement: null, getElementById: () => stage, createElement: el,
    addEventListener: (k, f) => { (on[k] ||= []).push(f); }, removeEventListener() {}, dispatchEvent() {} }, stage = el();
  const window = { CALDERA_GROWTH: {}, CALDERA_FILM: { can: () => true, on: () => playing, slow: () => slow, at() {}, stop() { playing = false; renderer.stopped++; }, start() { playing = true; renderer.started++; return true; } } };
  const FakeDate = class extends Date { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } };
  const ctx = { window, document: doc, navigator: o.nav || {}, Date: FakeDate, Intl, Math, performance: { now: () => 1000 }, CustomEvent: class {},
    matchMedia: () => ({ matches: !!o.reduced }), localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: f => { frames.push(f); return 1; }, cancelAnimationFrame() {},
    fetch: async (u, q) => {
      if (u === "/v1/gate/ev") { sent.push(q.body); return { ok: true }; }
      if (u === "/v1/world/clock") { if (o.noClock) throw new Error("offline"); return { ok: true, json: async () => ({ now: NOW, edge: NOW + 8 * H, t0: T0, whole, next: { t0: T0 + 24 * H, whole: whole + 24 * H } }) }; }
      if (o.noFilm) return { ok: false, status: 503 }; return { ok: true, json: async () => structuredClone(film) }; } };
  vm.createContext(ctx); vm.runInContext(WATCH_JS, ctx); vm.runInContext(WORLD_FILM_JS, ctx); await tick();
  return { film: () => sent.map(b => b.split(":")).map(([v, e]) => (assert.equal(v, "world_v2"), e)).filter(e => e !== "view"), renderer, store,
    slow: async () => { slow = true; frames.splice(0).forEach(f => f()); await tick(); },
    show: async () => { doc.hidden = false; timers.splice(0).filter(x => x.ms === 1000).forEach(x => x.f()); await tick(); },
    again: async () => { timers.splice(0).filter(x => x.ms === 1000).forEach(x => x.f()); await tick(); } };
}

test("4 cores and 4 GB start the film; 2 cores or 2 GB get the live map", async () => {
  // Safari gives 4 cores for each device with fewer than 8, and no memory number at all
  for (const nav of [{ hardwareConcurrency: 4 }, { hardwareConcurrency: 4, deviceMemory: 4 }, { hardwareConcurrency: 8, deviceMemory: 4 }, { hardwareConcurrency: 8, deviceMemory: 8 }, {}]) {
    const p = await visit({ nav }); assert.deepEqual(p.film(), ["filmstart"], JSON.stringify(nav)); assert.equal(p.renderer.started, 1);
  }
  for (const nav of [{ hardwareConcurrency: 2 }, { hardwareConcurrency: 2, deviceMemory: 8 }, { hardwareConcurrency: 8, deviceMemory: 2 }, { hardwareConcurrency: 8, deviceMemory: 0.5 }]) {
    const p = await visit({ nav }); assert.deepEqual(p.film(), ["filmweak"], JSON.stringify(nav)); assert.equal(p.renderer.started, 0);
  }
});

test("each reason why the film did not play by itself is counted once per page view", async () => {
  const store = new Map(); let p = await visit({ store }); assert.deepEqual(p.film(), ["filmstart"]);
  p = await visit({ store }); await p.again(); assert.deepEqual(p.film(), ["filmseen"], "the same half, the same browser"); assert.equal(p.renderer.started, 0);
  for (const o of [{ noClock: true }, { noFilm: true }, { film: { k: "battle", from: 5, to: 9, end: 5 } }]) { p = await visit(o); await p.again(); assert.deepEqual(p.film(), ["filmnodata"], JSON.stringify(o)); assert.equal(p.renderer.started, 0); }
  p = await visit({ reduced: true }); assert.deepEqual(p.film(), ["filmstart", "filmreduced"], "reduced motion still gets the still frames"); assert.equal(p.renderer.started, 1);
  p = await visit({ nav: { hardwareConcurrency: 4 } }); await p.slow(); await p.slow(); assert.deepEqual(p.film(), ["filmstart", "filmslow"], "too slow after all: back to the live map"); assert.equal(p.renderer.stopped, 1);
});

test("a tab that was never seen counts no reason; it counts when it is shown", async () => {
  const p = await visit({ hidden: true, nav: { hardwareConcurrency: 2 } }); assert.deepEqual(p.film(), []);
  await p.show(); assert.deepEqual(p.film(), ["filmweak"]);
});
