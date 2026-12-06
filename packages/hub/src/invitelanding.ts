/**
 * Invite landing (daily feature vir-cal-invite-landing-join, 12-06; design: Fable, scratchpad invite-landing/): a friend who
 * opens /i/<handle> sees the inviter's city card and a one-tap "Join @<handle> in <city>" sign-up. Every door goes through
 * /join/go with tp=invite (or tp=colleague for "bring a colleague") and from=<handle>, so the tag and the inviter reach the
 * sign-up (cal_tp + cal_inv cookies). <city> is the inviter's place only when they chose to show it on their city's page.
 */
export const IL_CSS = `.il{--il-bg:#15141A;--il-sur:#1F1D27;--il-line:#2E2B3A;--il-ctl:#6B6680;--il-ink:#ECE9F2;--il-mut:#B7B2C4;--il-dim:#9A95A8;--il-acc:#CFC7FF;
  box-sizing:border-box;display:flex;flex-direction:column;background:var(--il-bg);color:var(--il-ink);
  font:400 15px/1.5 'IBM Plex Sans',Arial,sans-serif;-webkit-text-size-adjust:100%}
.il *,.il *::before,.il *::after{box-sizing:border-box}
.il a{color:inherit}
.il-top{flex:none;display:flex;align-items:center;height:48px;padding:0 16px}
.il-logo{display:inline-flex;align-items:center;min-height:44px;font:600 18px/1 'Source Serif 4',Georgia,serif;color:var(--il-ink);text-decoration:none}
.il-main{flex:1;width:100%;max-width:498px;margin:0 auto;padding:4px 16px 24px;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-content:start}
.il-head{min-width:0}
.il-eb{margin:0 0 8px;display:flex;align-items:center;gap:8px;min-height:28px;font-size:14px;line-height:1.3;color:var(--il-mut);overflow-wrap:anywhere}
.il-eb b{font-weight:600;color:var(--il-ink)}
.il-av{flex:none;width:28px;height:28px;border-radius:50%;object-fit:cover;background:var(--il-sur);border:1px solid var(--il-line)}
.il-h{margin:0;font:600 28px/1.15 'Source Serif 4',Georgia,serif;color:var(--il-ink);text-wrap:balance;overflow-wrap:anywhere}
.il-lede{margin:8px 0 0;font-size:15px;line-height:1.5;color:var(--il-mut);max-width:44ch}
.il-card{display:block;min-width:0;border:1px solid var(--il-line);border-radius:14px;overflow:hidden;background:var(--il-sur);text-decoration:none;transition:border-color .15s ease}
.il-img{display:block;width:100%;height:auto;aspect-ratio:1200/630;object-fit:cover;background:#0F0E13}
.il-cap{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;padding:0 12px;border-top:1px solid var(--il-line)}
.il-addr{min-width:0;font:500 12.5px/1.3 'IBM Plex Mono',ui-monospace,Menlo,monospace;color:var(--il-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.il-open{flex:none;display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:13px;color:var(--il-acc)}
.il-open svg{width:14px;height:14px}
.il-card:hover{border-color:var(--il-ctl)}.il-card:hover .il-open{text-decoration:underline}
.il-acts{min-width:0;display:flex;flex-direction:column;gap:12px}
.il-b{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:8px 14px;border-radius:12px;
  font:600 14px/1.25 'IBM Plex Sans',Arial,sans-serif;text-align:center;text-decoration:none;overflow-wrap:anywhere;
  transition:background-color .15s ease,border-color .15s ease}
.il-b svg{flex:none;width:18px;height:18px}
.il-b1{min-height:52px;font-size:16px;background:var(--il-ink);color:var(--il-bg)!important}
.il-b1:hover{background:#fff}
.il-b1:active{background:#D9D5E2}
.il-b2{border:1px solid var(--il-ctl);color:var(--il-ink)}
.il-b2:hover{border-color:var(--il-mut);background:rgba(255,255,255,.04)}
.il-trust{margin:-4px 0 4px;padding:0;list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:0 8px;font-size:13px;line-height:1.5;color:var(--il-mut)}
.il-trust li+li::before{content:"\\00B7";margin-right:8px;color:var(--il-dim)}
.il-alt{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.il-in{margin:0;text-align:center;font-size:14px;color:var(--il-mut)}
.il-in a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;font-weight:600;color:var(--il-ink);text-decoration:underline;text-underline-offset:3px}
.il-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.il a:focus-visible{outline:2px solid #fff;outline-offset:2px}
.il-card:focus-visible{outline-offset:3px}
@media (min-width:440px){.il-alt{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
@media (max-width:899px) and (max-height:700px){.il-top{height:40px}.il-main{gap:12px}.il-acts{gap:8px}.il-trust{margin:0}}
@media (min-width:900px){
  .il-top{height:56px;padding:0 32px}
  .il-main{max-width:1120px;padding:16px 32px 72px;grid-template-columns:minmax(0,400px) minmax(0,1fr);
    grid-template-areas:"head card" "acts card";column-gap:56px;row-gap:24px;align-content:center}
  .il-head{grid-area:head;align-self:end}.il-acts{grid-area:acts;align-self:start}.il-card{grid-area:card;align-self:center}
  .il-eb{margin-bottom:12px}.il-h{font-size:40px;line-height:1.1}.il-lede{margin-top:12px;font-size:16px}
  .il-trust{justify-content:flex-start}.il-in{text-align:left}
}
@media (prefers-reduced-motion:reduce){.il-card,.il-b{transition:none}}`;
const GH = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>`;
const GG = `<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/><path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"/><path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.166 6.656 3.58 9 3.58z"/></svg>`;
const OPEN = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5"/></svg>`;
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export interface InviteView { handle: string; name?: string | null; avatar?: string | null; city?: string | null; via?: "colleague" | ""; google?: boolean }
export function inviteTitle(v: InviteView): string { return `${String(v.name || "").trim() || "@" + v.handle} invited you to Caldera`; }
export function inviteLanding(v: InviteView): string {
  const h = esc(v.handle), nm0 = String(v.name || "").trim().slice(0, 80), nm = esc(nm0 || "@" + v.handle), city = String(v.city || "").trim().slice(0, 60);
  const tp = v.via === "colleague" ? "colleague" : "invite", go = (door: string) => `/join/go?door=${door}&amp;tp=${tp}&amp;from=${h}`;
  return `<style>${IL_CSS}</style><div class="il"><main class="il-main">`
    + `<header class="il-head"><p class="il-eb">${v.avatar ? `<img class="il-av" src="${esc(v.avatar)}" width="28" height="28" alt="">` : ""}<span><b>@${h}</b> ${v.via === "colleague" ? "invited you as a colleague" : "invited you"}</span></p>`
    + `<h1 class="il-h">${nm} built a city on Caldera</h1><p class="il-lede">Your GitHub repos become a living city. You meet people by what they build.</p></header>`
    + `<a class="il-card" href="/@${h}/city.html" target="_blank" rel="noopener"><img class="il-img" src="/@${h}/card.png" width="1200" height="630" alt="${nm0 ? nm + "&#8217;s" : nm} city on Caldera">`
    + `<span class="il-cap"><span class="il-addr">@${h}${city ? " &middot; " + esc(city) : ""}</span><span class="il-open">Open live city${OPEN}<span class="il-vh"> (opens in a new tab)</span></span></span></a>`
    + `<div class="il-acts"><a class="il-b il-b1" rel="nofollow" href="${go("code")}">${GH}<span>Join @${h} ${city ? "in " + esc(city) : "on Caldera"}</span></a>`
    + `<ul class="il-trust"><li>Read-only GitHub access</li><li>Free</li><li>About 30 seconds</li></ul>`
    + `<div class="il-alt"><a class="il-b il-b2" href="${go("email")}">Start with email</a>${v.google ? `<a class="il-b il-b2" rel="nofollow" href="${go("google")}">${GG} Continue with Google</a>` : ""}</div>`
    + `<p class="il-in">Already on Caldera? <a href="/signin">Sign in</a></p></div></main></div>`;
}
