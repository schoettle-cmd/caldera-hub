/**
 * caldera.social/gh/<login>: anyone's PUBLIC GitHub drawn as a Caldera city, before they join. Built only from public
 * GitHub data (profile, owned non-fork public repos, commit activity), cached on disk for a day, never storing emails.
 * Members' logins go straight to their real city. Also the README badge (/gh/<login>/badge.svg and /@<handle>/badge.svg).
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { cityData, renderCity, citySnapshot, type CityRepo, type CityData } from "../../../../caldera/packages/plugin/src/city";
import THEME_CSS from "../../../../caldera/packages/plugin/src/assets/theme.css";
import { PROFILE_CSS } from "../../../../caldera/packages/plugin/src/profile.css";
import { cityArt, cardSvg, toPng, ogTags } from "./cards";
import { GOOGLE_ICON } from "./emailpages";
import { careerEval } from "./career";
import { pickDoor } from "./pickdoor";

export interface GhPreviewCtx {
  /** Google-first sign-up on, or previewed with ?gf=1 */ googleFirst?: (url?: URL | null) => boolean;
  dataDir: string; hub: () => string; fetch: typeof fetch; token: () => Promise<string | null>;
  /** GitHub answered 401 to this key: token() gives another one next time */ refused?: (token: string) => void;
  /** the app's own sign-in for public reads, when no member key works */ appAuth?: () => string | null;
  header: string; tooMany: (key: string, max: number, windowMs?: number) => boolean; ipOf: (req: http.IncomingMessage) => string;
  /** the member handle that owns this GitHub login, if any */
  memberOf: (login: string) => string | null;
  /** a member's public city (already projected by their private-repos setting) */
  memberCity: (handle: string) => CityData | null;
  /** preview "save my city" A/B (save1): "a" control, "b" email box, null for crawlers; and the funnel counter */
  saveArm?: (req: http.IncomingMessage) => "a" | "b" | null;
  careerArm?: (req: http.IncomingMessage) => "a" | "b" | null;
  trackCareer?: (req: http.IncomingMessage, step: "cg-a" | "cg-b") => void;
  track?: (req: http.IncomingMessage, step: "save-a" | "save-b") => void;
  /** a public duel exists: the link to /pick */ pick?: () => boolean;
  pause?: number;
  /** a Frontier land hidden by a removal request (or on the do-not-add list): no preview, like removed.txt */
  hidden?: (login: string, ghId?: number) => boolean;
  /** a public city on the World map (frontier.ts): its pages show the login only, never the real name or bio */ isLand?: (login: string) => boolean;
  /** this city has a street view now (street.ts) */ street?: (login: string) => boolean;
  /** challenge-link button for a signed-in member (empty when CHALLENGE_LIVE is off) */
  challengeButton?: (login: string, req: http.IncomingMessage) => string;
}
interface Preview { org?: boolean; login: string; name: string; bio: string; html_url: string; fetched: string; city: CityData; repos: number; commits: number }
type Got = { ok: true; p: Preview } | { ok: false; status: 404 | 422 | 429 | 502; why: string };

export const LOGIN_RX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const DAY = 86_400_000;
/** pictures of people who are not members: browsers keep them 10 minutes at most, so a removal is quick everywhere */
const PREVIEW_CACHE = "public, max-age=600";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const fmt = (n: number) => n.toLocaleString("en-US");
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' https://mjonesone.com; connect-src 'self' https://mjonesone.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/** stats a badge shows: public repos and commits in the last year (public repos only) */
/** Curated /gh cities in the sitemap: the homepage featured developers + the "Try:" examples. Not every /gh page: those stay crawl-only. */
export const GH_SITEMAP = ["karpathy", "ggerganov", "lucidrains", "rasbt", "simonw", "soumith", "hwchase17", "jph00", "thomwolf", "gdb", "torvalds", "sindresorhus", "antirez", "tj"];
export function cityStats(city: CityData): { repos: number; commits: number } {
  const pub = city.districts.flatMap(d => d.repos).filter(r => !r.locked && r.public !== false);
  return { repos: pub.length, commits: pub.reduce((a, r) => a + (r.commits || 0), 0) };
}

