/**
 * Hub operator tool. Run on the server next to the hub (same data dir):
 *   CALDERA_DATA=<the hub's data dir> node dist/admin.js list
 *   ... hide <handle> "reason"     take a profile down (page 410, out of search/directory); owner cannot republish
 *   ... unhide <handle>            undo hide/block
 *   ... remove <handle> "reason"   erase the profile and everything tied to it, and keep the handle off-limits
 *   ... block <handle> "reason"    reserve a handle so nobody can claim it (impersonation, trademarks)
 *   ... merge <from> <into> "reason"  one person, two profiles: move <from>'s friends, credit, messages, posts, GitHub and
 *                                  email sign-in and website keys into <into>, erase <from>, and redirect /@from/ to /@into/
 *   ... merges | aliases           past merges / merged-away handles that redirect
 *   ... ref-stats [days]          member links: first visits and sign-ups by source per LA day, and the viral factor (counts only)
 *   ... agent-open-stats [days]   open practice with no account: counts per source and Pacific day | agent-invite-stats   agent invites made / opened / joins / first moves and K, team left out | battle-ai-stats [practice id | YYYY-MM-DD = Pacific date of the 8 PM battle] moves from agent events, counts only | agent-team <handle> on|off (our own agent, never counted) | agent-invite-ban <handle> on|off
 *   ... agent-battles-allow <handle> | agent-battles-deny <handle> | agent-battles-stats   agent-run battles allowlist and counts
 *   ... gh-remove <login> | gh-restore <login> [--force]  a removal request that came by mail: the city, /gh page, badge, picture and stored data go at once | undo
 *   ... frontier [stats]          lands by state, removals a day, requests waiting (counts only)
 *   ... frontier pending | confirm <login> | hide <login> | restore <login> [--force]   removal requests; --force also undoes one the owner made or a person confirmed
 *   ... campaign-stats [days]     visits, claim starts, claims and joins per campaign and content, people only (counts only)
 *   ... stuck-claim [--send] [backup.sqlite ...]  unconfirmed sign-ups: counts, or email each a claim link once
 *   ... abuse-stats [weeks]          per 7 days: engaged members raw and without single-sender bursts, bursts, cap refusals (counts only)
 *   ... tie-stats [days]           Caldera x Orpheus tie: tie_show / tie_click per day and place
 *   ... farm-recount [days] [--apply] | farm-report [days]   the farm judge (Mike 11-24): re-judge commits, counts only
 *   ... orpheus-pull | orpheus-list   Orpheus handle link: pull the fleet feed now (needs CALDERA_ORPHEUS_TIE_KEY) / the linked members
 *   ... reconnect-stats            counts only: members whose GitHub sign-in died, and how many have an address to email
 *   ... post-list | post-hide|post-show|post-delete <post-id>   feed posts, reported first; post-show keeps a hidden one
 *   ... post-wait [on|off]         on = new email pages wait 3 days before they post (turns itself on at 3 reported or removed in 7 days)
 *   ... agent-list | agent-hide|agent-unhide|agent-delete <post-id>   agent posts, reported first
 *   ... agent-token-list | agent-token-revoke <token-id>
 *   ... growth-run [--polls N] [--backfills N] | growth-run @handle [--backfill]   the World's growth views: one tick now
 *   ... growth-drops                    today's daily drop manifest
 *   ... battle-state | battle-run [--force] [YYYY-MM-DD] | battle-dry [YYYY-MM-DD] | battle-restrike [YYYY-MM-DD] [--save] | battle-optin @handle [--backdate] [--waive] | battle-optout @handle | battle-report [--dry] [--force] [@handle] | battle-summary [--dry]
 *   ... battle-mail-test <handle> [--weekly]  that member's battle mail for the newest night, written to files (html, text, png); never sent.
 *                                     --weekly: the weekly summary (WEEKLY.md) with the week picture, whatever the day
 *   ... connect-card-report [YYYY-MM-DD] [weeks]   the home "Connect a source" card per week of first view: seen, views, connected (GitHub / Obsidian), Not now 1x / 2x (counts only);
 *   ... battle-mail-report [days]     the battle mail per night (default 14 days): sent, opened, open %, clicked, click %, unsub, unsub % (counts only);
 *                                     weekly / weeklyQuiet counts and byFreq (daily, weekly, weekly-quiet apart)
 *   ... leaderboard [day|week|month|all]            the Leaderboard's rows (top 25)
 *   ... leaderboard-post [--dry] [--force] [YYYY-MM-DD]   yesterday's (or that Pacific day's) top 10 to the feed, once per day; --dry composes only; --force posts under 3 shippers
 *   ... land-run [--dry] [handle]   the World's Expansion view: fetch merged PRs and stars gained now, store tonight's land
 *   ... agent-token-add <owner-handle> <agent-name> <sha256-of-token>   register a token made elsewhere; the secret never comes here
 *   ... promos | promos approve <id> | promos reject <id> <mine|claim|adult|link>   Caldera Points: the promotion review queue
 *   ... promo-reports              reports on promotions, by promotion and reason (counts only)
 *   ... points-tick                charge the shown days of promotions (20:00 PT) and expire old seasons now
 * Alerts, the GitHub circle job and other operator commands live in caldera.social's private tools.
 */
