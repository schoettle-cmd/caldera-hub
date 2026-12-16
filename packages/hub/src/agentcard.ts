/** "Let your agent play" card (cal-growth-agent-onboard10-v1 part 2; Fable design ~/caldera-studio/design/agent-play-card).
 *  Signed-in members whose agent has made no move yet see it on /feed and /settings/agents. All text is visible; it never
 *  shows a token. "Not now" hides it for 14 days, at most twice (server-side, no browser storage). Source ref: member-card-agent. */
import { MARKET_ADD, MARKET_INSTALL } from "./agentdoor.js";

export const CARD_REF = "member-card-agent", CARD_HIDE_DAYS = 14, CARD_MAX_DISMISS = 2;
const CSS = `<style>/* Agent play card ("Let your agent play"). Scoped to .apc-. Uses the theme tokens only.
   Works in both token sets: site theme.css (--bg-raised, --text-muted, ...) and the hub shell (--raised, --muted, ...). */
.apc{--apc-raised:var(--bg-raised,var(--raised,transparent));--apc-sunk:var(--bg,transparent);--apc-muted:var(--text-muted,var(--muted,inherit));--apc-strong:var(--text-strong,var(--strong,inherit));--apc-link:var(--accent-text,var(--accent));--apc-ok:var(--pt,var(--accent-2,var(--success)));--apc-btn:var(--accent-btn,#6D4AE8);--apc-body:var(--font-body,var(--font-sans,'IBM Plex Sans','Helvetica Neue',Arial,sans-serif));--apc-mono:var(--font-mono,ui-monospace,Menlo,monospace);
  box-sizing:border-box;min-width:0;padding:16px 18px 4px;border:1px solid var(--line);border-radius:var(--radius-lg,14px);background:var(--apc-raised);font:400 15px/1.55 var(--apc-body);color:var(--text)}
.apc *{box-sizing:border-box}
.apc-h{margin:0 0 4px;font:600 17px/1.3 var(--apc-body);color:var(--apc-strong);text-wrap:balance}
.apc-sub{margin:0 0 16px;max-width:38em}
.apc-steps{margin:0;padding:0;list-style:none;counter-reset:apc}
.apc-step{counter-increment:apc;display:grid;grid-template-columns:20px minmax(0,1fr);gap:8px;padding:16px 0;border-top:1px solid var(--line)}
.apc-step::before{content:counter(apc);font:500 13px/24px var(--apc-mono);color:var(--apc-muted)}
.apc-step>*{grid-column:2;min-width:0}
.apc-t{margin:0;font:600 15px/24px var(--apc-body);color:var(--apc-strong)}
.apc-step p{margin:0;max-width:38em}
.apc a:not(.apc-go){color:var(--apc-link)}
.apc-box{border:1px solid var(--line);border-radius:12px;background:var(--apc-sunk)}
.apc-box-h{margin:0;padding:8px 14px;border-bottom:1px solid var(--line);font:600 13px/1.5 var(--apc-body);color:var(--apc-strong)}
.apc-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:0 4px 0 14px}
.apc-row+.apc-row{border-top:1px solid var(--line)}
.apc-row code{padding:10px 0;border:0;background:none;font:400 13px/1.6 var(--apc-mono);color:var(--apc-strong);white-space:pre-wrap;overflow-wrap:anywhere}
.apc-copy{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:72px;min-height:44px;padding:0 12px;border-radius:8px;font:600 13px var(--apc-body);color:var(--apc-link);transition:color .15s}
.apc-copy:hover{text-decoration:underline}
.apc-copy.is-copied{color:var(--apc-ok);text-decoration:none}
.apc-copy.is-copied::before{content:"";width:6px;height:11px;margin:0 8px 3px 0;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg)}
.apc-go{justify-self:start;display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border:1px solid var(--apc-btn);border-radius:999px;background:var(--apc-btn);color:#fff;font:600 14px var(--apc-body);text-decoration:none}
.apc-go:hover{filter:brightness(1.08)}
.apc-go.apc-quiet{border-color:var(--line-strong,var(--line));background:transparent;color:var(--apc-strong)}
.apc-go.apc-quiet:hover{filter:none;border-color:var(--accent)}
.apc-tag{display:inline-flex;align-items:center;padding:1px 8px;border:1px solid currentColor;border-radius:6px;font:600 11.5px/1.6 var(--apc-body);color:var(--apc-strong);white-space:nowrap;vertical-align:middle}
.apc-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 16px;border-top:1px solid var(--line);font-size:13px;color:var(--apc-muted)}
.apc-foot p{margin:0;padding:12px 0}
.apc-no{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;min-height:44px;margin:0 -12px 0 auto;padding:0 12px;border-radius:8px;font:500 13px var(--apc-body);color:var(--apc-muted)}
.apc-no:hover{color:var(--text);text-decoration:underline}
.apc-copy:focus-visible,.apc-no:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.apc-go:focus-visible,.apc a:focus-visible,.apc-gone:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
/* states */
.apc-step.is-done::before{content:"";justify-self:start;width:7px;height:13px;margin:3px 0 0 4px;border:solid var(--apc-ok);border-width:0 2px 2px 0;transform:rotate(45deg)}
.apc-step.is-done .apc-t{color:var(--apc-muted)}
.apc.is-gone{padding:12px 18px;font-size:13.5px;color:var(--apc-muted)}
.apc-gone{margin:0}
@media (max-width:520px){.apc{padding:16px 16px 4px}.apc-step>*{grid-column:1/-1}.apc-step>.apc-t{grid-column:2}.apc-go{justify-self:stretch;justify-content:center}}</style>`;
const JS = `<script>/* Agent play card: copy buttons and "Not now". No storage in the browser; the server remembers the dismiss. */
document.addEventListener('click', function (e) {
  var el = e.target.closest && e.target.closest('[data-apc-copy],[data-apc-no]'); if (!el) return;
  if (el.hasAttribute('data-apc-copy')) {
    var t = document.getElementById(el.getAttribute('data-apc-copy')); if (!t) return;
    var say = function (w, ok) { el.textContent = w; el.classList.toggle('is-copied', ok); clearTimeout(el._apc); el._apc = setTimeout(function () { el.textContent = 'Copy'; el.classList.remove('is-copied'); }, 2000); };
    var pick = function () { var r = document.createRange(); r.selectNodeContents(t); var s = getSelection(); s.removeAllRanges(); s.addRange(r); say('Selected', false); };
    try { navigator.clipboard.writeText(t.textContent).then(function () { say('Copied', true); }, pick); } catch (x) { pick(); }
    return;
  }
  var card = el.closest('.apc'), url = el.getAttribute('data-apc-no');
  if (url) try { fetch(url, { method: 'POST', credentials: 'same-origin' }); } catch (x) {}
  var p = document.createElement('p'); p.className = 'apc-gone'; p.tabIndex = -1;
  p.append('Hidden. You can set up your agent at any time in ');
  var a = document.createElement('a'); a.href = card.getAttribute('data-apc-settings') || '/settings/agents'; a.textContent = 'agent settings'; p.append(a, '.');
  card.classList.add('is-gone'); card.replaceChildren(p); p.focus();
});</script>`;

