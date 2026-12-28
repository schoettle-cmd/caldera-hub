/**
 * New accounts per browser (cal-product-signup-browser-limit-v1): at most 2 in 24 hours, on every web sign-up door. On
 * 2026-12-17 one browser made 5 accounts by email; the limits on sign-up mail are per address and per network.
 *
 * Counted when an account is made, never when a form opens, so signing in to an existing account is never limited. The
 * browser is a random id in a cookie (cal_nb) that is set only when it makes an account and lasts 24 hours. Not the network
 * address, alone or with the browser's name: a classroom of identical laptops shares both. So a private window or cleared
 * cookies start again; the per-network limits (allowNewProfile) still hold there. The table keeps only a hash of the id.
 */
import type http from "node:http";
import crypto from "node:crypto";
import { funnelDay } from "./funnel";

export type SignupDoor = "email" | "google" | "github";
export const BROWSER_MAX = 2, BROWSER_MS = 24 * 3600_000;
export const LIMIT_TITLE = "Too many tries", LIMIT_TEXT = "Wait 24 hours, then try again.";
const COOKIE = "cal_nb";

/** count and add read and write signup_throttle (server.ts), which survives a restart */
export function signupLimit(c: { q: (sql: string) => any; count: (k: string, ms: number) => number; add: (k: string) => void; secure: boolean }) {
  c.q("CREATE TABLE IF NOT EXISTS signup_refused (day TEXT, door TEXT, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, door))").run();
  const idOf = (req: http.IncomingMessage) => new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{32})(?:;|$)`).exec(String(req.headers.cookie || ""))?.[1] || "";
  const key = (id: string) => "b:" + crypto.createHash("sha256").update(id).digest("hex");
  return {
    /** this browser has made its accounts for the day: say no, and count the refusal (day and door only) */
    refuse(req: http.IncomingMessage, door: SignupDoor): boolean {
      const id = idOf(req); if (!id || c.count(key(id), BROWSER_MS) < BROWSER_MAX) return false;
      c.q("INSERT INTO signup_refused VALUES (?,?,1) ON CONFLICT(day, door) DO UPDATE SET n=n+1").run(funnelDay(), door);
      return true;
    },
    /** this browser just made an account; returns the cookie to set */
    made(req: http.IncomingMessage): string {
      const id = idOf(req) || crypto.randomBytes(16).toString("hex"); c.add(key(id));
      return `${COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${BROWSER_MS / 1000}${c.secure ? "; Secure" : ""}`;
    },
  };
}
export type SignupLimit = ReturnType<typeof signupLimit>;
