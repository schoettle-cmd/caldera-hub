/**
 * Sign up with email, and let your AI write it: for people who use ChatGPT or Claude but not GitHub or Obsidian.
 *
 * 1. /start: copy a prompt into any AI, paste back the profile it writes, give an email address.
 * 2. We email a one-time link; opening it publishes the page and signs them in (the hub holds their key, as it does for
 *    GitHub sign-ups).
 * 3. Updates: Settings has a "What's new?" prompt; the answer pasted back updates the page and grows the city. A weekly
 *    email nudge (opt-out) brings the prompt back when they haven't updated in 7 days.
 *
 * The city: each project is a building; every update that mentions it adds to it (taller over time); projects mentioned
 * this week have lit windows, today a crane. The website snippet (live visitors) works for these pages too.
 * New email pages stay out of People and the world map for 3 days, or until someone follows them (spam).
 */
import type http from "node:http";
import { trackTag } from "./hookpin.js";
import { SETTINGS_CSS } from "./settings";
import { fleetSettingsRow, FLEET_SETTINGS_JS } from "./fleet";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import * as C from "@caldera/core";
import { renderProfile, type ProfileData } from "../../../../caldera/packages/plugin/src/render";
import { cityData, type CityRepo } from "../../../../caldera/packages/plugin/src/city";
import { cleanImage } from "./images";
import { type Typed, type Kind, type SignupKind, okKind, typedProjects, typedIndex, typedEditor, typedSignupForm, applyTyped, list, newId } from "./typed";
import { TYPE_LIMITS } from "./join";
import { isTestAddress } from "./own";
import { LIMIT_TITLE, LIMIT_TEXT, type SignupLimit } from "./signuplimit";

