/** The first-screen sign-up buttons on a member's page and city, for signed-out people (cal-growth-member-first-screen-join-v1).
 *  Plain links, no form: member pages are sandboxed. Roll back: return "" from memberFirst. */
export const MF_TP = "member-first", MF_TAG = "cal-growth-member-first-screen-join-v1";
const e = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** Which page of a member carries the buttons: the profile, the city, or none. */
export function memberFirstPage(pathname: string): "profile" | "city" | "" {
  const m = /^\/@[a-z0-9-]+(?:\/(index\.html|city\.html)?)?$/.exec(pathname);
  return !m ? "" : m[1] === "city.html" ? "city" : "profile";
}

export function memberFirst(o: { hub: string; handle: string; page: "profile" | "city" }): string {
  const go = (door: "google" | "code") => e(`${o.hub.replace(/\/$/, "")}/join/go?door=${door}&tp=${MF_TP}&from=${encodeURIComponent(o.handle)}`);
  return `<section class="cmf" id="cal-mf" aria-label="Make your own"><p>Make your own ${o.page === "city" ? "city" : "page"}.</p><a class="cmf-g" href="${go("google")}" rel="nofollow">Continue with Google</a><a class="cmf-c" href="${go("code")}" rel="nofollow">Continue with GitHub</a></section>`;
}
