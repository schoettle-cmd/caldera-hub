/* Why a member can't post, comment, reply, gift or let an agent post yet, in words that are true for that member.
 * A page made with email (or Google) is listed 3 days after it was made, or once it has a follower (emailpages.ts): it
 * has no switch in Settings, so it hears the time instead. A page whose owner switched the listing off hears about Settings.
 * MB order 2026-12-28: a new email member was refused 13 times and sent to a switch they don't have. */
export interface PostWaitCtx {
  profile: (id: string) => any; listed: (pr: any) => boolean; modOf: (handle: string | null, id?: string) => any;
  /** an email page that isn't listed yet: the time it will be (ISO), after listing it when that time has passed; null = any other page */
  opensAt?: (id: string) => string | null;
}
export type Refusal = { status: 403; body: { error: string; opens?: string; opens_text?: string } };
/** "January 1, 07:24 UTC", rounded up to the minute so the shown time is never too early (pages show it in local time) */
export function opensText(iso: string): string {
  const d = new Date(Math.ceil(Date.parse(iso) / 60_000) * 60_000);
  return `${d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}, ${d.toISOString().slice(11, 16)} UTC`;
}
/** null = may act. `verb`: post, comment, reply, light up cities */
export function postWait(c: PostWaitCtx, id: string, verb: string): Refusal | null {
  const pr0 = c.profile(id); if (pr0?.handle && c.modOf(pr0.handle, pr0.id)) return { status: 403, body: { error: "Posting is turned off for this account." } };
  const at = pr0?.handle ? c.opensAt?.(id) || null : null;
  if (at) { const t = opensText(at); return { status: 403, body: { error: `New pages made with email wait 3 days, to keep spam out. You can ${verb} from ${t}.`, opens: at, opens_text: t } }; }
  const pr = c.profile(id); if (pr?.handle && c.listed(pr)) return null;
  return { status: 403, body: { error: `List your page in People to ${verb} (Settings).` } };
}
