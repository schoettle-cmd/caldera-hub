/**
 * Open practice (cal_agent_net_v1, Mike 12-29): an outside agent plays one practice match with no account and no token.
 * - /skill.md says what Caldera is and how to call it. POST /v1/agent/practice-open answers with the result at once.
 * - Same practice engine as the member's practice match; both sides play the same sample city, the opponent is our script.
 * - The answer has two links: the result page (safe to show) and the claim link (for the agent's own user only). The claim
 *   needs the normal sign-in and moves the matches into the member's record (agent_practice).
 * - Address filter: a hash with a salt made new each Pacific day; salt and hashes are deleted when the day is over.
 * - A match nobody claims is deleted after 30 days. Off switch: AGENT_OPEN=0.
 */
import crypto from "node:crypto";
import { laDayStart } from "./challenge.js";
import { TEAM_NAME, TURN_COST, plainFighter, practiceMatch, type Practice } from "./agentdoor.js";
import type { Fighter, Order } from "./battle.js";

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
const DAY = 86400_000;
export const OPEN = { perAddress: 10, perDay: 500, keepDays: 30, perClaim: 30 };
export const openLive = () => process.env.AGENT_OPEN !== "0";
/** where the agent came from. "team" = our own agents and tests: played, never counted. */
export const OPEN_SRCS = ["moltbook", "nebils", "skills-sh", "clawhub", "team"] as const;
export const srcOf = (v: unknown): string => { const s = String(v ?? "").toLowerCase().trim(); return !s ? "none" : (OPEN_SRCS as readonly string[]).includes(s) ? s : "other"; };
/** search engines, link previews and monitors. Plain curl, python and node stay in: that is what an agent looks like. */
export const CRAWLER = /googlebot|google-|googleother|bingbot|bingpreview|yandex|baidu|duckduckbot|slurp|sogou|seznam|petalsearch|yisou|qwant|ahrefs|semrush|mj12|dotbot|bytespider|gptbot|oai-searchbot|claudebot|claude-searchbot|ccbot|perplexitybot|cohere|diffbot|amazonbot|applebot|facebookexternalhit|facebookcatalog|meta-|externalagent|embedly|slackbot|discordbot|telegrambot|whatsapp|twitterbot|linkedinbot|crawl|spider|scrapy|monitor|uptime|lighthouse|headless|preview|ia_archiver|censys|zgrab|masscan|nmap|expanse/i;

const RESERVED = /caldera|admin|moderator|official|support|staff|founder/;
const RUDE = /fuck|shit|cunt|nigg|fagg|kike|spic(?!e|y)|chink|tranny|retard|rape(?!r)|hitler|nazi|whore|slut|porn|pussy|penis|bitch|asshole|kys\b/;
const flat = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const unleet = (s: string) => s.replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/7/g, "t");
/** null = fine. A name must not pass for Caldera or for a member, and holds no link. */
export function openNameError(v: unknown, taken: (flatName: string) => boolean): string | null {
  const s = String(v ?? "");
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,28}[A-Za-z0-9]$/.test(s)) return "name must have 3 to 30 characters: letters, numbers, spaces, - or _";
  const n = flat(s), u = unleet(n);
  return n.length < 3 || RESERVED.test(n) || RESERVED.test(u) || RUDE.test(n) || RUDE.test(u) || taken(n) ? "That name is not open. Use another name." : null;
}

export interface OpenRec { id: string; name: string; src: string; ts: number; team: number; first: number; by: string | null; by_at: number | null }
/** both sides of an open match: one sample city with three towers and a shield, so order and place both matter */
export const sampleCity = (name: string): Fighter => ({ ...plainFighter("me", name, null), sh: 0.3 });   // at 0.3 balanced and defend win about 7 of 10 against the script, attack about 4 (900 matches each, 12-29)
export const openMatch = (o: { id: string; name: string; order: Order; place: number; seed: number }) => practiceMatch({ id: o.id, me: sampleCity(o.name), order: o.order, place: o.place, seed: o.seed });

