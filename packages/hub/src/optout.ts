/**
 * One answer to "may we show or fetch this GitHub login?" (Studio order cal-product-public-cities-v1, part A).
 * Three lists hold removals: frontier_block (the "Take me off" flow), challenge_optout (the /vs page) and
 * <data>/gh-preview/removed.txt (mail requests, admin.js gh-remove). A login on any one of them is off the map, /gh, badge,
 * share picture and poller, and GitHub is never asked about it. Members are checked before this list: their city is theirs.
 *
 * A removal also deletes what we stored: each module that keeps data about a login registers a cleaner with onForget().
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { funnelDay } from "./funnel";

type Q = (sql: string) => { run: (...a: any[]) => any; get: (...a: any[]) => any; all: (...a: any[]) => any[] };
/** removals in one Pacific day that send one alarm line */
export const REMOVAL_ALARM = 5;
const DAY = 86_400_000, PROVEN_MS = 10 * 60_000;
export const frontierHash = (s: string) => crypto.createHash("sha256").update("caldera-frontier:" + s).digest("hex");
export const challengeHash = (s: string) => crypto.createHash("sha256").update("caldera-challenge:" + s).digest("hex");

export function optOuts(o: { q: Q; dataDir: string; now?: () => number; alarm?: (text: string) => void }) {
  const { q } = o, now = () => (o.now ? o.now() : Date.now());
  const dir = path.join(o.dataDir, "gh-preview"), file = path.join(dir, "removed.txt");
  q("CREATE TABLE IF NOT EXISTS frontier_block (h TEXT PRIMARY KEY, state TEXT, ts INTEGER, note TEXT, lc TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS challenge_optout (h TEXT PRIMARY KEY, at INTEGER)").run();
  // removals per Pacific day: a count, never a name
  q("CREATE TABLE IF NOT EXISTS city_removals (day TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, alarmed INTEGER NOT NULL DEFAULT 0)").run();

  const readFile = (): Set<string> => { try { return new Set(fs.readFileSync(file, "utf8").split(/\r?\n/).map(x => x.trim().toLowerCase()).filter(Boolean)); } catch { return new Set(); } };
  let mtime = -1, listed = new Set<string>();
  const fileSet = () => { let m = -1; try { m = fs.statSync(file).mtimeMs; } catch { /* no file */ } if (m !== mtime) { mtime = m; listed = m < 0 ? new Set() : readFile(); } return listed; };
  const saveFile = (s: Set<string>) => { fs.mkdirSync(dir, { recursive: true }); const t = file + ".tmp"; fs.writeFileSync(t, [...s].sort().join("\n") + (s.size ? "\n" : "")); fs.renameSync(t, file); mtime = -1; };
  /** logins whose owner just signed in with GitHub: their own city may be built while the member list catches up */
  const proven = new Map<string, number>();
  const isProven = (lc: string) => { const t = proven.get(lc); if (t === undefined) return false; if (now() - t > PROVEN_MS) { proven.delete(lc); return false; } return true; };

  function out(login: string, ghId?: number | null): boolean {
    const lc = String(login || "").toLowerCase(); if (!lc || isProven(lc)) return false;
    return fileSet().has(lc) || !!q("SELECT 1 FROM frontier_block WHERE h=? OR h=?").get(frontierHash("lg:" + lc), ghId ? frontierHash("id:" + ghId) : "-")
      || !!q("SELECT 1 FROM challenge_optout WHERE h=?").get(challengeHash("lg:" + lc));
  }
  /** the same answer for a long list (the map): the lists are read once */
  function checker(): (login: string, ghId?: number | null) => boolean {
    const f = fileSet(), b = new Set((q("SELECT h FROM frontier_block").all() as any[]).map(r => r.h)), c = new Set((q("SELECT h FROM challenge_optout").all() as any[]).map(r => r.h));
    if (!f.size && !b.size && !c.size) return () => false;
    return (login, ghId) => { const lc = login.toLowerCase(); if (isProven(lc)) return false;
      return f.has(lc) || (b.size > 0 && (b.has(frontierHash("lg:" + lc)) || (!!ghId && b.has(frontierHash("id:" + ghId))))) || (c.size > 0 && c.has(challengeHash("lg:" + lc))); };
  }

  const cleaners: ((lc: string) => void)[] = [lc => { if (/^[a-z0-9-]{1,39}$/.test(lc)) for (const ext of [".json", ".png"]) fs.rmSync(path.join(dir, lc + ext), { force: true }); }];
  /** delete everything stored about this login (not the lists) */
  function forget(login: string) { const lc = login.toLowerCase(); for (const f of cleaners) try { f(lc); } catch (e: any) { console.error("[optout] forget", e?.message); } }

  /** put a login on a list (`add` does the write), then delete its data. Counted once, however many lists hold it. */
  function take(login: string, add: () => void, ghId?: number | null) {
    proven.delete(login.toLowerCase());
    const was = out(login, ghId); add(); forget(login); if (was) return;
    const day = funnelDay(now());
    q("INSERT INTO city_removals (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n=n+1").run(day);
    const r = q("SELECT n, alarmed FROM city_removals WHERE day=?").get(day) as any;
    if (r.n >= REMOVAL_ALARM && !r.alarmed) { q("UPDATE city_removals SET alarmed=1 WHERE day=?").run(day); try { o.alarm?.(`For Caldera Lead: ${r.n} public cities were taken off Caldera today (Pacific).`); } catch (e: any) { console.error("[optout] alarm", e?.message); } }
  }
  /** the mail-request list */
  const takeByFile = (login: string, ghId?: number | null) => take(login, () => { const s = readFile(); s.add(login.toLowerCase()); saveFile(s); }, ghId);
  /** off every list (an operator's restore) */
  function lift(login: string, ghId?: number | null) {
    const lc = login.toLowerCase();
    q("DELETE FROM frontier_block WHERE h=? OR h=?").run(frontierHash("lg:" + lc), ghId ? frontierHash("id:" + ghId) : "-");
    q("DELETE FROM challenge_optout WHERE h=?").run(challengeHash("lg:" + lc));
    const s = readFile(); if (s.delete(lc)) saveFile(s);
  }
  /** GitHub just confirmed this person owns the login: a removal ends (coming back needs proof). "Do not challenge me" stays. */
  function prove(login: string, ghId?: number | null) {
    const lc = login.toLowerCase(); proven.set(lc, now());
    q("DELETE FROM frontier_block WHERE h=? OR h=?").run(frontierHash("lg:" + lc), ghId ? frontierHash("id:" + ghId) : "-");
    const s = readFile(); if (s.delete(lc)) saveFile(s);
  }
  /** counts only */
  const stats = (days = 14) => ({ today: Number((q("SELECT n FROM city_removals WHERE day=?").get(funnelDay(now())) as any)?.n || 0),
    by_day: q("SELECT day, n FROM city_removals WHERE day>=? ORDER BY day").all(funnelDay(now() - (days - 1) * DAY)) as { day: string; n: number }[] });
  return { out, checker, take, takeByFile, lift, prove, forget, onForget: (f: (lc: string) => void) => { cleaners.push(f); }, stats };
}
export type OptOuts = ReturnType<typeof optOuts>;