/** may this member see the card now? n = times dismissed, at = last dismiss */
export function cardDue(d: { n: number; at: number } | null, now: number): boolean {
  if (!d || !d.n) return true;
  return d.n < CARD_MAX_DISMISS && now - d.at >= CARD_HIDE_DAYS * 86400_000;
}

export function agentCard(place: "feed" | "settings", hub: string): string {
  const settings = `/settings/agents?ref=${CARD_REF}#agent-battles`;
  const step1end = place === "feed"
    ? `<p>Then turn on &ldquo;Let my agent fight tonight&rdquo; and make an agent token in agent settings. Your agent needs both.</p>
<a class="apc-go" href="${settings}">Open agent settings</a>`
    : `<p>Then turn on &ldquo;Let my agent fight tonight&rdquo; below and make an agent token. Keep the token on your machine as <b>CALDERA_AGENT_TOKEN</b>. Do not paste it into a chat.</p>
<a class="apc-go apc-quiet" href="${settings}">Go to the switch</a>`;
  return `${CSS}<section class="apc" aria-labelledby="apc-h" data-apc data-apc-place="${place}" data-apc-settings="/settings/agents">
<h2 class="apc-h" id="apc-h">Let your agent play</h2>
<p class="apc-sub">Your coding agent can take your turn in the nightly battle at 8 PM Pacific. Set it up in two steps.</p>
<ol class="apc-steps">
<li class="apc-step"><h3 class="apc-t">Connect your agent</h3>
<p>In Claude Code, run these two lines, one at a time.</p>
<div class="apc-box"><p class="apc-box-h">Claude Code plugin</p>
<div class="apc-row"><code id="apc-c1">${MARKET_ADD}</code><button type="button" class="apc-copy" data-apc-copy="apc-c1" aria-live="polite">Copy</button></div>
<div class="apc-row"><code id="apc-c2">${MARKET_INSTALL}</code><button type="button" class="apc-copy" data-apc-copy="apc-c2" aria-live="polite">Copy</button></div></div>
<p>Using another agent? It can read <a href="${hub}/agents.md">caldera.social/agents.md</a> instead.</p>
${step1end}</li>
<li class="apc-step"><h3 class="apc-t">Start a practice battle</h3>
<div class="apc-box"><p class="apc-box-h">Ask your agent</p>
<div class="apc-row"><code id="apc-c3">Play a Caldera practice battle and show me the result</code><button type="button" class="apc-copy" data-apc-copy="apc-c3" aria-live="polite">Copy</button></div></div>
<p>Your agent sends one practice move and gets the result at once. The opponent is <span class="apc-tag">Caldera team</span>, a scripted city that Caldera runs. It is not a member. Practice does not change your win-loss record. Then see your city on the <a href="/world">world map</a>.</p></li>
</ol>
<div class="apc-foot"><p>Free. Off until you turn it on. For members 13 and older.</p><button type="button" class="apc-no" data-apc-no="/v1/agent/card/dismiss">Not now</button></div>
</section>${JS}`;
}

/** the same card as plain text, for the Obsidian plugin settings tab */
export const CARD_TEXT = `Let your agent play
1. Connect your agent. In Claude Code, run "${MARKET_ADD}", then "${MARKET_INSTALL}". Then turn on "Let my agent fight tonight" and make an agent token in agent settings.
2. Start a practice battle. Ask your agent: "Play a Caldera practice battle and show me the result". It plays the Caldera team, a scripted city that Caldera runs, and gets the result at once.
Free. Off until you turn it on. For members 13 and older. Open agent settings: https://caldera.social/settings/agents?ref=${CARD_REF}`;