const DAY = 86_400_000;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const okEmail = (e: string) => /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(e) && e.length <= 200;
const okUrl = (u: string) => /^https?:\/\/[^\s"'<>]+$/i.test(u) && u.length <= 300;

/** What a profile block can say. Every field is optional; an update block replaces what it contains and adds to the log. */
export interface Profile extends Typed {
  name?: string; headline?: string; about?: string; location?: string; role?: string;
  links?: [string, string][]; now?: string[]; topics?: string[];
  projects?: { name: string; status: string; url: string; about: string }[];
  timeline?: [string, string][];
  /** an update's "this week" lines: [project, what happened] */
  worked?: [string, string][];
  /** a city built from a public GitHub account named at sign-up (Mike 2026-11-02: developers won't connect GitHub). Unverified:
   *  never in `links`, so it can't count as a claim on that account or block the real owner's sign-up (github.ts claimants). */
  ghPublic?: { login: string; city: any; fetched: string };
  /** made with Continue with Google: shows the "Make your page richer" card */ via?: "google";
}
const LIST_KEYS = ["links", "now", "projects", "timeline", "topics", "worked_on", "worked on"];

/** Read the block an AI wrote (forgiving: code fences, bullets, bold keys, extra chatter around it). */
export function parseProfile(raw: string): Profile {
  const text = String(raw || "").slice(0, 20_000).replace(/```[a-z]*\n?/gi, "").replace(/\r/g, "");
  const p: Profile = {}; let cur = "";
  const lists: Record<string, string[]> = {};
  for (let line of text.split("\n")) {
    line = line.replace(/\*\*/g, "").trimEnd(); if (!line.trim()) continue;
    const item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (item && cur) { (lists[cur] = lists[cur] || []).push(item[1].trim()); continue; }
    const kv = line.match(/^\s*([A-Za-z][A-Za-z _]{1,20}):\s*(.*)$/);
    if (!kv) { if (cur === "about" && p.about) p.about = clean(p.about + " " + line, 1200); continue; }
    const key = kv[1].trim().toLowerCase(), val = kv[2].trim();
    cur = key === "summary" || key === "bio" ? "about" : key === "worked on" ? "worked_on" : key;
    if (LIST_KEYS.includes(key) || key === "worked_on") { if (val && key === "topics") lists.topics = val.split(/[,;]/); continue; }
    if (key === "name") p.name = clean(val, 80);
    else if (key === "headline" || key === "tagline") p.headline = clean(val, 160);
    else if (key === "about" || key === "summary" || key === "bio") p.about = clean(val, 1200);
    else if (key === "location" || key === "based") p.location = clean(val, 60);
    else if (key === "role" || key === "title") p.role = clean(val, 80);
  }
  const split = (s: string) => s.split("|").map(x => clean(x, 300));
  if (lists.links) p.links = lists.links.map(split).map(([a, b]) => okUrl(b || "") ? [a.slice(0, 40), b] as [string, string] : okUrl(a || "") ? [a.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40), a] as [string, string] : null).filter(Boolean).slice(0, 12) as [string, string][];
  if (lists.now) p.now = lists.now.map(x => clean(x, 200)).filter(Boolean).slice(0, 6);
  if (lists.topics) p.topics = lists.topics.map(x => clean(x, 32)).filter(Boolean).slice(0, 12);
  if (lists.projects) p.projects = lists.projects.map(split).map(([name, status = "", url = "", about = ""]) => {
    if (okUrl(status) && !okUrl(url)) [status, url, about] = ["", status, url];   // "Name | https://... | about"
    return { name: clean(name, 60), status: clean(status, 60), url: okUrl(url) ? url : "", about: clean(about, 200) }; }).filter(x => x.name).slice(0, 12);
  if (lists.timeline) p.timeline = lists.timeline.map(x => { const [y, ...r] = x.split("|"); return [clean(y, 12), clean(r.join("|"), 300)] as [string, string]; }).filter(([y, t]) => y && t).slice(0, 30);
  if (lists.worked_on) p.worked = lists.worked_on.map(x => { const [a, ...r] = x.split("|"); return [clean(a, 60), clean(r.join("|"), 200)] as [string, string]; }).filter(([a]) => a).slice(0, 12);
  return p;
}

export const START_PROMPT = `Help me make my profile page on Caldera (caldera.social), a social network for people who build things. Use what you already know about me from our conversations; ask me up to 5 short questions only for what you can't fill in. Then reply with ONLY this block, filled in, nothing before or after it. Leave out any line you have nothing true for. Don't invent anything, and keep private things private (no addresses, phone numbers, salaries or anything about other people).

name: <my name>
headline: <one line: what I do or build>
about: <two or three sentences about me, in the first person>
location: <city, optional>
now:
- <something I'm working on right now>
- <another>
projects:
- <Project name> | <status: idea, building, live> | <https://link if there is one> | <one line about it>
timeline:
- <year> | <a milestone> | <one line of detail>
links:
- <Label> | <https://...>
topics: <5 to 8 topics, comma separated>`;

export const UPDATE_PROMPT = `Help me update my Caldera profile (caldera.social) with what's new. Ask me what I worked on this week if you don't already know, then reply with ONLY this block, filled in, nothing before or after it. Leave out any line you have nothing true for, and don't invent anything.

now:
- <what I'm working on right now>
worked_on:
- <Project name> | <what I did on it this week>
projects:
- <Project name> | <status> | <https://link> | <one line about it>   (only new projects or changes)
headline: <only if it changed>`;

export interface EmailCtx {
  /** the Orpheus tie card under Congratulations: HTML once per member (tie.ts), "" after */
  tie?: (owner: string, at: "settings" | "email") => string;
  /** the Orpheus row on Settings (FLEET.md piece 6): the member's link, fleet null = not linked */
  orpheus?: (owner: string) => { handle: string; fleet: { founding: boolean } | null } | null;
  q: (sql: string) => any; seal: (s: string) => string; unseal: (s: string) => string;
  accept: (e: C.Envelope) => { status: number; body: any };
  dataDir: string; publicUrl: string; reserved: Set<string>;
  /** token call for Google sign-in (tests fake it) */ googleFetch: typeof fetch;
  /** Agency Super: keep a creator's click with the address the sign-up link goes to (agencysuper.ts) */ asRemember?: (req: http.IncomingMessage, email: string) => void;
  /** sign-up flow counts (flows.ts) */ flows?: { start: (req: http.IncomingMessage, m: "google" | "email", door: string) => void; fail: (req: http.IncomingMessage, m: "google" | "email") => void; ok: (req: http.IncomingMessage, m: "google" | "email", owner: string, created: boolean) => void; firstValue: (owner: string) => void; door: (req: http.IncomingMessage, url?: URL) => string };
  byHandle: (h: string) => any; profile: (id: string) => any;
  startOwner: (id: string) => string; memberOf: (req: http.IncomingMessage) => string | null;
  sameOrigin: (req: http.IncomingMessage) => boolean; allowNewProfile: (req: http.IncomingMessage) => boolean; /** new accounts per browser (signuplimit.ts) */ browserLimit: SignupLimit;
  tooMany: (key: string, max: number, windowMs?: number) => boolean;
  note: (m: { to: string; subject: string; title: string; html: string; text: string; headers?: Record<string, string>; src?: string }) => Promise<boolean>;
  page: (res: http.ServerResponse, status: number, title: string, body: string) => void;
  hasFollower: (id: string) => boolean;
  /** "Show me on my city's page" (citypage.ts): the Settings form and its save */
  cityPref?: { form: (owner: string) => string; set: (owner: string, place: string, on: boolean, req?: any, ask?: string | null) => string | null };
  /** remember the confirmed address so message alerts and the daily summary can reach them */
  rememberEmail: (owner: string, email: string) => void;
  /** count a sign-up funnel step (funnel.ts) */
  track?: (req: http.IncomingMessage, step: "confirm-open" | "form-submit" | "email-created" | "google-signin" | "gh-return" | "ghe-open" | "ghe-sent" | "typed-form" | "typed-sent" | "typed-bot" | "connect_source_card_shown" | "connect_source_card_click" | "google_start" | "google_return" | "door-email" | "door-designer" | "door-business", detail?: string, owner?: string) => void;
  /** delete the member and everything tied to them (the hub's own erase) */
  eraseProfile: (id: string) => void;
  onPublished?: (id: string, created: boolean) => void;
  /** a live GitHub or Obsidian member who owns this address (confirmed or verified): never make them a second page */
  memberByEmail?: (email: string) => { id: string; handle: string } | null;
  /** email that member the way back into their own page ("You already have a Caldera page") */
  mailExisting?: (member: { id: string; handle: string }, email: string, back: string, inv: string) => Promise<boolean>;
  /** credit the member whose invite brought a new page; returns the inviter's id */
  recordReferral?: (invitee: string, inviterHandle: unknown, via: string) => string | null;
  /** the public GitHub read behind /gh/<login> */
  ghRead?: (login: string, req?: http.IncomingMessage) => Promise<{ ok: true; p: { org?: boolean; login: string; name: string; city: any; fetched: string } } | { ok: false; why: string }>;
  /** a member already verified as this GitHub login */
  ghMember?: (login: string) => string | null;
  /** has this page proved it owns a GitHub account (gh_links)? */
  ghVerified?: (id: string) => boolean;
}

export const GOOGLE_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5z"/><path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.6 14.7a7.2 7.2 0 0 1 0-4.600v-3H1.8a12 12 0 0 0 0 10.6l3.8-3z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.2.6 4.400 1.700l3.300-3.300A12 12 0 0 0 1.8 7.1l3.8 3C6.5 6.8 9 4.8 12 4.8z"/></svg>`;

export function emailPages(c: EmailCtx) {
  const { q } = c, pub = c.publicUrl.replace(/\/$/, "");
  q(`CREATE TABLE IF NOT EXISTS email_accounts (profile_id TEXT PRIMARY KEY, handle TEXT, email_hash TEXT UNIQUE, email_sealed TEXT, key_sealed TEXT,
      content TEXT, log TEXT, created TEXT, updated TEXT, nudged TEXT, nudge_off INTEGER DEFAULT 0)`).run();
  q(`CREATE TABLE IF NOT EXISTS email_pending (token_hash TEXT PRIMARY KEY, email_sealed TEXT, content TEXT, expires INTEGER, ts TEXT)`).run();
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
  // Attach Obsidian: a page moves into the owner's vault. Until the plugin confirms it saved the key the hub keeps hosting, so a lost reply can't orphan a page;
  // after that the hub's copy of the key is gone and the row only says who the address belongs to.
  try { q("ALTER TABLE email_accounts ADD COLUMN claimed TEXT").run(); } catch { /* already there */ }
  try { q("ALTER TABLE email_accounts ADD COLUMN nudge_tok TEXT").run(); } catch { /* already there */ }   // one-click "stop the weekly reminder" link (mail guard: marketing needs List-Unsubscribe)
  /** the weekly reminder's one-click off link for this page (token made on first use) */
  const nudgeOffUrl = (a: any): string => {
    let t = a.nudge_tok as string | null;
    if (!t) { t = crypto.randomBytes(18).toString("base64url"); q("UPDATE email_accounts SET nudge_tok=? WHERE profile_id=?").run(t, a.profile_id); a.nudge_tok = t; }
    return `${pub}/v1/email/nudge-off?t=${t}`;
  };
  q("CREATE TABLE IF NOT EXISTS page_claims (code_hash TEXT PRIMARY KEY, profile_id TEXT, expires INTEGER, opened INTEGER)").run();
  // daily feature caldera-connect-source-home (11-29): the home card "Connect a source"; first Not now hides it 3 days, the second for good
  q("CREATE TABLE IF NOT EXISTS connect_card (profile_id TEXT PRIMARY KEY, dismissed INTEGER, until INTEGER)").run();
  q("CREATE TABLE IF NOT EXISTS connect_seen (profile_id TEXT PRIMARY KEY, first INTEGER, last INTEGER, views INTEGER)").run();   // the weekly read (rule 13 e)
  const acctOf = (id: string | null) => id ? q("SELECT * FROM email_accounts WHERE profile_id=? AND claimed IS NULL").get(id) as any : null;

  const handleFor = (name: string, email: string) => {
    let h = (name || email.split("@")[0]).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 26) || "member";
    if (h.length < 2) h += "-x";
    const free = (x: string) => !c.reserved.has(x) && !c.byHandle(x) && !q("SELECT 1 FROM email_accounts WHERE handle=?").get(x) && !q("SELECT 1 FROM gh_accounts WHERE handle=?").get(x);
    if (free(h)) return h;
    for (let i = 2; i < 100; i++) if (free(`${h}-${i}`)) return `${h}-${i}`;
    return h + "-" + crypto.randomBytes(2).toString("hex");
  };

  /** merge an update into the stored profile: fields it has replace, projects merge by name, "worked on" goes to the log */
  function merge(old: Profile, up: Profile): Profile {
    const out: Profile = { ...old };
    for (const k of ["name", "headline", "about", "location", "role", "links", "now", "topics", "timeline"] as const) if (up[k] !== undefined && (Array.isArray(up[k]) ? (up[k] as any[]).length : up[k])) (out as any)[k] = up[k];
    if (up.projects?.length) { const byName = new Map((old.projects || []).map(p => [p.name.toLowerCase(), p]));
      for (const p of up.projects) byName.set(p.name.toLowerCase(), { ...(byName.get(p.name.toLowerCase()) || {}), ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) } as any);
      out.projects = [...byName.values()].slice(0, 16); }
    return out;
  }

  // the member's uploaded photo (Mike 2026-10-29, Kim Kistler: email accounts had no way to add one). Kept outside the page
  // folder so every rebuild picks it up, same as GitHub sign-ups.
  const photoDir = (id: string) => path.join(c.dataDir, "uploads", "email", id.replace(/[^A-Za-z0-9]/g, "_"));
  const photoOf = (id: string): { file: string; ext: string } | null => { for (const ext of ["jpg", "png", "webp"]) { const f = path.join(photoDir(id), `photo.${ext}`); if (fs.existsSync(f)) return { file: f, ext }; } return null; };
  /** build and publish the page and city from what they've told us */
  /** spam: a new email page is listed after 3 days, or once someone follows it */
  const mayList = (acct: any, now = Date.now()) => Date.parse(acct.created) < now - 3 * DAY || c.hasFollower(acct.profile_id);
  const isListed = (id: string) => { const pr = c.profile(id); try { return !!pr && JSON.parse(pr.manifest).body?.listed !== false; } catch { return false; } };
  function publish(acct: any): string {
    const pr: Profile = JSON.parse(acct.content || "{}"), log: { ts: string; project: string; what: string }[] = JSON.parse(acct.log || "[]");
    if (acct.claimed || !acct.key_sealed) return;   // lives in a vault now
    const id = JSON.parse(c.unseal(acct.key_sealed)) as C.Identity, handle = acct.handle as string, name = pr.name || handle, now = Date.now();
    // the city: one building per project; every logged mention adds to it
    const tp = typedProjects(pr), projects = [...(tp || pr.projects || [])];
    for (const l of log) if (!projects.some(p => p.name.toLowerCase() === l.project.toLowerCase())) projects.push({ name: l.project, status: "", url: "", about: "" });
    const weekIx = (ts: string) => 11 - Math.floor((now - Date.parse(ts)) / (7 * DAY));
    const repos: CityRepo[] = projects.slice(0, 24).map(p => {
      const mine = log.filter(l => l.project.toLowerCase() === p.name.toLowerCase()), weeks = Array(12).fill(0);
      for (const l of mine) { const w = weekIx(l.ts); if (w >= 0 && w < 12) weeks[w] += 3; }
      const last = mine.map(l => l.ts).sort().pop();
      return { name: p.name, project: p.name, public: true, language: p.status || "Project", commits: 4 + mine.length * 6, weeks, week: weeks[11],
        today: mine.filter(l => now - Date.parse(l.ts) < DAY).length, pushed: last || acct.created, created: acct.created, size: 1, url: p.url || undefined, description: p.about || undefined };
    });
    const ghp = pr.ghPublic, ghOk = !!ghp && !!c.ghVerified?.(acct.profile_id);
    const city = ghp?.city || (repos.length ? cityData(repos, () => ({ n: 0, paths: [] }), new Date().toISOString()) : undefined);
    const props: [string, string][] = ([["Based", pr.location || ""], ["Role", pr.role || ""], ["GitHub", ghp ? `@${ghp.login}${ghOk ? "" : ", unverified, from a public URL"}` : ""], ["On Caldera since", String(acct.created).slice(0, 10)]] as [string, string][]).filter(x => x[1]);
    const updates = log.slice(-60);
    const daily = Array.from({ length: 30 }, (_, i) => { const d = new Date(now - (29 - i) * DAY).toISOString().slice(0, 10);
      return { date: d, counts: { meetings: 0, emails: 0, prompts: 0, commits: 0, notes: updates.filter(u => u.ts.slice(0, 10) === d).length, docs: 0 } as any }; });
    const p: ProfileData = {
      name, handle, headline: pr.headline || "", theme: "dark", links: pr.links || [], properties: props,
      sections: { journal: false, scoreboard: false, properties: props.length > 0, numbers: false, topics: !!pr.topics?.length, notes: false, asks: false, social: true, links: !!pr.links?.length, sidebar: true, rail: false, city: !!city, timeline: !!pr.timeline?.length },
      stats: { notes: 0, words: 0, links: 0, activeDays: new Set(updates.map(u => u.ts.slice(0, 10))).size }, topics: (pr.topics || []).map(t => [t, 1] as [string, number]), daily, publicNotes: [], asks: [], offers: [],
      updated: acct.updated || new Date().toISOString(), hub: pub, summary: pr.about || undefined, now: pr.now?.length ? pr.now : undefined,
      timeline: pr.timeline?.length ? pr.timeline : undefined,
      projects: tp ? undefined : (pr.projects || []).map(x => ({ name: x.name, status: x.status || x.about, url: x.url || "", commits: log.filter(l => l.project.toLowerCase() === x.name.toLowerCase()).length || undefined })),
      city, source: "Caldera",
    } as ProfileData;
    const ph = photoOf(acct.profile_id); if (ph) { p.avatar = `img/photo.${ph.ext}`; p.icon = p.avatar; }
    const files = renderProfile(p) as Record<string, any>;
    if (ph) files[p.avatar!] = fs.readFileSync(ph.file);
    if (ghp && !ghOk && typeof files["city.html"] === "string") files["city.html"] = files["city.html"].replace(/<body([^>]*)>/, `<body$1><div style="padding:8px 14px;background:#2E2B3A;color:#ECE9F2;font:13px/1.4 'IBM Plex Sans',Arial,sans-serif;text-align:center">Unverified city. Built from the public GitHub URL for @${esc(ghp.login)}, given by this page's owner.</div>`);
    if (pr.kind && typeof files["index.html"] === "string") {   // Designer / Business: their colors, sections and images
      files["index.html"] = typedIndex(files["index.html"], pr);
      for (const w of pr.work || []) for (const im of w.images) { const f = path.join(photoDir(acct.profile_id), "work", im); if (fs.existsSync(f)) files[`img/work/${im}`] = fs.readFileSync(f); }
      for (const co of pr.companies || []) if (co.logo) { const f = path.join(photoDir(acct.profile_id), "logos", co.logo); if (fs.existsSync(f)) files[`img/logos/${co.logo}`] = fs.readFileSync(f); }
    }
    const listed = mayList(acct, now) || isListed(acct.profile_id);   // once listed, a page stays listed
    const manifest = C.sign(id, "profile.manifest", { name, handle, boxKey: id.boxPublic, headline: p.headline, links: p.links, sections: Object.keys(p.sections).filter(k => (p.sections as any)[k]),
      stats: p.stats, topics: (pr.topics || []).map(t => [t, 1]), asks: [], offers: [], listed, page: "index.html", updated: p.updated, hosted: "email", ...(ph ? { photos: { avatar: p.avatar } } : {}) });
    const r = c.accept(manifest); if (r.status !== 200) throw new Error(r.body?.error || "couldn't publish");
    const dir = path.join(c.dataDir, "profiles", handle);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
    for (const [k, v] of Object.entries(files)) { const f = path.join(dir, path.normalize(k)); if (!f.startsWith(dir + path.sep)) continue; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, v); }
    fs.writeFileSync(path.join(dir, "caldera.json"), JSON.stringify(manifest));
    // live visitors: one site key per project, so the website snippet works for these cities too
    const have = new Set((q("SELECT project FROM traffic_sites WHERE owner=?").all(id.id) as any[]).map(x => x.project));
    for (const d of city?.districts || []) if (!have.has(d.name)) q("INSERT INTO traffic_sites VALUES (?,?,?,?,?,?)").run(crypto.randomBytes(8).toString("hex"), id.id, d.name, 1, crypto.randomBytes(18).toString("hex"), new Date().toISOString());
    return `${pub}/@${handle}/`;
  }

  // ------------------------------------------------------------------ pages
  const STYLE = `<style>.ep{max-width:720px;margin:0 auto;padding:28px 16px 64px}.ep h1{font-family:'Source Serif 4',Georgia,serif;font-size:clamp(1.6rem,3vw,2.2rem);margin:0 0 6px}.ep .lede{color:var(--text-muted);margin:0 0 20px}
.ep .card{background:var(--bg-raised);border:1px solid var(--line);border-radius:14px;padding:18px;margin:14px 0}.ep .n{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--accent);color:#fff;font-weight:700;font-size:13px;margin-right:8px}
.ep h2{font-size:1.05rem;margin:0 0 8px;display:flex;align-items:center}.ep pre{white-space:pre-wrap;font:12.5px/1.5 'IBM Plex Mono',monospace;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:12px;max-height:180px;overflow:auto;margin:8px 0}
.ep textarea,.ep input[type=email]{width:100%;box-sizing:border-box;font:14px/1.5 'IBM Plex Mono',monospace;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:10px}.ep textarea{min-height:200px}
.ep input[type=email]{font-family:inherit;font-size:15px}.ep .mut{color:var(--text-muted);font-size:13.5px}.ep .err{color:#E5484D}.ep .ok{color:#3FB97F}.ep .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px}
.ep button.btn{cursor:pointer}
.ep .card.tie{position:relative;background:transparent;padding:14px 52px 14px 16px}.ep .tie h2{font-size:.95rem;margin:0 0 4px;color:var(--text)}.ep .tie p{margin:0;max-width:62ch}.ep .tie .row{gap:8px 12px}.ep .tie .btn{min-height:40px}.ep .tie .fine{font-size:12.5px}
.ep .tie-x{position:absolute;top:4px;right:4px;width:40px;height:40px;padding:0;border:0;border-radius:8px;background:none;color:var(--text-muted);font:400 18px/1 Arial,sans-serif;cursor:pointer}.ep .tie-x:hover{color:var(--text-strong)}</style>`;
  const copyJs = `<script>document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var t=document.getElementById(b.getAttribute('data-copy')).textContent;var done=function(){var o=b.textContent;b.textContent='Copied';setTimeout(function(){b.textContent=o},1600)};try{navigator.clipboard.writeText(t).then(done,function(){prompt('Copy this',t)})}catch(e){prompt('Copy this',t)}})})</script>`;

  function startPage(res: http.ServerResponse, msg = "", text = "", email = "", back = "", inv = "") {
    const to = back.match(/^\/messages\/@([a-z0-9-]+)$/)?.[1] || "";
    c.page(res, msg.startsWith("ok:") ? 200 : 200, "Sign up with email", `${STYLE}<main class="ep"><h1>Make your page with ChatGPT or Claude</h1>
<p class="lede">No GitHub or Obsidian needed. Your AI writes your profile; you paste it here and confirm your email. Change anything later the same way.</p>
${googleClient() ? `<p><a rel="nofollow" class="btn ghost" href="/auth/google${back || inv ? `?${[back ? `back=${encodeURIComponent(back)}` : "", inv ? `invite=${encodeURIComponent(inv)}` : ""].filter(Boolean).join("&")}` : ""}" style="display:inline-flex;align-items:center;gap:8px">${GOOGLE_ICON}Continue with Google</a></p>` : ""}
${to ? `<p class="ok" role="status">Make your page, confirm your email, and you go straight to your conversation with <b>@${esc(to)}</b>. Already on Caldera? Enter just your email below for a sign-in link.</p>` : ""}
${msg ? `<p class="${msg.startsWith("ok:") ? "ok" : "err"}" role="status">${esc(msg.replace(/^ok:/, ""))}</p>` : ""}
<section class="card"><h2><span class="n">1</span>Copy this prompt into ChatGPT, Claude or any AI</h2><pre id="p-start">${esc(START_PROMPT)}</pre><div class="row"><button type="button" class="btn small" data-copy="p-start">Copy the prompt</button><span class="mut">It works best in a chat that already knows you.</span></div></section>
<form method="post" action="/start" class="card">${back ? `<input type="hidden" name="back" value="${esc(back)}">` : ""}${inv ? `<input type="hidden" name="invite" value="${esc(inv)}">` : ""}<h2><span class="n">2</span>Paste what it writes back</h2>
<label class="mut" for="pt">The block that starts with "name:"</label><textarea id="pt" name="text" maxlength="20000" placeholder="name: ...">${esc(text)}</textarea>
<h2 style="margin-top:16px"><span class="n">3</span>Your email</h2><input type="email" name="email" autocomplete="email" required placeholder="you@example.com" value="${esc(email)}">
<p class="mut">We send one link to confirm. Open it and your page goes live. No password.</p>
<div class="row"><button class="btn" type="submit">Make my page</button><span class="mut">By continuing you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</span></div></form>
<p class="mut">Already made your page this way? Enter just your email above (leave the box empty) and we send a sign-in link. Use GitHub? <a rel="nofollow" href="/auth/github${back || inv ? `?${[back ? `back=${encodeURIComponent(back)}` : "", inv ? `invite=${encodeURIComponent(inv)}` : ""].filter(Boolean).join("&")}` : ""}">Sign up with GitHub</a> instead: your repos become your city.</p></main>${copyJs}`);
  }

  let richerPreview = false, richerObsidian = false, skipRicher = false;   // this request: ?gf=1, and whether Connect Obsidian is on
  /** After a Google sign-up: what connecting adds, one main action. Obsidian attaches by a CAL-P- code when the obsidian switch is on (else "Coming soon"). */
  const ghLoginOf = (id: string) => { try { return (q("SELECT login FROM gh_links WHERE profile_id=? ORDER BY ts DESC LIMIT 1").get(id) as any)?.login || ""; } catch { return ""; } };
  function richerCard(acct: any, pr: Profile) {
    const verified = !!c.ghVerified?.(acct.profile_id), linkBack = `/auth/github?back=${encodeURIComponent(`/@${acct.handle}/`)}`;
    const row = (t: string, d: string, act: string) => `<div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding:10px 0;margin:0;gap:6px 10px"><div style="flex:1 1 220px;min-width:0"><b>${t}</b><br><span class="mut">${d}</span></div><div style="flex:none">${act}</div></div>`;
    const city = pr.ghPublic ? `Verify @${esc(pr.ghPublic.login)} so your city counts as yours. Read-only.` : "Your repos become your city. Read-only.";
    return `<section class="card" id="richer"><h2>Now make it official</h2><p class="mut">Connect GitHub and Obsidian. Optional, any time.</p>
${verified ? row("GitHub", `Connected as @${esc(ghLoginOf(acct.profile_id) || "your account")}. Your public repos are your city.`, `<a class="btn small" href="/@${esc(acct.handle)}/city.html">View city</a> <a rel="nofollow" class="btn small ghost" href="${linkBack}">Reconnect</a>`) : row("GitHub", city, `<a rel="nofollow" class="btn small" href="${linkBack}">Connect GitHub</a>`)}
${pr.kind ? "" : row("Your AI", "ChatGPT or Claude writes your About, projects and links.", `<a class="btn small ghost" href="#update">Write it</a>`)}
${row("Agents", "Let an AI agent post updates to the Feed.", `<a class="btn small ghost" href="/settings/agents">Set up</a>`)}
${pr.kind ? row("Obsidian", richerObsidian ? "Your notes and journal on your page. Not ready for this kind of page yet." : "Your notes and daily journal on your page. This page moves into your vault and stays at the same address.", `<span class="mut">Coming soon</span>`)
  : richerObsidian ? row("Obsidian", "Your notes and journal on your page. It moves into your vault; you edit it there. Same address.", `<form method="post" action="/settings/obsidian" style="margin:0"><button class="btn small ghost" type="submit">Connect Obsidian</button></form>`)
  : row("Obsidian", "Your notes and daily journal on your page. This page moves into your vault and stays at the same address.", `<span class="mut">Coming soon</span>`)}<p style="margin:10px 0 0;text-align:right"><a class="mut" href="/@${esc(acct.handle)}/">Skip for now</a></p></section>`;
  }
  function settingsPage(res: http.ServerResponse, acct: any, msg = "", firstEmail = false) {
    const pr: Profile = JSON.parse(acct.content || "{}"), log: any[] = JSON.parse(acct.log || "[]"), last = log.length ? log[log.length - 1].ts : acct.updated;
    if (!richerObsidian && obsidianOn(null)) richerObsidian = true;   // POST results render here too, not only the GET that sets it
    const richerShown = (pr.via === "google" || richerPreview) && !skipRicher, obsCard = richerObsidian && !pr.kind && !richerShown;   // one Obsidian action per screen
    c.page(res, 200, "Your page", `${STYLE}<main class="ep"><h1>Your page</h1>
<p class="lede"><a href="/@${esc(acct.handle)}/">caldera.social/@${esc(acct.handle)}</a> &middot; <a href="/@${esc(acct.handle)}/city.html">your city</a> &middot; last updated ${esc(String(last || "").slice(0, 10))}</p>
${msg === "ok:CONGRATS" ? `<section class="card" role="status" style="text-align:center;padding:22px 16px"><div style="font-size:30px;line-height:1" aria-hidden="true">&#127881;</div><h2 style="justify-content:center;margin:8px 0 4px">Congratulations, your account's created</h2><p class="mut" style="margin:0">Your page is live at <a href="/@${esc(acct.handle)}/">caldera.social/@${esc(acct.handle)}</a>${pr.ghPublic ? ", with your city" : ""}.</p></section>${c.tie?.(acct.profile_id, "settings") || ""}` : msg ? `<p class="${msg.startsWith("ok:") ? "ok" : "err"}" role="status">${esc(msg.replace(/^ok:/, ""))}</p>${firstEmail ? c.tie?.(acct.profile_id, "email") || "" : ""}` : ""}${(pr.via === "google" || richerPreview) && !skipRicher ? richerCard(acct, pr) : ""}${(pr.via === "google" || richerPreview) ? "" : pr.ghPublic && !c.ghVerified?.(acct.profile_id) ? `<section class="card" id="verify"><h2>Your city is unverified</h2><p class="mut">It comes from the public GitHub URL for <b>@${esc(pr.ghPublic.login)}</b>. It stays that way unless you sign in once with that GitHub account, which is read-only and optional.</p><a rel="nofollow" class="btn small" href="/auth/github?back=${encodeURIComponent(`/@${acct.handle}/`)}">Verify with GitHub</a></section>` : ""}${pr.kind ? typedEditor(pr, acct.handle) : ""}
${pr.kind ? "" : `<section class="card" id="update"><h2>What's new? Update your page in a minute</h2><p class="mut">Copy this into ChatGPT or Claude, then paste its answer below. Every project you mention grows its building in your city; this week's get lit windows.</p>
<pre id="p-up">${esc(UPDATE_PROMPT)}</pre><button type="button" class="btn small" data-copy="p-up">Copy the update prompt</button>
<form method="post" action="/settings/page" style="margin-top:12px"><input type="hidden" name="do" value="update"><textarea name="text" maxlength="20000" required placeholder="now:&#10;- ...&#10;worked_on:&#10;- Project | what I did"></textarea>
<div class="row"><button class="btn" type="submit">Update my page</button></div></form></section>
<section class="card"><h2>Rewrite the whole page</h2><p class="mut">Run the first prompt again and paste the full block: it replaces your name, headline, About, projects, timeline and links. Your city keeps its history.</p>
<pre id="p-start">${esc(START_PROMPT)}</pre><button type="button" class="btn small" data-copy="p-start">Copy the full prompt</button>
<form method="post" action="/settings/page" style="margin-top:12px"><input type="hidden" name="do" value="replace"><textarea name="text" maxlength="20000" required placeholder="name: ..."></textarea><div class="row"><button class="btn small" type="submit">Replace my page</button></div></form></section>
`}<section class="card" id="photo"><h2>Your photo</h2><div class="row" style="align-items:center;gap:14px">${photoOf(acct.profile_id) ? `<img src="/@${esc(acct.handle)}/img/photo.${photoOf(acct.profile_id)!.ext}?v=${Date.now()}" alt="" width="64" height="64" style="border-radius:50%;object-fit:cover;border:1px solid var(--line)">` : ""}
<label class="btn small" style="cursor:pointer">${photoOf(acct.profile_id) ? "Replace photo" : "Upload a photo"}<input type="file" accept="image/jpeg,image/png,image/webp" id="ph-in" style="display:none"></label><span class="mut" id="ph-st">JPG, PNG or WebP, up to 3 MB. Shows on your page and next to your messages.</span></div>
<script>(function(){var i=document.getElementById('ph-in'),st=document.getElementById('ph-st');i.addEventListener('change',function(){var f=i.files&&i.files[0];if(!f)return;if(f.size>3*1024*1024){st.textContent='That image is over 3 MB.';return;}st.textContent='Uploading\u2026';var r=new FileReader();r.onload=function(){fetch('/settings/photo',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({data:String(r.result).split(',')[1]})}).then(function(x){return x.json()}).then(function(j){if(j.ok){location.href='/settings?photo=1#photo'}else st.textContent=j.error||'Upload failed.'}).catch(function(){st.textContent='Upload failed.'})};r.readAsDataURL(f)})})();</script></section>
${c.cityPref ? c.cityPref.form(acct.profile_id) : ""}<section class="card"><h2>Weekly reminder</h2><form method="post" action="/settings/page"><input type="hidden" name="do" value="nudge"><label><input type="checkbox" name="on" ${acct.nudge_off ? "" : "checked"} onchange="this.form.submit()"> Email me the update prompt when I haven't updated in a week</label></form></section>
<section class="card"><h2>Make your city live</h2><p class="mut">Got a website? Put its line in your site's shared layout (or ask your AI to) and real visitors walk into that project's building as they arrive. Call <code>caldera('signup')</code> when someone signs up and the building lights up.</p>
${(q("SELECT key, project FROM traffic_sites WHERE owner=? ORDER BY project").all(acct.profile_id) as any[]).map(x => `<p class="mut" style="margin:10px 0 2px"><b>${esc(x.project)}</b></p><pre id="s-${esc(x.key)}">${esc(trackTag(pub, x.key))}</pre><button type="button" class="btn small ghost" data-copy="s-${esc(x.key)}">Copy</button>`).join("") || `<p class="mut">Add a project in an update and its snippet appears here.</p>`}
${obsCard ? "" : `<p class="mut" style="margin-top:12px">Use GitHub or Obsidian? Connecting them later fills your city from your real work.</p>`}</section>${obsCard ? `
<section class="card" id="obsidian"><h2>Use Obsidian?</h2><p class="mut" style="margin:0">Move this page into your vault. Same address. After that you edit it from Obsidian, not here.</p>
<form method="post" action="/settings/obsidian" class="row" style="margin-top:12px"><button class="btn small ghost" type="submit">Connect Obsidian</button></form></section>` : ""}
${(o => o ? `${SETTINGS_CSS}<div class="conn" id="connections">${fleetSettingsRow(o.handle, o.fleet)}</div>${FLEET_SETTINGS_JS}` : "")(c.orpheus?.(acct.profile_id))}
<section class="card"><h2>Delete my page</h2><form method="post" action="/settings/page" onsubmit="return this.querySelector('[name=sure]').checked"><input type="hidden" name="do" value="delete"><label class="mut"><input type="checkbox" name="sure"> I'm sure: delete my page, city, posts and messages, and forget my email</label> <button class="btn small ghost" type="submit">Delete</button></form></section>
<p class="mut"><b>Showing as:</b> ${esc(pr.name || acct.handle)}${pr.headline ? ` &middot; ${esc(pr.headline)}` : ""}. <a href="/signout">Sign out</a></p></main>${copyJs}`);
  }

  const form = async (req: http.IncomingMessage) => { const ch: Buffer[] = []; for await (const x of req) ch.push(x as Buffer); return new URLSearchParams(Buffer.concat(ch).toString("utf8").slice(0, 60_000)); };
  const ipKey = (req: http.IncomingMessage) => String(req.headers["x-real-ip"] || req.socket.remoteAddress || "?");

  // where to land after confirming (e.g. the conversation that asked for sign-up) and whose invite brought them
  const okBack = (v: unknown) => { const s0 = String(v || ""); return /^\/(world\?view=battle(?:#tonight)?|link\/orpheus|messages|messages\/@[a-z0-9-]+|messages\/groups(?:\/[a-z0-9-]+(?:\/[0-9a-f]{16})?)?|feed|people|world|settings\/agents|agents|agents\/i\/[A-Za-z0-9_-]{11}|agents\/claim\/[A-Za-z0-9_-]{22})$/.test(s0) ? s0 : ""; };
  const okInv = (v: unknown) => String(v || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 31);
  const carry = (back: string, inv: string) => `${back ? `&back=${encodeURIComponent(back)}` : ""}${inv ? `&invite=${encodeURIComponent(inv)}` : ""}`;

  // The address is proven (email link, or Google says it verified it): sign in to the page it belongs to, or make one.
  // keepPage: `pr` is only for a new page, never merged into an existing one.
  async function finishVerified(req: http.IncomingMessage, res: http.ServerResponse, email: string, pr: Profile, back: string, inv: string, opts: { keepPage?: boolean } = {}): Promise<boolean> {
      let acct = q("SELECT * FROM email_accounts WHERE email_hash=?").get(hash(email)) as any, created = false, browser = "";
      if (acct?.claimed) { c.flows?.ok(req, opts.keepPage ? "google" : "email", acct.profile_id, false); res.writeHead(302, { location: back || `/@${acct.handle}/`, "set-cookie": c.startOwner(acct.profile_id), "cache-control": "no-store" }); res.end(); return true; }   // moved to a vault: just sign in
      // the address became a GitHub or Obsidian member's after this link went out (or the link predates this check): the
      // link proves the address, so it signs in to THAT page; the pasted profile is only for email pages
      const other = acct ? null : c.memberByEmail?.(email) || null;
      if (other) {
        c.flows?.ok(req, opts.keepPage ? "google" : "email", other.id, false);
        res.writeHead(302, { location: back || `/@${other.handle}/`, "set-cookie": c.startOwner(other.id), "cache-control": "no-store" }); res.end(); return true;
      }
      if (!acct) {
        if (c.browserLimit.refuse(req, opts.keepPage ? "google" : "email")) { c.page(res, 429, LIMIT_TITLE, `${STYLE}<main class="ep"><h1>${LIMIT_TITLE}</h1><p>${LIMIT_TEXT}</p></main>`); return true; }
        if (!c.allowNewProfile(req)) { c.page(res, 429, "One moment", `${STYLE}<main class="ep"><h1>Lots of people are joining right now</h1><p>Open the link again in a minute.</p></main>`); return true; }
        const id = C.newIdentity(), handle = handleFor(pr.name || "", email), now = new Date().toISOString();
        q("INSERT INTO email_accounts (profile_id, handle, email_hash, email_sealed, key_sealed, content, log, created, updated) VALUES (?,?,?,?,?,?,?,?,?)")
          .run(id.id, handle, hash(email), c.seal(email), c.seal(JSON.stringify(id)), JSON.stringify(pr), "[]", now, now);
        acct = q("SELECT * FROM email_accounts WHERE profile_id=?").get(id.id); created = true; browser = c.browserLimit.made(req);
      } else if (Object.keys(pr).length && !opts.keepPage) {
        const merged = merge(JSON.parse(acct.content || "{}"), pr);
        q("UPDATE email_accounts SET content=?, updated=? WHERE profile_id=?").run(JSON.stringify(merged), new Date().toISOString(), acct.profile_id);
        acct = q("SELECT * FROM email_accounts WHERE profile_id=?").get(acct.profile_id);
      }
      c.rememberEmail(acct.profile_id, email);
      try { publish(acct); } catch (e: any) { c.page(res, 500, "Not yet", `${STYLE}<main class="ep"><h1>We couldn't publish your page</h1><p class="mut">${esc(e.message)}</p><p><a class="btn" href="/start">Try again</a></p></main>`); return true; }
      c.onPublished?.(acct.profile_id, created);
      c.flows?.ok(req, opts.keepPage ? "google" : "email", acct.profile_id, created);
      if (created) c.track?.(req, "email-created", opts.keepPage ? "google" + (pr.ghPublic ? "-gh" : pr.kind ? "-" + pr.kind : "") : pr.kind || (pr.ghPublic ? "gh" : inv ? "invite" : ""), acct.profile_id);
      if (created && opts.keepPage) q("UPDATE email_accounts SET nudge_off=1 WHERE profile_id=?").run(acct.profile_id);   // never asked for the weekly email; Settings can turn it on
      // joined from someone's invite (e.g. their Message button): credit them, and the new member follows them
      if (created && inv && inv !== acct.handle) try {
        const inviter = c.recordReferral?.(acct.profile_id, inv, /(?:^|;\s*)cal_tp=colleague/.test(String(req.headers.cookie || "")) ? "colleague" : "email");
        if (inviter) c.accept(C.sign(JSON.parse(c.unseal(acct.key_sealed)), "friend.request", { to: inviter, note: "I joined Caldera from your invite." }));
      } catch { /* best effort */ }
      const signedIn = [c.startOwner(acct.profile_id), ...(browser ? [browser] : [])];
      const hasCity = fs.existsSync(path.join(c.dataDir, "profiles", acct.handle, "city.html"));   // no repos yet: their page, not a 404
      if (created && !back && opts.keepPage) { res.writeHead(302, { location: "/settings?new=1", "set-cookie": signedIn, "cache-control": "no-store" }); res.end(); return true; }   // a Google sign-up has only a name so far
      if (created && pr.kind && !back) { res.writeHead(302, { location: `/settings?new=1#${pr.kind === "designer" ? "work" : "companies"}`, "set-cookie": signedIn, "cache-control": "no-store" }); res.end(); return true; }   // straight to adding their work
      res.writeHead(302, { location: back || `/@${acct.handle}/${hasCity ? "city.html" : ""}?welcome=1`, "set-cookie": signedIn, "cache-control": "no-store" }); res.end(); return true;
  }

  // "Continue with Google": name and email only (openid email profile), no access to mail. Client id + secret in data/google-oauth.json;
  // no file, no button and these routes say not found. What Google verified goes through the same path as the email link.
  const googleClient = (): { client_id: string; client_secret: string } | null => {
    try { const j = JSON.parse(fs.readFileSync(path.join(c.dataDir, "google-oauth.json"), "utf8")); return j.client_id && j.client_secret ? j : null; } catch { return null; }
  };
  // Google-first sign-up (Mike 2026-11-02): off until data/google-first.json says {"on":true} and the client exists. ?gf=1 previews one page.
  const googleFirst = (url?: URL | null) => { if (url?.searchParams.get("gf") === "1") return true; if (!googleClient()) return false; try { return JSON.parse(fs.readFileSync(path.join(c.dataDir, "google-first.json"), "utf8")).on === true; } catch { return false; } };
  // Connect Obsidian needs the plugin release that understands CAL-P- codes: separate flag {"obsidian":true}; ?gf=1 previews.
  const obsidianOn = (url?: URL | null) => { if (url?.searchParams.get("gf") === "1") return true; try { return JSON.parse(fs.readFileSync(path.join(c.dataDir, "google-first.json"), "utf8")).obsidian === true; } catch { return false; } };
  const GOOGLE_COOKIE = "cal_gs", googleRedirect = () => c.publicUrl.replace(/\/$/, "") + "/auth/google/callback";
  const googleCookie = (val: string, age: number) => `${GOOGLE_COOKIE}=${encodeURIComponent(val)}; Path=/auth/google; HttpOnly; SameSite=Lax; Max-Age=${age}${c.publicUrl.startsWith("https:") ? "; Secure" : ""}`;
  // Google error and cancel pages (order caldera-email-link-on-google-door 12-01, Fable DESIGN google-door-email): the email
  // way in is the main action, so a person who stops at Google can still join. It leads to the typed form with the address
  // filled in (name stays required); an address that has a page gets a sign-in link there.
  const GD_CSS = `<style>.ep .ep-gd{max-width:480px;margin:4px 0 0;padding:18px;background:var(--bg-raised);border:1px solid var(--line);border-radius:14px}
.ep .ep-gd-l{display:block;margin:0 0 10px;font-weight:600;font-size:15px;color:var(--text-strong)}.ep .ep-gd-r{display:flex;gap:8px}
.ep .ep-gd input[type=email]{flex:1;min-width:0;width:auto;min-height:46px;padding:0 14px;font:500 16px/1.2 'IBM Plex Sans',Arial,sans-serif;border-color:var(--line-strong,var(--line));border-radius:10px;-webkit-appearance:none;appearance:none}
.ep .ep-gd input[type=email]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ep .ep-gd .btn{flex:none;min-height:46px;border:0;font:600 15px 'IBM Plex Sans',Arial,sans-serif;white-space:nowrap;cursor:pointer}
.ep .ep-gd-n{margin:10px 0 0;font-size:13.5px;line-height:1.45}.ep .ep-gd-alt{display:flex;flex-wrap:wrap;gap:0 22px;margin:14px 0 0;font-size:14.5px}
.ep .ep-gd-alt a{display:inline-flex;align-items:center;min-height:44px;color:var(--text-muted);text-decoration:underline;text-underline-offset:3px}.ep .ep-gd-alt a:hover{color:var(--text-strong)}
@media(max-width:520px){.ep .ep-gd{padding:16px}.ep .ep-gd-r{flex-direction:column}.ep .ep-gd input[type=email]{flex:none;width:100%}.ep .ep-gd .btn{width:100%;justify-content:center}}</style>`;
  const gdKind = (t: unknown) => t === "designer" || t === "business" ? t : "developer";
  const googleFail = (res: http.ServerResponse, title: string, why: string, o: { type?: unknown; retry?: boolean; inv?: string; status?: number } = {}) => {
    const kind = gdKind(o.type), gq = kind === "developer" ? "" : `?type=${kind}`;
    c.page(res, o.status ?? 400, title, `${STYLE}${GD_CSS}<main class="ep"><h1>${esc(title)}</h1><p class="lede">${esc(why)}</p>
<form class="ep-gd" method="get" action="/join/${kind}">${o.inv ? `<input type="hidden" name="invite" value="${esc(o.inv)}">` : ""}<label class="ep-gd-l" for="gd-em">Join or sign in with your email</label>
<div class="ep-gd-r"><input id="gd-em" type="email" name="email" required autocomplete="email" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="you@example.com"><button class="btn" type="submit">Continue with email</button></div>
<p class="mut ep-gd-n">Next you add your name. Already have a page? We email you a sign-in link.</p></form>
<p class="ep-gd-alt">${o.retry ? `<a rel="nofollow" href="/auth/google${gq}">Try again with Google</a>` : ""}<a href="/signin">Back to sign in</a></p></main>`);
  };

  async function googleRoute(req: http.IncomingMessage, res: http.ServerResponse, url: URL, p: string): Promise<boolean> {
    if (p !== "/auth/google" && p !== "/auth/google/callback") return false;
    if (req.method !== "GET") return false;
    const client = googleClient(); if (!client) return false;
    if (p === "/auth/google") {
      if (c.tooMany("google:" + ipKey(req), 30)) { googleFail(res, "Too many tries", "Google sign-in is paused for a short time. You can use your email now.", { type: url.searchParams.get("type"), status: 429 }); return true; }
      const state = crypto.randomBytes(16).toString("hex");
      c.flows?.start(req, "google", c.flows.door(req, url));
      // google_start / google_return (MB 11-30): one row per person per day each, so a start with no return shows per person.
      // detail "join" = came through the join page (cal_jv/cal_tp cookie), "direct" = no join cookie (sign-in page or a robot)
      c.track?.(req, "google_start", /(?:^|;\s*)cal_(jv|tp)=/.test(String(req.headers.cookie || "")) ? "join" : "direct");
      const q2 = new URLSearchParams({ client_id: client.client_id, redirect_uri: googleRedirect(), response_type: "code", scope: "openid email profile", state, nonce: state, prompt: "select_account" });
      const sealed = c.seal(JSON.stringify({ state, back: okBack(url.searchParams.get("back")), inv: okInv(url.searchParams.get("invite")), gh: /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(String(url.searchParams.get("gh") || "")) ? url.searchParams.get("gh") : "", type: ["designer", "business"].includes(String(url.searchParams.get("type"))) ? url.searchParams.get("type") : "", exp: Date.now() + 10 * 60_000 }));
      res.writeHead(302, { location: "https://accounts.google.com/o/oauth2/v2/auth?" + q2, "set-cookie": googleCookie(sealed, 600), "cache-control": "no-store" }); res.end();
      return true;
    }
    const back = (why: string) => c.track?.(req, "google_return", why);
    let st: any = null;
    try { const raw = String(req.headers.cookie || "").split(/;\s*/).find(x => x.startsWith(GOOGLE_COOKIE + "="))?.slice(GOOGLE_COOKIE.length + 1) || ""; st = JSON.parse(c.unseal(decodeURIComponent(raw))); } catch { /* missing or forged */ }
    // they cancelled at Google: the email way in, not a bare sign-in page
    if (url.searchParams.get("error")) { back("cancel"); c.flows?.fail(req, "google"); googleFail(res, "Google sign-in didn't finish", "No problem. You can use your email instead.", { type: st?.type, retry: true, inv: st?.inv || "", status: 200 }); return true; }
    const state = String(url.searchParams.get("state") || ""), code = String(url.searchParams.get("code") || "");
    if (!st || !state || st.state !== state || st.exp < Date.now() || !code) { back(!st ? "nocookie" : "state"); c.flows?.fail(req, "google"); googleFail(res, "That sign-in timed out", "Nothing was changed. Try Google again, or use your email.", { type: st?.type, retry: true, inv: st?.inv || "" }); return true; }
    let claims: any = null;
    try {
      const r = await c.googleFetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: client.client_id, client_secret: client.client_secret, redirect_uri: googleRedirect(), grant_type: "authorization_code" }).toString() });
      const j: any = await r.json();
      // straight from Google over TLS, so the claims are checked but the signature needn't be (OpenID Connect Core 3.1.3.7)
      if (r.ok && j.id_token) claims = JSON.parse(Buffer.from(String(j.id_token).split(".")[1], "base64url").toString("utf8"));
    } catch (e: any) { console.error("google sign-in", e?.message); }
    const iss = String(claims?.iss || ""), email = String(claims?.email || "").trim().toLowerCase();
    const good = claims && (iss === "https://accounts.google.com" || iss === "accounts.google.com") && claims.aud === client.client_id && claims.nonce === st.state && Number(claims.exp) * 1000 > Date.now();
    if (!good) { back("token"); c.flows?.fail(req, "google"); googleFail(res, "Google sign-in didn't finish", "Nothing was changed. Try Google again, or use your email.", { type: st.type, retry: true, inv: st.inv || "" }); return true; }
    if (claims.email_verified !== true || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { back("unverified"); c.flows?.fail(req, "google"); googleFail(res, "We need a verified email", "Google has not verified that account's email address. Use your email here instead.", { type: st.type, inv: st.inv || "" }); return true; }
    back("ok"); c.track?.(req, "google-signin");
    const name = String(claims.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 80);
    const pr: any = { via: "google", ...(name ? { name } : {}) };
    if (st.type === "designer") Object.assign(pr, { kind: "designer", disciplines: [], work: [] });
    else if (st.type === "business") Object.assign(pr, { kind: "business", companies: [], looking: {} });
    // from a city preview: a new page keeps that public city, labeled unverified, unless someone has verified that login (same rule as email)
    const isNew = !q("SELECT 1 FROM email_accounts WHERE email_hash=?").get(hash(email)) && !c.memberByEmail?.(email);
    if (isNew && st.gh && !st.type && !c.ghMember?.(String(st.gh).toLowerCase())) {
      try { const g = await c.ghRead?.(st.gh, req); if (g?.ok && !g.p.org) pr.ghPublic = { login: g.p.login, city: g.p.city, fetched: g.p.fetched }; } catch (e: any) { console.error("google gh city", e?.message); }
    }
    return finishVerified(req, res, email, pr as Profile, okBack(st.back), okInv(st.inv), { keepPage: true });
  }

  // The page as the vault's settings want it. The plugin only fills fields the vault has empty, so a publish from the vault doesn't wipe the page.
  const pageForVault = (pr: Profile) => ({
    name: pr.name || "", headline: pr.headline || "", summary: pr.about || "", now: pr.now || [], links: pr.links || [], timeline: pr.timeline || [],
    projects: (pr.projects || []).map(x => [x.name, x.about || x.status || x.url || x.name]),
  });
  const claimHash = (code: string) => crypto.createHash("sha256").update(code).digest("hex");
  async function pageClaimRoute(req: http.IncomingMessage, res: http.ServerResponse, url: URL, p: string): Promise<boolean> {
    const J = (st: number, b: any) => { res.writeHead(st, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(b)); return true; };
    if (p === "/settings/obsidian" && req.method === "POST") {
      const acct = acctOf(c.memberOf(req)); if (!acct) { res.writeHead(302, { location: "/signin" }); res.end(); return true; }
      if (!c.sameOrigin(req)) { settingsPage(res, acct, "Wrong origin."); return true; }
      if (!obsidianOn(null) && !googleFirst(new URL(String(req.headers.referer || "http://x/")))) { settingsPage(res, acct, "Not available yet."); return true; }
      const pr = JSON.parse(acct.content || "{}") as Profile;
      if (pr.kind) { settingsPage(res, acct, "Not available for this kind of page yet."); return true; }
      if (c.tooMany("page-claim:" + acct.profile_id, 10)) { settingsPage(res, acct, "Too many codes. Try again in an hour."); return true; }
      const code = "CAL-P-" + crypto.randomBytes(18).toString("base64url");
      q("DELETE FROM page_claims WHERE profile_id=?").run(acct.profile_id);
      q("INSERT INTO page_claims VALUES (?,?,?,NULL)").run(claimHash(code), acct.profile_id, Date.now() + 15 * 60_000);
      c.page(res, 200, "Connect Obsidian", `${STYLE}<main class="ep"><h1>Connect Obsidian</h1><p class="lede">Your vault takes over this page: same address, same friends. After that you edit it from Obsidian.</p>
<section class="card"><ol><li>In Obsidian, install the Caldera plugin (version 0.29 or newer): Settings &gt; Community plugins &gt; Browse &gt; search <b>Caldera</b>.</li><li>Open Settings &gt; Caldera &gt; Import a sign-up and paste this code. It works for 15 minutes.</li></ol><pre id="p-code">${esc(code)}</pre><button type="button" class="btn small" data-copy="p-code">Copy the code</button>
<p class="mut">No Obsidian yet? <a href="https://obsidian.md/download" target="_blank" rel="noopener">Get the free desktop app</a> first. If the code runs out, make a new one from your page.</p>
<p class="mut">Your About, projects, timeline, links and photo move with it. Anything already in your vault stays as it is.${pr.ghPublic ? " Your unverified city is replaced by the repos in your vault; connect GitHub any time." : ""}</p></section><p><a href="/settings">Back to your page</a></p></main>${copyJs}`);
      return true;
    }
    if ((p === "/v1/page/claim" || p === "/v1/page/claim/confirm") && req.method === "POST") {
      if (c.tooMany("page-claim-ip:" + ipKey(req), 30)) return J(429, { error: "too many tries" });
      let body: any = {}; try { let raw = ""; for await (const x of req) { raw += x; if (raw.length > 4096) break; } body = JSON.parse(raw); } catch { /* falls through */ }
      const code = String(body.code || ""); if (!/^CAL-P-[\w-]{10,}$/.test(code)) return J(404, { error: "unknown or expired code" });
      const row = q("SELECT * FROM page_claims WHERE code_hash=?").get(claimHash(code)) as any;
      const live = row && (row.opened ? row.opened + DAY > Date.now() : row.expires > Date.now());   // opened: a day to confirm, so a dropped reply can be retried
      const acct = live ? acctOf(row.profile_id) : null; if (!acct || !acct.key_sealed) return J(404, { error: "unknown or expired code" });
      if (p === "/v1/page/claim") {
        if (!row.opened) q("UPDATE page_claims SET opened=? WHERE code_hash=?").run(Date.now(), row.code_hash);
        const ph = photoOf(acct.profile_id);
        return J(200, { identity: JSON.parse(c.unseal(acct.key_sealed)), handle: acct.handle, page: { ...pageForVault(JSON.parse(acct.content || "{}")), photoExt: ph?.ext || "" } });
      }
      q("UPDATE email_accounts SET key_sealed='', claimed=? WHERE profile_id=?").run(new Date().toISOString(), acct.profile_id); c.flows?.firstValue(acct.profile_id);
      q("DELETE FROM page_claims WHERE profile_id=?").run(acct.profile_id);
      return J(200, { ok: true });
    }
    return false;
  }

  /** The home card for a member with no source: an email or Google page, not moved into a vault, no verified GitHub, not dismissed. */
  function connectCard(id: string | null, now = Date.now()): { handle: string; kind: string; ghLogin: string; obsidian: boolean; again: boolean } | null {
    if (!id) return null; const acct = acctOf(id) as any; if (!acct || !acct.key_sealed || c.ghVerified?.(id)) return null;
    const d = q("SELECT dismissed, until FROM connect_card WHERE profile_id=?").get(id) as any;
    if (d && (d.dismissed >= 2 || d.until > now)) return null;
    const pr: Profile = JSON.parse(acct.content || "{}");
    try { q("INSERT INTO connect_seen VALUES (?,?,?,1) ON CONFLICT(profile_id) DO UPDATE SET last=excluded.last, views=views+1").run(id, now, now); } catch { /* never break the home page */ }
    return { handle: acct.handle, kind: pr.kind || "", ghLogin: pr.ghPublic?.login || "", obsidian: !pr.kind && obsidianOn(null), again: !!d && d.dismissed >= 1 };
  }
  /** Weekly read of the home card, counts only: members who first saw it in each 7-day week from `from`, how many of them connected
   *  (verified GitHub after the first view, or a page moved into a vault) and how many pressed Not now once / twice. */
  function connectReport(from = "2026-11-29", weeks = 4) {
    const t0 = Date.parse(from + "T00:00:00-08:00"), rows = q("SELECT s.profile_id id, s.first, s.views, c.dismissed, e.key_sealed ks, (SELECT MIN(ts) FROM gh_links g WHERE g.profile_id=s.profile_id) gh FROM connect_seen s LEFT JOIN connect_card c ON c.profile_id=s.profile_id LEFT JOIN email_accounts e ON e.profile_id=s.profile_id").all() as any[];
    const out: any[] = [];
    for (let w = 0; w < weeks; w++) {
      const a0 = t0 + w * 7 * DAY, a1 = a0 + 7 * DAY; if (a0 > Date.now()) break;
      const r = rows.filter(x => x.first >= a0 && x.first < a1), gh = r.filter(x => x.gh && x.gh >= x.first).length, vault = r.filter(x => !x.ks).length;
      out.push({ week: new Date(a0).toISOString().slice(0, 10), seen: r.length, views: r.reduce((n, x) => n + (x.views || 0), 0), github: gh, obsidian: vault, connected: r.filter(x => (x.gh && x.gh >= x.first) || !x.ks).length, notNow1: r.filter(x => x.dismissed === 1).length, notNow2: r.filter(x => x.dismissed >= 2).length });
    }
    return out;
  }
  async function route(req: http.IncomingMessage, res: http.ServerResponse, url: URL, p: string): Promise<boolean> {
    if (await googleRoute(req, res, url, p)) return true;
    // 11-30 (Product Strategy order): a tap on Connect GitHub / Connect Obsidian in the card, sent by the card's script (the links themselves stay plain)
    if (p === "/v1/home/connect-click" && req.method === "POST") {
      const id = c.memberOf(req); if (!id || !c.sameOrigin(req)) { res.writeHead(403, { "content-type": "application/json" }); res.end('{"error":"forbidden"}'); return true; }
      const ch: Buffer[] = []; let n = 0; for await (const x of req) { n += (x as Buffer).length; if (n > 64) break; ch.push(x as Buffer); } const which = Buffer.concat(ch).toString("utf8").trim(); if (which === "github" || which === "obsidian") c.track?.(req, "connect_source_card_click", which);
      res.writeHead(204, { "cache-control": "no-store" }); res.end(); return true;
    }
    if (p === "/v1/home/connect-dismiss" && req.method === "POST") {
      const id = c.memberOf(req); if (!id || !c.sameOrigin(req)) { res.writeHead(403, { "content-type": "application/json" }); res.end('{"error":"forbidden"}'); return true; }
      const d = q("SELECT dismissed FROM connect_card WHERE profile_id=?").get(id) as any, n = (d?.dismissed || 0) + 1;
      q("INSERT OR REPLACE INTO connect_card VALUES (?,?,?)").run(id, n, n >= 2 ? 0 : Date.now() + 3 * DAY);
      if (!/json/.test(String(req.headers.accept || ""))) { res.writeHead(303, { location: "/", "cache-control": "no-store" }); res.end(); return true; }   // the no-JS form post
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify({ ok: true, gone: n >= 2 })); return true;
    }
    if (await pageClaimRoute(req, res, url, p)) return true;
    // the weekly reminder's one-click off link: GET only shows a button (mail scanners prefetch links); POST, incl. the RFC 8058 List-Unsubscribe-Post, turns it off
    if (p === "/v1/email/nudge-off" && (req.method === "GET" || req.method === "POST")) {
      const t = (url.searchParams.get("t") || "").replace(/[^\w-]/g, "");
      if (req.method === "GET") { c.page(res, 200, "Weekly reminder", `${STYLE}<main class="ep"><h1>Stop the weekly reminder?</h1><form method="post" action="/v1/email/nudge-off?t=${t}"><p class="lede">Stop the weekly "What's new this week?" email for your Caldera page. Your page stays as it is.</p><button class="btn" type="submit">Turn it off</button></form></main>`); return true; }
      if (t) q("UPDATE email_accounts SET nudge_off=1 WHERE nudge_tok=?").run(t);   // idempotent; an unknown token does nothing
      c.page(res, 200, "Weekly reminder is off", `${STYLE}<main class="ep"><h1>Weekly reminder is off</h1><p class="lede">We won't send the weekly update email any more. You can turn it back on in your page settings.</p></main>`); return true;
    }
    if (p === "/start" && req.method === "GET") {
      if (url.searchParams.get("via") === "gh-return") c.track?.(req, "gh-return");   // the offer after leaving GitHub (site.js)
      startPage(res, "", "", "", okBack(url.searchParams.get("back")), okInv(url.searchParams.get("invite"))); return true; }
    if (p === "/start" && req.method === "POST") {
      if (c.sameOrigin(req)) c.flows?.start(req, "email", c.flows.door(req));
      if (!c.sameOrigin(req)) { startPage(res, "Wrong origin. Please try again."); return true; }
      const f = await form(req), text = String(f.get("text") || ""), email = String(f.get("email") || "").trim().toLowerCase();
      const back = okBack(f.get("back")), inv = okInv(f.get("invite")), again = (m: string) => startPage(res, m, text, email, back, inv);
      if (!okEmail(email)) { again("That email doesn't look right."); return true; }
      c.asRemember?.(req, email);
      const pr = parseProfile(text), ex = q("SELECT handle FROM email_accounts WHERE email_hash=?").get(hash(email)) as any;
      // the address already belongs to a GitHub or Obsidian member: one person, one page. They get the way back into
      // their own page instead (the screen says the same either way, so nobody learns who is a member)
      const other = ex ? null : c.memberByEmail?.(email) || null;
      // a returning member can leave the box empty: that's a sign-in link
      if (!ex && !other && !pr.name && !pr.headline && !pr.about) { again(text.trim() ? "We couldn't read that. Paste the whole block your AI wrote, starting with \"name:\"." : "Paste the profile your AI wrote first (step 2)."); return true; }
      if (c.tooMany("emailsignup:" + ipKey(req), 8) || c.tooMany("emailsignup:" + hash(email), 3)) { again("Too many tries. Wait an hour, then try again."); return true; }
      const sent = () => c.page(res, 200, "Check your email", `${STYLE}<main class="ep"><h1>Check your email</h1><p class="lede">We sent a link to <b>${esc(email)}</b>. Open it and your page goes live.</p><p class="mut">Nothing there in a minute? Check spam, or <a href="/start">try again</a>.</p></main>`);
      if (other) {
        try { await c.mailExisting?.(other, email, back, inv); } catch (e: any) { again("We couldn't send the email: " + e.message); return true; }
        sent(); return true;
      }
      const tok = crypto.randomBytes(24).toString("base64url");
      q("INSERT INTO email_pending VALUES (?,?,?,?,?)").run(hash(tok), c.seal(email), JSON.stringify(pr), Date.now() + 2 * DAY, new Date().toISOString());
      q("DELETE FROM email_pending WHERE expires < ?").run(Date.now());
      const link = `${pub}/start/confirm?t=${tok}${carry(back, inv)}`;
      try {
        await c.note({ to: email, subject: ex ? "Your Caldera sign-in link" : "Confirm your email to publish your Caldera page", title: ex ? "Sign in to Caldera" : "One click and your page is live",
          html: `<p>${ex ? `Open this link to sign in as <b>@${esc(ex.handle)}</b> and update your page with what you pasted.` : `Open this link to confirm your email. Your page goes live right away.`}</p><p><a href="${esc(link)}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">${ex ? "Sign in" : "Publish my page"}</a></p><p style="color:#777;font-size:13px">The link works once, for 48 hours. If you didn't ask for this, ignore this email.</p>`,
          text: `${ex ? "Sign in to Caldera" : "Confirm your email and your Caldera page goes live"}: ${link}\n\nThe link works once, for 48 hours. If you didn't ask for this, ignore this email.`, src: ex ? "signin-link" : "publish-confirm" });
      } catch (e: any) { again("We couldn't send the email: " + e.message); return true; }
      sent(); return true;
    }
    // opening the link only shows a button (mail scanners open links; they never press buttons); the button does the work
    if (p === "/start/confirm" && req.method === "GET") {
      const t = String(url.searchParams.get("t") || ""), row0 = t ? q("SELECT expires FROM email_pending WHERE token_hash=?").get(hash(t)) as any : null;
      if (!row0 || row0.expires < Date.now()) { c.page(res, 400, "Link expired", `${STYLE}<main class="ep"><h1>That link expired or was already used</h1><p><a class="btn" href="/start">Start again</a> &middot; <a href="/signin">Sign in</a></p></main>`); return true; }
      c.track?.(req, "confirm-open"); c.page(res, 200, "Confirm", `${STYLE}<main class="ep"><h1>Publishing your page...</h1><form id="cf" method="post" action="/start/confirm"><input type="hidden" name="t" value="${esc(t)}">${okBack(url.searchParams.get("back")) ? `<input type="hidden" name="back" value="${esc(okBack(url.searchParams.get("back")))}">` : ""}${okInv(url.searchParams.get("invite")) ? `<input type="hidden" name="invite" value="${esc(okInv(url.searchParams.get("invite")))}">` : ""}<button class="btn" type="submit">Publish my page and sign in</button></form><script>setTimeout(function(){if(document.visibilityState==="visible")document.getElementById("cf").submit()},700)</script></main>`); return true;
    }
    if (p === "/start/confirm" && req.method === "POST") {
      if (!c.sameOrigin(req)) { c.page(res, 403, "No", `${STYLE}<main class="ep"><h1>Wrong origin</h1></main>`); return true; }
      const cf = await form(req), t = String(cf.get("t") || ""), row = t ? q("SELECT * FROM email_pending WHERE token_hash=?").get(hash(t)) as any : null;
      const back = okBack(cf.get("back")), inv = okInv(cf.get("invite"));
      if (!row || row.expires < Date.now()) { c.flows?.fail(req, "email"); c.page(res, 400, "Link expired", `${STYLE}<main class="ep"><h1>That link expired or was already used</h1><p><a class="btn" href="/start">Start again</a> &middot; <a href="/signin">Sign in</a></p></main>`); return true; }
      q("DELETE FROM email_pending WHERE token_hash=?").run(hash(t));
      return finishVerified(req, res, c.unseal(row.email_sealed), JSON.parse(row.content || "{}") as Profile, back, inv);
    }

    // ---- Designer and Business sign-up (2026-10-30): a short form instead of the AI prompt; the same confirm link
    const tm = p.match(/^\/join\/(designer|business|developer)$/);
    if (tm) {
      const kind = tm[1] as SignupKind, page = (st: number, o: Parameters<typeof typedSignupForm>[1]) => c.page(res, st, kind === "developer" ? "Developer profile" : kind === "designer" ? "Designer profile" : "Business profile", typedSignupForm(kind, { stamp: c.seal("ts:" + (Date.now() - 4000)), ...o }));
      const ghLogin = (v: unknown) => { const s = String(v ?? ""); return kind === "developer" && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(s) ? s : ""; };
      if (req.method === "GET") {
        c.track?.(req, "typed-form", kind);
        // from the email row on /join (it skips /join/go): count the door here, with the address filled in
        const em = String(url.searchParams.get("email") || "").trim().slice(0, 200), email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) ? em : "";
        if (email) c.track?.(req, kind === "developer" ? "door-email" : `door-${kind}`, "field");
        let gh = ghLogin(url.searchParams.get("gh")), name = "";
        if (gh) { if (c.ghMember?.(gh.toLowerCase())) gh = ""; else { const g = await c.ghRead?.(gh, req); if (g?.ok && !g.p.org) { gh = g.p.login; name = g.p.name && g.p.name !== g.p.login ? g.p.name : ""; c.track?.(req, "ghe-open"); } else gh = ""; } }
        page(200, { inv: okInv(url.searchParams.get("invite")), stamp: c.seal("ts:" + Date.now()), gh, name, email }); return true;
      }
      if (req.method !== "POST") return false;
      const f = await form(req), o = { name: clean(f.get("name"), 80), headline: clean(f.get("headline"), 160), email: String(f.get("email") || "").trim().toLowerCase(), a: String(f.get("a") || "").slice(0, 300), b: clean(f.get("b"), 80), inv: okInv(f.get("invite")), gh: ghLogin(f.get("gh")) };
      if (!c.sameOrigin(req)) { page(403, { ...o, msg: "Wrong origin. Please try again." }); return true; }
      if (!o.name) { page(400, { ...o, msg: "Add your name." }); return true; }
      if (!okEmail(o.email)) { page(400, { ...o, msg: "That email doesn't look right." }); return true; }
      // bot check (2026-10-31: paired junk designer+business sign-ups seconds apart): a hidden field people never see, and
      // a sealed load time; a form filled in under 4 s or with a stamp we didn't issue gets the normal reply and no email
      let born = 0; try { const s = c.unseal(String(f.get("stamp") || "")); if (s.startsWith("ts:")) born = +s.slice(3); } catch { /* forged or missing */ }
      const age = Date.now() - born, MIN = +(process.env.TYPED_MIN_MS ?? 4000);
      // autofill can beat 4 s, so a too-fast person gets one more tap (the re-rendered form carries a passing stamp), not silence
      if (!String(f.get("website") || "") && born && age < MIN) { c.track?.(req, "typed-bot", kind + ":fast"); page(200, { ...o, msg: "Almost there. Check the details and tap once more." }); return true; }
      if (String(f.get("website") || "") || !born || age < MIN || age > 2 * DAY) {
        c.track?.(req, "typed-bot", kind + (f.get("website") ? ":trap" : !born ? ":nostamp" : age < MIN ? ":fast" : ":old"));
        c.page(res, 200, "Check your email", `${STYLE}<main class="ep"><h1>Check your email</h1><p class="lede">We sent a link to <b>${esc(o.email)}</b>. Open it and your page goes live.</p><p class="mut">Nothing there in a minute? Check spam, or <a href="/join/${kind}">try again</a>.</p></main>`); return true;
      }
      if (c.tooMany("emailsignup:" + ipKey(req), 8) || c.tooMany("emailsignup:" + hash(o.email), 3)) { page(429, { ...o, msg: "Too many tries. Wait an hour, then try again." }); return true; }
      const pr: Profile = { ...(kind === "developer" ? {} : { kind: kind as Kind }), name: o.name, headline: o.headline || undefined };   // developer = the plain page, GitHub adds the city later
      if (kind === "developer") {   // a public GitHub named at sign-up: its city now, unverified. A login someone has verified stays theirs
        if (o.gh && c.ghMember?.(o.gh.toLowerCase())) { page(409, { ...o, gh: "", msg: `@${o.gh} is already on Caldera. If it's you, sign in with GitHub. Otherwise you can still make a page below.` }); return true; }
        const g = o.gh ? await c.ghRead?.(o.gh, req) : null;
        if (g?.ok && !g.p.org) pr.ghPublic = { login: g.p.login, city: g.p.city, fetched: g.p.fetched };
      }
      else if (kind === "designer") { pr.disciplines = list(o.a); pr.work = []; }
      else { const co = clean(o.a, 60); pr.companies = co ? [{ id: newId(), name: co, role: o.b || undefined }] : []; pr.looking = {}; }
      const inbox = /@(gmail|googlemail)\.com$/.test(o.email) ? `<p><a class="btn" href="https://mail.google.com/mail/u/0/#search/from%3Acaldera.social" target="_blank" rel="noopener">Open Gmail</a></p>` : "";
      const sent = () => c.page(res, 200, "Check your email", `${STYLE}<main class="ep"><h1>Check your email</h1><p class="lede">We sent a link to <b>${esc(o.email)}</b> from hello@caldera.social. Open it and your page goes live.</p>${inbox}<p class="mut">Nothing there in a minute? Check spam, or <a href="/join/${kind}">try again</a>.</p></main>`);
      // a failed send shows plain words, never the mail provider's raw reply (11-29: a test address got the provider's JSON and a 502)
      const sendFail = (e: any) => { const m = String(e?.message || ""); console.error("join mail", kind, m.slice(0, 200)); const bad = /\b(422|400)\b|invalid|validation/i.test(m);
        page(bad ? 400 : 502, { ...o, msg: bad ? "We couldn't send to that address. Check it for a typo and try again." : "We couldn't send the email just now. Try again in a minute." }); };
      c.asRemember?.(req, o.email); c.flows?.start(req, "email", c.flows.door(req)); if (pr.ghPublic) c.track?.(req, "ghe-sent");
      const ex = q("SELECT handle FROM email_accounts WHERE email_hash=?").get(hash(o.email)) as any, other = ex ? null : c.memberByEmail?.(o.email) || null;
      if (other) { try { await c.mailExisting?.(other, o.email, "", o.inv); } catch (e: any) { sendFail(e); return true; } sent(); return true; }
      c.track?.(req, "form-submit", kind);
      const tok = crypto.randomBytes(24).toString("base64url");
      q("INSERT INTO email_pending VALUES (?,?,?,?,?)").run(hash(tok), c.seal(o.email), ex ? "{}" : JSON.stringify(pr), Date.now() + 2 * DAY, new Date().toISOString());
      q("DELETE FROM email_pending WHERE expires < ?").run(Date.now());
      const link = `${pub}/start/confirm?t=${tok}${carry("", o.inv)}`;
      try {
        await c.note({ to: o.email, subject: ex ? "Your Caldera sign-in link" : "Confirm your email to publish your Caldera page", title: ex ? "Sign in to Caldera" : "One click and your page is live",
          html: `<p>${ex ? `Open this link to sign in as <b>@${esc(ex.handle)}</b>.` : `Open this link to confirm your email. Your ${kind} page goes live right away, and you can add your ${kind === "developer" ? "GitHub" : kind === "designer" ? "work" : "companies"} next.`}</p><p><a href="${esc(link)}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">${ex ? "Sign in" : "Publish my page"}</a></p><p style="color:#777;font-size:13px">The link works once, for 48 hours. If you didn't ask for this, ignore this email.</p>`,
          text: `${ex ? "Sign in to Caldera" : "Confirm your email and your Caldera page goes live"}: ${link}\n\nThe link works once, for 48 hours. If you didn't ask for this, ignore this email.`, src: ex ? "signin-link" : "publish-confirm" });
      } catch (e: any) { sendFail(e); return true; }
      c.track?.(req, "typed-sent", kind); sent(); return true;
    }
    // ---- the Designer / Business editor on Settings: fields, projects, companies (forms) and images (JSON upload)
    if (p === "/settings/typed" && req.method === "POST") {
      const acct = acctOf(c.memberOf(req)); if (!acct) { res.writeHead(302, { location: "/signin" }); res.end(); return true; }
      if (!c.sameOrigin(req)) { settingsPage(res, acct, "Wrong origin."); return true; }
      if (c.tooMany("emailupdate:" + acct.profile_id, 60)) { settingsPage(res, acct, "That's a lot of changes for one hour."); return true; }
      const pr: Profile = JSON.parse(acct.content || "{}"), f = await form(req), r = applyTyped(pr, f);
      if ("error" in r) { settingsPage(res, acct, r.error); return true; }
      // removed projects and companies take their images with them
      const gone = new Set<string>([...(pr.work || []).filter(w => !(r.t.work || []).some(x => x.id === w.id)).flatMap(w => w.images.map(i => "work/" + i)),
        ...(pr.companies || []).filter(co => co.logo && !(r.t.companies || []).some(x => x.id === co.id)).map(co => "logos/" + co.logo)]);
      for (const g of gone) fs.rmSync(path.join(photoDir(acct.profile_id), g), { force: true });
      q("UPDATE email_accounts SET content=?, updated=? WHERE profile_id=?").run(JSON.stringify(r.t), new Date().toISOString(), acct.profile_id); c.flows?.firstValue(acct.profile_id);
      const next = q("SELECT * FROM email_accounts WHERE profile_id=?").get(acct.profile_id);
      try { publish(next); } catch (e: any) { settingsPage(res, next, "Saved, but publishing failed: " + e.message); return true; }
      c.onPublished?.(acct.profile_id, false);
      // post/redirect/get: a reload (the image uploader reloads) must never send the form again
      const at = /work/.test(String(f.get("do"))) ? "#work" : /co$/.test(String(f.get("do"))) ? "#companies" : "#typed";
      res.writeHead(303, { location: `/settings?saved=1${at}`, "cache-control": "no-store" }); res.end(); return true;
    }
    if (p === "/settings/typed/img" && req.method === "POST") {
      const acct = acctOf(c.memberOf(req)), J = (st: number, b: any) => { res.writeHead(st, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(b)); };
      if (!acct) { J(401, { error: "Sign in first." }); return true; }
      if (!c.sameOrigin(req)) { J(403, { error: "wrong origin" }); return true; }
      const pr: Profile = JSON.parse(acct.content || "{}");
      if (!pr.kind) { J(400, { error: "This page has no profile type." }); return true; }
      const maxB = pr.kind === "designer" ? TYPE_LIMITS.designer.imageBytes : TYPE_LIMITS.business.logoBytes, mb = Math.round(maxB / 1048576);
      if (c.tooMany("typed-img:" + acct.profile_id, 120)) { J(429, { error: "Too many uploads. Try again in an hour." }); return true; }
      const ch: Buffer[] = [], lim = Math.ceil(maxB * 1.37) + 4096; let n = 0;
      for await (const x of req) { n += (x as Buffer).length; if (n <= lim) ch.push(x as Buffer); else if (n > lim * 2) break; }   // read it out, so the browser gets the answer
      if (n > lim) { J(413, { error: `That image is over ${mb} MB.` }); return true; }
      let b: any = null; try { b = JSON.parse(Buffer.concat(ch).toString("utf8")); } catch { /* bad body */ }
      if (!b || typeof b.data !== "string") { J(400, { error: "Choose an image." }); return true; }
      const img = cleanImage(Buffer.from(b.data, "base64"), maxB); if (!img.ok) { J(400, { error: img.error }); return true; }
      const base = photoDir(acct.profile_id), file = `${newId()}.${img.ext}`;
      if (pr.kind === "designer") {
        const w = (pr.work || []).find(x => x.id === b.work); if (!w) { J(404, { error: "That project is gone. Reload the page." }); return true; }
        if (w.images.length >= TYPE_LIMITS.designer.imagesPerProject) { J(400, { error: `That's the limit of ${TYPE_LIMITS.designer.imagesPerProject} images for one project.` }); return true; }
        const dir = path.join(base, "work"); fs.mkdirSync(dir, { recursive: true });
        const used = fs.readdirSync(dir).reduce((t, x) => t + fs.statSync(path.join(dir, x)).size, 0);
        if (used + img.data.length > TYPE_LIMITS.designer.totalBytes) { J(400, { error: "That's your 300 MB of portfolio images. Remove a project to make room." }); return true; }
        fs.writeFileSync(path.join(dir, file), img.data); w.images.push(file);
      } else {
        const co = (pr.companies || []).find(x => x.id === b.co); if (!co) { J(404, { error: "That company is gone. Reload the page." }); return true; }
        const dir = path.join(base, "logos"); fs.mkdirSync(dir, { recursive: true });
        if (co.logo) fs.rmSync(path.join(dir, co.logo), { force: true });
        else if ((pr.companies || []).filter(x => x.logo).length >= TYPE_LIMITS.business.logos) { J(400, { error: `That's the limit of ${TYPE_LIMITS.business.logos} logos.` }); return true; }
        fs.writeFileSync(path.join(dir, file), img.data); co.logo = file;
      }
      q("UPDATE email_accounts SET content=?, updated=? WHERE profile_id=?").run(JSON.stringify(pr), new Date().toISOString(), acct.profile_id); c.flows?.firstValue(acct.profile_id);
      try { publish(q("SELECT * FROM email_accounts WHERE profile_id=?").get(acct.profile_id)); } catch (e: any) { J(502, { error: "Saved, but republishing failed: " + e.message }); return true; }
      J(200, { ok: true }); return true;
    }
    if (p === "/settings/photo" && req.method === "POST") {
      const acct = acctOf(c.memberOf(req)), J = (st: number, b: any) => { res.writeHead(st, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(b)); };
      if (!acct) { J(401, { error: "Sign in first." }); return true; }
      if (!c.sameOrigin(req)) { J(403, { error: "wrong origin" }); return true; }
      if (c.tooMany("email-photo:" + acct.profile_id, 20)) { J(429, { error: "Too many uploads. Try again in an hour." }); return true; }
      const ch: Buffer[] = []; let n = 0; for await (const x of req) { n += (x as Buffer).length; if (n > 6_000_000) { J(413, { error: "That image is too big (3 MB max)." }); return true; } ch.push(x as Buffer); }
      let b: any = null; try { b = JSON.parse(Buffer.concat(ch).toString("utf8")); } catch { /* bad body */ }
      if (!b || typeof b.data !== "string") { J(400, { error: "Choose an image." }); return true; }
      const img = cleanImage(Buffer.from(b.data, "base64")); if (!img.ok) { J(400, { error: img.error }); return true; }
      const dir = photoDir(acct.profile_id); fs.mkdirSync(dir, { recursive: true });
      for (const ext of ["jpg", "png", "webp"]) fs.rmSync(path.join(dir, `photo.${ext}`), { force: true });
      fs.writeFileSync(path.join(dir, `photo.${img.ext}`), img.data); c.flows?.firstValue(acct.profile_id);
      try { publish(q("SELECT * FROM email_accounts WHERE profile_id=?").get(acct.profile_id)); } catch (e: any) { J(502, { error: "Saved, but republishing failed: " + e.message }); return true; }
      J(200, { ok: true }); return true;
    }
    if (p === "/settings/page" || ((p === "/settings" || p === "/me") && req.method === "GET")) {
      const acct = acctOf(c.memberOf(req));
      if (!acct) { if (p === "/settings/page") { res.writeHead(302, { location: "/signin" }); res.end(); return true; } return false; }   // not an email page: the usual settings
      if (req.method === "GET") { richerPreview = googleFirst(url); richerObsidian = obsidianOn(url); skipRicher = false; settingsPage(res, acct, url && url.searchParams && url.searchParams.get("photo") ? "ok:Your photo is up and your page is republished." : url?.searchParams?.get("saved") ? "ok:Saved and republished." : url?.searchParams?.get("new") ? (JSON.parse(acct.content || "{}").via === "google" ? "ok:CONGRATS" : `ok:Your page is live at caldera.social/@${acct.handle}. Add your ${JSON.parse(acct.content || "{}").kind === "business" ? "companies" : "work"} below.`) : "",
        !!url?.searchParams?.get("new") && JSON.parse(acct.content || "{}").via !== "google"); return true; }   // email sign-ups' first page after the email: the first-value card (tie.ts, at "email")
      if (!c.sameOrigin(req)) { settingsPage(res, acct, "Wrong origin."); return true; }
      const f = await form(req), act = f.get("do");
      if (act === "delete") {
        if (!f.get("sure")) { settingsPage(res, acct, "Tick \"I'm sure\" to delete."); return true; }
        c.eraseProfile(acct.profile_id); erase(acct.profile_id);
        c.page(res, 200, "Deleted", `${STYLE}<main class="ep"><h1>Your page is deleted</h1><p class="lede">Your page, city and data are gone, and we've forgotten your email.</p></main>`); return true; }
      if (act === "city" && c.cityPref) { const m = c.cityPref.set(acct.profile_id, String(f.get("place") || ""), f.get("show") === "1", req, f.get("ask") as string | null) || "Saved."; settingsPage(res, acct, "ok:" + m); return true; }
      if (act === "nudge") { q("UPDATE email_accounts SET nudge_off=? WHERE profile_id=?").run(f.get("on") ? 0 : 1, acct.profile_id); settingsPage(res, q("SELECT * FROM email_accounts WHERE profile_id=?").get(acct.profile_id), f.get("on") ? "ok:Weekly reminder is on." : "ok:Weekly reminder is off."); return true; }
      if (c.tooMany("emailupdate:" + acct.profile_id, 30)) { settingsPage(res, acct, "That's a lot of updates for one hour."); return true; }
      const up = parseProfile(String(f.get("text") || ""));
      if (!Object.keys(up).length) { settingsPage(res, acct, "We couldn't read that. Paste the whole block your AI wrote."); return true; }
      const old: Profile = JSON.parse(acct.content || "{}"), next = act === "replace" ? { ...up, projects: up.projects?.length ? up.projects : old.projects } : merge(old, up);
      const log: any[] = JSON.parse(acct.log || "[]"), ts = new Date().toISOString();
      for (const [project, what] of up.worked || []) log.push({ ts, project, what });
      for (const n of up.now || []) { const pj = (next.projects || []).find(x => n.toLowerCase().includes(x.name.toLowerCase())); if (pj && !(up.worked || []).some(w => w[0].toLowerCase() === pj.name.toLowerCase())) log.push({ ts, project: pj.name, what: n }); }
      c.flows?.firstValue(acct.profile_id); q("UPDATE email_accounts SET content=?, log=?, updated=? WHERE profile_id=?").run(JSON.stringify(next), JSON.stringify(log.slice(-500)), ts, acct.profile_id);
      try { publish(q("SELECT * FROM email_accounts WHERE profile_id=?").get(acct.profile_id)); } catch (e: any) { settingsPage(res, acct, "Saved, but publishing failed: " + e.message); return true; }
      settingsPage(res, q("SELECT * FROM email_accounts WHERE profile_id=?").get(acct.profile_id), `ok:Updated. ${(up.worked || []).length ? `${up.worked!.length} project update${up.worked!.length === 1 ? "" : "s"} added to your city.` : "Your page is republished."}`);
      return true;
    }
    return false;
  }

  /** daily: republish (so new pages get listed after 3 days and windows dim) and send the weekly nudge to quiet pages */
  async function daily() {
    for (const a of q("SELECT * FROM email_accounts WHERE claimed IS NULL").all() as any[]) {
      try {
        const cur = JSON.parse(a.content || "{}") as Profile;   // an unverified public-GitHub city follows the public account
        if (cur.ghPublic && c.ghRead) { const g = await c.ghRead(cur.ghPublic.login); if (g.ok && !g.p.org) { cur.ghPublic = { login: g.p.login, city: g.p.city, fetched: g.p.fetched }; a.content = JSON.stringify(cur); q("UPDATE email_accounts SET content=? WHERE profile_id=?").run(a.content, a.profile_id); } }
        if (c.profile(a.profile_id)) publish(a);
      } catch (e: any) { console.error("email page republish", a.handle, e.message); }
      const quiet = Date.now() - Date.parse(a.updated) > 7 * DAY, nudged = a.nudged ? Date.now() - Date.parse(a.nudged) < 7 * DAY : false;
      if (a.nudge_off || !quiet || nudged) continue;
      q("UPDATE email_accounts SET nudged=? WHERE profile_id=?").run(new Date().toISOString(), a.profile_id);
      try { const to = c.unseal(a.email_sealed), link = `${pub}/settings#update`, off = nudgeOffUrl(a);
        await c.note({ to, src: "email-update-nudge", subject: "What's new this week? Update your Caldera page in a minute", title: "What's new this week?",
          html: `<p>Paste this into ChatGPT or Claude, then paste its answer on <a href="${esc(link)}">your page settings</a>. Every project you mention grows its building in your city.</p><pre style="white-space:pre-wrap;background:#F7F5FC;padding:12px;border-radius:8px;font-size:12.5px">${esc(UPDATE_PROMPT)}</pre><p><a href="${esc(link)}" style="display:inline-block;padding:10px 16px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">Update my page</a></p><p style="color:#777;font-size:12.5px">At most once a week. <a href="${esc(off)}" style="color:#777">Stop these reminders</a> in one click.</p>`,
          text: `Paste this into ChatGPT or Claude, then paste its answer at ${link}:\n\n${UPDATE_PROMPT}\n\nAt most once a week. Stop these reminders in one click: ${off}`,
          headers: { "List-Unsubscribe": `<${off}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
      } catch (e: any) { console.error("email nudge", a.handle, e.message); }
    }
  }
  function schedule() { const t0 = setTimeout(function tick() { void daily(); const t = setTimeout(tick, DAY); t.unref?.(); }, 10 * 60_000); t0.unref?.(); }
  function erase(id: string) { q("DELETE FROM email_accounts WHERE profile_id=?").run(id); fs.rmSync(photoDir(id), { recursive: true, force: true }); }   // photo, portfolio and logos too
  /** the email page that uses this address, if any (email sign-ups are keyed by the address itself) */
  const accountByEmail = (email: string) => q("SELECT profile_id, handle FROM email_accounts WHERE email_hash=?").get(hash(email.trim().toLowerCase())) as { profile_id: string; handle: string } | undefined;
  /** a one-time sign-in link for an existing email page (the same link /start sends when the profile box is left empty) */
  function signinLinkFor(email: string, back = "", inv = ""): string {
    const tok = crypto.randomBytes(24).toString("base64url");
    q("INSERT INTO email_pending VALUES (?,?,?,?,?)").run(hash(tok), c.seal(email.trim().toLowerCase()), "{}", Date.now() + 2 * DAY, new Date().toISOString());
    return `${pub}/start/confirm?t=${tok}${carry(okBack(back), okInv(inv))}`;
  }
  /** "designer" or "business" for a typed email page, else "" */
  const kindOf = (id: string): string => { try { return okKind(JSON.parse(acctOf(id)?.content || "{}").kind); } catch { return ""; } };
  /** People who filled in a sign-up form and never confirmed (Mike 2026-10-31: email them a claim link once).
   *  Dry run by default: counts only. paths = extra sqlite files (unpacked nightly backups) to read old rows from. */
  async function stuckClaim(o: { send?: boolean; paths?: string[]; skipBefore?: string; skipFrom?: string; skipTo?: string }) {
    const rows: { email: string; content: string; ts: string }[] = [];
    const read = (all: any[]) => { for (const r of all) { try { rows.push({ email: String(c.unseal(r.email_sealed)).toLowerCase(), content: r.content || "{}", ts: r.ts || "" }); } catch { /* other key */ } } };
    read(q("SELECT email_sealed, content, ts FROM email_pending").all() as any[]);
    for (const p of o.paths || []) { const d = new DatabaseSync(p, { readOnly: true }); try { read(d.prepare("SELECT email_sealed, content, ts FROM email_pending").all() as any[]); } catch { /* older backup */ } d.close(); }
    q("CREATE TABLE IF NOT EXISTS stuck_claimed (email_hash TEXT PRIMARY KEY, ts TEXT)").run();
    const best = new Map<string, { content: string; ts: string }>(), counts: Record<string, number> = { rows: rows.length, test: 0, joined: 0, bot_window: 0, already_mailed: 0, empty: 0 }, kinds: Record<string, number> = {};
    // bots filled the designer and business forms seconds apart (Oct 31): drop both halves of a pair
    const kindOf = (r: { content: string }) => { try { return JSON.parse(r.content).kind || ""; } catch { return ""; } };
    const tsOf = (r: { ts: string }) => Date.parse(r.ts) || 0;
    const paired = (r: { content: string; ts: string }) => !!kindOf(r) && rows.some(x => kindOf(x) && kindOf(x) !== kindOf(r) && Math.abs(tsOf(x) - tsOf(r)) <= 30_000);
    counts.bot_pair = 0;
    for (const r of rows) {
      if (/@(example\.|test\.)|\+caldtest/.test(r.email) || isTestAddress(r.email)) { counts.test!++; continue; }
      if (paired(r)) { counts.bot_pair!++; continue; }
      if (o.skipFrom && o.skipTo && r.ts >= o.skipFrom && r.ts < o.skipTo) { counts.bot_window!++; continue; }
      if (r.content === "{}") { counts.empty!++; continue; }
      const had = best.get(r.email); if (!had || r.ts > had.ts) best.set(r.email, r);
    }
    let sent = 0, failed = 0;
    for (const [email, r] of best) {
      const h = hash(email);
      if (q("SELECT 1 FROM email_accounts WHERE email_hash=?").get(h) || c.memberByEmail?.(email)) { counts.joined!++; continue; }
      if (q("SELECT 1 FROM stuck_claimed WHERE email_hash=?").get(h)) { counts.already_mailed!++; continue; }
      const pr = JSON.parse(r.content) as Profile, k = pr.kind || "developer"; kinds[k] = (kinds[k] || 0) + 1;
      if (!o.send) continue;
      const tok = crypto.randomBytes(24).toString("base64url"), link = `${pub}/start/confirm?t=${tok}`;
      q("INSERT INTO email_pending VALUES (?,?,?,?,?)").run(hash(tok), c.seal(email), r.content, Date.now() + 7 * DAY, new Date().toISOString());
      try {
        await c.note({ to: email, subject: "Your Caldera page is ready to claim", title: "Your page is one click away",
          html: `<p>You started a Caldera page${pr.name ? ` for <b>${esc(pr.name)}</b>` : ""} but it never went live. We saved what you entered. One click publishes it.</p><p><a href="${link}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">Claim my page</a></p><p style="color:#777;font-size:13px">The link works once, for 7 days. We won't email you about this again. If this wasn't you, ignore this email.</p>`,
          text: `You started a Caldera page but it never went live. One click publishes it: ${link}\n\nThe link works once, for 7 days. We won't email you about this again. If this wasn't you, ignore this email.`, src: "stuck-claim" } as any);
        q("INSERT OR REPLACE INTO stuck_claimed VALUES (?,?)").run(h, new Date().toISOString()); sent++;
      } catch { failed++; }
      await new Promise(z => setTimeout(z, 800));
    }
    return { ...counts, unique_candidates: Object.values(kinds).reduce((a, b) => a + b, 0), kinds, sent, failed };
  }

  /** this page's unverified city is from this login, so the login goes on its links; the caller's proof check then links it */
  function verifyPublicCity(id: string, login: string): boolean {
    const a = acctOf(id); if (!a) return false;
    const pr = JSON.parse(a.content || "{}") as Profile; if (pr.ghPublic?.login.toLowerCase() !== login.toLowerCase()) return false;
    const url = `https://github.com/${pr.ghPublic.login}`;
    if (!(pr.links || []).some(l => l[1].toLowerCase() === url.toLowerCase())) pr.links = [...(pr.links || []), ["GitHub", url]];
    a.content = JSON.stringify(pr); q("UPDATE email_accounts SET content=? WHERE profile_id=?").run(a.content, id); publish(a); c.flows?.firstValue(id); return true;
  }
  function republish(id: string) { const a = acctOf(id); if (a) publish(a); }
  /** an email page that isn't listed yet: when it will be (ISO). The nightly republish runs once a day, so a page whose 3 days
   *  are over (or that has a follower now) is listed here, on time. null = listed, or not an email page (postwait.ts) */
  function opensAt(id: string): string | null {
    const a = acctOf(id); if (!a || !c.profile(id) || isListed(id)) return null;
    if (mayList(a)) { try { publish(a); return null; } catch (e: any) { console.error("email page listing", e?.message); } }
    return new Date(Date.parse(a.created) + 3 * DAY).toISOString();
  }
  /** GitHub connected from an email page (Settings > Connect GitHub, or a GitHub sign-in that matched this page's
   *  verified address): its public repos become the page's city and GitHub goes on its links. Before 2026-11-02 that
   *  path only signed the member in, so "connect" changed nothing (Arsen Yeremin, "Is github integration not working yet?"). */
  async function connectGitHub(id: string, login: string): Promise<boolean> {
    const a = acctOf(id); if (!a || !c.ghRead) return false;
    const g = await c.ghRead(login); if (!g?.ok || g.p.org) return false;
    const pr = JSON.parse(a.content || "{}") as Profile;
    pr.ghPublic = { login: g.p.login, city: g.p.city, fetched: g.p.fetched };
    const url = `https://github.com/${g.p.login}`;
    if (!(pr.links || []).some(l => l[1].toLowerCase() === url.toLowerCase())) pr.links = [...(pr.links || []), ["GitHub", url]];
    a.content = JSON.stringify(pr); q("UPDATE email_accounts SET content=? WHERE profile_id=?").run(a.content, id); publish(a); c.flows?.firstValue(id);
    return true;
  }
  return { googleFirst, googleOn: () => !!googleClient(), verifyPublicCity, connectGitHub, handleOf: (id: string) => (acctOf(id) as any)?.handle || null, republish, opensAt, stuckClaim, route, publish, daily, schedule, erase, isEmailPage: (id: string) => !!acctOf(id), accountByEmail, signinLinkFor, kindOf, connectCard, connectReport };
}