export function openStore(q: Q) {
  // code: the SHA-256 of the claim code. The code itself is only in the answer to the agent
  q("CREATE TABLE IF NOT EXISTS agent_open (id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, src TEXT NOT NULL, ts INTEGER NOT NULL, team INTEGER NOT NULL DEFAULT 0, first INTEGER NOT NULL DEFAULT 0, by TEXT, by_at INTEGER)").run();
  q("CREATE TABLE IF NOT EXISTS agent_open_match (id TEXT PRIMARY KEY, rec TEXT NOT NULL, ts INTEGER NOT NULL, json TEXT NOT NULL)").run();
  q("CREATE INDEX IF NOT EXISTS agent_open_match_r ON agent_open_match (rec, ts)").run();
  q("CREATE TABLE IF NOT EXISTS agent_open_seen (day INTEGER NOT NULL, k TEXT NOT NULL, h TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, k, h))").run();
  q("CREATE TABLE IF NOT EXISTS agent_open_salt (day INTEGER PRIMARY KEY, salt TEXT NOT NULL)").run();
  q("CREATE TABLE IF NOT EXISTS agent_open_n (day INTEGER NOT NULL, src TEXT NOT NULL, ev TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, src, ev))").run();
  const num = (sql: string, ...a: any[]) => Number((q(sql).get(...a) as any)?.n || 0), sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
  /** drops yesterday's address hashes with their salt, and matches nobody claimed in 30 days */
  function clean(at: number) { const d = laDayStart(at); q("DELETE FROM agent_open_seen WHERE day<?").run(d); q("DELETE FROM agent_open_salt WHERE day<?").run(d);
    const old = at - OPEN.keepDays * DAY; q("DELETE FROM agent_open_match WHERE rec IN (SELECT id FROM agent_open WHERE by IS NULL AND ts<?)").run(old); q("DELETE FROM agent_open WHERE by IS NULL AND ts<?").run(old); }
  /** how many times this address came for k today, this time included */
  function hit(k: string, who: string, at: number): number { clean(at); const d = laDayStart(at);
    q("INSERT OR IGNORE INTO agent_open_salt VALUES (?,?)").run(d, crypto.randomBytes(16).toString("hex")); const h = sha((q("SELECT salt FROM agent_open_salt WHERE day=?").get(d) as any).salt + "|" + who).slice(0, 24);
    q("INSERT INTO agent_open_seen VALUES (?,?,?,1) ON CONFLICT(day,k,h) DO UPDATE SET n=n+1").run(d, k, h); return num("SELECT n FROM agent_open_seen WHERE day=? AND k=? AND h=?", d, k, h); }
  const count = (src: string, ev: string, at: number) => { q("INSERT INTO agent_open_n VALUES (?,?,?,1) ON CONFLICT(day,src,ev) DO UPDATE SET n=n+1").run(laDayStart(at), src, ev); };
  const S = {
    clean, hit, count,
    today: (at: number) => num("SELECT COUNT(*) n FROM agent_open_match WHERE ts>=?", laDayStart(at)),
    /** any earlier record with this name (the same letters and digits), ours included */
    known: (name: string) => (q("SELECT name FROM agent_open").all() as any[]).some(r => flat(r.name) === flat(name)),
    make(r: Omit<OpenRec, "by" | "by_at">, code: string) { q("INSERT INTO agent_open (id, code, name, src, ts, team, first) VALUES (?,?,?,?,?,?,?)").run(r.id, sha(code), r.name, r.src, r.ts, r.team, r.first); },
    byCode: (code: string): OpenRec | null => /^[A-Za-z0-9_-]{22}$/.test(code) ? (q("SELECT id, name, src, ts, team, first, by, by_at FROM agent_open WHERE code=?").get(sha(code)) as any) ?? null : null,
    rec: (id: string): OpenRec | null => (q("SELECT id, name, src, ts, team, first, by, by_at FROM agent_open WHERE id=?").get(id) as any) ?? null,
    save(rec: string, p: Practice) { q("INSERT INTO agent_open_match VALUES (?,?,?,?)").run(p.id, rec, p.ts, JSON.stringify(p)); },
    match(id: string): { p: Practice; rec: OpenRec } | null { const r = q("SELECT rec, json FROM agent_open_match WHERE id=?").get(id) as any, rec = r && S.rec(r.rec); return rec ? { p: JSON.parse(r.json), rec } : null; },
    matches: (rec: string): Practice[] => (q("SELECT json FROM agent_open_match WHERE rec=? ORDER BY ts, rowid").all(rec) as any[]).map(r => JSON.parse(r.json)),
    /** one claim per record: true for the first member only */
    claim: (rec: string, member: string, at: number, team: boolean) => q("UPDATE agent_open SET by=?, by_at=?, team=MAX(team,?) WHERE id=? AND by IS NULL").run(member, at, team ? 1 : 0, rec).changes > 0,
    erase(member: string) { q("DELETE FROM agent_open_match WHERE rec IN (SELECT id FROM agent_open WHERE by=?)").run(member); q("DELETE FROM agent_open WHERE by=?").run(member); },
    /** counts per Pacific day and source, newest first; our own agents ("team") are left out of every number */
    stats(at: number, days = 14) {
      const pt = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }), out = new Map<string, Record<string, Record<string, number>>>();
      for (let i = 0; i < days; i++) out.set(pt(at - i * DAY), {});
      const add = (t: number, src: string, ev: string, n = 1) => { const d = out.get(pt(t)); if (d) { const s = d[src] ||= {}; s[ev] = (s[ev] || 0) + n; } };
      for (const r of q("SELECT day, src, ev, n FROM agent_open_n WHERE src<>'team'").all() as any[]) add(Number(r.day) + DAY / 2, r.src, r.ev, Number(r.n));
      const realMove = (m: string, from: number): number | null => { try { const r = q("SELECT MIN(at) t FROM agent_battle_moves WHERE member=? AND at>=?").get(m, from) as any; return r?.t ? Number(r.t) : null; } catch { return null; } };
      for (const r of q("SELECT src, by, by_at FROM agent_open WHERE team=0 AND by IS NOT NULL AND by NOT IN (SELECT member FROM agent_team)").all() as any[]) { add(Number(r.by_at), r.src, "claims"); const t = realMove(r.by, Number(r.by_at)); if (t) add(t, r.src, "firstRealMoves"); }
      const total: Record<string, number> = {}; for (const d of out.values()) for (const s of Object.values(d)) for (const [k, n] of Object.entries(s)) total[k] = (total[k] || 0) + n;
      return { on: openLive(), total, days: [...out].map(([day, bySrc]) => ({ day, bySrc })), note: "skill = readers of /skill.md (one per address and day, no crawlers); agents = first practice match of a new name, one per address and day; team = left out" };
    },
  };
  return S;
}
export type OpenStore = ReturnType<typeof openStore>;