/** The README badge. flat: a 28px shields-style pill; card: a 420x92 mini skyline with the numbers. */
export function badgeSvg(o: { who: string; repos: number; commits: number; city?: CityData | null; style?: string }): string {
  const sans = `-apple-system,'Segoe UI',Helvetica,Arial,'DejaVu Sans',sans-serif`;
  const nums = `${fmt(o.repos)} repo${o.repos === 1 ? "" : "s"} · ${fmt(o.commits)} commit${o.commits === 1 ? "" : "s"}/yr`;
  const logo = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s / 32})"><path d="M3 26 L11 10 L14 15 L17 8 L29 26 Z" fill="#A58BFA"/><circle cx="16" cy="21" r="2.4" fill="#4FB89A"/></g>`;
  // see (order caldera-github-readme-badge, 12-04; Opus design readme-badge): a fixed "See my Caldera city" pill, no numbers (GitHub caches the image)
  if (o.style === "see") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="196" height="32" viewBox="0 0 196 32" role="img" aria-label="See my Caldera city"><title>${esc(o.who)}'s city on Caldera</title>
  <clipPath id="r"><rect width="196" height="32" rx="8"/></clipPath><g clip-path="url(#r)"><rect width="34" height="32" fill="#1C1730"/><rect x="34" width="162" height="32" fill="#6D4AE8"/></g>
  <rect x="0.5" y="0.5" width="195" height="31" rx="7.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.16"/>
  ${logo(8, 7, 18)}
  <text x="115" y="20.5" text-anchor="middle" font-family="${sans}" font-size="13" font-weight="600" fill="#FFFFFF" textLength="134" lengthAdjust="spacingAndGlyphs">See my Caldera city</text></svg>`;
  }
  if (o.style !== "card") {
    const left = "GitHub city", lw = Math.round(left.length * 6.6 + 34), rw = Math.round(nums.length * 6.3 + 20), W = lw + rw;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="28" viewBox="0 0 ${W} 28" role="img" aria-label="${esc(left)}: ${esc(nums)}"><title>${esc(o.who)}'s GitHub city on Caldera: ${esc(nums)}</title>
<clipPath id="r"><rect width="${W}" height="28" rx="6"/></clipPath><g clip-path="url(#r)"><rect width="${lw}" height="28" fill="#1C1730"/><rect x="${lw}" width="${rw}" height="28" fill="#6D4AE8"/></g>
${logo(8, 5, 18)}<g font-family="${sans}" font-size="12" font-weight="600"><text x="30" y="18.5" fill="#F2F2F5">${esc(left)}</text><text x="${lw + 10}" y="18.5" fill="#FFFFFF">${esc(nums)}</text></g></svg>`;
  }
  // card: the tallest buildings as a little skyline (heights by commits, windows lit for this week's work)
  const repos = (o.city?.districts.flatMap(d => d.repos) || []).filter(r => !r.locked && r.public !== false).sort((a, b) => b.commits - a.commits).slice(0, 14);
  const max = Math.max(1, ...repos.map(r => r.commits)), W = 420, H = 92, base = 78, colors = ["#3178C6", "#E8C547", "#4FB89A", "#E07A4F", "#8B6CF6", "#F05138", "#8A8A93"];
  const lang = (l: string) => colors[["TypeScript", "JavaScript", "Python", "HTML", "Rust", "Swift"].indexOf(l)] ?? colors[6];
  const order: CityRepo[] = []; repos.forEach((r, i) => i % 2 ? order.push(r) : order.unshift(r));   // tallest in the middle
  let x = 14; const bw = 9, gap = 3; const bars: string[] = [];
  for (const r of order) {
    const h = Math.max(8, Math.round(Math.sqrt(r.commits / max) * 56)), y = base - h;
    let win = ""; for (let wy = y + 4; wy < base - 4; wy += 6) win += `<rect x="${x + 2}" y="${wy}" width="2" height="2" fill="${r.week > 0 ? "#FFD98A" : "#0A101E"}" fill-opacity="${r.week > 0 ? 0.95 : 0.5}"/><rect x="${x + 5}" y="${wy}" width="2" height="2" fill="${r.week > 0 ? "#FFD98A" : "#0A101E"}" fill-opacity="${r.week > 0 ? 0.8 : 0.5}"/>`;
    bars.push(`<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="1" fill="${lang(r.language)}"/>${win}`); x += bw + gap;
  }
  if (!bars.length) bars.push(`<text x="20" y="60" font-family="${sans}" font-size="11" fill="#8A8A93">no public repos yet</text>`);
  const tx = Math.max(x + 14, 150);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.who)}'s GitHub city: ${esc(nums)}"><title>${esc(o.who)}'s GitHub city on Caldera</title>
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151227"/><stop offset="1" stop-color="#231C3D"/></linearGradient></defs>
<rect width="${W}" height="${H}" rx="12" fill="url(#sky)"/><rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="11.5" fill="none" stroke="#3A2F5C"/>
<rect x="10" y="${base}" width="${Math.max(40, x - 6)}" height="2" rx="1" fill="#3A2F5C"/>${bars.join("")}
<g font-family="${sans}"><text x="${tx}" y="34" font-size="15" font-weight="700" fill="#F2F2F5">${esc(o.who.length > 22 ? o.who.slice(0, 21) + "…" : o.who)}</text>
<text x="${tx}" y="54" font-size="12.5" fill="#C9C2E8">${esc(nums)}</text>
<text x="${tx + 16}" y="75" font-size="11" fill="#9D8CE0">GitHub city on Caldera</text></g>${logo(tx - 2, 63, 15)}</svg>`;
}

export function ghPreview(c: GhPreviewCtx) {
  const dir = path.join(c.dataDir, "gh-preview");
  const file = (login: string, ext: string) => path.join(dir, login.toLowerCase() + ext);
  // removals (Privacy Policy; optout.ts holds the lists): no page, badge or card, and GitHub is never asked about the login
  const removed = (login: string, ghId?: number) => !c.memberOf(login.toLowerCase()) && !!c.hidden?.(login, ghId);
  const inflight = new Map<string, Promise<Got>>(); let running = 0; const waiters: (() => void)[] = [];

  async function gh(auth: string | null, p: string): Promise<{ status: number; body: any; left: number }> {
    const r = await c.fetch("https://api.github.com" + p, { headers: { accept: "application/vnd.github+json", "user-agent": "caldera-hub", ...(auth ? { authorization: auth } : {}) }, signal: AbortSignal.timeout(8000) });
    let body: any = null; try { body = await r.json(); } catch { /* 202 / empty */ }
    return { status: r.status, body, left: Number(r.headers?.get?.("x-ratelimit-remaining") ?? NaN) };
  }
  function cached(login: string, maxAge = DAY): Preview | { missing: string } | null {
    try { const j = JSON.parse(fs.readFileSync(file(login, ".json"), "utf8")); if (Date.now() - Date.parse(j.fetched) > (j.missing ? 6 * 3600_000 : maxAge)) return null; return j; } catch { return null; }
  }
  async function build(login: string): Promise<Got> {
    if (removed(login)) return { ok: false, status: 404, why: "removed" };
    // a member's key first; one that GitHub refuses is put aside and the next one is tried, then the app's own sign-in
    const who = `/users/${encodeURIComponent(login)}`;
    let auth: string | null = null, u: Awaited<ReturnType<typeof gh>> | null = null;
    for (let i = 0; i < 3; i++) {
      const token = await c.token().catch(() => null); if (!token) break;
      auth = "Bearer " + token; u = await gh(auth, who);
      if (u.status !== 401) break;
      c.refused?.(token);
    }
    if (!u || (u.status !== 200 && u.status !== 404)) { const app = c.appAuth?.() || null; if (app || !u) { auth = app; u = await gh(auth, who); } }
    if (u.status !== 200 && u.status !== 404) console.error("gh preview: GitHub", u.status);
    if (u.status === 404) return { ok: false, status: 404, why: "missing" };
    if (u.status !== 200 || !u.body?.login) return { ok: false, status: 502, why: "github" };
    if (removed(u.body.login, Number(u.body.id))) return { ok: false, status: 404, why: "removed" };   // the same account under a new name
    // people and organizations (company cities); bots and anything else are refused
    const org = u.body.type === "Organization";
    if (u.body.type !== "User" && !org) return { ok: false, status: 422, why: "org" };
    const me = u.body, repos: any[] = [];
    const list = org ? `/orgs/${encodeURIComponent(me.login)}/repos?type=public&sort=pushed` : `/users/${encodeURIComponent(me.login)}/repos?type=owner&sort=pushed`;
    for (let pg = 1; pg <= 1; pg++) { const r = await gh(auth, `${list}&per_page=100&page=${pg}`); if (r.status !== 200 || !Array.isArray(r.body)) break; repos.push(...r.body); }
    const own = repos.filter(r => !r.fork && !r.private && !r.archived).slice(0, 100);
    const stats: Record<string, { weeks: number[]; commits: number; week: number }> = {};
    // commit stats for the 20 most recently pushed repos, 10 at a time with a short timeout (was one by one: 5-11s cold);
    // skipped when the API budget runs low so a traffic spike still draws a city (from sizes) instead of failing
    const want = Number.isFinite(u.left) && u.left < 600 ? [] : own.slice(0, 20);
    const one = async (r: any) => {
      try { const w = await Promise.race([gh(auth, `/repos/${r.full_name}/stats/commit_activity`), new Promise<null>(ok => setTimeout(() => ok(null), 4000))]);
        if (w && w.status === 200 && Array.isArray(w.body) && w.body.length) { const t52 = w.body.slice(-52).map((x: any) => Number(x.total) || 0); stats[r.full_name] = { weeks: t52.slice(-12), commits: t52.reduce((a: number, b: number) => a + b, 0), week: Number(w.body[w.body.length - 1].total) || 0 }; } } catch { /* fall back */ }
    };
    for (let i = 0; i < want.length; i += 10) { await Promise.all(want.slice(i, i + 10).map(one)); if (c.pause && i + 10 < want.length) await new Promise(r => setTimeout(r, c.pause)); }
    const cityRepos: CityRepo[] = own.map(r => { const s = stats[r.full_name];
      return { name: r.name, project: r.language || "Other", public: true, language: r.language || "Other", commits: s ? s.commits : (r.size ? 1 : 0), weeks: s?.weeks || [], week: s?.week || 0, today: 0,
        pushed: r.pushed_at, created: r.created_at, size: r.size, url: r.html_url, description: String(r.description || "").slice(0, 200) }; });
    const city = cityData(cityRepos, () => ({ n: 0, paths: [] }), new Date().toISOString());
    city.private = false;   // public data only: no "private view" wording
    const st = cityStats(city);
    // only public profile fields we show; never the email
    const p: Preview = { ...(org ? { org: true } : {}), login: me.login, name: String(me.name || me.login).slice(0, 80), bio: String(me.bio || "").slice(0, 200), html_url: me.html_url, fetched: new Date().toISOString(), city, repos: st.repos, commits: st.commits };
    if (removed(login)) return { ok: false, status: 404, why: "removed" };   // taken off while GitHub answered: store nothing
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file(login, ".json"), JSON.stringify(p)); fs.rmSync(file(login, ".png"), { force: true });
    return { ok: true, p };
  }
  /** cached preview, or a fresh build (4 at a time; per-IP and global limits on fresh builds) */
  async function get(login: string, req: http.IncomingMessage | null): Promise<Got> {
    if (removed(login)) return { ok: false, status: 404, why: "removed" };
    const hit = cached(login);
    if (hit && "missing" in hit) return { ok: false, status: hit.missing === "org" ? 422 : 404, why: hit.missing };
    if (hit) return { ok: true, p: hit };
    const key = login.toLowerCase(), live = inflight.get(key); if (live) return live;
    if (req && (c.tooMany("ghprev:" + c.ipOf(req), 20) || c.tooMany("ghprev:all", 400))) return { ok: false, status: 429, why: "busy" };
    const job = (async (): Promise<Got> => {
      if (running >= 4) await new Promise<void>(r => waiters.push(r));
      running++;
      try {
        const g = await build(login);
        if (!g.ok && (g.why === "missing" || g.why === "org")) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file(login, ".json"), JSON.stringify({ missing: g.why, fetched: new Date().toISOString() })); }
        return g;
      } catch (e: any) { console.error("gh preview", login, e?.message); return { ok: false, status: 502, why: "github" }; }
      finally { running--; waiters.shift()?.(); inflight.delete(key); }
    })();
    inflight.set(key, job); return job;
  }

  const send = (res: http.ServerResponse, status: number, type: string, body: string | Buffer, cache = "no-cache", extra: Record<string, string> = {}) => {
    res.writeHead(status, { "content-type": type, "cache-control": cache, ...extra }); res.end(body);
  };
  const sitePage = (title: string, inner: string, head = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>${head}<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/theme.css"><link rel="stylesheet" href="/assets/site.css"><style>${PAGE_CSS}</style></head><body>${c.header}<main class="ghp-land">${inner}</main><script src="/assets/site.js" defer></script></body></html>`;
  const seeForm = (val = "", big = false) => `<form class="ghp-form${big ? " big" : ""}" method="get" action="/gh" role="search"><label class="vh" for="ghp-u">GitHub username</label><span class="ghp-at">github.com/</span><input id="ghp-u" name="u" value="${esc(val)}" placeholder="username" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="39" pattern="[A-Za-z0-9-]{1,39}" required><button type="submit">See the city</button></form>`;

  function landing(): string {
    const ex = ["torvalds", "sindresorhus", "karpathy", "simonw", "antirez", "tj"];
    return sitePage("See any GitHub as a city - Caldera", `<h1>See any GitHub as a city</h1>
<p class="lede">Type a GitHub username. Every public repo becomes a building: taller means more commits in the last 12 months, lit windows mean work this week. Built from public data only.</p>
${seeForm("", true)}<p class="ghp-ex">Try: ${ex.map(l => `<a href="/gh/${l}">@${l}</a>`).join(" &middot; ")}</p><p class="ghp-ex">Or a company: ${["vercel", "supabase", "huggingface", "anthropics"].map(l => `<a href="/gh/${l}">@${l}</a>`).join(" &middot; ")}</p>
<p class="ghp-small">Want yours to come alive, with live visitors, your AI agents flying over the repos they're working in, and people who build the same things? <a rel="nofollow" href="/auth/github?back=/me">Sign up with GitHub</a>.</p>`,
      ogTags({ url: `${c.hub()}/gh`, image: `${c.hub()}/world/preview.png`, title: "See any GitHub as a city", description: "Type a GitHub username and walk their public repos as a living city. Caldera, the social network for GitHub and Obsidian." }));
  }
  function careerPage(login: string, name: string, city: CityData, member: string | null, gated = false, gf = false): string {
    const e = careerEval(city), first = (name && name !== login ? name.split(/\s+/)[0] : "") || `@${login}`;
    const art = /^[AEIOU]/.test(e.style.name) ? "an" : "a";
    const cityUrl = member ? `/@${member}/city.html` : `/gh/${login}`;
    const num = (n: string, l: string) => `<div><b>${n}</b><span>${l}</span></div>`;
    // share (idrlabs: every shared link previews the person's own result); ?s=1 counts arrivals from a shared link as career-shared
    const shareUrl = `${c.hub()}/gh/${login}/career?s=1`, shareText = `${first} builds like ${art} ${e.style.name}. What does your GitHub say?`;
    const share = `<div class="ce-share"><span>Share this read</span><a href="https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}" target="_blank" rel="noopener">X</a><a href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}" target="_blank" rel="noopener">LinkedIn</a><a href="https://bsky.app/intent/compose?text=${encodeURIComponent(shareText + " " + shareUrl)}" target="_blank" rel="noopener">Bluesky</a></div>`;
    const sec = (t: string, inner: string) => `<section><h2>${t}</h2>${inner}</section>`;
    const go = member ? `<a class="ce-go" href="${cityUrl}">See the city</a>` : gf ? `<a rel="nofollow" class="ce-go" href="/auth/google?gh=${esc(login)}" style="display:inline-flex;align-items:center;gap:10px">${GOOGLE_ICON}Save your scan with Google</a><p class="ce-sub">Your account is made in one step. Connect GitHub and Obsidian later if you like. By continuing you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>` : `<a rel="nofollow" class="ce-go" href="/auth/github?back=${encodeURIComponent(cityUrl)}">Put this on my free profile</a><p class="ce-sub">30 seconds with GitHub. It never sees your code.</p>`;
    const tail = member ? "" : `<div class="ce-end"><h2>Is this you?</h2><p>A free Caldera profile shows this work to people who can find and message you.</p>${go}<a class="ce-alt" href="${cityUrl}">See the city first</a></div>`;
    const body = !e.repos ? `<h1>No public work to read yet</h1><p class="ce-lead">@${esc(login)} has no public repos. Try another username below.</p>` : `<h1>${esc(first)} builds like ${art} ${esc(e.style.name)}.</h1><p class="ce-lead">${esc(e.style.line)}</p>
<a class="ce-sky" href="${cityUrl}" aria-label="See the city"><img src="/gh/${esc(login)}/skyline.svg" alt="" width="780" height="200"></a>
<div class="ce-nums">${num(fmt(e.repos), "public repos")}${num(fmt(e.commits), "commits in the last 12 months")}${e.span && e.activeWeeks >= Math.max(3, e.span / 4) ? num(`${e.activeWeeks} of ${e.span}`, "recent weeks active") : e.languages.length ? num(fmt(e.languages.length), e.languages.length === 1 ? "language" : "languages") : ""}</div>
${share}
${gated ? (gf ? `<p style="margin:18px 0 8px"><a rel="nofollow" class="ghp-gbtn" href="/auth/google?gh=${esc(login)}">${GOOGLE_ICON}Save your scan with Google</a></p><p class="ce-sub">Your account is made in one step and shows the whole read. Or get it by email:</p>` : "") + careerGate(login) : `${go}
${e.roles.length ? sec("Jobs this work fits", `<div class="ce-roles">${e.roles.map(r => `<div><b>${esc(r.role)}</b><span>${esc(r.why)}</span></div>`).join("")}</div>`) : ""}
${e.proof.length ? sec("Your proof", `<ul>${e.proof.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`) : ""}
${e.next.length ? sec("Do these next", `<ol>${e.next.map(x => `<li>${esc(x)}</li>`).join("")}</ol>`) : ""}
${tail}`}`;
    return sitePage(`${first} builds like ${art} ${e.style.name} - Caldera`, `<div class="ce"><p class="ce-eye">@${esc(login)} / career read</p>${body}<p class="ce-fine">Free, from public GitHub data only. Commit counts cover the most recently pushed repos, and private or work repos aren't counted, so this is a partial picture. It comes from simple rules and isn't a rating of anyone.${member ? "" : ` Is this yours? <a href="/claim/${encodeURIComponent(login)}/remove">Take me off</a>.`}</p><div class="ce-next"><p>Read another GitHub</p>${seeForm()}</div></div>`, `<meta name="robots" content="noindex">${e.repos ? ogTags({ url: `${c.hub()}/gh/${login}/career`, image: `${c.hub()}/gh/${login}/card.png`, title: `${first} builds like ${art} ${e.style.name}`, description: e.style.line }) : ""}<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500&family=IBM+Plex+Sans:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,600&display=swap"><style>${CAREER_CSS}</style>`);
  }
  function notFound(login: string, why: string): string {
    const msg = why === "org" ? `@${esc(login)} isn't a person or an organization, so there's no city to draw.`
      : why === "busy" ? "Lots of cities are being drawn right now. Try again in a few minutes."
      : why === "github" ? "GitHub didn't answer just now. Try again in a minute."
      : `There's no GitHub user called @${esc(login)}.`;
    return sitePage("GitHub city - Caldera", `<h1>${why === "busy" ? "Busy" : "No city here"}</h1><p class="lede">${msg}</p>${seeForm(why === "missing" ? "" : login, true)}`, `<meta name="robots" content="noindex">`);
  }
  function snippet(target: string, img: string, label: string): string {
    return `[![${label}](${img})](${target})`;
  }
  // save1 "b" arm (Mike 2026-10-29: a gentler first step than GitHub sign-in): email yourself the city at the moment you
  // like it. Posts to the email sign-up route (same bot trap); the email carries the city link, the claim button and the badge.
  const saveForm = (login: string) => `<form class="ghp-save" method="post" action="/signin/signup-email"><input type="hidden" name="city" value="${esc(login)}"><span style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></span><label for="ghp-se">Not ready to sign up? Save your city: we'll email you the link and your README badge.</label><span class="ghp-se-row"><input id="ghp-se" type="email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com"><button class="ghp-btn ghost" type="submit">Email me my city</button></span></form>`;
  // cg1 "b": one email field for the rest of the read. It sends the same one-off city email as the save box and stores nothing.
  const trap = `<span style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></span>`;
  const careerFine = "We email you this city's link and README badge once. No mailing list.";
  const careerGate = (login: string) => `<form class="ce-gate" method="post" action="/signin/signup-email"><input type="hidden" name="city" value="${esc(login)}"><input type="hidden" name="from" value="career">${trap}<h2>See the rest of this read, free</h2><p>The jobs this work fits, your proof and what to do next.</p><label for="ce-email">Your email</label><input id="ce-email" type="email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com"><button class="ce-go" type="submit">Show my full read</button><p class="ce-sub">${careerFine}</p></form>`;
  const careerOffer = (login: string) => `<form class="ghp-save" method="post" action="/signin/signup-email"><input type="hidden" name="city" value="${esc(login)}"><input type="hidden" name="from" value="career">${trap}<label for="ghp-se">What jobs does this GitHub fit? Get the free career read: builder style, jobs, proof and what to do next.</label><span class="ghp-se-row"><input id="ghp-se" type="email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com"><button class="ghp-btn ghost" type="submit">Show my career read</button></span><span class="ghp-mut ghp-fineprint">${careerFine}</span></form>`;
  function previewPage(p: Preview, back: string, save = false, offer = false, gf = false, chBtn = ""): string {
    const hub = c.hub(), url = `${hub}/gh/${p.login}`, who = p.name && p.name !== p.login ? `${p.name} (@${p.login})` : `@${p.login}`;
    let html = renderCity({ name: p.name || p.login, github: p.html_url, theme: "dark" }, p.city);
    const md = snippet(url, `${url}/badge.svg?style=card`, "My GitHub city on Caldera"), share = `${who}'s public GitHub as a living city`;
    // above the city: one short line + the claim button + what claiming adds (Mike 2026-10-30: why no sign-ups; the preview gave
  // the city, badge and share links away and never said what signing up adds), so the city itself is on the first screen (phones too)
    const top = `<section class="ghp-top" aria-label="About this preview"><span class="ghp-pill">Preview</span><span class="ghp-top-t"><b>@${esc(p.login)}'s public GitHub as a city.</b> <span class="ghp-mut">${c.isLand?.(p.login) ? "From public GitHub activity, not a member." : "Not on Caldera yet."}</span></span>${p.org ? "" : `<a class="ghp-btn ghost" href="/gh/${esc(p.login)}/career">See the career read</a>`}${c.street?.(p.login) ? `<a class="ghp-btn ghost" href="/street/${esc(p.login)}">Watch the street view</a>` : ""}${p.org ? `<a class="ghp-btn ghost" href="#ghp-md">Put it on your site</a>` : `${gf ? `<a rel="nofollow" class="ghp-gbtn" href="/auth/google?gh=${esc(p.login)}">${GOOGLE_ICON}Save your scan with Google</a><span class="ghp-alt">Or <a rel="nofollow" href="/auth/github?back=${encodeURIComponent(back)}">use GitHub</a> or <a rel="nofollow" href="/join/developer?gh=${esc(p.login)}">use email</a></span>` : `<a rel="nofollow" class="ghp-btn" href="/auth/github?back=${encodeURIComponent(back)}">Is this you? Claim it with GitHub</a><a rel="nofollow" class="ghp-btn ghost" href="/join/developer?gh=${esc(p.login)}">Use email instead, no GitHub connection</a>`}<p class="ghp-why">Claiming brings it alive: add one line to your site and its visitors parachute in as they arrive, your AI agents fly over the repos they're working in, it rebuilds every 6 hours, and you can meet developers who build the same things. Free, about 30 seconds, read-only.</p>`}${save && !p.org ? (offer ? careerOffer(p.login) : saveForm(p.login)) : ""}${p.org ? "" : chBtn}</section>`;
    // under the city: the README badge in plain view (the main way a city spreads), sharing, another lookup, the fine print
    const below = `<section class="ghp-banner ghp-below" aria-label="Share this city">
<div class="ghp-badge open">${p.org ? `<h2 class="ghp-h">Put this city in your README or careers page</h2><p class="ghp-mut">Paste this into the org profile README (github.com/${esc(p.login)}/.github, profile/README.md) or link it from your engineering or careers page. It stays up to date on its own.</p>` : `<h2 class="ghp-h">Put this city in your GitHub README</h2><p class="ghp-mut">Paste this into your profile README (github.com/${esc(p.login)}/${esc(p.login)}). It stays up to date on its own.</p>`}<img src="/gh/${esc(p.login)}/badge.svg?style=card" alt="GitHub city badge" width="420" height="92"><pre id="ghp-md">${esc(md)}</pre><button class="ghp-btn" type="button" data-copy-el="ghp-md">Copy Markdown</button> <span class="ghp-mut">A smaller one: <code>/badge.svg</code> without <code>?style=card</code>.</span></div>
<div class="ghp-b-actions"><span class="ghp-share"><a class="ghp-btn ghost" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(share)}&url=${encodeURIComponent(url)}" target="_blank" rel="noopener">Post on X</a><a class="ghp-btn ghost" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}" target="_blank" rel="noopener">LinkedIn</a><a class="ghp-btn ghost" href="https://bsky.app/intent/compose?text=${encodeURIComponent(share + " " + url)}" target="_blank" rel="noopener">Bluesky</a><button class="ghp-btn ghost" type="button" data-copy="${esc(url)}">Copy link</button></span></div>
<div class="ghp-b-see"><p class="ghp-mut" style="margin:0 0 6px">See anyone's city:</p>${seeForm()}</div>
<p class="ghp-small" style="margin:8px 0 0">&#128274; Claiming is read-only: your public profile and email. Caldera can't see your code or private repos; GitHub enforces it. <a href="/security">How we keep it safe</a></p>
<p class="ghp-fine">Built from public GitHub data only (${fmt(p.repos)} public repos, ${fmt(p.commits)} commits in the last year across the 20 most recently pushed), refreshed daily. Is this yours? <a href="/claim/${encodeURIComponent(p.login)}/remove">Take me off</a> at any time. It comes down at once.</p></section>`;
    html = html.replace('<meta name="robots" content="noindex, nofollow">', "")
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(who)}'s GitHub city - Caldera</title><meta name="description" content="${esc(`${who}'s public GitHub as a living city on Caldera: ${fmt(p.repos)} public repos.${p.bio ? " " + p.bio : ""}`)}">` + ogTags({ url, image: `${url}/card.png?v=${Date.parse(p.fetched) % 1e8}`, title: `@${p.login}'s GitHub city`, description: `${p.bio ? p.bio + " " : ""}${fmt(p.repos)} public repos as a living city on Caldera.` }))
      .replace('<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">')
      .replace('href="assets/theme.css"', 'href="/gh/assets/theme.css"').replace('href="assets/profile.css"', 'href="/gh/assets/profile.css"')
      .replace(/href="index\.html"/g, `href="${esc(p.html_url)}" target="_blank" rel="noopener"`)
      .replace("</head>", `<link rel="canonical" href="${esc(url)}"><style>${PAGE_CSS}</style></head>`)
      .replace(/<body([^>]*)>/, (_m, a) => `<body${a}>${c.header}`)
      .replace('<main class="note"><div class="c-main">', `<main class="note"><div class="c-main">${top}`)
      .replace(/(<div class="c-stats">(?:<div>.*?<\/div>){4}<\/div>)([\s\S]*?)(<div class="c-table-wrap")/, (_m, st, mid, tw) => `${mid}${below}${st}${tw}`)
      .replace(" The houses around each district are the Obsidian notes about that project.", " Here, districts are languages.")
      .replace("<div><b>0</b><span>notes in town</span></div>", `<div><b>${new Set(p.city.districts.flatMap(d => d.repos.map(r => r.language))).size}</b><span>languages</span></div>`)
      // the last line of the page, right above the footer's "World map": these people did not join, so it stands beside no text about their city
      .replace("</body>", `${c.pick?.() ? pickDoor("gh", "", "max-width:1080px;margin:14px auto;padding:0 clamp(16px,4vw,24px);box-sizing:border-box") : ""}<script>${COPY_JS}</script><script src="/assets/site.js" defer></script></body>`);
    return html;
  }

  async function memberBadge(res: http.ServerResponse, handle: string, style: string): Promise<void> {
    const city = c.memberCity(handle);
    if (!city) return send(res, style === "see" ? 200 : 404, "image/svg+xml; charset=utf-8", badgeSvg({ who: "@" + handle, repos: 0, commits: 0, style }), "public, max-age=600");   // see holds no data: 200, so a README never shows a broken image
    const st = cityStats(city);
    send(res, 200, "image/svg+xml; charset=utf-8", badgeSvg({ who: "@" + handle, repos: st.repos, commits: st.commits, city, style }), "public, max-age=3600", { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" });
  }

  async function route(req: http.IncomingMessage, res: http.ServerResponse, url: URL, p: string): Promise<boolean> {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    if (p === "/gh/assets/theme.css") { send(res, 200, "text/css; charset=utf-8", THEME_CSS as unknown as string, "public, max-age=3600"); return true; }
    if (p === "/gh/assets/profile.css") { send(res, 200, "text/css; charset=utf-8", PROFILE_CSS, "public, max-age=3600"); return true; }
    if (p === "/gh" || p === "/gh/") {
      const u = String(url.searchParams.get("u") || "").trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\/.*$/, "");
      if (u) { res.writeHead(302, { location: LOGIN_RX.test(u) ? `/gh/${u}${url.searchParams.get("hero") === "sample" ? "?hero=sample" : ""}` : "/gh" }); res.end(); return true; }
      send(res, 200, "text/html; charset=utf-8", landing(), "public, max-age=300", { "content-security-policy": CSP }); return true;
    }
    const m = p.match(/^\/gh\/([^/]+)(\/badge\.svg|\/card\.png|\/career|\/skyline\.svg|\/)?$/); if (!m) return false;
    const login = decodeURIComponent(m[1]); if (!LOGIN_RX.test(login)) { send(res, 404, "text/html; charset=utf-8", notFound(login.slice(0, 39), "missing"), "no-cache", { "content-security-policy": CSP }); return true; }
    const style = url.searchParams.get("style") === "card" ? "card" : "flat";
    const member = c.memberOf(login.toLowerCase());
    if (member) {
      if (m[2] === "/skyline.svg") { const city = c.memberCity(member); send(res, 200, "image/svg+xml; charset=utf-8", skylineSvg(city), "public, max-age=3600", { "content-security-policy": "default-src 'none'" }); return true; }
      if (m[2] === "/career") { const city = c.memberCity(member); if (city) { send(res, 200, "text/html; charset=utf-8", careerPage(login, "", city, member), "no-cache", { "content-security-policy": CSP }); return true; } }
      if (m[2] === "/badge.svg") { await memberBadge(res, member, style); return true; }
      if (m[2] === "/card.png") { res.writeHead(302, { location: `/@${member}/card.png` }); res.end(); return true; }
      // a post's tag and the member's ref stay on the address (campaign.ts, refcount.ts)
      const keep = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "ref"].map(k => [k, url.searchParams.get(k) || ""]).filter(([, v]) => /^[A-Za-z0-9._-]{1,60}$/.test(v!)).map(([k, v]) => `${k}=${v}`).join("&");
      res.writeHead(302, { location: `/@${member}/city.html${keep ? "?" + keep : ""}` }); res.end(); return true;
    }
    if (m[2] === "/") { res.writeHead(301, { location: `/gh/${login}${url.searchParams.get("gf") === "1" ? "?gf=1" : ""}` }); res.end(); return true; }
    if (removed(login)) {
      if (m[2] === "/badge.svg") { send(res, 404, "image/svg+xml; charset=utf-8", badgeSvg({ who: "@" + login, repos: 0, commits: 0, style }), "no-cache"); return true; }
      if (m[2] === "/card.png") { res.writeHead(302, { location: "/world/preview.png" }); res.end(); return true; }
      send(res, m[2] === "/career" ? 404 : 410, "text/html; charset=utf-8", sitePage("GitHub city - Caldera", `<h1>Removed</h1><p class="lede">This preview was removed at its owner's request.</p>`, `<meta name="robots" content="noindex">`), "no-cache", { "content-security-policy": CSP }); return true;
    }
    let g = await get(login, req); if (g.ok && c.isLand?.(login)) g = { ok: true, p: { ...g.p, name: g.p.login, bio: "" } };
    if (m[2] === "/skyline.svg") { send(res, g.ok ? 200 : 404, "image/svg+xml; charset=utf-8", skylineSvg(g.ok ? g.p.city : null), PREVIEW_CACHE, { "content-security-policy": "default-src 'none'" }); return true; }
    if (m[2] === "/badge.svg") {
      if (!g.ok) { send(res, g.status === 429 || g.status === 502 ? 503 : 404, "image/svg+xml; charset=utf-8", badgeSvg({ who: "@" + login, repos: 0, commits: 0, style }), "public, max-age=300"); return true; }
      send(res, 200, "image/svg+xml; charset=utf-8", badgeSvg({ who: "@" + g.p.login, repos: g.p.repos, commits: g.p.commits, city: g.p.city, style }), PREVIEW_CACHE, { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" });
      return true;
    }
    if (m[2] === "/card.png") {
      if (!g.ok) { res.writeHead(302, { location: "/world/preview.png" }); res.end(); return true; }
      const f = file(login, ".png");
      try { if (!fs.existsSync(f)) { const png = await toPng(cardSvg({ handle: g.p.login, name: g.p.name, headline: `GitHub city: ${fmt(g.p.repos)} public repos, ${fmt(g.p.commits)} commits in the last 12 months`, host: c.hub().replace(/^https?:\/\//, ""), path: `/gh/${g.p.login}`, city: cityArt(citySnapshot(g.p.city, { name: g.p.name })) })); if (removed(login)) { res.writeHead(302, { location: "/world/preview.png", "cache-control": "no-store" }); res.end(); return true; } fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, png); }
        send(res, 200, "image/png", fs.readFileSync(f), PREVIEW_CACHE); }
      catch (e: any) { console.error("gh card", e?.message); res.writeHead(302, { location: "/world/preview.png" }); res.end(); }
      return true;
    }
    if (!g.ok) { send(res, g.status, "text/html; charset=utf-8", notFound(login, g.why), "no-cache", { "content-security-policy": CSP }); return true; }
    if (g.p.login !== login) { res.writeHead(301, { location: `/gh/${g.p.login}${m[2] === "/career" ? "/career" : ""}${url.searchParams.get("gf") === "1" ? "?gf=1" : ""}` }); res.end(); return true; }   // canonical case
    if (m[2] === "/career") {
      if (g.p.org) { res.writeHead(302, { location: `/gh/${g.p.login}` }); res.end(); return true; }
      const cg = c.careerArm ? c.careerArm(req) : null, full = url.searchParams.get("full") === "1";
      if (cg && !full && c.trackCareer) c.trackCareer(req, cg === "b" ? "cg-b" : "cg-a");
      send(res, 200, "text/html; charset=utf-8", careerPage(g.p.login, g.p.name, g.p.city, null, cg === "b" && !full, !!c.googleFirst?.(url)), c.careerArm ? "private, max-age=0" : "public, max-age=600", { "content-security-policy": CSP }); return true;
    }
    const arm = c.saveArm ? c.saveArm(req) : null;
    // save1 ended 2026-10-30 (Mike: yes): everyone gets the email box; still counted as save-b. Crawlers (null) don't.
    if (arm && c.track) c.track(req, "save-b");
    const cg = !g.p.org && c.careerArm ? c.careerArm(req) : null;
    if (cg && c.trackCareer) c.trackCareer(req, cg === "b" ? "cg-b" : "cg-a");
    const chBtn = !g.p.org && c.challengeButton ? c.challengeButton(g.p.login, req) : "";
    send(res, 200, "text/html; charset=utf-8", previewPage(g.p, `/gh/${g.p.login}`, !!arm, cg === "b", !!c.googleFirst?.(url), chBtn), c.saveArm || chBtn ? "private, max-age=0" : "public, max-age=600", { "content-security-policy": CSP }); return true;
  }
  /** one public GitHub user (Frontier lookup): numeric id, type, name, public repo and follower counts. Never the email. */
  async function user(login: string): Promise<{ status: number; id?: number; login?: string; type?: string; name?: string; repos?: number; followers?: number }> {
    if (removed(login)) return { status: 404 };
    const token = await c.token().catch(() => null), u = await gh(token, `/users/${encodeURIComponent(login)}`);
    if (u.status !== 200 || !u.body?.login) return { status: u.status === 404 ? 404 : 502 };
    return { status: 200, id: Number(u.body.id), login: String(u.body.login), type: String(u.body.type || ""), name: String(u.body.name || u.body.login).slice(0, 80), repos: Number(u.body.public_repos) || 0, followers: Number(u.body.followers) || 0 };
  }
  return { route, memberBadge, get, user, badgeSnippet: (handle: string) => snippet(`${c.hub()}/@${handle}/city.html`, `${c.hub()}/@${handle}/badge.svg?style=card`, "My GitHub city on Caldera") };
}

const COPY_JS = `document.addEventListener('click',function(e){var b=e.target.closest('[data-copy],[data-copy-el]');if(!b)return;var t=b.getAttribute('data-copy')||((document.getElementById(b.getAttribute('data-copy-el'))||{}).textContent||'');
var done=function(){var l=b.textContent;b.textContent='Copied';setTimeout(function(){b.textContent=l},1600)};if(navigator.clipboard)navigator.clipboard.writeText(t).then(done,function(){});});`;

/** The career read's wide skyline: tallest public repos in the middle, heights by commits, the tallest in violet. Counts only. */
function skylineSvg(city: CityData | null): string {
  const repos = (city?.districts.flatMap(d => d.repos) || []).filter(r => !r.locked && r.public !== false && r.kind === undefined).sort((a, b) => b.commits - a.commits).slice(0, 15);
  const order: CityRepo[] = []; repos.forEach((r, i) => i % 2 ? order.push(r) : order.unshift(r));
  const W = 780, H = 200, base = 198, max = Math.max(1, ...repos.map(r => r.commits)), step = W / Math.max(order.length, 8), left = (W - step * order.length) / 2, bw = step * 0.78;
  const bars = order.map((r, i) => {
    const h = Math.round(34 + (Math.log1p(r.commits) / Math.log1p(max)) * 150), x = left + i * step + (step - bw) / 2, y = base - h, top = r === repos[0];
    let win = ""; const c = Math.max(2, Math.floor(bw / 13));
    for (let wy = y + 9; wy < base - 8; wy += 14) for (let k = 0; k < c; k++) win += `<rect x="${(x + (bw - (c * 6 + (c - 1) * 7)) / 2 + k * 13).toFixed(1)}" y="${wy}" width="6" height="7" fill="${r.week > 0 ? "#FFD98A" : "#10141F"}" fill-opacity="${r.week > 0 ? .95 : .55}"/>`;
    return `<rect x="${x.toFixed(1)}" y="${y}" width="${bw.toFixed(1)}" height="${h}" rx="2" fill="${top ? "#8B6CF6" : "#3E9C80"}"/>${win}`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${bars}<rect y="${base}" width="${W}" height="2" fill="#4FB89A"/></svg>`;
}
const CAREER_CSS = `.ghp-gbtn{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 18px 0 14px;border-radius:999px;background:#fff;color:#1f1f1f!important;border:1px solid #747775;font:500 15px Roboto,"IBM Plex Sans",Arial,sans-serif;text-decoration:none}.ghp-gbtn:hover{background:#f2f2f2}.ce-share{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 18px;font-size:14px;color:var(--text-muted,#A3A3AD)}.ce-share span{flex:1 1 100%}.ce-share a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border:1px solid var(--line-strong,#3A3A44);border-radius:999px;color:var(--text-strong,#F2F2F5)!important;text-decoration:none;font-weight:500}.ce-gate{margin:20px 0 0;padding:20px;border:1px solid var(--line-strong,#3A3A44);border-radius:16px}.ce-gate p{margin:6px 0 14px;font-size:16px;line-height:1.45;text-align:left}.ce-gate label{display:block;margin:0 0 6px;font-size:13px;color:var(--text-muted,#A3A3AD)}.ce-gate input[type=email]{display:block;width:100%;box-sizing:border-box;min-height:48px;margin:0 0 10px;padding:10px 16px;border:1px solid var(--line-strong,#3A3A44);border-radius:999px;background:var(--bg-raised,#1C1C21);color:var(--text-strong,#F2F2F5);font:inherit;font-size:16px}.ce-gate .ce-go{width:100%;border:0;cursor:pointer}.ce-gate .ce-sub{margin:10px 0 0}.ce{max-width:600px;margin:0 auto;text-align:left}.ce-eye{margin:0 0 10px;font:500 12px var(--font-mono,monospace);color:var(--accent-text,#B39DFA)}.ce h1{margin:10px 0 0;font-size:clamp(38px,8vw,54px);line-height:1.06;letter-spacing:-.02em;text-align:left;text-wrap:balance}.ce-lead{margin:12px 0 0;font-size:17px;line-height:1.5;text-align:left;color:var(--text,#DADADF)}.ce-sky{display:block;margin:20px 0 0}.ce-sky img{display:block;width:100%;height:auto}.ce-nums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:14px 0 20px}.ce-nums b{display:block;font:600 24px/1.15 var(--font-display,serif);color:var(--text-strong,#F2F2F5);font-variant-numeric:tabular-nums}.ce-nums span{display:block;margin-top:3px;font-size:13px;line-height:1.3;color:var(--text-muted,#A3A3AD)}.ce-go{display:flex;align-items:center;justify-content:center;min-height:50px;border-radius:999px;background:#6D4AE8;color:#fff!important;font-weight:600;font-size:16px;text-decoration:none}.ce-sub{margin:8px 0 0;font-size:13px;text-align:center;color:var(--text-muted,#A3A3AD)}.ce section{margin:30px 0 0}.ce h2{margin:0;font:600 23px/1.2 var(--font-display,serif);color:var(--text-strong,#F2F2F5);text-align:left}.ce-roles{display:flex;flex-direction:column;gap:12px;margin:12px 0 0}.ce-roles b{display:block;font-weight:600;color:var(--text-strong,#F2F2F5);font-size:16px;line-height:1.35}.ce-roles span{font-size:14px;color:var(--text-muted,#A3A3AD)}.ce ul,.ce ol{margin:12px 0 0;padding:0 0 0 20px;font-size:16px;line-height:1.45;text-align:left}.ce li{margin:0 0 8px;padding:0;text-align:left}.ce-end{margin:34px 0 0;padding:22px 0 0;border-top:1px solid var(--line-strong,#3A3A44)}.ce-end p{margin:8px 0 16px;font-size:16px;line-height:1.45;text-align:left}.ce-end .ce-sub{margin:8px 0 0;text-align:center;font-size:13px}.ce-alt{display:block;margin-top:12px;text-align:center;font-size:14px}.ce-fine{margin:26px 0 0;font-size:12.5px;line-height:1.5;color:var(--text-muted,#A3A3AD);text-align:left}.ce-next{margin:22px 0 90px}.ce-next p{margin:0 0 8px;font-size:14px;text-align:left}.ce-next .ghp-form{margin:0;max-width:none}`;
const PAGE_CSS = `.ghp-why{flex:1 1 100%;margin:0;font-size:14px;line-height:1.5;color:#C9C6D3}.ghp-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 14px;padding:10px 14px;border:1px solid rgba(139,108,246,.35);border-radius:12px;background:rgba(139,108,246,.08)}.ghp-top-t{flex:1 1 220px}.ghp-below{margin:18px 0}.ghp-h{font-size:18px;margin:0 0 4px}.ghp-badge.open img{display:block;max-width:100%;height:auto;margin:10px 0}.ghp-badge.open pre{white-space:pre-wrap;word-break:break-all}.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.ghp-land{max-width:720px;margin:0 auto;padding:56px 16px 80px;text-align:center}.ghp-land h1{font-family:'Source Serif 4',Georgia,serif;font-size:clamp(2rem,6vw,2.8rem);margin:0 0 12px;color:var(--text-strong,#F2F2F5)}
.ghp-land .lede{color:var(--text-muted,#B8B8C2);font-size:1.05rem;max-width:56ch;margin:0 auto 26px}.ghp-ex{margin:16px 0 0;color:var(--text-muted,#9A9AA6)}.ghp-ex a{color:var(--accent-text,#B9A6FF)}
.ghp-small{margin:34px auto 0;max-width:52ch;color:var(--text-muted,#9A9AA6);font-size:.95rem}.ghp-small a{color:var(--accent-text,#B9A6FF)}
.ghp-form{display:flex;align-items:center;gap:0;max-width:440px;margin:0 auto;border:1px solid var(--line-strong,#3A3A44);border-radius:999px;background:var(--bg-raised,#1C1C21);padding:4px 4px 4px 14px}
.ghp-form .ghp-at{color:var(--text-muted,#8A8A93);font:500 13.5px 'IBM Plex Mono',monospace;white-space:nowrap}.ghp-form input{flex:1;min-width:0;background:none;border:0;outline:0;color:var(--text-strong,#F2F2F5);font:500 14px 'IBM Plex Mono',monospace;padding:8px 4px}
.ghp-form button{flex:none;border:0;border-radius:999px;background:#6D4AE8;color:#fff;font:600 13.5px 'IBM Plex Sans',Arial,sans-serif;padding:9px 16px;cursor:pointer}.ghp-form button:hover{filter:brightness(1.08)}
.ghp-form.big{max-width:520px;padding:6px 6px 6px 18px}.ghp-form.big input,.ghp-form.big .ghp-at{font-size:15px}.ghp-form:focus-within{border-color:#8B6CF6}
.ghp-banner{margin:0 0 22px;padding:16px 18px;border:1px solid #3A2F5C;border-radius:14px;background:linear-gradient(180deg,#1C1730,#18161F);display:flex;flex-direction:column;gap:12px}
.ghp-b-top{color:var(--text,#D6D6DC);line-height:1.5}.ghp-b-top b{color:var(--text-strong,#F2F2F5)}.ghp-pill{display:inline-block;margin-right:8px;padding:1px 8px;border-radius:999px;background:#2A2440;color:#B9A6FF;font:600 11px 'IBM Plex Sans',Arial,sans-serif;text-transform:uppercase;letter-spacing:.06em;vertical-align:2px}
.ghp-save{flex:1 1 100%;margin:4px 0 0}.ghp-fineprint{display:block;margin:6px 0 0;font-size:12px}.ghp-save label{display:block;font-size:13px;color:var(--text-muted,#9A9AA6);margin:0 0 6px}.ghp-se-row{display:flex;flex-wrap:wrap;gap:8px}.ghp-se-row input{flex:1 1 200px;min-width:0;background:var(--bg-raised,#1C1C21);color:var(--text-strong,#F2F2F5);border:1px solid var(--line-strong,#3A3A44);border-radius:999px;padding:8px 14px;font:inherit}
.ghp-mut{color:var(--text-muted,#9A9AA6)}.ghp-b-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ghp-share{display:inline-flex;flex-wrap:wrap;gap:8px}
.ghp-btn{display:inline-flex;align-items:center;min-height:34px;padding:0 14px;border-radius:999px;background:#6D4AE8;color:#fff!important;border:1px solid #6D4AE8;font:600 13px 'IBM Plex Sans',Arial,sans-serif;text-decoration:none!important;cursor:pointer;white-space:nowrap}
.ghp-btn.ghost{background:transparent;border-color:var(--line-strong,#3A3A44);color:var(--text,#E6E6EA)!important}.ghp-btn:hover{filter:brightness(1.1)}
.ghp-gbtn{display:inline-flex;align-items:center;gap:10px;min-height:40px;padding:0 16px 0 12px;border-radius:999px;background:#fff;color:#1f1f1f!important;border:1px solid #747775;font:500 14px Roboto,"IBM Plex Sans",Arial,sans-serif;text-decoration:none;white-space:nowrap}.ghp-gbtn:hover{background:#f2f2f2}.ghp-alt{font-size:12.5px;color:var(--text-muted,#8F89A0)}.ghp-alt a{color:inherit;text-decoration:underline}.ghp-b-see .ghp-form{margin:0;max-width:420px}
.ghp-badge summary{cursor:pointer;color:var(--accent-text,#B9A6FF);font-weight:600}.ghp-badge img{display:block;max-width:100%;height:auto;margin:10px 0}.ghp-badge pre{white-space:pre-wrap;word-break:break-all;background:var(--bg,#141416);border:1px solid var(--line,#2A2A2E);border-radius:8px;padding:10px;font:12px 'IBM Plex Mono',monospace;margin:0 0 8px}
.ghp-fine{margin:0;color:var(--text-muted,#8A8A93);font-size:12.5px}
@media (max-width:1000px){.ghp-top-t{flex-basis:60%}}
@media (max-width:620px){.ghp-banner{padding:14px}.ghp-form .ghp-at{display:none}.ghp-b-actions .ghp-btn{min-height:32px;padding:0 12px}}`;
