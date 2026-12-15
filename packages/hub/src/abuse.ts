/**
 * cal-product-abuse-caps-v1 (Caldera Lead, 12-14): read-only counts for admin.js abuse-stats. Counts only: no handles,
 * ids, emails or IPs leave this file.
 *  - engaged: members who sent at least one message in the 7-day window
 *  - clean: the same without burst senders (more than 10 new threads inside one hour, and 0 replies on those threads)
 *  - thread_cap_refused: new-thread cap refusals (abuse_refusals); target_cap_refused: challenge_events rows
 */
const DAY = 86_400_000, HOUR = 3_600_000;
export const BURST = { threads: 10, windowMs: HOUR } as const;

export function abuseTables(q: (sql: string) => any) {
  q(`CREATE TABLE IF NOT EXISTS abuse_refusals (day TEXT, kind TEXT, n INTEGER, PRIMARY KEY (day, kind))`).run();
}
/** one refusal, by LA day (UTC-8, as the other day keys) */
export function countRefusal(q: (sql: string) => any, kind: string, at: number) {
  try { q("INSERT INTO abuse_refusals VALUES (?,?,1) ON CONFLICT(day, kind) DO UPDATE SET n=n+1").run(new Date(at - 8 * HOUR).toISOString().slice(0, 10), kind); } catch { /* counting never breaks a send */ }
}

/** burst windows in a sender's new threads: sorted times, a reply flag per thread; non-overlapping */
export function burstsOf(opens: { at: number; replied: boolean }[]): number {
  const o = [...opens].sort((a, b) => a.at - b.at); let n = 0, i = 0;
  while (i < o.length) {
    let j = i; while (j + 1 < o.length && o[j + 1]!.at - o[i]!.at <= BURST.windowMs) j++;
    const w = o.slice(i, j + 1);
    if (w.length > BURST.threads && !w.some(x => x.replied)) { n++; i = j + 1; } else i++;
  }
  return n;
}

export function abuseStats(q: (sql: string) => any, nowMs: number, weeks = 4) {
  abuseTables(q);
  const since = nowMs - weeks * 7 * DAY;
  // the opener of each thread (its first message), and whether the other side ever answered
  const firsts = q(`SELECT m.thread, m.sender, m.ts FROM msg_messages m JOIN (SELECT thread, MIN(ts) t FROM msg_messages GROUP BY thread) f ON f.thread=m.thread AND f.t=m.ts`).all() as any[];
  const replied = new Set((q(`SELECT DISTINCT m.thread FROM msg_messages m JOIN (SELECT thread, sender, MIN(ts) t FROM msg_messages GROUP BY thread) f ON f.thread=m.thread WHERE m.sender<>f.sender`).all() as any[]).map(r => r.thread));
  const sent = (q("SELECT sender, ts FROM msg_messages WHERE ts>=?").all(new Date(since).toISOString()) as any[]).map(r => ({ s: r.sender as string, at: Date.parse(r.ts) }));
  const refus = q("SELECT day, kind, n FROM abuse_refusals WHERE day>=?").all(new Date(since - 8 * HOUR).toISOString().slice(0, 10)) as any[];
  let tgt: any[] = []; try { tgt = q("SELECT day FROM challenge_events WHERE kind='challenge_target_cap_refused' AND day>=?").all(new Date(since - 8 * HOUR).toISOString().slice(0, 10)) as any[]; } catch { /* no challenge table */ }
  const out: any[] = [];
  for (let w = 0; w < weeks; w++) {
    const to = nowMs - w * 7 * DAY, from = to - 7 * DAY, inW = (t: number) => t >= from && t < to;
    const dk = (t: number) => new Date(t - 8 * HOUR).toISOString().slice(0, 10), d0 = dk(from), d1 = dk(to - 1);
    const dayIn = (d: string) => d >= d0 && d <= d1;   // whole LA days touching the window
    const per = new Map<string, { at: number; replied: boolean }[]>();
    for (const f of firsts) { const at = Date.parse(f.ts); if (!inW(at)) continue; const l = per.get(f.sender) || []; l.push({ at, replied: replied.has(f.thread) }); per.set(f.sender, l); }
    let bursts = 0; const burstSenders = new Set<string>();
    for (const [s, l] of per) { const b = burstsOf(l); if (b) { bursts += b; burstSenders.add(s); } }
    const eng = new Set(sent.filter(x => inW(x.at)).map(x => x.s));
    out.push({
      from: new Date(from).toISOString().slice(0, 10), to: new Date(to).toISOString().slice(0, 10),
      engaged: eng.size, engaged_without_bursts: [...eng].filter(s => !burstSenders.has(s)).length,
      bursts, burst_senders: burstSenders.size, new_threads: [...per.values()].reduce((a, l) => a + l.length, 0),
      thread_cap_refused: refus.filter(r => r.kind === "thread_cap_refused" && dayIn(r.day)).reduce((a, r) => a + r.n, 0),
      target_cap_refused: tgt.filter(r => dayIn(r.day)).length,
    });
  }
  return { tag: "cal-product-abuse-caps-v1", burst_rule: `more than ${BURST.threads} new threads in one hour, 0 replies`, engaged_rule: "members who sent a message in the 7 days", weeks: out };
}