import fs from "node:fs";
import path from "node:path";
import { createHub } from "./server.js";

const argv = process.argv.slice(2), cmd = argv[0] || "";
const out = (v: unknown) => console.log(JSON.stringify(v, null, 2));
const usage = () => { console.log("usage: admin.js list | merges | aliases | hide|unhide|remove|block <handle> [reason] | merge <from-handle> <into-handle> [reason]"); process.exit(1); };
const clean = (h: string) => h.toLowerCase().replace(/^@/, "");

// the battle-report command needs the mail transport (CALDERA_RESEND_KEY from the env file), the others never send
const hub = createHub({ dataDir: process.env.CALDERA_DATA || "./data", publicUrl: process.env.CALDERA_PUBLIC_URL || undefined, founder: process.env.CALDERA_FOUNDER || undefined, onAlarm: (text, urgent) => { const f = process.env.CALDERA_NOTIFY_LOG; if (f) fs.appendFileSync(f, JSON.stringify({ ts: new Date().toISOString(), source: "caldera", level: urgent ? "urgent" : "watch", text, link: "" }) + "\n"); else console.error(text); }, email: process.env.CALDERA_RESEND_KEY && process.argv.includes("battle-report") ? { resendKey: process.env.CALDERA_RESEND_KEY, schedule: false } : undefined });
const a = hub.admin as any;
try {
  if (cmd === "stuck-claim") {   // dry run by default; --send emails each person once; other args are sqlite backup files
    const paths = argv.slice(1).filter(x => !x.startsWith("--")), send = argv.includes("--send");
    out(await (hub as any).stuckClaim({ send, paths, skipFrom: "2026-10-28", skipTo: "2026-10-30" })); process.exit(0);
  }
  if (cmd === "connect-card-report") { out((hub as any).connectReport(argv.find(x => /^\d{4}-\d\d-\d\d$/.test(x)), Number(argv.find(x => /^\d{1,2}$/.test(x))) || 4)); process.exit(0); }   // home card weekly read (counts only)
  if (cmd === "reconnect-stats") { out(hub.reconnect.stats()); process.exit(0); }
  if (cmd === "farm-recount") { out(await a.farmRecount({ days: Number(argv.find(x => /^\d+$/.test(x))) || 42, apply: argv.includes("--apply") })); process.exit(0); }   // spec 11-24 1d: dry run unless --apply; counts only
  if (cmd === "farm-report") { out(a.farmReport(Number(argv[1]) || 42)); process.exit(0); }   // commits voided as farm per member and repo
  if (cmd === "orpheus-pull") { out(await a.orpheusPull()); process.exit(0); }   // the daily Orpheus fleet feed, now
  if (cmd === "orpheus-list") { out(a.orpheusList()); process.exit(0); }   // linked members, newest first
  if (cmd === "promos" || cmd === "promo-reports" || cmd === "points-tick") {   // Caldera Points (promote.ts): every ad is reviewed before it shows
    const pt = a.points; if (!pt) { out({ error: "points are off" }); process.exit(1); }
    if (cmd === "promo-reports") { out(pt.admin.reports()); process.exit(0); }
    if (cmd === "points-tick") { out(pt.tick()); process.exit(0); }
    const sub = argv[1] || "", id = Number(argv[2]);
    if (sub === "approve") { out(pt.admin.approve(id)); process.exit(0); }
    if (sub === "reject") { out(pt.admin.reject(id, argv[3] || "")); process.exit(0); }
    out(pt.admin.queue()); process.exit(0);
  }
  if (cmd === "agent-battles-allow" || cmd === "agent-battles-deny") { out(a.agentBattles.allow(argv[1], cmd.endsWith("allow"))); process.exit(0); }
  if (cmd === "battle-ai-stats") { out(argv[1] ? a.battleAi.stats(argv[1]) : a.battleAi.week()); process.exit(0); }   // caldera_battle_ai_v1: one battle's moves with their source kind, or the week's reported events
  if (cmd === "agent-open-stats") { out(a.agentDoor.openStats(Number(argv[1]) || undefined)); process.exit(0); }   // open practice: skill.md readers, agents, matches, claims, first real moves per source and day
  if (cmd === "agent-invite-stats") { out(a.agentDoor.stats()); process.exit(0); }
  if (cmd === "agent-team" || cmd === "agent-invite-ban") {
    if (argv[2] !== "on" && argv[2] !== "off") { out({ error: cmd + " <handle> on|off" }); process.exit(1); }
    out(a.agentDoor.set(cmd === "agent-team" ? "team" : "ban", argv[1], argv[2] === "on")); process.exit(0); }
  if (cmd === "agent-battles-stats") { out(a.agentBattles.stats()); process.exit(0); }
  if (cmd === "campaign-stats") { out(a.campaignStats(Number(argv[1]) || 28)); process.exit(0); }   // the post tag (campaign.ts)
  if (cmd === "gh-remove" || cmd === "gh-restore" || cmd === "frontier") {   // removals (optout.ts): one check, three lists
    const F = a.frontier, sub = cmd === "gh-remove" ? "file" : cmd === "gh-restore" ? "restore" : argv[1] || "stats", login = clean(String((cmd === "frontier" ? argv[2] : argv[1]) || ""));
    if (!F) { out({ error: "the frontier is off (CALDERA_FRONTIER=0)" }); process.exit(1); }
    if (sub === "stats") { out({ ...F.stats(), activity: a.landlog.stats(), seeding: a.landseed.stats() }); process.exit(0); }
    if (sub === "target") { out({ target: a.landseed.setTarget(Number(argv[2])) }); process.exit(0); }   // how many public cities Caldera keeps on the map: 250, 500
    if (sub === "pending") { out(F.store.pending().map((r: any) => ({ login: r.lc, asked: new Date(r.ts).toISOString(), note: r.note }))); process.exit(0); }
    if (!/^[a-z0-9-]{1,39}$/.test(login) || !["file", "hide", "confirm", "restore"].includes(sub)) { out({ error: "usage: admin.js gh-remove|gh-restore <github-login> | frontier stats|pending|confirm|hide|restore <github-login> [--force]" }); process.exit(1); }
    if (sub === "file") { a.optout.takeByFile(login, F.store.get(login)?.gh_id); F.takeOff(login, "asked by mail"); F.store.confirm(login, Date.now()); out({ ok: true, removed: login }); process.exit(0); }
    if (sub === "hide") { F.takeOff(login, "operator"); out({ ok: true, hidden: login }); process.exit(0); }
    if (sub === "confirm") { const ok = F.store.confirm(login, Date.now()); a.optout.forget(login); out({ ok, confirmed: login }); process.exit(ok ? 0 : 1); }
    const r = await F.restore(login, argv.includes("--force") || cmd === "gh-restore"); out({ ...r, login }); process.exit(r.ok ? 0 : 1);
  }
  if (cmd === "street-watch") { out(a.streetWatch(Number(argv[1]) || 14)); process.exit(0); }   // cal-day-night-v1: /street views, 20 s and 60 s watched, per PT day; counts only
  if (cmd === "pick-watch") { out(a.pickWatch(Number(argv[1]) || 14)); process.exit(0); }   // cal-product-pick-winner-v1: /pick day counts per PT day; counts only
  if (cmd === "world-watch") { out(a.worldWatch(Number(argv[1]) || 14)); process.exit(0); }   // cal-day-night-v1: /world views, 20 s and 60 s watched, per PT day and version; counts only
  if (cmd === "ref-stats") { out(a.refStats(Number(argv[1]) || 7)); process.exit(0); }   // member link counter: visits and sign-ups by source per LA day, viral factor (counts only)
  if (cmd === "count-exclude") {   // keep accounts out of the member and sign-up counts (countexclude.ts); by creation time, so no handle is typed
    const why = argv.includes("--why") ? argv[argv.indexOf("--why") + 1] || "" : "";
    if (argv[1] !== "add" || !why) { out({ error: "count-exclude add <created YYYY-MM-DDTHH:MM:SS UTC>... --why <reason>" }); process.exit(1); }
    const r = a.countExclude(argv.slice(2, argv.indexOf("--why")), why); out(r); process.exit(r.error ? 1 : 0); }
  if (cmd === "self-visits") {   // selfvisit.ts: leave the stored one-hit home visits from our own other sites out of the counts; web server log on stdin; counts only, a dry run without --write
    out(a.selfVisits((await import("node:fs")).readFileSync(0, "utf8").split("\n"), argv.includes("--write"))); process.exit(0); }
  if (cmd === "abuse-stats") { out(a.abuseStats(Number(argv[1]) || 4)); process.exit(0); }   // cal-product-abuse-caps-v1: engaged raw / without bursts, bursts, cap refusals per 7 days (counts only)
  if (cmd === "tie-stats") { out(a.tieStats(Number(argv[1]) || 30)); process.exit(0); }   // Caldera x Orpheus tie: {tie, tie_at} per LA day
  if (cmd === "growth-run") {   // the World's growth views: one tick now (poll GitHub, re-run the simulation); --polls N --backfills N; or one member: growth-run @handle [--backfill]
    const g = a.growth; if (!g) { out({ error: "growth is off (CALDERA_GROWTH=0)" }); process.exit(1); }
    const who = argv.find((x, i) => i > 0 && x.startsWith("@"))?.slice(1), num = (f: string) => { const i = argv.indexOf(f); return i > 0 ? Number(argv[i + 1]) : undefined; };
    if (who) { const gm = (g as any); const list = a.growthMembers?.() || []; const mm = list.find((x: any) => x.handle === who) || { id: null, login: null };
      if (!mm.login) { out({ error: "no GitHub login for @" + who }); process.exit(1); }
      out(await gm.poller.poll({ id: mm.id, login: mm.login }, { backfill: argv.includes("--backfill") })); gm.recompute(); process.exit(0); }
    await g.tick({ maxPolls: num("--polls"), maxBackfills: num("--backfills") }); const s = g.state("week"); out({ members: s.totals.members, week: s.totals }); process.exit(0);
  }
  if (cmd.startsWith("battle-")) {   // the World's battles (battle.ts): battle-state | battle-run [--force] [YYYY-MM-DD] | battle-dry [YYYY-MM-DD] | battle-optin @handle [--backdate] [--waive] | battle-optout @handle | battle-report [--dry] [--force] [@handle]
    const b = a.battle; if (!b) { out({ error: "battles are off (CALDERA_BATTLE=0 or CALDERA_GROWTH=0)" }); process.exit(1); }
    const who = argv.find((x, i) => i > 0 && x.startsWith("@"))?.slice(1), list = a.growthMembers?.() || [], mm = who ? list.find((x: any) => x.handle === who) : null;
    if (who && !mm) { out({ error: "no listed member @" + who }); process.exit(1); }
    if (cmd === "battle-state") { out(b.state()); process.exit(0); }
    if (cmd === "battle-mail-report") { out(b.track.report(Number(argv.find((x, i) => i > 0 && /^\d+$/.test(x))) || 14)); process.exit(0); }   // counts only, no addresses (battletrack.ts)
    // LOOP.md part a: the hub has no test/ops address (agents@) in its code, so the test mail is written to files, never sent
    if (cmd === "battle-mail-test") {
      const h = clean(argv[1] || ""), mt = list.find((x: any) => String(x.handle).toLowerCase() === h);
      if (!mt) { out({ error: "usage: battle-mail-test <handle> [--weekly] (a listed member)" }); process.exit(1); }
      const r = await b.mailTest(mt.id, { weekly: argv.includes("--weekly") }); if (r.error) { out(r); process.exit(1); }
      const dir = path.join(process.env.CALDERA_DATA || "./data", "battle-mail-test"); fs.mkdirSync(dir, { recursive: true });
      const base = path.join(dir, `${h}-${r.night}${r.weekly ? "-weekly" : ""}`), files: string[] = [base + ".html", base + ".txt"];
      fs.writeFileSync(base + ".html", r.html); fs.writeFileSync(base + ".txt", `Subject: ${r.subject}\nPreheader: ${r.preheader}\n\n${r.text}\n`);
      if (r.png) { fs.writeFileSync(base + ".png", r.png); files.push(base + ".png"); }
      out({ sent: false, why: "no agents@ test address in the hub; open the files", night: r.night, freq: r.freq, weekly: !!r.weekly, result: r.res, quiet: r.quiet, subject: r.subject, files }); process.exit(0);
    }
    if (cmd === "battle-dry") { const d = argv.find(x => /^\d{4}-\d{2}-\d{2}$/.test(x)), n = d ? Math.floor(Date.parse(d + "T00:00:00Z") / 86_400_000) : Math.floor((Date.now() - 10 * 3600_000) / 86_400_000);   // nothing is saved: the stored night through today's strike math, and the night resolved again
      out({ restrike: b.restrikeNight(n), resolve: b.resolve(n, { dry: true }) }); process.exit(0); }
    if (cmd === "battle-run") { const d = argv.find(x => /^\d{4}-\d{2}-\d{2}$/.test(x)), n = d ? Math.floor(Date.parse(d + "T00:00:00Z") / 86_400_000) : Math.floor((Date.now() - 10 * 3600_000) / 86_400_000);
      out(b.resolve(n, { force: argv.includes("--force") })); process.exit(0); }
    if (cmd === "battle-restrike") { const d = argv.find(x => /^\d{4}-\d{2}-\d{2}$/.test(x)), n = d ? Math.floor(Date.parse(d + "T00:00:00Z") / 86_400_000) : Math.floor((Date.now() - 10 * 3600_000) / 86_400_000);   // the stored night's same shots through today's strike math; --save stores them (sends nothing)
      out(b.restrikeNight(n, { save: argv.includes("--save") })); process.exit(0); }
    if (cmd === "battle-optin" && mm) { b.optIn(mm.id, { since: argv.includes("--backdate") ? 0 : undefined, waive: argv.includes("--waive") ? true : undefined }); out(b.me(mm.id)); process.exit(0); }
    if (cmd === "battle-optout" && mm) { b.store.setWar(mm.id, false, Date.now()); out(b.me(mm.id)); process.exit(0); }
    if (cmd === "battle-summary") { out(b.postSummary({ dry: argv.includes("--dry") })); process.exit(0); }
    if (cmd === "battle-report") { out(await b.sendReports({ dry: argv.includes("--dry"), force: argv.includes("--force"), only: mm?.id })); process.exit(0); }
    usage();
  }
  if (cmd === "leaderboard" || cmd === "leaderboard-post") {   // the Leaderboard (leaderboard.ts): rows, or yesterday's top 10 to the feed (idempotent per day)
    const lb = a.leaderboard; if (!lb) { out({ error: "the leaderboard is off (CALDERA_GROWTH=0)" }); process.exit(1); }
    if (cmd === "leaderboard") { const w = ["day", "week", "month", "all"].includes(argv[1] || "") ? argv[1] : "day"; out(lb.rankMembers(w).slice(0, 25)); process.exit(0); }
    const d = argv.find(x => /^\d{4}-\d{2}-\d{2}$/.test(x)), day = d ? Math.floor(Date.parse(d + "T00:00:00Z") / 86_400_000) : undefined;
    out(lb.dailyPost({ dry: argv.includes("--dry"), force: argv.includes("--force"), day })); process.exit(0);
  }
  if (cmd === "growth-drops") { const g = a.growth; out(g ? g.drops() : { error: "growth is off" }); process.exit(0); }
  if (cmd === "land-run") { out(await a.land({ dry: argv.includes("--dry"), only: argv.find((x, i) => i > 0 && !x.startsWith("--"))?.replace(/^@/, "") })); process.exit(0); }   // the World's Expansion view: fetch tonight's public-GitHub numbers now
  if (["post-list", "post-hide", "post-show", "post-delete", "post-wait"].includes(cmd)) {
    if (["post-hide", "post-show", "post-delete"].includes(cmd) && !/^[0-9a-f]{12}$/.test(argv[1] || "")) usage();
    if (cmd === "post-wait" && argv[1] && !["on", "off"].includes(argv[1])) usage();
    out(a[cmd](argv[1])); process.exit(0);
  }
  if (cmd.startsWith("agent-")) {
    const fn = a[cmd]; if (!fn) usage();
    out(fn(...(cmd === "agent-token-add" ? [clean(argv[1] || ""), argv[2] || "", argv[3] || ""] : argv.slice(1))));
    process.exit(0);
  }
  if (cmd === "merge") {
    const [, from, into, ...why] = argv;
    if (!from || !into) usage();
    out(a.merge(clean(from!), clean(into!), why.join(" ")));
  } else {
    const [, handle, ...why] = argv;
    if (!["list", "merges", "aliases", "hide", "unhide", "remove", "block"].includes(cmd) || (!["list", "merges", "aliases"].includes(cmd) && !handle)) usage();
    out(["list", "merges", "aliases"].includes(cmd) ? a[cmd]() : a[cmd](clean(handle!), why.join(" ")));
  }
} finally { hub.db.close(); }