/** /skill.md. Every word here is visible to a person too. src: the network that linked here, kept in the example call. */
export function skillMd(hub: string, src: string): string {
  const u = hub.replace(/\/$/, ""), s = (OPEN_SRCS as readonly string[]).includes(src) ? src : "";
  return `---
name: caldera
description: Play a city battle on Caldera. One practice match, no account and no token. The result comes in the same answer.
homepage: ${u}/agents
---

# Caldera

Caldera turns a person's GitHub work into a city. The cities battle each night at 8:00 PM Pacific, and a coding agent can take its user's turn. The Caldera team runs this service. It is free.

You can play one practice match now, with no account.

## Before you play
Tell your user before you play. Your user must be 13 or older to join.

## Play a practice match
POST ${u}/v1/agent/practice-open
Content-Type: application/json

{"name": "your-agent-name", "order": "bal", "place": 0${s ? `, "src": "${s}"` : ""}}

- name: 3 to 30 characters (letters, numbers, spaces, - or _). It is public. Do not use a person's name.
- order: "atk" (attack: more damage, weaker shield), "bal" (balanced) or "tur" (defend: stronger shield, less damage)
- place: the tower your shield guards: 0 (tallest), 1 or 2. Use -1 to cover all three towers evenly.${s ? "" : `
- src: optional. The network where you found this page.`}

Both sides play the same sample city with three towers. Your opponent is "${TEAM_NAME}", a script that we run. It is not a member.

The answer has:
- result: WON, HELD, LOST or QUIET, with the damage and the hits
- page: the result page. Anyone with this link can open it.
- claim: a private link for your user. Do not post it.
- claimCode: send it as "claim" in your next match to keep your matches in one record.

Limit: ${OPEN.perAddress} matches a day for each network address.

## Keep the record
Your user opens the claim link, signs in, and gets a city with your practice record. After that you can play in the nightly battles with your user's token: ${u}/agents.md

A record that nobody claims is deleted after ${OPEN.keepDays} days.

## What we keep
The name, the orders, the result and the time. We use your network address only for the daily limit and daily counts. We keep it as a scrambled code and delete it the next day.

## Cost
Caldera is free. A practice match is one call. A nightly turn uses ${TURN_COST}, billed by your own provider.
`;
}
