/**
 * Caldera Hub - reference hub for the Caldera protocol (spec/PROTOCOL.md).
 * Stores and indexes signed envelopes, hosts profile pages, delivers encrypted cards,
 * enforces the gravity and credit rules, and serves discovery and leaderboards.
 * Zero framework: node:http + node:sqlite (Node 22+).
 */
import { worldWatch } from "./worldwatch";
import { abuseStats, abuseTables, countRefusal } from "./abuse";
import { connectSourceCard } from "./homeconnect.js";
import { peopleCard, pickPeople } from "./homepeople.js";
import { iaCard, iaNote, type IaState } from "./homeintro.js";
import { p3Card, p3Chips, p3Parse, p3Prefill } from "./homeprofile3.js";
import { meetupStore, muSection } from "./meetups.js";
import { upgradeStore, workedOn, topRepo, ugRow, upScript } from "./upgrades.js";
import { owStats, owStore, owRow } from "./obsweek.js";
import { cySlug, cyCities, cyRef, cyMain, cyHead, askParse, askKey, type CyMember } from "./citypage.js";
import { orpheusHomeCard, orpheusCardDue } from "./homeorpheus.js";
import { sinceStrip, sinceTarget, type SinceData, type SincePerson } from "./homesince.js";
import { followStrip, type FollowRow } from "./followstrip.js";
import type { JpPerson } from "./joinpeople.js";
import http from "node:http";
import { TRACK_JS } from "./hookpin.js";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { rekeyOld, ID_KEEP_DAYS } from "./rekey";
import { isTestAddress } from "./own";
import { signupLimit } from "./signuplimit";
import { counted, ensureCountExcluded, excludeCreatedAt } from "./countexclude";
import { excludeSelfVisits } from "./selfvisit";
import * as C from "@caldera/core";
import { github, cityForm } from "./github";
import { connDots, type Conn } from "./settings";
import { alertsStore, bellHtml, type PostAlert, type Audience } from "./alerts";
import { agentCard as playCard } from "./agentcard";
import { RV_PATH, withRvTag, rvForwardUrl, rvLimiter, rvForward } from "./relayvisits";
import { appHeader, currentFor, swapHeader, swapFooter, footerStyle, setSiteFooter, HEADER_MARK, type HeaderItem, type HeaderViewer } from "./header";
import { loadExt, type Ext } from "./ext";
export { fallbacks as publicExt, type Ext } from "./ext";
export { effectiveTags, canonical, readmeSignal, depsOf } from "./tagkit";
import { building } from "./building";
import { cityArt, cardSvg, postCardSvg, toPng, groupPage, ogTags, LOGO as CARD_LOGO } from "./cards";
import { towers, bsImage, sbBox, sblTag, type Tower } from "./bshare.js";
import { teamModule, TEAM_HANDLE, TEAM_NAME, type Activity } from "./teamdm.js";
import { cardFonts } from "./battlecard";
import { feed, sentenceText, postTags, sentence } from "./feed";
import { newsToday } from "./news";
import { gifts } from "./gifts";
import { funnel, BOT_UA, funnelDay } from "./funnel";
import { pushModule, SW_JS, nbRow, nbPage, NB2_CSS, NB2_JS } from "./neighbourpush";
import { msgPushModule } from "./msgpush";
import { obsModule } from "./obsreconnect";
import { fsModule, fsCard } from "./friendsuggest";
import { lifeModule } from "./lifemail";
import { inviteLanding, inviteTitle } from "./invitelanding";
import { colleagueCard } from "./colleaguecard";
import { ppPage, ppSettings, ppView, ppDefaults, PP_FIELDS, type PpData, type PpField, type PpShow } from "./publicprofile";
import { devArm, SAVE_TEST, saveArm, CAREER_TEST, careerArm } from "./hometest";
import { GATE_CSS, GATE_JS, okGateKind } from "./signupgate";
import { emailPages, GOOGLE_ICON } from "./emailpages";
import { flows, doorOf as doorOfRaw, humanClick } from "./flows";
import { joinModule, gateScript, okTp } from "./join";
import { signinCodes, codeMail } from "./signincode";
import { messages } from "./messages";
import { chat, CHAT_CSS, CHAT_JS } from "./chat";
import { setupGuide } from "./setupguide";
import { tools } from "./tools";
import { listings, type Lookup, type safeGet } from "./listings";
import { mapPanel } from "./mapprompt";
import { ghPreview, GH_SITEMAP } from "./ghpreview";
import { liveGen, liveClient } from "./livegen";
export { cleanText, renderText } from "./messages";
import { emailer, POSTAL, type Mail, type You } from "./email";
import { notifMail, NOTIF_TAG } from "./notifmail";
export { quoteSafe, replyMail, NOTIF_FROM } from "./notifmail";
import { featureMail } from "./featuremail";
export { tagLinks } from "./email";
import { weatherService, dayStats, ownerSetup, extrasScript } from "./cityextra";
import { worldAssets } from "./worldassets";
import { closenessOrder, buildWorld, foldLive, agentRank, worldPage, type World, type WorldMemberIn } from "./world";
import { buildLand, landJob, landStore, type LandIn, type LandWorld } from "./land";
import { growthHub, type GrowthMember } from "./growthhub";
import { battleHub } from "./battlehub";
import { WAR, season, lastNight, usdOf } from "./battle";
import { challengeHub } from "./challenge";
import { homeChallenge } from "./homechallenge";
import { agentPageHtml, agentCard } from "./agentbattle";
import { invBtn, INV_PANEL, INV_JS, PM_CSS, CT_CSS, TEAM_TAG } from "./agentdoorpage";
import { invitesLive } from "./agentdoor";
import { challengePage, challengeCard, challengeButton } from "./challengepage";
import { pointsStore, type PointsStore } from "./points";
import { pointsHub, PR_CSS } from "./promote";
import { frontier, postHref, postSeenJs, postText, POST_LINE } from "./frontier";
import { FRONTIER_SEED } from "./frontierseed";
import { leaderboard as leaderboardHub, profileStanding } from "./leaderboard";
import { sysPosts, SYSTEM_AGENT } from "./sysposts";
import { citySnapshot, applyPrivateMode, rewriteCityPage, upgradeCityScript, type CityData } from "../../../../caldera/packages/plugin/src/city";
import { mentionSearch } from "./mentions.js";
import { privateModes, scrubPrivateLive } from "./privatemode";
import { profileMeta } from "./seometa";
import { agencySuper } from "./agencysuper";
import { tie, fleetOffer, worldOffer } from "./tie";
import { homeBattle, homeStrip } from "./homebattle";
import { indexNow } from "./indexnow";
import { authOutcome } from "./authoutcome";
import { orpheusTie } from "./orpheustie";
import { postWait } from "./postwait";
import { FLEET_TOKENS, FLEET_LINK_CSS, fleetAgents, fleetProfile, fleetSettingsRow, FLEET_SETTINGS_CSS, FLEET_SETTINGS_JS, orphLevel } from "./fleet";
import { refCounter, refParam } from "./refcount";
import { optOuts } from "./optout";
import { campaigns } from "./campaign";
import { landLog, LANDLOG } from "./landlog";
import { streetHub } from "./street";
import { pickHub } from "./pick";
import { pickDoor } from "./pickdoor";
import { inAppBrowser, memberFirst, memberFirstPage } from "./memberfirst";
import { landSeeder, type LandSeeder } from "./landseed";
export { profileMeta } from "./seometa";

const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export interface HubOptions { dataDir: string; port?: number; publicUrl?: string; siteDir?: string; trustProxy?: boolean;
  /** the garden is paused (core flags.ts); true switches it back on for this hub (CLI: CALDERA_GARDEN=1) */
  garden?: boolean;
  /** open core: private hook implementations (or a directory to load them from; default CALDERA_PRIVATE_DIR) */ ext?: Ext; privateDir?: string;
  /** Private owner address (e.g. behind `tailscale serve`): a second listener on 127.0.0.1:privatePort that serves the
   *  owner's private view only when the proxy-set Tailscale-User-Login header maps to that profile's handle. */
  privatePort?: number; privateUrl?: string;
  /** something a person should look at (no member details); urgent = a rule switched itself */ onAlarm?: (text: string, urgent: boolean) => void;
  /** Handle of the founder: every new profile starts out as their friend (MySpace's Tom). */ founder?: string; tailnetOwners?: Record<string, string>; githubFetch?: typeof fetch; /** tests: stand-ins for DNS and fetching listed apps and websites */ listingsLookup?: Lookup; listingsGet?: typeof safeGet; /** run the shared-repo friendship job every 6 hours (the server binary turns it on; tests call it directly) */ repoJob?: boolean; /** read members' public GitHub signals into "what they're building" tags every 12 hours */ tagJob?: boolean; /** the World's Expansion view: nightly public-GitHub numbers (merged PRs, stars gained) */ landJob?: boolean; /** the World's Day/Week/Month growth views: false turns them off (CALDERA_GROWTH=0); growthJob runs the 15-minute tick, growthPoll lets it call GitHub */ growth?: boolean; growthJob?: boolean; growthPoll?: boolean; /** the World's battles: false turns them off (CALDERA_BATTLE=0) */ battle?: boolean; /** OpenRouter key for the tag normalising pass (rules only without it) */ llmKey?: string; onEvent?: (e: { type: "signup" | "delete"; handle?: string; name?: string; kind?: string; total: number }) => void; limits?: { perMinute?: number; writesPerMinute?: number; newProfilesPerDay?: number; newProfilesPerMinute?: number };
  /** Caldera x Orpheus handle link (orpheustie.ts): the key (default CALDERA_ORPHEUS_TIE_KEY; empty = off), the Orpheus
   *  origin (default https://useorpheus.com), a fetch stand-in for tests, and the daily feed pull (the server binary turns it on) */
  orpheusKey?: string; orpheusUrl?: string; orpheusFetch?: typeof fetch; orpheusJob?: boolean; /** clock for the Founding Fleet window (tests) */ now?: () => number;
  /** daily summary emails: Resend key (production) or a send hook (tests); schedule starts the daily job */
  email?: { resendKey?: string; send?: (m: Mail) => Promise<void>; schedule?: boolean; reconnect?: boolean;
    /** Growth Engine's learning API (arms, clicks, goals). Default: LEARN_URL when mail really goes out (Resend), else none;
     *  off with a test send hook unless set here; LEARN=off turns it off. */
    learnUrl?: string }; }

const MAX_BODY = 12 * 1024 * 1024;
const RESERVED = new Set(["admin", "api", "www", "caldera", "help", "support", "root", "hub", "v1", "about", "login", "settings", "official", "team", "security", "obsidian", "me", "auth", "setup", "street"]);
const SECURITY_HEADERS = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY" };
// Content-Security-Policy. Pages that set their own keep it (a writeHead header replaces these). SITE_CSP: the static site
// pages (own scripts and the feedback widget only, forms post to this hub only). BASE_CSP: every other response that names
// none; looser where hub pages need it (photos and avatars from other hosts, a sign-in form that hands off to GitHub).
// ES session tracer (Mike 11-21 "Use the tracer", MB order): the 2-line snippet in every public page head, collector key
// 'caldera'. Never on private or sign-in routes, and never on the sandboxed city pages (no origin there).
export const TRACE_HEAD = '<script>window.esTrace=window.esTrace||function(){(esTrace.q=esTrace.q||[]).push(arguments)}</script><script src="https://mjonesone.com/estrace/t.js" data-product="caldera" defer></script>';
const TRACE_SKIP = /^\/(auth|login|api|v1|settings|admin|messages|signin|start|claim|email|setup|watch|me)(\/|$)/;
const TRACE_HOST = "https://mjonesone.com";
/** The page CSP with the tracer host allowed for script and connect ("" stays ""; 'none' stays 'none'). */
export function cspWithTrace(csp: string): string {
  if (!csp || /(^|;)\s*sandbox/.test(csp)) return csp;
  const parts = csp.split(";").map(x => x.trim()).filter(Boolean), has = (k: string) => parts.findIndex(x => x.split(/\s+/)[0] === k);
  for (const k of ["script-src", "connect-src"]) {
    const i = has(k);
    if (i < 0) parts.push(k + " 'self' " + TRACE_HOST);
    else if (!parts[i].includes(TRACE_HOST) && !/'none'/.test(parts[i])) parts[i] += " " + TRACE_HOST;
  }
  return parts.join("; ");
}
/** The snippet right after <head>, for a public HTML page whose CSP is not a sandbox. */
export function traceInject(html: string, pathname: string, csp: string): string {
  if (TRACE_SKIP.test(pathname) || /(^|;)\s*sandbox/.test(csp || "") || html.includes("/estrace/t.js")) return html;
  const m = /<head(\s[^>]*)?>/i.exec(html); if (!m) return html;
  return html.slice(0, m.index + m[0].length) + TRACE_HEAD + html.slice(m.index + m[0].length);
}
const SITE_CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' https://mjonesone.com; connect-src 'self' https://mjonesone.com; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const BASE_CSP = "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' https://mjonesone.com; connect-src 'self' https://mjonesone.com; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
// User-uploaded profile pages run in a sandbox: unique origin, no access to the hub's origin, no forms, no top navigation.
/** The viewer's Storefronts switch on the city map (Mike 11-19: "allow turning OFF the storefronts on website and on this
 *  pop out"). City pages are sandboxed, so they have no storage of their own: the switch loads /@handle/sf?on=0|1, which
 *  sets this first-party cookie for the viewer and goes back to the page; the page then starts with the choice. */
export const SF_COOKIE = "caldera_sf";
export function sfOff(req: { headers: Record<string, unknown> }): boolean { return /(?:^|;\s*)caldera_sf=0(?:;|$)/.test(String(req.headers.cookie || "")); }
export function sfRedirect(res: http.ServerResponse, url: URL): void {
  const on = url.searchParams.get("on") !== "0", back = String(url.searchParams.get("back") || "");
  const to = /^[a-z0-9._-]{1,60}\.html(\?[A-Za-z0-9=&._%-]{0,300})?$/.test(back) ? back : "city.html";   // a page beside this one only
  res.writeHead(303, { location: to, "cache-control": "no-store", "set-cookie": `${SF_COOKIE}=${on ? 1 : 0}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly` });
  res.end();
}
export function sfInject(html: string, req: { headers: Record<string, unknown> }): string { return sfOff(req) ? html.replace(/<\/head>/i, "<script>window.CALDERA_SF=0</script></head>") : html; }
const PROFILE_CSP = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'unsafe-inline'; manifest-src 'self'; base-uri 'none'; form-action 'none'";
// The city page may also poll the hub for live traffic on the owner's sites (same hub only).
const cityCsp = (...origins: string[]) => PROFILE_CSP + `; connect-src 'self' ${origins.filter(Boolean).join(" ")}`.trimEnd();
const originOf = (u?: string) => { try { return u ? new URL(u).origin : ""; } catch { return ""; } };
/** Home Screen app: the whole site is one app (scope "/"), so following a link from a saved page stays full screen
 *  instead of opening iOS's in-app browser sheet; viewport-fit=cover lets the phone tab bar clear the home indicator. */
const APP_HEAD = `<link rel="manifest" href="/manifest.webmanifest"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Caldera"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="theme-color" content="#141416"><link rel="apple-touch-icon" href="/apple-touch-icon.png">`;
function withAppHead(html: string): string {
  if (html.includes('rel="manifest"') || !/<\/head>/i.test(html)) return html;
  const out = html.replace(/<meta name="viewport" content="([^"]*)"/i, (m, c) => /viewport-fit/.test(c) ? m : `<meta name="viewport" content="${c}, viewport-fit=cover"`);
  const tags = /apple-touch-icon/.test(html) ? APP_HEAD.replace(/<link rel="apple-touch-icon"[^>]*>/, "") : APP_HEAD;   // keep a page's own icon
  return out.replace(/<\/head>/i, () => tags + "</head>");
}
/** City pages: the "Power up your map" panel (expands to a prompt anyone hands their AI) under the map. */
let MAP_HUB = "https://caldera.social";
function withMapPanel(html: string, handle?: string): string {
  if (html.includes('id="power-up"')) return html;
  // at the end of the page's main content, under the map; a page without one gets the pinned pill
  const i = html.lastIndexOf("</main>");
  if (i >= 0) return html.slice(0, i) + `<style>.mp-wrap{margin:8px 20px 24px}@media (max-width:760px){.mp-wrap{margin:8px 16px 24px}}</style><div class="mp-wrap">${mapPanel(MAP_HUB, { handle })}</div>` + html.slice(i);
  const panel = mapPanel(MAP_HUB, { floating: true, handle });
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, () => panel + "</body>") : html + panel;
}
/** Add Caldera to your home screen (order caldera-add-to-home-screen, 12-04; Opus design a2hs in place of Fable): members, 2nd visit, once */
const A2_HTML = `<script>addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__a2e=e});</script><div id="a2" class="a2" role="region" aria-label="Add Caldera to your home screen" data-v="install" hidden><button type="button" class="a2-x" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><p class="a2-t">Add Caldera to your home screen</p><p class="a2-p">Open your feed, messages and tonight&rsquo;s battle in one tap.</p><ol class="a2-s"><li><span>Tap Share <span class="a2-k" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M8.5 10H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1.5"/></svg></span> in Safari. If you don&rsquo;t see it, open the three-dot menu first.</span></li><li><span>Choose <b>Add to Home Screen</b>.</span></li></ol><div class="a2-a"><button type="button" class="a2-go">Add to home screen</button><button type="button" class="a2-no">Not now</button></div><p class="a2-d" role="status" aria-live="polite"></p></div>`;
const A2_CSS = `.a2{position:fixed;z-index:65;right:20px;bottom:calc(20px + env(safe-area-inset-bottom,0px));width:360px;max-width:calc(100% - 24px);box-sizing:border-box;padding:16px 16px 12px;border-radius:16px;background:#18171D;border:1px solid #3A3355;color:#E6E6EA;font-family:'IBM Plex Sans',Arial,sans-serif;font-weight:400;font-size:14.5px;line-height:1.45;text-align:left;box-shadow:0 14px 40px rgba(0,0,0,.5);opacity:0;transform:translateY(8px);transition:opacity .2s ease-out,transform .2s ease-out}.a2[hidden]{display:none}.a2.a2-in{opacity:1;transform:none}.a2-x{all:unset;box-sizing:border-box;position:absolute;top:4px;right:4px;width:44px;height:44px;display:grid;place-items:center;border-radius:12px;color:#A8A5B3;cursor:pointer;transition:background-color .15s,color .15s}.a2-x:hover{background:#25222F;color:#F2F2F5}.a2-t{margin:0 40px 4px 0;color:#F2F2F5;font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:17px;line-height:1.3}.a2-p{margin:0 0 12px;color:#C9C6D3}.a2-s{list-style:none;margin:8px 0 12px;padding:0;display:grid;gap:8px;counter-reset:a2}.a2-s li{display:flex;align-items:flex-start;gap:10px;color:#C9C6D3;counter-increment:a2}.a2-s li::before{content:counter(a2);flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#25222F;color:#E6E6EA;font-size:12.5px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}.a2-s li>span{min-width:0;padding-top:1px}.a2-s b{color:#F2F2F5;font-weight:600}.a2-k{display:inline-flex;align-items:center;justify-content:center;width:26px;height:22px;margin:0 2px;vertical-align:-5px;box-sizing:border-box;border-radius:6px;background:#25222F;border:1px solid #3A3355;color:#8FB4FF}.a2-a{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.a2-go{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:999px;background:#7457E8;color:#fff;font-family:'IBM Plex Sans',Arial,sans-serif;font-weight:600;font-size:14.5px;line-height:1;white-space:nowrap;cursor:pointer;transition:background-color .15s}.a2-go:hover{background:#6A4DE0}.a2-go[aria-disabled="true"]{cursor:default;pointer-events:none}.a2-no{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border-radius:999px;color:#C9C6D3;font-family:'IBM Plex Sans',Arial,sans-serif;font-weight:500;font-size:14.5px;line-height:1;white-space:nowrap;cursor:pointer;transition:background-color .15s,color .15s}.a2-no:hover{background:#25222F;color:#F2F2F5}.a2-no[hidden]{display:none}.a2 button:focus-visible{outline:2px solid #fff;outline-offset:2px}.a2-d{display:none;margin:4px 0 4px;color:#C9C6D3}.a2[data-v="ios"] .a2-p,.a2[data-v="install"] .a2-s{display:none}.a2.a2-done .a2-p,.a2.a2-done .a2-s,.a2.a2-done .a2-a{display:none}.a2.a2-done .a2-d{display:block}@media (max-width:760px){.a2{left:12px;right:12px;width:auto;max-width:none;bottom:calc(76px + env(safe-area-inset-bottom,0px))}}html.ch-duo-outer .a2{left:12px;right:12px;width:auto;max-width:none;bottom:calc(76px + env(safe-area-inset-bottom,0px))}html:is(.ch-duo,.ch-duof) .a2{left:12px;right:calc(var(--dr-r,0px) + var(--duo-col-w,0px) + 12px);width:auto;max-width:none;bottom:calc(12px + env(safe-area-inset-bottom,0px))}body:has(.ms.is-thread) .a2{display:none!important}@media (prefers-reduced-motion:reduce){.a2{transform:none;transition:opacity .01s}}html.ch-light .a2{background:#FFFFFF;border-color:#D9D4EA;color:#1F1D26;box-shadow:0 10px 30px rgba(20,16,40,.14)}html.ch-light .a2-t,html.ch-light .a2-s b{color:#141218}html.ch-light .a2-p,html.ch-light .a2-s li,html.ch-light .a2-d,html.ch-light .a2-no{color:#4A4656}html.ch-light .a2-s li::before,html.ch-light .a2-k{background:#F0EDF8;color:#1F1D26}html.ch-light .a2-k{border-color:#D9D4EA;color:#2F6FE0}html.ch-light .a2-x{color:#5E5A6B}html.ch-light .a2-x:hover,html.ch-light .a2-no:hover{background:#F0EDF8;color:#141218}html.ch-light .a2 button:focus-visible{outline-color:#5B3FD6}`;
const A2_JS = `(function(){if(window.__a2)return;window.__a2=1;var w=window,d=document,n=navigator,R=d.getElementById('a2');if(!R)return;var ua=n.userAgent||'',sent={},bip=w.__a2e||null,t0=0,shown=false,gone=false,addedSent=false;function ev(x){if(sent[x])return;sent[x]=1;try{fetch('/v1/a2hs/ev',{method:'POST',headers:{'content-type':'text/plain'},body:x,keepalive:true,credentials:'same-origin'})['catch'](function(){})}catch(e){}}function mm(q){try{return w.matchMedia(q).matches}catch(e){return false}}function standalone(){return n.standalone===true||mm('(display-mode: standalone)')||mm('(display-mode: minimal-ui)')||mm('(display-mode: window-controls-overlay)')}if(standalone())return;var ios=/iPhone|iPad|iPod/.test(ua)||(n.platform==='MacIntel'&&n.maxTouchPoints>1);var iosSafari=ios&&/Version\\/[\\d.]+.*Safari\\//.test(ua)&&!/CriOS|FxiOS|EdgiOS|OPiOS|OPT\\/|GSA\\/|YaBrowser|DuckDuckGo|Instagram|FBAN|FBAV|FB_IAB|LinkedInApp|GmailApp|Line\\/|Twitter|Snapchat|Pinterest|TikTok|musical_ly|Bytedance|WhatsApp|MicroMessenger/i.test(ua);var desk=!ios&&!/Android/i.test(ua)&&mm('(pointer:fine)');function q(s){return R.querySelector(s)}var T=q('.a2-t'),P=q('.a2-p'),GO=q('.a2-go'),NO=q('.a2-no'),X=q('.a2-x'),D=q('.a2-d');function hide(){gone=true;R.classList.remove('a2-in');setTimeout(function(){R.hidden=true},220)}function show(v){if(shown||gone||standalone())return;shown=true;R.setAttribute('data-v',v);if(v==='ios'){GO.textContent='Got it';NO.hidden=true}else if(desk){T.textContent='Install Caldera';P.textContent='Open your feed, messages and tonight’s battle from your dock or taskbar.';GO.textContent='Install'}R.setAttribute('aria-label',T.textContent);R.hidden=false;void R.offsetWidth;R.classList.add('a2-in');ev('shown');if(v==='ios')ev('ios_steps')}function dismiss(){if(gone)return;ev('dismiss');hide()}function added(){if(addedSent)return;addedSent=true;ev('added')}function done(){R.classList.add('a2-done');D.textContent=desk?'Caldera is installed. Open it from your dock or taskbar.':'Caldera is on your home screen. Open it from there next time.';setTimeout(hide,4000)}X.addEventListener('click',dismiss);NO.addEventListener('click',dismiss);R.addEventListener('keydown',function(e){if(e.key==='Escape'||e.keyCode===27)dismiss()});GO.addEventListener('click',function(){if(R.getAttribute('data-v')==='ios'){dismiss();return}var e=bip;bip=null;if(!e){hide();return}ev('accept');GO.setAttribute('aria-disabled','true');try{e.prompt();e.userChoice.then(function(c){if(c&&c.outcome==='accepted'){added();done()}else hide()},hide)}catch(x){hide()}});w.addEventListener('appinstalled',function(){added();if(shown&&!gone)done();else gone=true});function startInstall(){function go(){setTimeout(function(){show('install')},Math.max(600,t0+2500-Date.now()))}if(bip){go();return}var h=function(e){e.preventDefault();bip=w.__a2e=e;w.removeEventListener('beforeinstallprompt',h);go()};w.addEventListener('beforeinstallprompt',h);setTimeout(function(){w.removeEventListener('beforeinstallprompt',h)},4000)}function start(){t0=Date.now();if(iosSafari)setTimeout(function(){show('ios')},2500);else if(!ios)startInstall()}if(d.readyState==='complete')start();else w.addEventListener('load',start)})();`;
export const MANIFEST = JSON.stringify({ name: "Caldera", short_name: "Caldera", id: "/", start_url: "/feed?src=homescreen", scope: "/", display: "standalone",
  background_color: "#141416", theme_color: "#141416", description: "The social layer for what you build",
  icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] });
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const DAY = 86_400_000;

/** Platform bar injected at the top of every hosted profile: logo back to the hub + a sign-up call to action.
 *  Inline styles/SVG only (the profile CSP allows inline styles and blocks external resources). */
/** Kudos a member can send: stored by key, shown as emoji. */
export const KUDOS: Record<string, string> = { heart: "\u2764\uFE0F", up: "\u{1F44D}", fire: "\u{1F525}", sparkle: "\u2728" };
/** Who's looking, for the inline kudos + friend controls: a signed-in member gets a short-lived action token. */
export interface BarViewer { handle: string; token: string; sent: string | null; friend: FriendState; why?: string }
export type FriendState = "self" | "friends" | "incoming" | "requested" | "queued" | "none";
export interface BarSocial { /** owner only: people who joined from their links (Share my city) */ invited?: number; /** owner only, on the city page: the linked GitHub login (Post my city) */ pmc?: string; /** owner only: the linked GitHub login (README card) */ gh?: string; /** owner only: the badge is on their GitHub README (README card done) */ rb?: boolean; /** owner only: they shared their city before (Share my city done) */ sc?: boolean; /** owner only: neighbour notes on/off (neighbourpush.ts) */ nb?: boolean; /** owner only, city page: the daily-upgrade row (upgrades.ts) */ ug?: string; /** owner only, city page: day-2 neighbours to add (friendsuggest.ts) */ fs?: string; /** owner only, city page: notes this week (obsweek.ts) */ ow?: string; /** owner only, city page: Share my building (bshare.ts) */ sb?: string; views: number; showViews: boolean; tally: [string, number][]; owner: boolean; viewer?: BarViewer | null; inPage?: boolean; name?: string; avatar?: string | null; counts?: { friends: number; followers: number; following: number } }
export const FRIEND_LABEL: Record<FriendState, string> = { self: "", friends: "Friends \u2713", incoming: "Follow back", requested: "Following", queued: "Following", none: "+ Follow" };
const compact = (n: number) => n < 1000 ? String(n) : n < 10_000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : Math.round(n / 1000) + "k";
export interface OwnerNav { handle: string; current: "public" | "private"; publicHref: string; privateHref: string; privateExternal?: boolean; signout: string; note?: string; stale?: number; settings?: string; conn?: { github: boolean; obsidian: boolean } }
const LOGO = `<svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true" style="display:block"><path d="M3 26 L11 10 L14 15 L17 8 L29 26 Z" fill="#8B6CF6"/><path d="M11 10 L14 15 L17 8" fill="none" stroke="#F2F2F5" stroke-width="1.2"/><circle cx="16" cy="21" r="2.4" fill="#4FB89A"/></svg>`;
const BAR_CSS = `<style>#caldera-bar{position:relative;z-index:50;display:flex;align-items:center;justify-content:space-between;gap:8px 12px;min-height:46px;box-sizing:border-box;padding:7px 16px;background:#111113;border-bottom:1px solid #2A2A2E;font:500 13.5px/1.2 'IBM Plex Sans','Helvetica Neue',Arial,sans-serif;color:#D6D6DC}
#caldera-bar a{text-decoration:none}#caldera-bar .cb-l,#caldera-bar .cb-r{display:inline-flex;align-items:center;gap:10px;min-width:0}
#caldera-bar .cb-brand{display:inline-flex;align-items:center;gap:8px;color:#F2F2F5;font:600 15px 'Source Serif 4',Georgia,serif;white-space:nowrap}#caldera-bar .cb-l>.cb-brand:first-child:not(:last-child){width:84px;flex:none;overflow:hidden}
#caldera-bar .cb-sw{display:inline-flex;background:#1F1C2B;border:1px solid #2E2A40;border-radius:999px;padding:2px}#caldera-bar .cb-sw a{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:999px;color:#B8B8C2;white-space:nowrap}
#caldera-bar .cb-sw a[aria-current="page"]{background:#8B6CF6;color:#fff;font-weight:600}
#caldera-bar .cb-btn{display:inline-flex;align-items:center;min-height:30px;padding:0 14px;border-radius:999px;background:#8B6CF6;color:#fff;font-weight:600;white-space:nowrap}
#caldera-bar details{position:relative}#caldera-bar summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:0 10px;border-radius:999px;border:1px solid #2E2A40;color:#F2F2F5;white-space:nowrap}#caldera-bar summary::-webkit-details-marker{display:none}
#caldera-bar .cb-menu{position:absolute;right:0;top:calc(100% + 6px);min-width:190px;background:#18171D;border:1px solid #2E2A40;border-radius:12px;padding:6px;box-shadow:0 12px 30px rgba(0,0,0,.45);display:flex;flex-direction:column}
#caldera-bar .cb-menu a{padding:8px 10px;border-radius:8px;color:#E6E6EA}#caldera-bar .cb-menu a:hover{background:#26232F}#caldera-bar .cb-menu small{padding:4px 10px 6px;color:#8A8A93;font-size:11.5px;line-height:1.35}
#caldera-bar .cb-stale{color:#F2C46D;font-size:12.5px;white-space:nowrap}#caldera-bar .cb-short{display:none}
@media (max-width:620px){#caldera-bar .cb-tag,#caldera-bar .cb-v,#caldera-bar .cb-word{display:none}#caldera-bar .cb-l>.cb-brand:first-child:not(:last-child){width:22px}#caldera-bar{flex-wrap:wrap}#caldera-bar .cb-sw a{padding:5px 10px}#caldera-bar .cb-short{display:inline}#caldera-bar.cb-anon .cb-l .cb-brand span:first-of-type{display:none}#caldera-bar .cb-r{gap:8px}#caldera-bar .cb-cl{display:none}}</style>`;

/** Views and kudos on every hosted page: a public tally plus "+ Kudos", which opens a small first-party window on the hub
 *  (profile pages are sandboxed, so the member's sign-in can only ride along there). */
function socialChips(base: string, handle: string, so: BarSocial): string {
  const e = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const chip = "display:inline-flex;align-items:center;gap:4px;min-height:28px;padding:0 10px;border-radius:999px;background:var(--bg-raised,#1C1C21);border:1px solid var(--line,#2A2A2E);color:var(--text,#D6D6DC);font:500 12.5px 'IBM Plex Sans',Arial,sans-serif;white-space:nowrap";
  // three rows, one job each: who they are in numbers (plain text), what you can do (follow, message, kudos), never mixed
  const n = (v: number) => `<b>${compact(v)}</b>`, pl = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;
  const c = so.counts, stats: string[] = [];
  if (c) stats.push(`<span title="Friends follow each other">${pl(c.friends, "friend", "friends")}</span>`, `<span>${pl(c.followers, "follower", "followers")}</span>`, `<span>${n(c.following)} following</span>`);
  if (so.showViews || so.owner) stats.push(`<span class="cb-views" title="${so.views.toLocaleString("en-US")} views${so.showViews ? "" : " (hidden: only you see this)"}">${pl(so.views, "view", "views")}${so.showViews ? "" : " (only you see this)"}</span>`);
  const count = (k: string) => so.tally.find(([x]) => x === k)?.[1] || 0;
  // Share: anyone can pass this page to a friend (the public address; the page's preview card does the rest)
  const shName = String(so.name || "").trim().slice(0, 60) || "@" + handle;
  const share = `<span class="cb-sh"><button type="button" class="cb-shb" aria-haspopup="menu" aria-expanded="false" data-url="${e(base)}/@${e(handle)}/${so.owner ? refParam(handle, "?") : ""}" data-nm="${e(shName)}" title="Share ${so.owner ? "your page" : e(shName) + "'s page"} with a friend"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>Share</button><div class="cb-shp" role="menu" hidden></div></span>`;
  if (so.owner) {
    const tally = so.tally.filter(([, v]) => v > 0).map(([k, v]) => `${KUDOS[k] || ""}&nbsp;${compact(v)}`).join(" &nbsp;");
    if (tally) stats.push(`<span title="Kudos people sent you">${tally}</span>`);
    // Share my city (daily feature caldera-share-city-card, Fable design share-city): the owner's one share entry point, with the picture
    return `<div class="cb-social"><div class="cb-stats">${stats.join('<i aria-hidden="true">&middot;</i>')}</div>${so.ow || ""}${so.ug || ""}${so.fs || ""}${shareCityCard(base, handle, so.invited || 0, so.sc, so.pmc)}${so.sb || ""}${readmeBadgeBox(base, handle, so.gh, so.rb)}${so.nb !== undefined ? nbRow(base, so.nb) + `<script>${NB2_JS}</script>` : ""}</div>`;
  }
  // everyone else: follow, message and kudos act right here on the page (signed-in members, with the action token)
  const v = so.viewer || null, sent = v?.sent || null;
  const kd = Object.entries(KUDOS).map(([k, em]) => `<button type="button" class="cb-k${sent === k ? " on" : ""}" data-k="${k}"${sent ? ` disabled title="You sent kudos today. More tomorrow."` : ` title="Send @${e(handle)} ${em}"`}>${em}<i>${count(k) ? compact(count(k)) : ""}</i></button>`).join("");
  const fs = v ? v.friend : "none";
  const fr = fs === "self" ? "" : `<button type="button" class="cb-fr" data-caldera-friend="${e(handle)}" data-state="${fs}"${fs === "friends" ? " disabled" : ""}${fs === "friends" && v?.why ? ` title="Connected because ${e(v.why)}"` : fs === "requested" || fs === "queued" ? ` title="You follow @${e(handle)}. Tap to unfollow."` : fs === "incoming" ? ` title="@${e(handle)} follows you. Follow back to be friends."` : fs === "friends" ? "" : ` title="Follow @${e(handle)}. If they follow you back, you're friends."`}>${e(FRIEND_LABEL[fs])}</button>`;
  const msg = fs === "self" ? "" : `<a class="cb-msg" href="${e(base)}/messages/@${e(handle)}" target="_blank" rel="noopener" title="Send @${e(handle)} a message"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>Message</a>`;
  // how you're connected reads as a quiet note next to the stats, not stuffed into the button
  if (fs === "friends" && v?.why) stats.push(`<span class="cb-why">Friends: ${e(v.why)}</span>`);
  return `<div class="cb-social"${v ? ` data-act="${e(v.token)}"` : ` data-nm="${e(String(so.name || "").trim().slice(0, 60) || "@" + handle)}"${so.avatar ? ` data-av="${e(base + so.avatar)}"` : ""}`} data-api="${e(base)}" data-h="${e(handle)}">${stats.length ? `<div class="cb-stats">${stats.join('<i aria-hidden="true">&middot;</i>')}</div>` : ""}<div class="cb-acts">${fr}${msg}${share}<span class="cb-kd" role="group" aria-label="Send kudos">${kd}</span></div></div>`;
}

/** Inline kudos + friend for hosted pages: talks to /v1/act with the token the hub put in the page (the page is sandboxed
 *  with no cookies, so the token is the only credential). Anonymous visitors get a small sign-in prompt instead. */
const BAR_ACT_JS = `(function(){function go(){var S=document.querySelector('.cb-social[data-api]');if(!S)return;var api=S.getAttribute('data-api'),t=S.getAttribute('data-act'),H=S.getAttribute('data-h');
var L={friends:'Friends \\u2713',incoming:'Follow back',requested:'Following',queued:'Following',none:'+ Follow'};
function need(el,k){if(!window.calGate)return;var nm=S.getAttribute('data-nm')||('@'+H),e=encodeURIComponent,mb='/messages/@'+H,gb=k==='message'?mb:(S.getAttribute('data-back')||'/@'+H+'/');
calGate({kind:k,title:k==='message'?'Message '+nm+' on Caldera':k==='kudos'?'Send '+nm+' kudos':'Follow '+nm+' on Caldera',name:nm,avatar:S.getAttribute('data-av')||'',blank:true,api:api,from:H,
gh:api+'/auth/github?back='+e(gb)+'&invite='+e(H),obsidian:api+'/?invite='+e(H)+'#obsidian',start:api+'/start?invite='+e(H)+(k==='message'?'&back='+e(mb):''),signin:api+'/signin'+(k==='message'?'?back='+e(mb):'')})}
var M=S.querySelector('.cb-msg');if(M&&!t)M.addEventListener('click',function(ev){if(!window.calGate)return;ev.preventDefault();need(M,'message')});
function post(o){o.t=t;return fetch(api+'/v1/act',{method:'POST',headers:{'content-type':'text/plain'},body:JSON.stringify(o)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,status:r.status,j:j}})},function(){return{ok:false,status:0,j:{error:'Could not reach Caldera. Check your connection.'}}})}
function burst(el,em){var r=el.getBoundingClientRect();for(var i=0;i<14;i++){var s=document.createElement('span');s.textContent=em;s.style.cssText='position:fixed;z-index:99;pointer-events:none;font-size:22px;left:'+(r.left+r.width/2-11)+'px;top:'+(r.top)+'px;transition:transform 1.3s cubic-bezier(.2,.7,.3,1),opacity 1.3s';document.body.appendChild(s);(function(s){requestAnimationFrame(function(){s.style.transform='translate('+(Math.random()*160-80)+'px,'+(120+Math.random()*120)+'px) scale(1.3)';s.style.opacity='0'});setTimeout(function(){s.remove()},1400)})(s)}}
function tip(el,msg){el.title=msg;var p=document.createElement('span');p.className='cb-tip';p.textContent=msg;var r=el.getBoundingClientRect();p.style.top=(r.bottom+window.scrollY+6)+'px';p.style.left=Math.max(8,Math.min(r.left,window.innerWidth-260))+'px';document.body.appendChild(p);setTimeout(function(){p.remove()},2600)}
var ks=S.querySelectorAll('.cb-k');ks.forEach(function(b){b.addEventListener('click',function(){if(!t)return need(b,'kudos');ks.forEach(function(x){x.disabled=true});post({action:'kudos',kind:b.getAttribute('data-k')}).then(function(x){
if(x.ok){b.classList.add('on','pop');var i=b.querySelector('i');var n=parseInt((i.textContent||'0'),10);if(!isNaN(n)&&!/k$/.test(i.textContent))i.textContent=String(n+1);else if(!i.textContent)i.textContent='1';burst(b,b.firstChild.textContent);tip(b,'Sent! @'+H+' will see it.');ks.forEach(function(x){x.title='You sent kudos today. More tomorrow.'})}
else{tip(b,x.j.error||'Could not send.');if(x.status!==409)ks.forEach(function(y){y.disabled=false})}})})});
function setF(st){document.querySelectorAll('[data-caldera-friend]').forEach(function(f){if(!L[st])return;f.setAttribute('data-state',st);f.removeAttribute('data-sure');if(f.classList.contains('cb-fr'))f.textContent=L[st];else f.textContent=st==='none'?'+ Follow @'+H:st==='incoming'?'Follow @'+H+' back':L[st];var off=st==='friends';if(f.tagName==='BUTTON')f.disabled=off;else if(off)f.setAttribute('aria-disabled','true');else f.removeAttribute('aria-disabled')})}
document.querySelectorAll('[data-caldera-friend]').forEach(function(f){f.addEventListener('click',function(ev){ev.preventDefault();if(!t)return need(f,'follow');var st=f.getAttribute('data-state')||'none';if(st==='friends')return;
if((st==='requested'||st==='queued')&&!f.getAttribute('data-sure')){f.setAttribute('data-sure','1');var l=f.textContent;f.textContent='Tap again to unfollow';setTimeout(function(){if(f.getAttribute('data-sure')){f.removeAttribute('data-sure');f.textContent=l}},3500);return}
post({action:st==='incoming'?'accept':st==='none'?'friend':'unfollow'}).then(function(x){if(x.ok){setF(x.j.state);tip(f,x.j.state==='friends'?'You and @'+H+' follow each other: you are friends now.':x.j.state==='none'?'You unfollowed @'+H+'.':'You follow @'+H+'. If they follow you back, you are friends.')}else tip(f,x.j.error||'Could not do that.')})})})}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();`;

/** The Share menu on every profile and city (owner and visitors): copy link, the phone's share sheet, text, email and
 *  the big networks. Pages are sandboxed, so every link opens as a popup and copying falls back to a selected field. */
/** owner's "Share my city" card: the page link with ?from=<handle> (the city card is its preview; the page's gate credits them) */
export const SHARE_CITY_X = "This is my city on Caldera. It grows with my work. Come see it and build your own.";
export function shareCityCard(base: string, handle: string, invited: number, shared?: boolean, pmc?: string): string {
  const e = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const go = (n: string) => `${e(base)}/go/share?n=${n}&amp;h=${e(handle)}`;
  const post = pmc ? `<a class="sc-b" data-pmc="own" data-h="${e(handle)}" href="${e(base + postHref("own", pmc))}" target="_blank" rel="noopener nofollow">Post my city</a>` : "", postEnd = pmc ? `<p class="sc-p sc-pl">${POST_LINE}</p><script>${postSeenJs(base)}</script>` : "";
  const joined = invited > 0 ? `${invited === 1 ? "1 person" : invited.toLocaleString("en-US") + " people"} joined from your link` : "";
  if (shared || invited > 0)   // done: shared before or someone joined from the link (MB order 12-11: no ask again once done)
    return `<section class="sc sc-done" aria-label="Share my city" data-api="${e(base)}" data-h="${e(handle)}" data-url="${e(base)}/@${e(handle)}/?from=${e(handle)}${refParam(handle, "&amp;")}">`
      + `<p class="sc-p">&#10003; You shared your city${joined ? ` &middot; <span class="sc-n">${joined}</span>` : ""}. <button type="button" class="sc-l" data-n="copy">Copy link</button></p>${post}${postEnd}`
      + `<input class="sc-in" readonly hidden aria-label="Your city link"><span class="sc-ok" role="status" aria-live="polite"></span></section>`;
  return `<section class="sc" aria-labelledby="sc-h" data-api="${e(base)}" data-h="${e(handle)}" data-url="${e(base)}/@${e(handle)}/?from=${e(handle)}${refParam(handle, "&amp;")}">`
    + `<img class="sc-img" src="${e(base)}/@${e(handle)}/card.png" width="1200" height="630" alt="Preview picture of your city" loading="lazy">`
    + `<div class="sc-body"><h2 class="sc-h" id="sc-h">Share my city</h2><p class="sc-p">Post your city. People who join from your link count as your invites.</p>`
    + (invited > 0 ? `<p class="sc-n">${invited === 1 ? "1 person" : invited.toLocaleString("en-US") + " people"} joined from your link</p>` : "") + `</div>`
    + `<div class="sc-acts"><button type="button" class="sc-b sc-b1" data-n="copy">Copy link</button>${post || `<a class="sc-b" data-n="x" href="${go("x")}" target="_blank" rel="noopener nofollow">Post on X</a>`}`
    + `<a class="sc-b" data-n="linkedin" href="${go("linkedin")}" target="_blank" rel="noopener nofollow">Share on LinkedIn</a><button type="button" class="sc-b sc-more" data-n="sheet" hidden>More</button></div>${postEnd}`
    + `<input class="sc-in" readonly hidden aria-label="Your city link"><span class="sc-ok" role="status" aria-live="polite"></span></section>`;
}
/** README badge copy box (order caldera-github-readme-badge, 12-04; Opus design readme-badge): owner view, under Share my city */
export const GH_PROFILE_README_HELP = "https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-github-profile/customizing-your-profile/managing-your-profile-readme";
export function readmeBadgeBox(base: string, handle: string, gh?: string, done?: boolean): string {
  const e = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  // done (MB order 12-11): the badge is on their GitHub README, so one line instead of the ask
  if (done) return `<section class="rb rb-done" aria-label="GitHub README badge"><p class="rb-p">&#10003; Your city is on your GitHub README${gh ? ` (<a href="https://github.com/${e(gh)}" target="_blank" rel="noopener nofollow">${e(gh)}</a>)` : ""}.</p></section>`;
  const md = `[![See my Caldera city](https://caldera.social/v1/badge/${handle}.svg)](https://caldera.social/c/${handle}?tp=badge${refParam(handle, "&")})`;
  return `<section class="rb" aria-labelledby="rb-h" data-api="${e(base)}" data-h="${e(handle)}">`
    + `<div class="rb-body"><h2 class="rb-h" id="rb-h">Add your city to your GitHub README</h2>`
    + `<p class="rb-p">People who visit your GitHub can open your city from it. Paste this into README.md in your ${gh ? `<code>${e(gh)}/${e(gh)}</code> repo` : `<code>&lt;github-name&gt;/&lt;github-name&gt;</code> profile repo (<a href="${GH_PROFILE_README_HELP}" target="_blank" rel="noopener nofollow">how it works</a>)`}.</p></div>`
    + `<img class="rb-img" src="${e(base)}/v1/badge/${e(handle)}.svg" width="196" height="32" alt="Preview of your See my Caldera city badge">`
    + `<textarea class="rb-md" readonly rows="3" spellcheck="false" aria-label="Markdown for your GitHub README">${e(md)}</textarea>`
    + `<div class="rb-acts"><button type="button" class="rb-b">Copy</button><span class="rb-ok" role="status" aria-live="polite"></span></div></section>`;
}
const RB_CSS = `.rb-done{padding:10px 12px}.rb-done .rb-p{margin:0}.rb-done a{color:inherit}.rb{box-sizing:border-box;display:grid;gap:12px;padding:12px;border:1px solid var(--line,rgba(128,128,128,.35));border-radius:12px;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,inherit);max-width:100%;min-width:0}.sc+.rb{margin-top:12px}.rb-body{min-width:0}.rb-h{margin:0;font-weight:600;font-size:15px;line-height:1.3;font-family:inherit;color:inherit}.rb-p{margin:2px 0 0;font-weight:400;font-size:13px;line-height:1.45;font-family:inherit;color:var(--text-muted,inherit);overflow-wrap:anywhere}.rb-p code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}.rb-img{display:block;width:196px;max-width:100%;height:auto}.rb-md{box-sizing:border-box;display:block;width:100%;min-width:0;margin:0;padding:8px 10px;border-radius:8px;border:1px solid var(--line,rgba(128,128,128,.45));background:var(--bg-sunken,rgba(128,128,128,.12));color:var(--text-strong,inherit);font-weight:400;font-size:12px;line-height:1.5;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-all;resize:none;overflow:auto;field-sizing:content;min-height:44px}.rb-md:focus-visible{outline:2px solid #8B6CF6;outline-offset:1px}.rb-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.rb-b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:104px;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #7A58F0;background:#7A58F0;color:#fff!important;font-weight:600;font-size:13px;line-height:1;font-family:'IBM Plex Sans',Arial,sans-serif;white-space:nowrap;transition:filter .15s}.rb-b:hover{filter:brightness(1.08)}.rb-b:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px}.rb-ok{font-weight:500;font-size:12.5px;line-height:1.4;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-muted,inherit);min-width:0;overflow-wrap:anywhere}.rb-ok:empty{display:none}@media (max-width:519px){.rb-acts{display:grid;grid-template-columns:1fr}.rb-b{min-height:44px;width:100%}}@media (pointer:coarse){.rb-b{min-height:44px}}`;
const RB_JS = `(function(){document.querySelectorAll('.rb').forEach(function(c){if(c.getAttribute('data-wired'))return;c.setAttribute('data-wired','1');var api=c.getAttribute('data-api')||'',h=c.getAttribute('data-h')||'',md=c.querySelector('.rb-md'),b=c.querySelector('.rb-b'),ok=c.querySelector('.rb-ok'),sent=false,tm=0;function ev(){if(sent)return;sent=true;var u=api+'/v1/badge/ev',d=JSON.stringify({ev:'copy',h:h});try{if(navigator.sendBeacon&&navigator.sendBeacon(u,new Blob([d],{type:'text/plain'})))return}catch(x){}try{fetch(u,{method:'POST',body:d,keepalive:true,mode:'no-cors',headers:{'content-type':'text/plain'}})['catch'](function(){})}catch(x){}}function done(){ev();b.textContent='Copied';ok.textContent='Copied. Paste it into your README.';clearTimeout(tm);tm=setTimeout(function(){b.textContent='Copy'},2000)}function manual(){md.focus();md.select();try{md.setSelectionRange(0,md.value.length)}catch(x){}ok.textContent='The text is selected. Copy it with your keyboard or the menu.'}b.addEventListener('click',function(){try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(md.value).then(done,manual);else manual()}catch(x){manual()}});function fit(){md.style.height='auto';md.style.height=(md.scrollHeight+2)+'px'}fit();window.addEventListener('resize',fit);md.addEventListener('focus',function(){md.select()});md.addEventListener('copy',function(){ev()})})})();`;
const SHARE_CITY_CSS = `.sc.sc-done{display:block;padding:10px 12px}.sc-done .sc-p{margin:0}.sc-done .sc-n{display:inline}.sc-l{background:none;border:0;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer}
.sc{box-sizing:border-box;display:grid;grid-template-columns:132px minmax(0,1fr);align-items:center;gap:12px 16px;padding:12px;border:1px solid var(--line,rgba(128,128,128,.35));border-radius:12px;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--text-strong,inherit);max-width:100%}
.sc-img{box-sizing:border-box;display:block;width:132px;height:auto;aspect-ratio:1200/630;object-fit:cover;border-radius:6px;border:1px solid var(--line,rgba(128,128,128,.35));background:var(--bg-sunken,rgba(128,128,128,.12))}
.sc-body{min-width:0}.sc-h{margin:0;font-weight:600;font-size:15px;line-height:1.3;font-family:inherit;color:inherit}
.sc-p,.sc-n{margin:2px 0 0;font-weight:400;font-size:13px;line-height:1.45;font-family:inherit;color:var(--text-muted,inherit);overflow-wrap:anywhere}
.sc-n{color:var(--accent-text,inherit);font-weight:600;font-variant-numeric:tabular-nums;text-wrap:balance}
.sc-acts{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px}
.sc-b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line,rgba(128,128,128,.45));color:var(--text-strong,inherit)!important;font:600 13px 'IBM Plex Sans',Arial,sans-serif;white-space:nowrap;text-decoration:none!important}
.sc-b:hover{border-color:var(--accent,#7A58F0)}.sc-b:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px}
.sc-b1{min-width:104px;background:#7A58F0;border-color:#7A58F0;color:#fff!important}.sc-b1:hover{filter:brightness(1.08)}
.sc-b[hidden],.sc-in[hidden]{display:none}.sc-pl{grid-column:1/-1;margin:0!important;font-size:12px!important}.sc-done .sc-b{margin:0 10px 0 0}
.sc-in{grid-column:1/-1;box-sizing:border-box;width:100%;min-height:44px;padding:0 10px;border-radius:8px;border:1px solid var(--line,rgba(128,128,128,.45));background:transparent;color:inherit;font:500 13px 'IBM Plex Sans',Arial,sans-serif}
.sc-ok{grid-column:1/-1;font:500 12.5px 'IBM Plex Sans',Arial,sans-serif;color:var(--text-muted,inherit)}.sc-ok:empty{display:none}
@media (max-width:760px){.sc{grid-template-columns:96px minmax(0,1fr)}.sc-img{width:96px}.sc-acts{grid-column:1/-1;justify-content:stretch}.sc-b{min-height:44px;flex:1 1 auto}}
@media (max-width:519px){.sc-acts{display:grid;grid-template-columns:1fr 1fr}.sc-b{padding:0 10px}.sc-b1,.sc-more{grid-column:1/-1}}
@media (pointer:coarse){.sc-b{min-height:44px}}`;
const SHARE_CITY_JS = `(function(){document.querySelectorAll('.sc').forEach(function(c){if(c.dataset.wired)return;c.dataset.wired='1';var api=c.getAttribute('data-api'),h=c.getAttribute('data-h'),u=c.getAttribute('data-url'),ok=c.querySelector('.sc-ok'),inp=c.querySelector('.sc-in'),cp=c.querySelector('[data-n="copy"]'),mo=c.querySelector('.sc-more');
function beacon(n){try{fetch(api+'/go/share?n='+n+'&h='+encodeURIComponent(h)+'&b=1',{method:'POST',mode:'no-cors',keepalive:true})['catch'](function(){})}catch(x){}}
cp.addEventListener('click',function(){beacon('copy');function done(){cp.textContent='Link copied';ok.textContent='Link copied. Paste it anywhere.';setTimeout(function(){cp.textContent='Copy link'},2000)}
function manual(){inp.value=u;inp.hidden=false;inp.focus();inp.select();ok.textContent='Select the link and copy it.'}try{navigator.clipboard.writeText(u).then(done,manual)}catch(x){manual()}});
if(navigator.share&&mo){mo.hidden=false;mo.addEventListener('click',function(){beacon('sheet');try{navigator.share({title:'My city on Caldera',text:${JSON.stringify(SHARE_CITY_X)},url:u}).catch(function(){})}catch(x){}})}})})();`;
const SHARE_JS = `(function(){function go(){document.querySelectorAll('.cb-shb').forEach(function(b){if(b.dataset.wired)return;b.dataset.wired='1';var pop=b.parentNode.querySelector('.cb-shp'),u=b.getAttribute('data-url'),nm=b.getAttribute('data-nm'),e=encodeURIComponent,t='Check out '+nm+' on Caldera';
function close(){pop.hidden=true;b.setAttribute('aria-expanded','false')}
function tap(n){try{fetch(new URL(u).origin+'/go/share-menu?n='+n,{method:'POST',mode:'no-cors',keepalive:true})['catch'](function(){})}catch(x){}}
function item(n,label,href,fn){var a=document.createElement(href?'a':'button');a.textContent=label;a.setAttribute('role','menuitem');if(href){a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',close)}else{a.type='button';a.addEventListener('click',fn)}a.addEventListener('click',function(){tap(n)});pop.appendChild(a);return a}
function build(){pop.textContent='';
var cp=item('copy','Copy link',null,function(){function ok(){cp.textContent='Link copied';setTimeout(close,900)}function manual(){var f=pop.querySelector('input')||document.createElement('input');f.readOnly=true;f.value=u;f.setAttribute('aria-label','Profile link');if(!f.parentNode)pop.insertBefore(f,pop.firstChild);f.focus();f.select();cp.textContent='Press copy on the selected link'}
try{navigator.clipboard.writeText(u).then(ok,manual)}catch(x){manual()}});
if(navigator.share)item('sheet','Share...',null,function(){try{navigator.share({title:nm+' on Caldera',text:t,url:u}).catch(function(){})}catch(x){}close()});
item('sms','Text message','sms:?&body='+e(t+': '+u));item('email','Email','mailto:?subject='+e(t)+'&body='+e(t+':\\n\\n'+u));item('whatsapp','WhatsApp','https://wa.me/?text='+e(t+': '+u));
item('x','Post on X','https://twitter.com/intent/tweet?text='+e(t)+'&url='+e(u));item('linkedin','Share on LinkedIn','https://www.linkedin.com/sharing/share-offsite/?url='+e(u))}
b.addEventListener('click',function(ev){ev.stopPropagation();if(!pop.hidden)return close();build();pop.style.left='0';pop.style.right='auto';pop.hidden=false;var rc=pop.getBoundingClientRect();if(rc.right>innerWidth-8){pop.style.left='auto';pop.style.right='0';rc=pop.getBoundingClientRect();if(rc.left<8){pop.style.right='auto';pop.style.left=(8-b.getBoundingClientRect().left)+'px'}}b.setAttribute('aria-expanded','true');var f=pop.querySelector('button,a');if(f)f.focus()});
document.addEventListener('click',function(ev){if(!pop.hidden&&!b.parentNode.contains(ev.target))close()});document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&!pop.hidden){close();b.focus()}})})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();`;

/** Member city pages on a phone: crumbs, title, then the city itself, then everything else in its usual order. */
const CITY_PHONE_CSS = `<style>@media (max-width:600px){.c-main{display:flex;flex-direction:column}.c-main>*{order:4}.c-main>.c-crumbs{order:1}.c-main>.c-title,.c-main>.c-street{order:2}.c-main>.c-stage{order:3;margin-bottom:16px}.c-main>.c-stage:not(.c-full):not(:fullscreen){height:50vh;height:min(50svh,460px);min-height:300px}.c-live{max-height:55%!important}}</style>`;
const BAR_ACT_CSS = `<style>/* Mike 11-20: no sideways scroll on any profile */html,body{overflow-x:clip}.cb-row,.cb-social,.cb-stats,.cb-acts{min-width:0;max-width:100%}${SHARE_CITY_CSS}${RB_CSS}${NB2_CSS}.cb-social .cb-acts{flex-wrap:wrap}.cb-why{overflow-wrap:anywhere}.cb-sh{position:relative;display:inline-flex}.cb-social .cb-shb{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 14px;border-radius:999px;border:1px solid var(--line,#2A2A2E);color:var(--text-strong,#F2F2F5);font:600 12.5px 'IBM Plex Sans',Arial,sans-serif;white-space:nowrap}.cb-social .cb-shb:hover{border-color:var(--accent,#5B47B8)}.cb-social .cb-shb:focus-visible{outline:2px solid #8B6CF6;outline-offset:1px}
.cb-shp{position:absolute;left:0;top:calc(100% + 6px);z-index:90;min-width:200px;display:flex;flex-direction:column;padding:6px;background:#18171D;border:1px solid #2E2A40;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,.45)}.cb-shp[hidden]{display:none}
.cb-shp a,.cb-shp button{all:unset;cursor:pointer;box-sizing:border-box;display:block;padding:9px 10px;border-radius:8px;color:#E6E6EA!important;font:500 13.5px 'IBM Plex Sans',Arial,sans-serif;text-decoration:none!important}.cb-shp a:hover,.cb-shp button:hover,.cb-shp a:focus-visible,.cb-shp button:focus-visible{background:#26232F}
.cb-shp input{box-sizing:border-box;width:100%;margin:2px 0 6px;padding:7px 9px;border-radius:8px;border:1px solid #2E2A40;background:#111113;color:#F2F2F5;font:500 12.5px 'IBM Plex Sans',Arial,sans-serif}.cb-row{margin:14px 0 20px}@media (max-width:520px){.cb-social .cb-stats{display:flex;flex-wrap:wrap;align-items:baseline;gap:0;line-height:1.7}.cb-social .cb-stats>span{white-space:nowrap}.cb-social .cb-stats>span.cb-why{white-space:normal;overflow-wrap:anywhere}.cb-social .cb-stats>i{margin:0 7px}}.cb-social{display:flex;flex-direction:column;gap:14px}.cb-stats{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;color:var(--text-muted,#9A9AA6);font:400 14px/1.4 'IBM Plex Sans',Arial,sans-serif;font-variant-numeric:tabular-nums}.cb-stats b{color:var(--text-strong,#F2F2F5);font-weight:600}.cb-stats>i{font-style:normal;opacity:.6}.cb-stats .cb-why{color:var(--accent-text,#B9A6FF)}.cb-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.cb-social .cb-kd{display:inline-flex;gap:2px;margin-left:auto;padding:2px;border-radius:999px;border:1px solid var(--line,#2A2A2E)}
.cb-social .cb-k{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:3px;min-height:26px;padding:0 7px;border-radius:999px;font-size:14px;line-height:1;transition:transform .15s,background .15s}.cb-social .cb-k i{font:500 11.5px 'IBM Plex Sans',Arial,sans-serif;font-style:normal;color:var(--text-muted,#B8B8C2);font-variant-numeric:tabular-nums}
.cb-social .cb-k:hover:not(:disabled){background:var(--bg-sunken,#2A2636);transform:translateY(-1px) scale(1.08)}.cb-social .cb-k:disabled{cursor:default;opacity:.55}.cb-social .cb-k.on{opacity:1;background:var(--accent-soft,#3A2F5C)}.cb-social .cb-k.pop{animation:cbpop .45s ease-out}
@keyframes cbpop{40%{transform:scale(1.35)}}.cb-social .cb-k:focus-visible,.cb-social .cb-fr:focus-visible{outline:2px solid #8B6CF6;outline-offset:1px}
.cb-social .cb-msg{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 14px;box-sizing:border-box;border-radius:999px;background:#7A58F0;color:#fff!important;font:600 12.5px 'IBM Plex Sans',Arial,sans-serif;text-decoration:none!important;white-space:nowrap}.cb-social .cb-msg:hover{filter:brightness(1.08)}.cb-social .cb-msg:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px}
.cb-social .cb-fr{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;min-height:32px;padding:0 14px;border-radius:999px;border:1px solid var(--accent,#5B47B8);color:var(--text-strong,#F2F2F5);font:600 12.5px 'IBM Plex Sans',Arial,sans-serif;font-weight:600;white-space:nowrap}.cb-social .cb-fr:disabled{cursor:default;border-color:var(--line,#2A2A2E);color:var(--text-muted,#9A9AA6);font-weight:500}.cb-social .cb-fr[data-state="incoming"]{background:#8B6CF6;border-color:#8B6CF6}.cb-social .cb-fr[data-state="requested"],.cb-social .cb-fr[data-state="queued"]{border-color:var(--line,#2A2A2E);color:var(--text-muted,#B8B8C2);font-weight:500}
.cb-tip,#cb-need{position:absolute;z-index:100;max-width:280px;padding:8px 11px;border-radius:10px;background:#18171D;border:1px solid #2E2A40;color:#E6E6EA;font:500 12.5px/1.4 'IBM Plex Sans',Arial,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.45)}#cb-need[hidden]{display:none}
#cb-need b{display:block;margin-bottom:6px;color:#F2F2F5}#cb-need a{display:inline-flex;margin:4px 6px 0 0;padding:5px 11px;border-radius:999px;background:#8B6CF6;color:#fff;text-decoration:none;font-weight:600}#cb-need a.alt{background:transparent;border:1px solid #2E2A40;color:#E6E6EA}
@media (max-width:620px){.cb-social .cb-kd{margin-left:0}.cb-social .cb-k{padding:0 5px}.cb-social .cb-k i:empty{display:none}}@media (prefers-reduced-motion:reduce){.cb-social .cb-k.pop{animation:none}}</style>`;

/** The social row under the person's name on their profile and city: views, kudos and Add friend belong to the person,
 *  not to the site bar. Carries the sign-in prompt and the inline actions script. */
/** cal-growth-world-agent-cta-v1: the member-page line (ref=member-page), visible text only, own inline style (sandboxed page). */
export const MEMBER_AGENT_CTA = (hub: string) => `<p class="cb-agent-cta" style="margin:6px 0 10px;font:400 14px/1.45 'IBM Plex Sans',system-ui,sans-serif;opacity:.85">This city has an AI agent in the nightly battles. <a href="${hub.replace(/\/$/, "")}/agents?ref=member-page" style="color:#A892FF;font-weight:600;display:inline-block;padding:8px 0">Let your agent play too</a></p>`;
export function socialRow(hub: string, handle: string, so: BarSocial, back = ""): string {
  const base = hub.replace(/\/$/, "");
  // signed out: the sign-up panel is built in the browser (signupgate.ts), so the page carries no sign-up link for crawlers to follow
  const need = !so.owner && !so.viewer ? GATE_CSS + `<script>${GATE_JS}</script>` : "";
  const chips = socialChips(base, handle, so), bk = /^\/@[a-z0-9-]+\/[\w./-]*$/.test(back) ? back : "";
  return BAR_ACT_CSS + `<div class="cb-row">${bk && need ? chips.replace('<div class="cb-social"', `<div class="cb-social" data-back="${bk}"`) : chips}</div>` + need + (so.owner ? "" : `<script>${BAR_ACT_JS}</script>`) + `<script>${SHARE_JS}</script>` + (so.owner ? `<script>${SHARE_CITY_JS}</script><script>${RB_JS}</script>` : "");
}

/** THE Caldera bar: one component on every page that has one. Anonymous: logo, Owner? Sign in, Get your own page. Owner
 *  (public page with the owner cookie, or the private address): logo, the [Public view | Private view] switch in the same
 *  place on both addresses, then the account menu (@handle, Your public page, Private view, Sign out). Same height either way. */
/** The bar on hosted pages is now THE header (header.ts), swapped in at response time for the viewer of each request,
 *  so every page shows the same bar whatever plugin version built it. Callers keep this name; it returns the marker. */
export function calderaBar(hub: string, handle: string, _own?: OwnerNav | null, social?: BarSocial, _bell = ""): string {
  // pages with no title area to hang the social row on keep it right under the header
  return HEADER_MARK + (social && !social.inPage ? socialRow(hub, handle, social, `/@${handle}/`) : "");
}

/** Heatmap fix for profiles built before plugin 0.5.1 (their profile.css is frozen in the bundle): cells fill the column,
 *  room for the hover zoom, no stray scrollbar. Same rules as profile.css "Heatmap sizing (2026-10-12)". */
const HEAT_FIX = `<style>/* Heatmap sizing (2026-10-12) */.heat-box{container-type:inline-size}.heat-frame{--gap:3px;--cell:clamp(8px,calc((100cqw - 46px - 25 * var(--gap)) / 26),18px)}@container (max-width:460px){.heat-frame{--gap:2px}}.heat,.heat-days{gap:var(--gap,3px)}.heat-days{grid-template-rows:repeat(7,var(--cell,12px));line-height:var(--cell,12px)}.heat-wrap{overflow-x:auto;overflow-y:hidden;padding:4px;margin:-4px;scrollbar-width:none}.heat-wrap::-webkit-scrollbar{display:none}.heat{grid-template-rows:repeat(7,var(--cell,12px));grid-auto-columns:var(--cell,12px)}.heat i{width:var(--cell,12px);height:var(--cell,12px);border-radius:3px}.heat i[data-d]:hover,.heat i.is-sel{transform:scale(1.18)}</style>`;

/** The garden is paused (core flags.ts): pages built while it was on keep their files, but visitors never see them. These
 *  take the garden out of an already-published page: its stylesheet, the "Garden home" link, the Garden row in the
 *  on-this-page list, the Garden group in the side menu, and the Garden section itself. */
const gardenPath = (rel: string) => rel === "garden.html" || /^n\//.test(rel);
function stripGarden(html: string): string {
  return html
    .replace(/<link rel="stylesheet" href="assets\/garden\.css">/g, "")
    .replace(/<a class="tree-row toc-row page-row[^"]*" href="(?:\.\.\/)*garden\.html"[^>]*>Garden home<\/a>/g, "")
    .replace(/<a class="tree-row toc-row" href="#garden">Garden<\/a>/g, "")
    .replace(/<details class="tree-group"[^>]*>(?:(?!<\/details>)[\s\S])*?href="(?:\.\.\/)*garden\.html"(?:(?!<\/details>)[\s\S])*?<\/details>/g, "")
    .replace(/<h2 id="garden">[\s\S]*?(?=\n<h2 |<\/main>)/, "");
}

/** caldera.social/gardens: the stream that serves the gardens - notes recently planted or tended, across every listed profile. */
function gardensPage(notes: { handle: string; name: string; slug: string; title: string; stage: string; updated: string; excerpt: string; words: number }[], hub: string): string {
  const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const icon: Record<string, string> = { seedling: "&#127793;", budding: "&#127807;", evergreen: "&#127795;" };
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const gardens = new Set(notes.map(n => n.handle)).size;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Recently tended - Caldera gardens</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>:root{--bg:#111113;--raised:#18181B;--line:#2A2A2F;--text:#E6E6EA;--muted:#8A8A93;--strong:#F7F7FA;--accent:#8B6CF6;--accent-text:#B9A6FF}
@media (prefers-color-scheme: light){:root{--bg:#FAFAF7;--raised:#FFF;--line:#E4E4DF;--text:#26262B;--muted:#6B6B73;--strong:#111;--accent:#6E4FE0;--accent-text:#5A3CD0}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 'IBM Plex Sans',system-ui,sans-serif}
main{max-width:760px;margin:0 auto;padding:28px 16px 64px}a{color:var(--accent-text);text-decoration:none}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:28px}.top a.home{color:var(--strong);font:600 17px 'Source Serif 4',Georgia,serif}
h1{font:600 2rem/1.15 'Source Serif 4',Georgia,serif;color:var(--strong);margin:0 0 8px}p.lede{color:var(--muted);margin:0 0 24px}
.card{display:block;padding:14px 16px;border:1px solid var(--line);border-radius:10px;background:var(--raised);margin-bottom:10px;color:var(--text)}
.card:hover{border-color:var(--accent)}.t{font:600 1.08rem 'Source Serif 4',Georgia,serif;color:var(--strong)}.x{color:var(--muted);font-size:14px;margin:4px 0 6px}
.m{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12.5px;color:var(--muted)}.who{color:var(--accent-text)}.st{text-transform:capitalize}
.empty{color:var(--muted);border:1px dashed var(--line);border-radius:10px;padding:24px;text-align:center}</style></head><body><main>
<div class="top"><a class="home" href="${e(hub)}/">Caldera</a><a href="${e(hub)}/people">People</a></div>
<h1>Recently tended</h1>
<p class="lede">Notes planted or updated in public gardens on Caldera${notes.length ? ` - ${notes.length} notes from ${gardens} garden${gardens === 1 ? "" : "s"}` : ""}. A garden is a set of notes grown in the open: seedlings are rough, evergreens are worked through.</p>
${notes.length ? notes.map(n => `<a class="card" href="/@${e(n.handle)}/n/${e(n.slug)}.html"><div class="t">${e(n.title)}</div>${n.excerpt ? `<div class="x">${e(n.excerpt)}</div>` : ""}<div class="m"><span class="who">@${e(n.handle)}</span><span class="st">${icon[n.stage] || ""} ${e(n.stage)}</span><span>Tended ${day(n.updated)}</span><span>${Number(n.words).toLocaleString("en-US")} words</span></div></a>`).join("\n")
    : `<div class="empty">No public gardens yet. Plant a note: put it in your vault's Garden folder.</div>`}
</main></body></html>`;
}

/** /watch/@handle: the city alone in a small window, to leave in a corner of the screen and watch all day. This page is
 *  the hub's own (not user content), so it can open a Document Picture-in-Picture window that stays on top (Chrome, Edge)
 *  and move the sandboxed city frame into it. Elsewhere it is just a small window with the city filling it. */
const WATCH_CSP = "default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
function watchPage(name: string, src: string): string {
  const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const FRAME_CSS = "html,body{margin:0;height:100%;background:#010207;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(name)}'s city</title><meta name="robots" content="noindex"><style>${FRAME_CSS}
body{font:12px/1.4 ui-monospace,'IBM Plex Mono',Menlo,monospace;color:#BFF8FF}
#pin{position:fixed;top:6px;left:6px;z-index:5;padding:3px 10px;border-radius:999px;border:1px solid rgba(61,242,255,.5);background:rgba(2,6,12,.88);color:#BFF8FF;font:inherit;cursor:pointer;opacity:.0;transition:opacity .2s}
body:hover #pin,#pin:focus,body.hint #pin{opacity:1}
#tap{position:fixed;inset:0;z-index:4;background:transparent;border:0;cursor:pointer}
#away{display:none;position:fixed;inset:0;align-items:center;justify-content:center;flex-direction:column;gap:8px;text-align:center;padding:16px}
#away button{padding:4px 12px;border-radius:999px;border:1px solid rgba(61,242,255,.5);background:transparent;color:#BFF8FF;font:inherit;cursor:pointer}
body.floating #away{display:flex}body.floating #pin{display:none}</style></head><body>
<iframe id="c" src="${e(src)}" title="${e(name)}'s city"></iframe>
<button id="tap" type="button" hidden aria-label="Float the city on top"></button>
<button id="pin" type="button" hidden title="Float the city in a small window that stays on top of everything, with no address bar">&#128204; Click anywhere to keep on top</button>
<div id="away"><div>Your city is floating on top.</div><div style="opacity:.7">Minimize this window but keep it open: closing it closes the floating city too.</div><button id="back" type="button">Bring it back here</button></div>
<script>(function(){var d=window.documentPictureInPicture,f=document.getElementById('c'),pin=document.getElementById('pin'),pw=null;
if(!d)return;pin.hidden=false;
// Chrome needs one real click before it opens the floating window, so the first click anywhere floats it
var tap=document.getElementById('tap');tap.hidden=false;document.body.classList.add('hint');setTimeout(function(){document.body.classList.remove('hint')},6000);
tap.onclick=function(){tap.hidden=true;pin.textContent='\u{1F4CC} Keep on top';pin.onclick()};
pin.onclick=function(){d.requestWindow({width:420,height:260}).then(function(w){pw=w;var s=w.document.createElement('style');s.textContent=${JSON.stringify(FRAME_CSS)};w.document.head.appendChild(s);w.document.title=document.title;
  w.document.body.appendChild(f);document.body.classList.add('floating');
  w.addEventListener('pagehide',function(){document.body.insertBefore(f,document.body.firstChild);document.body.classList.remove('floating');pw=null})}).catch(function(){})};
document.getElementById('back').onclick=function(){if(pw)pw.close()}})();</script></body></html>`;
}

/** Sends on hold (Growth Reengage 12-07 ret-caldera-hold-read-routed-mails, rule 13 f: at most 2 live growth changes per
 *  product). Held until the 2026-12-14 read; take a name out of this list only on the retention owner's word. */
/** City pages built before plugin 85f6a45 call the 12-month counts "this year". Correct our own fixed phrases when the page is served; a member's own words stay. */
const YEAR_WORDS: [string, string][] = [
  ["<span>commits this year</span>", "<span>commits in the last 12 months</span>"], ["<span>notes edited this year</span>", "<span>notes edited in the last 12 months</span>"],
  ["taller means more commits this year, lit windows", "taller means more commits in the last 12 months, lit windows"], ["taller means more notes written this year, lit windows", "taller means more notes written in the last 12 months, lit windows"],
  ["<th>Commits this year</th>", "<th>Commits, last 12 months</th>"], ["<span>Commits this year</span><b>'+", "<span>Commits, last 12 months</span><b>'+"], ["[365,'this year'],[2000,'older']", "[365,'last 12 months'],[2000,'older']"],
];
export function twelveMonths(html: string): string { return html.includes("this year") ? YEAR_WORDS.reduce((h, [a, b]) => h.replaceAll(a, b), html) : html; }

const HOLD = new Set(["say-hi-reply-ping", "kudos-received-mail", "first-hello-mail", "friend-suggest"]);   // Caldera Lead 12-14: hello mail + friend suggestions ended (code and data kept). 2027-01-01: obsidian-reconnect-mail released (rule 13 f: one change per step; cal-ret-obsidian-reconnect-release-v1)
export const HELD = (name: string) => HOLD.has(name) && process.env.CALDERA_HOLD_OFF !== "1";   // tests of the held sends set CALDERA_HOLD_OFF=1
export function createHub(opts: HubOptions) {
  C.FLAGS.garden = !!opts.garden;   // paused unless this hub turns it on
  fs.mkdirSync(path.join(opts.dataDir, "profiles"), { recursive: true });
  const ext = opts.ext || loadExt(opts.privateDir ?? process.env.CALDERA_PRIVATE_DIR);
  const db = new DatabaseSync(path.join(opts.dataDir, "hub.sqlite"));
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS envelopes (hash TEXT PRIMARY KEY, type TEXT, sender TEXT, recipient TEXT, ts TEXT, json TEXT);
    CREATE INDEX IF NOT EXISTS env_to ON envelopes(recipient, ts);
    CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, handle TEXT UNIQUE, box_key TEXT, name TEXT, headline TEXT,
      manifest TEXT, updated TEXT, created TEXT);
    CREATE TABLE IF NOT EXISTS friends (a TEXT, b TEXT, ts TEXT, PRIMARY KEY (a, b));
    CREATE TABLE IF NOT EXISTS signup_via (profile_id TEXT PRIMARY KEY, via TEXT NOT NULL, ts TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sayhi (sender TEXT, recipient TEXT, ts INTEGER, replied INTEGER, PRIMARY KEY (sender, recipient));   -- say-hi starters (12-05): first sayhi send per pair, reply within 7 d
    CREATE TABLE IF NOT EXISTS a2hs (profile_id TEXT PRIMARY KEY, shown INTEGER, done TEXT, ts INTEGER);   -- add to home screen (12-04): done = dismiss | added; then never again
    CREATE TABLE IF NOT EXISTS member_sessions (profile_id TEXT PRIMARY KEY, last INTEGER NOT NULL, prev INTEGER);   -- follow strip (12-04): a session = a page view 30 min or more after the last; prev = the last view before this session
    CREATE TABLE IF NOT EXISTS home_visits (profile_id TEXT PRIMARY KEY, last INTEGER NOT NULL, prev INTEGER, dismissed INTEGER);
    CREATE TABLE IF NOT EXISTS profile3 (profile_id TEXT PRIMARY KEY, build TEXT, place TEXT, meet TEXT, skipped INTEGER NOT NULL DEFAULT 0, saved TEXT);
    CREATE TABLE IF NOT EXISTS orpheus_card (profile_id TEXT PRIMARY KEY, dismissed INTEGER NOT NULL DEFAULT 0, days INTEGER NOT NULL DEFAULT 0, last_day TEXT);
    CREATE TABLE IF NOT EXISTS gravity (sender TEXT, recipient TEXT, ts TEXT, reason TEXT, ask TEXT);
    CREATE TABLE IF NOT EXISTS asks (id TEXT PRIMARY KEY, author TEXT, title TEXT, detail TEXT, bounty INTEGER, tags TEXT,
      visibility TEXT, status TEXT, ts TEXT, awarded_to TEXT);
    CREATE TABLE IF NOT EXISTS offers (id TEXT PRIMARY KEY, author TEXT, title TEXT, detail TEXT, tags TEXT, ts TEXT);
    CREATE TABLE IF NOT EXISTS ledger (who TEXT, delta INTEGER, reason TEXT, ref TEXT, ts TEXT);
    CREATE TABLE IF NOT EXISTS challenges (id TEXT, nonce TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, id TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS moderation (handle TEXT PRIMARY KEY, id TEXT, action TEXT, reason TEXT, at TEXT);
    CREATE TABLE IF NOT EXISTS garden_notes (owner TEXT, handle TEXT, slug TEXT, title TEXT, stage TEXT, license TEXT, updated TEXT, excerpt TEXT,
      words INTEGER, sha256 TEXT, PRIMARY KEY (owner, slug));
    CREATE INDEX IF NOT EXISTS garden_recent ON garden_notes(updated);
    CREATE TABLE IF NOT EXISTS garden_links (owner TEXT, src_handle TEXT, src_slug TEXT, src_title TEXT, dst_handle TEXT, dst_slug TEXT);
    CREATE INDEX IF NOT EXISTS garden_dst ON garden_links(dst_handle, dst_slug);
    CREATE TABLE IF NOT EXISTS page_views (handle TEXT, path TEXT, ts TEXT, visitor TEXT);
    CREATE TABLE IF NOT EXISTS owner_private (owner TEXT PRIMARY KEY, blob TEXT, built TEXT, ts TEXT);
    CREATE INDEX IF NOT EXISTS views_by_handle ON page_views(handle, ts);
    CREATE TABLE IF NOT EXISTS traffic_sites (key TEXT PRIMARY KEY, owner TEXT, project TEXT, public INTEGER, secret TEXT, ts TEXT);
    CREATE TABLE IF NOT EXISTS traffic (key TEXT, ts TEXT, kind TEXT, visitor TEXT);
    CREATE INDEX IF NOT EXISTS traffic_by_key ON traffic(key, ts);
    CREATE TABLE IF NOT EXISTS client_versions (owner TEXT, kind TEXT, v TEXT, PRIMARY KEY (owner, kind));
    CREATE TABLE IF NOT EXISTS agent_keys (key TEXT PRIMARY KEY, owner TEXT UNIQUE, secret TEXT, repos TEXT, ts TEXT);
    CREATE TABLE IF NOT EXISTS owner_sessions (token_hash TEXT PRIMARY KEY, owner TEXT, created TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS signin_links (code_hash TEXT PRIMARY KEY, owner TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS pair_codes (poll_hash TEXT PRIMARY KEY, code_hash TEXT, owner TEXT, expires INTEGER, approved INTEGER);
    CREATE TABLE IF NOT EXISTS owner_links (code_hash TEXT PRIMARY KEY, owner TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS agents (owner TEXT, id TEXT, label TEXT, machine TEXT, repo TEXT, state TEXT, task TEXT, did TEXT, tokens INTEGER, ts TEXT, PRIMARY KEY (owner, id));
    CREATE TABLE IF NOT EXISTS referrals (invitee TEXT PRIMARY KEY, inviter TEXT, ts TEXT, via TEXT);
    CREATE INDEX IF NOT EXISTS referrals_by_inviter ON referrals(inviter);
    CREATE TABLE IF NOT EXISTS kudos (sender TEXT, recipient TEXT, kind TEXT, ts TEXT, day TEXT, page TEXT, PRIMARY KEY (sender, recipient, day));
    CREATE TABLE IF NOT EXISTS friend_intents (owner TEXT, target TEXT, kind TEXT, request TEXT, ts TEXT, PRIMARY KEY (owner, target));
    CREATE INDEX IF NOT EXISTS kudos_to ON kudos(recipient, ts);
    CREATE TABLE IF NOT EXISTS repo_tombstones (a TEXT, b TEXT, ts TEXT, PRIMARY KEY (a, b));
    CREATE TABLE IF NOT EXISTS gh_circle (member TEXT, login TEXT, relation TEXT, repo TEXT, seen TEXT, PRIMARY KEY (member, login, relation, repo));
    CREATE INDEX IF NOT EXISTS gh_circle_login ON gh_circle(login);
    CREATE TABLE IF NOT EXISTS friend_meta (k TEXT PRIMARY KEY, v TEXT);
    CREATE TABLE IF NOT EXISTS seen_envelopes (hash TEXT PRIMARY KEY, ts INTEGER);
    CREATE TABLE IF NOT EXISTS erased_profiles (hash TEXT PRIMARY KEY, ts INTEGER);
    CREATE INDEX IF NOT EXISTS friends_b ON friends(b);
    CREATE INDEX IF NOT EXISTS gravity_to ON gravity(recipient, ts);
    CREATE INDEX IF NOT EXISTS gravity_from ON gravity(sender, recipient);
    CREATE INDEX IF NOT EXISTS ledger_who ON ledger(who, ts);
    CREATE INDEX IF NOT EXISTS env_from ON envelopes(sender, type);
  `);
  // how two people became friends: request (accepted), invite (accepted request from an invitee), founder (the welcome
  // friendship every new profile gets), repo (both work on the same public GitHub repo; why = owner/repo)
  try { db.exec("ALTER TABLE traffic ADD COLUMN host TEXT"); } catch { /* already there */ }
  try { db.exec("ALTER TABLE profile3 ADD COLUMN city_optin INTEGER NOT NULL DEFAULT 0"); } catch { /* already there */ }   // "Show me on my city's page" (citypage.ts), default off
  try { db.exec("ALTER TABLE profile3 ADD COLUMN ask TEXT"); } catch { /* already there */ }   // "Ask me about" tags (citypage.ts askParse), JSON array, up to 5
  try { db.exec("ALTER TABLE agents ADD COLUMN d TEXT"); } catch { /* already there */ }   // the agent's district, resolved when it reports   // which of the district's sites was visited
  for (const col of ["kind TEXT DEFAULT 'request'", "why TEXT"]) { try { db.exec(`ALTER TABLE friends ADD COLUMN ${col}`); } catch { /* already there */ } }
  if (!db.prepare("SELECT 1 FROM friend_meta WHERE k='kinds_v1'").get()) {   // one-time backfill of kinds for rows made before they existed
    const fh = opts.founder ? (db.prepare("SELECT id FROM profiles WHERE handle=?").get(opts.founder.toLowerCase()) as any)?.id : null;
    const accepted = (a: string, b: string) => !!db.prepare("SELECT 1 FROM envelopes WHERE type='friend.accept' AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) LIMIT 1").get(a, b, b, a);
    const invited = (a: string, b: string) => !!db.prepare("SELECT 1 FROM referrals WHERE (invitee=? AND inviter=?) OR (invitee=? AND inviter=?)").get(a, b, b, a);
    const set = db.prepare("UPDATE friends SET kind=? WHERE a=? AND b=?");
    for (const r of db.prepare("SELECT a, b FROM friends").all() as any[]) {
      const kind = accepted(r.a, r.b) ? (invited(r.a, r.b) ? "invite" : "request") : fh && (r.a === fh || r.b === fh) ? "founder" : "request";
      set.run(kind, r.a, r.b);
    }
    db.prepare("INSERT OR REPLACE INTO friend_meta VALUES ('kinds_v1', ?)").run(new Date().toISOString());
  }
  // Page views for the owner's private "Since you last looked": no IPs or user agents are stored, only a salted hash
  // that rotates daily (counts unique visitors per day, cannot be reversed or joined across days).
  const VIEW_SALT = crypto.randomBytes(16).toString("hex");
  // Private owner layer at rest: AES-256-GCM with a key file that never leaves this server.
  const keyFile = path.join(opts.dataDir, "private.key");
  if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32), { mode: 0o600 });
  const PRIV_KEY = fs.readFileSync(keyFile);
  const seal = (s: string) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", PRIV_KEY, iv);
    const ct = Buffer.concat([c.update(s, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64"); };
  const unseal = (b: string) => { const buf = Buffer.from(b, "base64"), d = crypto.createDecipheriv("aes-256-gcm", PRIV_KEY, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28)); return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"); };
  const owners = opts.tailnetOwners || {};
  const privateFor = (handle: string) => opts.privateUrl && Object.values(owners).includes(handle) ? `${opts.privateUrl.replace(/\/$/, "")}/@${handle}/` : undefined;
  const q = (sql: string) => db.prepare(sql);
  // how each member's private repos show on their public city (privatemode.ts); enforced on every public page and feed below
  const PM = privateModes(q as any, undefined, (opts as any).privateModeSince, (opts as any).privateNamedSince);
  const alerts = alertsStore(q, crypto.createHash("sha256").update(PRIV_KEY).update("alerts").digest());
  const now = () => new Date().toISOString();

  // ---------------------------------------------------------------- helpers
  const profile = (id: string) => q("SELECT * FROM profiles WHERE id=?").get(id) as any;
  const byHandle = (h: string) => q("SELECT * FROM profiles WHERE handle=?").get(h) as any;
  const VISITS = new Map<string, { at: number; v: any }>();   // /v1/visits cache
  // who is looking at a profile right now (visitor helicopters): in memory only, the same daily-salted visitor hash as
  // page_views, seen on a page view or the city's 20 s heartbeat, counted for 90 s. Owner and bots are never recorded.
  const VIEWING = new Map<string, Map<string, number>>(), VIEW_MS = 90_000;
  const seeViewer = (h: string, v: string) => { let m = VIEWING.get(h); if (!m) { if (VIEWING.size > 5000) VIEWING.clear(); m = new Map(); VIEWING.set(h, m); }
    if (m.size >= 300 && !m.has(v)) return; m.set(v, Date.now()); };
  const viewersOf = (h: string) => { const m = VIEWING.get(h), out: string[] = []; if (!m) return out; const t = Date.now() - VIEW_MS;
    for (const [v, at] of m) { if (at < t) m.delete(v); else out.push(v); } if (!m.size) VIEWING.delete(h); return out; };
  // operator moderation (Terms s.3): hidden = taken down, owner cannot republish; blocked = handle can never be claimed
  const modOf = (handle: string | null, id?: string) => q("SELECT * FROM moderation WHERE handle=? OR (id IS NOT NULL AND id=?)").get(handle || "", id || "") as any;
  const body = (pr: any) => { try { return JSON.parse(pr.manifest).body || {}; } catch { return {}; } };
  const listed = (pr: any) => body(pr).listed !== false && !modOf(pr.handle, pr.id);
  /** designer / business from the typed sign-up (email_accounts.content kind); "" = developer (GitHub, Obsidian, plain email) */
  const memberKind = (id: string): string => { try { const r = q("SELECT json_extract(content, '$.kind') k FROM email_accounts WHERE profile_id=?").get(id) as any; return /^(designer|business)$/.test(String(r?.k || "")) ? r.k : ""; } catch { return ""; } };
  // living portraits (livegen.ts): each member's photo as a short motion loop, remade only when the photo changes
  const LIVE = liveGen({ db, dataDir: opts.dataDir, isModerated: (h: string) => !!modOf(h) });
  const livePhoto = (pr: any) => {
    if (!pr?.handle) return;
    const rel = String(body(pr).photos?.avatar || "").replace(/^\.?\//, ""), dir = path.join(opts.dataDir, "profiles", pr.handle), f = rel ? path.join(dir, path.normalize(rel)) : "";
    try { LIVE.check(pr.handle, rel || null, f && f.startsWith(dir + path.sep) ? f : null, pr.created); } catch (e: any) { console.error("[live] check", pr.handle, e?.message); }
  };
  const liveSweep = () => {   // LIVE_FIRST profiles (default @mike) first, so a daily cap never crowds them out
    const first = (process.env.LIVE_FIRST || "mike").split(",").map(x => x.trim()).filter(Boolean);
    const all = q("SELECT * FROM profiles").all() as any[];
    for (const pr of [...all.filter(p => first.includes(p.handle)), ...all.filter(p => !first.includes(p.handle))]) livePhoto(pr);
  };
  if (process.env.FAL_KEY) { setTimeout(liveSweep, 20_000).unref?.(); setInterval(liveSweep, 15 * 60_000).unref?.(); }   // GitHub/email-built pages included
  const withLive = (html: string) => { const sc = liveClient(LIVE.map()); return sc && !html.includes("window.__calLive") ? (/<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, sc + "</body>") : html + sc) : html; };
  const areFriends = (a: string, b: string) => !!q("SELECT 1 FROM friends WHERE a=? AND b=?").get(a, b);
  /** Following: a signed friend request (from Obsidian, or signed by the hub for GitHub sign-ups) or a follow tapped on the
   *  web by an Obsidian member that their plugin hasn't signed yet. Two people who follow each other are friends. */
  const follows = (a: string, b: string) => !!(q("SELECT 1 FROM envelopes WHERE type='friend.request' AND sender=? AND recipient=? LIMIT 1").get(a, b) || q("SELECT 1 FROM friend_intents WHERE owner=? AND target=? AND kind='add'").get(a, b));
  const FOLLOW_EDGES = `SELECT sender a, recipient b FROM envelopes WHERE type='friend.request' UNION SELECT owner a, target b FROM friend_intents WHERE kind='add'`;
  function followCounts(id: string) {
    const live = `AND x IN (SELECT id FROM profiles) AND x NOT IN (SELECT id FROM moderation WHERE id IS NOT NULL) AND x NOT IN (SELECT b FROM friends WHERE a=?)`;
    const n = (sql: string) => (q(sql).get(id, id) as any).n as number;
    return { friends: (q("SELECT COUNT(*) n FROM friends WHERE a=? AND b IN (SELECT id FROM profiles)").get(id) as any).n as number,
      followers: n(`SELECT COUNT(DISTINCT x) n FROM (SELECT a x, b FROM (${FOLLOW_EDGES})) WHERE b=? ${live}`),
      following: n(`SELECT COUNT(DISTINCT x) n FROM (SELECT b x, a FROM (${FOLLOW_EDGES})) WHERE a=? ${live}`) };
  }
  /** Make two people friends (both directions). A real request or invite upgrades an existing welcome/repo link; a welcome
   *  or repo link never downgrades a real one. */
  function befriend(a: string, b: string, kind: "request" | "invite" | "intro" | "founder" | "repo" | "github", ts: string, why: string | null = null) {
    // what an incoming kind may replace: a real request or invite replaces any automatic link, a shared repo replaces a
    // follow or a welcome, a GitHub follow replaces a welcome
    const over = kind === "request" || kind === "invite" || kind === "intro" ? "('founder','repo','github')" : kind === "repo" ? "('founder','github')" : kind === "github" ? "('founder')" : "('')";
    for (const [x, y] of [[a, b], [b, a]]) q(`INSERT INTO friends (a, b, ts, kind, why) VALUES (?,?,?,?,?) ON CONFLICT(a, b) DO UPDATE SET
      why=CASE WHEN COALESCE(friends.kind,'request') IN ${over} THEN excluded.why ELSE friends.why END,
      kind=CASE WHEN COALESCE(friends.kind,'request') IN ${over} THEN excluded.kind ELSE friends.kind END`).run(x, y, ts, kind, why);
  }
  const balance = (id: string) => (q("SELECT COALESCE(SUM(delta),0) AS s FROM ledger WHERE who=?").get(id) as any).s as number;

  // ---------------------------------------------------------------- growth: referrals, open requests, suggestions
  const INVITE_REWARD = 25;
  const invitedCount = (id: string) => (q("SELECT COUNT(*) n FROM referrals WHERE inviter=?").get(id) as any).n as number;
  /** Someone joined from an invite link: remember who brought them (once), and thank the inviter with help credits. */
  function recordReferral(invitee: string, inviterHandle: unknown, via: string): string | null {
    const h = String(inviterHandle || "").toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(h)) return null;
    const inv = byHandle(h); if (!inv || inv.id === invitee || modOf(inv.handle, inv.id)) return null;
    if (q("SELECT 1 FROM referrals WHERE invitee=?").get(invitee)) return null;
    q("INSERT INTO referrals VALUES (?,?,?,?)").run(invitee, inv.id, now(), via.slice(0, 20));
    REFS.referred(invitee);
    const who = profile(invitee)?.handle;
    q("INSERT INTO ledger VALUES (?,?,?,?,?)").run(inv.id, INVITE_REWARD, `invited ${who ? "@" + who : "a friend"}`, invitee, now());
    // invited_signup (daily feature caldera-share-city-card): one row per new member, detail = the way in
    try { q("INSERT OR IGNORE INTO funnel_events VALUES (?,?,?,?,?)").run(funnelDay(), "ref:" + invitee.slice(-12), "invited_signup", via.slice(0, 20), now()); } catch { /* counting never breaks a sign-up */ }
    return inv.id as string;
  }
  /** Open friend requests both ways (one row per person, newest wins), skipping people who are already friends. */
  function openRequests(id: string) {
    const open = (rows: any[], other: (e: C.Envelope) => string) => {
      const by = new Map<string, any>();
      for (const r of rows) { const e = JSON.parse(r.json) as C.Envelope<any>, o = other(e); if (areFriends(id, o)) continue;
        const pr = profile(o) as any; by.set(o, { request: r.hash, id: o, handle: pr?.handle || null, name: pr?.name || null, note: String(e.body?.note || "").slice(0, 200), ts: e.ts }); }
      return [...by.values()].reverse();
    };
    const inc = q("SELECT hash, json FROM envelopes WHERE type='friend.request' AND recipient=? ORDER BY ts").all(id) as any[];
    const out = q("SELECT hash, json FROM envelopes WHERE type='friend.request' AND sender=? ORDER BY ts").all(id) as any[];
    return { incoming: open(inc, e => e.from), outgoing: open(out, e => e.body.to) };
  }
  const STOP = new Set("the and for with that this from your you are was have has into about what when where who how all can will just more than then them they their our out not but get got use using also over under each make made like into onto very much many some any its it's i'm on in of to a an at by as is be or my me we us on github vault notes obsidian building builder".split(" "));
  const words = (s: unknown) => new Set(String(s || "").toLowerCase().split(/[^a-z0-9+#.]+/).map(w => w.replace(/^\.+|\.+$/g, "")).filter(w => w.length > 2 && !STOP.has(w)));
  /** the 3 home answers (homeprofile3.ts): kept apart from the manifest, which the plugin rewrites */
  const p3Of = (id: string): { build: string[]; place: string; meet: string[]; skipped: boolean; saved: string | null } | null => {
    try { const r = q("SELECT * FROM profile3 WHERE profile_id=?").get(id) as any; if (!r) return null;
      return { build: JSON.parse(r.build || "[]"), place: String(r.place || ""), meet: JSON.parse(r.meet || "[]"), skipped: !!r.skipped, saved: r.saved || null }; } catch { return null; } };
  const interests = (pr: any) => { const b = body(pr);
    return { topics: new Set<string>([...(p3Of(pr.id)?.build || []), ...(b.topics || []).map((t: any) => String(Array.isArray(t) ? t[0] : t).toLowerCase()), ...(b.languages || []).map((l: any) => String(l).toLowerCase())]),
      words: words(`${pr.headline || ""} ${b.summary || ""}`), groups: new Set<string>((b.groups || []).map((g: any) => String(g))) }; };
  /** People worth meeting: shared topics, languages and groups first, then shared words in the headline, with a nudge for
   *  people who just joined (they have nobody yet) and people active this week. Never friends or pending requests. */
  /** "Since you were here" (daily feature caldera-since-last-visit, homesince.ts): what changed for a member since the home view
   *  before this one. A visit = a home view 30 min or more after the last; the first ever visit has nothing to show. */
  function homeVisit(id: string, t = Date.now()): number | null {
    const r = q("SELECT last, prev FROM home_visits WHERE profile_id=?").get(id) as any;
    if (!r) { q("INSERT INTO home_visits (profile_id, last, prev) VALUES (?,?,NULL)").run(id, t); return null; }
    if (t - r.last >= 30 * 60_000) { q("UPDATE home_visits SET prev=last, last=? WHERE profile_id=?").run(t, id); return r.last; }
    q("UPDATE home_visits SET last=? WHERE profile_id=?").run(t, id); return r.prev ?? null;
  }
  /** A member session (order caldera-follow-button, 12-04): a signed-in page view 30 min or more after the one before.
   *  Returns the last view before this session (null on the very first); a new session of a returning member logs session_return. */
  function memberSession(req: http.IncomingMessage, id: string, t = Date.now()): number | null {
    const r = q("SELECT last, prev FROM member_sessions WHERE profile_id=?").get(id) as any;
    if (!r) { q("INSERT INTO member_sessions (profile_id, last, prev) VALUES (?,?,NULL)").run(id, t); return null; }
    if (t - r.last >= 30 * 60_000) { q("UPDATE member_sessions SET prev=last, last=? WHERE profile_id=?").run(t, id); FUNNEL.track(req, "session_return", ""); return r.last; }
    q("UPDATE member_sessions SET last=? WHERE profile_id=?").run(t, id); return r.prev ?? null;
  }
  /** "From people you follow" on /world: what the people this member follows added since the last visit (public city growth and
   *  feed posts only; listed members only), most recent first. */
  function followedSince(id: string, since: number): FollowRow[] {
    const ids = (q(`SELECT DISTINCT b x FROM (${FOLLOW_EDGES}) WHERE a=? UNION SELECT b x FROM friends WHERE a=?`).all(id, id) as any[]).map(r => r.x).filter(x => x && x !== id).slice(0, 500);
    const iso = new Date(since).toISOString(), rows: FollowRow[] = [];
    for (const pid of ids) {
      const p = profile(pid); if (!p?.handle || !listed(p)) continue;
      const city: Record<string, number> = {}; let last = 0;
      for (const r of q("SELECT kind, COUNT(*) n, MAX(ts) t FROM growth_events WHERE profile=? AND ts>? AND kind IN ('commit','pr','release') AND (void IS NULL OR void='') GROUP BY kind").all(pid, since) as any[]) { city[r.kind] = r.n; last = Math.max(last, r.t || 0); }
      const ps = q("SELECT fields, ts FROM posts WHERE author=? AND ts>? AND status IN ('open','closed') ORDER BY ts DESC LIMIT 20").all(pid, iso) as any[];
      let post = "";
      if (ps.length) { last = Math.max(last, Date.parse(ps[0].ts) || 0); try { post = sentence(JSON.parse(ps[0].fields || "{}")).map(x => x[0]).join("").trim(); } catch { post = ""; } }
      if (!Object.keys(city).length && !ps.length) continue;
      const b = body(p);
      rows.push({ handle: p.handle, name: p.name || "", avatar: b.photos?.avatar ? `/@${p.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null, city, posts: ps.length, post, last });
    }
    return rows.sort((x, y) => y.last - x.last);
  }
  function sinceFor(id: string, since: number): SinceData {
    const iso = new Date(since).toISOString(), me = profile(id), seen = new Set<string>(), followers: SincePerson[] = [];
    const person = (pid: string): SincePerson | null => { const p = profile(pid); if (!p?.handle || !listed(p)) return null; const b = body(p); return { handle: p.handle, name: p.name || "", avatar: b.photos?.avatar ? `/@${p.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null }; };
    for (const r of q("SELECT owner who, ts FROM friend_intents WHERE target=? AND ts>? UNION ALL SELECT b who, ts FROM friends WHERE a=? AND ts>? ORDER BY ts DESC").all(id, iso, id, iso) as any[]) {
      if (seen.has(r.who) || r.who === id) continue; seen.add(r.who); const x = person(r.who); if (x) followers.push({ ...x, mutual: areFriends(id, r.who) });
    }
    const members: SincePerson[] = [];
    if (me) for (const p of q("SELECT * FROM profiles WHERE handle IS NOT NULL AND created>? AND id<>? ORDER BY created DESC LIMIT 60").all(iso, id) as any[]) {
      if (!listed(p) || seen.has(p.id)) continue; let both: { t: string }[] = []; try { both = B.shared(me, p); } catch { /* tags not ready */ }
      if (!both.length) continue; const x = person(p.id); if (x) members.push({ ...x, tags: both.slice(0, 3).map(t => t.t) });
    }
    const city: Record<string, number> = {};
    for (const r of q("SELECT kind, COUNT(*) n FROM growth_events WHERE profile=? AND ts>? AND (void IS NULL OR void='') GROUP BY kind").all(id, since) as any[]) city[r.kind] = r.n;
    return { since, followers, members, city };
  }
  /** /join people preview: listed members (cached 1 h) and the inviter's friends */
  let jpCache: { at: number; all: JpPerson[] } | null = null;
  function jpPerson(p: any, friendOf = false): JpPerson | null {
    if (!p?.handle || !listed(p) || modOf(p.handle, p.id)) return null; const b = body(p);
    const k = memberKind(p.id) || "developer", kind = (k === "designer" || k === "business" ? k : "developer") as JpPerson["kind"];
    let tags: string[] = []; try { tags = [...interests(p).topics].slice(0, 2); } catch { /* none */ }
    return { handle: p.handle, name: String(p.name || "").trim(), headline: String(p.headline || "").trim(), kind, avatar: b.photos?.avatar ? `/@${p.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null, tags, week: weekScore(p.manifest) || 0, updated: String(p.updated || p.created || ""), friendOf };
  }
  /** City pages (citypage.ts): members who ticked "Show me on my city's page", with a public, searchable page. Read on each request, so an untick drops at once. */
  /** "Show me on my city's page" (citypage.ts), for both Settings pages (GitHub/Obsidian and email/Google members) */
  const CITY_PREF = { get: (o: string) => { const r = q("SELECT place, city_optin, ask FROM profile3 WHERE profile_id=?").get(o) as any; let ask: string[] = []; try { ask = JSON.parse(r?.ask || "[]"); } catch { /* none */ } return { place: String(r?.place || ""), on: !!r?.city_optin, ask }; },
    set: (o: string, place: string, on: boolean, req?: any, ask?: string | null) => { const pl = String(place || "").trim().replace(/\s+/g, " ").slice(0, 60), yes = on && !!pl;
      let tags: string[] | null = null, askErr = "";
      if (ask !== undefined && ask !== null) { const a = askParse(ask); if ("ok" in a) tags = a.ok; else askErr = a.error; }
      const before = CITY_PREF.get(o).ask.map(t => t.toLowerCase());
      q("INSERT INTO profile3 (profile_id, place, city_optin, skipped) VALUES (?,?,?,1) ON CONFLICT(profile_id) DO UPDATE SET place=excluded.place, city_optin=excluded.city_optin").run(o, pl, yes ? 1 : 0);
      if (tags) { q("UPDATE profile3 SET ask=? WHERE profile_id=?").run(JSON.stringify(tags), o);
        const added = tags.filter(t => !before.includes(t.toLowerCase())).length;   // fe_cal_tag_add: one per save that adds tags, detail = tags added:total
        if (added) { if (req) FUNNEL.track(req, "fe_cal_tag_add", `${added}:${tags.length}`); else upCount(o, "fe_cal_tag_add", `${added}:${tags.length}`); } }
      if (yes && req) FUNNEL.track(req, "city_optin_saved", "settings:" + cySlug(pl));
      const m = yes ? "Saved. You're on your city's page once 3 or more members there tick the box." : on && !pl ? "Add a place to be listed on a city page." : "Saved. You're not on a city page.";
      return askErr ? `${m} Your topics were not changed: ${askErr}` : m; } };
  function cyMembers(): CyMember[] {
    const rows = q("SELECT p3.profile_id, p3.place, p3.build, p3.ask AS ask3, pr.* FROM profile3 p3 JOIN profiles pr ON pr.id=p3.profile_id WHERE p3.city_optin=1 AND p3.place<>''").all() as any[];
    const out: CyMember[] = [];
    for (const r of rows) { try { if (!searchable(r) || modOf(r.handle, r.id)) continue; const j = jpPerson(r); if (!j) continue;
      let build: string[] = [], ask: string[] = []; try { build = JSON.parse(r.build || "[]"); } catch { /* none */ } try { ask = JSON.parse(r.ask3 || "[]"); } catch { /* none */ }
      out.push({ id: r.id, handle: j.handle, name: j.name, headline: j.headline, place: String(r.place), build, kind: j.kind, avatar: j.avatar, updated: j.updated, ask }); } catch { /* skip */ } }
    return out.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")));
  }
  function joinPreviewPool(from: string): { all: JpPerson[]; inviterFriends: JpPerson[] } {
    if (!jpCache || Date.now() - jpCache.at > 3600_000) jpCache = { at: Date.now(), all: (q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]).map(p => jpPerson(p)).filter(Boolean) as JpPerson[] };
    const inv = from ? byHandle(from) : null;
    const inviterFriends = inv ? (q("SELECT b FROM friends WHERE a=?").all(inv.id) as any[]).map(r => jpPerson(profile(r.b), true)).filter(Boolean) as JpPerson[] : [];
    return { all: jpCache.all.filter(p => p.handle !== inv?.handle), inviterFriends };
  }
  function suggestFor(id: string, n = 3) {
    const me = profile(id); if (!me) return [];
    const skip = new Set<string>([id, ...(q("SELECT b FROM friends WHERE a=?").all(id) as any[]).map(r => r.b)]);
    const rq = openRequests(id); for (const r of [...rq.incoming, ...rq.outgoing]) skip.add(r.id);
    for (const r of q("SELECT target FROM friend_intents WHERE owner=?").all(id) as any[]) skip.add(r.target);   // follows waiting to be signed
    const mine = interests(me), wk = Date.now() - 7 * DAY, myP3 = p3Of(id);
    const arr = (x: { topics: Set<string>; groups: Set<string>; words: Set<string> }) => ({ topics: [...x.topics], groups: [...x.groups], words: [...x.words] }), meI = arr(mine);
    return (q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]).filter(p => !skip.has(p.id) && listed(p)).map(p => {
      let both: { t: string; w: number }[] = []; try { both = B.shared(me, p); } catch { /* tags not ready */ }
      let { score, why } = ext.suggestScore(meI, { id: p.id, handle: p.handle, isNew: Date.parse(p.created) > wk, week: weekScore(p.manifest), gravity: gravityOf(p.id), interests: arr(interests(p)), building: both });
      const b = body(p), avatar = b.photos?.avatar ? `/@${p.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null;
      const theirs = p3Of(p.id), kind = memberKind(p.id) || "developer";   // the 3 home answers: same place, a wanted kind
      if (myP3?.place && theirs?.place && myP3.place.toLowerCase() === theirs.place.toLowerCase()) { score += 4; why = `Also based in ${theirs.place}`; }
      if (myP3?.meet.includes(kind)) score += 2;
      const pi = interests(p), place = myP3?.place && theirs?.place && myP3.place.toLowerCase() === theirs.place.toLowerCase() ? String(theirs.place) : "";   // say-hi starters: public fields both share
      const topic = [...pi.topics].find(t => mine.topics.has(t)) || "", group = [...pi.groups].find(g => mine.groups.has(g)) || "";
      return { id: p.id, handle: p.handle, name: p.name, headline: p.headline, avatar, why, score, tags: both.slice(0, 3).map(t => t.t), kind: memberKind(p.id) || "developer", place, topic, group };
    }).sort((a, b) => b.score - a.score).slice(0, n);
  }

  /** Why two members might know each other, in a few words (for friend requests in the daily email). */
  function whyPair(a: string, b: string): string {
    const pa = profile(a), pb = profile(b); if (!pa || !pb) return "";
    const ia = interests(pa), ib = interests(pb), grp = [...ib.groups].filter(g => ia.groups.has(g)), shared = [...ib.topics].filter(t => ia.topics.has(t));
    const nice = (t: string) => t.length <= 3 ? t.toUpperCase() : t;
    return grp.length ? `also in ${grp[0]}` : shared.length ? `also into ${shared.slice(0, 2).map(nice).join(", ")}` : "";
  }

  function storeEnvelope(e: C.Envelope, recipient: string | null) {
    const hash = C.envelopeHash(e);
    q("INSERT OR IGNORE INTO envelopes VALUES (?,?,?,?,?,?)").run(hash, e.type, e.from, recipient, e.ts, JSON.stringify(e));
    return hash;
  }

  function settleExpiredAsks() {
    const cutoff = new Date(Date.now() - 30 * DAY).toISOString();
    for (const a of q("SELECT * FROM asks WHERE status='open' AND ts < ?").all(cutoff) as any[]) {
      q("UPDATE asks SET status='expired' WHERE id=?").run(a.id);
      if (a.bounty > 0) q("INSERT INTO ledger VALUES (?,?,?,?,?)").run(a.author, a.bounty, "bounty returned", a.id, now());
    }
  }

  function gravityOf(id: string, depth = 0): number {
    const rows = q("SELECT sender, ts FROM gravity WHERE recipient=?").all(id) as any[];
    return C.gravityScore(rows.map(r => ({ ts: r.ts, giverWeight: depth < 1 ? C.giverWeight(gravityOf(r.sender, depth + 1)) : 1 })));
  }

  // ---------------------------------------------------------------- envelope rules
  function accept(e: C.Envelope): { status: number; body: any } {
    if (!C.verify(e)) return { status: 400, body: { error: "bad signature" } };
    const age = Date.now() - Date.parse(e.ts);
    if (!(age > -5 * 60_000 && age < 30 * DAY)) return { status: 400, body: { error: "stale or future timestamp" } };
    const b = e.body || {};
    // An envelope is applied once. Only the signed fields count: an added key does not make a new envelope.
    // Manifests have their own order rule below.
    const seen = e.type === "profile.manifest" ? "" : crypto.createHash("sha256").update(C.canonical({ v: e.v, type: e.type, from: e.from, ts: e.ts, body: e.body })).digest("hex");
    if (seen && q("SELECT 1 FROM seen_envelopes WHERE hash=?").get(seen)) return { status: 200, body: { ok: true, duplicate: true } };
    const r = apply(e, b);
    if (seen && r.status === 200) {
      q("INSERT OR IGNORE INTO seen_envelopes VALUES (?,?)").run(seen, Date.now());
      if (Math.random() < 0.01) q("DELETE FROM seen_envelopes WHERE ts < ?").run(Date.now() - 31 * DAY);
    }
    return r;
  }
  /** A deleted profile leaves only this hash and the time, never its id. */
  const idHash = (id: string) => crypto.createHash("sha256").update(id).digest("hex");
  /** When the manifest we hold for a profile was signed (NaN: no profile, or not readable). */
  const manifestTs = (pr: any): number => { try { return Date.parse(String(JSON.parse(pr.manifest).ts)); } catch { return NaN; } };
  function apply(e: C.Envelope, b: any): { status: number; body: any } {
    switch (e.type) {
      case "profile.manifest": {
        const handle = String(b.handle || "").toLowerCase();
        if (handle && !/^[a-z0-9][a-z0-9-]{1,30}$/.test(handle)) return { status: 400, body: { error: "bad handle" } };
        if (RESERVED.has(handle)) return { status: 400, body: { error: "that handle is reserved" } };
        if (modOf(handle, e.from)) return { status: 403, body: { error: "this profile or handle is not available" } };
        const al = handle ? aliasOf(handle) : undefined;   // merged away: kept for the person it now points at
        if (al && al.id !== e.from) return { status: 403, body: { error: "this profile or handle is not available" } };
        const owner = handle ? byHandle(handle) : null;
        if (owner && owner.id !== e.from) return { status: 409, body: { error: "handle taken" } };
        const existing = profile(e.from);
        // manifests only move forward: not older than the one we hold, and not from before the owner deleted the profile
        if (existing) { if (Date.parse(e.ts) < manifestTs(existing)) return { status: 409, body: { error: "a newer version of this profile is already published" } }; }
        else { const gone = q("SELECT ts FROM erased_profiles WHERE hash=?").get(idHash(e.from)) as any;
          if (gone && Date.parse(e.ts) <= gone.ts) return { status: 409, body: { error: "this profile was deleted; publish again to make a new one" } }; }
        if (!existing) q("INSERT INTO ledger VALUES (?,?,?,?,?)").run(e.from, C.STARTING_CREDITS, "welcome", "", now());
        // never call someone "Untitled": a blank or placeholder name keeps the name we already had, else their handle
        const realName = (v: unknown) => { const x = String(v ?? "").trim(); return x && !/^untitled$/i.test(x) ? x : ""; };
        const nameNow = realName(b.name) || realName(existing?.name) || handle;
        q(`INSERT INTO profiles (id, handle, box_key, name, headline, manifest, updated, created) VALUES (?,?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET handle=excluded.handle, box_key=excluded.box_key, name=excluded.name,
           headline=excluded.headline, manifest=excluded.manifest, updated=excluded.updated`)
          .run(e.from, handle || null, b.boxKey || "", nameNow, b.headline || "", JSON.stringify(e), e.ts, existing?.created || now());
        storeEnvelope(e, null);
        if (al) q("DELETE FROM handle_aliases WHERE handle=?").run(handle);   // they took their old handle back
        if (C.gardenEnabled()) indexGarden(e.from, handle, b.garden);   // paused: the garden index is left exactly as it was
        if (!existing && b.invitedBy) recordReferral(e.from, b.invitedBy, "obsidian");
        { // a new member, or one whose page just gained a GitHub link: connect their GitHub circle on Caldera
          const ghIn = (m: any) => { try { return JSON.stringify(m?.links || []).match(/github\.com\/[A-Za-z0-9-]+/gi)?.map(x => x.toLowerCase()).sort().join() || ""; } catch { return ""; } };
          const before = existing ? ghIn(JSON.parse(existing.manifest).body) : "";
          if (!existing || ghIn(b) !== before) setTimeout(() => { try { circleHooks.joined?.(e.from); } catch (err: any) { console.error("circle join", err?.message); } }, 0);
        }
        if (!existing && opts.founder) {   // the founder is everyone's first friend; it can be removed like any other
          const f = byHandle(opts.founder.toLowerCase());
          if (f && f.id !== e.from) befriend(f.id, e.from, "founder", now());
        }
        if (!existing && !q("SELECT 1 FROM email_accounts WHERE profile_id=?").get(e.from) && !q("SELECT 1 FROM gh_accounts WHERE profile_id=?").get(e.from)) FLOWS.obsidian(e.from);   // a vault made this page
        if (!existing) emit({ type: "signup", handle, name: nameNow, kind: EMP?.kindOf(e.from) || "developer", total: (q("SELECT COUNT(*) c FROM profiles WHERE " + counted("id")).get() as any).c });
        return { status: 200, body: { ok: true, id: e.from, handle } };
      }
      case "profile.delete": {
        // Owner-signed erasure: profile, page files, friendships, asks, offers, gravity, ledger and stored envelopes.
        const gone = profile(e.from);
        erase(e.from);
        if (gone) emit({ type: "delete", handle: gone.handle, name: gone.name, total: (q("SELECT COUNT(*) c FROM profiles WHERE " + counted("id")).get() as any).c });
        return { status: 200, body: { ok: true, deleted: e.from } };
      }
      case "friend.request": {
        if (!b.to || b.to === e.from) return { status: 400, body: { error: "bad recipient" } };
        const hash = storeEnvelope(e, b.to);
        q("DELETE FROM friend_intents WHERE owner=? AND target=?").run(e.from, b.to);   // a request queued on the web just went out
        // following someone who already follows you: you're friends
        if (!areFriends(e.from, b.to) && follows(b.to, e.from)) {
          const inv = !!q("SELECT 1 FROM referrals WHERE (invitee=? AND inviter=?) OR (invitee=? AND inviter=?)").get(e.from, b.to, b.to, e.from);
          befriend(e.from, b.to, inv ? "invite" : "request", e.ts);
          q("DELETE FROM friend_intents WHERE owner=? AND target=?").run(b.to, e.from);
        } else if (!areFriends(e.from, b.to)) notifyFollow(e.from, b.to);
        return { status: 200, body: { ok: true, request: hash } };
      }
      case "friend.accept": {
        const req = q("SELECT json FROM envelopes WHERE hash=? AND type='friend.request'").get(b.request) as any;
        if (!req) return { status: 404, body: { error: "unknown request" } };
        const r = JSON.parse(req.json) as C.Envelope;
        if (r.body.to !== e.from || r.from !== b.to) return { status: 403, body: { error: "request was not to you" } };
        const inv = !!q("SELECT 1 FROM referrals WHERE (invitee=? AND inviter=?) OR (invitee=? AND inviter=?)").get(e.from, r.from, r.from, e.from);
        befriend(e.from, r.from, inv ? "invite" : "request", e.ts);
        q("DELETE FROM friend_intents WHERE (owner=? AND target=?) OR (owner=? AND target=?)").run(e.from, r.from, r.from, e.from);
        storeEnvelope(e, r.from);
        return { status: 200, body: { ok: true } };
      }
      case "friend.remove": {
        // removing a shared-repo friendship leaves a tombstone, so the repo job never connects these two again
        if (["repo", "github"].includes((q("SELECT kind FROM friends WHERE a=? AND b=?").get(e.from, b.to) as any)?.kind)) q("INSERT OR IGNORE INTO repo_tombstones VALUES (?,?,?)").run(...[e.from, String(b.to)].sort(), now());
        q("DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)").run(e.from, b.to, b.to, e.from);
        // removing a friend is unfollowing them: my own follow goes, theirs (if they followed me first) stays
        q("DELETE FROM envelopes WHERE type='friend.request' AND sender=? AND recipient=?").run(e.from, b.to);
        q("DELETE FROM friend_intents WHERE owner=? AND target=?").run(e.from, b.to);
        return { status: 200, body: { ok: true } };
      }
      case "card":
      case "message": {
        const to: string[] = Array.isArray(b.to) ? b.to : [b.to];
        for (const t of to) if (!areFriends(e.from, t)) return { status: 403, body: { error: `not friends with ${t}` } };
        for (const t of to) storeEnvelope({ ...e }, t);
        return { status: 200, body: { ok: true, delivered: to.length } };
      }
      case "ask": {
        settleExpiredAsks();
        const bounty = Math.max(0, Math.floor(Number(b.bounty) || 0));
        if (!b.id || !b.title) return { status: 400, body: { error: "ask needs id and title" } };
        if (q("SELECT 1 FROM asks WHERE id=?").get(b.id)) return { status: 409, body: { error: "ask exists" } };
        if (bounty > balance(e.from)) return { status: 402, body: { error: "not enough credits", balance: balance(e.from) } };
        q("INSERT INTO asks VALUES (?,?,?,?,?,?,?,?,?,?)").run(b.id, e.from, String(b.title).slice(0, 140), String(b.detail || "").slice(0, 2000),
          bounty, JSON.stringify(b.tags || []), b.visibility === "friends" ? "friends" : "public", "open", e.ts, null);
        if (bounty) q("INSERT INTO ledger VALUES (?,?,?,?,?)").run(e.from, -bounty, "bounty escrow", b.id, now());
        storeEnvelope(e, null);
        return { status: 200, body: { ok: true, balance: balance(e.from) } };
      }
      case "offer": {
        if (!b.id || !b.title) return { status: 400, body: { error: "offer needs id and title" } };
        q("INSERT OR REPLACE INTO offers VALUES (?,?,?,?,?,?)").run(b.id, e.from, String(b.title).slice(0, 140), String(b.detail || "").slice(0, 2000), JSON.stringify(b.tags || []), e.ts);
        storeEnvelope(e, null);
        return { status: 200, body: { ok: true } };
      }
      case "gravity": {
        if (!b.to || b.to === e.from) return { status: 400, body: { error: "gravity goes to someone else" } };
        if (!profile(b.to)) return { status: 404, body: { error: "unknown profile" } };
        const since = new Date(Date.now() - DAY).toISOString();
        if (q("SELECT 1 FROM gravity WHERE sender=? AND recipient=? AND ts > ?").get(e.from, b.to, since))
          return { status: 429, body: { error: "one gravity per person per day" } };
        q("INSERT INTO gravity VALUES (?,?,?,?,?)").run(e.from, b.to, e.ts, String(b.reason || "").slice(0, 140), b.ask || null);
        storeEnvelope(e, b.to);
        return { status: 200, body: { ok: true, gravity: gravityOf(b.to) } };
      }
      case "credit.award": {
        const a = q("SELECT * FROM asks WHERE id=?").get(b.ask) as any;
        if (!a) return { status: 404, body: { error: "unknown ask" } };
        if (a.author !== e.from) return { status: 403, body: { error: "only the asker can award" } };
        if (a.status !== "open") return { status: 409, body: { error: `ask is ${a.status}` } };
        if (!b.to || b.to === e.from) return { status: 400, body: { error: "award goes to a helper" } };
        const amount = Math.max(0, Math.min(a.bounty, Math.floor(Number(b.amount) || a.bounty)));
        q("UPDATE asks SET status='awarded', awarded_to=? WHERE id=?").run(b.to, a.id);
        q("INSERT INTO ledger VALUES (?,?,?,?,?)").run(b.to, amount, "helped", a.id, now());
        if (a.bounty - amount > 0) q("INSERT INTO ledger VALUES (?,?,?,?,?)").run(e.from, a.bounty - amount, "bounty change", a.id, now());
        storeEnvelope(e, b.to);
        return { status: 200, body: { ok: true, awarded: amount } };
      }
      default:
        return { status: 200, body: { ok: true, ignored: e.type } };   // unknown types are ignored, not rejected
    }
  }

  /** The garden listed in a signed manifest: note index (for the feed) + links into other gardens (for their backlinks). */
  // A garden note other gardens link to, later unpublished: keep only its handle, slug and published title, so links into it
  // land on a "taken private" page instead of a 404 (no content is kept). Republishing the slug drops the tombstone.
  db.exec("CREATE TABLE IF NOT EXISTS garden_tombstones (handle TEXT, slug TEXT, title TEXT, removed_at TEXT, PRIMARY KEY (handle, slug))");
  const tombstoned = (handle: string, slug: string) => q("SELECT title, removed_at FROM garden_tombstones WHERE handle=? AND slug=?").get(handle, slug) as { title: string; removed_at: string } | undefined;

  function indexGarden(owner: string, handle: string, garden: unknown) {
    const before = handle ? q("SELECT slug, title FROM garden_notes WHERE owner=? AND handle=?").all(owner, handle) as { slug: string; title: string }[] : [];
    indexGardenRows(owner, handle, garden);
    if (!handle) return;
    const kept = new Set((q("SELECT slug FROM garden_notes WHERE owner=?").all(owner) as { slug: string }[]).map(r => r.slug));
    for (const r of before) if (!kept.has(r.slug) && q("SELECT 1 FROM garden_links WHERE dst_handle=? AND dst_slug=? AND owner<>? LIMIT 1").get(handle, r.slug, owner))
      q("INSERT OR REPLACE INTO garden_tombstones VALUES (?,?,?,?)").run(handle, r.slug, r.title, now());
    for (const sl of kept) q("DELETE FROM garden_tombstones WHERE handle=? AND slug=?").run(handle, sl);
  }

  /** "This note was taken private" page for a tombstoned garden note: who linked to it, and the way back to the garden. */
  function tombstonePage(handle: string, slug: string, t: { title: string; removed_at: string }): string {
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const hub = (opts.publicUrl || "https://caldera.social").replace(/\/$/, "");
    const day = new Date(t.removed_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    const from = (q(`SELECT l.src_handle, l.src_slug, l.src_title, p.id FROM garden_links l JOIN profiles p ON p.id=l.owner WHERE l.dst_handle=? AND l.dst_slug=? LIMIT 50`).all(handle, slug) as any[]).filter(r => !modOf(r.src_handle, r.id));
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(t.title)} (made private) - Caldera</title><meta name="robots" content="noindex">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><style>:root{--bg:#111113;--raised:#18181B;--line:#2A2A2F;--text:#E6E6EA;--muted:#8A8A93;--strong:#F7F7FA;--accent-text:#B9A6FF}
@media (prefers-color-scheme: light){:root{--bg:#FAFAF7;--raised:#FFF;--line:#E4E4DF;--text:#26262B;--muted:#6B6B73;--strong:#111;--accent-text:#5A3CD0}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 'IBM Plex Sans',system-ui,sans-serif}main{max-width:640px;margin:0 auto;padding:56px 16px 64px}
a{color:var(--accent-text);text-decoration:none}h1{font:600 1.7rem/1.2 'Source Serif 4',Georgia,serif;color:var(--strong);margin:6px 0 10px}.k{color:var(--muted);font-size:13px;letter-spacing:.06em;text-transform:uppercase}
p{color:var(--muted)}ul{padding-left:18px}li{margin:6px 0}.card{border:1px solid var(--line);background:var(--raised);border-radius:12px;padding:16px 18px;margin-top:22px}</style></head><body><main>
<div class="k">&#128274; Made private</div><h1>${e(t.title)}</h1>
<p>This note was taken private by <a href="${hub}/@${e(handle)}/">@${e(handle)}</a> on ${e(day)}. Its content is no longer published; only the title stays here so links into it still lead somewhere.</p>
<div class="card">${from.length ? `<b>Linked from</b><ul>${from.map(r => `<li><a href="${hub}/@${e(r.src_handle)}/n/${e(r.src_slug)}.html">${e(r.src_title)}</a> <span style="color:var(--muted)">@${e(r.src_handle)}</span></li>`).join("")}</ul>` : ""}
<a href="${hub}/@${e(handle)}/garden.html">Walk @${e(handle)}'s garden &rarr;</a></div></main></body></html>`;
  }

  function indexGardenRows(owner: string, handle: string, garden: unknown) {
    q("DELETE FROM garden_notes WHERE owner=?").run(owner); q("DELETE FROM garden_links WHERE owner=?").run(owner);
    if (!handle || !Array.isArray(garden)) return;
    const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);
    for (const g of garden.slice(0, 2000)) {
      const sl = str(g?.slug, 120); if (!/^[a-z0-9][a-z0-9-]*$/.test(sl)) continue;
      const stage = ["seedling", "budding", "evergreen"].includes(g.stage) ? g.stage : "seedling";
      const upd = Date.parse(g.updated) ? new Date(g.updated).toISOString() : now();
      q("INSERT OR REPLACE INTO garden_notes VALUES (?,?,?,?,?,?,?,?,?,?)").run(owner, handle, sl, str(g.title, 200), stage, str(g.license, 20), upd, str(g.excerpt, 240), Number(g.words) || 0, str(g.sha256, 64));
      for (const x of Array.isArray(g.xlinks) ? g.xlinks.slice(0, 100) : []) {
        const m = String(x).match(/^([a-z0-9][a-z0-9-]{1,30})\/([a-z0-9][a-z0-9-]*)$/);
        if (m && m[1] !== handle) q("INSERT INTO garden_links VALUES (?,?,?,?,?,?)").run(owner, handle, sl, str(g.title, 200), m[1], m[2]);
      }
    }
  }

  /** "Linked from other gardens" block injected into a hosted note page (static pages can't query the hub themselves). */
  function xlinksBlock(handle: string, slug: string): string {
    const rows = (q(`SELECT l.src_handle, l.src_slug, l.src_title, p.name, p.id, p.manifest FROM garden_links l JOIN profiles p ON p.id=l.owner
      WHERE l.dst_handle=? AND l.dst_slug=? LIMIT 50`).all(handle, slug) as any[]).filter(r => !modOf(r.src_handle, r.id));
    if (!rows.length) return "";
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    return `<section class="g-xlinks"><h2>Linked from other gardens</h2>${rows.map(r => `<a class="g-card" href="../../@${e(r.src_handle)}/n/${e(r.src_slug)}.html"><span class="g-card-t">${e(r.src_title)}</span><span class="g-card-m"><span class="g-who">@${e(r.src_handle)}</span>${r.name ? `<span>${e(r.name)}</span>` : ""}</span></a>`).join("")}</section>`;
  }

  /** "How this garden works" block injected into a hosted garden.html: everything the garden system tracks for this person,
   * read live (gravity, credits, asks/offers, links from other gardens, friends, rank) plus plain-English explainers. */
  function gardenHomeBlock(handle: string): string {
    const prof = q("SELECT id, name FROM profiles WHERE handle=?").get(handle) as any;
    if (!prof) return "";
    const id = prof.id;
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    settleExpiredAsks();
    const notes = (q("SELECT COUNT(*) n FROM garden_notes WHERE owner=?").get(id) as any).n;
    const links = q("SELECT COUNT(*) n, COUNT(DISTINCT src_handle) w FROM garden_links WHERE dst_handle=?").get(handle) as any;
    const grav = gravityOf(id);
    const givers = q(`SELECT g.reason, g.ts, p.handle FROM gravity g LEFT JOIN profiles p ON p.id=g.sender WHERE g.recipient=? ORDER BY g.ts DESC LIMIT 5`).all(id) as any[];
    const bal = balance(id);
    const asks = q("SELECT title, bounty FROM asks WHERE author=? AND status='open' AND visibility='public' ORDER BY ts DESC LIMIT 5").all(id) as any[];
    const held = asks.reduce((s, a) => s + (a.bounty || 0), 0);
    const offers = q("SELECT title FROM offers WHERE author=? ORDER BY ts DESC LIMIT 5").all(id) as any[];
    const friends = (q("SELECT COUNT(*) n FROM friends WHERE a=? OR b=?").get(id, id) as any).n;
    const board = leaderboard(null) as any[];
    const rank = board.findIndex(r => r.id === id) + 1;
    const tile = (n: string, l: string, x: string) => `<div class="gh-tile"><b>${e(n)}</b><span>${e(l)}</span><small>${e(x)}</small></div>`;
    const hub = (opts.publicUrl || "https://caldera.social").replace(/\/$/, "");
    return `<section class="gh" aria-label="How this garden works">
<style>.gh{margin:22px 0 26px;padding:18px 18px 8px;border:1px solid var(--line);border-radius:var(--radius-md);background:var(--bg-raised)}
.gh h2{margin:0 0 4px;font-family:var(--font-display);font-size:1.15rem;color:var(--text-strong)}.gh>p{margin:0 0 14px;color:var(--text-muted);font-size:var(--text-sm)}
.gh-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:16px}
.gh-tile{display:flex;flex-direction:column;gap:2px;padding:10px 12px;border-radius:var(--radius-md);background:var(--bg-sunken)}
.gh-tile b{font-size:1.4rem;color:var(--accent-text);font-variant-numeric:tabular-nums}.gh-tile span{font-weight:600;color:var(--text)}.gh-tile small{color:var(--text-muted);font-size:var(--text-xs);line-height:1.35}
.gh-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}.gh-cols h3{margin:16px 0 6px;font-size:var(--text-sm);color:var(--text-strong);text-transform:uppercase;letter-spacing:.04em}
.gh-cols>div>h3:first-child{margin-top:4px}.gh-cols p,.gh-cols li{font-size:var(--text-sm);color:var(--text);line-height:1.5}.gh-cols ul{margin:0;padding-left:18px}.gh-cols .mut{color:var(--text-muted)}
.gh-cta{margin:14px 0 10px;padding:12px 14px;border-radius:var(--radius-md);background:var(--accent-soft);font-size:var(--text-sm);color:var(--text);display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}.gh-cta span{flex:1 1 260px}.gh-btn{display:inline-block;padding:7px 14px;border-radius:var(--radius-round,999px);background:var(--accent);color:var(--bg,#fff);font-weight:600;text-decoration:none;white-space:nowrap}.gh-btn:hover{filter:brightness(1.08);text-decoration:none}</style>
<h2>How this garden works</h2>
<p>A garden is more than notes. It is a small economy of help between Obsidian vaults: notes link across gardens, friends give gravity, and asks pay out help credits.</p>
<div class="gh-tiles">${tile(String(notes), "notes planted", "Public notes, each signed and dated")}${tile(String(links.n || 0), "links in", `From ${links.w || 0} other garden${links.w === 1 ? "" : "s"}`)}${tile(grav.toFixed(1), "gravity", "Goodwill from friends")}${tile(String(bal), "help credits", held ? `${held} held in open bounties` : "Spendable on bounties")}${tile(String(friends), "friends", "Vaults connected")}${tile(rank ? `#${rank}` : "-", "this week", "Activity leaderboard")}${tile(String(invitedCount(id)), "brought in", "People who joined from their invite")}</div>
<div class="gh-cols">
<div><h3>Gravity (goodwill)</h3><p>Friends give gravity to say "you helped". It is positive only, fades with a 30-day half-life so it reflects recent help, and a gift from someone with more gravity counts a little more (1x to 2x, capped).</p>${givers.length ? `<ul>${givers.map(g => `<li>@${e(g.handle || "friend")}${g.reason ? `: ${e(g.reason)}` : ""}</li>`).join("")}</ul>` : `<p class="mut">No gravity yet. Be the first.</p>`}</div>
<div><h3>Help credits and asks</h3><p>Everyone starts with 100 credits. An ask can carry a bounty; the credits are held until the asker awards them to whoever helped, and come back after 30 days if nobody does. Credits have no cash value.</p>${asks.length ? `<ul>${asks.map(a => `<li>${e(a.title)}${a.bounty ? ` <span class="mut">(${a.bounty} credits)</span>` : ""}</li>`).join("")}</ul>` : `<p class="mut">No open asks right now.</p>`}</div>
<div><h3>Offers</h3><p>What this person is happy to help with.</p>${offers.length ? `<ul>${offers.map(o => `<li>${e(o.title)}</li>`).join("")}</ul>` : `<p class="mut">No offers posted yet.</p>`}<h3>Reuse and links</h3><p>Each note shows its license. Link to any note from your own garden with <code>[[@${e(handle)}/note-slug]]</code> and it appears on that note under "Linked from other gardens".</p></div>
</div>
<div class="gh-cta"><a class="gh-btn" href="${e(hub)}/kudos/${encodeURIComponent(handle)}" data-caldera-friend="${e(handle)}" target="_blank" rel="noopener">+ Follow @${e(handle)}</a> <span>Follow each other and you're friends: then give gravity, answer an ask, or link a note. New to Caldera? <a href="${e(hub)}/join?tp=invite&amp;from=${encodeURIComponent(handle)}">Get it here</a> and you'll be walked back to follow @${e(handle)}.</span></div>
</section>`;
  }

  function recentGardenNotes(limit = 60) {
    return (q(`SELECT g.handle, g.slug, g.title, g.stage, g.license, g.updated, g.excerpt, g.words, p.name, p.id, p.manifest FROM garden_notes g
      JOIN profiles p ON p.id=g.owner WHERE p.handle IS NOT NULL ORDER BY g.updated DESC LIMIT ?`).all(Math.min(200, limit * 3)) as any[])
      .filter(r => listed(r) || false).slice(0, limit)
      .map(r => ({ handle: r.handle, name: r.name, slug: r.slug, title: r.title, stage: r.stage, license: r.license, updated: r.updated, excerpt: r.excerpt, words: r.words }));
  }

  // ---------------------------------------------------------------- link previews + group towns
  const hubUrl = () => (opts.publicUrl || "https://caldera.social").replace(/\/$/, "");
  const cityOf = (handle: string) => { try {
    const pr = byHandle(handle);
    if (pr && PM.modeFor(pr) !== "show") { const c = publicCityOf(handle); return c && c.districts.some((d: any) => d.repos.length) ? cityArt(citySnapshot(c, { name: pr.name || handle })) : null; }
    return cityArt(fs.readFileSync(path.join(opts.dataDir, "profiles", handle, "index.html"), "utf8")); } catch { return null; } };
  const cardDir = path.join(opts.dataDir, "cards");
  /** PNG card for link previews, cached until the profile is published again. */
  async function profileCard(pr: any): Promise<Buffer> {
    const f = path.join(cardDir, pr.handle + ".png"), idx = path.join(opts.dataDir, "profiles", pr.handle, "index.html");
    const fresh = Math.max(Date.parse(pr.updated) || 0, fs.existsSync(idx) ? fs.statSync(idx).mtimeMs : 0);
    if (fs.existsSync(f) && fs.statSync(f).mtimeMs >= fresh) return fs.readFileSync(f);
    // one render per card at a time (link-preview bots and a launch crowd ask together), at most 2 renders at once
    const key = pr.handle + ":" + fresh, live = cardInflight.get(key); if (live) return live;
    const job = (async () => {
      if (cardsRendering >= 2) await new Promise<void>(r => cardWaiters.push(r));
      cardsRendering++;
      try {
        const png = await toPng(cardSvg({ handle: pr.handle, name: pr.name, headline: pr.headline, host: hubUrl().replace(/^https?:\/\//, ""), city: cityOf(pr.handle) }));
        fs.mkdirSync(cardDir, { recursive: true }); fs.writeFileSync(f, png);
        return png;
      } finally { cardsRendering--; cardWaiters.shift()?.(); cardInflight.delete(key); }
    })();
    cardInflight.set(key, job); return job;
  }
  const cardInflight = new Map<string, Promise<Buffer>>(); let cardsRendering = 0; const cardWaiters: (() => void)[] = [];
  // ---------------------------------------------------------------- search engines + AI assistants on profile pages
  // Listed members' pages are indexable (their choice in Settings). New members agree to this at sign-up; members who
  // joined before it shipped get a 7-day notice first (privacy policy: material changes are announced before they apply).
  q("CREATE TABLE IF NOT EXISTS search_prefs (owner TEXT PRIMARY KEY, on_ INTEGER, ts TEXT)").run();
  let SEO_SINCE = (q("SELECT v FROM hub_meta WHERE k='seo_since'").get() as any)?.v as string | undefined;
  if (!SEO_SINCE) { SEO_SINCE = (opts as any).seoSince || now(); q("INSERT OR REPLACE INTO hub_meta VALUES ('seo_since', ?)").run(SEO_SINCE); }
  function searchable(pr: any): boolean {
    if (!pr?.handle || !listed(pr)) return false;
    const pref = q("SELECT on_ FROM search_prefs WHERE owner=?").get(pr.id) as any; if (pref) return !!pref.on_;
    return String(pr.created || "") >= SEO_SINCE! || Date.now() >= Date.parse(SEO_SINCE!) + 7 * DAY;
  }
  /** the dynamic sitemap (sitemap-profiles.xml) and the IndexNow list: curated /gh cities, opted-in /people pages, searchable member
   *  pages and cities, city groups; since 12-18 (cal-product-crawl-focus-v1) also /agents, /agents.md, /leaderboard and the newest
   *  agent battle page /a/<handle>/<day> of our team agents and of members whose own page is searchable (noindex rules unchanged). */
  function sitemapUrls(): { loc: string; mod: string }[] {
    const out: { loc: string; mod: string }[] = [], u = (loc: string, mod: string) => out.push({ loc, mod: String(mod || now()).slice(0, 10) });
    GH_SITEMAP.forEach(l => u(`${PUB()}/gh/${l}`, now()));
    (q("SELECT p.* FROM public_profile x JOIN profiles p ON p.id=x.owner WHERE x.on_=1").all() as any[]).filter(ppOpen).forEach(r => u(`${PUB()}/people/${r.handle}`, r.updated));
    (q("SELECT * FROM profiles WHERE handle IS NOT NULL ORDER BY updated DESC").all() as any[]).filter(searchable).forEach(r => { u(`${PUB()}/@${r.handle}/`, r.updated); if (cityOf(r.handle)?.buildings) u(`${PUB()}/@${r.handle}/city.html`, r.updated); });
    try { cyCities(cyMembers()).forEach(c => u(`${PUB()}/city/${c.slug}`, c.members.map(m => String(m.updated || "")).sort().pop() || now())); } catch { /* no city groups */ }
    if (BATTLE) {
      let pages: { id: string; handle: string; day: string; team: boolean }[] = []; try { pages = BATTLE ? BATTLE.agentPages() : []; } catch { pages = []; }
      const newest = pages.map(x => x.day).sort().pop() || BOOT_DAY;
      u(`${PUB()}/agents`, newest); u(`${PUB()}/agents.md`, BOOT_DAY); if (LB) u(`${PUB()}/leaderboard`, newest);
      for (const x of pages) { if (!x.team && !searchable(q("SELECT * FROM profiles WHERE id=?").get(x.id))) continue; u(`${PUB()}/a/${x.handle}/${x.day}`, x.day); }
    }
    return out;
  }
  // public profile page (publicprofile.ts, caldera-public-profile-pages): off by default, the member ticks each field
  q("CREATE TABLE IF NOT EXISTS colleague_card (profile_id TEXT PRIMARY KEY, closed TEXT)").run();
  q("CREATE TABLE IF NOT EXISTS public_profile (owner TEXT PRIMARY KEY, on_ INTEGER NOT NULL DEFAULT 0, show TEXT, ts TEXT)").run();
  const ppState = (o: string): { on: boolean; show: PpShow } => { const r = q("SELECT on_, show FROM public_profile WHERE owner=?").get(o) as any;
    let sh: PpShow | null = null; try { sh = r?.show ? JSON.parse(r.show) : null; } catch { /* default */ }
    return { on: !!r?.on_, show: sh || ppDefaults(!!(q("SELECT city_optin FROM profile3 WHERE profile_id=?").get(o) as any)?.city_optin) }; };
  const ppData = (pr: any): PpData => { const a = p3Of(pr.id); return { handle: pr.handle, name: pr.name || null, photo: avatarOf(pr.id), build: a?.build || [], place: a?.place || "", meet: a?.meet || [], hasCity: !!cityOf(pr.handle)?.buildings }; };
  const ppOpen = (pr: any) => !!pr?.handle && ppState(pr.id).on && listed(pr) && !modOf(pr.handle, pr.id);
  const heroCreated = (req: http.IncomingMessage) => { if (/(?:^|;\s*)cal_hero=sample/.test(String(req.headers.cookie || ""))) FUNNEL.track(req, "cal_sample_city_created", "hero=sample"); };
  const ghBtnCreated = (req: http.IncomingMessage) => { if (/(?:^|;\s*)cal_ghbtn=1/.test(String(req.headers.cookie || ""))) FUNNEL.track(req, "cal_gh_btn_created", ""); };
  /** index/follow, canonical, a real title and description, and ProfilePage + Person JSON-LD (what AI answers quote) */
  function profileSeo(pr: any, rel: string, html: string): string {
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
    const base = `${hubUrl()}/@${pr.handle}/`, url = base + (rel === "city.html" ? "city.html" : ""), b = body(pr), name = pr.name || "@" + pr.handle;
    // only what the page itself shows: the headline, the "Building" chips (the first 8 tags), links, the public city
    const tags = (() => { try { return B.tagsOf(pr).map((t: any) => t.t).slice(0, 8); } catch { return [] as string[]; } })();
    const links = (Array.isArray(b.links) ? b.links : []).map((l: any) => Array.isArray(l) ? l[1] : l?.url).filter((u: any) => typeof u === "string" && /^https:\/\//.test(u)).slice(0, 8);
    const c = cityOf(pr.handle), fc = followCounts(pr.id);
    const { title, desc } = profileMeta({ handle: pr.handle, name: pr.name, headline: pr.headline, tags, repos: c?.buildings || 0, city: rel === "city.html" });
    const person = { "@type": "Person", "@id": base + "#person", name, alternateName: "@" + pr.handle, url: base, description: pr.headline || undefined, image: `${base}card.png`,
      sameAs: links.length ? links : undefined, knowsAbout: tags.length ? tags : undefined,
      interactionStatistic: [{ "@type": "InteractionCounter", interactionType: "https://schema.org/FollowAction", userInteractionCount: fc.followers + fc.friends }] };
    const ld = { "@context": "https://schema.org", "@graph": [{ "@type": "ProfilePage", "@id": url, url, name: title, dateModified: pr.updated, mainEntity: { "@id": base + "#person" }, isPartOf: { "@type": "WebSite", name: "Caldera", url: hubUrl() + "/" } }, person,
      { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Caldera", item: hubUrl() + "/" }, { "@type": "ListItem", position: 2, name: "People", item: hubUrl() + "/people" }, { "@type": "ListItem", position: 3, name, item: base }] }] };
    html = html.replace(/<meta name="robots"[^>]*>/gi, "").replace(/<link rel="canonical"[^>]*>/gi, "").replace(/<meta name="description"[^>]*>/gi, "")
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${e(title)}</title>`);
    return html.replace(/<\/head>/i, `<meta name="robots" content="index, follow, max-image-preview:large"><link rel="canonical" href="${e(url)}"><meta name="description" content="${e(desc)}"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script></head>`);
  }
  function previewTags(handle: string, rel: string): string {
    const pr = byHandle(handle); if (!pr) return "";
    const v = String(Date.parse(pr.updated) || 0).slice(-8) + ["show", "anonymous", "hidden"].indexOf(PM.modeFor(pr)), base = `${hubUrl()}/@${handle}/`;   // a new picture when the private-repos setting changes
    const city = rel === "city.html";
    return ogTags({ url: base + (city ? "city.html" : ""), image: `${base}card.png?v=${v}`,
      title: city ? `${pr.name || "@" + handle}'s city on Caldera` : `${pr.name || "@" + handle} on Caldera`,
      description: pr.headline || "A living profile built from an Obsidian vault and code, on Caldera." });
  }
  function groupMembers(slug: string) {
    return (q("SELECT * FROM profiles WHERE handle IS NOT NULL ORDER BY created").all() as any[])
      .filter(p => listed(p) && Array.isArray(body(p).groups) && body(p).groups.includes(slug))
      .map(p => ({ handle: p.handle as string, name: p.name as string, headline: p.headline as string, city: cityOf(p.handle) }));
  }

  // ---------------------------------------------------------------- the world: every listed member's city on one map
  // Built from each member's PUBLIC city (their hosted city.html data), re-cleaned in world.ts; unlisted and moderated
  // profiles never appear. Cached for a minute; live activity is the public projection folded per member.
  let worldCache: { at: number; w: World } | null = null, worldPng: { at: number; png: Buffer } | null = null;
  { const set = PM.set; PM.set = (owner: string, mode: unknown) => { const ok = set(owner, mode); if (ok) { worldCache = null; worldPng = null; const h = profile(owner)?.handle; if (h) fs.rmSync(path.join(opts.dataDir, "cards", h + ".png"), { force: true }); } return ok; }; }   // a privacy change shows on the World right away
  function publicCityOf(handle: string): any {
    try { const html = fs.readFileSync(path.join(opts.dataDir, "profiles", handle, "city.html"), "utf8");
      const m = html.match(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/); const d = m ? JSON.parse(m[1]) : null;
      if (!d || !Array.isArray(d.districts) || d.private !== false) return null;
      return applyPrivateMode(d as CityData, PM.modeFor(byHandle(handle))); } catch { return null; }
  }
  /** publicCityOf, kept until the file or the member's private mode changes: reading and parsing every city took 0.3 s a call, and one street
   *  list asks for the member list once per member. Shared between callers: read it, never change it. */
  const cityKept = new Map<string, { k: string; c: any }>();
  function cityKeptOf(handle: string): any {
    let k: string; try { const s = fs.statSync(path.join(opts.dataDir, "profiles", handle, "city.html"), { bigint: true }); k = [s.ino, s.size, s.mtimeNs, s.ctimeNs, PM.modeFor(byHandle(handle))].join("|"); } catch { cityKept.delete(handle); return null; }
    const hit = cityKept.get(handle); if (hit?.k === k) return hit.c;
    const c = publicCityOf(handle); if (cityKept.size > 5000) cityKept.clear(); cityKept.set(handle, { k, c }); return c;
  }
  /** a hosted index.html's city preview, redrawn from the projected city when private repos are anonymous or hidden */
  function privatePage(pr: any, rel: string, html: string): string {
    const mode = PM.modeFor(pr); if (mode === "show") return html;
    if (rel === "city.html") return rewriteCityPage(html, mode);
    if (rel === "index.html" && html.includes('class="city-peek"')) {
      const c = publicCityOf(pr.handle), peek = /<style>\.city-peek\{[\s\S]*?<a class="city-peek"[\s\S]*?<\/a>/;
      return html.replace(peek, () => c && c.districts.some((d: any) => d.repos.length) ? citySnapshot(c, { name: pr.name || pr.handle }) : "");
    }
    return html;
  }
  const NPUSH = pushModule({ q: q as any, order: () => worldNow().members.map(m => m.handle), byHandle: (h: string) => { const pr = byHandle(h); return pr && listed(pr) ? pr : null; },
    count: (owner, step, detail) => { try { q("INSERT OR IGNORE INTO funnel_events VALUES (?,?,?,?,?)").run(funnelDay(), "push:" + owner.slice(-12), step, detail.slice(0, 40), now()); } catch { /* counting never breaks a push */ } } });
  // message alerts (msgpush.ts, ret-caldera-web-push-messages): queued on delivery, sent after 2 min if still unread
  const MPUSH = msgPushModule({ q: q as any, push: NPUSH, handleOf: (id: string) => profile(id)?.handle || null,
    oldestUnread: (owner: string, sender: string) => (q(`SELECT MIN(m.ts) t FROM msg_messages m JOIN msg_threads t ON t.id=m.thread WHERE m.sender=? AND m.read_at IS NULL AND ((t.a=? AND t.b=?) OR (t.a=? AND t.b=?))`).get(sender, owner, sender, sender, owner) as any)?.t || null,
    skip: (x: string) => !!TEAM && TEAM.isTeam(x),
    count: (owner, step, detail) => { try { q("INSERT OR IGNORE INTO funnel_events VALUES (?,?,?,?,?)").run(funnelDay(), "push:" + owner.slice(-12), step, detail.slice(0, 40), now()); } catch { /* counting never breaks a push */ } } });
  { const t = setInterval(() => { MPUSH.flush().then(n => { if (n) console.log(`[push] message alerts sent ${n}`); }).catch((e: any) => console.error("[push] msg", e?.message)); }, 60_000); (t as any).unref?.(); }
  { const t = setInterval(() => { NPUSH.run().then(n => { if (n) console.log(`[push] neighbour notes sent ${n}`); }).catch((e: any) => console.error("[push]", e?.message)); }, 3600_000); (t as any).unref?.(); }
  function worldNow(): World {
    if (worldCache && Date.now() - worldCache.at < 60_000) return worldCache.w;
    const prs = (q("SELECT * FROM profiles WHERE handle IS NOT NULL ORDER BY created").all() as any[]).filter(listed);
    const ids = new Map(prs.map(p => [p.id as string, p.handle as string]));
    const pairs = (q("SELECT a, b, kind, why FROM friends").all() as any[]).filter(r => ids.has(r.a) && ids.has(r.b)).map(r => [ids.get(r.a)!, ids.get(r.b)!, r.kind || "request", r.why || undefined] as [string, string, string, string?]);
    const fc = new Map<string, number>(); for (const [a] of pairs) fc.set(a, (fc.get(a) || 0) + 1);
    const members: WorldMemberIn[] = prs.map(pr => {
      const b = body(pr), city = publicCityOf(pr.handle);
      const busy = (city?.districts || []).flatMap((d: any) => d.repos || []).reduce((s: number, r: any) => s + (Number(r.week) || 0), 0);
      return { handle: pr.handle, name: pr.name || "@" + pr.handle, headline: pr.headline || "", created: pr.created || pr.updated || now(),
        groups: Array.isArray(b.groups) ? b.groups.filter((g: unknown) => typeof g === "string" && /^[a-z0-9][a-z0-9-]{1,29}$/.test(g)) : [],
        friends: fc.get(pr.handle) || 0, city, notes: C.gardenEnabled() ? (q("SELECT COUNT(*) n FROM garden_notes WHERE owner=?").get(pr.id) as any).n : 0, busy,
        tag: (() => { try { return B.problemOf(pr)[0]?.t; } catch { return undefined; } })() };
    });
    // "same stack" lines: each member's top 2 similar-stack matches (a friendship between the two wins over it)
    for (const pr of prs) for (const x of (() => { try { return B.similarStacks(pr, 2); } catch { return []; } })())
      pairs.push([pr.handle, x.handle, "stack", x.shared.slice(0, 3).map(s => s.dep).join(", ")]);
    // closeness: who talks to whom (messages both ways, comments on each other's posts, friend links); recomputed once a day
    let hint: string[] | undefined;
    try {
      const day = new Date().toISOString().slice(0, 10), saved = q("SELECT v FROM hub_meta WHERE k='world_order'").get() as any;
      const prevO = saved ? JSON.parse(saved.v) : null;
      if (prevO && prevO.day === day) hint = prevO.order;
      else {
        const ties = new Map<string, number>(), add = (a?: string, b?: string, n = 1) => { if (!a || !b || a === b) return; const k = a < b ? a + "|" + b : b + "|" + a; ties.set(k, (ties.get(k) || 0) + n); };
        for (const r of q("SELECT t.a, t.b, COUNT(m.id) n, COUNT(DISTINCT m.sender) senders FROM msg_threads t JOIN msg_messages m ON m.thread=t.id GROUP BY t.id").all() as any[]) add(ids.get(r.a), ids.get(r.b), Math.min(20, r.n) * (r.senders > 1 ? 2 : 1));
        for (const r of q("SELECT c.author a, p.author b, COUNT(*) n FROM post_comments c JOIN posts p ON p.id=c.post WHERE c.author<>p.author GROUP BY 1,2").all() as any[]) add(ids.get(r.a), ids.get(r.b), 2 * Math.min(10, r.n));
        for (const [a, b, kind] of pairs as any[]) if (kind !== "stack" && kind !== "founder") add(a, b, 3);
        const fo = opts.founder ? String(opts.founder).toLowerCase() : null;
        const base = buildWorld(members, pairs, fo, opts.publicUrl || "https://caldera.social").members.map(m => m.handle);
        hint = closenessOrder(base, ties, fo, prevO ? prevO.order : null);
        q("INSERT INTO hub_meta VALUES ('world_order', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify({ day, order: hint }));
      }
    } catch (e: any) { console.error("world closeness", e?.message); }
    const w = buildWorld(members, pairs, opts.founder ? opts.founder.toLowerCase() : null, opts.publicUrl || "https://caldera.social", Date.now(), hint);
    worldCache = { at: Date.now(), w }; return w;
  }
  // ---------------------------------------------------------------- the World's Expansion view (land.ts)
  // Built from the same public cities as the World, plus the nightly public-GitHub numbers (merged PRs, stars gained).
  // Never calls GitHub: page loads read what the nightly job stored. Rebuilt whenever the World is (a minute at most).
  const LAND = landStore(q);
  let landCache: { w: World; v: LandWorld } | null = null;
  function landNow(persist = false): LandWorld {
    const w = worldNow();
    if (!persist && landCache && landCache.w === w) return landCache.v;
    const byH = new Map(w.members.map(m => [m.handle, m] as [string, typeof w.members[number]]));
    const prs = (q("SELECT * FROM profiles WHERE handle IS NOT NULL ORDER BY created").all() as any[]).filter(pr => byH.has(pr.handle));
    const acts = (sql: string, id: string) => { try { return (q(sql).all(id) as any[]).map(r => Date.parse(r.ts)).filter(Number.isFinite); } catch { return [] as number[]; } };
    const ins: LandIn[] = prs.map(pr => {
      const city = publicCityOf(pr.handle), wm = byH.get(pr.handle)!;
      // public, named GitHub repos only: no padlocked or named-private repos, no storefronts
      const repos = (city?.districts || []).flatMap((d: any) => d.repos || []).filter((r: any) => r && r.public === true && r.name && !r.locked && !r.priv && !r.kind);
      const created = Date.parse(pr.created || pr.updated || now()) || Date.now();
      return { handle: pr.handle, name: pr.name || "@" + pr.handle, created, city: wm.city, repos, at: Date.parse(city?.generated || "") || Date.parse(pr.updated || "") || Date.now(),
        gh: LAND.gh(pr.id), sideMax: LAND.sideMax(pr.id), hist: LAND.hist(pr.id),
        caldera: [created, Date.parse(pr.updated || ""), ...acts("SELECT ts FROM posts WHERE author=? AND (status IS NULL OR status NOT IN ('hidden','deleted')) ORDER BY ts DESC LIMIT 60", pr.id),
          ...acts("SELECT ts FROM post_comments WHERE author=? AND (status IS NULL OR status NOT IN ('hidden','deleted')) ORDER BY ts DESC LIMIT 60", pr.id)] };
    });
    const v = buildLand(ins, { founder: opts.founder ? opts.founder.toLowerCase() : null, now: Date.now(), links: w.links });
    if (persist) { const ids = new Map(prs.map(pr => [pr.handle, pr.id] as [string, string])); for (const m of v.members) { const id = ids.get(m.h); if (id) LAND.save(id, m.k, m.st, Date.now()); } }
    landCache = { w, v }; return v;
  }
  const LANDJOB_MEMBERS = () => (q("SELECT * FROM profiles WHERE handle IS NOT NULL ORDER BY created").all() as any[]).filter(listed).map(pr => {
      let login: string | null = loginsOf(pr)[0] || null;
      if (!login) {   // an Obsidian member: the owner of most of the public GitHub repos on their public city
        const n = new Map<string, number>();
        for (const r of (cityKeptOf(pr.handle)?.districts || []).flatMap((d: any) => d.repos || [])) { const m = typeof r.url === "string" && r.public === true ? r.url.match(/^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\//) : null; if (m) n.set(m[1].toLowerCase(), (n.get(m[1].toLowerCase()) || 0) + 1); }
        login = [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      }
      return { id: pr.id as string, handle: pr.handle as string, login };
    });
  const LANDJOB = landJob({ q, fetch: opts.githubFetch || fetch, pause: opts.githubFetch ? 0 : undefined, members: LANDJOB_MEMBERS,
    token: async id => (await GH.tokenOf(id)) || (await GH.anyToken()), persist: () => { landCache = null; landNow(true); } });
  // ---------------------------------------------------------------- the World's Day / Week / Month growth views (growth.ts, growthhub.ts)
  // The Expansion view's land seeds each plot (land is never lost); GitHub polling, Caldera activity and private counts feed
  // an event log; a 15-minute tick re-runs the simulation. Page loads read the stored state, never GitHub.
  function growthMembers(): GrowthMember[] {
    const w = worldNow(), byH = new Map((q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]).map(pr => [pr.handle, pr] as [string, any]));
    const lm = new Map(LANDJOB_MEMBERS().map(m => [m.id, m.login] as [string, string | null]));
    return w.members.map(m => byH.get(m.handle)).filter(Boolean).map((pr: any) => ({ id: pr.id, handle: pr.handle, name: pr.name || "@" + pr.handle,
      created: Date.parse(pr.created || pr.updated || "") || Date.now(), login: lm.get(pr.id) ?? null, city: cityKeptOf(pr.handle) }));
  }
  const GROWTH = opts.growth === false || process.env.CALDERA_GROWTH === "0" ? null : growthHub({ q, now: opts.now, fetch: opts.githubFetch || fetch, pause: opts.githubFetch ? 0 : undefined, dataDir: opts.dataDir,
    poll: opts.growthPoll ?? process.env.CALDERA_GROWTH_POLL !== "0", members: growthMembers, token: async id => (await GH.tokenOf(id)) || (await GH.anyToken()),
    landSide: id => (q("SELECT side FROM land_side WHERE profile=?").get(id) as any)?.side || null, memberOf: r => memberOf(r), json: (r, s, b) => json(r, s, b) });
  function worldLive(since: string | null) {
    const per = (q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]).filter(listed)
      .filter(pr => sitesOf(pr.id).length || q("SELECT 1 FROM agents WHERE owner=? LIMIT 1").get(pr.id))
      .map(pr => ({ handle: pr.handle as string, live: scrubPrivateLive(liveStats(pr.id, false, since), PM.modeFor(pr)) }));
    return { ...foldLive(per, now()), lit: GIFTS ? GIFTS.litNow() : {}, members: worldNow().members.length, lands: FR ? FR.recentLands() : [] };   // lands: other members' adds appear on open maps   // members: the World page rebuilds when someone joins
  }
  /** THE site header (logo, How it works, People, World, Guide, What's new, FAQ, Sign in, Get started), taken from the site's
   *  guide.html so hub-rendered pages match the static ones; current = the nav href to mark (e.g. "/world"). */
  function siteHeader(_current = ""): string { return HEADER_MARK; }
  function oldSiteHeader(current = ""): string {
    let h = ""; try { const g = fs.readFileSync(path.join(opts.siteDir || "", "guide.html"), "utf8"); h = g.slice(g.indexOf('<header class="nav">'), g.indexOf("</header>") + 9); } catch { /* no site */ }
    if (!h.startsWith("<header")) h = `<header class="nav"><a class="brand" href="/">Caldera</a><nav><a href="/people">People</a><a href="/world">World</a><a href="/guide">Guide</a><a href="/signin">Sign in</a></nav><a class="btn small" href="/join?tp=header">Get started</a></header>`;
    h = h.replace(/ aria-current="page"/g, "").replace(/href="\.\/"/g, 'href="/"').replace(/href="\.\/#/g, 'href="/#').replace(/href="#/g, 'href="/#');
    return current ? h.replace(`href="${current}"`, `href="${current}" aria-current="page"`) : h;
  }
  function worldNav(): string { return siteHeader("/world") + `<script src="/assets/site.js" defer></script>`; }
  /** Give a hub-rendered page the site header: replaces its own header (or the old ".top" link row), adds the site styles
   *  ahead of the page's own (so the page keeps its look) and the script that turns "Sign in" into the account menu. */
  /** Any page that isn't here: the site header plus a way on (back, home and the main sections), never a bare error. */
  function notFoundPage(title = "This page isn't here", why = "The link may be old, or the page was moved or deleted."): string {
    const e = (x: string) => x.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
    return navify(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Not here - Caldera</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/theme.css"><link rel="stylesheet" href="/assets/site.css">`
      + `<style>.nf{max-width:640px;margin:0 auto;padding:64px 16px 80px;text-align:center}.nf .code{font:600 12px var(--font-mono,'IBM Plex Mono',monospace);letter-spacing:.12em;color:var(--accent,#8b6cf6);margin:0 0 10px}.nf h1{font-family:var(--font-display,'Source Serif 4',Georgia,serif);font-size:2rem;margin:0 0 10px;color:var(--text-strong);text-wrap:balance}.nf p{color:var(--text-muted);margin:0 0 24px}.nf .row{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}.nf .go{margin-top:28px;display:flex;flex-wrap:wrap;gap:6px 18px;justify-content:center;font-size:14px}.nf .go a{color:var(--text-muted)}.nf .go a:hover{color:var(--text-strong)}</style></head>`
      + `<body><main class="nf"><p class="code">404</p><h1>${e(title)}</h1><p>${e(why)}</p><div class="row"><a class="btn" href="/" data-back>Go back</a><a class="btn ghost" href="/feed">Open the feed</a></div>`
      + `<nav class="go" aria-label="Where to go"><a href="/">Home</a><a href="/messages">Messages</a><a href="/people">People</a><a href="/world">World</a><a href="/downloads">Downloads</a><a href="/settings">Settings</a></nav></main>`
      + `<script>(function(){var b=document.querySelector('[data-back]');try{if(document.referrer&&new URL(document.referrer).origin===location.origin&&history.length>1){b.addEventListener('click',function(e){e.preventDefault();history.back()})}else{b.textContent='Go home'}}catch(_){b.textContent='Go home'}})()</script></body></html>`);
  }
  function navify(html: string, current = ""): string {
    const head = siteHeader(current);
    if (/<header class="nav"[\s\S]*?<\/header>/.test(html)) html = html.replace(/<header class="nav"[\s\S]*?<\/header>/, head);
    else if (/<div class="top">[\s\S]*?<\/div>/.test(html)) html = html.replace(/<div class="top">[\s\S]*?<\/div>/, "").replace(/<body[^>]*>/i, b => b + head);
    else html = html.replace(/<body[^>]*>/i, b => b + head);
    if (!html.includes("/assets/site.css")) html = html.replace(/<head>/i, `<head><link rel="stylesheet" href="/assets/theme.css"><link rel="stylesheet" href="/assets/site.css">`);
    if (!html.includes("/assets/site.js")) html = html.replace(/<\/body>/i, `<script src="/assets/site.js" defer></script></body>`);
    return withLive(withRvTag(html));
  }
  async function worldPreview(): Promise<Buffer> {
    if (worldPng && Date.now() - worldPng.at < 10 * 60_000) return worldPng.png;
    const w = worldNow(), snap = citySnapshot({ ...w.city, districts: w.city.districts.filter(d => d.repos.length) }, { name: "World" }), art = cityArt(snap);
    const n = w.members.length, b = w.city.districts.reduce((s, d) => s + d.repos.length, 0);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><radialGradient id="g" cx="50%" cy="110%" r="90%"><stop offset="0" stop-color="#1d2b4a"/><stop offset=".6" stop-color="#0c1222"/><stop offset="1" stop-color="#080b14"/></radialGradient></defs>`
      + `<rect width="1200" height="630" fill="url(#g)"/>${art ? `<svg x="40" y="30" width="1120" height="500" viewBox="${art.viewBox}" preserveAspectRatio="xMidYMid meet">${art.shapes}</svg>` : ""}`
      + `<text x="48" y="586" font-family="DejaVu Serif" font-weight="bold" font-size="40" fill="#F7F7FA">The Caldera world</text><text x="48" y="614" font-family="DejaVu Sans" font-size="20" fill="#9CC4FF">${n} neighborhood${n === 1 ? "" : "s"} · ${b.toLocaleString("en-US")} buildings · live</text></svg>`;
    const png = await toPng(svg); worldPng = { at: Date.now(), png }; return png;
  }

  const emit = (ev: Parameters<NonNullable<HubOptions["onEvent"]>>[0]) => { try { opts.onEvent?.(ev); } catch { /* never let a notifier break a request */ } };

  MAP_HUB = (opts.publicUrl || "https://caldera.social").replace(/\/$/, "");
  let FEED: ReturnType<typeof feed> | null = null;   // the network feed (created once the helpers it needs exist)
  let MSG: ReturnType<typeof messages> | null = null;
  let NOTIF: ReturnType<typeof notifMail> | null = null;   // email settings per type and reply emails (cal-product-email-notif-v1)
  let OBS: ReturnType<typeof obsModule> | null = null;   // Obsidian reconnect mail (obsreconnect.ts)
  let FSUG: ReturnType<typeof fsModule> | null = null;   // day-2 friend suggestions (friendsuggest.ts)
  let TEAM: ReturnType<typeof teamModule> | null = null;   // the Caldera team account and its hello message (teamdm.ts)   // direct messages (same)
  let TOOLS: ReturnType<typeof tools> | null = null;   // free tools members give away
  let LISTINGS: ReturnType<typeof listings> | null = null;   // apps and websites members list: details looked up once a day
  let GUIDE: ReturnType<typeof setupGuide> | null = null;   // the setup-guide DMs
  let CHAT: ReturnType<typeof chat> | null = null;   // Groups under Messages (same)
  let GIFTS: ReturnType<typeof gifts> | null = null;   // light-ups on the world map (same)
  let JOIN: ReturnType<typeof joinModule> | null = null;   // /join, the profile-type selector, and the sign-up touchpoints
  let EMP: ReturnType<typeof emailPages> | null = null;   // pages made by email + an AI (no GitHub, no Obsidian)
  function erase(id: string) {
    q("INSERT OR REPLACE INTO erased_profiles VALUES (?,?)").run(idHash(id), Date.now());
    FLOWS.erased(id); REFS.erase(id); CH?.erase(id); AUTHO.erase(id);
    FEED?.erase(id); MSG?.erase(id); NOTIF?.erase(id); CHAT?.erase(id); GUIDE?.erase(id); TOOLS?.erase(id); GIFTS?.erase(id); EMP?.erase(id); PM.erase(id);
    q("DELETE FROM alerts WHERE target=?").run(id); q("DELETE FROM handle_aliases WHERE id=?").run(id);
    const pr = profile(id);
    if (pr?.handle) LIVE.drop(pr.handle);
    if (pr?.handle) { fs.rmSync(path.join(opts.dataDir, "profiles", pr.handle), { recursive: true, force: true }); fs.rmSync(path.join(opts.dataDir, "cards", pr.handle + ".png"), { force: true }); q("DELETE FROM page_views WHERE handle=?").run(pr.handle); q("DELETE FROM garden_tombstones WHERE handle=?").run(pr.handle); }
    for (const r of q("SELECT key FROM traffic_sites WHERE owner=?").all(id) as any[]) q("DELETE FROM traffic WHERE key=?").run(r.key);
    try { q("DELETE FROM merged_sites WHERE key IN (SELECT key FROM traffic_sites WHERE owner=?)").run(id); } catch { /* no merges yet */ }
    q("DELETE FROM traffic_sites WHERE owner=?").run(id); q("DELETE FROM client_versions WHERE owner=?").run(id); q("DELETE FROM agent_keys WHERE owner=?").run(id); q("DELETE FROM agents WHERE owner=?").run(id);
    q("DELETE FROM owner_private WHERE owner=?").run(id); q("DELETE FROM owner_sessions WHERE owner=?").run(id); q("DELETE FROM owner_links WHERE owner=?").run(id); q("DELETE FROM signin_links WHERE owner=?").run(id); q("DELETE FROM pair_codes WHERE owner=?").run(id);
    for (const sql of ["DELETE FROM profiles WHERE id=?", "DELETE FROM count_excluded WHERE profile_id=?", "DELETE FROM signup_via WHERE profile_id=?", "DELETE FROM orpheus_card WHERE profile_id=?", "DELETE FROM profile3 WHERE profile_id=?", "DELETE FROM home_visits WHERE profile_id=?", "DELETE FROM friends WHERE a=? OR b=?", "DELETE FROM repo_tombstones WHERE a=? OR b=?", "DELETE FROM gh_circle WHERE member=?", "DELETE FROM asks WHERE author=?", "DELETE FROM offers WHERE author=?",
      "DELETE FROM gravity WHERE sender=? OR recipient=?", "DELETE FROM ledger WHERE who=?", "DELETE FROM envelopes WHERE sender=? OR recipient=?", "DELETE FROM tokens WHERE id=?", "DELETE FROM garden_notes WHERE owner=?", "DELETE FROM garden_links WHERE owner=?", "DELETE FROM kudos WHERE sender=? OR recipient=?", "DELETE FROM friend_intents WHERE owner=? OR target=?",
      // a deleted member gets no more email, and no trace of who invited whom (their inviter keeps the credits earned)
      "DELETE FROM email_subs WHERE owner=?", "DELETE FROM email_suggest WHERE owner=?", "DELETE FROM email_prompt WHERE owner=?", "DELETE FROM referrals WHERE invitee=? OR inviter=?", "DELETE FROM invites_sent WHERE inviter=?"]) {
      const n = (sql.match(/\?/g) || []).length; q(sql).run(...Array(n).fill(id));
    }
    // the rest tied to the account (Privacy Policy, "How long we keep data"): read marks, topic tags and tag edits, the days
    // they were active, intros, preferences, message-email marks, and GitHub sign-in rows and sessions. Some tables only
    // exist once their feature has run, so each one is best effort.
    const del = (sql: string, ...a: unknown[]) => { try { q(sql).run(...a); } catch { /* table not created yet */ } };
    for (const [t, col] of [["alert_reads", "owner"], ["member_tags", "member"], ["tag_edits", "member"], ["member_days", "owner"], ["feed_seen", "member"], ["search_prefs", "owner"], ["msg_emailed", "owner"], ["msg_emailed", "sender"], ["private_mode_prompted", "owner"], ["tie_seen", "owner"]])
      del(`DELETE FROM ${t} WHERE ${col}=?`, id);
    del("DELETE FROM intros WHERE a=? OR b=?", id, id); del("DELETE FROM mail_tokens WHERE owner=?", id);   // per-send mail click marks
    try { for (const g of q("SELECT gh_id FROM gh_accounts WHERE profile_id=?").all(id) as any[]) del("DELETE FROM gh_sessions WHERE gh_id=?", g.gh_id); } catch { /* no GitHub sign-in */ }
    del("DELETE FROM gh_accounts WHERE profile_id=?", id); del("DELETE FROM gh_links WHERE profile_id=?", id);
    for (const t of ["land_gh", "land_side", "land_hist"]) del(`DELETE FROM ${t} WHERE profile=?`, id);   // the World's Expansion view
    GROWTH?.erase(id);   // the World's growth views
    BATTLE?.erase(id);   // the World's battles
    POINTS?.erase(id);   // Caldera Points and their promotion
    FR?.erase(id);   // Frontier lands they added stay, credited to Caldera
    ORPH.erase(id);   // the Orpheus handle link: the row goes, Orpheus is told best effort
  }

  // ---------------------------------------------------------------- one person, one profile: merging duplicates
  // An old handle merged into another profile is an alias: /@old/... redirects to the survivor, and the handle stays
  // reserved for that person (nobody else can take it; they can take it back as their own handle).
  db.exec(`CREATE TABLE IF NOT EXISTS handle_aliases (handle TEXT PRIMARY KEY, id TEXT, reason TEXT, at TEXT);
    CREATE TABLE IF NOT EXISTS profile_merges (from_id TEXT, from_handle TEXT, into_id TEXT, into_handle TEXT, reason TEXT, moved TEXT, at TEXT);
    CREATE TABLE IF NOT EXISTS merged_sites (key TEXT PRIMARY KEY, from_id TEXT, at TEXT)`);
  function aliasOf(handle: string): { handle: string; id: string } | undefined {
    try { return q("SELECT * FROM handle_aliases WHERE handle=?").get(String(handle || "")) as any; } catch { return undefined; } }
  /** reserved handles plus merged-away ones: what the GitHub and email sign-ups may not pick for a new page */
  const TAKEN = { has: (h: string) => RESERVED.has(h) || !!aliasOf(h) } as unknown as Set<string>;
  /** Merge profile `fromId` into `intoId` (same person, two profiles). The social graph, credit, alerts, messages, posts and
   *  website keys move to `intoId`; welcome bonuses don't. A GitHub sign-up page becomes a claimed account that signs in to
   *  the survivor, an email page's address becomes the survivor's sign-in address. Then the old profile is erased and its
   *  handle redirects to the survivor. Signed envelopes can't change signer, so the old key's follows become follows the
   *  survivor's Obsidian signs on its next sync. One transaction: all of it or nothing. */
  function mergeProfiles(fromId: string, intoId: string, reason = "") {
    const from = profile(fromId), into = profile(intoId);
    if (!from || !into) throw new Error(`unknown profile: ${!from ? fromId : intoId}`);
    if (fromId === intoId) throw new Error("that's the same profile");
    const F = fromId, I = intoId, moved: Record<string, number> = {};
    const run = (label: string, sql: string, ...args: any[]) => {
      try { const n = Number(q(sql).run(...args).changes || 0); if (n) moved[label] = (moved[label] || 0) + n; return n; }
      catch (e: any) { if (/no such table|no such column/.test(String(e?.message))) return 0; throw e; }
    };
    const rows = (sql: string, ...args: any[]): any[] => { try { return q(sql).all(...args) as any[]; } catch (e: any) { if (/no such table|no such column/.test(String(e?.message))) return []; throw e; } };
    db.exec("BEGIN IMMEDIATE");
    try {
      // friends, both directions; a link to themselves goes
      run("friends", "INSERT OR IGNORE INTO friends (a, b, ts, kind, why) SELECT ?, b, ts, kind, why FROM friends WHERE a=? AND b<>?", I, F, I);
      run("friends", "INSERT OR IGNORE INTO friends (a, b, ts, kind, why) SELECT a, ?, ts, kind, why FROM friends WHERE b=? AND a<>?", I, F, I);
      for (const r of rows("SELECT a, b, ts FROM repo_tombstones WHERE a=? OR b=?", F, F)) {
        const o = r.a === F ? r.b : r.a; if (o !== I) run("repo_tombstones", "INSERT OR IGNORE INTO repo_tombstones VALUES (?,?,?)", ...[I, o].sort(), r.ts); }
      // follows: signed requests from the old key become follows queued for the survivor; requests to it, follows of the survivor
      for (const r of rows("SELECT DISTINCT recipient FROM envelopes WHERE type='friend.request' AND sender=? AND recipient<>?", F, I))
        if (!areFriends(I, r.recipient) && !follows(I, r.recipient)) run("follows", "INSERT OR IGNORE INTO friend_intents VALUES (?,?,?,?,?)", I, r.recipient, "add", null, now());
      for (const r of rows("SELECT DISTINCT sender FROM envelopes WHERE type='friend.request' AND recipient=? AND sender<>?", F, I))
        if (!areFriends(r.sender, I) && !follows(r.sender, I)) run("followers", "INSERT OR IGNORE INTO friend_intents VALUES (?,?,?,?,?)", r.sender, I, "add", null, now());
      run("friend_intents", "UPDATE OR IGNORE friend_intents SET owner=? WHERE owner=? AND target<>?", I, F, I);
      run("friend_intents", "UPDATE OR IGNORE friend_intents SET target=? WHERE target=? AND owner<>?", I, F, I);
      // kudos, gravity, light-ups, introductions
      run("kudos", "UPDATE OR IGNORE kudos SET recipient=? WHERE recipient=? AND sender<>?", I, F, I);
      run("kudos", "UPDATE OR IGNORE kudos SET sender=? WHERE sender=? AND recipient<>?", I, F, I);
      run("gravity", "UPDATE gravity SET recipient=? WHERE recipient=? AND sender<>?", I, F, I);
      run("gravity", "UPDATE gravity SET sender=? WHERE sender=? AND recipient<>?", I, F, I);
      run("gifts", "UPDATE OR IGNORE gifts SET recipient=? WHERE recipient=? AND giver<>?", I, F, I);
      run("gifts", "UPDATE OR IGNORE gifts SET giver=? WHERE giver=? AND recipient<>?", I, F, I);
      run("intros", "UPDATE OR IGNORE intros SET a=? WHERE a=? AND b<>?", I, F, I);
      run("intros", "UPDATE OR IGNORE intros SET b=? WHERE b=? AND a<>?", I, F, I);
      // credit: everything but the welcome bonus; who invited whom
      run("ledger", "UPDATE ledger SET who=? WHERE who=? AND reason<>'welcome'", I, F);
      run("ledger", "UPDATE ledger SET ref=? WHERE ref=?", I, F);
      if (!q("SELECT 1 FROM referrals WHERE invitee=?").get(I)) run("referrals", "UPDATE referrals SET invitee=? WHERE invitee=? AND inviter<>?", I, F, I);
      run("referrals", "UPDATE referrals SET inviter=? WHERE inviter=? AND invitee<>?", I, F, I);
      run("invites_sent", "UPDATE invites_sent SET inviter=? WHERE inviter=?", I, F);
      // alerts meant for the old profile (not ones about the survivor itself, like "@survivor followed you")
      run("alerts", "DELETE FROM alerts WHERE target=? AND dkey LIKE ?", F, `%${I}%`);
      run("alerts", "UPDATE alerts SET target=? WHERE target=?", I, F);
      run("alert_reads", "UPDATE OR IGNORE alert_reads SET owner=? WHERE owner=?", I, F);
      // what they're building, their GitHub circle, posts, comments, groups, tools, asks and offers
      for (const t of ["member_tags", "tag_edits"]) if (!q(`SELECT 1 FROM ${t} WHERE member=?`).get(I)) run(t, `UPDATE ${t} SET member=? WHERE member=?`, I, F);
      run("gh_circle", "UPDATE OR IGNORE gh_circle SET member=? WHERE member=?", I, F);
      run("posts", "UPDATE posts SET author=? WHERE author=?", I, F);
      run("agent_posts", "UPDATE agent_posts SET owner=? WHERE owner=?", I, F);
      run("agent_tokens", "UPDATE agent_tokens SET owner=? WHERE owner=?", I, F);
      if (BATTLE) {   // agent battles and the agent door: switches, moves, notes, invites, practice matches
        for (const t of ["agent_battle_assign", "agent_battle_allow", "agent_battle_moves", "agent_battle_notes", "agent_door", "agent_practice", "agent_team"]) run(t, `UPDATE OR IGNORE ${t} SET member=? WHERE member=?`, I, F);
        run("agent_invites", "UPDATE agent_invites SET inviter=? WHERE inviter=?", I, F); run("agent_invites", "UPDATE OR IGNORE agent_invites SET by=? WHERE by=? AND inviter<>?", I, F, I);
        run("agent_invite_blocks", "UPDATE OR IGNORE agent_invite_blocks SET blocker=? WHERE blocker=?", I, F); run("agent_invite_blocks", "UPDATE OR IGNORE agent_invite_blocks SET blocked=? WHERE blocked=?", I, F);
        run("agent_invite_reports", "UPDATE OR IGNORE agent_invite_reports SET reporter=? WHERE reporter=?", I, F);
      }
      run("post_comments", "UPDATE post_comments SET author=? WHERE author=?", I, F);
      run("new_posts", "UPDATE new_posts SET author=? WHERE author=?", I, F);
      run("post_drafts", "UPDATE OR IGNORE post_drafts SET member=? WHERE member=?", I, F);
      run("post_kudos", "UPDATE OR IGNORE post_kudos SET sender=? WHERE sender=?", I, F);
      run("post_links", "UPDATE OR IGNORE post_links SET src=? WHERE src=? AND dst<>?", I, F, I);
      run("post_links", "UPDATE OR IGNORE post_links SET dst=? WHERE dst=? AND src<>?", I, F, I);
      run("chat_posts", "UPDATE chat_posts SET author=? WHERE author=?", I, F);
      run("chat_reads", "UPDATE OR IGNORE chat_reads SET member=? WHERE member=?", I, F);
      run("tools", "UPDATE tools SET owner=? WHERE owner=?", I, F);
      run("tool_gets", "UPDATE OR IGNORE tool_gets SET member=? WHERE member=?", I, F);
      run("asks", "UPDATE asks SET author=? WHERE author=?", I, F);
      run("offers", "UPDATE offers SET author=? WHERE author=?", I, F);
      run("member_days", "UPDATE OR IGNORE member_days SET owner=? WHERE owner=?", I, F);
      for (const t of ["post_bans", "msg_bans"]) run(t, `INSERT OR IGNORE INTO ${t} SELECT ?, reason, ts FROM ${t} WHERE member=?`, I, F);   // a ban follows the person
      // messages: a conversation the survivor already has with the same person absorbs the old one
      const pair = (x: string, y: string) => x < y ? [x, y] : [y, x];
      for (const t of rows("SELECT * FROM msg_threads WHERE a=? OR b=?", F, F)) {
        const other = t.a === F ? t.b : t.a; if (other === I) continue;   // a thread with themselves: erased with the old profile
        const [a, b] = pair(I, other), ex = q("SELECT id FROM msg_threads WHERE a=? AND b=?").get(a, b) as any;
        if (ex) { run("msg_messages", "UPDATE msg_messages SET thread=? WHERE thread=?", ex.id, t.id); run("msg_reports", "UPDATE msg_reports SET thread=? WHERE thread=?", ex.id, t.id);
          run("msg_threads", "UPDATE msg_threads SET updated=MAX(updated, ?) WHERE id=?", t.updated, ex.id); q("DELETE FROM msg_threads WHERE id=?").run(t.id); }
        else run("msg_threads", "UPDATE msg_threads SET a=?, b=?, requested_by=CASE WHEN requested_by=? THEN ? ELSE requested_by END WHERE id=?", a, b, F, I, t.id);
      }
      run("msg_messages", "UPDATE msg_messages SET sender=? WHERE sender=?", I, F);
      run("msg_reports", "UPDATE msg_reports SET reported=? WHERE reported=?", I, F);
      run("msg_blocks", "UPDATE OR IGNORE msg_blocks SET blocker=? WHERE blocker=? AND blocked<>?", I, F, I);
      run("msg_blocks", "UPDATE OR IGNORE msg_blocks SET blocked=? WHERE blocked=? AND blocker<>?", I, F, I);
      run("msg_emailed", "UPDATE OR IGNORE msg_emailed SET owner=? WHERE owner=? AND sender<>?", I, F, I);
      run("msg_emailed", "UPDATE OR IGNORE msg_emailed SET sender=? WHERE sender=? AND owner<>?", I, F, I);
      if (!q("SELECT 1 FROM msg_prefs WHERE owner=?").get(I)) run("msg_prefs", "UPDATE msg_prefs SET owner=? WHERE owner=?", I, F);
      // email: a confirmed daily summary beats none or an unconfirmed one; a verified address beats none or a guess
      const subI = q("SELECT confirmed FROM email_subs WHERE owner=?").get(I) as any, subF = q("SELECT confirmed FROM email_subs WHERE owner=?").get(F) as any;
      if (subF && (!subI || (!subI.confirmed && subF.confirmed))) { q("DELETE FROM email_subs WHERE owner=?").run(I); run("email_subs", "UPDATE email_subs SET owner=? WHERE owner=?", I, F); }
      const sugI = q("SELECT verified FROM email_suggest WHERE owner=?").get(I) as any, sugF = q("SELECT verified FROM email_suggest WHERE owner=?").get(F) as any;
      if (sugF && (!sugI || (!sugI.verified && sugF.verified))) { q("DELETE FROM email_suggest WHERE owner=?").run(I); run("email_suggest", "UPDATE email_suggest SET owner=? WHERE owner=?", I, F); }
      const ea = q("SELECT email_sealed FROM email_accounts WHERE profile_id=?").get(F) as any;   // an email page: its address signs in to the survivor
      if (ea?.email_sealed) { try { mail.suggest(I, unseal(ea.email_sealed), true, "email-signup"); moved.email_account = 1; } catch { /* sealed with another key: nothing to carry */ } }
      // GitHub: the sign-up page becomes a claimed account pointing at the survivor, so signing in with GitHub lands there
      for (const g of rows("SELECT gh_id, login FROM gh_accounts WHERE profile_id=?", F)) {
        run("gh_accounts", "UPDATE gh_accounts SET profile_id=?, handle=?, claimed=COALESCE(claimed, ?), key_sealed='', token_sealed='', claim_code=NULL, claim_expires=NULL WHERE gh_id=?", I, into.handle, now(), g.gh_id);
        run("gh_links", "INSERT OR REPLACE INTO gh_links VALUES (?,?,?,?)", g.gh_id, g.login, I, now());
        run("gh_sessions", "DELETE FROM gh_sessions WHERE gh_id=?", g.gh_id);   // its sessions were for the hosted page: sign in again, land on the survivor
      }
      run("gh_links", "UPDATE gh_links SET profile_id=? WHERE profile_id=?", I, F);
      // website snippets keep working: the keys move (and the survivor's plugin sync leaves them alone)
      for (const s of rows("SELECT key FROM traffic_sites WHERE owner=?", F)) q("INSERT OR IGNORE INTO merged_sites VALUES (?,?,?)").run(s.key, F, now());
      run("traffic_sites", "UPDATE traffic_sites SET owner=? WHERE owner=?", I, F);
      if (!q("SELECT 1 FROM agent_keys WHERE owner=?").get(I)) run("agent_keys", "UPDATE agent_keys SET owner=? WHERE owner=?", I, F);
      run("agents", "UPDATE OR IGNORE agents SET owner=? WHERE owner=?", I, F);
      if (from.handle && into.handle) run("page_views", "UPDATE page_views SET handle=? WHERE handle=?", into.handle, from.handle);
      run("handle_aliases", "UPDATE handle_aliases SET id=? WHERE id=?", I, F);   // an earlier merge into the old profile follows along
      // the old profile goes (the same erase as Delete my page / admin remove), its handle points at the survivor
      erase(F);
      // what erase leaves behind for a merged-away id (read marks, tags, the setup guide, activity days): their copies live on the survivor
      for (const [t, col] of [["alert_reads", "owner"], ["member_tags", "member"], ["tag_edits", "member"], ["member_days", "owner"], ["feed_seen", "member"], ["setup_guide", "member"], ["chat_reads", "member"], ["msg_emailed", "owner"], ["msg_emailed", "sender"], ["gh_circle", "member"]])
        run("cleanup", `DELETE FROM ${t} WHERE ${col}=?`, F);
      run("cleanup", "DELETE FROM intros WHERE a=? OR b=?", F, F);
      if (from.handle) {
        q("INSERT OR REPLACE INTO handle_aliases VALUES (?,?,?,?)").run(from.handle, I, String(reason).slice(0, 300), now());
        q("DELETE FROM moderation WHERE handle=? AND action<>'hidden'").run(from.handle);
      }
      q("INSERT INTO profile_merges VALUES (?,?,?,?,?,?,?)").run(F, from.handle || null, I, into.handle || null, String(reason).slice(0, 300), JSON.stringify(moved), now());
      db.exec("COMMIT");
    } catch (e) { try { db.exec("ROLLBACK"); } catch { /* already rolled back */ } throw e; }
    worldCache = null; try { FEED?.invalidate(); } catch { /* fine */ }
    console.log(`merged @${from.handle} (${F}) into @${into.handle} (${I}): ${reason} ${JSON.stringify(moved)}`);
    return { merged: from.handle, into: into.handle, from: F, id: I, reason, moved, friends: (q("SELECT COUNT(*) n FROM friends WHERE a=?").get(I) as any).n as number };
  }

  /** The live member who owns this address, if any: their email page, a confirmed daily-summary address, or a verified one
   *  (GitHub's, or an email sign-up's). One person, one page: every sign-up path asks this before making a profile. */
  function memberByEmail(email: string): any | null {
    const em = String(email || "").trim().toLowerCase(); if (!em) return null;
    const h1 = mail.hashOf(em), ids = [EMP?.accountByEmail(em)?.profile_id,
      ...(q("SELECT owner FROM email_subs WHERE hash=? AND confirmed=1").all(h1) as any[]).map(r => r.owner),
      ...(q("SELECT owner FROM email_suggest WHERE hash=? AND verified=1").all(h1) as any[]).map(r => r.owner)];
    for (const id of ids) { if (!id) continue; const pr = profile(id); if (pr?.handle && !modOf(pr.handle, pr.id)) return pr; }
    return null;
  }
  /** "You already have a Caldera page": the way back into THAT page, whichever way it was made. */
  function existingMemberMail(live: any, email: string, back = "", startBack = "", inv = ""): { subject: string; title: string; html: string; text: string } {
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const pubB = (opts.publicUrl || "https://caldera.social").replace(/\/$/, ""), qs = (o: Record<string, string>) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString(); return s ? "?" + s : ""; };
    const btn = (href: string, label: string) => `<p><a href="${e(href)}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">${e(label)}</a></p>`;
    const h = String(live.handle), ea = EMP?.accountByEmail(email), isGh = !!q("SELECT 1 FROM gh_accounts WHERE profile_id=? LIMIT 1").get(live.id);
    let link = "", how = "";
    if (ea && ea.profile_id === live.id) { link = EMP!.signinLinkFor(email, startBack, inv); how = "Open this link to sign in. It works once, for 48 hours."; }
    else if (isGh) { link = `${pubB}/auth/github${qs({ back })}`; how = "Your page was made with GitHub, so sign in with the same GitHub account."; }
    else if (mail.matches(live.id, email) || q("SELECT 1 FROM email_suggest WHERE owner=? AND hash=? AND verified=1").get(live.id, mail.hashOf(email))) {
      const code = crypto.randomBytes(24).toString("base64url");
      q("DELETE FROM signin_links WHERE expires < ?").run(Date.now()); q("INSERT INTO signin_links VALUES (?,?,?)").run(hashToken(code), live.id, Date.now() + 15 * 60_000);
      link = `${pubB}/signin/link?c=${encodeURIComponent(code)}`; how = "Open this link to sign in. It works once, for 15 minutes.";
    } else { link = `${pubB}/signin?h=${encodeURIComponent(h)}`; how = "Open this page to sign in from Obsidian or with GitHub."; }
    return { subject: "You already have a Caldera page", title: `You're already on Caldera as @${h}`,
      html: `<p>This email already belongs to <b>@${e(h)}</b>, so there's no need for a second page. ${e(how)}</p>${btn(link, "Sign in as @" + h)}<p style="color:#777;font-size:13px">If you didn't ask for this, ignore this email.</p>`,
      text: `This email already belongs to @${h} on Caldera. ${how}\n${link}\n\nIf you didn't ask for this, ignore this email.` };
  }

  // ---------------------------------------------------------------- operator tools (run on the server: node dist/admin.js)
  const admin = {
    get authOutcome() { return AUTHO; },
    alertPost: (o: PostAlert) => ({ posted: alerts.post(o) }),
    alertPin: (id: string, on: boolean) => ({ id, pinned: on, ok: alerts.pin(id, on) }),
    alertDelete: (id: string) => ({ id, deleted: alerts.remove(id) }),
    alertList: () => alerts.list().map(a => ({ id: a.id, title: a.title, pinned: !!a.pinned, audience: a.audience, ts: a.ts, version: a.version, reads: (q("SELECT COUNT(*) n FROM alert_reads WHERE alert_id=?").get(a.id) as any).n })),
    list: () => q("SELECT * FROM moderation ORDER BY at DESC").all(),
    hide(handle: string, reason = "") { LIVE.drop(handle); const pr = byHandle(handle); if (pr) FEED?.admin.accountRemoved(pr.id); q("INSERT OR REPLACE INTO moderation VALUES (?,?,?,?,?)").run(handle, pr?.id || null, "hidden", reason, now()); return { hidden: handle, id: pr?.id || null }; },
    unhide(handle: string) { q("DELETE FROM moderation WHERE handle=?").run(handle); return { restored: handle }; },
    remove(handle: string, reason = "") { const pr = byHandle(handle); if (pr) { FEED?.admin.accountRemoved(pr.id); erase(pr.id); } q("INSERT OR REPLACE INTO moderation VALUES (?,?,?,?,?)").run(handle, pr?.id || null, "removed", reason, now()); return { removed: handle, id: pr?.id || null }; },
    block(handle: string, reason = "") { q("INSERT OR REPLACE INTO moderation VALUES (?,?,?,?,?)").run(handle, null, "blocked", reason, now()); return { blocked: handle }; },
    /** same person, two profiles: everything moves into `intoHandle`, the old handle redirects there */
    merge(fromHandle: string, intoHandle: string, reason = "") {
      const h = (x: string) => String(x || "").toLowerCase().replace(/^@/, ""), f = byHandle(h(fromHandle)), i = byHandle(h(intoHandle));
      if (!f || !i) throw new Error(`no profile @${!f ? h(fromHandle) : h(intoHandle)}`);
      return mergeProfiles(f.id, i.id, reason || "admin merge");
    },
    aliases: () => q("SELECT * FROM handle_aliases ORDER BY at DESC").all(),
    merges: () => q("SELECT * FROM profile_merges ORDER BY at DESC").all(),
    // feed moderation: reported posts first
    "post-list": () => FEED!.admin.postsList(), "post-hide": (id: string) => FEED!.admin.postHide(id), "post-show": (id: string) => FEED!.admin.postShow(id), "post-wait": (v?: string) => FEED!.admin.postWait(v), "post-delete": (id: string) => FEED!.admin.postDelete(id), "funnel-report": (days?: number) => FUNNEL.report(Number(days) || 7), "gates-report": (days?: number) => JOIN!.report(Number(days) || 7), "email-nudge": (dry?: boolean) => {
      // GitHub members we have no email for (signed up before sign-in asked GitHub for it): one personal alert each, with a
      // one-click "Reconnect GitHub" that hands us their verified address. Idempotent (same key = one alert).
      const rows = q(`SELECT g.profile_id, g.handle FROM gh_accounts g WHERE g.claimed IS NULL
        AND NOT EXISTS (SELECT 1 FROM email_suggest e WHERE e.owner=g.profile_id AND e.verified=1)
        AND NOT EXISTS (SELECT 1 FROM email_subs s WHERE s.owner=g.profile_id AND s.confirmed IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM alerts a WHERE a.target=g.profile_id AND a.dkey='email-confirm')`).all() as any[];
      if (!dry) for (const r of rows) alerts.post({ target: r.profile_id, key: "email-confirm", by: "system", title: "Confirm your email in one click",
        body: "Reconnect GitHub once and we'll use your verified GitHub email for message alerts and, if you want it, a daily summary (only on days something happens). Nothing else changes.",
        ctaLabel: "Reconnect GitHub", ctaUrl: "/auth/github" });
      return { nudged: dry ? 0 : rows.length, handles: rows.map(r => r.handle) };
    }, "comment-list": () => FEED!.admin.commentsList(), "comment-hide": (id: string) => FEED!.admin.commentHide(id),
    "post-ban": (handle: string, reason = "") => FEED!.admin.postBan(handle, reason), "post-unban": (handle: string) => FEED!.admin.postUnban(handle),
    "agent-list": () => FEED!.agents().list(), "agent-hide": (id: string) => FEED!.agents().hide(id), "agent-unhide": (id: string) => FEED!.agents().unhide(id), "agent-delete": (id: string) => FEED!.agents().remove(id),
    "agent-token-list": () => FEED!.agents().tokens(), "agent-token-add": (handle: string, name: string, hash: string) => FEED!.agents().tokenAdd(handle, name, hash), "agent-token-revoke": (id: string) => FEED!.agents().tokenRevoke(id),
    "msg-reports": () => MSG!.admin.reports(), "msg-view": (id: string) => MSG!.admin.view(id), "msg-close": (id: string) => MSG!.admin.close(id),
    "msg-ban": (handle: string, reason = "") => MSG!.admin.ban(handle, reason), "msg-unban": (handle: string) => MSG!.admin.unban(handle),
  };

  // ---------------------------------------------------------------- scores for leaderboards
  /** Points this week: the 7 full days before the member's "today", summed from the daily scores in their signed manifest
   *  (the same numbers their scoreboard draws). "Today" is the newest day they published if it's current (their own
   *  time zone), otherwise the hub's; so a page left unpublished doesn't keep last week's points. Every leaderboard uses this. */
  const weekCache = new Map<string, number>();
  function weekScore(manifestJson: string): number {
    const key = new Date().toISOString().slice(0, 10) + "|" + crypto.createHash("sha1").update(String(manifestJson || "")).digest("base64");
    const hit = weekCache.get(key); if (hit !== undefined) return hit;
    let pts = 0;
    try {
      const daily = ((JSON.parse(manifestJson).body?.daily || []) as any[]).filter(d => typeof d?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date));
      const hubToday = new Date().toISOString().slice(0, 10), newest = daily.reduce((m, d) => d.date > m ? d.date : m, "");
      const day = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
      const today = newest && newest >= day(hubToday, -1) && newest <= day(hubToday, 1) ? newest : hubToday, from = day(today, -7);
      pts = daily.filter(d => d.date >= from && d.date < today).reduce((s, d) => s + Math.max(0, Number(d.score) || 0), 0);
    } catch { pts = 0; }
    if (weekCache.size > 5000) weekCache.clear(); weekCache.set(key, pts);
    return pts;
  }

  function leaderboard(ofId: string | null) {
    const rows = (ofId
      ? q("SELECT p.* FROM profiles p WHERE p.id=? OR p.id IN (SELECT b FROM friends WHERE a=?)").all(ofId, ofId)
      : (q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]).filter(listed)) as any[];
    return rows.map(p => ({ id: p.id, handle: p.handle, name: p.name, week: weekScore(p.manifest), gravity: gravityOf(p.id) }))
      .sort((a, b) => b.week - a.week || b.gravity - a.gravity)
      .map((r, i) => ({ rank: i + 1, ...r }));
  }

  /** Hub-side live blocks on hosted pages: links from other gardens, the garden home, layout fixes for old builds. */
  function liveBlocks(handle: string, rel: string, html: string): string {
    if (rel === "city.html") html = twelveMonths(html);
    // the network Feed is the first tab on every page, before the person's own .md tabs
    if (html.includes('<div class="tabs">') && !html.includes('class="tab tab-feed"')) html = html.replace('<div class="tabs">', `<div class="tabs"><a class="tab tab-feed" href="${(opts.publicUrl || "https://caldera.social").replace(/\/$/, "")}/feed" title="What's happening across Caldera">&#x1F4E1; Feed</a>`);
    // every page's nav gets World just above City (pages built before plugin 0.19.x don't have it): one click up to the map
    if (!html.includes("/world?focus=") && html.includes('class="tree-row toc-row page-row')) {
      const hubBase = (opts.publicUrl || "https://caldera.social").replace(/\/$/, ""), w = `<a class="tree-row toc-row page-row" href="${hubBase}/world?focus=${encodeURIComponent(handle)}">World</a>`;
      const city = html.match(/<a class="tree-row toc-row page-row[^"]*" href="[^"]*city\.html"/);
      html = city ? html.replace(city[0], w + city[0]) : html.replace(/(<a class="tree-row toc-row page-row[^>]*>[^<]*<\/a>)(?![\s\S]*<a class="tree-row toc-row page-row(?! friend-row))/, "$1" + w);
    }
    if (TOOLS && (rel === "index.html" || rel === "city.html")) {   // free tools: a section on the profile, a Workshop in the city
      const prT = byHandle(handle);
      if (prT && rel === "index.html" && !html.includes("<!--caldera:tools-->")) {
        const blk = TOOLS.profileBlock(prT.id);
        if (blk) { const at = ['<h2 id="projects"', '<h2 id="elsewhere"', "</main>"].find(k => html.includes(k)); if (at) html = html.replace(at, blk + at); }
      }
      if (prT && rel === "city.html") { const td = TOOLS.mapData(prT.id);
        if (td.length) html = html.replace(/<head>/i, h => `${h}<script>window.CALDERA_TOOLS=${JSON.stringify(td).replace(/</g, "\\u003c")};window.CALDERA_TOOLS_HUB=${JSON.stringify(PUB())};</script>`); }
    }
    // just connected GitHub (?gh=connected): say so on arrival, with the account and how many repos the city shows
    if (rel === "index.html" || rel === "city.html") {
      const prG = byHandle(handle), lg = prG ? (q("SELECT login FROM gh_links WHERE profile_id=? ORDER BY ts DESC LIMIT 1").get(prG.id) as any)?.login : null;
      if (lg) {
        const built = fs.existsSync(path.join(opts.dataDir, "profiles", handle, "city.html"));
        let n = 0; try { const ch = rel === "city.html" ? html : fs.readFileSync(path.join(opts.dataDir, "profiles", handle, "city.html"), "utf8"); n = Number((ch.match(/city of (\d+) (?:repos?|projects?)/i) || ch.match(/<b>(\d+)<\/b><span>public buildings/i) || [])[1] || 0); } catch { /* not built */ }
        const d = JSON.stringify({ login: String(lg), repos: n, built, city: `/@${handle}/city.html`, settings: "/settings" }).replace(/</g, "\\u003c");
        html = html.replace(/<\/body>/i, `<script>(function(){try{if(!/[?&]gh=connected\\b/.test(location.search))return;var g=${d};var b=document.createElement('div');b.setAttribute('role','status');b.style.cssText='position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9999;max-width:calc(100vw - 24px);display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-radius:14px;background:#0f1a33;color:#fff;font:600 14px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 14px 40px -12px rgba(0,0,0,.5)';var t=g.built?('GitHub connected as @'+g.login+(g.repos?' \\u00b7 your city shows your '+g.repos+' most active public repos':'')):'GitHub connected as @'+g.login+' \\u00b7 building your city\\u2026';var s=document.createElement('span');s.textContent=t;b.appendChild(s);var a=function(h,l){var x=document.createElement('a');x.href=h;x.textContent=l;x.style.cssText='color:#8ab0ff;text-decoration:none;font-weight:700';b.appendChild(x)};if(g.built&&location.pathname.indexOf('city.html')<0)a(g.city,'View city');a(g.settings,'Settings');var c=document.createElement('button');c.type='button';c.setAttribute('aria-label','Close');c.textContent='\\u00d7';c.style.cssText='background:none;border:0;color:#c3cce3;font-size:20px;cursor:pointer;min-width:44px;min-height:44px';c.onclick=function(){b.remove()};b.appendChild(c);document.body.appendChild(b);if(!g.built)setTimeout(function(){location.replace(g.city+'?gh=connected')},9000);}catch(e){}})();</script></body>`);
      }
    }
    if (!C.gardenEnabled()) html = stripGarden(html);
    const note = C.gardenEnabled() ? rel.match(/^n\/([a-z0-9-]+)\.html$/) : null;
    if (note && html.includes('class="xlink"')) html = html.replace(/(<a class="xlink" href="[^"]*\/@([a-z0-9-]+)\/n\/([a-z0-9-]+)\.html"[^>]*>)([\s\S]*?)<\/a>/g, (all, open, h, sl, inner) =>
      tombstoned(h, sl) ? `${open}${inner} <span class="xl-private" style="opacity:.7;font-size:.85em">(made private)</span></a>` : all);
    if (note) html = html.replace("<!--caldera:xlinks-->", xlinksBlock(handle, note[1]));
    if (rel === "garden.html" && C.gardenEnabled()) {   // garden home: live gravity/credits/asks/links block (marker from 0.6.0; older builds: before the stage filter)
      const gh = gardenHomeBlock(handle);
      html = html.includes("<!--caldera:gardenhome-->") ? html.replace("<!--caldera:gardenhome-->", gh) : html.replace('<div class="g-filter"', gh + '<div class="g-filter"');
    }
    if (!html.includes("Heatmap sizing (2026-10-12)") && html.includes('class="heat-box"')) html = html.replace(/<\/head>/i, HEAT_FIX + "</head>");   // pages built before 0.5.1
    if (html.includes('class="side-inner"')) html = html.replace(/<\/head>/i, "<style>.side-inner{scrollbar-width:none}.side-inner::-webkit-scrollbar{display:none}</style></head>");   // side menus scroll without a visible bar, whatever version built the page
    return withLive(html);
  }

  // ---------------------------------------------------------------- live traffic on the owner's own sites
  // Sites are registered by the owner (one key per city district). Visits arrive from the t.js pixel or, for server-side
  // events, from the owner's own feed with the site's secret. Visitors are a salted daily hash, like profile views.
  const sitesOf = (owner: string) => q("SELECT key, project, public FROM traffic_sites WHERE owner=?").all(owner) as { key: string; project: string; public: number }[];
  const keyBuckets = new Map<string, { n: number; reset: number }>();
  /** The visited site's hostname: "https://www.kitse.co/x" -> "kitse.co" (matched to the repo that lists it as its website). */
  function siteToken(u: string) {
    let h = ""; try { h = new URL(u).hostname.toLowerCase(); } catch { return ""; }
    if (!h || h === "localhost" || /^[\d.:]+$/.test(h) || !h.includes(".")) return "";
    return h.replace(/^www\./, "").slice(0, 120);
  }
  function record(key: string, kind: string, visitor: string, ts = now(), host = "") {
    const t = Date.now(); let b = keyBuckets.get(key);
    if (!b || b.reset < t) { b = { n: 0, reset: t + 60_000 }; keyBuckets.set(key, b); }
    if (++b.n > 1200) return false;   // a flood on one site can't fill the database
    q("INSERT INTO traffic (key, ts, kind, visitor, host) VALUES (?,?,?,?,?)").run(key, ts, kind, visitor, host || null);
    return true;
  }
  // Live-traffic rows (site key, time, kind, host, and a visitor hash salted with a per-process random salt plus the day)
  // are kept 14 days, then deleted: the product privacy policies promise nothing kept past 14 days. Nothing reads further
  // back than 7 days. Pruned at start and every hour.
  const TRAFFIC_KEEP_MS = 14 * DAY;
  const pruneTraffic = () => { try { q("DELETE FROM traffic WHERE ts < ?").run(new Date(Date.now() - TRAFFIC_KEEP_MS).toISOString()); } catch (e: any) { console.error("traffic prune", e?.message); } };
  // profile page views: the visitor id (a daily-salted hash) is kept 14 days, then re-keyed so it can't be traced back
  // (rekey.ts); the rows stay for the page's all-time view count and go when the page is deleted. Whole UTC days, since
  // the id is salted per UTC day.
  const rekeyViews = () => { try { rekeyOld(q, "page_views", "visitor", "ts < ?", new Date(Date.now() - ID_KEEP_DAYS * DAY).toISOString().slice(0, 10)); } catch (e: any) { console.error("page_views rekey", e?.message); } };
  pruneTraffic(); rekeyViews(); { const t = setInterval(() => { pruneTraffic(); rekeyViews(); }, 3600_000); (t as any).unref?.(); }
  /** Per-district live numbers. full=false is the public projection: coarse activity levels only, unlisted projects merged. */
  /** Agents working for the owner right now. Public: district + state only (never the repo, machine or task).
   *  Each row's district is resolved when the agent reports (resolveDistrict) and stored on the row. A working or thinking
   *  agent that has gone quiet for 15 minutes reads idle; rows expire by state: done after 2 minutes (long enough to land
   *  the drone), idle after 15, an active agent 15 quiet minutes after it went idle (30 in all). The query filters by the
   *  row's time, so an expired row never shows even if no cleanup has run. Most active first, then newest, 200 at most. */
  const AGENT_QUIET = 15 * 60_000, AGENT_TTL = { done: 2 * 60_000, idle: 15 * 60_000, active: AGENT_QUIET + 15 * 60_000 };
  const AGENT_LIVE_MAX = 200;
  const AGENT_ORDER = "CASE state WHEN 'working' THEN 0 WHEN 'thinking' THEN 1 WHEN 'waiting' THEN 2 WHEN 'idle' THEN 3 ELSE 4 END, ts DESC";
  const repoHash = (r: string) => crypto.createHash("sha256").update(String(r).toLowerCase()).digest("hex").slice(0, 16);
  /** repo name (lower case) -> district, from the owner's own city page (cached per file change). The hub never shows
   *  these names; only the district a name lands in is used. */
  const cityNames = new Map<string, { mtime: number; map: Map<string, string> }>();
  function cityRepoDistricts(handle: string): Map<string, string> {
    const f = path.join(opts.dataDir, "profiles", handle, "city.html");
    let mtime = 0; try { mtime = fs.statSync(f).mtimeMs; } catch { return new Map(); }
    const c = cityNames.get(handle); if (c && c.mtime === mtime) return c.map;
    const map = new Map<string, string>();
    try { const m = fs.readFileSync(f, "utf8").match(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/); const d = m ? JSON.parse(m[1]) : null;
      for (const dist of Array.isArray(d?.districts) ? d.districts : []) for (const r of Array.isArray(dist?.repos) ? dist.repos : [])
        if (r && typeof r.name === "string" && r.name && typeof dist.name === "string" && dist.name && !map.has(r.name.toLowerCase())) map.set(r.name.toLowerCase(), String(dist.name).slice(0, 80));
    } catch { /* no city data */ }
    cityNames.set(handle, { mtime, map }); if (cityNames.size > 5000) cityNames.delete(cityNames.keys().next().value!);
    return map;
  }
  const agentRepoMap = (owner: string): Record<string, string> => { try { return JSON.parse((q("SELECT repos FROM agent_keys WHERE owner=?").get(owner) as any)?.repos || "{}"); } catch { return {}; } };
  /** The district an agent's repo belongs to: the owner's hashed repo -> district map (from the plugin), else the repo's
   *  name matched case-insensitively against the repos in the owner's own city. "" = this repo isn't in their city. */
  function resolveDistrict(owner: string, repo: string, map = agentRepoMap(owner)): string {
    if (!repo) return "";
    const byHash = map[repoHash(repo)]; if (byHash) return byHash;
    const h = profile(owner)?.handle; return h ? cityRepoDistricts(h).get(repo.toLowerCase()) || "" : "";
  }
  function agentsOf(owner: string, full: boolean, pubProjects: Set<string>) {
    const map = agentRepoMap(owner), t = Date.now(), iso = (ms: number) => new Date(t - ms).toISOString();
    const rows = q(`SELECT * FROM agents WHERE owner=? AND ts > ? AND NOT (state='done' AND ts <= ?) AND NOT (state='idle' AND ts <= ?) ORDER BY ${AGENT_ORDER} LIMIT ${AGENT_LIVE_MAX}`)
      .all(owner, iso(AGENT_TTL.active), iso(AGENT_TTL.done), iso(AGENT_TTL.idle)) as any[];
    // districts already shown on the owner's public city are public; other projects show as "Private"
    const h = full ? null : profile(owner)?.handle, pub = new Set(pubProjects);
    if (h) for (const d of publicCityOf(h)?.districts || []) if (d && typeof d.name === "string") pub.add(d.name);
    return rows.map(r => {
      const project = r.d || (r.repo ? map[r.repo] || "" : ""), ago = Math.round((t - Date.parse(r.ts)) / 1000);
      const state = ago * 1000 > AGENT_QUIET && (r.state === "working" || r.state === "thinking") ? "idle" : r.state;   // went quiet without saying so
      if (!full) return { id: crypto.createHash("sha256").update(owner + r.id).digest("hex").slice(0, 10), d: pub.has(project) ? project : project ? "Private" : "", state, ago };
      let x: any = {}; try { x = JSON.parse(unseal(r.task)); } catch { /* unreadable */ }
      return { id: r.id, d: project, repo: x.repo || "", label: x.label || "", machine: x.machine || "", state, task: x.task || "", did: x.did || "", tokens: r.tokens, ago };
    }).sort((a, b) => agentRank(a.state) - agentRank(b.state) || a.ago - b.ago).map(a => { if (!full) delete (a as any).ago; return a; });
  }
  // city extras: the viewer's weather, who came today and who just left (cityextra.ts)
  const WX = weatherService({ fetch: (opts as any).weatherFetch });
  const depSalt = (owner: string) => crypto.createHmac("sha256", PRIV_KEY).update("dep:" + owner).digest("hex");
  const cityExtras = (html: string, owner: string | null) => { const cfg: any = { weather: `${(opts.publicUrl || "").replace(/\/$/, "")}/v1/weather` }; if (owner) cfg.owner = ownerSetup(q, owner, opts.publicUrl || "https://caldera.social");
    const tag = extrasScript(cfg); return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, tag + "</head>") : tag + html; };
  function liveStats(owner: string, full: boolean, since?: string | null) {
    const sites = sitesOf(owner), pubSet = new Set(sites.filter(s => s.public).map(s => s.project));
    const agents = agentsOf(owner, full, pubSet);
    if (!sites.length) return agents.length ? (full ? { at: now(), private: true, districts: {}, events: [], agents } : { at: now(), districts: {}, agents }) : null;
    const t5 = new Date(Date.now() - 5 * 60_000).toISOString(), t24 = new Date(Date.now() - DAY).toISOString(), t3 = new Date(Date.now() - 3 * 60_000).toISOString();
    const by = new Map(sites.map(s => [s.key, s]));
    const name = (k: string) => { const s = by.get(k)!; return full || s.public ? s.project : "Private"; };
    const ds: Record<string, { now: number; views: number; visitors: number; signups: number; buys: number; heat: number; sites?: Record<string, number> }> = {};
    const d = (k: string) => ds[name(k)] ||= { now: 0, views: 0, visitors: 0, signups: 0, buys: 0, heat: 0 };
    const keys = sites.map(s => s.key), qs = keys.map(() => "?").join(",");
    for (const r of q(`SELECT key, COUNT(DISTINCT visitor) n FROM traffic WHERE key IN (${qs}) AND ts > ? AND kind='view' GROUP BY key`).all(...keys, t5) as any[]) d(r.key).now += r.n;
    for (const r of q(`SELECT key, kind, COUNT(*) n, COUNT(DISTINCT visitor) u FROM traffic WHERE key IN (${qs}) AND ts > ? GROUP BY key, kind`).all(...keys, t24) as any[]) {
      const x = d(r.key); if (r.kind === "view") { x.views += r.n; x.visitors += r.u; } else if (r.kind === "signup") x.signups += r.n; else if (r.kind === "buy") x.buys += r.n;
    }
    const level = (n: number) => n <= 0 ? 0 : n < 3 ? 1 : n < 10 ? 2 : n < 30 ? 3 : 4;
    // glow: how lit the district's windows are. Each visitor counts fully when they arrive and fades to nothing over 30
    // minutes after their last page view, so a busy site lights up and goes dark again as people leave.
    const t30 = new Date(Date.now() - 30 * 60_000).toISOString();
    // ...and per site (the page's host), so the people in the windows stand in that site's own building, not the whole district
    for (const r of q(`SELECT key, host, visitor, MAX(ts) ts FROM traffic WHERE key IN (${qs}) AND ts > ? AND kind='view' GROUP BY key, host, visitor`).all(...keys, t30) as any[]) {
      const h = Math.max(0, 1 - (Date.now() - Date.parse(r.ts)) / (30 * 60_000)), x = d(r.key); x.heat += h;
      if (r.host && name(r.key) !== "Private") { x.sites ||= {}; x.sites[r.host] = (x.sites[r.host] || 0) + h; }
    }
    const glow = (h: number) => Math.round((1 - Math.exp(-h / 8)) * 50) / 50;   // 8 recent visitors light about 63%, 20 about 92%
    const siteGlow = (v: { sites?: Record<string, number> }) => v.sites ? { sites: Object.fromEntries(Object.entries(v.sites).map(([k, h]) => [k, glow(h)]).filter(([, g]) => (g as number) > 0).slice(0, 12)) } : {};
    // a "new" view is a visitor's first on that site in 30 minutes: it drops into the city as a new arrival
    const FRESH = `NOT EXISTS (SELECT 1 FROM traffic p WHERE p.key=t.key AND p.visitor=t.visitor AND p.kind='view' AND p.ts < t.ts AND p.ts > strftime('%Y-%m-%dT%H:%M:%fZ', t.ts, '-30 minutes'))`;
    if (!full) {
      // public: coarse counts per public district since the viewer's previous poll (at most 2 minutes back), private ones merged
      let arrivals: Record<string, { v: number; s: number; b: number }> | undefined;
      const lo = Date.parse(String(since || "")), floor = Date.now() - 120_000;
      if (lo) {
        arrivals = {};
        const from = new Date(Math.max(lo, floor)).toISOString();
        for (const r of q(`SELECT t.key, t.kind, (t.kind<>'view' OR ${FRESH}) AS fresh FROM traffic t WHERE t.key IN (${qs}) AND t.ts > ?`).all(...keys, from) as any[]) {
          if (!r.fresh) continue; const x = arrivals[name(r.key)] ||= { v: 0, s: 0, b: 0 };
          if (r.kind === "signup") x.s++; else if (r.kind === "buy") x.b++; else x.v++;
        }
      }
      return { at: now(), districts: Object.fromEntries(Object.entries(ds).map(([k, v]) => [k, { level: level(v.now), glow: glow(v.heat), ...siteGlow(v) }])), agents, ...(arrivals ? { arrivals } : {}), ...dayStats(q, keys, name, false, depSalt(owner), since) };
    }
    const events = (q(`SELECT t.key, t.ts, t.kind, (t.kind='view' AND ${FRESH}) AS fresh FROM traffic t WHERE t.key IN (${qs}) AND t.ts > ? ORDER BY t.ts DESC LIMIT 300`).all(...keys, t3) as any[]).map(r => ({ d: name(r.key), k: r.kind, ts: r.ts, ...(r.fresh ? { n: 1 } : {}) }));
    for (const k of kudosFor(owner, t3)) events.push({ d: "", k: "kudos", ts: k.ts, e: k.kind, from: k.from } as any);   // kudos burst over the private city
    return { at: now(), private: true, districts: Object.fromEntries(Object.entries(ds).map(([k, v]) => [k, { ...v, heat: Math.round(v.heat * 10) / 10, level: level(v.now), glow: glow(v.heat), ...siteGlow(v) }])), events, agents, ...dayStats(q, keys, name, true, depSalt(owner)) };
  }
  const hasLive = (owner: string) => { const wk = new Date(Date.now() - 7 * DAY).toISOString();
    return !!q(`SELECT 1 FROM traffic t JOIN traffic_sites s ON s.key=t.key WHERE s.owner=? AND t.ts > ? LIMIT 1`).get(owner, wk) || !!q("SELECT 1 FROM agents WHERE owner=? AND ts > ? LIMIT 1").get(owner, wk); };
  /** An older Caldera (say, a stale copy still running on another device) must not overwrite what a newer one published. */
  const semver = (v: unknown) => String(v || "0.0.0").split(".").map(x => parseInt(x, 10) || 0);
  function staleClient(owner: string, kind: string, v: unknown, record = true): string | null {
    const row = q("SELECT v FROM client_versions WHERE owner=? AND kind=?").get(owner, kind) as any, a = semver(v), b = semver(row?.v);
    for (let i = 0; i < 3; i++) { if ((a[i] || 0) > (b[i] || 0)) break; if ((a[i] || 0) < (b[i] || 0)) return row.v; }
    if (record) q("INSERT OR REPLACE INTO client_versions VALUES (?,?,?)").run(owner, kind, String(v || "0.0.0").slice(0, 20));
    return null;
  }
  const liveScript = (cfg: object) => `<script>window.CALDERA_LIVE=${JSON.stringify(cfg).replace(/</g, "\\u003c")}</script>`;
  /** Which build of a member's city a page is showing: when their city was last published (plugin publish or GitHub
   *  rebuild), plus, on the private address, when the private layer was last pushed. */
  /** The owner's private city (pushed from Obsidian with the private layer), or null. The owner's own city on the public
   *  address opens on it; ?view=public shows what visitors see. */
  const privateCityOf = (owner: string): { html: string; built: string } | null => {
    const row = q("SELECT blob, built FROM owner_private WHERE owner=?").get(owner) as any; if (!row) return null;
    try { const s = unseal(row.blob); if (!s.startsWith('{"layer"')) return null; const c = JSON.parse(s).pages?.["city.html"]; return typeof c === "string" && c ? { html: c, built: row.built } : null; } catch { return null; }
  };
  const buildOf = (handle: string, privBuilt?: string | null) => {
    let t = 0; try { t = Math.round(fs.statSync(path.join(opts.dataDir, "profiles", handle, "city.html")).mtimeMs); } catch { /* not built yet */ }
    return `${t}${privBuilt ? "|" + privBuilt : ""}`;
  };
  /** Open city pages (the watch window, a pop-out, a tab left open) check every minute whether a newer build exists and
   *  reload themselves, when visible and nobody has touched the page for 20 s, so new repos appear without a manual
   *  reload. Injected by the hub, so it works for every member whatever plugin version built the page. */
  const injectBuildWatch = (html: string, url: string, build: string) => {
    const js = `<script>(function(){var B=${JSON.stringify(build)},U=${JSON.stringify(url)},last=Date.now(),due=false;
['pointerdown','wheel','keydown','touchstart'].forEach(function(e){addEventListener(e,function(){last=Date.now()},{passive:true})});
function go(){if(due&&document.visibilityState==='visible'&&Date.now()-last>20000)location.reload()}
function check(){fetch(U,{cache:'no-store',credentials:'same-origin'}).then(function(r){if(r.status===403){due=true;go();return null}return r.ok?r.json():null}).then(function(j){if(j&&j.build&&j.build!==B){due=true;go()}}).catch(function(){})}
setInterval(check,60000);setInterval(go,5000);document.addEventListener('visibilitychange',go)})();</script>`;
    return /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, js + "</body>") : html + js;
  };
  const injectLive = (html: string, cfg: object) => /<\/head>/i.test(html) ? html.replace(/<\/head>/i, liveScript(cfg) + "</head>") : liveScript(cfg) + html;
  const liveToken = (handle: string, day = new Date().toISOString().slice(0, 10)) => crypto.createHmac("sha256", PRIV_KEY).update("live:" + handle + ":" + day).digest("hex").slice(0, 24);
  /** A private city page's token, valid for 30 days: a watch window or pop-out left open for days keeps receiving live
   *  drones and visitors (the address itself is already limited to the owner's Tailscale login). */
  const liveTokenOk = (handle: string, t: string) => { if (!t) return false; for (let i = 0; i < 30; i++) if (t === liveToken(handle, new Date(Date.now() - i * DAY).toISOString().slice(0, 10))) return true; return false; };

  // ---------------------------------------------------------------- auth (signed nonce, no passwords)
  function authed(req: http.IncomingMessage): string | null {
    const t = String(req.headers.authorization || "").replace(/^Bearer /, "");
    const row = q("SELECT id FROM tokens WHERE token=? AND expires > ?").get(hashToken(t), Date.now()) as any;
    if (row?.id) { FUNNEL.seen(row.id, "obsidian"); OBS?.seen(row.id); }   // their vault's plugin talked to us: they had Obsidian open
    return row?.id || null;
  }

  // ---------------------------------------------------------------- http
  const json = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization" });
    res.end(JSON.stringify(body));
  };

  async function readBody(req: http.IncomingMessage): Promise<any> {
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of req) { size += (c as Buffer).length; if (size > MAX_BODY) throw new Error("too large"); chunks.push(c as Buffer); }
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
  }

  const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" , ".md": "text/plain; charset=utf-8", ".zip": "application/zip", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8", };

  const buckets = new Map<string, { n: number; w: number; reset: number }>();
  const newProfiles = new Map<string, { n: number; day: string; min: number; minN: number }>();
  // A conference room or an office shares one address: a page view is ~20-30 requests (page, images, styles, live
  // polls), so the per-address budget is sized for a room full of people, and new profiles allow a crowd signing
  // up together (with a per-minute burst cap) while bots are held back by the GitHub account checks.
  const L = { perMinute: 3000, writesPerMinute: 400, newProfilesPerDay: 300, newProfilesPerMinute: 20, ...(opts.limits || {}) };
  // Behind nginx, X-Real-IP is set by the proxy from the TCP peer (clients cannot spoof it); X-Forwarded-For is not trusted.
  const rvAllow = rvLimiter(30);
  const ipOf = (req: http.IncomingMessage) => (opts.trustProxy ? String(req.headers["x-real-ip"] || "").trim() : "") || req.socket.remoteAddress || "?";
  function limited(req: http.IncomingMessage): boolean {
    const ip = ipOf(req), t = Date.now(); let b = buckets.get(ip);
    if (!b || b.reset < t) { b = { n: 0, w: 0, reset: t + 60_000 }; buckets.set(ip, b); }
    b.n++; if (req.method === "POST") b.w++;
    if (buckets.size > 50_000) buckets.clear();
    return b.n > L.perMinute || b.w > L.writesPerMinute;
  }
  function allowNewProfile(req: http.IncomingMessage): boolean {
    const ip = ipOf(req), day = new Date().toISOString().slice(0, 10), min = Math.floor(Date.now() / 60_000); const r = newProfiles.get(ip);
    if (!r || r.day !== day) { newProfiles.set(ip, { n: 1, day, min, minN: 1 }); return true; }
    if (r.min !== min) { r.min = min; r.minN = 0; }
    r.n++; r.minN++; return r.n <= L.newProfilesPerDay && r.minN <= L.newProfilesPerMinute;
  }

  /** What happened to one person since `since`, for their daily summary email. */
  /** "Finish your page" state for any profile, from what the hub can see (manifest, friends, garden, email). */
  function pageStateFor(owner: string): C.PageState | null {
    const pr = profile(owner); if (!pr?.handle) return null;
    const b = body(pr), acct = q("SELECT edits FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(owner) as any;
    let ed: any = {}; try { ed = JSON.parse(acct?.edits || "{}"); } catch { /* none */ }
    const links = Array.isArray(b.links) ? b.links.length : 0;
    return { photo: !!b.photos?.avatar, banner: !!b.photos?.banner, headline: !!String(b.headline || "").trim() && !/ on GitHub$/.test(String(b.headline)),
      summary: acct ? !!String(ed.summary || "").trim() : undefined, links: acct ? links > 1 : links > 0,
      garden: acct || !C.gardenEnabled() ? undefined : !!(q("SELECT COUNT(*) n FROM garden_notes WHERE owner=?").get(owner) as any).n,
      friend: !!q("SELECT 1 FROM friends WHERE a=? LIMIT 1").get(owner), group: Array.isArray(b.groups) && b.groups.length > 0,
      email: mail.hasConfirmed(owner) };
  }
  /** Days since a vault-published page last updated, when that's 3 or more (0 otherwise). Hosted GitHub pages rebuild
   *  themselves, so they never go stale; a vault page only updates while Obsidian is open on the owner's computer. */
  function staleDays(owner: string): number {
    const pr = profile(owner); if (!pr?.updated) return 0;
    if (q("SELECT 1 FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(owner)) return 0;
    const d = Math.floor((Date.now() - Date.parse(pr.updated)) / DAY);
    return d >= 3 ? d : 0;
  }
  /** "Unlock more" state from what the hub can see: live visitors and agent drones in the last 7 days, a private layer pushed
   *  in the last 7 days (vault profiles). Hosted GitHub pages have no vault, so AI usage, timeline and private sections don't apply. */
  function unlockStateFor(owner: string): C.UnlockState | null {
    const pr = profile(owner); if (!pr?.handle) return null;
    const wk = new Date(Date.now() - 7 * DAY).toISOString(), hosted = !!q("SELECT 1 FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(owner);
    const live = !!q("SELECT 1 FROM traffic t JOIN traffic_sites s ON s.key=t.key WHERE s.owner=? AND t.ts > ? LIMIT 1").get(owner, wk);
    const agents = !!q("SELECT 1 FROM agents WHERE owner=? AND ts > ? LIMIT 1").get(owner, wk);
    const pv = q("SELECT ts FROM owner_private WHERE owner=?").get(owner) as any;
    return hosted ? { live, agents } : { live, agents, private: !!pv && pv.ts > wk };
  }
  /** the Orpheus fleet for /world and /people (FLEET.md piece 2): listed members only, newest link first; never counts */
  function fleetPublic(): { handle: string; founding: boolean; avatar: string | null; name: string }[] {
    return ORPH.fleetList().flatMap(f => { const pr = profile(f.profileId); return pr?.handle && listed(pr) && !modOf(pr.handle, pr.id) ? [{ handle: pr.handle as string, founding: f.founding, avatar: avatarOf(pr.id), name: String(body(pr).name || "") }] : []; });
  }
  /** a member's avatar URL (the page's photo), or null */
  function avatarOf(id: string): string | null { const pr = profile(id); if (!pr?.handle) return null; const a = body(pr).photos?.avatar; return a ? `/@${pr.handle}/${String(a).replace(/^\.?\//, "")}` : null; }
  /** The owner's connection lights for /settings and the owner bar: GitHub, Obsidian, live visitors, agents, private view, email. */
  function connectionsFor(owner: string): Conn | null {
    const pr = profile(owner); if (!pr?.handle) return null;
    const acct = q("SELECT login, claimed FROM gh_accounts WHERE profile_id=? ORDER BY (claimed IS NULL) DESC LIMIT 1").get(owner) as any;
    const link = q("SELECT login FROM gh_links WHERE profile_id=? ORDER BY ts DESC LIMIT 1").get(owner) as any;
    const hosted = !!acct && !acct.claimed, listed = GH.ghLoginsOf(pr)[0];
    const login: string | undefined = hosted ? acct.login : link?.login || (acct?.claimed && listed && String(acct.login).toLowerCase() === listed ? acct.login : undefined);
    const u = unlockStateFor(owner) || {} as C.UnlockState;
    return { hosted, github: { on: !!login, login, listed: login ? undefined : listed }, obsidian: { on: !hosted, updated: hosted ? undefined : pr.updated },
      live: !!u.live, agents: !!u.agents, private: hosted ? undefined : !!u.private, email: mail.hasConfirmed(owner),
      orpheus: { handle: pr.handle, fleet: (f => f ? { founding: f.founding } : null)(ORPH.fleetOf(owner)) } };
  }
  function nudgeFor(owner: string, hosted: boolean) {
    const hub = (opts.publicUrl || "https://caldera.social").replace(/\/$/, "");
    const st = pageStateFor(owner), n = st && C.nextStep(st);
    if (!n) {   // basics done: one "unlock more" feature instead
      const u = st ? C.unlockChecklist(unlockStateFor(owner) || {}).find(i => !i.done) : undefined; if (!u) return undefined;
      return { label: u.label.toLowerCase(), why: u.why, how: hosted ? "Set it up from your account page" : "Open My profile in Obsidian", url: hosted ? `${hub}/settings#connections` : "obsidian://caldera?open=finish" };
    }
    return { label: n.label.toLowerCase(), why: n.why, how: hosted ? "Do it on your account page" : "Open My profile in Obsidian", url: hosted ? `${hub}/settings#finish` : "obsidian://caldera?open=finish" };
  }

  /** The ONE most valuable missing piece of setup for the daily email: a city first, then live visitors on it, then the
   *  AI agents over it, then Obsidian (journal, notes, private side). Each links to the exact place with the copy-prompt. */
  function setupStepFor(owner: string, hosted: boolean) {
    const pr = profile(owner); if (!pr?.handle) return undefined;
    const u = unlockStateFor(owner) || {};
    return ext.digestSetup({ hosted, hasCity: fs.existsSync(path.join(opts.dataDir, "profiles", pr.handle, "city.html")), hasSites: !!q("SELECT 1 FROM traffic_sites WHERE owner=? LIMIT 1").get(owner),
      live: !!u.live, agents: !!u.agents, account: `${(opts.publicUrl || "https://caldera.social").replace(/\/$/, "")}/settings` });
  }
  /** The reader's own numbers for the daily email (header tiles, "Your week" table, subject). Read-only and cheap: page
   *  views, kudos, follows, check-ins from the database; vault and code counts from their signed manifest's daily entries;
   *  repos from their city; lines of code from the manifest (Obsidian) or the GitHub build's cache (GitHub sign-ups).
   *  Private repos are only ever counted, never named. */
  function youFor(owner: string, pr: any, hosted: boolean): You {
    const h = pr.handle as string, d1 = new Date(Date.now() - DAY).toISOString(), d7 = new Date(Date.now() - 7 * DAY).toISOString();
    const n = (sql: string, ...args: (string | number)[]) => Number((q(sql).get(...args) as any)?.n) || 0;
    const pv = (since: string, city = false) => q(`SELECT COUNT(*) n, COUNT(DISTINCT visitor || substr(ts,1,10)) u FROM page_views WHERE handle=? AND ts > ?${city ? " AND path='city.html'" : ""}`).get(h, since) as any;
    const [p1, p7, pA] = [pv(d1), pv(d7), pv("")], [c1, c7, cA] = [pv(d1, true), pv(d7, true), pv("", true)];
    const fc = followCounts(owner), inc = openRequests(owner).incoming;
    const fromDay = (iso: string) => iso.slice(0, 10), today = new Date().toISOString().slice(0, 10);
    const caldera: You["caldera"] = {
      views: { day: p1.n, week: p7.n, all: pA.n }, visitors: { day: p1.u, week: p7.u, all: pA.u },
      cityViews: cA.n ? { day: c1.n, week: c7.n, all: cA.n } : undefined,
      kudos: { day: n("SELECT COUNT(*) n FROM kudos WHERE recipient=? AND ts > ?", owner, d1), week: n("SELECT COUNT(*) n FROM kudos WHERE recipient=? AND ts > ?", owner, d7), all: n("SELECT COUNT(*) n FROM kudos WHERE recipient=?", owner) },
      followers: { week: inc.filter(r => r.ts > d7).length, all: fc.followers },
      connections: { week: n("SELECT COUNT(*) n FROM friends WHERE a=? AND ts > ? AND COALESCE(kind,'request')<>'founder' AND b IN (SELECT id FROM profiles)", owner, d7), all: fc.friends },
      gravity: { week: n("SELECT COUNT(*) n FROM gravity WHERE recipient=? AND ts > ?", owner, d7) },
      linksIn: C.gardenEnabled() ? n("SELECT COUNT(*) n FROM garden_links WHERE dst_handle=? AND src_handle<>?", h, h) || undefined : undefined,
      messages: { week: (() => { try { return n("SELECT COUNT(*) n FROM msg_messages m JOIN msg_threads t ON t.id=m.thread WHERE (t.a=? OR t.b=?) AND m.sender<>? AND m.ts > ?", owner, owner, owner, d7); } catch { return 0; } })() },
      checkins: { week: n("SELECT COUNT(*) n FROM member_days WHERE owner=? AND day > ?", owner, fromDay(d7)), all: n("SELECT COUNT(*) n FROM member_days WHERE owner=?", owner),
        today: !!q("SELECT 1 FROM member_days WHERE owner=? AND day=?").get(owner, today) },
      updated: pr.updated || undefined };
    // daily entries from the signed manifest: "24h" = yesterday and today (the owner's calendar days), "7 days" = the last 7 days
    const b = body(pr), daily: any[] = (Array.isArray(b.daily) ? b.daily : []).filter((x: any) => typeof x?.date === "string");
    const dayFrom = fromDay(d1), weekFrom = new Date(Date.now() - 6 * DAY).toISOString().slice(0, 10);
    const D = daily.filter(x => x.date >= dayFrom), Wk = daily.filter(x => x.date >= weekFrom);
    const sum = (xs: any[], k: string) => xs.reduce((s0, x) => s0 + (Number(x.counts?.[k]) || 0), 0);
    const has = (k: string) => daily.some(x => typeof x.counts?.[k] === "number");
    const journal = (xs: any[]) => xs.filter(x => x.headline).length;
    const st = b.stats || {};
    const vault: You["vault"] = hosted ? undefined : {
      notes: { day: sum(D, "notes"), week: sum(Wk, "notes") }, journal: { day: journal(D), week: journal(Wk) },
      sessions: has("prompts") ? { day: sum(D, "prompts"), week: sum(Wk, "prompts") } : undefined,
      meetings: sum(Wk, "meetings") || undefined, emails: sum(Wk, "emails") || undefined, docs: sum(Wk, "docs") || undefined,
      totals: { notes: Number(st.notes) || 0, words: Number(st.words) || 0, links: Number(st.links) || 0, activeDays: Number(st.activeDays) || 0 } };
    // repos: from their own city (every repo counted; a name only when the repo is public)
    let code: You["code"];
    const cityRaw = (() => { try { const html = fs.readFileSync(path.join(opts.dataDir, "profiles", h, "city.html"), "utf8");
      const m = html.match(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/); return m ? JSON.parse(m[1]) : null; } catch { return null; } })();
    const repos: any[] = Array.isArray(cityRaw?.districts) ? cityRaw.districts.flatMap((x: any) => Array.isArray(x?.repos) ? x.repos : []).filter((r: any) => r && !r.kind) : [];
    const commitsKnown = has("commits") || repos.length > 0;
    if (commitsKnown) {
      // active = pushed in the last 7 days or commits in GitHub's current week (which restarts on Sunday, so the busiest
      // repo is ranked on this week plus last week)
      const wk = (r: any) => (Number(r.week) || 0) + (Array.isArray(r.weeks) && r.weeks.length > 1 ? Number(r.weeks[r.weeks.length - 2]) || 0 : 0);
      const active = repos.filter(r => (Number(r.week) || 0) > 0 || (typeof r.pushed === "string" && r.pushed > d7)).sort((x, y2) => wk(y2) - wk(x));
      const top = active[0], topPublic = top && top.public === true && !top.locked && !top.priv && typeof top.name === "string" && top.name ? top : undefined;
      const langs: string[] = Array.isArray(b.languages) && b.languages.length ? b.languages.filter((l: unknown) => typeof l === "string") : [...new Set(repos.filter(r => r.public === true && r.language && r.language !== "Other" && r.language !== "Private").map(r => String(r.language)))];
      let lines: NonNullable<You["code"]>["lines"];
      if (has("linesAdded") || has("linesRemoved")) lines = { added: sum(Wk, "linesAdded"), removed: sum(Wk, "linesRemoved"), dayAdded: sum(D, "linesAdded"), dayRemoved: sum(D, "linesRemoved") };
      else if (hosted) { const acct = q("SELECT cache FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(owner) as any;
        let loc: any; try { loc = JSON.parse(acct?.cache || "{}").loc; } catch { loc = undefined; }
        if (loc && typeof loc.added === "number" && Date.parse(loc.at) > Date.now() - 2 * DAY) lines = { added: loc.added, removed: Number(loc.removed) || 0 }; }
      code = { commits: { day: sum(D, "commits"), week: sum(Wk, "commits") }, activeRepos: repos.length ? active.length : undefined, repos: repos.length || undefined,
        top: topPublic ? { name: String(topPublic.name).slice(0, 80), url: typeof topPublic.url === "string" && /^https:\/\//.test(topPublic.url) ? topPublic.url : undefined, week: wk(topPublic) } : undefined,
        languages: langs.slice(0, 6), lines };
    }
    return { caldera, vault, code };
  }

  function digestFor(owner: string, since: string) {
    const pr = profile(owner); if (!pr?.handle) return null;
    const h = pr.handle as string, d1 = new Date(Date.now() - DAY).toISOString(), d7 = new Date(Date.now() - 7 * DAY).toISOString();
    const v1 = q("SELECT COUNT(*) n, COUNT(DISTINCT visitor) u FROM page_views WHERE handle=? AND ts > ?").get(h, since > d1 ? since : d1) as any;   // since the last email, at most a day
    const v7 = q("SELECT COUNT(*) n, COUNT(DISTINCT visitor || substr(ts,1,10)) u FROM page_views WHERE handle=? AND ts > ?").get(h, d7) as any;
    const hosted = !!q("SELECT 1 FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(owner);
    const stale = hosted ? 0 : staleDays(owner);
    const fresh = alerts.forOwner(owner, hosted ? "github" : "obsidian", 20).filter(a => !a.read && a.ts > since).slice(0, 3).map(a => ({ title: a.title, url: `${PUB()}/alerts` }));
    return { alerts: fresh.length ? fresh : undefined, stale: stale || undefined, nudge: stale ? undefined : nudgeFor(owner, hosted), handle: h, name: pr.name, hosted, views24: v1.n, visitors24: v1.u, views7: v7.n, visitors7: v7.u,
      requests: openRequests(owner).incoming.filter(r => r.ts > since).map(r => ({ handle: r.handle || "someone", name: r.name || "", note: r.note, why: whyPair(owner, r.id) })),
      setup: stale ? undefined : setupStepFor(owner, hosted),
      you: youFor(owner, pr, hosted),
      friends: (q("SELECT p.handle, p.name, f.kind, f.why, p.created FROM friends f JOIN profiles p ON p.id=f.b WHERE f.a=? AND f.ts > ? AND COALESCE(f.kind,'request')<>'founder'").all(owner, since) as any[])
        .map(r => ({ handle: r.handle, name: r.name, kind: r.kind, why: r.why, joined: !!r.created && r.created > since })),
      gravity: (q("SELECT p.handle, g.reason FROM gravity g LEFT JOIN profiles p ON p.id=g.sender WHERE g.recipient=? AND g.ts > ?").all(owner, since) as any[]).map(g => ({ handle: g.handle || "friend", reason: g.reason || "" })),
      links: C.gardenEnabled() ? (q("SELECT COUNT(*) n FROM garden_links WHERE dst_handle=? AND src_handle<>?").get(h, h) as any).n : 0,
      invited: q("SELECT p.handle FROM referrals r JOIN profiles p ON p.id=r.invitee WHERE r.inviter=? AND r.ts > ?").all(owner, since) as any[],
      credits: (q("SELECT COALESCE(SUM(delta),0) s FROM ledger WHERE who=? AND reason LIKE 'invited%' AND ts > ?").get(owner, since) as any).s,
      suggestions: suggestFor(owner, 3).map(x => ({ handle: x.handle, name: x.name, why: x.why, joined: !!byHandle(x.handle)?.created && byHandle(x.handle).created > since })),
      kudos: kudosFor(owner, since).map(k => ({ handle: k.from || "someone", name: k.name, emoji: k.emoji })), viewsAll: viewsOf(h),
      intros: B.pendingFor(owner, since).filter(i => i.src !== "home").map(i => ({ handle: i.handle, name: i.name, tag: i.tag })),
      messages: MSG ? MSG.digestFor(owner, since) : undefined,
      ...(() => { if (!FEED) return {}; const n = FEED.noticesFor(owner, since);
        return { lookingFor: FEED.lookingFor(owner, 2), recommends: FEED.recsFor(owner, 2),
          postKudos: n.kudos.map(k => ({ handle: k.from.handle, name: k.from.name, emoji: k.emoji, url: k.url })),
          postWaiting: n.waiting.map(w => ({ handle: w.from.handle, name: w.from.name, text: w.text, kind: w.kind, url: w.url })) }; })() };
  }
  /** The daily email's feed half: bulletin-board and feed posts since the last email (`since`). Never who joined or how
   *  many: the email doesn't talk about the network's size or growth. */
  function networkFor(owner: string, since: string) {
    const s = since;
    const who = (id: string) => { const p = profile(id); return p?.handle && listed(p) ? { handle: p.handle as string, name: String(p.name || "") } : null; };
    const boards = CHAT ? (q("SELECT * FROM chat_posts WHERE status='ok' AND parent IS NULL AND author<>? AND (ts > ? OR last_reply > ?) ORDER BY COALESCE(last_reply, ts) DESC LIMIT 6").all(owner, s, s) as any[])
      .map(p => { const g = CHAT!.nameOf(p.grp), a = who(p.author); return g && a ? { group: p.grp as string, groupName: g, by: a.handle, text: String(p.body || "").replace(/\s+/g, " ").slice(0, 110), replies: Number(p.replies) || 0, url: `${PUB()}/messages/groups/${p.grp}/${p.id}` } : null; })
      .filter(Boolean).slice(0, 3) as { group: string; groupName: string; by: string; text: string; replies: number; url: string }[] : [];
    const posts = (q("SELECT * FROM posts WHERE status='open' AND author<>? AND ts > ? ORDER BY ts DESC LIMIT 10").all(owner, s) as any[])
      .map(r => { const a = who(r.author); if (!a) return null; let f: any = {}; try { f = JSON.parse(r.fields); } catch { /* bad row */ }
        return { by: a.handle, text: sentenceText(a.handle, f), tags: postTags(f).slice(0, 4), comments: (q("SELECT COUNT(*) n FROM post_comments WHERE post=? AND status='ok'").get(r.id) as any).n as number, url: `${PUB()}/feed/p/${r.id}` }; })
      .filter(Boolean).slice(0, 3) as { by: string; text: string; tags: string[]; comments: number; url: string }[];
    return { boards, posts };
  }
  const learnUrl = opts.email?.learnUrl ?? (opts.email?.resendKey && !opts.email?.send ? process.env.LEARN_URL || undefined : undefined);
  /** the daily paper and the other mails of a morning (battlehub.paperMail); bound when the battles are up */
  let paperMail: (owner: string) => "sent" | "wait" | null = () => null;
  const mail = emailer({ paper: owner => { try { return paperMail(owner); } catch { return null; } }, q, seal, unseal, hub: opts.publicUrl || "https://caldera.social", pepper: PRIV_KEY, send: opts.email?.send, resendKey: opts.email?.resendKey, learnUrl, digest: digestFor, network: networkFor, news: opts.email?.schedule ? () => newsToday(q) : undefined, rank: { active: d => ext.digestActive(d), subject: d => ext.digestSubject(d) },
    lastSeen: id => { try { return ((q("SELECT MAX(day) d FROM member_days WHERE owner=?").get(id) as any)?.d as string) || null; } catch { return undefined; } } });
  const CODES = signinCodes(q, e => mail.hashOf(e));   // "Email me a code" (sign-in standard, 2026-10-29)
  if (opts.email?.schedule) mail.schedule();
  // the weekly "What's new" feature email (Growth Engine writes it; featuremail.ts only sends it), on the same switch as the digest
  const FEATURE = featureMail({ q, unseal, held: id => !!paperMail(id), extra: () => NOTIF ? NOTIF.updatesOptIns().map(id => ({ id, to: mail.notifAddr(id) })).filter(x => x.to) : [], hub: opts.publicUrl || "https://caldera.social", hashOf: e => mail.hashOf(e), send: m => mail.sendRaw(m), page: (t, h) => mail.page(t, h) });
  if (opts.email?.schedule) FEATURE.schedule();
  // ---------------------------------------------------------------- the World's battles (battle.ts, battlehub.ts): opt-in, idle, overnight, on the growth tick
  // Kill switch CALDERA_BATTLE=0 (no Battle view, no nights). The battle-report email sends only with CALDERA_BATTLE_EMAIL=1.
  WAR.cap = process.env.CALDERA_BATTLE_CAP === "1";   // spec 11-24 1b/1c, off until Mike's yes
  let CH: ReturnType<typeof challengeHub> | null = null;   // challenge links (challenge.ts), set up after the GitHub preview
  const BATTLE = !GROWTH || opts.battle === false || process.env.CALDERA_BATTLE === "0" ? null : battleHub({ q, hub: opts.publicUrl || "https://caldera.social", postal: POSTAL, now: opts.now,
    // agent-run battles (agentbattle.ts, Studio order cal-product-agent-battles-v1): flag AGENT_BATTLES, allowlist by admin agent-battles-allow
    agent: { tokenOf: r => { const m = /^Bearer\s+(\S+)$/i.exec(String(r.headers.authorization || "")); if (!m) return null;
        const t = q("SELECT owner, name FROM agent_tokens WHERE hash=? AND revoked IS NULL").get(crypto.createHash("sha256").update(m[1]!).digest("hex")) as any;
        if (t) q("UPDATE agent_tokens SET last_used=? WHERE hash=?").run(now(), crypto.createHash("sha256").update(m[1]!).digest("hex")); return t ? { owner: t.owner, name: t.name } : null; },
      names: o => (q("SELECT name FROM agent_tokens WHERE owner=? AND revoked IS NULL ORDER BY created").all(o) as any[]).map(r => String(r.name)),
      track: (r, step, detail, owner) => owner ? upCount(owner, step, detail) : FUNNEL.track(r, step as any, detail), page: v => agentPageHtml(v, { css: PM_CSS + CT_CSS, tag: TEAM_TAG, btn: invBtn, panel: INV_PANEL, js: INV_JS }), card: v => agentCard(v),
      // the agent door (agentdoorhub.ts, Studio order cal-growth-agent-door-v1): one gift building per invited agent, and blocks made in Messages count
      ownHandle: id => { const pr = profile(id); return pr?.handle && !modOf(pr.handle, pr.id) ? pr.handle : null; },
      // open practice (agentopen.ts, cal_agent_net_v1): an outside agent cannot take a member's name or the name of a member's agent
      open: { ipOf: r => ipOf(r), taken: n => { const f = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""); return (q("SELECT handle, name FROM profiles WHERE handle IS NOT NULL").all() as any[]).some(p => f(p.handle) === n || f(p.name) === n) || (q("SELECT name FROM agent_tokens WHERE revoked IS NULL").all() as any[]).some(t => f(t.name) === n && !/^(claude ?code|codex|cursor|copilot|agent)$/i.test(t.name)); } },
      msgBlocked: (a, b) => { try { return !!q("SELECT 1 FROM msg_blocks WHERE blocker=? AND blocked=?").get(a, b); } catch { return false; } },
      gift: (id, key) => { const h = profile(id)?.handle; if (!h) return false; let city: any;
        try { city = JSON.parse(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/.exec(fs.readFileSync(path.join(opts.dataDir, "profiles", h, "city.html"), "utf8"))![1]!); } catch { return false; }
        return !!UPS.gift(id, key, workedOn(city, Date.now()) || topRepo(city)); } },
    challengeOn: (id: string) => !!CH?.canCreate(id),
    challenges: (n, fighting, mark) => CH ? CH.forNight(n, fighting, mark) : { duels: [] },
    growth: GROWTH, members: growthMembers, memberOf: r => memberOf(r), sameOrigin: r => sameOrigin(r), readBody: r => readBody(r), json: (r, s, b) => json(r, s, b), page: (t, h) => mail.page(t, h),
    emailOf: id => {
      const ok = (e: string | null | undefined) => e && !q("SELECT 1 FROM email_suppress WHERE hash=?").get(mail.hashOf(e)) ? e : null;
      const st = mail.status(id); if (st?.confirmed && ok(st.email)) return st.email;
      try { const a = q("SELECT email_sealed FROM email_accounts WHERE profile_id=?").get(id) as any; if (a?.email_sealed) return ok(unseal(a.email_sealed)); } catch { /* no email sign-in */ }
      return null;
    },
    send: m => mail.sendRaw(m), emailOn: () => process.env.CALDERA_BATTLE_EMAIL === "1",
    // the Armory (armory.ts): bell alerts always; the "Armory open" email only with CALDERA_ARMORY_EMAIL=1 (Mike's rule: no email without his OK)
    alertPost: o => { try { alerts.post(o); } catch (e: any) { console.error("[armory] alert", e?.message); } }, unsubAll: id => mail.unsubUrlOf(id), armoryEmailOn: () => process.env.CALDERA_ARMORY_EMAIL === "1",
    lastSeen: id => { try { return ((q("SELECT MAX(day) d FROM member_days WHERE owner=?").get(id) as any)?.d as string) || null; } catch { return undefined; } },
    lands: () => FR ? FR.store.live().map(l => ({ login: l.login })) : [],
    systemPost: (k, t, l) => SYS.systemPost(k, t, l), sysPosted: k => SYS.posted(k)?.post_id || null, png: (svg, w) => toPng(svg, w),
    avatar: id => { const pr = profile(id); const a = pr?.handle ? body(pr).photos?.avatar : null; return a ? `/@${pr.handle}/${String(a).replace(/^\.?\//, "")}` : null; },
    // the battle picture (battlecard.ts): the same public avatar file, read here (no fetch); the TTFs of packages/hub/fonts
    avatarBytes: id => { const pr = profile(id); const a = pr?.handle ? body(pr).photos?.avatar : null; if (!a) return null;
      const dir = path.join(opts.dataDir, "profiles", pr.handle), f = path.resolve(dir, String(a).replace(/^\.?\//, ""));
      if (!f.startsWith(path.resolve(dir) + path.sep)) return null; try { const st = fs.statSync(f); return st.isFile() && st.size <= 1_500_000 ? fs.readFileSync(f) : null; } catch { return null; } },
    cardPng: (svg, w = 1200) => toPng(svg, w, { fontFiles: cardFonts() }),
    promo: (): { title: string; line: string; handle: string; url: string; report: string } | null => { const r: { title: string; line: string; handle: string; href: string; report: string } | null | undefined = POINTS?.promoPick("mail"); return r ? { title: r.title, line: r.line, handle: r.handle, url: r.href, report: r.report } : null; },   // Caldera Points: one live card in the battle mail
    onNight: (n, sh, prior) => { const paid = POINTS?.points.awardNight(n, sh, prior) || []; if (paid.length) console.log(`[points] night ${n}: ${paid.length} awards`); },
    points: (): PointsStore | null => POINTS ? POINTS.points : null, founding: id => !!ORPH.fleetOf(id)?.founding });   // the daily battle summary on the feed (sysposts.ts, defined below; called from the tick, long after start)
  if (GROWTH && BATTLE) { GROWTH.setDyn(() => BATTLE.worldDyn()); GROWTH.setFilm(() => BATTLE.filmNight()); { GROWTH.setPaper(() => BATTLE.paperMorning(), () => BATTLE.launch()); paperMail = BATTLE.paperMail; } }   // the world's day: last night's battles and damage (cal-product-world-dynamic-v1)

  // ---------------------------------------------------------------- Caldera Points (points.ts, promote.ts; LOOP.md part d, phase 1)
  // Seasons are the battle's (battle.ts season(), from the stored launch night); with battles off, from the first battle night.
  const pointsViewer = (req: http.IncomingMessage) => { const ua = String(req.headers["user-agent"] || "");
    return { id: memberOf(req), key: crypto.createHash("sha256").update(ipOf(req) + "|" + ua).digest("base64url").slice(0, 22), bot: !ua || BOT_UA.test(ua) }; };
  const POINTS = process.env.CALDERA_POINTS === "0" ? null : pointsHub({ q, hub: opts.publicUrl || "https://caldera.social", now: opts.now,
    P: pointsStore(q, { now: opts.now, seasonOf: n => { const l = Number(BATTLE?.store.meta("launch")) || lastNight(Date.parse("2026-11-08T12:00:00Z")); return season(n, l); } }),
    memberOf: r => memberOf(r), sameOrigin: r => sameOrigin(r), readBody: r => readBody(r), json: (r, s, b) => json(r, s, b), header: () => siteHeader(),
    profile: id => profile(id), avatar: id => avatarOf(id), viewerOf: pointsViewer, tooMany: (k, m) => tooMany(k, m),
    reposOf: id => { try { const r = q("SELECT login, repos FROM growth_poll WHERE profile=?").get(id) as any; if (!r?.login) return [];
      const own = String(r.login).toLowerCase() + "/";
      return (JSON.parse(r.repos || "[]") as any[]).filter(x => x && !x.fork && !x.archived && String(x.full || "").toLowerCase().startsWith(own))
        .sort((a, b) => (b.stars || 0) - (a.stars || 0) || (b.pushed || 0) - (a.pushed || 0)).map(x => ({ full: String(x.full), stars: Number(x.stars) || 0 })); } catch { return []; } },
    productLink: id => { const pr = profile(id); if (!pr) return null; const b = body(pr);
      const links = (Array.isArray(b.links) ? b.links : []).map((l: any) => Array.isArray(l) ? l[1] : l?.url).filter((u: any) => typeof u === "string" && /^https:\/\//.test(u));
      return links.find((u: string) => { try { return !/(^|\.)(github\.com|caldera\.social)$/i.test(new URL(u).hostname); } catch { return false; } }) || null; },
    alert: o => { try { alerts.post(o); } catch (e: any) { console.error("[points] alert", e?.message); } } });
  (admin as any).points = POINTS;   // admin.js promos | promo-reports
  if (POINTS) { const t = setInterval(() => { try { POINTS.tick(); } catch (e: any) { console.error("[points] tick", e?.message); } }, 10 * 60_000); t.unref?.(); }

  const autoOff = (pr: any) => { const b = body(pr); return b.autoConnectGithub === false || b.autoConnectRepos === false; };
  const circleHooks: { joined?: (id: string) => void; signedIn?: (id: string) => void } = {};
  // new accounts per browser; its counts live in signup_throttle (made further down, before any request)
  const BROWSER = signupLimit({ q, count: (k, ms) => thrCount(k, ms), add: k => thrAdd(k), secure: (opts.publicUrl || "").startsWith("https:") });
  ensureCountExcluded(q);
  const FUNNEL = funnel({ q, ipOf, botUa: BOT_UA });
  const AUTHO = authOutcome({ q, botUa: BOT_UA, vid: r => FUNNEL.vid(r), ownHost: (() => { try { return new URL(opts.publicUrl || "https://caldera.social").host.replace(/^www\./, ""); } catch { return ""; } })() });   // one outcome row per sign-in callback (cal-growth-auth-outcome-v1)
  { const go = () => { try { AUTHO.sweep(); } catch { /* next minute */ } }; setInterval(go, 60_000).unref?.(); }
  /** /world, rendered with its big parts as cached files (cal-product-world-weight-v1) */
  function worldRender(embed: boolean, viewer: string | null): string {
    return worldPage(worldNow(), { embed, frontier: FR ? (() => { try { return { districts: FR.districts(), meta: FR.meta(), fs: FR.claimedSlots() }; } catch (e: any) { console.error("frontier", e?.message); return null; } })() : null, hub: opts.publicUrl || "https://caldera.social", nav: embed ? "" : worldNav(), tools: TOOLS ? TOOLS.mapData() : [], growth: GROWTH ? (() => { try { return GROWTH.worldState("day"); } catch (e: any) { console.error("growth state", e?.message); return null; } })() : null,
      battle: BATTLE ? (() => { try { return BATTLE.state(); } catch (e: any) { console.error("battle state", e?.message); return null; } })() : null,
      fleet: fleetPublic(), viewer, pick: !embed && PICK.has(), split: (k, b) => WORLD_FILES.put(k, b), still: embed ? null : WORLD_FILES.still });
  }
  const WORLD_FILES = worldAssets({ current: () => { worldRender(true, null); worldRender(false, null); STREET.asset(); PICK.asset(); } });
  const WORLD_WATCH = worldWatch({ q, ipOf, now: opts.now });   // how long people watch /world: counts only (cal-day-night-v1)
  const OPT = optOuts({ q, dataDir: opts.dataDir, now: opts.now, alarm: t => opts.onAlarm?.(t, false) });   // the one "may we show or fetch this login?" check (cal-product-public-cities-v1)
  const CAMP = campaigns({ q, now: opts.now, vid: (r, d) => FUNNEL.vidOn(r, d), pageVid: (r, d) => FUNNEL.pageVidOn(r, d),
    team: (r, owner) => { const id = owner || memberOf(r); if (!id) return false; if (q("SELECT 1 FROM count_excluded WHERE profile_id=?").get(id)) return true; const e = memberEmail(id); return !!e && isTestAddress(e); } });
  (admin as any).optout = OPT; (admin as any).campaignStats = (days?: number) => CAMP.stats(days);   // admin.js frontier | campaign-stats
  const REFS = refCounter({ q, ipOf, idOf: h => byHandle(h)?.id || null, memberOf: req => memberOf(req) });   // member link counter (cal-growth-ref-counter-v1)
  // named crawlers and the quote-prefixed Tor agent: refused on /auth/* (scripts with generic agents are only kept out of
  // the counts by looksAutomated, so test clients and health checks still work)
  const AUTH_CRAWLER_UA = /^\\x22|^"|\+https?:\/\/|bot\/|crawler|spider|slurp|externalagent|claudebot|claude-user|claude-searchbot|anthropic-ai|gptbot|chatgpt-user|oai-searchbot|perplexity|bytespider|facebookexternalhit|ahrefs|semrush|mj12|petalsearch|yandex|baiduspider/i;
  // sign-up flows, one shape for every way in (flows.ts); caldera-agg reads them as .flows
  const PUB_HOST = (() => { try { return new URL(opts.publicUrl || "https://caldera.social").host; } catch { return ""; } })();
  const doorOf = (r: http.IncomingMessage, u?: URL) => doorOfRaw(r, u, PUB_HOST);
  const memberEmail = (id: string) => {
    try { const a = q("SELECT email_sealed FROM email_accounts WHERE profile_id=?").get(id) as any; if (a?.email_sealed) return unseal(a.email_sealed); } catch { /* fall through */ }
    try { return mail.suggestion(id)?.email || null; } catch { return null; } };
  const FLOWS = flows({ q, vid: (r) => FUNNEL.vid(r), pageVid: (r) => FUNNEL.pageVid(r), tag: (r) => AUTHO.startDetail(r), emailOf: memberEmail });
  // Caldera x Orpheus tie (tie.ts): the first-value card, once per member, and tie_show / tie_click per day for Growth
  const TIE = tie({ q, botUa: BOT_UA, ipOf, tooMany: (k, m) => tooMany(k, m), memberOf: r => memberOf(r), emailOf: memberEmail,
    founder: () => (opts.founder ? byHandle(String(opts.founder).toLowerCase())?.id : null) || null });
  (admin as any).countExclude = (times: string[], why: string) => excludeCreatedAt(q, times, why, id => { const e = memberEmail(id); return !!e && isTestAddress(e); });   // admin.js count-exclude
  (admin as any).selfVisits = (lines: string[], write: boolean) => excludeSelfVisits(q, lines, FUNNEL.vidFor, write);   // admin.js self-visits
  (admin as any).worldWatch = (days?: number) => WORLD_WATCH.report(days);   // admin.js world-watch
  (admin as any).streetWatch = (days?: number) => STREET.report(days);   // admin.js street-watch
  (admin as any).pickWatch = (days?: number) => PICK.report(days);   // the day counts of /pick
  (admin as any).refStats = (days?: number) => REFS.stats(days);   // admin.js ref-stats
  /** the server's AGENT_BATTLES state: this process's env when set, else what the running hub wrote at start, else "unknown" */
  const agentBattlesFlag = (): string => {
    if (process.env.AGENT_BATTLES !== undefined) return process.env.AGENT_BATTLES === "1" ? "all" : "allowlist";
    try { const v = (q("SELECT v FROM hub_meta WHERE k='agent_battles_flag'").get() as any)?.v; const f = v && JSON.parse(v).flag; if (f === "all" || f === "allowlist") return f; } catch { /* unknown */ }
    return "unknown"; };
  (admin as any).agentBattles = {   // admin.js agent-battles-allow|deny <handle>, agent-battles-stats (counts only)
    allow: (h: string, on: boolean) => { const pr = byHandle(String(h || "").replace(/^@/, "").toLowerCase()); if (!pr || !BATTLE) return { ok: false, error: "no such member, or battles off" };
      BATTLE.agentBattles.store.allow(pr.id, on, Date.now()); return { ok: true, on, allowlist: BATTLE.agentBattles.store.allowCount() }; },
    stats: () => BATTLE ? { flag: agentBattlesFlag(), ...BATTLE.agentBattles.counts(), byPlace: BATTLE.agentBattles.store.placeCounts() } : { error: "battles off" } };
  (admin as any).battleAi = {   // admin.js battle-ai-stats <practice id | YYYY-MM-DD> (caldera_battle_ai_v1): moves and their source event kind, counts only
    stats: (bid: string) => BATTLE ? BATTLE.battleAi.stats(String(bid || "")) : { error: "battles off" }, week: () => BATTLE ? BATTLE.battleAi.week() : { error: "battles off" } };
  (admin as any).agentDoor = {   // admin.js agent-invite-stats | agent-team <handle> on|off | agent-invite-ban <handle> on|off
    stats: () => { if (!BATTLE) return { error: "battles off" }; let on: unknown = "unknown";
      try { on = JSON.parse((q("SELECT v FROM hub_meta WHERE k='agent_invites_flag'").get() as any).v).on; } catch { /* the hub has not started with this build yet */ }
      return { ...BATTLE.agentDoor.stats(), on }; },
    openStats: (days?: number) => BATTLE ? BATTLE.agentDoor.openStats(days) : { error: "battles off" },
    set: (what: "team" | "ban", h: string, on: boolean) => { const pr = byHandle(String(h || "").replace(/^@/, "").toLowerCase()); if (!pr || !BATTLE) return { ok: false, error: "no such member, or battles off" };
      if (what === "team") BATTLE.agentDoor.store.setTeam(pr.id, on, Date.now()); else BATTLE.agentDoor.store.ban(pr.id, on, Date.now()); return { ok: true, [what]: on }; } };
  (admin as any).tieStats = (days?: number) => TIE.stats(days);   // admin.js tie-stats
  // Caldera x Orpheus tie, Part 2 (orpheustie.ts): the handle link, unlink, and the daily fleet feed
  // Founding Fleet window words on the first-value card (Growth Engine 11-24): only while useorpheus.com/api/fleet says open
  const OFFER = fleetOffer(opts.orpheusFetch || fetch, opts.now || Date.now);
  const ORPH = orpheusTie({ q, key: () => opts.orpheusKey ?? process.env.CALDERA_ORPHEUS_TIE_KEY ?? "", fetch: opts.orpheusFetch || fetch, base: opts.orpheusUrl,
    secure: /^https:/.test(opts.publicUrl || ""), memberOf: r => memberOf(r), sameOrigin: r => sameOrigin(r), profile, byHandle, hidden: (pr: any) => !!modOf(pr.handle, pr.id),
    page: (t, h) => mail.page(t, h), tooMany: (k, m) => tooMany(k, m), count: (e, pl) => TIE.count(e, pl), own: id => TIE.own(id),
    view: (res, st, t, inner, js, extra) => signinPage(res, st, t, inner, js, extra), avatar: id => avatarOf(id),
    // Orpheus Dev 12-01 (order 20261201-2346): a profile made inside the tie flow counts as an "orpheus" sign-up in caldera-agg.
    // The link token waits 30 min in its cookie, so a profile created up to 35 min before its first claim was made in this flow.
    onLink: id => { const pr = profile(id), t = pr?.created ? Date.parse(pr.created) : NaN; if (!Number.isNaN(t) && Date.now() - t <= 35 * 60_000) q("INSERT OR IGNORE INTO signup_via (profile_id, via, ts) VALUES (?,?,?)").run(id, "orpheus", new Date().toISOString()); } });
  // the farm judge (Mike 11-24, spec 2026-11-24-caldera-battle-loop section 1): re-judge the last `days` days. Dry run by default;
  // counts only, per member: counted commits before, voided as farm, and the share. apply also writes the season-score shares.
  (admin as any).farmRecount = async (o: { days?: number; apply?: boolean } = {}) => {
    if (!GROWTH) return { ok: false, error: "growth off" };
    const days = Math.max(1, Math.min(90, o.days || 42)), since = Date.now() - days * DAY, G = GROWTH.store, P = GROWTH.poller as any;
    const hOf = (id: string) => String((q("SELECT handle FROM profiles WHERE id=?").get(id) as any)?.handle || id.slice(0, 12));
    const polled = (q("SELECT profile, login FROM growth_poll WHERE login IS NOT NULL AND login != ''").all() as any[]);
    const per: Record<string, { counted: number; voided: number; share: number }> = {};
    for (const r of polled) {
      const before = (q("SELECT COUNT(*) n FROM growth_events WHERE profile=? AND kind='commit' AND ts >= ? AND (void='' OR void='farm')").get(r.profile, since) as any).n;
      if (!before) continue;
      let todo: { repo: string; day: number }[] = [];
      try { todo = await P.retitle({ id: r.profile, login: r.login }, since); } catch (e: any) { console.error("[farm] retitle", hOf(r.profile), e?.message); }
      let newly = 0; for (const t of todo) newly += G.refarm(r.profile, t.repo, t.day, !o.apply).voided;
      const now0 = (q("SELECT COUNT(*) n FROM growth_events WHERE profile=? AND kind='commit' AND void='farm' AND ts >= ?").get(r.profile, since) as any).n;
      const voided = o.apply ? now0 : now0 + newly;   // a dry run: what is voided already plus what this run would void
      per[hOf(r.profile)] = { counted: before, voided, share: Math.round(voided / before * 1000) / 10 };
    }
    let fair: { night: number; id: string; x: number }[] = [];
    if (BATTLE) fair = BATTLE.fairRecount(Math.floor(since / DAY), !!o.apply);
    if (o.apply) GROWTH.recompute();
    return { ok: true, apply: !!o.apply, days, members: per, nights: fair.map(f => ({ night: f.night, h: hOf(f.id), x: f.x })) };
  };
  (admin as any).farmReport = (days = 42) => {
    if (!GROWTH) return [];
    const hOf = (id: string) => String((q("SELECT handle FROM profiles WHERE id=?").get(id) as any)?.handle || id.slice(0, 12));
    return GROWTH.store.farmCounts(Date.now() - Math.max(1, days) * DAY).map(r => ({ h: hOf(r.p), repo: r.repo, voided: r.n }));
  };
  (admin as any).orpheusPull = () => ORPH.pull();   // admin.js orpheus-pull
  (admin as any).orpheusList = () => ORPH.fleetList();   // admin.js orpheus-list
  if (opts.orpheusJob) ORPH.schedule();
  // Agency Super (caldera-signups, src/agencysuper.ts): every account made through a request (email, Google, GitHub)
  // passes FLOWS.ok with created=true, so the click is fixed and the signup postback queued there
  const AS = agencySuper({ q, emailOf: (id) => { try { const a = q("SELECT email_sealed FROM email_accounts WHERE profile_id=?").get(id) as any; return a?.email_sealed ? unseal(a.email_sealed) : null; } catch { return null; } } });
  { const okFn = FLOWS.ok.bind(FLOWS); FLOWS.ok = (r, m, o, cr) => { okFn(r, m, o, cr); AS.attach(r, o, cr); }; }
  AS.start();
  // the post tag (campaign.ts): every door's start, and every account made through a request
  { const st = FLOWS.start.bind(FLOWS); FLOWS.start = (r, m, d) => { st(r, m, d); CAMP.note(r, "claim_start"); }; const okFn = FLOWS.ok.bind(FLOWS); FLOWS.ok = (r, m, o, cr) => { okFn(r, m, o, cr); if (cr) CAMP.note(r, "join", o); }; }
  q("CREATE TABLE IF NOT EXISTS email_clicks (owner TEXT, day TEXT, src TEXT, PRIMARY KEY (owner, day, src))").run();
  // the sign-in standard's shared event names, next to the GitHub funnel steps they mirror
  const AUTH_OF: Record<string, "auth_start" | "auth_ok" | "auth_fail"> = { click: "auth_start", signin: "auth_ok", created: "auth_ok", fail: "auth_fail" };   // click-ext (scripts, crawlers, other sites) is not a start
  const GH = github({ campaign: CAMP, provenLogin: (login, id, back) => { if (!/^\/claim\/[^/]+\/remove/.test(back)) OPT.prove(login, id); }, removalProof: (login, id, back) => FR?.removalProof(login, id, back) || null, battleSettings: id => { try { return BATTLE?.settingsHtml(id) || ""; } catch { return ""; } }, emailPrefs: id => { try { return NOTIF?.panel(id) || ""; } catch { return ""; } }, 
    // Settings > Activity (LOOP e): the season in progress (battle.ts season(); 42 days back when the battles are off)
    activity: GROWTH ? (id => GROWTH.store.activity(id, BATTLE ? BATTLE.seasonStart() : Date.now() - WAR.seasonDays * DAY)) : undefined, firstValue: (o) => FLOWS.firstValue(o), listings: () => LISTINGS, track: (req, step, detail, owner) => { if (step === "auth_replay") return AUTHO.note(req, { skip: true }); FUNNEL.track(req, step, detail); AUTHO.step(req, step, detail, owner); if (step === "created") { REFS.signup(req, owner); JOIN?.signup(req); heroCreated(req); ghBtnCreated(req); }
    if (step === "click") { let u: URL | undefined; try { u = new URL(req.url || "/", "http://x"); } catch { /* none */ } FLOWS.start(req, "github", doorOf(req, u)); } else if (step === "fail") FLOWS.fail(req, "github"); else if (step === "signin" || step === "created") { FLOWS.ok(req, "github", owner, step === "created"); if (step === "created") FLOWS.firstValue(owner); }
    const a = AUTH_OF[step]; if (a) FUNNEL.track(req, a, step === "fail" ? detail : "github"); }, accountOk: ext.githubAccountOk, privateMode: PM, searchPref: { on: searchable, set: (o: string, on: boolean) => q("INSERT OR REPLACE INTO search_prefs VALUES (?,?,?)").run(o, on ? 1 : 0, now()) }, cityPref: CITY_PREF, ppForm: (o: string) => { const pr = profile(o); if (!pr?.handle) return ""; const st = ppState(o); return ppSettings(ppData(pr), st.on, st.show, PUB()); }, q, seal, unseal, accept, erase, dataDir: opts.dataDir, publicUrl: opts.publicUrl || "https://caldera.social", privateUrl: opts.privateUrl,
    json, readBody, allowNewProfile, browserLimit: BROWSER, byHandle, reserved: TAKEN, fetch: opts.githubFetch,
    verifyPublicCity: (id: string, login: string) => !!EMP?.verifyPublicCity(id, login), republishEmail: (id: string) => EMP?.republish(id), connectEmailGitHub: async (id: string, login: string) => !!(await EMP?.connectGitHub(id, login)), emailPageHandle: (id: string) => EMP?.handleOf(id) || null, merge: (from: string, into: string, reason: string) => mergeProfiles(from, into, reason), memberByEmail: (e: string) => memberByEmail(e), freshenMs: opts.githubFetch ? 0 : undefined,
    siteNav: () => siteHeader(),
    owner: { start: (id: string) => startOwner(id), of: (req: http.IncomingMessage) => ownerOf(req), usable: (pr: any) => !modOf(pr.handle, pr.id), bar: (id: string) => { const pr = profile(id); return pr?.handle ? calderaBar(opts.publicUrl || "https://caldera.social", pr.handle, navFor(pr, "private"), undefined, bellFor(id)) : ""; } },
    social: { suggest: suggestFor, openRequests, invitedCount, recordReferral, pageState: pageStateFor, unlockState: unlockStateFor, alerts: { forOwner: (id: string) => alerts.forOwner(id, alertKind(id), 50), markRead: (id: string, ids: string[]) => alerts.markRead(id, ids) }, connections: connectionsFor, friendAct: (me: string, to: string) => friendAct(me, profile(to)), email: { status: mail.status, subscribe: mail.subscribe, unsubscribe: mail.unsubscribe, suggest: mail.suggest, promptFor: mail.promptFor, dismissPrompt: mail.dismissPrompt },
      circle: { people: (id: string) => githubPeople(id), invite: (id: string, login: string) => githubInvite(id, login), signedIn: (id: string) => circleHooks.signedIn?.(id) },
      building: (id: string) => { const pr = profile(id); return { tags: B.tagsOf(pr).map(t => ({ t: t.t, kind: t.kind })), intros: B.pendingFor(id).length }; } } });

  // shared-repo friendships: members who both contributed to the same public GitHub repo become friends (kind "repo")
  const repoJob = ext.repoConnector({
    fetch: opts.githubFetch || fetch, pause: opts.githubFetch ? 0 : 250, log: (...a) => console.error(...a),
    token: () => GH.anyToken(),
    members: () => (q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]).filter(pr => !modOf(pr.handle, pr.id)).map(pr => {
      // verified GitHub accounts only (signed up with it, or linked with proof): a link typed on a page proves nothing
      const logins = new Set<string>();
      for (const r of q("SELECT login FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").all(pr.id) as any[]) if (r.login) logins.add(String(r.login).toLowerCase());
      for (const r of q("SELECT login FROM gh_links WHERE profile_id=?").all(pr.id) as any[]) if (r.login) logins.add(String(r.login).toLowerCase());
      return { id: pr.id as string, handle: pr.handle as string, logins: [...logins].filter(l => /^[a-z0-9][a-z0-9-]{0,38}$/.test(l)), optOut: autoOff(pr),
        privateOk: PM.modeFor(pr) === "show" };   // anonymous/hidden: their private work leaves no public trace, so no private-project link
    }),
    kindOf: (a, b) => (q("SELECT COALESCE(kind,'request') k FROM friends WHERE a=? AND b=?").get(a, b) as any)?.k ?? null,
    tombstoned: (a, b) => !!q("SELECT 1 FROM repo_tombstones WHERE a=? AND b=?").get(...[a, b].sort()),
    connect: (a, b, kind, why) => { befriend(a, b, kind, now(), why); worldCache = null; },
    privateRepos: () => GH.appPrivateRepos(),
    storeCircle: (member, edges) => {
      const t = now(), ins = q("INSERT INTO gh_circle VALUES (?,?,?,?,?) ON CONFLICT(member, login, relation, repo) DO UPDATE SET seen=excluded.seen");
      q("DELETE FROM gh_circle WHERE member=?").run(member);   // each scan is the member's whole circle: replace, don't accumulate
      for (const e of edges.slice(0, 5000)) ins.run(member, e.login, e.relation, e.repo || "", t);
      q("DELETE FROM gh_circle WHERE seen < ?").run(new Date(Date.now() - 90 * DAY).toISOString());   // forget circles not seen for 90 days (members who stopped being scanned)
    },
  });
  /** a member's VERIFIED GitHub logins (their sign-up account, or one linked with proof), never one merely typed on their page */
  const loginsOf = (pr: any): string[] => { const s = new Set<string>();
    for (const r of q("SELECT login FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").all(pr.id) as any[]) if (r.login) s.add(String(r.login).toLowerCase());
    for (const r of q("SELECT login FROM gh_links WHERE profile_id=?").all(pr.id) as any[]) if (r.login) s.add(String(r.login).toLowerCase());
    return [...s].filter(l => /^[a-z0-9][a-z0-9-]{0,38}$/.test(l)); };
  /** Someone just joined (or added their GitHub): connect them with every member who has them in their GitHub circle. */
  function fulfilCircle(id: string): number {
    const pr = profile(id); if (!pr?.handle || autoOff(pr)) return 0;
    const ls = loginsOf(pr); if (!ls.length) return 0;
    const rows = q(`SELECT member, relation, repo FROM gh_circle WHERE login IN (${ls.map(() => "?").join(",")}) AND member<>?`).all(...ls, id) as any[];
    const per = new Map<string, { following: boolean; follower: boolean; repo: string }>();
    for (const r of rows) { const x = per.get(r.member) || { following: false, follower: false, repo: "" }; if (r.relation === "following") x.following = true; else if (r.relation === "follower") x.follower = true; else if (r.repo && !x.repo) x.repo = r.repo; per.set(r.member, x); }
    let n = 0;
    for (const [mid, x] of per) {
      const m = profile(mid); if (!m?.handle || modOf(m.handle, m.id) || autoOff(m)) continue;
      if (q("SELECT 1 FROM repo_tombstones WHERE a=? AND b=?").get(...[mid, id].sort())) continue;
      const cur = (q("SELECT COALESCE(kind,'request') k FROM friends WHERE a=? AND b=?").get(mid, id) as any)?.k;
      const kind = x.repo ? "repo" : "github", rank: Record<string, number> = { founder: 0, github: 1, repo: 2, request: 3, invite: 3 };
      if (cur && (rank[cur] ?? 3) >= rank[kind]!) continue;
      // m.following = m follows the newcomer; m.follower = the newcomer follows m
      const why = x.repo ? x.repo : x.following && x.follower ? "you follow each other on GitHub" : x.following ? `@${m.handle} follows @${pr.handle} on GitHub` : `@${pr.handle} follows @${m.handle} on GitHub`;
      befriend(mid, id, kind, now(), why); n++;
    }
    if (n) worldCache = null;
    return n;
  }
  const lastScan = new Map<string, number>();
  /** scan one member's GitHub circle soon (sign-up, sign-in, a GitHub link added), at most every 6 hours per member */
  function scanSoon(id: string) {
    if (!opts.repoJob || Date.now() - (lastScan.get(id) || 0) < 6 * 3600_000) return; lastScan.set(id, Date.now());
    setTimeout(() => { void repoJob.run({ only: id }).catch(e => console.error("circle scan", e.message)); }, 2000).unref?.();
  }
  circleHooks.joined = (id: string) => { fulfilCircle(id); scanSoon(id); };
  /** "Your GitHub people": circle logins not on Caldera yet, co-contributors first, then mutual follows. Only the member sees it. */
  async function githubPeople(id: string) {
    const members = new Set<string>(); for (const pr of q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]) for (const l of loginsOf(pr)) members.add(l);
    const per = new Map<string, { following: boolean; follower: boolean; repos: string[] }>();
    for (const r of q("SELECT login, relation, repo FROM gh_circle WHERE member=?").all(id) as any[]) {
      if (members.has(r.login)) continue;
      const x = per.get(r.login) || { following: false, follower: false, repos: [] };
      if (r.relation === "following") x.following = true; else if (r.relation === "follower") x.follower = true; else if (r.repo && !x.repos.includes(r.repo)) x.repos.push(r.repo);
      per.set(r.login, x);
    }
    const rank = (x: { following: boolean; follower: boolean; repos: string[] }) => x.repos.length ? 0 : x.following && x.follower ? 1 : x.following ? 2 : 3;
    const list = [...per].sort((a, b) => rank(a[1]) - rank(b[1]) || a[0].localeCompare(b[0])).slice(0, 60);
    const month = new Date(Date.now() - 30 * DAY).toISOString();
    return Promise.all(list.map(async ([login, x], i) => ({ login, avatar: `https://avatars.githubusercontent.com/${encodeURIComponent(login)}?s=64`, url: `https://github.com/${encodeURIComponent(login)}`,
      relation: x.repos.length ? `works on ${x.repos[0]}` : x.following && x.follower ? "you follow each other" : x.following ? "you follow them" : "follows you",
      invited: !!q("SELECT 1 FROM invites_sent WHERE login=? AND ts > ?").get(login, month),
      canEmail: i < 25 ? !!(await repoJob.publicEmail(login)) : false })));   // only a yes/no: the address itself is never kept
  }
  /** Email one of your GitHub people an invite: only to the PUBLIC email on their GitHub profile, within the caps. */
  async function githubInvite(id: string, raw: string): Promise<string> {
    const login = String(raw || "").toLowerCase(); const pr = profile(id); if (!pr?.handle) throw new Error("Publish your page first.");
    const rel = q("SELECT relation, repo FROM gh_circle WHERE member=? AND login=?").all(id, login) as any[];
    if (!rel.length) throw new Error(`@${login} isn't in your GitHub circle.`);
    const to = await repoJob.publicEmail(login); if (!to) throw new Error(`@${login} has no public email on GitHub. Copy your invite link instead.`);
    const repo = rel.find(r => r.relation === "repo" && r.repo)?.repo, fol = rel.some(r => r.relation === "following"), fer = rel.some(r => r.relation === "follower");
    const why = repo ? `you both work on ${repo}` : fol && fer ? "you follow each other on GitHub" : fol ? `@${pr.handle} follows you on GitHub` : `you follow @${pr.handle} on GitHub`;
    return mail.sendInvite({ inviter: id, inviterName: pr.name || "", inviterHandle: pr.handle, login, to, why, link: `${PUB()}/i/${encodeURIComponent(pr.handle)}${refParam(pr.handle, "?")}` });
  }
  circleHooks.signedIn = (id: string) => scanSoon(id);
  (admin as any).repoConnect = (o: { dry?: boolean } = {}) => repoJob.run(o);
  if (opts.repoJob) { const t0 = setTimeout(function tick() { void repoJob.run().catch(e => console.error("repo-connect", e.message)); const t = setTimeout(tick, 6 * 3600_000); t.unref?.(); }, 5 * 60_000); t0.unref?.(); }

  // what people are building: tags from public GitHub signals, People search, shared-tag suggestions, double opt-in intros
  const B = building({ ext, q, now, profile, byHandle, body, listed, modOf, areFriends, befriend: (a, b, k, ts, why) => befriend(a, b, k, ts, why),
    memberOf: r => memberOf(r), sameOrigin: r => sameOrigin(r), authed: r => authed(r), readBody: r => readBody(r), json: (r, s, b) => json(r, s, b),
    siteHeader: cur => siteHeader(cur), loginsOf: pr => loginsOf(pr), fetch: opts.githubFetch || fetch, llmKey: opts.llmKey, token: () => GH.anyToken(), tokenOf: id => GH.tokenOf(id), pause: opts.githubFetch ? 0 : 400,
    privateLangs: h => { const cty = publicCityOf(h); return (cty?.districts || []).flatMap((d: any) => d.repos || []).filter((r: any) => r.locked && r.language).map((r: any) => String(r.language)).slice(0, 20); },
    onChange: () => { worldCache = null; } });
  { const j0 = circleHooks.joined, s0 = circleHooks.signedIn;
    circleHooks.joined = (id: string) => { j0?.(id); B.tagSoon(id, !!opts.tagJob); };
    circleHooks.signedIn = (id: string) => { s0?.(id); B.tagSoon(id, !!opts.tagJob); }; }
  (admin as any).tags = (o: { dry?: boolean; only?: string } = {}) => B.job.run(o);
  (admin as any).land = (o: { dry?: boolean; only?: string } = {}) => LANDJOB.run(o);
  if (opts.landJob) LANDJOB.schedule();
  (admin as any).growth = GROWTH;
  (admin as any).battle = BATTLE;
  (admin as any).seal = seal;   // tests and operator scripts
  (admin as any).growthMembers = growthMembers;
  if (GROWTH && opts.growthJob) GROWTH.schedule();
  if (opts.tagJob) B.schedule();

  // ---------------------------------------------------------------- the owner, signed in on their own browser
  // A one-time link from the plugin (or the GitHub sign-in cookie for hosted profiles) marks this browser as the owner's,
  // so their public page offers a way back to the private view. Only token hashes are stored.
  const reqCookies = (req: http.IncomingMessage) => Object.fromEntries(String(req.headers.cookie || "").split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf("="); return i < 0 ? [c, ""] : [c.slice(0, i), (() => { try { return decodeURIComponent(c.slice(i + 1)); } catch { return ""; } })()]; }));
  const OWN_COOKIE = "cal_own", OWN_AGE = 365 * 86400;
  const ownCookie = (val: string, maxAge: number) => `${OWN_COOKIE}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${(opts.publicUrl || "").startsWith("https:") ? "; Secure" : ""}`;
  function ownerLink(owner: string): string {
    const code = crypto.randomBytes(24).toString("base64url");
    q("DELETE FROM owner_links WHERE expires < ?").run(Date.now());
    q("INSERT INTO owner_links VALUES (?,?,?)").run(hashToken(code), owner, Date.now() + 5 * 60_000);
    return `${(opts.publicUrl || "").replace(/\/$/, "")}/v1/own?c=${encodeURIComponent(code)}`;
  }
  /** Is this request from the owner of `handle`? Returns the bar's "back to private" target, or null. */
  /** public towers of a member's city with claimed upgrade floors (bshare.ts) */
  const towersOf = (pr: any): Tower[] => { try {
    const html = fs.readFileSync(path.join(opts.dataDir, "profiles", pr.handle, "city.html"), "utf8");
    const m = html.match(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/); if (!m) return [];
    const extra: Record<string, number> = {}; for (const u of UPS.claimed(pr.id)) if (u.kind === "floor" && u.repo) extra[u.repo] = (extra[u.repo] || 0) + 1;
    return towers(JSON.parse(m[1]), extra); } catch { return []; } };
  const MEET = meetupStore(q);
  const OWS = owStore(q as any);
  // Daily upgrades (upgrades.ts, ret-caldera-daily-upgrade-claim): one per member per day they push public work
  const UPS = upgradeStore(q as any);
  const upCount = (owner: string, step: string, detail: string) => { try { q("INSERT OR IGNORE INTO funnel_events VALUES (?,?,?,?,?)").run(funnelDay(), "up:" + owner.slice(-12), step, detail.slice(0, 40), now()); } catch { /* counting never breaks a run */ } };
  const upRun = () => { let n = 0; const day = funnelDay();
    for (const g of q("SELECT DISTINCT g.profile_id id, p.handle FROM gh_accounts g JOIN profiles p ON p.id=g.profile_id WHERE g.claimed IS NULL").all() as any[]) { try {
      const html = fs.readFileSync(path.join(opts.dataDir, "profiles", g.handle, "city.html"), "utf8");
      const m = html.match(/<script type="application\/json" id="city-data">([\s\S]{1,3000000}?)<\/script>/); if (!m) continue;
      const u = UPS.earn(g.id, day, workedOn(JSON.parse(m[1]), Date.now())); if (u) { n++; upCount(g.id, "ret_upgrade_pending", u.kind); }
    } catch { /* no city yet */ } }
    return n; };
  { const t = setInterval(() => { try { const n = upRun(); if (n) console.log(`[upgrades] ${n} earned`); } catch (e: any) { console.error("[upgrades]", e?.message); } }, 3600_000); (t as any).unref?.(); }
  const PUB = () => (opts.publicUrl || "https://caldera.social").replace(/\/$/, "");
  /** The alerts bell for a signed-in member (owner bar, or the member bar on someone else's page). */
  const alertKind = (owner: string): "github" | "obsidian" => hostedOf(owner) ? "github" : "obsidian";
  function bellFor(owner: string | null | undefined): string {
    if (!owner || !profile(owner)?.handle) return "";
    const rows = alerts.forOwner(owner, alertKind(owner), 20), upTo = rows.reduce((m, a) => a.ts > m ? a.ts : m, "");
    return (MSG ? MSG.iconFor(owner) : "") + bellHtml(PUB(), rows, upTo ? `${PUB()}/v1/alerts/seen?t=${encodeURIComponent(alerts.seenToken(owner, upTo))}` : "");
  }
  /** Extra signed-in header controls (e.g. Messages), registered by other modules. */
  const headerItems: HeaderItem[] = [];
  const ago = (iso: string) => { const mn = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    return mn < 1 ? "just now" : mn < 60 ? `${mn}m ago` : mn < 2880 ? `${Math.floor(mn / 60)}h ago` : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
  function headerViewer(id: string | null): HeaderViewer | null {
    const pr = id ? profile(id) : null; if (!pr?.handle) return null;
    const av = body(pr).photos?.avatar, rows = alerts.forOwner(pr.id, alertKind(pr.id), 20), upTo = rows.reduce((m, a) => a.ts > m ? a.ts : m, "");
    const cn = connectionsFor(pr.id);
    return { handle: pr.handle, name: pr.name || "", avatar: av ? `${PUB()}/@${pr.handle}/${String(av).replace(/^\.?\//, "")}` : undefined,
      conn: cn ? { github: cn.github.on, obsidian: cn.obsidian.on } : undefined, unread: rows.filter(a => !a.read).length,
      alerts: rows.map(a => ({ title: a.title, when: ago(a.ts), read: !!a.read, pinned: !!a.pinned, href: `${PUB()}/alerts#a-${a.id}` })),
      seenUrl: upTo ? `${PUB()}/v1/alerts/seen?t=${encodeURIComponent(alerts.seenToken(pr.id, upTo))}` : undefined,
      msgs: unreadMsgs(pr.id), feedNew: FEED ? FEED.newFor(pr.id) : 0, badgeToken: badgeToken(pr.id) };
  }
  /** One badge token per member, reused for 6 of its 12 hours: the header reads the same on every page. */
  const badgeToks = new Map<string, { t: string; until: number }>();
  /** the token kind: a new name retires every badge token issued before it (11-25: tokens copied from a log search were rotated) */
  const BADGE_KIND = "badges2";
  function badgeToken(id: string): string {
    const c0 = badgeToks.get(id); if (c0 && c0.until - Date.now() > 6 * 3600_000) return c0.t;
    const t = actToken(id, BADGE_KIND, 12 * 3600_000); badgeToks.set(id, { t, until: Date.now() + 12 * 3600_000 });
    if (badgeToks.size > 5000) for (const [k, v] of badgeToks) if (v.until < Date.now() + 6 * 3600_000) badgeToks.delete(k);
    return t;
  }
  /** Unread direct messages and the first few senders: the header badge and strip, and /v1/me/badges. */
  function unreadMsgs(id: string): { unread: number; from: string[]; groups: number } {
    const groups = CHAT ? CHAT.unreadTotal(id) : 0;
    if (!MSG) return { unread: 0, from: [], groups };
    const n = MSG.unreadFor(id); return { unread: n, from: n ? MSG.inbox(id).filter((x: any) => x.unread && x.handle).slice(0, 3).map((x: any) => x.handle) : [], groups };
  }
  /** THE header for one request on the public site: who is looking, and whether this is their own profile or city. */
  function headerFor(req: http.IncomingMessage, pathname: string): { header: string; signedIn: boolean } {
    const me = memberOf(req);
    if (me) try { memberSession(req, me); } catch { /* never break a page */ }   // session_return (order caldera-follow-button)
    if (me && FEED && currentFor(pathname) === "feed") try { FEED.markSeen(me); } catch { /* never break a page */ }   // opening the feed clears its count
    const viewer = headerViewer(me);
    const pm = pathname.match(/^\/@([a-z0-9-]+)(\/.*)?$/), h = pm ? pm[1] : "";
    let own = null as any;
    if (viewer && h && viewer.handle === h) {
      const rel = ((pm![2] || "/").slice(1) || "index.html").replace(/\/$/, "/index.html"), nav = ownerBar(req, h, rel);
      if (nav) { const pr = byHandle(h), hosted = pr ? hostedOf(pr.id) : false;
        own = { view: "public", publicHref: nav.publicHref, privateHref: hosted ? undefined : nav.privateHref, privateExternal: nav.privateExternal, stale: nav.stale };
        if (rel === "city.html" && pr && privateCityOf(pr.id)) {   // the owner's city opens private; Public shows what visitors see
          const pubV = (() => { try { return new URL(req.url || "/", "http://hub").searchParams.get("view") === "public"; } catch { return false; } })();
          own = { ...own, view: pubV ? "public" : "private", publicHref: `${PUB()}/@${h}/city.html?view=public`, privateHref: `${PUB()}/@${h}/city.html`, privateExternal: false, stale: pubV ? own.stale : undefined }; } }
    }
    const items = me && viewer ? headerItems.map(f => { try { return f(me); } catch { return ""; } }).filter(Boolean) : [];
    const header = appHeader({ hub: PUB(), current: currentFor(pathname), viewer, own, items,
      signinHref: h && byHandle(h) ? `${PUB()}/signin?h=${encodeURIComponent(h)}` : `${PUB()}/signin`,
      joinHref: h && byHandle(h) ? `${PUB()}/join?tp=header&from=${encodeURIComponent(h)}` : `${PUB()}/join?tp=header` });
    // Add Caldera to your home screen (order caldera-add-to-home-screen, 12-04): a member's 2nd visit or later, hub pages only
    // (member pages under /@ may be sandboxed), once: a dismiss or an install ends it for good
    const a2 = me && viewer && !pm && a2hsDue(me) ? A2_HTML + `<style>${A2_CSS}</style><script>${A2_JS}</script>` : "";
    // signed-out people on a member's page or city: sign-up buttons on the first screen (never crawlers, members or the owner)
    const mfPage = !me && !viewer && h && req.method === "GET" ? memberFirstPage(pathname) : "", ua = String(req.headers["user-agent"] || "");
    const mf = mfPage && ua && !BOT_UA.test(ua) && !/[?&]caldera=owner(&|$)/.test(req.url || "") && byHandle(h) ? memberFirst({ hub: PUB(), handle: h, page: mfPage, inApp: inAppBrowser(ua) }) : "";
    return { header: (mf ? header.replace("</header>", () => "</header>" + mf) : header) + a2, signedIn: !!viewer };
  }
  function a2hsDue(id: string): boolean {
    try { const v = q("SELECT prev FROM home_visits WHERE profile_id=?").get(id) as any; if (!v || v.prev == null) return false;
      return !(q("SELECT 1 FROM a2hs WHERE profile_id=? AND (done IS NOT NULL OR COALESCE(shown,0) > 0)").get(id));   // prompt once
    } catch { return false; }
  }
  /** The owner nav for `handle` (same switch + account menu on the public page and the private address), or null. */
  function navFor(pr: any, current: "public" | "private", rel = "index.html", stale?: number): OwnerNav {
    const h = pr.handle as string, sub = rel === "index.html" ? "" : rel, priv = privateFor(h), hosted = hostedOf(pr.id);
    const privateHref = priv ? priv + sub : hosted ? `${PUB()}/settings` : "obsidian://caldera?open=private";
    const cn = connectionsFor(pr.id);
    return { handle: h, current, publicHref: `${PUB()}/@${h}/${sub}`, privateHref, privateExternal: !priv && !hosted, signout: `${PUB()}/signout?h=${encodeURIComponent(h)}`, stale,
      settings: `${PUB()}/settings`, conn: cn ? { github: cn.github.on, obsidian: cn.obsidian.on } : undefined,
      note: priv ? "Private view opens your private address (your Tailscale devices only)." : hosted ? "Private view is your settings page." : "Private view opens Caldera in Obsidian on this computer." };
  }
  /** Is this request from the owner of `handle`? Returns their nav for the public page, or null. */
  function ownerBar(req: http.IncomingMessage, handle: string, rel = "index.html"): OwnerNav | null {
    const pr = byHandle(handle); if (!pr) return null;
    const t = reqCookies(req)[OWN_COOKIE];
    let mine = !!t && !!q("SELECT 1 FROM owner_sessions WHERE token_hash=? AND owner=? AND expires > ?").get(hashToken(t), pr.id, Date.now());
    if (!mine) { const a = GH.account(req); if (a && !a.claimed && a.profile_id === pr.id) mine = true; }
    if (!mine) return null;
    FUNNEL.seen(pr.id, "site");
    return navFor(pr, "public", rel, staleDays(pr.id) || undefined);
  }

  // ---------------------------------------------------------------- owner sign-in from any device (/signin)
  // Three ways in, each ending in the same owner cookie: a one-time email link (only to the page's confirmed summary
  // address), GitHub (hosted profiles), or a 6-character code shown here and approved from the owner's Obsidian.
  const startOwner = (owner: string) => { const t = crypto.randomBytes(32).toString("hex");
    q("DELETE FROM owner_sessions WHERE expires < ?").run(Date.now());
    q("INSERT INTO owner_sessions VALUES (?,?,?,?)").run(hashToken(t), owner, now(), Date.now() + OWN_AGE * 1000); return ownCookie(t, OWN_AGE); };
  const tries = new Map<string, { n: number; reset: number }>();
  const tooMany = (key: string, max: number, windowMs = 3600_000) => { const t = Date.now(); let b = tries.get(key);
    if (!b || b.reset < t) { b = { n: 0, reset: t + windowMs }; tries.set(key, b); } if (tries.size > 20_000) tries.clear(); return ++b.n > max; };
  // Sign-up email throttle that survives restarts (Nov 4: "Your Caldera sign-up link" went 2+ times to 44 addresses in
  // 14 days, up to 15 a day to one; the in-memory caps above reset on every deploy, and the senders rotate IPs inside
  // a /24). Keys: "a:<email hash>" per address, "n:<subnet>" per /24 (IPv6 /48).
  q("CREATE TABLE IF NOT EXISTS signup_throttle (k TEXT, ts INTEGER)").run();
  q("CREATE INDEX IF NOT EXISTS signup_throttle_k ON signup_throttle(k, ts)").run();
  const thrCount = (k: string, ms: number) => (q("SELECT COUNT(*) n FROM signup_throttle WHERE k=? AND ts>?").get(k, Date.now() - ms) as any).n as number;
  const thrAdd = (k: string) => { q("INSERT INTO signup_throttle VALUES (?,?)").run(k, Date.now()); if (Math.random() < 0.02) q("DELETE FROM signup_throttle WHERE ts < ?").run(Date.now() - 2 * 86400_000); };
  const subnetOf = (ip: string) => ip.includes(":") ? ip.split(":").slice(0, 3).join(":") : ip.split(".").slice(0, 3).join(".");
  /** junk user agents seen hammering the sign-up form (quoted UA strings, 2005-era browsers, scanners) */
  const junkUA = (ua: string) => !ua || /"|SQLSpider|Camino|BonEcho|Arora|PPC Mac|Windows NT 5\.|curl\/|python-|Go-http/i.test(ua);
  const PAIR_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const pairCode = () => Array.from(crypto.randomBytes(6), x => PAIR_ABC[x % PAIR_ABC.length]).join("");
  const normCode = (c: unknown) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const signinPage = (res: http.ServerResponse, status: number, title: string, inner: string, script = "", extra: Record<string, string | string[]> = {}) => {
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer", ...extra });
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} - Caldera</title><meta name="robots" content="noindex">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap">
<link rel="stylesheet" href="/assets/theme.css"><link rel="stylesheet" href="/assets/site.css"><style>
.si{max-width:560px;margin:0 auto;padding:32px 16px 64px}.si h1{font-family:'Source Serif 4',Georgia,serif;font-size:1.9rem;margin:.2em 0 .3em}.si .lede{color:var(--text-muted,#9A9AA6);margin:0 0 18px}
.si .card{background:var(--bg-raised,#232327);border:1px solid var(--line,#2A2A2E);border-radius:12px;padding:16px 18px;margin:14px 0}.si .card h2{font-size:1.05rem;margin:0 0 4px}.si .mut{color:var(--text-muted,#9A9AA6);font-size:.93em}
.si input[type=email]{width:100%;box-sizing:border-box;background:var(--bg,#1C1C1F);color:inherit;border:1px solid var(--line,#2A2A2E);border-radius:8px;padding:10px 12px;font:inherit;margin:8px 0 10px}
.si .code{font:500 2rem/1.2 'IBM Plex Mono',monospace;letter-spacing:.18em;padding:10px 0}.si .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.si button.btn{cursor:pointer}
${FLEET_TOKENS}
${FLEET_LINK_CSS}</style></head>
<body>${siteHeader("/signin")}<main class="si">${inner}</main><footer class="footer"><span>&copy; 2026 mjonesone, LLC</span><span><a href="/guide">Guide</a> &middot; <a href="/privacy">Privacy</a> &middot; <a href="/terms">Terms</a></span></footer>${script ? `<script>${script}</script>` : ""}<script src="/assets/site.js" defer></script></body></html>`);
  };
  const hostedOf = (owner: string) => !!q("SELECT 1 FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(owner);
  /** The profile this browser is signed in as (owner cookie), if any. */
  function ownerOf(req: http.IncomingMessage): string | null {
    const t = reqCookies(req)[OWN_COOKIE]; if (!t) return null;
    return (q("SELECT owner FROM owner_sessions WHERE token_hash=? AND expires > ?").get(hashToken(t), Date.now()) as any)?.owner || null;
  }
  // ---------------------------------------------------------------- views and kudos
  /** The Caldera member signed in on this browser: an owner cookie (any page) or a GitHub sign-up's session. */
  function memberOf(req: http.IncomingMessage): string | null {
    const o = ownerOf(req); if (o && profile(o)) { FUNNEL.seen(o, "site"); return o; }
    // a GitHub sign-in counts even after the page moved into Obsidian ("claimed"): the account then points at the member's
    // vault page, and web features (messages, kudos, follows) are hub-side, so no vault key is needed (Mike 2026-10-29: a
    // member who moved to Obsidian signed in with GitHub, landed on /me, but Messages kept sending her to sign in)
    const a = GH.account(req), id = a && a.profile_id && profile(a.profile_id) ? a.profile_id : null; if (id) FUNNEL.seen(id, "site"); return id;
  }
  /** Views as people count them: one per visitor per day, bots and the owner's own visits never recorded. */
  const viewsOf = (handle: string, since = "") => (q("SELECT COUNT(DISTINCT visitor || substr(ts,1,10)) n FROM page_views WHERE handle=? AND ts > ?").get(handle, since) as any).n as number;
  const tallyOf = (id: string): [string, number][] => { const rows = q("SELECT kind, COUNT(*) n FROM kudos WHERE recipient=? GROUP BY kind").all(id) as any[];
    return Object.keys(KUDOS).map(k => [k, rows.find(r => r.kind === k)?.n || 0] as [string, number]); };
  /** the member's GitHub login for the README card: the verified link first, then the account their page lists; never the Caldera handle */
  const linkedGh = (pr: any): string => { const okL = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(v) ? v : "";
    try { const l = okL((q("SELECT login FROM gh_links WHERE profile_id=? ORDER BY ts DESC LIMIT 1").get(pr.id) as any)?.login); if (l) return l; } catch {}
    try { return okL(GH.ghLoginsOf(pr)[0]); } catch { return ""; } };
  /** README card done (MB order 12-11): the badge is on the member's GitHub. hub_meta rb_done:<profile id> = {on, ts, via}.
   *  Two signals: GitHub's image proxy (camo) fetched /v1/badge/<handle>.svg, or the linked login's profile README links it
   *  (raw README fetched in the background, at most every 6 h; a done state is checked again once a day and cleared only if the README no longer has it). */
  const scDone = (id: string): boolean => { try { return !!q("SELECT 1 FROM hub_meta WHERE k=?").get("sc_done:" + id); } catch { return false; } };
  const scMark = (id: string) => { try { if (!scDone(id)) q("INSERT INTO hub_meta VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run("sc_done:" + id, JSON.stringify({ ts: Date.now() })); } catch { /* best effort */ } };
  const sbDone = (id: string): boolean => { try { return !!q("SELECT 1 FROM hub_meta WHERE k=?").get("sb_done:" + id); } catch { return false; } };
  const sbMark = (id: string) => { try { if (!sbDone(id)) q("INSERT INTO hub_meta VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run("sb_done:" + id, JSON.stringify({ ts: Date.now() })); } catch { /* best effort */ } };
  const RB_TTL = 6 * 3600_000, RB_DONE_TTL = 24 * 3600_000, rbBusy = new Set<string>();
  const rbGet = (id: string): { on: boolean; ts: number; via?: string } | null => { try { const v = (q("SELECT v FROM hub_meta WHERE k=?").get("rb_done:" + id) as any)?.v; return v ? JSON.parse(v) : null; } catch { return null; } };
  const rbSet = (id: string, on: boolean, via: string) => { try { q("INSERT INTO hub_meta VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run("rb_done:" + id, JSON.stringify({ on, ts: Date.now(), via })); } catch {} };
  const rbHas = (text: string, handle: string) => { const t = text.toLowerCase(), h = handle.toLowerCase(); return t.includes(`/v1/badge/${h}.svg`) || t.includes(`caldera.social/c/${h}?tp=badge`); };
  const rbCheck = async (id: string, handle: string, login: string) => {
    if (rbBusy.has(id)) return; rbBusy.add(id);
    try { const r = await (opts.githubFetch || fetch)(`https://raw.githubusercontent.com/${login}/${login}/HEAD/README.md`, { signal: AbortSignal.timeout(8000) } as any);
      const prev = rbGet(id);
      if (r.ok) { const has = rbHas(await r.text(), handle); if (has || !(prev?.on && prev.via === "camo")) rbSet(id, has, has ? "readme" : prev?.on ? "removed" : "readme"); }
      else if (r.status === 404 && !(prev?.on && prev.via === "camo")) rbSet(id, false, "no-readme");
      else if (prev) rbSet(id, prev.on, prev.via || "");   // GitHub down: keep the state, wait for the next window
    } catch { /* network: try again on a later view */ } finally { rbBusy.delete(id); }
  };
  const readmeDone = (pr: any, login: string): boolean => {
    const st = rbGet(pr.id), age = st ? Date.now() - st.ts : Infinity;
    if (login && age > (st?.on ? RB_DONE_TTL : RB_TTL)) void rbCheck(pr.id, pr.handle, login);
    return !!st?.on;
  };
  const barSocial = (pr: any, owner: boolean): BarSocial => { const b = body(pr); if (owner) NPUSH.count(pr.id, "ret_push_optin_view", NPUSH.isOn(pr.id) ? "on" : "off"); const gh = owner ? linkedGh(pr) : undefined; return { invited: owner ? invitedCount(pr.id) : 0, sc: owner ? scDone(pr.id) : undefined, gh, rb: owner ? readmeDone(pr, gh || "") : undefined, nb: owner ? NPUSH.isOn(pr.id) : undefined, views: viewsOf(pr.handle), showViews: b.showViews !== false, tally: tallyOf(pr.id), owner, counts: followCounts(pr.id),
    name: /^untitled$/i.test(String(b.name || "").trim()) ? "" : String(b.name || "").trim(), avatar: b.photos?.avatar ? `/@${pr.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null }; };
  /** One kudos per sender per recipient per (UTC) day; members only; never to yourself. */
  function sendKudos(sender: string, to: any, kind: string, page = ""): { status: number; body: any } {
    if (!KUDOS[kind]) return { status: 400, body: { error: "pick one of: " + Object.keys(KUDOS).join(", ") } };
    if (!to?.handle || modOf(to.handle, to.id)) return { status: 404, body: { error: "unknown profile" } };
    if (to.id === sender) return { status: 400, body: { error: "That's your own page." } };
    if (tooMany("kudos:" + sender, 60)) return { status: 429, body: { error: "That's a lot of kudos for one hour. Try again later." } };
    const day = new Date().toISOString().slice(0, 10);
    const r = q("INSERT OR IGNORE INTO kudos VALUES (?,?,?,?,?,?)").run(sender, to.id, kind, now(), day, String(page).slice(0, 120));
    if (!r.changes) return { status: 409, body: { error: `You already sent @${to.handle} kudos today.`, tally: tallyOf(to.id) } };
    return { status: 200, body: { ok: true, sent: kind, tally: tallyOf(to.id) } };
  }
  const kudosFor = (id: string, since: string) => (q("SELECT k.kind, k.ts, k.page, p.handle, p.name FROM kudos k LEFT JOIN profiles p ON p.id=k.sender WHERE k.recipient=? AND k.ts > ? ORDER BY k.ts DESC LIMIT 50").all(id, since) as any[])
    .map(r => ({ kind: r.kind, emoji: KUDOS[r.kind] || "", from: r.handle || null, name: r.name || "", ts: r.ts, page: r.page || "" }));

  // ---------------------------------------------------------------- inline kudos + friends on hosted pages
  // Hosted pages are sandboxed (no cookies), so a signed-in member's page carries a short-lived action token instead:
  // HMAC over viewer + page owner + expiry. /v1/act accepts only that token, only for that page's owner.
  const ACT_TTL = 2 * 3600_000;
  const actMac = (p: string) => crypto.createHmac("sha256", PRIV_KEY).update("act:v1:" + p).digest("base64url");
  const actToken = (viewer: string, handle: string, ttl = ACT_TTL) => { const p = Buffer.from(JSON.stringify({ v: viewer, h: handle, x: Date.now() + ttl })).toString("base64url"); return p + "." + actMac(p); };
  function readAct(t: unknown): { v: string; h: string } | null {
    const [p, sig] = String(t || "").split("."); if (!p || !sig || p.length > 400) return null;
    const want = Buffer.from(actMac(p)), got = Buffer.from(sig);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
    try { const o = JSON.parse(Buffer.from(p, "base64url").toString("utf8")); return typeof o.v === "string" && typeof o.h === "string" && o.x > Date.now() ? { v: o.v, h: o.h } : null; } catch { return null; }
  }
  /** Where `me` stands with `to`: friends, a request either way, or a request queued on the web for their Obsidian. */
  function friendState(me: string, to: string): { state: FriendState; request?: string } {
    if (me === to) return { state: "self" };
    if (areFriends(me, to)) return { state: "friends" };
    if (follows(to, me)) { const inc = q("SELECT hash FROM envelopes WHERE type='friend.request' AND sender=? AND recipient=? ORDER BY ts DESC LIMIT 1").get(to, me) as any; return { state: "incoming", request: inc?.hash }; }
    if (q("SELECT 1 FROM friend_intents WHERE owner=? AND target=? AND kind='add'").get(me, to)) return { state: "queued" };
    if (q("SELECT 1 FROM envelopes WHERE type='friend.request' AND sender=? AND recipient=? LIMIT 1").get(me, to)) return { state: "requested" };
    return { state: "none" };
  }
  /** Add friend / Accept for a signed-in member. GitHub sign-ups: the hub holds their key and signs now. Obsidian members:
   *  the key never leaves their vault, so the hub queues it and their plugin signs and sends it on its next sync. */
  function friendAct(me: string, to: any, action = "friend"): { status: number; body: any } {
    if (!to?.handle || modOf(to.handle, to.id)) return { status: 404, body: { error: "unknown profile" } };
    const st = friendState(me, to.id);
    if (st.state === "self") return { status: 400, body: { error: "That's your own page." } };
    if (action === "unfollow") { unfollow(me, to.id); return { status: 200, body: { ok: true, state: friendState(me, to.id).state } }; }
    if (st.state === "friends" || st.state === "requested" || st.state === "queued") return { status: 200, body: { ok: true, already: true, state: st.state } };
    if (tooMany("friend:" + me, 60)) return { status: 429, body: { error: "That's a lot of follows for one hour. Try again later." } };
    // they already follow me: following back makes us friends, right away, for everyone
    if (st.state === "incoming") {
      const inv = !!q("SELECT 1 FROM referrals WHERE (invitee=? AND inviter=?) OR (invitee=? AND inviter=?)").get(me, to.id, to.id, me);
      befriend(me, to.id, inv ? "invite" : "request", now());
      q("DELETE FROM friend_intents WHERE (owner=? AND target=?) OR (owner=? AND target=?)").run(me, to.id, to.id, me);
      mail.learnGoal(me, "follow", to.handle);   // the new-member email's goal (fire-and-forget)
      return { status: 200, body: { ok: true, state: "friends" } };
    }
    // a new follow: signed now for GitHub sign-ups (the hub holds their key); Obsidian members' follow counts at once and
    // their plugin signs the request the next time it's open
    const a = q("SELECT key_sealed FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(me) as any;
    if (a?.key_sealed) {
      const id = JSON.parse(unseal(a.key_sealed)) as C.Identity;
      const r = accept(C.sign(id, "friend.request", { to: to.id, note: "" }));
      if (r.status !== 200) return r;
    } else q("INSERT OR REPLACE INTO friend_intents VALUES (?,?,?,?,?)").run(me, to.id, "add", null, now());
    notifyFollow(me, to.id);
    mail.learnGoal(me, "follow", to.handle);   // the new-member email's goal (fire-and-forget)
    return { status: 200, body: { ok: true, state: friendState(me, to.id).state } };
  }
  /** Stop following: my request (signed or queued) goes; a friendship ends, and if they followed me first they still do. */
  function unfollow(me: string, to: string) {
    q("DELETE FROM friend_intents WHERE owner=? AND target=?").run(me, to);
    q("DELETE FROM envelopes WHERE type='friend.request' AND sender=? AND recipient=?").run(me, to);
    if (areFriends(me, to)) {
      if (["repo", "github"].includes((q("SELECT kind FROM friends WHERE a=? AND b=?").get(me, to) as any)?.kind)) q("INSERT OR IGNORE INTO repo_tombstones VALUES (?,?,?)").run(...[me, to].sort(), now());
      q("DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)").run(me, to, to, me);
    }
  }
  /** A new follower gets one bell alert (the daily email lists followers too); repeat follows of the same pair stay quiet. */
  function notifyFollow(from: string, to: string) {
    const fp = profile(from); if (!fp?.handle) return;
    try { alerts.post({ title: `@${fp.handle} followed you`, body: `${fp.name && fp.name !== fp.handle ? fp.name + " " : ""}(@${fp.handle}) follows you on Caldera. Follow back and you're friends.`, ctaLabel: "See their page", ctaUrl: `/@${fp.handle}/`, target: to, key: "follow:" + from, by: "follows" }); } catch { /* never breaks a follow */ }
  }
  /** One-time "get your daily summary" strip on the owner's own page (until they subscribe or say not now). The page is
   *  sandboxed, so it acts through /v1/act with an owner token, like inline kudos. */
  function welcomeBanner(handle: string, city = true): string {
    return `<div id="cb-wel" style="position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:9px 40px 9px 16px;background:#1A1530;border-bottom:1px solid #3A2F5C;font:500 13.5px/1.35 'IBM Plex Sans',Arial,sans-serif;color:#E6E1F5">`
      + (city ? `<span><b style="color:#fff">You're in. This is your city.</b> Each building is a repo, taller with more commits. Your page is already filled in; change anything later in Settings.</span>`
        : `<span><b style="color:#fff">You're in. This is your page.</b> Push a public repo to GitHub and your city appears here within 6 hours. Change anything later in Settings.</span>`)
      + `<span style="display:inline-flex;gap:12px"><a href="/@${handle}/" style="color:#C9B8FF">Your page</a><a href="/world" style="color:#C9B8FF">Fly over other cities</a><a href="/settings" style="color:#C9B8FF">Settings</a></span>`
      + `<button type="button" aria-label="Close" onclick="this.parentNode.remove()" style="all:unset;cursor:pointer;position:absolute;top:8px;right:10px;padding:2px 6px;color:#9A93B5;font-size:18px;line-height:1">&times;</button></div>`;
  }
  function summaryBanner(owner: string, handle: string): string {
    const pr = mail.promptFor(owner); if (!pr) return "";
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const api = (opts.publicUrl || "https://caldera.social").replace(/\/$/, ""), t = actToken(owner, handle), sug = pr.suggestion?.email || "";
    return `<div id="cb-sum" data-api="${e(api)}" data-t="${e(t)}" style="position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:9px 40px 9px 16px;background:#1A1530;border-bottom:1px solid #3A2F5C;font:500 13.5px/1.35 'IBM Plex Sans',Arial,sans-serif;color:#E6E1F5">`
      + `<span style="flex:1 1 260px"><b style="color:#fff">Get your daily summary.</b> Who visited, kudos and new followers, people to meet. Only on days something happens.</span>`
      + `<span style="display:inline-flex;gap:6px;flex:1 1 300px;max-width:440px"><input id="cb-sum-e" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="${e(sug)}" aria-label="Email for your daily summary" style="flex:1;min-width:0;padding:6px 10px;border-radius:8px;border:1px solid #3A2F5C;background:#0F0C1C;color:#fff;font:inherit">`
      + `<button id="cb-sum-go" type="button" style="all:unset;cursor:pointer;padding:6px 14px;border-radius:999px;background:#8B6CF6;color:#fff;font-weight:600;white-space:nowrap">Send me summaries</button></span>`
      + `<button id="cb-sum-x" type="button" aria-label="Not now" title="Not now" style="all:unset;cursor:pointer;position:absolute;top:8px;right:10px;padding:2px 6px;color:#9A93B5;font-size:18px;line-height:1">&times;</button><span id="cb-sum-m" style="flex-basis:100%;display:none;color:#CFC6F5"></span></div>`
      + `<script>(function(){var B=document.getElementById('cb-sum');if(!B)return;var api=B.getAttribute('data-api'),t=B.getAttribute('data-t'),M=document.getElementById('cb-sum-m');
function post(o){o.t=t;return fetch(api+'/v1/act',{method:'POST',headers:{'content-type':'text/plain'},body:JSON.stringify(o)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})},function(){return{ok:false,j:{error:'Could not reach Caldera.'}}})}
document.getElementById('cb-sum-go').addEventListener('click',function(){var v=document.getElementById('cb-sum-e').value.trim();if(!v)return;post({action:'email-subscribe',email:v}).then(function(x){M.style.display='block';M.textContent=x.ok?(x.j.message||'Done.'):(x.j.error||'Could not save that.');if(x.ok){setTimeout(function(){B.remove()},4000)}})});
document.getElementById('cb-sum-x').addEventListener('click',function(){post({action:'email-dismiss'});B.remove()})})();</script>`;
  }
  /** The viewer block for a hosted page: token + today's kudos + friend state (null for anonymous viewers and the owner). */
  function viewerFor(me: string | null, pr: any): BarViewer | null {
    const vp = me ? profile(me) : null; if (!vp?.handle || !pr || me === pr.id || modOf(vp.handle, vp.id)) return null;
    const day = new Date().toISOString().slice(0, 10), done = q("SELECT kind FROM kudos WHERE sender=? AND recipient=? AND day=?").get(me, pr.id, day) as any;
    const fr = q("SELECT kind, why FROM friends WHERE a=? AND b=?").get(me, pr.id) as any;
    return { handle: vp.handle, token: actToken(me!, pr.handle), sent: done?.kind || null, friend: friendState(me!, pr.id).state, why: fr?.why && fr.kind === "repo" ? `both work on ${fr.why}` : fr?.why && fr.kind === "github" ? String(fr.why) : undefined };
  }
  /** The help exchange (asks, offers, help credits) is retired: pages built by older plugin versions lose the section,
   *  its "On this page" link, and the friends / gravity / help credits strip (the counts under the name replace it). */
  function dropHelpExchange(html: string): string {
    const at = html.indexOf('<h2 id="help-exchange">');
    if (at >= 0) { const rest = html.slice(at + 10); const nx = rest.search(/<h2[ >]|<div class="stat-strip">|<div class="foot">/); if (nx >= 0) html = html.slice(0, at) + rest.slice(nx); }
    return html.replace(/<a class="tree-row toc-row" href="#help-exchange">[^<]*<\/a>/, "")
      .replace(/<div class="stat-strip">(?:<div class="stat"><div class="v">[^<]*<\/div><div class="l">(?:friends|gravity|help credits)<\/div><\/div>){3}<\/div>/, "");
  }
  /** The scoreboard's leaderboard, filled in on the hub: the page's owner and their friends, by points this week (weekScore,
   *  from each signed manifest). Visitors see the owner's name, the owner sees "You"; empty slots keep the invite button. */
  function realLeaderboard(html: string, pr: any, isOwner: boolean): string {
    const at = html.indexOf('<div class="lb-wrap">'); if (at < 0) return html;
    const end = html.indexOf('<div class="invite-pop"', at); const close = html.indexOf("</div></div>", at), stop = end > 0 ? end : close > 0 ? close + 6 : -1;
    if (stop < 0) return html;
    const block = html.slice(at, stop), empty = block.match(/<div class="lb-row empty">[\s\S]*?<\/div>/)?.[0] || "";
    const esc = (x: string) => x.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const mine = weekScore(pr.manifest);
    const rows = [{ h: pr.handle as string, name: isOwner ? "You" : (pr.name || "@" + pr.handle), pts: mine, me: true }];
    for (const f of q("SELECT p.handle, p.name, p.manifest FROM friends f JOIN profiles p ON p.id=f.b WHERE f.a=?").all(pr.id) as any[]) {
      if (!f.handle || modOf(f.handle)) continue; const pts = weekScore(f.manifest);
      rows.push({ h: f.handle, name: f.name || "@" + f.handle, pts, me: false });
    }
    rows.sort((a, b) => b.pts - a.pts || (a.me ? -1 : 1));
    const top = rows.slice(0, 5); if (!top.some(r => r.me)) top[4] = rows.find(r => r.me)!;
    const out = top.map((r, i) => `<div class="lb-row${r.me ? " me" : ""}"><span class="rank">${rows.indexOf(r) + 1}</span>${r.me ? `<span class="who">${esc(r.name)}</span>` : `<a class="who" href="${PUB()}/@${esc(r.h)}/" target="_blank" rel="noopener">${esc(r.name)}</a>`}<span class="num">${r.pts.toLocaleString("en-US")}</span></div>`);
    for (let i = out.length; i < 4 && empty; i++) out.push(empty.replace(/<span class="rank">\d+<\/span>/, `<span class="rank">${i + 1}</span>`));
    return html.slice(0, at) + `<div class="lb-wrap"><div class="label">Leaderboard / friends, points this week</div>` + out.join("") + html.slice(stop);
  }
  /** Add-friend links in pages built by any plugin version (obsidian:// links, the 0.19.3+ data-caldera-friend link and the
   *  garden home button) become the inline control, labelled for this viewer. The page owner sees no Add-friend link. */
  function rewriteFriendLinks(html: string, handle: string, v: BarViewer | null, isOwner: boolean): string {
    const base = PUB(), esc = (x: string) => x.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const st: FriendState = v ? v.friend : "none";
    return html.replace(/<a\b([^>]*?)(?:href="obsidian:\/\/caldera\?friend=([a-z0-9-]+)"|data-caldera-friend="([a-z0-9-]+)")([^>]*)>([\s\S]*?)<\/a>/gi, (whole, pre: string, h1: string, h2: string, post: string) => {
      const h = (h1 || h2 || "").toLowerCase(); if (h !== handle) return whole;
      if (isOwner || st === "self") return "";
      const cls = (pre + " " + post).match(/class="([^"]*)"/)?.[1] || "";
      const label = st === "none" ? `+ Follow @${handle}` : st === "incoming" ? `Follow @${handle} back` : FRIEND_LABEL[st];
      return `<a class="${esc(cls)}" href="${base}/kudos/${encodeURIComponent(handle)}" data-caldera-friend="${esc(handle)}" data-state="${st}" target="_blank" rel="noopener"${st === "friends" ? ' aria-disabled="true"' : ""}>${esc(label)}</a>`;
    });
  }

  // Pages served with Referrer-Policy: no-referrer (sign-in, sign-out, kudos) make browsers send "Origin: null" on their
  // own form posts; the browser's Sec-Fetch-Site still says same-origin, which a cross-site page cannot fake.
  const sameOrigin = (req: http.IncomingMessage) => { const o = String(req.headers.origin || ""); if (!o) return false;
    if (o === "null") return String(req.headers["sec-fetch-site"] || "") === "same-origin";
    return o === (originOf(opts.publicUrl) || `http://${req.headers.host}`); };
  /** The kudos window: tap an emoji to send (members), or sign in / get a page (everyone else). Also "Add friend". */
  function kudosPage(res: http.ServerResponse, pr: any, me: string | null) {
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const h = pr.handle as string, b = body(pr), av = b.photos?.avatar ? `/@${h}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : "";
    const tally = tallyOf(pr.id).filter(([, n]) => n > 0).map(([k, n]) => `<span>${KUDOS[k]} ${n}</span>`).join("");
    const head = `<div class="kd-who">${av ? `<img src="${e(av)}" alt="">` : `<span class="kd-ini">${e((pr.name || h).slice(0, 1).toUpperCase())}</span>`}<div><b>${e(pr.name || "@" + h)}</b><span class="mut">@${e(h)}</span></div></div>${tally ? `<div class="kd-tally" aria-label="Kudos so far">${tally}</div>` : ""}`;
    let inner: string, script = "";
    if (!me) inner = `${head}<h1>Send kudos</h1><p class="mut">Kudos come from Caldera members, so they mean something. Sign in, then tap <b>+ Kudos</b> on the page again.</p>
<div class="row"><a class="btn" href="/signin" target="_blank" rel="noopener">Sign in</a><a class="btn ghost" href="/join?tp=invite&amp;from=${encodeURIComponent(h)}" target="_blank" rel="noopener">Get your own page</a></div>`;
    else if (me === pr.id) inner = `${head}<h1>This is your page</h1><p class="mut">Kudos people send you show here and on your page. You'll see who sent them in your private view and your daily email.</p>`;
    else {
      const day = new Date().toISOString().slice(0, 10), done = q("SELECT kind FROM kudos WHERE sender=? AND recipient=? AND day=?").get(me, pr.id, day) as any;
      const fst = friendState(me, pr.id).state;
      const friendRow = fst === "friends" ? `<p class="mut">You and @${e(h)} are friends \u2713</p>`
        : fst === "requested" || fst === "queued" ? `<p class="mut">You follow @${e(h)}. If they follow you back, you're friends.</p>`
        : `<button class="btn ghost" type="button" id="kd-friend">${fst === "incoming" ? `@${e(h)} follows you. Follow back` : `+ Follow @${e(h)}`}</button>`;
      inner = `${head}<h1>${done ? "Kudos sent today" : `Send @${e(h)} kudos`}</h1>
<p class="mut" id="kd-msg">${done ? `You sent ${KUDOS[done.kind] || ""} today. You can send @${e(h)} more kudos tomorrow.` : "One tap. They'll see it on their page and in their daily email."}</p>
<div class="kd-pick" role="group" aria-label="Pick kudos">${Object.entries(KUDOS).map(([k, em]) => `<button type="button" data-k="${k}"${done ? " disabled" : ""} aria-label="${k}">${em}</button>`).join("")}</div>
<div class="kd-friend">${friendRow}</div>`;
      script = `var H=${JSON.stringify(h)},msg=document.getElementById('kd-msg'),pick=document.querySelectorAll('.kd-pick button');
function burst(em){for(var i=0;i<18;i++){var s=document.createElement('span');s.className='kd-fly';s.textContent=em;s.style.left=(40+Math.random()*20)+'%';s.style.setProperty('--dx',(Math.random()*240-120)+'px');s.style.animationDelay=(Math.random()*.25)+'s';document.body.appendChild(s);setTimeout(function(x){return function(){x.remove()}}(s),1900)}}
pick.forEach(function(b){b.addEventListener('click',function(){pick.forEach(function(x){x.disabled=true});var em=b.textContent;
fetch('/v1/kudos/'+H,{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({kind:b.getAttribute('data-k'),page:'web'})}).then(function(r){return r.json().then(function(j){return {ok:r.ok,status:r.status,j:j}})}).then(function(x){
if(x.ok){b.classList.add('on');burst(em);msg.textContent='Sent! @'+H+' will see it on their page.';document.querySelector('h1').textContent='Kudos sent';setTimeout(function(){try{if(window.opener)window.close()}catch(e){}},1900)}
else{msg.textContent=x.j.error||'Could not send.';if(x.status!==409)pick.forEach(function(y){y.disabled=false})}}).catch(function(){msg.textContent='Could not send. Check your connection.';pick.forEach(function(y){y.disabled=false})})})});
var fb=document.getElementById('kd-friend');if(fb)fb.addEventListener('click',function(){fb.disabled=true;fetch('/v1/friend/'+H,{method:'POST',credentials:'same-origin'}).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}})}).then(function(x){fb.outerHTML='<p class="mut">'+(x.ok?(x.j.state==='friends'?'You and @'+H+' follow each other: you are friends now.':'You follow @'+H+'. If they follow you back, you are friends.'):(x.j.error||'Could not do that.'))+'</p>'})});`;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" });
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kudos for @${e(h)} - Caldera</title><meta name="robots" content="noindex">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/assets/theme.css"><link rel="stylesheet" href="/assets/site.css"><style>
body{overflow-x:hidden}.kd{max-width:440px;margin:0 auto;padding:22px 16px 40px}.kd h1{font-family:'Source Serif 4',Georgia,serif;font-size:1.6rem;margin:14px 0 4px}.kd .mut{color:var(--text-muted,#9A9AA6);margin:0 0 14px}.kd .small{font-size:.85em;display:block;margin-top:6px}
.kd-who{display:flex;gap:12px;align-items:center}.kd-who img,.kd-ini{width:48px;height:48px;border-radius:50%;object-fit:cover;flex:none}.kd-ini{display:grid;place-items:center;background:var(--accent,#8B6CF6);color:#fff;font-weight:600;font-size:1.2rem}.kd-who b{display:block}.kd-who .mut{margin:0}
.kd-tally{display:flex;gap:12px;margin-top:10px;font-size:15px;font-variant-numeric:tabular-nums}
.kd-pick{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:8px 0 18px}.kd-pick button{font-size:34px;line-height:1;padding:16px 0;border-radius:14px;border:1px solid var(--line,#2A2A2E);background:var(--bg-raised,#232327);cursor:pointer;transition:transform .15s,border-color .15s}
.kd-pick button:hover:not(:disabled){transform:translateY(-2px) scale(1.06);border-color:var(--accent,#8B6CF6)}.kd-pick button:disabled{opacity:.45;cursor:default}.kd-pick button.on{opacity:1;border-color:var(--accent,#8B6CF6);transform:scale(1.12)}
.kd .row{display:flex;flex-wrap:wrap;gap:8px}.kd-friend{border-top:1px solid var(--line,#2A2A2E);padding-top:14px}.kd button.btn{cursor:pointer}
.kd-fly{position:fixed;bottom:30%;font-size:28px;pointer-events:none;animation:kdfly 1.7s ease-out forwards}@keyframes kdfly{0%{transform:translate(0,0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translate(var(--dx),-360px) scale(1.25);opacity:0}}
@media (prefers-reduced-motion:reduce){.kd-fly{display:none}}</style></head><body>${siteHeader()}<script src="/assets/site.js" defer></script><main class="kd">${inner}</main>${script ? `<script>${script}</script>` : ""}</body></html>`);
  }
  /** /signin with no page: GitHub first, then how to sign in to a page made in Obsidian. */
  // Sign-up offers GitHub, email (ChatGPT or Claude writes the page) and Obsidian. Email sign-up was taken off these pages
  // on 2026-10-20 and sign-ups fell from 10-17 a day to 0-3 (most had come through email), so it is back (Mike 2026-10-27)
  const GH_ICON = `<svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" style="flex:none"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`;
  const escAttr = (x: string) => x.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const signupCards = (q2: string, after: string, bq: string) => `<div class="card"><h2>Sign up free</h2><p class="mut">Takes about a minute. Your public repos become a living city on the world map, and your page fills itself in from GitHub.</p>
<form method="get" action="/auth/github" style="margin:0">${q2.split("&").filter(Boolean).map(kv => { const [k, v = ""] = kv.split("="); return `<input type="hidden" name="${escAttr(decodeURIComponent(k))}" value="${escAttr(decodeURIComponent(v))}">`; }).join("")}<input type="hidden" name="digest" value="0">
<label style="display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;cursor:pointer"><input type="checkbox" name="digest" value="1" style="margin-top:3px;flex:none"><span><b>Send me the Caldera Daily</b><br><span class="mut" style="font-size:13px">Unread messages, new members, new tools and the day's AI news, to your GitHub email. Only on days something happens; one-click unsubscribe.</span></span></label>
<div class="row"><button class="btn" type="submit" style="display:inline-flex;align-items:center;gap:8px;cursor:pointer">${GH_ICON}Sign up with GitHub</button>${EMP?.googleOn() ? `<a rel="nofollow" class="btn ghost" href="/auth/google${(() => { const k = [...q2.split("&").filter(kv => /^(back|invite)=/.test(kv)), /(^|&)back=%2F(messages|feed|people|world|%40)/.test(q2) ? "from=gate" : "from=signin"].join("&"); return "?" + k; })()}" style="display:inline-flex;align-items:center;gap:8px">${GOOGLE_ICON}Sign up with Google</a>` : ""}<a class="btn ghost" href="/start${q2 ? "?" + q2 : ""}">Sign up with email</a><a class="btn ghost" href="https://community.obsidian.md/plugins/caldera" target="_blank" rel="noopener">Sign up with Obsidian</a></div></form>
<p class="mut" style="font-size:13px;margin-top:10px">No GitHub needed for email: ChatGPT or Claude writes your page, you confirm your email. A designer or building companies? <a href="/join?tp=${/back=%2Fmessages%2F%40/.test(q2) ? "messages" : "signin-page"}${(q2.match(/(?:^|&)invite=([a-z0-9-]+)/) || [])[1] ? "&amp;from=" + (q2.match(/(?:^|&)invite=([a-z0-9-]+)/) || [])[1] : ""}">Pick your profile type</a>.</p>
<p class="mut" style="font-size:13px;margin-top:10px">&#128274; Read-only: your public GitHub profile and email. No access to your code or private repos.</p>
<form method="post" action="/signin/signup-email" style="margin:10px 0 0">${q2.split("&").filter(kv => /^(back|invite)=/.test(kv)).map(kv => { const [k, v = ""] = kv.split("="); return `<input type="hidden" name="${escAttr(k)}" value="${escAttr(decodeURIComponent(v))}">`; }).join("")}<span style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></span><label class="mut" style="font-size:13px;display:block;margin-bottom:6px" for="su-email">Not signed in to GitHub on this device? Get a sign-up link by email.</label><div class="row"><input id="su-email" type="email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com" style="flex:1;min-width:180px"><button class="btn small ghost" type="submit">Email me a link</button></div></form>
<p class="mut" style="font-size:13px;margin-top:12px">With Obsidian your vault becomes a living profile (notes, a daily journal, your AI usage): install the Caldera plugin, publish your page, then ${after}.</p>
<p class="mut" style="font-size:12.5px;margin-top:8px">By continuing you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p></div>
<div class="card"><h2>Already on Caldera?</h2><div class="row"><a rel="nofollow" class="btn small ghost" href="/auth/github${bq}" style="display:inline-flex;align-items:center;gap:7px">${GH_ICON}Sign in with GitHub</a></div><p class="mut" style="font-size:12.5px;margin-top:10px">Made your page in Obsidian? Open your page and tap <b>Sign in</b> in the bar at the top, then come back here. Made it with ChatGPT or Claude? <a href="/start${bq}">Email me a sign-in link</a>.</p></div>`;
  // ---- "Email me a code" screens (sign-in standard, 2026-10-29): the same form, check-your-email page and code box everywhere
  const SIGNIN_BACK = /^\/(world\?view=battle(?:#tonight)?|link\/orpheus|messages|messages\/@[a-z0-9-]+|messages\/groups(?:\/[a-z0-9-]+(?:\/[0-9a-f]{16})?)?|feed|people|world|@[a-z0-9-]+\/|me\/building|settings|settings\/agents|alerts|agents|agents\/i\/[A-Za-z0-9_-]{11}|agents\/claim\/[A-Za-z0-9_-]{22})$/;
  const signinBack = (b: string) => SIGNIN_BACK.test(b) ? b : "";
  const CODE_OR = `<div class="mut" style="display:flex;align-items:center;gap:10px;margin:16px 0 12px"><span style="flex:1;height:1px;background:currentColor;opacity:.25"></span>or<span style="flex:1;height:1px;background:currentColor;opacity:.25"></span></div>`;
  const codeForm = (h: string, back: string) => `<form method="post" action="/signin/email">${h ? `<input type="hidden" name="h" value="${escAttr(h)}">` : ""}${back ? `<input type="hidden" name="back" value="${escAttr(back)}">` : ""}<input type="email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com" aria-label="Email"><button class="btn small" type="submit">Email me a code</button></form>`;
  function codeSent(res: http.ServerResponse, email: string, back: string, note = "") {
    signinPage(res, 200, "Check your email", `${note ? `<div class="card">${escAttr(note)}</div>` : ""}<h1>Check your email</h1><p class="lede">${email ? `If <b>${escAttr(email)}</b> belongs to a Caldera page, we sent it a 6-digit code. No page yet? Then no code comes. <a href="${escAttr(`/join/developer?email=${encodeURIComponent(email)}&tp=signin-page`)}">Create your page with this email</a>.` : "Enter the 6-digit code from your email."} Enter it here to sign in on this device.</p>
${email ? `<form method="post" action="/signin/code"><input type="hidden" name="email" value="${escAttr(email)}">${back ? `<input type="hidden" name="back" value="${escAttr(back)}">` : ""}<input name="code" required autocomplete="one-time-code" inputmode="numeric" pattern="[0-9 \\-]*" maxlength="7" placeholder="123 456" aria-label="6-digit code" autofocus style="font-size:22px;letter-spacing:.12em;max-width:12ch"><button class="btn" type="submit">Sign in</button></form>` : ""}
<p class="mut">The code works once, for 15 minutes. You can also tap the link in the email. Nothing there in a minute? Check spam, or <a href="/signin">try again</a>.</p>`);
  }
  const googleBtn = (qs = "") => EMP?.googleOn() ? `<a rel="nofollow" class="btn ghost" href="/auth/google${qs}" style="display:inline-flex;align-items:center;gap:8px">${GOOGLE_ICON}Continue with Google</a>` : "";
  function signinGeneral(res: http.ServerResponse, back = "", req?: http.IncomingMessage, note = "") {
    const bq = SIGNIN_BACK.test(back) ? `?back=${encodeURIComponent(back)}` : "";   // come back to the page that asked (e.g. a conversation)
    // "Message" on someone's page, signed out: say why, offer sign-up first (credited to them), and land in the conversation after
    const mh = back.match(/^\/messages\/@([a-z0-9-]+)$/)?.[1] || "", them = mh ? byHandle(mh) : null;
    // a group link, signed out: same idea, "Sign up to join <group>", back into the group after
    const gs = back.match(/^\/messages\/groups\/([a-z0-9-]+)/)?.[1] || "", gname = gs && CHAT ? CHAT.nameOf(gs) : null;
    if (gname) {
      if (req) FUNNEL.track(req, "gate", "join");
      const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)), q2 = `back=${encodeURIComponent(back)}`;
      signinPage(res, 200, `Join ${gname}`, `<h1>Sign up to join ${e(gname)}</h1><p class="lede">Groups are where Caldera members talk shop. You need a free page first, then you land right in the conversation.</p>
${signupCards(q2, `open this group again`, bq)}`);
      return;
    }
    if (them && !modOf(them.handle, them.id)) {
      if (req) FUNNEL.track(req, "gate", "message");
      const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
      const h = them.handle as string, who = String(body(them).name || "").trim() || `@${h}`, q2 = `back=${encodeURIComponent(back)}&invite=${encodeURIComponent(h)}`;
      signinPage(res, 200, `Message @${h}`, `<h1>Sign up to message ${e(who)}</h1><p class="lede">Messages on Caldera are between members, so you need a free page first. Then you land right in your conversation with @${e(h)}.</p>
${signupCards(q2, `tap Message on @${e(h)}'s page again`, bq)}
<p class="mut"><a href="/@${e(h)}/">Back to ${e(who)}'s page</a></p>`);
      return;
    }
    if (!note && back === "/link/orpheus") note = "Sign in to link your Orpheus workspace.";
    signinPage(res, 200, "Sign in", `${note ? `<div class="card" role="status">${note}</div>` : ""}<h1>Sign in to Caldera</h1><p class="lede">Sign this browser in as the owner of your page. It stays signed in for a year.</p>
<div class="card"><div class="row" style="flex-wrap:wrap;gap:10px"><a rel="nofollow" class="btn" href="/auth/github${bq ? bq + "&" : "?"}from=signin" style="display:inline-flex;align-items:center;gap:8px">${GH_ICON}Continue with GitHub</a>${googleBtn((bq ? bq + "&" : "?") + "from=signin")}</div>
${CODE_OR}${codeForm("", signinBack(back))}<p class="mut" style="font-size:12.5px;margin-top:8px">By continuing you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p></div>
<div class="card"><h2>Made your page in Obsidian?</h2><p class="mut">Open your page and tap <b>Sign in</b> in the bar at the top for an email link or a code from Obsidian. Or in Obsidian, run <b>Caldera: Open my public page (as owner)</b>.</p></div>
<h2 style="margin-top:22px">No page yet?</h2>
${signupCards(bq ? bq.slice(1) : "", `open this page again`, bq).split('\n<div class="card"><h2>Already on Caldera?')[0]}`);   // sign-in options are above
  }
  function signinHome(res: http.ServerResponse, pr: any, note = "") {
    const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const h = pr.handle as string, hosted = hostedOf(pr.id), hasEmail = mail.hasConfirmed(pr.id);
    const emailCard = `<div class="card">${hasEmail || hosted
      ? `${hosted ? "" : `<p class="mut">Type the email your daily Caldera summary goes to.</p>`}${codeForm(h, "")}`
      : `<p class="mut">This page has no confirmed summary email yet, so there's nowhere to send a code. Pair this device from Obsidian below, then turn on the daily summary email in Caldera settings for next time.</p>`}</div>`;
    const ghLogin = hosted ? "" : GH.ghLoginsOf(pr)[0] || "";   // a page made in Obsidian that lists its GitHub account
    const ghCard = hosted || ghLogin ? `<div class="card"><p class="mut">${hosted ? "This page was made with GitHub. Sign in with the same GitHub account." : `Sign in as <b>${e(ghLogin)}</b>, the GitHub account linked on this page.${q("SELECT 1 FROM gh_links WHERE profile_id=?").get(pr.id) ? "" : ` <b>First time on the web?</b> Pair this device from Obsidian first (below, once). After that, GitHub sign-in works on any device.`}`}</p><a rel="nofollow" class="btn" href="/auth/github?h=${encodeURIComponent(h)}" style="display:inline-flex;align-items:center;gap:8px">${GH_ICON}Continue with GitHub</a><p class="mut" style="font-size:12.5px;margin-top:8px">By continuing you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p></div>${CODE_OR}` : "";
    const pairCard = hosted ? "" : `<div class="card" id="pair"><h2>Pair from Obsidian</h2><p class="mut">On a computer with your vault: in Obsidian, open the command palette and run <b>Caldera: Sign in another device</b> (or the key button in the My profile tab), then type the code shown here.</p>
<div id="pair-box"><button class="btn small" type="button" id="pair-go">Show a code</button></div></div>`;
    const js = hosted ? "" : `(function(){var b=document.getElementById('pair-go');if(!b)return;b.addEventListener('click',function(){b.disabled=true;
fetch('/signin/pair',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({h:${JSON.stringify(h)}})}).then(function(r){return r.json()}).then(function(j){var box=document.getElementById('pair-box');
if(!j.code){box.textContent=j.error||'Could not make a code. Try again in a minute.';return}
box.innerHTML='<div class="code"></div><p class="mut">Waiting for Obsidian. The code works for 10 minutes.</p>';box.firstChild.textContent=j.code.slice(0,3)+' '+j.code.slice(3);
var t=setInterval(function(){fetch('/signin/pair/status?p='+encodeURIComponent(j.poll)).then(function(r){return r.json()}).then(function(s){
if(s.state==='approved'){clearInterval(t);var f=document.createElement('form');f.method='post';f.action='/signin/pair/done';var i=document.createElement('input');i.type='hidden';i.name='p';i.value=j.poll;f.appendChild(i);document.body.appendChild(f);f.submit()}
else if(s.state!=='waiting'){clearInterval(t);box.textContent='That code expired. Reload to get a new one.'}}).catch(function(){})},2000)}).catch(function(){b.disabled=false})})})();`;
    signinPage(res, 200, "Sign in", `${note ? `<div class="card">${note}</div>` : ""}<h1>Sign in as @${e(h)}</h1><p class="lede">For the owner of this page: sign this browser in, so your public page shows a way back to your private view. It stays signed in for a year.</p>${ghCard}${emailCard}${pairCard}<p class="mut"><a href="/@${e(h)}/">Back to the page</a></p>`, js);
  }

  /** Every link that leaves Caldera opens in a new window: rewrite off-site <a href> in any HTML this hub sends. */
  const hostOf = (u?: string) => { try { return u ? new URL(u).host : ""; } catch { return ""; } };
  /** Hub pages that carry a sign-up touchpoint for signed-out visitors (people blur, nudge bars, gated action links).
   *  Never for members, crawlers or link previews, and never on the home, join, sign-in, legal or guide pages. */
  function gateKindFor(req: http.IncomingMessage): "people" | "feed" | "world" | "city" | "gardens" | "group" | null {
    if (req.method !== "GET") return null;
    const ua = String(req.headers["user-agent"] || ""); if (!ua || BOT_UA.test(ua)) return null;
    let p = "/"; try { const u = new URL(req.url || "/", "http://hub"); p = u.pathname; if (u.searchParams.get("embed") === "1") return null; } catch { return null; }   // the homepage replay frame: no sign-up gate
    const k = p === "/people" || p === "/people/" ? "people" : /^\/feed(\/|$)/.test(p) ? "feed" : p === "/world" || p === "/world/" ? "world"
      : /^\/gardens\/?$/.test(p) ? "gardens" : /^\/gh\/[A-Za-z0-9-]+(\/|\/city\.html)?$/.test(p) ? "city" : null;
    return k && !memberOf(req) ? k : null;
  }
  function guardLinks(req: http.IncomingMessage, res: http.ServerResponse, extra: string[] = [], hdr?: () => { header: string; signedIn: boolean }) {
    const hosts = [hostOf(opts.publicUrl), hostOf(opts.privateUrl), String(req.headers.host || ""), ...extra].filter(Boolean);
    let html = false, held: any[] | null = null;
    const wh = res.writeHead.bind(res) as any;
    const flush = () => { if (held) { const h = held; held = null; wh(...h); } };
    (res as any).writeHead = (status: number, ...rest: any[]) => {
      const hdrs = rest.find(x => x && typeof x === "object" && !Array.isArray(x));
      const ct = String((hdrs && (hdrs["content-type"] || hdrs["Content-Type"])) || res.getHeader("content-type") || "");
      html = /text\/html/i.test(ct);
      if (html && hdr) { held = [status, ...rest]; return res; }   // held until end(): the header and cache policy depend on the viewer
      return wh(status, ...rest);
    };
    const write = res.write.bind(res) as any;
    (res as any).write = (...a: any[]) => { flush(); return write(...a); };
    const end = res.end.bind(res) as any;
    (res as any).end = (chunk?: any, ...rest: any[]) => {
      if ((html || /text\/html/i.test(String(res.getHeader("content-type") || ""))) && chunk && (typeof chunk === "string" || Buffer.isBuffer(chunk))) {
        let out = Buffer.isBuffer(chunk) ? chunk.toString("utf8") : chunk as string;
        if (hdr && (out.includes(HEADER_MARK) || out.includes('<header class="nav"'))) {
          try {
            const r = hdr(), swapped = swapHeader(out, r.header);
            if (swapped !== null) { out = withAppHead(swapFooter(swapped));
              // public pages built without a footer (Feed, GitHub city previews, groups) get THE footer too
              if (!/<footer class="footer/.test(out) && /^\/(feed|gh|g\/)/.test(String(req.url || ""))) out = out.replace(/<\/body>/i, () => swapFooter('<footer class="footer"></footer>') + "</body>");
              out = footerStyle(out);
              const h0 = held ? held.find((x: any) => x && typeof x === "object" && !Array.isArray(x)) : null;
              if (r.signedIn) { if (h0) { h0["cache-control"] = "private, no-store"; h0["vary"] = "Cookie"; } else { res.setHeader("cache-control", "private, no-store"); res.setHeader("vary", "Cookie"); } }
              else if (h0) h0["vary"] = "Cookie"; else res.setHeader("vary", "Cookie"); }
          } catch (err: any) { console.error("header", err?.message); }
        }
        try { out = C.externalLinksNewWindow(out, hosts); } catch { /* never break a page */ }
        try {   // ES session tracer: snippet + the page's CSP allows the tracer host
          const h0 = held ? held.find((x: any) => x && typeof x === "object" && !Array.isArray(x)) : null, ck = h0 ? Object.keys(h0).find(k => k.toLowerCase() === "content-security-policy") : undefined;
          const csp = String((h0 && ck ? h0[ck] : res.getHeader("content-security-policy")) || ""), pn = (() => { try { return new URL(req.url || "/", "http://hub").pathname; } catch { return "/"; } })();
          const o2 = traceInject(out, pn, csp);
          if (o2 !== out && !res.headersSent) { out = o2; const c2 = cspWithTrace(csp); if (h0 && ck) h0[ck] = c2; else if (csp) res.setHeader("content-security-policy", c2); }
        } catch { /* never break a page */ }
        try {   // Founding Fleet window words on the homepage block and the /world Extras line (only while Orpheus says open)
          const pn = (() => { try { return new URL(req.url || "/", "http://hub").pathname; } catch { return ""; } })();
          if (pn === "/world") out = worldOffer(out, OFFER.words());
        } catch { /* never break a page */ }
        try {   // "Last night's battle" under the hero (LOOP.md b, homebattle.ts): one block for every visitor
          const pn = (() => { try { return new URL(req.url || "/", "http://hub").pathname; } catch { return ""; } })();
          if ((pn === "/" || pn === "/index.html") && out.includes("<!--home-battle-->")) { try {   // "Since you were here" first (homesince.ts)
            const me = memberOf(req), mp = me ? profile(me) : null;
            if (mp?.handle) { const since = homeVisit(me!); if (since != null) { const st = sinceStrip(sinceFor(me!, since), mp.handle); if (st.html) { out = out.replace("<!--home-battle-->", () => st.html + "<!--home-battle-->"); FUNNEL.track(req, "since_strip_shown", st.detail); } } }
          } catch (e: any) { console.error("since strip", e?.message); } }
          if ((pn === "/" || pn === "/index.html") && out.includes("<!--home-battle-->")) { try {   // "Ask for an intro": open asks to this member (homeintro.ts)
            const me = memberOf(req), asks = me ? B.pendingFor(me).filter(a => !q("SELECT 1 FROM msg_blocks WHERE blocker=? AND blocked=?").get(me, a.id)).slice(0, 3) : [];
            if (asks.length) { const rows = asks.map(a => { const pr = profile(a.id), j = pr ? jpPerson(pr) : null; return { id: a.handle, handle: a.handle, name: a.name, headline: a.headline, avatar: j?.avatar || null, note: a.note, ts: a.ts }; });
              const ic = iaCard(rows); if (ic) { out = out.replace("<!--home-battle-->", () => ic + "<!--home-battle-->"); const n = B.markSeen(me!, asks.map(a => a.id)); for (let k = 0; k < n; k++) FUNNEL.track(req, "intro_seen", String(asks.length)); } }
          } catch (e: any) { console.error("intro card", e?.message); } }
          if ((pn === "/" || pn === "/index.html") && out.includes("<!--home-battle-->")) { try {   // "Who should you meet here" (homeprofile3.ts): one ask at a time, so .cs/.pm/.oc wait
            const me = memberOf(req), mp = me ? profile(me) : null, a3 = me ? p3Of(me) : null;
            if (mp && !a3 && Date.now() - Date.parse(mp.created) < 14 * DAY) {
              const err = (() => { try { return new URL(req.url || "/", "http://hub").searchParams.get("p3err") || ""; } catch { return ""; } })();
              const kind = memberKind(me!) || "developer", own = [...interests(mp).topics];
              const pf = !err && q("SELECT 1 FROM gh_accounts WHERE profile_id=? LIMIT 1").get(me!) ? p3Prefill(body(mp).properties, own) : null;   // GitHub members: fields filled from the public profile, member reviews and saves
              out = out.replace("<!--home-battle-->", () => p3Card({ chips: p3Chips(own, kind), err: /^(empty|tags|long|server)$/.test(err) ? err : "", ...(pf ? { v: pf, gh: true } : {}) }) + "<!--home-battle-->");
              FUNNEL.track(req, "profile3_shown", kind === "developer" ? "gh" : "email");
              if (pf) FUNNEL.track(req, "gh_prefill_view", [pf.build ? "b" : "", pf.place ? "c" : ""].filter(Boolean).join(","));
            }
          } catch (e: any) { console.error("profile3 card", e?.message); } }
          if ((pn === "/" || pn === "/index.html") && out.includes("<!--home-battle-->") && !out.includes('id="profile-three"')) { try { const cc = connectSourceCard(EMP?.connectCard(memberOf(req)) || null); if (cc) { out = out.replace("<!--home-battle-->", () => cc + "<!--home-battle-->"); FUNNEL.track(req, "connect_source_card_shown", (/Don.t show again/.test(cc) ? "again" : "first") + (p3Of(memberOf(req)!) ? ":p3" : "")); } } catch (e: any) { console.error("connect card", e?.message); } }
          if ((pn === "/" || pn === "/index.html") && out.includes("<!--home-battle-->") && !out.includes('id="profile-three"')) { try { const me = memberOf(req), mp = me ? profile(me) : null; if (mp) { const ppl = pickPeople(suggestFor(me!, 30), memberKind(me!) || "developer", 3, me + new Date().toISOString().slice(0, 10)); const fl = (() => { try { const u = new URL(req.url || "/", "http://hub"); return { st: u.searchParams.get("ia") || "", h: u.searchParams.get("ih") || "" }; } catch { return { st: "", h: "" }; } })();
              const pc = peopleCard(ppl, { state: (h: string): IaState => fl.h === h && /^(sent|pending|cap|new|err)$/.test(fl.st) ? fl.st as IaState : (() => { const t = byHandle(h); return t && B.introState(me!, t.id) === "sent" ? "pending" : ""; })() }); if (pc) { out = out.replace("<!--home-battle-->", () => pc + "<!--home-battle-->"); FUNNEL.track(req, "suggest_shown", String(ppl.length)); } } } catch (e: any) { console.error("people card", e?.message); } }
          // the challenge form in the stage (homechallenge.ts): while it is on with challenges left, the Orpheus strip and the points promo give way
          let chForm = "", chLeft = 0;
          if ((pn === "/" || pn === "/index.html") && out.includes("<!--hb2-copy-->")) { try { const me = memberOf(req); if (me && CH?.canCreate(me) && profile(me)?.handle) { chLeft = CH.leftToday(me); chForm = homeChallenge(chLeft); } } catch (e: any) { console.error("home challenge", e?.message); } }
          if (!chLeft && (pn === "/" || pn === "/index.html") && out.includes("<!--home-battle-->") && !out.includes('id="connect-source"') && !out.includes('id="profile-three"')) { try {   // Orpheus strip for developers (homeorpheus.ts)
            const me = memberOf(req), mp = me ? profile(me) : null, day = funnelDay();
            if (mp?.handle && !memberKind(me!) && !ORPH.fleetOf(me!) && Date.now() - Date.parse(mp.created || "") >= DAY) {
              const row = q("SELECT dismissed, days, last_day FROM orpheus_card WHERE profile_id=?").get(me) as any;
              if (orpheusCardDue(row, day)) {
                out = out.replace("<!--home-battle-->", () => orpheusHomeCard(mp.handle) + "<!--home-battle-->");
                if (row?.last_day !== day) q("INSERT INTO orpheus_card (profile_id, dismissed, days, last_day) VALUES (?,0,1,?) ON CONFLICT(profile_id) DO UPDATE SET days=days+1, last_day=excluded.last_day").run(me, day);
                FUNNEL.track(req, "card_shown", "home");
              }
            } } catch (e: any) { console.error("orpheus card", e?.message); } }
          if ((pn === "/" || pn === "/index.html") && out.includes("<!--hb2-copy-->")) { FUNNEL.track(req, "cal_home_battle_v1_view", "v=2"); } if ((pn === "/" || pn === "/index.html") && out.includes("<!--home-battle-->")) out = homeBattle(out, BATTLE ? BATTLE.home() : null, memberOf(req), { challenge: chForm, pick: PICK.has(), promo: () => POINTS && !chLeft ? POINTS.promoCard("home", pointsViewer(req)) || null : null });
        } catch (e: any) { console.error("home battle", e?.message); out = homeStrip(out); }
        try { const gk = gateKindFor(req); if (gk && res.statusCode < 300 && !(held && held[0] >= 300)) out = out.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => gateScript({ hub: PUB(), kind: gk }) + "</body>"); } catch { /* never break a page */ }
        chunk = out;
      }
      flush();
      return end(chunk, ...rest);
    };
  }


  const emailPage = (res: http.ServerResponse, status: number, title: string, body: string) => { res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" });
    res.end(navify(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} - Caldera</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono&display=swap"></head><body>${body}</body></html>`)); };
  JOIN = joinModule({ world: (r, b) => STREET.take(r, b) || PICK.take(r, b) || WORLD_WATCH.take(r, b), listedHandle: h => { const p = byHandle(h); return p?.handle && listed(p) && !modOf(p.handle, p.id) ? p.handle : null; }, preview: from => joinPreviewPool(from), googleFirst: (u) => !!EMP?.googleFirst(u), googleOn: () => !!EMP?.googleOn(), q, ipOf, page: emailPage, memberOf, byHandle, track: (req, step, detail) => FUNNEL.track(req, step as any, detail), devArm: (req) => { const v = FUNNEL.vid(req); return v ? devArm(v) : null; } });
  EMP = emailPages({ cityPref: { form: (o: string) => { const pr = profile(o), st = pr?.handle ? ppState(o) : null; return cityForm(CITY_PREF.get(o), "/settings/page") + (pr?.handle && st ? ppSettings(ppData(pr), st.on, st.show, PUB()) : ""); }, set: CITY_PREF.set }, tie: () => "",   // tie card off (test caldera_orpheus_tie ended 12-09, order cal-product-tie-card-off-v1)
    orpheus: o => { const pr = profile(o); if (!pr?.handle) return null; const f = ORPH.fleetOf(o); return { handle: pr.handle, fleet: f ? { founding: f.founding } : null }; }, asRemember: (r, e) => AS.remember(r, e), flows: { start: (r, m, d) => FLOWS.start(r, m, d), fail: (r, m) => FLOWS.fail(r, m), ok: (r, m, o, cr) => { if (m === "google") AUTHO.note(r, { outcome: cr ? "new" : "returning", member: o }); return FLOWS.ok(r, m, o, cr); }, firstValue: (o) => FLOWS.firstValue(o), door: (r, u) => doorOf(r, u) }, googleFetch: (opts.githubFetch || fetch) as typeof fetch, ghRead: (l, r) => GHP.get(l, r ?? null) as any, ghMember: (l) => memberOfLogin(l), ghVerified: (id) => !!q("SELECT 1 FROM gh_links WHERE profile_id=?").get(id), q, seal, unseal, accept, dataDir: opts.dataDir, publicUrl: opts.publicUrl || "https://caldera.social", reserved: TAKEN, byHandle, profile,
    startOwner, memberOf, sameOrigin, allowNewProfile, browserLimit: BROWSER, tooMany, note: (m) => mail.note(m),
    page: emailPage,
    // the automatic friend link with the founder that every new page gets is not a follower
    hasFollower: (id) => !!q("SELECT 1 FROM friends WHERE (a=? OR b=?) AND COALESCE(kind,'request')<>'founder' LIMIT 1").get(id, id) || !!q("SELECT 1 FROM friend_intents WHERE target=? AND kind='add' LIMIT 1").get(id),
    rememberEmail: (owner, email) => { try { mail.suggest(owner, email, true, "email-signup"); } catch { /* fine */ } },
    memberByEmail: (email) => memberByEmail(email),
    mailExisting: async (member, email, back, inv) => mail.note({ to: email, ...existingMemberMail(member, email, back, back, inv), src: "signup-email" }),
    eraseProfile: (id) => erase(id), track: (req, step, detail, owner) => { FUNNEL.track(req, step, detail); if (step === "google_return") AUTHO.step(req, step, detail); if (step === "email-created") { REFS.signup(req, owner); JOIN?.signup(req); heroCreated(req); } },
    onPublished: () => { worldCache = null; }, recordReferral });
  EMP.schedule();
  const mayAct = (id: string, verb: string) => postWait({ profile, listed, modOf, opensAt: x => EMP?.opensAt(x) || null }, id, verb);
  GIFTS = gifts({ wait: mayAct, q, now, profile, byHandle, listed, modOf, memberOf, sameOrigin, readBody, json, tooMany, founder: opts.founder ? opts.founder.toLowerCase() : null,
    publicRepos: (h) => ((publicCityOf(h)?.districts || []) as any[]).flatMap((d: any) => (d.repos || []).filter((r: any) => !r.locked && r.name).map((r: any) => String(r.name))),
    notify: (to, a) => { alerts.post({ title: a.title, body: a.body, ctaLabel: a.ctaLabel, ctaUrl: a.ctaUrl, target: to, key: a.key, by: "gifts" }); },
    onChange: () => FEED?.invalidate() });
  FEED = feed({ wait: mayAct, opensAt: id => EMP?.opensAt(id) || null, isEmailPage: id => !!EMP?.isEmailPage(id), alarm: opts.onAlarm, agentBattle: id => BATTLE ? BATTLE.agentBattles.view(id) : null, agentAsk: id => BATTLE && BATTLE.agentDoor.card(id) && q("SELECT 1 FROM gh_accounts WHERE profile_id=?").get(id) ? (upCount(id, "agent_card_shown", "feed"), playCard("feed", hubUrl())) : "",
    agentCard: (id, place) => BATTLE && BATTLE.agentDoor.card(id) ? (upCount(id, "agent_card_shown", place), playCard(place, hubUrl())) : "", orph: (id: string) => { const f = ORPH.fleetOf(id), n = fleetAgents(f); return n ? { n, gold: !!f!.founding } : null; }, track: (r, st, d) => FUNNEL.track(r, st as any, d), agentLimits: (opts as any).agentLimits, promo: POINTS ? { card: req => POINTS.promoCard("feed", pointsViewer(req)), css: PR_CSS } : undefined, q, now, hub: opts.publicUrl || "https://caldera.social", profile, byHandle, body, listed, modOf, areFriends, befriend: (a, b, kind, ts, why) => { befriend(a, b, kind, ts, why); worldCache = null; },
    memberOf, sameOrigin, readBody, json, navify, weekScore, tooMany, founder: opts.founder || null, ogTags, hasCity: (h: string) => fs.existsSync(path.join(opts.dataDir, "profiles", h, "city.html")), toolItems: () => TOOLS ? TOOLS.feedItems() : [],
    tagsOf: (pr: any) => B.tagsOf(pr), vocab: ext.tagVocab().problems, stackVocab: ext.tagVocab().stack, requestIntro: (from, to) => B.requestIntro(from, to), decide: (me, from, yes) => B.decide(me, from, yes),
    notify: (to, a) => { alerts.post({ title: a.title, body: a.body, ctaLabel: a.ctaLabel, ctaUrl: a.ctaUrl, target: to, key: a.key, by: "feed" }); },
    onComment: (to, a) => { NOTIF?.queueReply(to, a); },
    dropNotices: (postId) => { const like = [`%${postId}%`, `%/feed/p/${postId}%`];
      q("DELETE FROM alert_reads WHERE alert_id IN (SELECT id FROM alerts WHERE target IS NOT NULL AND (dkey LIKE ? OR cta_url LIKE ?))").run(...like);
      q("DELETE FROM alerts WHERE target IS NOT NULL AND (dkey LIKE ? OR cta_url LIKE ?)").run(...like); },
    postCard: async (o) => toPng(postCardSvg({ ...o, host: hubUrl().replace(/^https?:\/\//, "") })),
    fetch: opts.githubFetch || fetch, ghToken: () => GH.anyToken(), hasRepos: (pr: any) => !!cityOf(pr.handle)?.buildings,
    suggest: (id, n) => suggestFor(id, n) });
  // the feed's matching and posting policy is an open-core hook (public: exact tag overlap)
  FEED!.setMatcher(ext.feedMatcher());
  // ---------------------------------------------------------------- Caldera's own posts (sysposts.ts) and the Leaderboard (leaderboard.ts)
  // System posts go out as the founder's MasterBuilder agent (the card the feed already has), once per key. The leaderboard
  // ranks the growth log by the battle arsenal (the day's real code) over Pacific days; its daily post rides the growth tick.
  const SYS = sysPosts({ q, now, changed: () => FEED?.invalidate(), author: () => {
    const f = opts.founder ? byHandle(String(opts.founder).toLowerCase()) : null; if (!f) return null;
    const t = q("SELECT id FROM agent_tokens WHERE owner=? AND lower(name)=lower(?) AND revoked IS NULL ORDER BY created LIMIT 1").get(f.id, SYSTEM_AGENT()) as any;
    return { owner: f.id, agent: SYSTEM_AGENT(), token: t?.id || null }; } });
  const LB = GROWTH ? leaderboardHub({ q, hub: PUB(), sim: () => GROWTH.sim(), members: growthMembers, systemPost: SYS.systemPost, memberOf: r => memberOf(r), json: (r, s, b) => json(r, s, b),
    nav: () => siteHeader("/leaderboard") + `<script src="/assets/site.js" defer></script>`, postOn: () => process.env.CALDERA_LEADERBOARD_POST !== "0" && (opts as any).leaderboardPost !== false,
    avatar: id => { const pr = profile(id); if (!pr?.handle) return null; const b = body(pr); return b.photos?.avatar ? `/@${pr.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null; }, orph: id => orphLevel(ORPH.fleetOf(id)), standing: id => BATTLE ? BATTLE.standing(id) : null }) : null;
  const BOOT_DAY = new Date().toISOString().slice(0, 10);   // the day of this deploy: lastmod of /agents.md (it changes only with a deploy)
  // IndexNow (cal-growth-agent-indexnow-v1): only for the live host, never in tests; on start (a deploy) and hourly
  const INX = (opts as any).indexNow === false ? null : indexNow({ q, pub: PUB, urls: () => { const st = staticSitemap(); return [...st, ...sitemapUrls()]; }, post: (opts as any).indexNowPost });
  if (INX && ((opts as any).indexNowPost || PUB_HOST === "caldera.social")) { const go = () => { INX.ping().catch(() => {}); }; setTimeout(go, 90_000).unref?.(); setInterval(go, 3600_000).unref?.(); }
  /** the static sitemap.xml of the site (its loc + lastmod), for IndexNow */
  function staticSitemap(): { loc: string; mod: string }[] {
    try { const x = fs.readFileSync(path.join(opts.siteDir || "", "sitemap.xml"), "utf8"); return [...x.matchAll(/<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)].map(m => ({ loc: m[1].trim(), mod: (m[2] || "").trim() })); } catch { return []; }
  }
  if (LB && GROWTH) GROWTH.onTick(() => LB.tick());
  (admin as any).leaderboard = LB; (admin as any).sysposts = SYS;
  abuseTables(q);
  (admin as any).abuseStats = (weeks?: number) => abuseStats(q, Date.now(), weeks || 4);   // admin.js abuse-stats (counts only)
  MSG = messages({ q, now, hub: opts.publicUrl || "https://caldera.social", profile, onCapRefused: () => countRefusal(q, "thread_cap_refused", Date.now()), byHandle, body, modOf, areFriends, memberOf, sameOrigin, readBody, json, navify, tooMany, noMail: (x: string) => !!TEAM && TEAM.isTeam(x),
    onDelivered: (to: string, from: string, request: boolean) => MPUSH.delivered(to, from, request), pushOn: (me: string) => NPUSH.msgOn(me), coldCap: (id: string) => EMP?.kindOf(id) === "business" ? 5 : 10, seal, unseal,
    onSent: (req, from, toHandle, src) => {   // say-hi starters (12-05): log sayhi_sent, and a reply from its recipient within 7 days
      const to = byHandle(String(toHandle).toLowerCase().replace(/^@/, "")); if (!to) return;
      if (src === "sayhi") { if (q("INSERT OR IGNORE INTO sayhi VALUES (?,?,?,NULL)").run(from, to.id, Date.now()).changes) FUNNEL.track(req, "sayhi_sent", to.handle); }
      const hi = q("SELECT ts FROM sayhi WHERE sender=? AND recipient=? AND replied IS NULL").get(to.id, from) as any;
      if (hi && Date.now() - hi.ts <= 7 * DAY) { q("UPDATE sayhi SET replied=? WHERE sender=? AND recipient=?").run(Date.now(), to.id, from); FUNNEL.track(req, "sayhi_reply_7d", to.handle); }
    },
    // brand-new, empty accounts message friends only for their first two days (a public basic rule; abuse heuristics stay in the private extensions)
    canRequest: (pr: any) => Date.parse(pr.created) < Date.now() - 2 * DAY || !!cityOf(pr.handle)?.buildings,
    notify: (to, a) => { alerts.post({ title: a.title, body: a.body, ctaLabel: a.ctaLabel, ctaUrl: a.ctaUrl, target: to, key: a.key, by: "messages" }); },
    // a new message emails the recipient (summary address, else their GitHub-verified one) when email is set up on this hub
    mailAlert: (opts.email?.send || opts.email?.resendKey) ? (to, a) => mail.messageAlert(to, a) : undefined,
    mailPing: (opts.email?.send || opts.email?.resendKey) && !HELD("say-hi-reply-ping") ? (to, a) => mail.messagePing(to, a) : undefined,
    onPing: owner => upCount(owner, "ret_cal_unread_ping", ""),
    noPing: sender => !!opts.founder && profile(sender)?.handle === String(opts.founder).toLowerCase(),
    sign: (s: string) => crypto.createHmac("sha256", PRIV_KEY).update(s).digest("hex") });
  // Groups under Messages: a few hub-wide topics the founder sets; members post and reply in threads (badge only, no email)
  CHAT = chat({ q, now, profile, byHandle, body, modOf, memberOf, sameOrigin, readBody, json, tooMany, founder: opts.founder ? opts.founder.toLowerCase() : null,
    canPost: (id: string) => !q("SELECT 1 FROM msg_bans WHERE member=?").get(id),
    elsewhere: (id: string) => ({ dms: MSG ? MSG.unreadFor(id) : 0, feed: FEED ? FEED.newFor(id) : 0 }),
    notify: (to, a) => { alerts.post({ title: a.title, body: a.body, ctaLabel: a.ctaLabel, ctaUrl: a.ctaUrl, target: to, key: a.key, by: "groups" }); },
    ui: { ...MSG.ui, shell: (t: string, i: string, cls: string) => MSG!.ui.shell(t, i, cls, CHAT_CSS, CHAT_JS) } });
  MSG.setGroups(id => CHAT ? CHAT.unreadTotal(id) : 0);
  // Email settings per type and batched reply emails (Studio order cal-product-email-notif-v1, 12-11): one switch each for
  // messages (msg_prefs), replies (new, opt-in) and updates (the weekly "What's new" email's own list). Tag cal_email_notif_v1.
  { const N = notifMail({ q, hub: opts.publicUrl || "https://caldera.social", postal: POSTAL,
      sign: (s: string) => crypto.createHmac("sha256", PRIV_KEY).update(s).digest("hex"),
      addr: id => { try { return mail.notifAddr(id); } catch { return ""; } },
      profile: id => { const pr = profile(id); return pr?.handle ? { handle: pr.handle, name: pr.name } : null; },
      send: (opts.email?.send || opts.email?.resendKey) ? m => mail.sendRaw(m) : undefined,
      msg: { off: id => MSG!.emailOff(id), set: (id, on) => MSG!.setEmail(id, on) },
      news: { on: id => FEATURE.memberOn(id, mail.notifAddr(id), q("SELECT 1 FROM notif_prefs WHERE owner=? AND type='updates' AND val=1").get(id) !== undefined),
        set: (id, on) => FEATURE.setMember(mail.notifAddr(id), on) },
      page: (t, h) => mail.page(t, h),
      track: (_req, d, owner) => upCount(owner, `${NOTIF_TAG}:${d}`, "") });   // step per event: pref:on and pref:off on one day both count
    N.setShell((t, b) => mail.shell(t, b)); NOTIF = N;
    if (opts.email?.send || opts.email?.resendKey) { const t = setInterval(() => { N.sweep().catch(e => console.error("reply email", e?.message)); }, 60_000); t.unref?.(); } }
  // free tools: listings on profiles, a Workshop in the maker's city, a Market on the World map, /tools (links only, never hosted)
  LISTINGS = listings({ q, json, readBody, tooMany, ipOf, lookup: opts.listingsLookup, get: opts.listingsGet });
  TOOLS = tools({ q, now, hub: PUB(), profile, byHandle, body, modOf, memberOf, sameOrigin, readBody, json, navify, tooMany,
    founder: () => (opts.founder ? byHandle(String(opts.founder).toLowerCase())?.id : null) || null,
    verified: id => !!q("SELECT 1 FROM gh_accounts WHERE profile_id=? LIMIT 1").get(id) || !!q("SELECT 1 FROM gh_links WHERE profile_id=? LIMIT 1").get(id),
    notify: (to, a) => { alerts.post({ title: a.title, body: a.body, ctaLabel: a.ctaLabel, ctaUrl: a.ctaUrl, target: to, key: a.key, by: "tools" }); },
    gravity: (from, to, reason) => { try { q("INSERT INTO gravity VALUES (?,?,?,?,?)").run(from, to, now(), reason, null); } catch { /* never blocks a download */ } },
    fetch: globalThis.fetch, changed: () => { (FEED as any)?.bust?.(); },
    plugin: () => { try { const r = JSON.parse(fs.readFileSync(path.join(opts.siteDir || "", "releases.json"), "utf8")).releases?.find((x: any) => !x.hub); return r ? { version: String(r.version), date: String(r.date), title: r.title } : null; } catch { return null; } } });
  // the setup guide: a DM from the founder with what's still missing on a member's page (welcome + two follow-ups)
  GUIDE = opts.founder ? setupGuide({ q, now, hub: PUB(), founder: () => byHandle(String(opts.founder).toLowerCase())?.id || null,
    send: (f, t, text) => MSG ? MSG.system(f, t, text) : false, nameOf: id => String(profile(id)?.name || profile(id)?.handle || ""),
    stateOf: id => {
      const st = pageStateFor(id), u = unlockStateFor(id), pr = profile(id); if (!st || !u || !pr) return null;
      const b = body(pr), hosted = !!q("SELECT 1 FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(id);
      const daily: any[] = Array.isArray(b.daily) ? b.daily : [];
      return { hosted, missingBasics: C.pageChecklist(st).filter(i => !i.done && ["photo", "headline", "links"].includes(i.id)).map(i => i.id),
        richer: daily.some(d => d.headline) || (Array.isArray(b.topics) && b.topics.length >= 3), agents: !!u.agents, live: !!u.live, email: st.email,
        grouped: !!q("SELECT 1 FROM chat_posts WHERE author=? LIMIT 1").get(id) };
    } }) : null;
  if (GUIDE) { const g = GUIDE; const t = setInterval(() => { try { g.tick(); } catch (e: any) { console.error("setup guide", e?.message); } }, 10 * 60_000); t.unref?.(); }
  headerItems.push(me => { const pr = profile(me); return pr?.handle ? ext.headerItem({ id: me, handle: pr.handle }) : ""; });   // extension slot (caldera.social: Add to Apple Wallet)
  headerItems.push(me => MSG ? MSG.iconFor(me, true) : "");   // Messages + unread badge (DMs + groups), left of the bell in THE header
  const feedReady = Promise.resolve(true);

  // caldera.social/gh/<login>: anyone's public GitHub as a city (and README badges for previews and members)
  let ghMembers: { at: number; map: Map<string, string> } | null = null;
  const memberOfLogin = (login: string): string | null => {
    if (!ghMembers || Date.now() - ghMembers.at > 60_000) {
      const map = new Map<string, string>();
      for (const pr of q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]) { if (modOf(pr.handle, pr.id)) continue; for (const l of loginsOf(pr)) if (!map.has(l)) map.set(l, pr.handle); }
      ghMembers = { at: Date.now(), map };
    }
    return ghMembers.map.get(login.toLowerCase()) || null;
  };
  OPT.onForget(lc => { CH?.store.forget(lc); WORLD_FILES.dropData(); worldPng = null; });
  /** the GitHub app's own sign-in: public reads that need no member key */
  const appAuth = (): string | null => { try { const j = JSON.parse(fs.readFileSync(path.join(opts.dataDir, "github-oauth.json"), "utf8")); return j.client_id && j.client_secret ? "Basic " + Buffer.from(j.client_id + ":" + j.client_secret).toString("base64") : null; } catch { return null; } };
  const GHP = ghPreview({ pick: () => PICK.has(), googleFirst: (u) => !!EMP?.googleFirst(u), dataDir: opts.dataDir, hub: () => hubUrl(), fetch: opts.githubFetch || fetch, token: () => GH.anyToken(), refused: t => GH.keyRefused(t), appAuth, header: HEADER_MARK, tooMany, ipOf,
    saveArm: (req) => { const v = FUNNEL.vid(req); return v ? saveArm(v) : null; }, track: (req, step) => FUNNEL.track(req, step, SAVE_TEST),
    careerArm: (req) => { const v = FUNNEL.vid(req); return v ? careerArm(v) : null; }, trackCareer: (req, step) => { FUNNEL.track(req, step, CAREER_TEST); if (humanClick(req)) FUNNEL.track(req, step === "cg-b" ? "cg-b-h" : "cg-a-h", CAREER_TEST); },
    memberOf: memberOfLogin, memberCity: (h: string) => { const pr = byHandle(h); return pr && !modOf(pr.handle, pr.id) ? publicCityOf(h) : null; }, pause: opts.githubFetch ? 0 : 150,
    hidden: (login: string, ghId?: number) => OPT.out(login, ghId), isLand: (login: string) => FR?.store.get(login)?.state === "live", street: (login: string) => !memberOfLogin(login) && STREET.has(login),
    challengeButton: (login: string, req: http.IncomingMessage) => { const id = memberOf(req); return CH && CH.canCreate(id) && !memberOfLogin(login) ? challengeButton(login, CH.leftToday(id!)) : ""; } });

  // ---------------------------------------------------------------- public activity of the lands (landlog.ts, cal-product-public-cities-v1 part B)
  /** the switch (CALDERA_LAND_POLL=0: off), and the Privacy Policy that describes the log must be the live one */
  let noticeAt = 0, noticeOk = false;
  const noticeLive = () => { if (Date.now() - noticeAt < 60_000 && noticeAt) return noticeOk; noticeAt = Date.now(); try { noticeOk = !!opts.siteDir && fs.readFileSync(path.join(opts.siteDir, "privacy.html"), "utf8").includes(LANDLOG.notice); } catch { noticeOk = false; } return noticeOk; };
  const LANDS = landLog({ q, now: opts.now, fetch: (u, i) => (opts.githubFetch || fetch)(u, i), pause: opts.githubFetch ? 0 : 250, ready: () => process.env.CALDERA_LAND_POLL !== "0" && noticeLive(),
    auth: appAuth,
    lands: () => FR?.store.followed() || [], out: (l, id) => OPT.out(l, id) || !!memberOfLogin(l), refresh: (l, r) => FR?.refresh(l, r) });
  /** our own team and test accounts: their page views are not counted */
  const ownTeam = (r: http.IncomingMessage) => { const id = memberOf(r); if (!id) return false; if (q("SELECT 1 FROM count_excluded WHERE profile_id=?").get(id)) return true; const e = memberEmail(id); return !!e && isTestAddress(e); };
  // the street view: one city as an animated street (street.ts, cal-product-street-view-v1)
  const STREET = streetHub({ q, now: () => (opts.now || Date.now)(), dataDir: opts.dataDir, hub: opts.publicUrl || "https://caldera.social", ipOf, json, put: (k, t) => WORLD_FILES.put(k, t),
    events: () => GROWTH?.sim().events || [], battle: () => BATTLE?.state() || null, crew: (id, film) => BATTLE?.crewOf(id, film) || null,
    member: h => { const pr = byHandle(h); return pr?.handle && listed(pr) ? { id: pr.id, handle: pr.handle } : null; }, logins: id => { const pr = profile(id); return pr ? loginsOf(pr) : []; }, modeOf: id => PM.modeFor(profile(id)),
    land: l => { const x = FR?.store.get(l); return x?.state === "live" && !FR!.store.blocked(x.login, x.gh_id) ? { lc: x.lc, login: x.login, gh_id: x.gh_id } : null; }, out: (l, id) => OPT.out(l, id ?? undefined), memberOfLogin,
    team: ownTeam, pick: () => PICK.has() });
  OPT.onForget(() => STREET.drop());
  // "pick the winner": a duel of a settled battle (pick.ts, cal-product-pick-winner-v1). Off switch: CALDERA_PICK=0
  const PICK = pickHub({ q, now: () => (opts.now || Date.now)(), hub: opts.publicUrl || "https://caldera.social", on: () => process.env.CALDERA_PICK !== "0", ipOf, team: ownTeam, visitor: r => FUNNEL.pageVid(r),
    store: () => BATTLE?.store || null, handleOf: id => profile(id)?.handle || null, member: h => { const pr = byHandle(h); return pr?.handle && listed(pr) ? { id: pr.id, handle: pr.handle } : null; },
    logins: id => { const pr = profile(id); return pr ? loginsOf(pr) : []; }, out: l => OPT.out(l), dayEv: (h, n) => STREET.dayEv(h, n), put: (k, t) => WORLD_FILES.put(k, t) });
  OPT.onForget(lc => LANDS.forget(lc)); GROWTH?.setLands((a, b) => LANDS.film(a, b)); GROWTH?.setPushes((a, b) => LANDS.topPushes(a, b)); (admin as any).landlog = LANDS;
  if (!opts.githubFetch && process.env.CALDERA_NO_TIMERS !== "1") setInterval(() => { LANDS.tick().catch(e => console.error("[landlog]", e?.message)); }, 60_000).unref();

  // ---------------------------------------------------------------- the Frontier (frontier.ts): unclaimed GitHub lands on the world's edge
  const FR: ReturnType<typeof frontier> | null = process.env.CALDERA_FRONTIER === "0" ? null : frontier({ q, hub: () => opts.publicUrl || "https://caldera.social",
    memberOf: r => memberOf(r), handleOf: id => profile(id)?.handle || null,
    memberByName: login => { const h = memberOfLogin(login) || (byHandle(login.toLowerCase()) ? login.toLowerCase() : null); const pr = h ? byHandle(h) : null; return pr ? { id: pr.id, handle: pr.handle } : null; },
    memberLogin: login => !!memberOfLogin(login),
    ghAccount: r => { const a = GH.account(r); return a ? { gh_id: Number(a.gh_id), login: String(a.login || ""), profile_id: a.profile_id || null, handle: a.handle || (a.profile_id ? profile(a.profile_id)?.handle || null : null) } : null; },
    ghUser: login => GHP.user(login),
    ghRepos: async login => { const g = await GHP.get(login, null); return g.ok ? g.p.city.districts.flatMap((d: any) => d.repos || []) : null; },
    opt: OPT, log: LANDS, orgStars: l => SEEDS ? SEEDS.orgStars(l) : Promise.resolve(null), claimed: (r, id) => CAMP.note(r, "claim", id),
    sameOrigin: r => sameOrigin(r), readBody: r => readBody(r), json: (r, s2, b) => json(r, s2, b), tooMany, ipOf,
    alertPost: o => { try { alerts.post(o); } catch (e: any) { console.error("[frontier] alert", e?.message); } },
    landGone: login => { ghMembers = null; LANDS.forget(login.toLowerCase());   // a claim: /gh/<login> is the member's page at once
      try { BATTLE?.landGone(login); } catch (e: any) { console.error("[frontier] refunds", e?.message); } },
    leaveBattles: id => BATTLE?.leave(id),
    connect: (a, b, why) => { befriend(a, b, "invite", now(), why); worldCache = null; },
    changed: () => { worldCache = null; worldPng = null; } });
  (admin as any).frontier = FR;
  const SEEDS: LandSeeder | null = FR && landSeeder({ q, S: FR.store, opt: OPT, log: LANDS, on: () => LANDS.on(), first: FRONTIER_SEED, now: opts.now, pause: opts.githubFetch ? 0 : 400, changed: () => { worldCache = null; },
    isMember: (login, id) => !!memberOfLogin(login) || !!byHandle(login.toLowerCase()) || (id ? !!q("SELECT 1 FROM gh_accounts WHERE gh_id=? AND profile_id IS NOT NULL").get(id) : false) });
  (admin as any).landseed = SEEDS;
  // ---------------------------------------------------------------- challenge links (challenge.ts, Studio order cal-product-challenge-link-v1): CHALLENGE_LIVE=1 turns them on
  CH = challengeHub({ q, now: opts.now, live: () => process.env.CHALLENGE_LIVE === "1",
    memberOf: r => memberOf(r),
    agentOwner: r => { const m = /^Bearer\s+(\S+)$/i.exec(String(r.headers.authorization || "")); if (!m) return null;
      const t = q("SELECT owner FROM agent_tokens WHERE hash=? AND revoked IS NULL").get(crypto.createHash("sha256").update(m[1]!).digest("hex")) as any; return t?.owner || null; },
    handleOf: id => profile(id)?.handle || null, byHandle: h => byHandle(h)?.id || null,
    memberByLogin: login => { const h = memberOfLogin(login); const pr = h ? byHandle(h) : null; if (!pr) return null;
      // joined, or added this GitHub if that came later
      const l = q("SELECT MAX(ts) t FROM gh_links WHERE profile_id=? AND lower(login)=?").get(pr.id, login.toLowerCase()) as any, a = q("SELECT MAX(created) t FROM gh_accounts WHERE profile_id=? AND lower(login)=?").get(pr.id, login.toLowerCase()) as any;
      return { id: pr.id, created: Math.max(0, ...[pr.created, l?.t, a?.t].map(x => Date.parse(x || "") || 0)) }; },
    fights: id => !BATTLE?.store.opts().some(o => o.p === id && o.out),
    hidden: login => OPT.out(login), takeOff: (login, stop) => { if (memberOfLogin(login)) return stop(); OPT.take(login, stop, FR?.store.get(login)?.gh_id); FR?.takeOff(login, "Do not challenge me"); },
    ghRepos: async login => { const g = await GHP.get(login, null); return g.ok ? g.p.city.districts.flatMap((d: any) => d.repos || []) : null; },
    sameOrigin: r => sameOrigin(r), readBody: r => readBody(r), json: (r, s2, b) => json(r, s2, b), tooMany, ipOf,
    visitor: r => FUNNEL.pageVid(r), signal: r => FUNNEL.vid(r),
    page: v => challengePage(v), card: v => challengeCard(v),
    shots: n => BATTLE ? BATTLE.store.shots(n).map(s => ({ a: s.a, d: s.d, f: s.f, usd: usdOf(s), blocked: s.blocked })) : [],
    ran: n => !!BATTLE?.store.hasNight(n),
    notFound: r => { r.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" }); r.end(notFoundPage()); },
    hub: () => hubUrl() });
  // the seed list: a few lands every 2 minutes, from 3 minutes after start, until the list is done (CALDERA_FRONTIER_SEED=0: off)
  if (FR && !opts.githubFetch && process.env.CALDERA_FRONTIER_SEED !== "0") {
    try { const n = FR.reheight(); if (n) console.log(`[frontier] reheight: ${n} lands`); } catch (e: any) { console.error("[frontier] reheight", e?.message); }
    setTimeout(() => { if (Date.now() - Number(SEEDS?.get("pruned") || 0) < 20 * 3600_000) return; SEEDS?.set("pruned", String(Date.now()));   // once a day, not at each restart
      FR.pruneSeeds().then(r => console.log(`[frontier] prune: checked ${r.checked}, removed ${r.pruned.length}`)).catch(e => console.error("[frontier] prune", e?.message)); }, 60_000).unref();   // Mike 11-20: famous or friends only
    const t0 = setTimeout(() => { const t = setInterval(() => { SEEDS?.tick().then(n => { if (n) console.log(`[frontier] seeded ${n}`); }).catch(e => console.error("[frontier] seed", e?.message)); }, 60_000); t.unref(); }, 180_000); t0.unref();
  }

  // the big footer from the site build (assets/footer.html), re-read when the site is redeployed
  let footerAt = 0, footerChecked = 0;
  const freshFooter = () => { if (!opts.siteDir || Date.now() - footerChecked < 30_000) return; footerChecked = Date.now();
    try { const f = path.join(opts.siteDir, "assets", "footer.html"), mt = fs.statSync(f).mtimeMs; if (mt !== footerAt) { footerAt = mt; setSiteFooter(fs.readFileSync(f, "utf8")); } } catch { /* the short footer */ } };
  // HSTS only when the hub is served over HTTPS (a plain-http dev or test hub must not pin browsers to https)
  const HSTS = /^https:\/\//i.test(opts.publicUrl || "") ? "max-age=31536000" : "";
  const server = http.createServer(async (req, res) => {
    freshFooter();
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    res.setHeader("content-security-policy", BASE_CSP);
    if (HSTS) res.setHeader("strict-transport-security", HSTS);
    guardLinks(req, res, [], () => headerFor(req, (() => { try { return new URL(req.url || "/", "http://hub").pathname; } catch { return "/"; } })()));
    try {
      if (req.method === "HEAD") {   // link checkers (e.g. the Obsidian directory) probe with HEAD: answer like GET, without a body
        req.method = "GET"; (req as any).wasHead = true; const end = res.end.bind(res);
        (res as any).write = () => true; (res as any).end = (..._a: unknown[]) => end();
      }
      if (limited(req)) return json(res, 429, { error: "slow down" });
      const url = new URL(req.url || "/", "http://hub");
      // ids arrive percent-encoded ("cal%3A...") when a proxy passes the raw URI through; API routes match the decoded form
      const p = url.pathname.startsWith("/v1/") ? url.pathname.replace(/%3A/gi, ":") : url.pathname;
      if (req.method === "OPTIONS") return json(res, 204, {});
      REFS.hit(req, url); CAMP.hit(req, url); FLOWS.ran(req, p); AUTHO.view(req, res, p);   // page views in memory, so a sign-in start with none before it is "direct" (cal-product-robot-tag-v1)
      if (WORLD_FILES.route(req, res, p)) return;   // /world's cached script, style and data files (cal-product-world-weight-v1)
      if (url.search.includes("asc=")) AS.capture(req, res, url);   // Agency Super click id, 30-day first-party cookie
      // email click-through per member (2026-10-29): our emails tag every link ?src=email-<kind>; a signed-in member who
      // arrives through one is recorded once per day per kind, so the Features tab can measure whether the daily summary
      // brings people back (caldera-agg reads email_clicks). Counting never breaks a request.
      if (req.method === "GET" && /^email-[a-z-]{1,30}$/.test(url.searchParams.get("src") || "")) {
        try { const who = memberOf(req); if (who) q("INSERT OR IGNORE INTO email_clicks VALUES (?,?,?)").run(who, funnelDay(), url.searchParams.get("src")); } catch { /* best effort */ }
      }
      // per-send click record (12-24): a mail link carries ?mt=<token>; a real reader's first click marks that send, also when
      // the reader is signed out (the daily summary and the Armory alert had no click number without a sign-in). An
      // unsubscribe is not a click, and a HEAD probe (link checkers) is not a reader. The token signs nobody in.
      if (req.method === "GET" && !(req as any).wasHead && url.searchParams.has("mt") && !p.startsWith("/u/")) {
        try { mail.tokenClick(url.searchParams.get("mt"), String(req.headers["user-agent"] || "")); } catch { /* best effort */ }
      }
      // the shared learning loop (Growth Engine, 11-06): a click from a learning email, tied to the member by the link's opaque
      // token (never an address in the URL) or their sign-in; and the daily's goal, a signed-in return visit within 48 h of it.
      // Fire-and-forget: never blocks the page, never throws.
      if (req.method === "GET") {
        try {
          const camp = url.searchParams.get("utm_campaign") || "";
          const lp = url.searchParams.get("lp") || "";   // click-only programs (11-26); an unsubscribe is not a click
          if (/^caldera_[a-z_]{1,30}$/.test(lp) && !p.startsWith("/u/")) mail.learnClick({ program: lp, token: url.searchParams.get("lt"), member: () => null, ip: ipOf(req), ua: String(req.headers["user-agent"] || "") });
          else if (/^caldera_[a-z_]{1,30}$/.test(camp)) mail.learnClick({ program: camp, token: url.searchParams.get("lt"), member: () => memberOf(req), ip: ipOf(req), ua: String(req.headers["user-agent"] || "") });
          if (mail.learnPending() && /(^|;\s*)(cal_own|cal_s)=/.test(String(req.headers.cookie || "")) && !/^\/(v1|assets|t)\//.test(p) && !/\.(js|css|png|svg|jpe?g|webp|ico|json|txt|xml|woff2?)$/i.test(p)) {
            const me = memberOf(req); if (me) mail.learnGoal(me, "visit");
          }
        } catch { /* best effort */ }
      }
      if (req.method === "GET" && url.searchParams.get("src") === "homescreen") FUNNEL.track(req, "homescreen_open", p.slice(0, 40));
      if (req.method === "GET" && url.searchParams.get("src") === "teamdm") FUNNEL.track(req, "ret_cal_team_dm_visit", p.slice(0, 40));   // a tap in the team hello message (teamdm.ts)
      if (req.method === "GET" && /^fe_cal_plugin_(readme|settings)$/.test(url.searchParams.get("src") || "")) FUNNEL.track(req, "fe_cal_plugin_readme", url.searchParams.get("src")!.slice(14) + ":" + p.slice(0, 30));   // plugin README / settings tab link (12-07)
      // the "Open Obsidian and sync" button in the Obsidian reconnect mail: count the tap, then hand over to Obsidian
      if (req.method === "GET" && p === "/o/open") {
        if (url.searchParams.get("src") === "obsreconnect") FUNNEL.track(req, "ret_cal_obsidian_reconnect_open", "");
        return emailPage(res, 200, "Opening Obsidian", `<h1>Opening Obsidian</h1><p>Your browser may ask first: choose Open. Caldera syncs while Obsidian is open with the Caldera plugin on.</p><p><a class="btn" href="obsidian://caldera">Open Obsidian</a></p><p class="mut">Nothing happened? Open Obsidian yourself. If Caldera is off: Settings, then Community plugins, and turn Caldera on.</p><script>setTimeout(function(){location.href='obsidian://caldera'},300)</script>`); }
      if (req.method === "GET" && /^\/messages\/@/.test(p)) { const ms = url.searchParams.get("src"); if (ms === "hellomail") FUNNEL.track(req, "fe_cal_hello_mail_click", p.slice(10, 50)); else if (ms === "kudosmail") FUNNEL.track(req, "ret_cal_kudos_mail_open", p.slice(10, 50)); else if (ms === "sumreply") FUNNEL.track(req, "ret_cal_summary_reply_click", p.slice(10, 50)); }   // lifemail.ts
      if (req.method === "GET" && url.searchParams.get("src") === "mpush") FUNNEL.track(req, "ret_cal_push_open", p.slice(0, 40));   // a tap on a message alert (msgpush.ts)
      if (req.method === "GET" && url.searchParams.get("src") === "npush") FUNNEL.track(req, "ret_push_open", p.slice(0, 40));   // a tap on a neighbour note (neighbourpush.ts)   // a launch from the home screen icon (manifest start_url)
      // the /world strip "From people you follow" (order caldera-follow-button, 12-04): a row tap, detail = the followed handle
      if (req.method === "POST" && p === "/v1/ff/ev") {
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const me = memberOf(req); let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 200) break; }
        let j: any = {}; try { j = JSON.parse(b0); } catch { /* ignore */ }
        if (me && j?.ev === "click" && typeof j.h === "string" && /^[a-z0-9-]{1,40}$/.test(j.h) && byHandle(j.h)) FUNNEL.track(req, "follow_strip_click", j.h);
        res.writeHead(204, { "cache-control": "no-store" }); return res.end();
      }
      if (req.method === "POST" && p === "/v1/sayhi/ev") {   // say-hi starters (12-05): the composer opened on a Builders to meet row
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const me = memberOf(req); let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 60) break; }
        const h = b0.trim().toLowerCase().replace(/^@/, ""), t = me && /^[a-z0-9-]{1,40}$/.test(h) ? byHandle(h) : null;
        if (t && t.id !== me) FUNNEL.track(req, "sayhi_open", t.handle);
        res.writeHead(204, { "cache-control": "no-store" }); return res.end();
      }
      // neighbour push (neighbourpush.ts, ret-caldera-neighbour-push): service worker, key, subscribe, the words of the last note
      if (req.method === "GET" && p === "/u/neighbours") {
        const me = memberOf(req), mp = me ? profile(me) : null;
        if (!mp?.handle) { res.writeHead(302, { location: "/signin?back=" + encodeURIComponent("/u/neighbours"), "cache-control": "no-store" }); return res.end(); }
        FUNNEL.track(req, "ret_push_page", String(url.searchParams.get("from") || "").slice(0, 10));
        return emailPage(res, 200, "New neighbours", nbPage(`/@${mp.handle}/city.html`, NPUSH.isOn(me!))); }
      if (req.method === "GET" && p === "/sw.js") { res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/" }); return res.end(SW_JS); }
      if (p.startsWith("/v1/push/")) {
        const me = memberOf(req);
        if (req.method === "GET" && p === "/v1/push/latest") { const l = me ? NPUSH.latest(me) : null; if (!l) { res.writeHead(204, { "cache-control": "no-store" }); return res.end(); } return json(res, 200, l); }
        if (req.method === "POST" && (p === "/v1/push/sub" || p === "/v1/push/unsub")) {
          if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
          if (!me) return json(res, 401, { error: "Sign in first." });
          let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 4000) break; }
          let j: any = {}; try { j = JSON.parse(b0 || "{}"); } catch { /* empty */ }
          const kind = j.kind === "msg" ? "msg" : "nb";
          if (p === "/v1/push/unsub") { NPUSH.unsubscribe(me, typeof j.endpoint === "string" ? j.endpoint : undefined, kind); return json(res, 200, { on: kind === "msg" ? NPUSH.msgOn(me) : NPUSH.isOn(me) }); }
          return NPUSH.subscribe(me, j.sub || j, j.tz, kind) ? json(res, 200, { on: true }) : json(res, 400, { error: "That subscription did not look right." });
        }
        if (req.method === "POST" && p === "/v1/push/ev") { let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 40) break; }
          const ev = b0.trim(); if (me && ev === "ask_view") FUNNEL.track(req, "ret_cal_push_ask_view", "");
          else if (me && /^(blocked|unsupported:(ios|other))$/.test(ev)) FUNNEL.track(req, ev === "blocked" ? "ret_push_blocked" : "ret_push_unsupported", ev.split(":")[1] || "");
          res.writeHead(204, { "cache-control": "no-store" }); return res.end(); }
        if (req.method === "GET" && p === "/v1/push/key") return json(res, 200, { key: NPUSH.publicKey(), on: me ? NPUSH.isOn(me) : false });
      }
      if (req.method === "POST" && p === "/v1/a2hs/ev") {
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const me = memberOf(req); let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 20) break; }
        const ev = b0.trim();
        if (me && /^(shown|accept|added|dismiss|ios_steps)$/.test(ev)) {
          FUNNEL.track(req, ("a2hs_" + ev) as any, "");
          if (ev === "shown" || ev === "ios_steps") q("INSERT INTO a2hs (profile_id, shown, ts) VALUES (?,?,?) ON CONFLICT(profile_id) DO UPDATE SET shown=COALESCE(shown,0)+1").run(me, 1, Date.now());
          if (ev === "dismiss" || ev === "added") q("INSERT INTO a2hs (profile_id, shown, done, ts) VALUES (?,0,?,?) ON CONFLICT(profile_id) DO UPDATE SET done=COALESCE(done, excluded.done), ts=excluded.ts").run(me, ev, Date.now());
        }
        res.writeHead(204, { "cache-control": "no-store" }); return res.end();
      }
      if (req.method === "GET" && p === "/manifest.webmanifest") { res.writeHead(200, { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" }); return res.end(MANIFEST); }   // * : sandboxed profile pages fetch it from an opaque origin
      if (req.method === "GET" && p === "/v1/me/badges") {   // the signed-in header polls this: unread messages + alerts, nothing else
        // the cookie on hub pages; the header's short-lived token on sandboxed pages (profiles, cities), which send no cookie
        const tk = readAct(url.searchParams.get("t")), me = memberOf(req) || (tk && tk.h === BADGE_KIND && profile(tk.v) ? tk.v : null);
        res.setHeader("cache-control", "no-store"); res.setHeader("vary", "Cookie");
        if (!me) return json(res, 401, { error: "signed out" });
        const m = unreadMsgs(me), al = alerts.forOwner(me, alertKind(me), 20).filter((a: any) => !a.read).length;
        return json(res, 200, { messages: m.unread, from: m.from, groups: m.groups, alerts: al, feed: FEED ? FEED.newFor(me) : 0 });
      }
      if (req.method === "GET" && p === "/me/city") {   // "your city" from an announcement: caldera.social/@<you>/city.html
        const me = memberOf(req), pr = me ? profile(me) : null;
        res.writeHead(302, { location: pr?.handle ? `/@${pr.handle}/city.html` : "/signin", "cache-control": "no-store" }); return res.end(); }
      if (/^\/(join(\/go)?|go\/join-person|v1\/gate\/ev)$/.test(p) && await JOIN!.route(req, res, url, p)) return;   // the profile-type selector + touchpoint counts
      // crawlers never start OAuth (they ignore robots.txt's /auth/ rule and opened every member's Message gate, 11-02)
      if (/^\/auth\/(github|google)(\/callback)?$/.test(p) && AUTH_CRAWLER_UA.test(String(req.headers["user-agent"] || ""))) { res.writeHead(403, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" }); return res.end("Sign-in needs a browser."); }
      if (p.startsWith("/auth/")) AUTHO.watch(req, res, url, p);
      if (/^\/(v1\/page\/claim(\/confirm)?|v1\/home\/connect-(dismiss|click)|v1\/email\/nudge-off|auth\/google(\/callback)?|start(\/confirm)?|settings(\/page|\/photo|\/typed|\/typed\/img|\/obsidian)?|me|join\/(designer|business|developer))$/.test(p) && await EMP!.route(req, res, url, p)) return;   // email pages (falls through for everyone else)   // email pages (falls through for everyone else)
      // "Use my GitHub" on the home box (order conv-caldera-github-no-typing): count the tap, mark the browser so the sign-up is credited
      if (req.method === "GET" && p === "/auth/github" && url.searchParams.get("tp") === "ghbtn" && !memberOf(req)) {
        FUNNEL.track(req, "cal_gh_btn_tap", ""); res.setHeader("set-cookie", [`cal_ghbtn=1; Path=/; Max-Age=${7 * 86400}; SameSite=Lax; HttpOnly${PUB().startsWith("https:") ? "; Secure" : ""}`]); }
      if (/^\/(auth\/github|me$|me\/upload$|settings$|settings\/(status|claim)$|alerts$|v1\/github\/)/.test(p) && await GH.route(req, res, url)) return;
      if (/^\/(feed(\/|$)|v1\/feed$|v1\/posts|v1\/agent\/|settings\/agents$|v1\/comments\/|v1\/me\/notices$)/.test(p) && await FEED!.route(req, res, url, p)) return;
      if (p.startsWith("/v1/gifts") && await GIFTS!.route(req, res, p)) return;
      if (/^\/(messages\/groups|v1\/groups)(\/|$)/.test(p) && CHAT && await CHAT.route(req, res, url, p)) return;
      if (/^\/(tools|downloads|v1\/tools)(\/|$)/.test(p) && TOOLS && await TOOLS.route(req, res, url, p)) return;
      if (p.startsWith("/v1/listings/") && LISTINGS && await LISTINGS.route(req, res, p)) return;
      // founder only: send the setup guide to members who joined before it existed ({dry:true} previews it)
      if (p === "/v1/admin/setup-guide/switch" && GUIDE && (req.method === "POST" || req.method === "GET")) {   // founder: welcome + setup nudges on/off (default off)
        const me = memberOf(req), f = opts.founder ? byHandle(String(opts.founder).toLowerCase()) : null;
        if (!me || !f || me !== f.id) return json(res, 403, { error: "founder only" });
        if (req.method === "GET") return json(res, 200, { on: GUIDE.isOn() });
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const b = await readBody(req).catch(() => ({})) as any;
        return json(res, 200, GUIDE.setOn(!!b?.on));
      }
      if (p === "/v1/admin/setup-guide" && req.method === "POST" && GUIDE) {
        const me = memberOf(req), f = opts.founder ? byHandle(String(opts.founder).toLowerCase()) : null;
        if (!me || !f || me !== f.id) return json(res, 403, { error: "founder only" });
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const b = await readBody(req).catch(() => ({}));
        return json(res, 200, { results: GUIDE.backfill(!!b?.dry) });
      }
      if (req.method === "GET" && url.searchParams.get("src") === "email-message-ping" && /^\/messages\/@/.test(p)) FUNNEL.track(req, "ret_cal_unread_ping_open", "");   // the ping's Reply tap
      if (req.method === "GET" && p === "/messages/@" + TEAM_HANDLE && TEAM) { const me0 = memberOf(req); if (me0) try { TEAM.opened(me0); } catch { /* counting never breaks a page */ } }
      if (/^\/(messages(\/|$)|v1\/messages\/)/.test(p) && await MSG!.route(req, res, url, p)) return;
      if (p.startsWith("/v1/notif/")) {
        if (p === "/v1/notif/prefs" && !sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        if (await NOTIF!.route(req, res, url, p, memberOf(req), () => readBody(req), json)) return; }
      if (req.method === "GET" && url.searchParams.get("src") === "email-notif-replies") FUNNEL.track(req, NOTIF_TAG, "click:replies");   // a tap in a reply email (notifmail.ts)
      if (/^\/(me\/building\/?|v1\/tags|v1\/people\/[a-z0-9-]+\/similar-stack$|v1\/intro\/|v1\/me\/intro-state|v1\/owner\/cal:[^/]+\/intros)/.test(p) && await B.route(req, res, url, p)) return;

      if (req.method === "GET" && p === "/v1/weather") { const w = await WX.forIp(ipOf(req)); res.setHeader("cache-control", "no-store"); return json(res, 200, w || { c: null }); }   // the requester's own weather, never stored
      if (req.method === "GET" && p === "/v1/info") return json(res, 200, { name: "Caldera Hub", protocol: C.PROTOCOL_VERSION, profiles: (q("SELECT COUNT(*) c FROM profiles WHERE " + counted("id")).get() as any).c, agent_posting: { endpoint: "/v1/agent/posts", docs: "/guide#f-agent-posts" } });
      if (req.method === "GET" && p === "/v1/gardens/recent" && !C.gardenEnabled()) return json(res, 404, { error: "not found" });
      if (req.method === "GET" && (p === "/gardens" || p === "/gardens/") && !C.gardenEnabled()) { res.writeHead(301, { location: "/" }); return res.end(); }
      if (req.method === "GET" && p === "/v1/gardens/recent") return json(res, 200, { notes: recentGardenNotes(Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 60))) });
      if (req.method === "GET" && (p === "/gardens" || p === "/gardens/")) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" });
        return res.end(navify(gardensPage(recentGardenNotes(80), opts.publicUrl || "https://caldera.social")));
      }
      { const g = p.match(/^\/g\/([a-z0-9][a-z0-9-]{1,29})\/?$/);
        if (req.method === "GET" && g) {
          res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" });
          return res.end(navify(groupPage({ slug: g[1], hub: opts.publicUrl || "https://caldera.social", members: groupMembers(g[1]) })));
        } }
      if (req.method === "GET" && p === "/v1/world") { res.setHeader("cache-control", "public, max-age=60"); const w = worldNow(); return json(res, 200, { at: w.at, members: w.members, links: w.links, city: w.city, orpheus: ORPH.publicList(h => { const pr = byHandle(h); return !!pr && listed(pr); }) }); }
      if (POINTS && /^\/(points(\/|$)|v1\/points\/|p\/\d)/.test(p) && await POINTS.route(req, res, url, p)) return;   // Caldera Points (promote.ts)
      if (CH && (p.startsWith("/vs/") || p === "/v1/challenges" || p === "/v1/challenges/counts" || p === "/v1/challenges/seen") && await CH.route(req, res, url, p)) return;
      if (BATTLE && (p.startsWith("/v1/world/battle") || p === "/v1/world/clock" || p === "/v1/agent/battle" || p === "/v1/agent/battle/move" || p === "/v1/agent/battle/practice" || p === "/v1/agent/activity" || p === "/v1/agent/invite" || p === "/v1/agent/invite/allow" || p === "/v1/agent/ask" || p === "/v1/agent/card/dismiss" || p === "/agents" || p === "/agents/" || p === "/agents.md" || p === "/skill.md" || p === "/v1/agent/practice-open" || p.startsWith("/agents/i/") || p.startsWith("/agents/m/") || p.startsWith("/agents/claim/") || p.startsWith("/a/") || p === "/u/battle" || p === "/u/armory" || p.startsWith("/email/")) && await BATTLE.route(req, res, p, url)) return;
      if (FR && (p.startsWith("/v1/frontier/") || p.startsWith("/claim/") || p === "/add") && await FR.route(req, res, url)) return;
      if (GROWTH && (p.startsWith("/v1/world/") || p === "/hooks/github") && await GROWTH.route(req, res, p, url)) return;
      if (INX && req.method === "GET" && /^\/[0-9a-f]{32}\.txt$/.test(p)) { const k = INX.keyFile(p); if (k) { res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" }); return res.end(k); } }
      if (LB && (p === "/leaderboard" || p === "/leaderboard/" || p === "/v1/leaderboard/rows") && await LB.route(req, res, p, url)) return;
      if (req.method === "GET" && p === "/v1/world/land") { res.setHeader("cache-control", "public, max-age=120"); return json(res, 200, landNow()); }
      if (req.method === "GET" && p === "/v1/world/live") { res.setHeader("cache-control", "no-store"); return json(res, 200, worldLive(url.searchParams.get("since"))); }
      if ((p === "/v1/streets" || p.startsWith("/street/") || p.startsWith("/v1/street/")) && STREET.route(req, res, p, url)) return;
      if (p.startsWith("/pick") && PICK.route(req, res, p, url)) return;
      if (req.method === "GET" && (p === "/world" || p === "/world/")) {
        // embed=1 (LOOP.md b.6): only the map, for the homepage block's muted in-place replay; framed by our own pages only, sandboxed, not indexed
        const embed = url.searchParams.get("embed") === "1" && url.searchParams.get("view") === "battle";
        // world_visit (order caldera-world-join-bar-and-count, 12-03): one per signed-out visitor a day, bots and the home replay frame out; the base for joins from /world
        if (url.searchParams.get("embed") !== "1" && !memberOf(req)) JOIN?.record(req, "world", "visit");
        if (embed) res.setHeader("x-frame-options", "SAMEORIGIN");
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", ...(embed ? { "x-robots-tag": "noindex" } : {}),
          "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; " + (embed ? "frame-ancestors 'self'; sandbox allow-scripts allow-same-origin" : "frame-ancestors 'none'") });
        const wp = worldRender(embed, (me => me ? profile(me)?.handle || null : null)(memberOf(req)));
        // the replay link's share picture (LOOP.md a.6): /world?view=battle&replay=1 (&city=handle) shows last night's battle picture
        let og: { image: string; alt: string } | null = null;
        if (BATTLE && url.searchParams.get("view") === "battle" && url.searchParams.get("replay") === "1") { try { og = BATTLE.og(url.searchParams.get("city"), url.searchParams.get("night")); } catch (e: any) { console.error("battle og", e?.message); } }
        const ea = (t: string) => t.replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
        // "From people you follow" (order caldera-follow-button, 12-04): a returning member sees what the people they follow added since their last session
        let wpo = wp; const wme = embed ? null : memberOf(req);
        if (wme) try { const since = memberSession(req, wme); if (since != null) { const rows = followedSince(wme, since), st = followStrip(rows, since);
          if (st.html) { wpo = wpo.replace('<div class="w-maps">', () => st.html + '<div class="w-maps">'); FUNNEL.track(req, "follow_strip_view", st.detail); } } } catch (e: any) { console.error("follow strip", e?.message); }
        // Meetups (meetups.ts, caldera-meetup-posts): signed-in members, plain world view, before the extras
        if (wme && url.searchParams.get("view") !== "battle" && wpo.includes('<section class="w-extras"')) try {
          const place = CITY_PREF.get(wme).place, slug = place ? cySlug(place) : "";
          const rows = MEET.list(wme, slug).map(r => { const pr = profile(r.owner), j = pr ? jpPerson(pr) : null;
            return pr?.handle ? { ...r, poster: { handle: pr.handle, avatar: j?.avatar || null }, who: r.mine ? MEET.who(r.id, wme).map(id => profile(id)?.handle).filter(Boolean) as string[] : undefined } : null; }).filter(Boolean) as any[];
          const err = String(url.searchParams.get("mu") || ""), html = muSection({ city: place, slug, rows, hasOpen: MEET.openOf(wme) != null, err: /^(empty|long|open|gone)$/.test(err) ? err : "" });
          wpo = wpo.replace('<section class="w-extras"', () => html + '<section class="w-extras"'); FUNNEL.track(req, "meetup_view", String(rows.length));
        } catch (e: any) { console.error("meetups", e?.message); }
        // "Invite one person you work with" (colleaguecard.ts, caldera-bring-a-colleague): members with a full profile, plain world view, until closed
        if (wme && url.searchParams.get("view") !== "battle") try { const mp = profile(wme);
          if (mp?.handle && listed(mp) && String(mp.name || "").trim() && String(mp.headline || "").trim() && cityOf(mp.handle)?.buildings && !(q("SELECT closed FROM colleague_card WHERE profile_id=?").get(wme) as any)?.closed) {
            const n = (q("SELECT COUNT(*) n FROM referrals WHERE inviter=? AND via='colleague'").get(wme) as any).n as number;
            wpo = wpo.replace("</body>", () => colleagueCard(PUB(), mp.handle, n) + "</body>"); FUNNEL.track(req, "colleague_card_shown", "");
          } } catch (e: any) { console.error("colleague card", e?.message); }
        return res.end(og ? wpo.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${ea(og.image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${ea(og.alt)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${ea(og.image)}"><meta name="twitter:image:alt" content="${ea(og.alt)}">`) : wpo);
      }
      if (req.method === "GET" && /^\/gh\/[A-Za-z0-9-]+\/?$/.test(p)) { const hero = url.searchParams.get("hero") === "sample"; FUNNEL.track(req, "preview", hero ? "hero=sample" : undefined);
        if (hero && !memberOf(req)) res.setHeader("set-cookie", `cal_hero=sample; Path=/; Max-Age=${7 * 86400}; SameSite=Lax; Secure`); }
      if (req.method === "GET" && /^\/gh\/[A-Za-z0-9-]+\/career$/.test(p)) FUNNEL.track(req, "career");
      if (req.method === "GET" && /^\/gh\/[A-Za-z0-9-]+\/career$/.test(p) && url.searchParams.get("s") === "1") FUNNEL.track(req, "career-shared");
      if ((p === "/gh" || p.startsWith("/gh/")) && await GHP.route(req, res, url, p)) return;
      // a handle merged into another profile: every old link (page, city, notes, badge, card) goes to the survivor
      { const ma = p.match(/^\/@([a-z0-9-]+)(\/.*)?$/);
        if (ma && (req.method === "GET" || req.method === "HEAD") && !byHandle(ma[1])) { const al = aliasOf(ma[1]), to = al ? profile(al.id) : null;
          if (to?.handle && to.handle !== ma[1]) { res.writeHead(302, { location: `/@${to.handle}${ma[2] || "/"}${url.search}`, "cache-control": "no-cache" }); return res.end(); } } }
      // README badge (order caldera-github-readme-badge, 12-04): /v1/badge/<handle>.svg is the image; /c/<handle>?tp=badge is its link.
      // A visit counts as badge_visit (funnel, detail = handle) and gate_events tp=badge ev=visit; the cal_tp cookie credits a later sign-up to the badge.
      { const vb = p.match(/^\/v1\/badge\/([a-z0-9-]+)\.svg$/); if ((req.method === "GET" || req.method === "HEAD") && vb) { if (/github-camo/i.test(String(req.headers["user-agent"] || ""))) { const bp = byHandle(vb[1]); if (bp && !rbGet(bp.id)?.on) rbSet(bp.id, true, "camo"); } await GHP.memberBadge(res, vb[1], ((st: string | null) => st === "card" || st === "flat" ? st : "see")(url.searchParams.get("style"))); return; } }
      { const cb = p.match(/^\/c\/([a-z0-9-]{1,40})\/?$/); if ((req.method === "GET" || req.method === "HEAD") && cb) {
        const al = byHandle(cb[1]) ? null : aliasOf(cb[1]), h = byHandle(cb[1])?.handle || (al ? profile(al.id)?.handle : null);
        if (!h) { res.writeHead(302, { location: "/", "cache-control": "no-cache" }); return res.end(); }
        const me = memberOf(req), own = !!me && profile(me)?.handle === h, tp = okTp(url.searchParams.get("tp"));
        const hd: Record<string, any> = { location: `/@${h}/city.html`, "cache-control": "no-store", "x-robots-tag": "noindex" };
        if (tp === "badge" && req.method === "GET" && !own) {
          FUNNEL.track(req, "badge_visit", h); JOIN?.record(req, "badge", "visit");
          if (!me) hd["set-cookie"] = `cal_tp=badge; Path=/; Max-Age=${30 * 86400}; SameSite=Lax; Secure`;
        }
        // sample city hero (conv-caldera-sample-city-hero): a tap on the homepage tile; not a touchpoint (the hero has no join button)
        if (url.searchParams.get("tp") === "hero" && req.method === "GET" && !own) FUNNEL.track(req, "cal_sample_city_tap", h);
        res.writeHead(302, hd); return res.end(); } }
      // invite landing (vir-cal-invite-landing-join, 12-06): /i/<handle>[?via=colleague]: the inviter's city card and a one-tap join that keeps
      // the invite (cal_tp + cal_inv) through every door; events cal_invite_land_view, gate tp=invite|colleague ev=visit
      { const il = p.match(/^\/i\/([a-z0-9-]{1,40})\/?$/); if ((req.method === "GET" || req.method === "HEAD") && il) {
        const al = byHandle(il[1]) ? null : aliasOf(il[1]), pr = byHandle(il[1]) || (al ? profile(al.id) : null);
        const via = url.searchParams.get("via") === "colleague" ? "colleague" : "", tp = via || "invite";
        if (!pr?.handle || !listed(pr)) { res.writeHead(302, { location: `/join?tp=${tp}`, "cache-control": "no-store" }); return res.end(); }
        const me = memberOf(req);
        if (me) { res.writeHead(302, { location: `/@${pr.handle}/`, "cache-control": "no-store" }); return res.end(); }
        const cp = CITY_PREF.get(pr.id), v = { handle: pr.handle as string, name: pr.name || null, avatar: avatarOf(pr.id), city: cp.on ? cp.place : "", via: via as "colleague" | "", google: !!EMP?.googleOn() };
        const hd: Record<string, any> = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "strict-origin-when-cross-origin" };
        if (req.method === "GET") { FUNNEL.track(req, "cal_invite_land_view", pr.handle + (via ? ":colleague" : "")); JOIN?.record(req, tp, "visit");
          hd["set-cookie"] = [`cal_tp=${tp}; Path=/; Max-Age=${30 * 86400}; SameSite=Lax; Secure`, `cal_inv=${pr.handle}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax; Secure`]; }
        const e2 = (x: string) => x.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!)), t = e2(inviteTitle(v)), img = `${PUB()}/@${pr.handle}/card.png`;
        res.writeHead(200, hd);
        return res.end(navify(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${t}</title><meta name="robots" content="noindex">`
          + `<meta property="og:title" content="${t}"><meta property="og:description" content="Their GitHub work as a living city. Join and build yours."><meta property="og:image" content="${e2(img)}"><meta name="twitter:card" content="summary_large_image">`
          + `<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap"></head><body style="margin:0;background:#15141A">${inviteLanding(v)}</body></html>`)); } }
      { const pm = p.match(/^\/people\/([a-z0-9-]{1,40})\/?$/); if ((req.method === "GET" || req.method === "HEAD") && pm) {
        const pr = byHandle(pm[1]);
        if (!ppOpen(pr)) { res.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" }); return res.end(notFoundPage()); }
        if (pm[0] !== `/people/${pr.handle}`) { res.writeHead(301, { location: `/people/${pr.handle}` }); return res.end(); }
        const me = memberOf(req); if (req.method === "GET" && me !== pr.id) FUNNEL.track(req, "public_profile_view", pr.handle);
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" }); return res.end(ppPage(ppData(pr), ppState(pr.id).show, PUB())); } }
      if (req.method === "POST" && p === "/v1/settings/public-profile") {
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const me = memberOf(req), pr = me ? profile(me) : null; if (!pr?.handle) return json(res, 401, { error: "Sign in first." });
        let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 300) break; }
        let j: any = {}; try { j = JSON.parse(b0); } catch { return json(res, 400, { error: "bad request" }); }
        const st = ppState(me!);
        if (typeof j.on === "boolean") { if (j.on && !st.on) FUNNEL.track(req, "public_profile_on", pr.handle); st.on = j.on; }
        else if ((PP_FIELDS as readonly string[]).includes(j.field) && typeof j.show === "boolean") st.show[j.field as PpField] = j.show;
        else return json(res, 400, { error: "bad request" });
        q("INSERT INTO public_profile VALUES (?,?,?,?) ON CONFLICT(owner) DO UPDATE SET on_=excluded.on_, show=excluded.show, ts=excluded.ts").run(me, st.on ? 1 : 0, JSON.stringify(st.show), now());
        return json(res, 200, { ok: true, on: st.on, title: ppView(ppData(pr), st.show).h1 }); }
      if (req.method === "POST" && p === "/v1/bshare/ev") {   // Share my building events from the sandboxed city page (no cookie there)
        let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 600) break; }
        let j: any = {}; try { j = JSON.parse(b0); } catch { /* bad body */ }
        const h = String(j.h || "").toLowerCase(), how = ({ bshare_copy: "copy", bshare_share: "share", bshare_download: "download" } as Record<string, string>)[String(j.ev)];
        { const bp = /^[a-z0-9-]{1,39}$/.test(h) ? byHandle(h) : null; if (bp && how) sbMark(bp.id); }
        if (/^[a-z0-9-]{1,39}$/.test(h) && byHandle(h)) { if (how) FUNNEL.track(req, "cal_bld_share", how); else if (j.ev === "bshare_open") FUNNEL.track(req, "cal_bld_land", h); }
        res.writeHead(204, { "cache-control": "no-store", "access-control-allow-origin": "*" }); return res.end(); }
      // the claim from the sandboxed city page (upgrades.ts): no cookie reaches here, so the page carries a one-time key
      if (req.method === "POST" && (p === "/v1/fsug/add" || p === "/v1/fsug/no")) { let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 2000) break; }   // friendsuggest.ts (page key, no cookie)
        let j: any = {}; try { j = JSON.parse(b0); } catch { /* bad body */ }
        const k = String(j.k || ""), to = String(j.to || "").toLowerCase();
        if (FSUG && /^[\w-]{16,40}$/.test(k)) { if (p === "/v1/fsug/no") FSUG.no(k); else if (/^[a-z0-9][a-z0-9-]{0,38}$/.test(to)) FSUG.tap(k, to); }
        res.writeHead(204, { "cache-control": "no-store", "access-control-allow-origin": "*" }); return res.end(); }
      if (req.method === "POST" && p === "/v1/upgrades/claim") { let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 2000) break; }
        let k = ""; try { k = String(JSON.parse(b0).k || ""); } catch { /* bad body */ }
        const r = /^[\w-]{16,40}$/.test(k) ? UPS.claim(k) : null; if (r && r.n) upCount(r.owner, "ret_upgrade_claim", String(r.n));
        res.writeHead(204, { "cache-control": "no-store", "access-control-allow-origin": "*" }); return res.end(); }
      // Meetup posts (meetups.ts, caldera-meetup-posts): plain form posts (303 back to /world#mu) or fetch (json)
      if (req.method === "POST" && /^\/v1\/meetups(\/\d{1,9}\/(in|close))?$/.test(p)) {
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const me = memberOf(req), js = /json/.test(String(req.headers.accept || ""));
        const back = (o: any, err = "") => js ? json(res, err ? 400 : 200, err ? { ok: false, error: err } : { ok: true, ...o }) : (res.writeHead(303, { location: "/world" + (err ? "?mu=" + err : "") + "#mu", "cache-control": "no-store" }), res.end());
        if (!me) return js ? json(res, 401, { ok: false, error: "signin" }) : (res.writeHead(303, { location: "/signin?back=%2Fworld" }), res.end());
        const m = p.match(/^\/v1\/meetups\/(\d+)\/(in|close)$/);
        if (m && m[2] === "in") { const r = MEET.toggle(Number(m[1]), me); if (r === null) return back({}, "gone"); if (r) FUNNEL.track(req, "meetup_join", m[1]); return back({ in: r, count: MEET.count(Number(m[1])) }); }
        if (m) return MEET.close(Number(m[1]), me) ? back({ closed: true }) : back({}, "gone");
        let raw = ""; for await (const c of req) { raw += c; if (raw.length > 2000) break; }
        const text = /json/.test(String(req.headers["content-type"] || "")) ? (() => { try { return JSON.parse(raw).text; } catch { return ""; } })() : new URLSearchParams(raw).get("text");
        const place = CITY_PREF.get(me).place, r = MEET.post(me, text, place, place ? cySlug(place) : "");
        if ("error" in r) return back({}, r.error);
        FUNNEL.track(req, "meetup_post", place ? cySlug(place) : "none"); return back({ id: r.id });
      }
      if (req.method === "POST" && p === "/v1/colleague/ev") {
        if (!sameOrigin(req)) return json(res, 403, { error: "cross-site request refused" });
        const me = memberOf(req); let b0 = ""; for await (const x of req) { b0 += x; if (b0.length > 20) break; }
        const ev = b0.trim();
        if (me && (ev === "copy" || ev === "share")) FUNNEL.track(req, "colleague_invite_copy", ev);
        if (me && ev === "close") q("INSERT INTO colleague_card (profile_id, closed) VALUES (?,?) ON CONFLICT(profile_id) DO UPDATE SET closed=excluded.closed").run(me, now());
        res.writeHead(204, { "cache-control": "no-store" }); return res.end(); }
      if (req.method === "POST" && p === "/v1/badge/ev") {   // the owner's copy box: one "copy" per page; members only
        let s0 = ""; for await (const x of req) { s0 += x; if (s0.length > 200) break; }
        // the profile page may be sandboxed (Origin null, no cookie): the box sends its handle; only real handles count
        let ev0 = "", hb = ""; try { const j = JSON.parse(s0); ev0 = String(j.ev || ""); hb = String(j.h || "").toLowerCase(); } catch { ev0 = s0.trim(); }
        const me = memberOf(req), h = (me ? profile(me)?.handle : null) || (/^[a-z0-9-]{1,40}$/.test(hb) ? byHandle(hb)?.handle : null);
        if (h && ev0 === "copy") FUNNEL.track(req, "badge_copy", h);
        res.writeHead(204, { "cache-control": "no-store", "access-control-allow-origin": "*" }); return res.end();
      }
      { const mb = p.match(/^\/@([a-z0-9-]+)\/badge\.svg$/); if (req.method === "GET" && mb) { await GHP.memberBadge(res, mb[1], url.searchParams.get("style") === "card" ? "card" : "flat"); return; } }
      { const mc = p.match(/^\/city\/([a-z0-9][a-z0-9-]{0,58})\/?$/); if (req.method === "GET" && mc) {   // public city page (citypage.ts): only at 3+ opted-in members, else the plain 404
        const all = cyMembers(), c = cyCities(all).find(x => x.slug === mc[1]);
        if (!c) { res.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" }); return res.end(notFoundPage()); }
        const me = memberOf(req); let unlisted = false;
        if (me && !c.members.some(m => m.id === me)) { const a3 = p3Of(me); unlisted = !!a3?.place && cySlug(a3.place) === c.slug; }
        const askQ = askKey(url.searchParams.get("ask") || ""), noAsk = !!me && c.members.some(m => m.id === me && !(m.ask || []).length);
        if (askQ) FUNNEL.track(req, "fe_cal_tag_filter", `${c.slug}:${askQ}`.slice(0, 60));   // fe-cal-ask-me-about-tags: a visitor filtered the city by topic
        FUNNEL.track(req, "city_landing", `${c.slug}:${cyRef(req.headers.referer, String(req.headers.host || "").split(":")[0])}${me ? ":member" : ""}`);
        const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="icon" href="/favicon.svg" type="image/svg+xml">${cyHead(c, PUB())}</head><body>${siteHeader("/people")}${cyMain(c, { signedIn: !!me, viewerUnlisted: unlisted, ask: askQ, viewerNoAsk: noAsk })}<footer class="footer"></footer></body></html>`;
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" }); return res.end(navify(html, "/people")); } }
      // every indexable member page and city, for search engines (robots.txt points here)
      if (req.method === "GET" && p === "/sitemap-profiles.xml") {
        res.writeHead(200, { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" });
        return res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapUrls().map(x => `<url><loc>${x.loc}</loc><lastmod>${x.mod}</lastmod></url>`).join("")}</urlset>\n`);
      }
      if (req.method === "GET" && p === "/world/preview.png") { const png = await worldPreview(); res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=600" }); return res.end(png); }
      const m0 = p.match(/^\/watch\/@([a-z0-9-]+)\/?$/);
      if (req.method === "GET" && m0) {
        const pr = byHandle(m0[1]);
        if (!pr || modOf(pr.handle, pr.id) || !fs.existsSync(path.join(opts.dataDir, "profiles", m0[1], "city.html"))) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("No city here."); }
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex", "content-security-policy": WATCH_CSP });
        return res.end(watchPage(pr.name || "@" + m0[1], `/@${m0[1]}/city.html${url.search}#mini`));
      }
      if (req.method === "GET" && (p === "/t.js" || p === "/t/1.js")) {
        res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": p === "/t.js" ? "public, max-age=3600" : "public, max-age=31536000, immutable", "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin" });
        return res.end(TRACK_JS);
      }
      // Relay AI-visit count (relayvisits.ts): answer at once, no cookie; forward s/r/h/p server-to-server, capped per IP
      if (req.method === "GET" && p === RV_PATH) {
        res.writeHead(204, { "cache-control": "no-store" }); res.end();
        if (rvAllow(ipOf(req))) rvForward(rvForwardUrl(url.searchParams));
        return;
      }
      // RFC 9116: where to report a security problem. Expires is always about six months out, so it never goes stale.
      if (req.method === "GET" && (p === "/.well-known/security.txt" || p === "/security.txt")) {
        const site = (opts.publicUrl || "https://caldera.social").replace(/\/$/, ""), exp = new Date(Date.now() + 180 * 86_400_000); exp.setUTCHours(0, 0, 0, 0);
        const contact = process.env.CALDERA_SECURITY_CONTACT || "mailto:hello@caldera.social";
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" });
        return res.end(`Contact: ${contact}\nExpires: ${exp.toISOString().replace(".000Z", "Z")}\nPreferred-Languages: en\nCanonical: ${site}/.well-known/security.txt\nPolicy: ${site}/security\n`);
      }
      if (req.method === "GET" && opts.siteDir && !p.startsWith("/v1/") && !p.startsWith("/@")) {
        let rel = p === "/" ? "index.html" : decodeURIComponent(p.slice(1));
        if (p === "/") FUNNEL.track(req, "view", String(url.searchParams.get("ref") || "").slice(0, 40));
        if (rel.endsWith("/")) rel += "index.html";
        const root = path.resolve(opts.siteDir);
        let file = path.resolve(root, path.normalize(rel));
        // clean URLs: /obsidian-public-profile serves obsidian-public-profile.html; /x.html 301s to /x so each page has one URL
        if (/\.html$/.test(rel) && rel !== "index.html" && !rel.endsWith("/index.html") && !/^google[0-9a-f]+\.html$/.test(rel) && fs.existsSync(file)) { res.writeHead(301, { location: "/" + rel.replace(/\.html$/, "") }); return res.end(); }
        if (!path.extname(file) && fs.existsSync(file + ".html")) file += ".html";
        if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
          const ext = path.extname(file).toLowerCase();
          if (ext === ".html" && rel === "index.html" && p === "/") {   // the battle home: no hero split since cal-product-home-fbtab-v1 (home2/pb1 ended), private so the live block stays fresh
            res.writeHead(200, { "content-type": MIME[ext] || "text/html; charset=utf-8", "cache-control": "private, max-age=0", "content-security-policy": SITE_CSP });
            return res.end(withLive(fs.readFileSync(file, "utf8")));
          }
          res.writeHead(200, { "content-type": MIME[ext] || (ext === ".zip" ? "application/zip" : "application/octet-stream"), "cache-control": "public, max-age=600", ...(ext === ".html" ? { "content-security-policy": SITE_CSP } : {}) });
          if (ext === ".html") return res.end(withLive(fs.readFileSync(file, "utf8")));   // whole, so off-site links get their new-window rewrite
          return fs.createReadStream(file).pipe(res);
        }
      }
      if (req.method === "GET" && p === "/") return json(res, 200, { name: "Caldera Hub", protocol: C.PROTOCOL_VERSION });
      // living portraits: /live/<handle>.mp4|webp (?v=<photo hash>, so cached for a year); Range for Safari's video
      { const lm = p.match(/^\/live\/([a-z0-9-]+)\.(mp4|webp)$/);
        if (req.method === "GET" && lm) {
          const h = lm[1]!, f = lm[2] === "mp4" ? LIVE.files(h).mp4 : LIVE.files(h).webp;
          if (modOf(h)) { LIVE.drop(h); res.writeHead(410, { "content-type": "text/plain" }); return res.end("gone"); }
          if (!LIVE.map()[h] || !fs.existsSync(f)) { res.writeHead(404, { "content-type": "text/plain", "cache-control": "no-cache" }); return res.end("not found"); }
          const size = fs.statSync(f).size, type = lm[2] === "mp4" ? "video/mp4" : "image/webp", base = { "content-type": type, "cache-control": "public, max-age=31536000, immutable", "accept-ranges": "bytes", "x-robots-tag": "noindex" };
          const rg = String(req.headers.range || "").match(/^bytes=(\d*)-(\d*)$/);
          if (rg && (rg[1] || rg[2])) {
            let a = rg[1] ? +rg[1] : size - +rg[2]!, b = rg[1] && rg[2] ? Math.min(+rg[2], size - 1) : size - 1; if (a < 0) a = 0;
            if (a >= size || a > b) { res.writeHead(416, { "content-range": `bytes */${size}` }); return res.end(); }
            res.writeHead(206, { ...base, "content-range": `bytes ${a}-${b}/${size}`, "content-length": b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(res);
          }
          res.writeHead(200, { ...base, "content-length": size }); return fs.createReadStream(f).pipe(res);
        } }

      if (req.method === "POST" && p === "/v1/envelopes") {
        const env = await readBody(req);
        if (env?.type === "profile.manifest" && !profile(env.from) && !allowNewProfile(req)) return json(res, 429, { error: "Lots of people are signing up from your network right now. Wait a minute and try again." });
        const r = accept(env); return json(res, r.status, r.body);
      }

      // upload a static profile bundle: { manifest: <signed profile.manifest>, files: { "index.html": "<base64>", ... } }
      let m = p.match(/^\/v1\/profiles\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/bundle$/);
      if (req.method === "POST" && m) {
        const body = await readBody(req);
        if (body.manifest?.from !== m[1]) return json(res, 403, { error: "manifest must be signed by the profile" });
        { const newer = staleClient(m[1], "bundle", body.v, false); if (newer) return json(res, 409, { error: `Caldera ${newer} already published this profile; update Caldera on this device (you have ${body.v || "an older version"})` }); }
        if (!profile(m[1]) && !allowNewProfile(req)) return json(res, 429, { error: "Lots of people are signing up from your network right now. Wait a minute and try again." });
        // every publish signs a new manifest, so the files that come with it need a newer one than we hold
        if (Date.parse(String(body.manifest.ts)) <= manifestTs(profile(m[1]))) return json(res, 409, { error: "this version is already published; publish again from Caldera" });
        const r = accept(body.manifest); if (r.status !== 200) return json(res, r.status, r.body);
        staleClient(m[1], "bundle", body.v);   // recorded only after the signature passed
        const handle = r.body.handle; if (!handle) return json(res, 400, { error: "a handle is required to host a page" });
        const dir = path.join(opts.dataDir, "profiles", handle);
        fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
        for (const [rel, b64data] of Object.entries(body.files || {})) {
          const clean = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, "");
          if (clean.includes("..") || path.isAbsolute(clean) || !MIME[path.extname(clean).toLowerCase()]) continue;
          fs.mkdirSync(path.dirname(path.join(dir, clean)), { recursive: true });
          fs.writeFileSync(path.join(dir, clean), Buffer.from(String(b64data), "base64"));
        }
        fs.writeFileSync(path.join(dir, "caldera.json"), JSON.stringify(body.manifest));
        setTimeout(() => livePhoto(byHandle(handle)), 1500).unref?.();   // new or changed photo -> its living portrait
        return json(res, 200, { ok: true, url: `${opts.publicUrl || ""}/@${handle}/` });
      }

      // /@mike (no slash, any case) 301s to /@mike/ so the page's relative img/ and assets/ paths resolve
      m = p.match(/^\/@([A-Za-z0-9-]+)$/);
      if (req.method === "GET" && m) { res.writeHead(301, { location: `/@${m[1].toLowerCase()}/${url.search}` }); return res.end(); }
      m = p.match(/^\/@([a-z0-9-]+)(\/.*)?$/);
      if (req.method === "GET" && m) {
        if (modOf(m[1])) { res.writeHead(410, { "content-type": "text/plain" }); return res.end("This profile is not available."); }
        const dir = path.join(opts.dataDir, "profiles", m[1]);
        if (m[2] === "/sf") return sfRedirect(res, url);   // the Storefronts switch (see sfRedirect)
        const bm = (m[2] || "").match(/^\/b\/([^/]{1,300})\.png$/);
        if (bm && req.method === "GET") {   // Share my building: one public tower as a picture (bshare.ts)
          const pr = byHandle(m[1]); let name = ""; try { name = decodeURIComponent(bm[1]); } catch { /* bad escape */ }
          const t = pr && name ? towersOf(pr).find(x => x.repo === name) : null;
          if (!pr || !t) { res.writeHead(404, { "cache-control": "no-store" }); return res.end("not found"); }
          try { const png = await toPng(bsImage({ tower: t, handle: pr.handle, name: String(pr.name || ""), logo: CARD_LOGO(0, 0, 40) }));
            res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*",
              ...(url.searchParams.get("dl") === "1" ? { "content-disposition": `attachment; filename="${t.repo.replace(/[^\w.-]/g, "_")}-caldera.png"` } : {}) });
            return res.end(png); }
          catch (e: any) { console.error("bshare png", m[1], e?.message); res.writeHead(503); return res.end("not ready"); }
        }
        if (m[2] === "/card.png") {   // the link-preview picture: the city (or initials), name, headline
          const pr = byHandle(m[1]); if (!pr) { res.writeHead(404); return res.end("not found"); }
          try { const png = await profileCard(pr); res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=3600" }); return res.end(png); }
          catch (e: any) { console.error("card", m[1], e?.message); res.writeHead(302, { location: "/og.jpg" }); return res.end(); }
        }
        let rel = (m[2] || "/").slice(1) || "index.html";
        if (rel.endsWith("/")) rel += "index.html";
        if (!C.gardenEnabled() && gardenPath(rel)) { res.writeHead(404); return res.end("not found"); }   // garden paused: files stay, nobody sees them
        const file = path.join(dir, path.normalize(rel));
        if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          const ns = rel.match(/^n\/([a-z0-9][a-z0-9-]*)\.html$/), tb = ns ? tombstoned(m[1], ns[1]) : undefined;
          if (tb) { res.writeHead(410, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" }); return res.end(navify(tombstonePage(m[1], ns![1], tb))); }
          if (rel.endsWith(".html")) {   // a missing page (deleted profile, old link): a friendly page with a way on, not a bare "not found"
            const gone = !byHandle(m[1]), h = m[1].replace(/[^a-z0-9-]/g, "");
            res.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" });
            return res.end(navify(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not here - Caldera</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/theme.css"><link rel="stylesheet" href="/assets/site.css"><style>.nf{max-width:640px;margin:0 auto;padding:64px 16px 80px;text-align:center}.nf h1{font-family:var(--font-display,'Source Serif 4',Georgia,serif);font-size:2rem;margin:0 0 10px;color:var(--text-strong)}.nf p{color:var(--text-muted);margin:0 0 22px}.nf .row{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}</style></head><body><main class="nf"><h1>${gone ? `@${h} isn't on Caldera` : "This page isn't here"}</h1><p>${gone ? "This profile was deleted or never existed. Old links keep pointing here." : `It may have moved. @${h}'s page is still here.`}</p><div class="row">${gone ? "" : `<a class="btn" href="/@${h}/">Go to @${h}</a>`}<a class="btn${gone ? "" : " ghost"}" href="/people">Find people</a><a class="btn ghost" href="/world">Explore the world</a><a class="btn ghost" href="/join">Get your own page</a></div></main></body></html>`));
          }
          res.writeHead(404); return res.end("not found");
        }
        res.removeHeader("x-frame-options");
        const headers = { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "x-robots-tag": "noindex", "content-security-policy": PROFILE_CSP, "cache-control": "no-cache" };
        if (path.extname(file).toLowerCase() === ".html") {   // every hosted page gets the Caldera bar, whatever plugin version built it
          const ua = String(req.headers["user-agent"] || ""), own = ownerBar(req, m[1], rel);
          (headers as any).vary = "Cookie";
          if (!own && ua && !BOT_UA.test(ua) && url.searchParams.get("caldera") !== "owner" && req.method === "GET") {   // the owner's own Public view passes caldera=owner
            const day = new Date().toISOString().slice(0, 10);
            const visitor = crypto.createHash("sha256").update(VIEW_SALT + day + ipOf(req) + ua).digest("hex").slice(0, 16);
            try { q("INSERT INTO page_views VALUES (?,?,?,?)").run(m[1], rel, now(), visitor); } catch { /* counting never breaks a page */ }
            seeViewer(m[1], visitor);
          }
          // signed-in members (not the owner) get inline kudos + Add friend, with an action token for this page's owner only
          const prS = byHandle(m[1]), viewer = !own && prS ? viewerFor(memberOf(req), prS) : null;
          // the owner's own city opens in private view (every repo, live counts) when a private city was pushed; ?view=public = what visitors see
          const ownCity = !!(rel === "city.html" && own && prS && memberOf(req) === prS.id), pubView = url.searchParams.get("view") === "public";
          const privCity = ownCity && !pubView ? privateCityOf(prS!.id) : null;
          let html = privCity ? privCity.html : fs.readFileSync(file, "utf8");
          // pages published with the placeholder name (older plugins): show the member's real name instead of "Untitled"
          if (prS?.name && !/^untitled$/i.test(prS.name) && /Untitled/.test(html)) { const nm = String(prS.name).replace(/[&<>"']/g, (c: string) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" } as any)[c]);
            html = html.replace(/<title>Untitled/g, `<title>${nm}`).replace(/>Untitled</g, `>${nm}<`).replace(/Untitled\.md/g, `${nm}.md`).replace(/Untitled's/g, `${nm}'s`).replace(/(<h1 class="title">)Untitled/g, `$1${nm}`)
              .replace(/Notes connected to Untitled/g, `Notes connected to ${nm}`).replace(/%0A%0AUntitled"/g, `%0A%0A${encodeURIComponent(String(prS.name))}"`); }
          const soc: BarSocial | undefined = prS ? { ...barSocial(prS, !!own), viewer } : undefined;
          if (soc && ownCity) { const lg = linkedGh(prS) || loginsOf(prS)[0]; if (lg) soc.pmc = String(lg); }
          if (prS && rel === "city.html") try {   // daily upgrades: claimed pieces stand in the city; the owner gets the claim row
            const sc = upScript(UPS.claimed(prS.id)); if (sc) html = html.replace(/<\/head>/i, () => sc + "</head>");
            if (own && soc && q("SELECT 1 FROM gh_accounts WHERE profile_id=? LIMIT 1").get(prS.id)) { const pend = UPS.pending(prS.id);
              soc.ug = ugRow({ handle: prS.handle, api: PUB(), token: pend.length ? UPS.token(prS.id, () => crypto.randomBytes(18).toString("base64url")) : "", pending: pend });
              if (pend.length) upCount(prS.id, "ret_return_with_pending", String(pend.length)); }
          } catch (e: any) { console.error("upgrades row", e?.message); }
          if (own && soc && prS && rel === "city.html" && memberOf(req) === prS.id && FSUG && !HELD("friend-suggest")) try {   // day-2 neighbours to add (friendsuggest.ts)
            const list = FSUG.pick(prS); if (list.length) soc.fs = fsCard({ api: PUB(), handle: prS.handle, key: FSUG.shown(prS.id, list, () => crypto.randomBytes(18).toString("base64url")), list });
          } catch (e: any) { console.error("friend suggest", e?.message); }
          if (own && soc && prS && rel === "city.html") try {   // notes this week (obsweek.ts): Obsidian cities only
            const os = owStats(html); if (os) { const n = OWS.week(prS.id, os); soc.ow = owRow(n, os.total); upCount(prS.id, "ret_cal_obsidian_week_view", n ? "new" : "none"); }
          } catch (e: any) { console.error("obs week", e?.message); }
          if (prS && rel === "city.html") try {   // Share my building: the owner's box, and the tag a friend sees on #b=<repo>
            const tw = towersOf(prS), tag = sblTag({ handle: prS.handle, viewer: own ? "own" : viewer ? "in" : "out", api: PUB(), towers: tw });
            if (tag) html = html.replace(/<\/body>/i, () => tag + "</body>");
            if (own && soc) soc.sb = sbBox({ handle: prS.handle, name: String(prS.name || ""), api: PUB(), towers: tw, done: sbDone(prS.id) });
          } catch (e: any) { console.error("bshare box", e?.message); }
          // views, kudos and Add friend sit under the person's name (profile) or the city title; other pages keep the bar clean
          const rowAt = rel === "index.html" ? (/<p class="lede">[\s\S]*?<\/p>/.test(html) ? /<p class="lede">[\s\S]*?<\/p>/ : /<h1 class="title">[\s\S]*?<\/h1>/) : rel === "city.html" ? /<h1 class="c-title">[\s\S]*?<\/h1>/ : null;
          const inPage = !!(soc && rowAt && rowAt.test(html));
          const bar = calderaBar(opts.publicUrl || "https://caldera.social", m[1], own, soc && (inPage || rel === "index.html" || rel === "city.html") ? { ...soc, inPage } : undefined,
            own && prS ? bellFor(prS.id) : viewer ? bellFor(memberOf(req)) : "");
          html = liveBlocks(m[1], rel, html);
          if (rel === "city.html") html = sfInject(upgradeCityScript(html), req);   // hosted cities get the current renderer (LEGO build intro) without a republish
          if (prS && !privCity) html = privatePage(prS, rel, html);   // private repos: anonymous or hidden, whatever version built the page
          html = rewriteFriendLinks(html, m[1], viewer, !!own);
          if (prS && rel === "index.html") html = realLeaderboard(html, prS, !!own);
          if (FR && prS && own && rel === "index.html") html = FR.profileSection(html, prS.id);   // the Frontier: "Put a friend on the map", owner only
          if (rel === "index.html") html = dropHelpExchange(html);
          if (prS && (rel === "index.html" || rel === "city.html")) void GH.freshen(prS.id);   // new GitHub repos: rebuilt in the background, on the map by the next load
          (headers as any)["content-security-policy"] = cityCsp(originOf(opts.publicUrl));   // connect-src to this hub only (inline kudos/friends, city feeds); still sandboxed
          if ((rel === "index.html" || rel === "city.html") && !html.includes('property="og:image"')) html = html.replace(/<\/head>/i, previewTags(m[1], rel) + "</head>");
          if ((rel === "index.html" || rel === "city.html") && prS && !own && searchable(prS)) { html = profileSeo(prS, rel, html); (headers as any)["x-robots-tag"] = "index, follow, max-image-preview:large"; }
          if (rel === "city.html") html = withMapPanel(injectBuildWatch(html, `/v1/build/${m[1]}`, buildOf(m[1])));   // a private push reloads on the next public build
          // phones: the city right under its title, above the follow bar, tags, explainer and stats (any plugin version)
          if (rel === "city.html") html = html.replace(/<\/head>/i, CITY_PHONE_CSS + "</head>");
          if (rel === "city.html" && STREET.has("@" + m[1])) html = html.replace(/<h1 class="c-title">[\s\S]*?<\/h1>/, h => h + `<p class="c-street" style="margin:4px 0 10px"><a href="${hubUrl()}/street/@${m![1]}" style="display:inline-flex;align-items:center;min-height:44px">Watch the street view &rarr;</a></p>`);
          if (rel === "city.html") { const pr = byHandle(m[1]);
            // the owner on their own public city sees counts (a token only their page carries); everyone else keeps the bars
            const ownLive = ownCity && !pubView;
            if (pr && hasLive(pr.id)) html = injectLive(html, ownLive ? { url: `/v1/live/${m[1]}?t=${liveToken(m[1])}`, mode: "private" } : { url: `/v1/live/${m[1]}`, mode: "public" });
            if (ownLive) { (headers as any)["cache-control"] = "private, no-store"; (headers as any)["vary"] = "Cookie"; }
            html = cityExtras(html, pr && own && memberOf(req) === pr.id ? pr.id : null); (headers as any)["content-security-policy"] = cityCsp(originOf(opts.publicUrl)); }   // weather for every viewer; setup row for the owner only
          // cal-growth-world-agent-cta-v1: a visitor on a page whose owner's agent plays gets one text line to the agent door
          const agentCta = (rel === "index.html" || rel === "city.html") && prS && !own && rowAt && BATTLE?.agentDoor.store.hasMove(prS.id) ? MEMBER_AGENT_CTA(opts.publicUrl || "https://caldera.social") : "";
          if (agentCta && !(inPage && soc)) html = html.replace(rowAt!, h => h + agentCta);   // no social row: right after the title
          if (inPage && soc && rowAt) { const hd = m[1], meV = !own ? memberOf(req) : null;
            const build = prS ? B.CHIP_CSS + B.chips(PUB(), prS, !!own, viewer && meV ? { me: meV, token: viewer.token } : null) : "";
            // the profile's posts + activity card: visitors act with their member token, the owner with an owner token
            const card = rel === "index.html" && prS ? FEED!.profileCard(prS, { token: own ? actToken(prS.id, hd) : viewer?.token || null, owner: !!own }) : "";
            // "Builds with a similar stack": people whose public repos share uncommon packages with this page's owner
            const stack = rel === "index.html" && prS ? B.stackCard(PUB(), prS) : "";
            html = html.replace(rowAt, h => h + socialRow(opts.publicUrl || "https://caldera.social", hd, soc, `/@${hd}/${rel === "index.html" ? "" : rel}`) + build + agentCta + card + stack); }   // agentCta above the sign-up gate cut
          // cal-product-pick-door-v1: the link to /pick: on the city page above the table of districts, on the profile last on the page; for signed-out people the gate script puts it right under the "Create your profile" card
          if ((rel === "index.html" || rel === "city.html") && prS && PICK.has()) { const tb = rel === "city.html" ? html.indexOf('<div class="c-table-wrap"') : -1, i = html.lastIndexOf("</main>"), at = tb > 0 ? tb : i < 0 ? html.lastIndexOf("</body>") : i; if (at > 0) html = html.slice(0, at) + pickDoor("member", PUB()) + html.slice(at); }
          // just claimed (from /settings?welcome=1): one short line on the city, nothing else competing with it
          const welcome = own && prS && (rel === "city.html" || rel === "index.html") && url.searchParams.get("welcome") ? welcomeBanner(m[1], rel === "city.html") : "";
          if (welcome) FUNNEL.track(req, "landed");
          const sum = welcome ? welcome   /* Orpheus tie row off (cal-product-tie-card-off-v1) */ : (own && prS && (rel === "index.html" || rel === "city.html") && memberOf(req) === prS.id ? summaryBanner(prS.id, m[1]) : "");
          // the Orpheus boost (FLEET.md 3 + 4): badge after the name and the Agent fleet card for every viewer; the owner's empty slot when not linked
          if (rel === "index.html" && prS) { const fo = ORPH.fleetOf(prS.id), isOwner = !!own && memberOf(req) === prS.id; html = fleetProfile(html, fo, { owner: isOwner, handle: m[1], hub: PUB() }); if (fo && !isOwner) FUNNEL.track(req, "badge_shown", "profile"); }
          // the battle rank name and badges after the name (LOOP.md c.5; sandboxed page: inline styles)
          if (rel === "index.html" && prS && BATTLE) { let st = null; try { st = BATTLE.standing(prS.id); } catch (e: any) { console.error("battle standing", e?.message); }
            if (st) { const chips = profileStanding(st); html = html.replace(/(<span class="caret">\|<\/span>[\s\S]*?)<\/h1>/, (_x, a) => a + chips + "</h1>"); } }
          let out = /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, b => b + bar + sum) : bar + sum + html;
          // signed-out people (never crawlers, link previews, members or the owner): the deeper page blurs under a
          // "Create your profile" card (profile) or a nudge (city). The text stays in the HTML; the blur is paint only.
          if (prS && !own && !viewer && req.method === "GET" && ua && !BOT_UA.test(ua) && url.searchParams.get("caldera") !== "owner" && !memberOf(req) && (rel === "index.html" || rel === "city.html"))
            out = out.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => gateScript({ hub: PUB(), kind: rel === "index.html" ? "profile" : "city", handle: m![1], name: prS.name && !/^untitled$/i.test(prS.name) ? String(prS.name) : "" }) + "</body>");
          res.writeHead(200, headers); return res.end(out);
        }
        res.writeHead(200, headers);
        return fs.createReadStream(file).pipe(res);
      }

      // ---- kudos + views. /kudos/<handle>: a small first-party window (profile pages are sandboxed, so this is where the
      // member's sign-in rides along). Members send with one tap; everyone else is offered sign-in or a page of their own.
      m = p.match(/^\/friend\/([a-z0-9-]+)\/?$/);
      if (req.method === "GET" && m) { res.writeHead(302, { location: `/kudos/${m[1]}`, "cache-control": "no-store" }); return res.end(); }
      m = p.match(/^\/kudos\/([a-z0-9-]+)\/?$/);
      if (req.method === "GET" && m) {
        const pr = byHandle(m[1]); if (!pr || modOf(pr.handle, pr.id)) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("not found"); }
        return kudosPage(res, pr, memberOf(req));
      }
      m = p.match(/^\/v1\/kudos\/([a-z0-9-]+)$/);
      if (m && req.method === "GET") { const pr = byHandle(m[1]); if (!pr || modOf(pr.handle, pr.id)) return json(res, 404, { error: "not found" });
        return json(res, 200, { handle: pr.handle, tally: Object.fromEntries(tallyOf(pr.id)), views: body(pr).showViews !== false ? viewsOf(pr.handle) : null }); }
      if (m && req.method === "POST") {   // from the kudos window: same-origin only, the member's cookie
        if (!sameOrigin(req)) return json(res, 403, { error: "wrong origin" });
        const me = memberOf(req); if (!me) return json(res, 401, { error: "Sign in to send kudos." });
        const { kind, page } = await readBody(req) as { kind?: string; page?: string };
        const r = sendKudos(me, byHandle(m[1]), String(kind || ""), String(page || "")); return json(res, r.status, r.body);
      }
      // a GitHub sign-up, signed in on the web, adds a friend in one tap (the hub holds their key and signs for them)
      // Add friend / Accept from the hub's own pages (cookie + same origin): signed now for GitHub sign-ups, queued for Obsidian
      if ((req.method === "GET" || (req.method === "POST" && url.searchParams.get("b") === "1")) && p === "/go/share") {   // Share my city: count the tap, then the network's share page (built here: no open redirect)
        const n = String(url.searchParams.get("n") || ""), h = String(url.searchParams.get("h") || "").toLowerCase(), ok = /^(copy|x|linkedin|sheet)$/.test(n) ? n : "?";
        FUNNEL.track(req, "share_city_click", ok);
        const pr = /^[a-z0-9][a-z0-9-]{0,39}$/.test(h) ? byHandle(h) : null;
        if (pr && ok !== "?") scMark(pr.id);
        const link = pr ? `${PUB()}/@${pr.handle}/?from=${pr.handle}${refParam(pr.handle, "&")}` : PUB() + "/";
        if (url.searchParams.get("b") === "1" || (ok !== "x" && ok !== "linkedin")) { res.writeHead(204, { "cache-control": "no-store", "x-robots-tag": "noindex" }); res.end(); return; }
        const to = ok === "x" ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(SHARE_CITY_X)}&url=${encodeURIComponent(link)}` : `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`;
        res.writeHead(302, { location: to, "cache-control": "no-store", "x-robots-tag": "noindex" }); res.end(); return;
      }
      if ((req.method === "GET" || req.method === "POST") && p === "/go/post-my-city") {   // Post my city (cal-product-public-cities-v1 C13): POST = the button is on the screen; GET = the tap, then X with the member's text. Caldera posts nothing.
        const place = url.searchParams.get("place") === "claim" ? "claim" : "own", hd = { "cache-control": "no-store", "x-robots-tag": "noindex" };
        if (req.method === "POST") { const h = String(url.searchParams.get("h") || "").toLowerCase(), pr = /^[a-z0-9][a-z0-9-]{0,39}$/.test(h) ? byHandle(h) : null; if (pr) CAMP.post(req, "post_my_city_seen", place, "", pr.id); res.writeHead(204, hd); res.end(); return; }
        const me = memberOf(req), pr = me ? profile(me) : null; if (!pr?.handle) { res.writeHead(302, { location: "/signin", ...hd }); res.end(); return; }
        const want = String(url.searchParams.get("l") || "").toLowerCase(), lg = [...loginsOf(pr)].map(String).find(l => l.toLowerCase() === want) || linkedGh(pr) || loginsOf(pr)[0];   // the member's own GitHub only
        if (!lg) { res.writeHead(302, { location: `/@${pr.handle}/city.html`, ...hd }); res.end(); return; }
        const acc = ["gh_accounts", "gh_links"].map(tb => q(`SELECT gh_id, login FROM ${tb} WHERE profile_id=? AND lower(login)=?`).get(pr.id, String(lg).toLowerCase()) as any).find(Boolean);
        const t = postText(acc ? await LANDS.week(acc.login, Number(acc.gh_id)) : null), link = `${PUB()}/gh/${acc?.login || lg}?utm_source=x&utm_medium=member&utm_campaign=post-my-city&utm_content=${t.n}${refParam(pr.handle, "&")}`;
        CAMP.post(req, "post_my_city_tap", place, String(t.n), pr.id);
        res.writeHead(302, { location: `https://twitter.com/intent/tweet?text=${encodeURIComponent(t.text(link))}`, ...hd }); res.end(); return;
      }
      if (req.method === "POST" && p === "/go/share-menu") {   // POST: the bot filter drops no-cors GETs (funnel.ts looksAutomated). A tap on an item of the page's Share menu: counted only (cal-growth-share-ref-fix-v1)
        const n = String(url.searchParams.get("n") || ""); if (/^(copy|sheet|sms|email|whatsapp|x|linkedin)$/.test(n)) FUNNEL.track(req, "share_menu_tap", n);
        res.writeHead(204, { "cache-control": "no-store", "x-robots-tag": "noindex" }); res.end(); return;
      }
      if (req.method === "GET" && p === "/go/since") {   // a tap on a "Since you were here" row: counted, then the page
        const l = String(url.searchParams.get("l") || ""); FUNNEL.track(req, "since_strip_click", /^[fcm]$/.test(l) ? l : "?");
        res.writeHead(302, { location: sinceTarget(String(url.searchParams.get("to") || "")), "cache-control": "no-store", "x-robots-tag": "noindex" }); res.end(); return;
      }
      { const mi = p.match(/^\/v1\/home\/intro\/([a-z0-9-]{1,64})(\/dismiss)?$/); if (req.method === "POST" && mi) {   // "Ask for an intro" on the home (homeintro.ts; the intros of building.ts)
        if (!sameOrigin(req)) return json(res, 403, { error: "wrong origin" });
        const me = memberOf(req); if (!me) return json(res, 401, { error: "Sign in first." });
        const wantsJson = /application\/json/.test(String(req.headers.accept || "")), other = byHandle(mi[1]);
        if (mi[2]) { const r = other ? B.decide(me, other.id, false) : { status: 404 }; if (r.status === 200) FUNNEL.track(req, "intro_dismiss");
          if (wantsJson) return json(res, 200, { ok: true }); res.writeHead(303, { location: "/" }); res.end(); return; }
        let raw = ""; for await (const c of req) { raw += c; if (raw.length > 4000) break; }
        const note = String(new URLSearchParams(raw).get("note") || "").trim();
        const mp = profile(me), young = !mp || !(Date.parse(mp.created) < Date.now() - 2 * DAY || !!cityOf(mp.handle)?.buildings);   // the message-request rule
        let code: string;
        if (note.length > 140) code = "long";
        else if (!other || other.id === me) code = "server";
        else if (young) code = "new";
        else { const st = B.introState(me, other.id);
          if (st === "sent") code = "pending";
          else if (q("SELECT 1 FROM msg_blocks WHERE blocker=? AND blocked=?").get(me, other.id)) code = "server";
          else if (q("SELECT 1 FROM msg_blocks WHERE blocker=? AND blocked=?").get(other.id, me)) code = "sent";   // blocked by them: looks sent, never stored or shown
          else { const r = B.requestIntro(me, other, { note: iaNote(note), src: "home" }); code = r.status === 200 ? "sent" : r.status === 429 ? "cap" : "server";
            if (r.status === 200) FUNNEL.track(req, "intro_ask", (note ? "note" : "plain") + (r.body?.state === "friends" ? ":mutual" : "")); } }
        if (wantsJson) return json(res, 200, code === "sent" ? { ok: true } : { ok: false, error: code });
        res.writeHead(303, { location: `/?ia=${code === "server" || code === "long" ? "err" : code}&ih=${encodeURIComponent(mi[1])}#people-to-meet` }); res.end(); return; } }
      { const mg = p.match(/^\/go\/intro\/([a-z0-9-]{1,64})$/); if (req.method === "GET" && mg) {   // "Reply in Messages": the intro is a yes (friends, so the reply lands), then the conversation
        const me = memberOf(req), from = byHandle(mg[1]); if (me && from && B.decide(me, from.id, true).status === 200) FUNNEL.track(req, "intro_reply");
        res.writeHead(302, { location: from?.handle ? `/messages/@${from.handle}` : "/messages", "cache-control": "no-store", "x-robots-tag": "noindex" }); res.end(); return; } }
      if (req.method === "POST" && (p === "/v1/home/profile3" || p === "/v1/home/profile3-skip")) {   // the 3 home answers (homeprofile3.ts)
        if (!sameOrigin(req)) return json(res, 403, { error: "wrong origin" });
        const me = memberOf(req); if (!me) return json(res, 401, { error: "Sign in first." });
        const wantsJson = /application\/json/.test(String(req.headers.accept || ""));
        if (p.endsWith("-skip")) {
          q("INSERT INTO profile3 (profile_id, skipped) VALUES (?,1) ON CONFLICT(profile_id) DO UPDATE SET skipped=1").run(me); FUNNEL.track(req, "profile3_skip");
          if (wantsJson) { res.writeHead(204); res.end(); return; } res.writeHead(303, { location: "/" }); res.end(); return;
        }
        let raw = ""; for await (const c of req) { raw += c; if (raw.length > 4000) break; }
        const f = new URLSearchParams(raw), r = p3Parse({ build: f.get("build") || "", place: f.get("place") || "", meet: f.getAll("meet[]"), show: f.get("show") });
        if ("error" in r) { if (wantsJson) return json(res, 200, { ok: false, error: r.error }); res.writeHead(303, { location: "/?p3err=" + r.error }); res.end(); return; }
        const a = r.ok;
        q("INSERT INTO profile3 (profile_id, build, place, meet, skipped, saved, city_optin) VALUES (?,?,?,?,0,?,?) ON CONFLICT(profile_id) DO UPDATE SET build=excluded.build, place=excluded.place, meet=excluded.meet, saved=excluded.saved, city_optin=excluded.city_optin")
          .run(me, JSON.stringify(a.build), a.place, JSON.stringify(a.meet), new Date().toISOString(), a.city ? 1 : 0);
        if (a.city) FUNNEL.track(req, "city_optin_saved", "card:" + cySlug(a.place));
        if (f.get("prefill") === "gh") FUNNEL.track(req, "gh_prefill_saved", [a.build.length ? "b" : "", a.place ? "c" : "", a.meet.length ? "m" : ""].filter(Boolean).join(","));
        FUNNEL.track(req, "profile3_saved", [a.build.length ? "b" : "", a.place ? "c" : "", a.meet.length ? "m" : "", a.city ? "s" : ""].filter(Boolean).join(","));
        if (wantsJson) return json(res, 200, { ok: true }); res.writeHead(303, { location: "/" }); res.end(); return;
      }
      if (req.method === "POST" && p === "/v1/home/orpheus-dismiss") {   // "Not now" on the Orpheus strip: hidden for good
        if (!sameOrigin(req)) return json(res, 403, { error: "wrong origin" });
        const me = memberOf(req); if (!me) return json(res, 401, { error: "Sign in first." });
        q("INSERT INTO orpheus_card (profile_id, dismissed, days, last_day) VALUES (?,1,0,NULL) ON CONFLICT(profile_id) DO UPDATE SET dismissed=1").run(me);
        FUNNEL.track(req, "card_dismiss", "home");
        if (/application\/json/.test(String(req.headers.accept || ""))) { res.writeHead(204); res.end(); return; }
        res.writeHead(303, { location: "/" }); res.end(); return;
      }
      // Orpheus badge and the developer home card (order 20261201-2346): count the click on our server, then go to Orpheus
      if (req.method === "GET" && p === "/go/orpheus") {
        const from = url.searchParams.get("from") === "badge" ? "badge" : "home";
        FUNNEL.track(req, from === "badge" ? "badge_click" : "card_click", from === "badge" ? String(url.searchParams.get("h") || "").replace(/[^a-z0-9-]/g, "").slice(0, 40) : "home");
        res.writeHead(302, { location: `https://useorpheus.com/?ref=caldera-${from}&utm_source=caldera&utm_medium=${from === "badge" ? "profile" : "home"}&utm_campaign=tie`, "cache-control": "no-store", "x-robots-tag": "noindex" }); res.end(); return;
      }
      m = p.match(/^\/v1\/friend\/([a-z0-9-]+)$/);
      if (req.method === "POST" && m) {
        if (!sameOrigin(req)) return json(res, 403, { error: "wrong origin" });
        const me = memberOf(req); if (!me) return json(res, 401, { error: "Sign in to follow people." });
        const ab = await readBody(req).catch(() => ({})) as any;
        const r = friendAct(me, byHandle(m[1]), ab?.action === "unfollow" ? "unfollow" : "friend");
        if (ab?.action !== "unfollow" && r.status === 200 && r.body?.ok && !r.body.already) FUNNEL.track(req, "follow_click", String(url.searchParams.get("src") || "web").replace(/[^a-z0-9_-]/gi, "").slice(0, 20));
        if (url.searchParams.get("src") === "home") {   // the home card "Builders to meet" (homepeople.ts): count it; a form POST without JS goes back home
          if (r.status === 200 && r.body?.ok && !r.body.already) FUNNEL.track(req, "suggest_connect", String(r.body.state || ""));
          if (!/application\/json/.test(String(req.headers.accept || ""))) { res.writeHead(303, { location: "/" }); res.end(); return; }
        }
        return json(res, r.status, r.body);
      }
      // inline kudos + friends on hosted pages: the page's action token is the only credential (sandboxed pages send no
      // cookies, Origin is "null"); it names the viewer and the one page owner it may act on, and expires in 2 hours
      // the sign-up panel opened (signupgate.ts): one count per visitor per action per day, no cookie, nothing personal
      if (req.method === "POST" && p === "/v1/funnel/gate") {
        let s = ""; for await (const c of req) { s += c; if (s.length > 40) break; }
        const k = okGateKind(s.trim()); if (k) FUNNEL.track(req, "gate", k);
        res.writeHead(204, { "access-control-allow-origin": "*", "cache-control": "no-store" }); res.end(); return;
      }
      if (req.method === "POST" && p === "/v1/tie") return TIE.route(req, res);
      if ((p === "/link/orpheus" || p === "/settings/orpheus/unlink") && await ORPH.route(req, res, url, p)) return;   // Orpheus handle link (orpheustie.ts)
      if (req.method === "GET" && p === "/v1/admin/tie") {   // founder: the tie's daily counts (caldera-agg reads them as .tie)
        const me = memberOf(req), f = opts.founder ? byHandle(String(opts.founder).toLowerCase()) : null;
        if (!me || !f || me !== f.id) return json(res, 403, { error: "founder only" });
        return json(res, 200, TIE.stats(Math.min(400, Number(url.searchParams.get("days")) || 30)));
      }
      if (req.method === "POST" && p === "/v1/act") {
        if (tooMany("act-ip:" + ipOf(req), 120)) return json(res, 429, { error: "slow down" });
        const b = await readBody(req).catch(() => ({})) as { t?: string; action?: string; kind?: string };
        const tok = readAct(b.t); if (!tok) return json(res, 401, { error: "Sign in again to do that (your page session expired). Reload the page." });
        const me = profile(tok.v); if (!me?.handle || modOf(me.handle, me.id)) return json(res, 401, { error: "Sign in to do that." });
        const to = byHandle(tok.h); if (!to || modOf(to.handle, to.id)) return json(res, 404, { error: "unknown profile" });
        if (me.id === to.id && (b.action === "email-subscribe" || b.action === "email-dismiss")) {   // the owner answering the daily-summary banner on their own page
          if (b.action === "email-dismiss") { mail.dismissPrompt(me.id); return json(res, 200, { ok: true }); }
          try { return json(res, 200, { ok: true, message: await mail.subscribe(me.id, String((b as any).email || "").slice(0, 200)) }); } catch (e: any) { return json(res, 400, { error: e.message }); }
        }
        if (b.action === "kudos") { const r = sendKudos(me.id, to, String(b.kind || ""), "inline"); return json(res, r.status, r.body); }
        if (b.action === "friend" || b.action === "accept" || b.action === "unfollow") { const r = friendAct(me.id, to, b.action === "unfollow" ? "unfollow" : "friend");
          if (b.action !== "unfollow" && r.status === 200 && r.body?.ok && !r.body.already) FUNNEL.track(req, "follow_click", "profile");   // order caldera-follow-button: a new follow from a profile page
          return json(res, r.status, r.body); }
        if (b.action === "intro") { const r = B.requestIntro(me.id, to); return json(res, r.status, r.body); }
        // the profile's posts card: only posts by this page's owner; Close / Delete only with the owner's own token
        if (/^post-(kudos|help|close|delete)$/.test(String(b.action))) {
          const pid = String((b as any).post || ""), row = /^[0-9a-f]{12}$/.test(pid) ? FEED!.postRow(pid) : null;
          if (!row || row.author !== to.id) return json(res, 404, { error: "not found" });
          if (b.action === "post-kudos" || b.action === "post-help") { if (me.id === to.id) return json(res, 400, { error: "That's your own post." });
            const r = b.action === "post-kudos" ? FEED!.kudosPost(me.id, pid, String(b.kind || "")) : FEED!.helpPost(me.id, pid); FEED!.invalidate(); return json(res, r.status, r.body); }
          if (me.id !== to.id) return json(res, 403, { error: "Only the author can do that." });
          const r = FEED!.closePost(me.id, pid, b.action === "post-delete"); FEED!.invalidate(); return json(res, r.status, r.body);
        }
        return json(res, 400, { error: "unknown action" });
      }
      // the plugin picks up Add friend / Accept taps queued on the web, signs them with the vault's key and sends them
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/intents$/);
      if (req.method === "GET" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const rows = q("SELECT i.target, i.kind, i.request, p.handle FROM friend_intents i LEFT JOIN profiles p ON p.id=i.target WHERE i.owner=? ORDER BY i.ts").all(m[1]) as any[];
        const out: any[] = [];
        for (const r of rows) {
          if (!r.handle || areFriends(m[1], r.target)) { q("DELETE FROM friend_intents WHERE owner=? AND target=?").run(m[1], r.target); continue; }
          out.push({ id: r.target, handle: r.handle, kind: r.kind === "accept" ? "accept" : "add", request: r.kind === "accept" ? r.request : null });
        }
        return json(res, 200, { intents: out });
      }
      // the plugin: send kudos and read the ones you got, signed in with the vault's key
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/kudos$/);
      if (m && req.method === "POST") {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const { to, kind, page } = await readBody(req) as { to?: string; kind?: string; page?: string };
        const t = String(to || ""), pr = t.startsWith("cal:") ? profile(t) : byHandle(t.replace(/^@/, "").toLowerCase());
        const r = sendKudos(m[1], pr, String(kind || ""), String(page || "obsidian")); return json(res, r.status, r.body);
      }
      if (m && req.method === "GET") {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        return json(res, 200, { kudos: kudosFor(m[1], url.searchParams.get("since") || "1970"), tally: Object.fromEntries(tallyOf(m[1])) });
      }

      // one-time owner link: the plugin asks for it (signed in), the browser trades it for a long-lived owner cookie
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/link$/);
      if (req.method === "POST" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const pr = profile(m[1]); if (!pr?.handle) return json(res, 404, { error: "publish your profile first" });
        return json(res, 200, { url: ownerLink(m[1]), expires_in: 300 });
      }
      // alerts: the bell's "seen" beacon (sandboxed pages carry no cookies, so a signed per-member token), and the plugin's feed
      if (req.method === "GET" && p === "/v1/private-mode/named") {
        const r = namedOneTap(String(url.searchParams.get("t") || ""));
        res.writeHead(r.ok ? 200 : 400, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" });
        return res.end(navify(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Private repos - Caldera</title></head><body><main class="wrap" style="max-width:640px;margin:0 auto;padding:40px 20px">`
          + (r.ok ? `<h1>Done: your private repos show by name</h1><p class="lede">${r.hosted ? "Your city is rebuilding now; it's ready in a minute." : "Your city updates the next time Obsidian is open (within a few minutes)."} Code, links and descriptions stay private.</p><p><a href="/@${r.handle}/city.html">See your city</a> &middot; <a href="/settings#private-repos">Change it or keep some repos padlocked</a></p>`
            : `<h1>That link has expired</h1><p class="lede">Choose how your private repos show in <a href="/settings#private-repos">Settings</a>.</p>`) + `</main></body></html>`));
      }
      // the "@" picker in comments, posts and group chat: listed members by handle or name (signed-in members only)
      if (req.method === "GET" && p === "/v1/mentions") {
        const me = memberOf(req); if (!me) return json(res, 401, { error: "sign in" });
        const qv = String(url.searchParams.get("q") || "").toLowerCase().replace(/[^a-z0-9 _-]/g, "").slice(0, 40);
        const rows = (qv ? q("SELECT * FROM profiles WHERE handle IS NOT NULL AND (handle LIKE ? OR lower(name) LIKE ?) LIMIT 300").all(`%${qv}%`, `%${qv}%`)
          : q("SELECT p.* FROM friends f JOIN profiles p ON p.id=f.b WHERE f.a=? AND p.handle IS NOT NULL LIMIT 50").all(me)) as any[];
        const people = mentionSearch(rows.filter(pr => pr.id !== me && listed(pr)), qv, pr => { const b = body(pr); return b.photos?.avatar ? `/@${pr.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null; });
        res.writeHead(200, { "content-type": "application/json", "cache-control": "private, no-store" }); return res.end(JSON.stringify({ people }));
      }
      if (req.method === "GET" && p === "/v1/alerts/seen") {
        const tk = alerts.checkSeen(url.searchParams.get("t")); if (tk) alerts.markSeenUpTo(tk.owner, alertKind(tk.owner), tk.upTo);
        res.writeHead(200, { "content-type": "image/gif", "cache-control": "no-store", "cross-origin-resource-policy": "cross-origin" }); return res.end(PIXEL);
      }
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/alerts(\/read)?$/);
      if (m && (req.method === "GET" || req.method === "POST")) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        if (req.method === "POST" && m[2]) { const { ids } = await readBody(req) as { ids?: unknown }; alerts.markRead(m[1], Array.isArray(ids) ? ids.map(String) : []); return json(res, 200, { ok: true }); }
        const rows = alerts.forOwner(m[1], alertKind(m[1]), 30);
        return json(res, 200, { privateRepos: PM.web(m[1]) || undefined, unread: rows.filter(r => !r.read).length, url: `${PUB()}/alerts`, alerts: rows.map(r => ({ id: r.id, title: r.title, body: r.body, cta_label: r.cta_label, cta_url: r.cta_url, copy_label: r.copy_label, has_copy: !!r.copy_text, pinned: !!r.pinned, ts: r.ts, read: !!r.read })) });
      }
      if (req.method === "GET" && p === "/v1/own") {
        const c = url.searchParams.get("c") || "", row = c ? q("SELECT * FROM owner_links WHERE code_hash=?").get(hashToken(c)) as any : null;
        if (row) q("DELETE FROM owner_links WHERE code_hash=?").run(row.code_hash);   // single use
        const pr = row && row.expires > Date.now() ? profile(row.owner) : null;
        if (!pr?.handle) { res.writeHead(400, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Link expired</title><body style="font:16px system-ui;max-width:520px;margin:60px auto;padding:0 16px"><h1>That link expired</h1><p>Owner links work once, for 5 minutes. In Obsidian, run <b>Caldera: Open my public page (as owner)</b> again.</p></body>`); }
        const t = crypto.randomBytes(32).toString("hex");
        q("DELETE FROM owner_sessions WHERE expires < ?").run(Date.now());
        q("INSERT INTO owner_sessions VALUES (?,?,?,?)").run(hashToken(t), pr.id, now(), Date.now() + OWN_AGE * 1000);
        const to = url.searchParams.get("to") || "", sub = /^[a-z0-9][a-z0-9._/-]{0,120}$/i.test(to) && !to.includes("..") ? to : "";   // a page inside their profile
        res.writeHead(302, { location: to === "settings" || to === "alerts" || to === "messages" ? "/" + to : `/@${pr.handle}/${sub}`, "set-cookie": ownCookie(t, OWN_AGE), "cache-control": "no-store" }); return res.end();
      }
      if (req.method === "GET" && p === "/v1/own/out") {   // older bars: every sign-out goes through /signout
        const h = (url.searchParams.get("h") || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
        res.writeHead(302, { location: `/signout${h ? `?h=${h}` : ""}`, "cache-control": "no-store" }); return res.end();
      }
      // who is signed in on this browser (the site nav swaps "Sign in" for the account menu)
      if (req.method === "GET" && p === "/v1/session") {
        const me = memberOf(req), pr = me ? profile(me) : null;
        res.setHeader("cache-control", "no-store");
        if (!pr?.handle) return json(res, 200, { signedIn: false });
        const n = navFor(pr, "public");
        return json(res, 200, { signedIn: true, handle: pr.handle, name: pr.name || "", page: n.publicHref, private: n.privateHref, privateExternal: !!n.privateExternal, signout: n.signout,
          messages: { unread: MSG ? MSG.unreadFor(pr.id) : 0, url: `${PUB()}/messages` } });
      }
      // sign out: GET asks, POST clears the owner cookie (and its session row) and the GitHub session, then back to the page
      if (p === "/signout") {
        const h = (url.searchParams.get("h") || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
        const sback = url.searchParams.get("back") === "/link/orpheus" ? "/link/orpheus" : "";   // "Use another account" on the Orpheus link page
        if (req.method === "POST") {
          const o = String(req.headers.origin || ""); if (o && !sameOrigin(req)) return json(res, 403, { error: "wrong origin" });
          const t = reqCookies(req)[OWN_COOKIE]; if (t) q("DELETE FROM owner_sessions WHERE token_hash=?").run(hashToken(t));
          GH.signOut(req, res);
          const prev = res.getHeader("set-cookie"), list = Array.isArray(prev) ? prev : prev ? [String(prev)] : [];
          res.setHeader("set-cookie", [...list, ownCookie("", 0)]);
          res.writeHead(303, { location: sback ? `/signin?back=${encodeURIComponent(sback)}` : h && byHandle(h) ? `/@${h}/` : "/", "cache-control": "no-store" }); return res.end();
        }
        if (req.method === "GET") {
          const me = memberOf(req), pr = me ? profile(me) : null;
          return signinPage(res, 200, "Sign out", pr ? `<h1>Sign out?</h1><p class="lede">This browser is signed in as <b>@${String(pr.handle).replace(/[<>&"]/g, "")}</b>. Signing out removes the Private view button and the account menu here. Your page stays exactly as it is.</p>
<form method="post" action="/signout${sback ? `?back=${encodeURIComponent(sback)}` : h ? `?h=${h}` : ""}"><button class="btn" type="submit">Sign out</button> <a class="btn ghost" href="${h ? `/@${h}/` : "/"}">Cancel</a></form>`
            : `<h1>You're signed out</h1><p class="lede">This browser isn't signed in to Caldera.</p><p><a class="btn" href="/signin${sback ? `?back=${encodeURIComponent(sback)}` : ""}">Sign in</a> <a class="btn ghost" href="${h ? `/@${h}/` : "/"}">Back</a></p>`);
        }
      }

      if (p === "/signin" || p.startsWith("/signin/")) {
        const form = async () => { const chunks: Buffer[] = []; let n = 0; for await (const c of req) { n += (c as Buffer).length; if (n > 8192) break; chunks.push(c as Buffer); } return new URLSearchParams(Buffer.concat(chunks).toString("utf8")); };
        const origin = String(req.headers.origin || ""), pubOrigin = originOf(opts.publicUrl);
        if (req.method === "POST" && origin && pubOrigin && origin !== pubOrigin && !sameOrigin(req)) return json(res, 403, { error: "wrong origin" });
        const ip = ipOf(req);
        if (req.method === "GET" && p === "/signin") {
          if (!url.searchParams.get("h")) { signinGeneral(res, String(url.searchParams.get("back") || ""), req, url.searchParams.get("gh") === "cancel" ? "GitHub sign-in didn't finish. Try again, or use Google or email." : ""); return; }
          const pr = byHandle((url.searchParams.get("h") || "").toLowerCase()); if (!pr || modOf(pr.handle, pr.id)) { signinPage(res, 404, "Sign in", `<h1>No such page</h1><p><a href="/people">Find people</a></p>`); return; }
          signinHome(res, pr); return;
        }
        // "Email me a code" (sign-in standard): one email with a 6-digit code and a link, to an address that belongs to a
        // live page (memberByEmail: confirmed summary, verified GitHub/sign-up address, or an email page). With ?h= only that
        // page. The answer on screen is the same whether or not anyone got mail, so nobody learns who is a member.
        if (req.method === "POST" && (p === "/signin/email" || p === "/signin/code/send")) {
          const f = await form(), email = String(f.get("email") || "").trim().toLowerCase().slice(0, 200), h = String(f.get("h") || "").toLowerCase(), back = signinBack(String(f.get("back") || ""));
          const pr = h ? byHandle(h) : null;
          if (h && (!pr || modOf(pr.handle, pr.id))) { signinPage(res, 404, "Sign in", `<h1>No such page</h1>`); return; }
          if (!/^[^\s@<>"']{1,64}@[^\s@<>"']+\.[a-z]{2,}$/i.test(email)) { codeSent(res, "", back, "That email doesn't look right. Go back and try again."); return; }
          FUNNEL.track(req, "auth_start", "code"); FLOWS.start(req, "email", "signin"); AS.remember(req, email);
          if (tooMany("email-ip:" + ip, 10) || tooMany("code-em:" + mail.hashOf(email), 5, 30 * 60_000) || (pr && tooMany("email-h:" + pr.handle, 5))) { codeSent(res, email, back, "Too many codes asked for. Use the newest email, or wait a while and try again."); return; }
          const live = memberByEmail(email), who = pr ? (mail.matches(pr.id, email) || live?.id === pr.id ? pr : null) : live;
          if (who?.handle) {
            const { token, code } = CODES.issue(who.id, email), link = `${(opts.publicUrl || "").replace(/\/$/, "")}/signin/link?c=${encodeURIComponent(token)}`;
            void mail.note({ to: email, ...codeMail("Caldera", code, link, "@" + who.handle), src: "signin-code" }).then(ok => { if (ok) FUNNEL.track(req, "auth_code_sent"); }).catch((e: any) => console.error("signin mail", e?.message));
          }
          codeSent(res, email, back); return;
        }
        if (req.method === "POST" && p === "/signin/code") {
          const f = await form(), email = String(f.get("email") || "").trim().toLowerCase().slice(0, 200), back = signinBack(String(f.get("back") || ""));
          if (tooMany("code-try-ip:" + ip, 30)) { codeSent(res, email, back, "Too many tries from this network. Wait a while, or tap the link in the email."); return; }
          const r = email ? CODES.useCode(email, f.get("code")) : "none", pr = r !== "bad" && r !== "none" ? profile(r) : null;
          if (!pr?.handle) {
            FUNNEL.track(req, "auth_fail", r === "bad" ? "wrong code" : "no code waiting"); FLOWS.fail(req, "email");
            codeSent(res, email, back, r === "bad" ? "That code didn't work. Check the newest email from Caldera and try again." : "That code expired or was already used. Ask for a new one."); return;
          }
          FUNNEL.track(req, "auth_ok", "code"); FLOWS.ok(req, "email", pr.id, false);
          res.writeHead(303, { location: back || `/@${pr.handle}/`, "set-cookie": startOwner(pr.id), "cache-control": "no-store" }); return res.end();
        }
        // "Not signed in to GitHub on this device? Get a sign-up link by email." One email that works on any device: continue
        // with GitHub there, or start without GitHub. Someone who already has a page gets a way back into THAT page instead
        // (never a second profile). The answer on screen is the same either way, so nobody learns who is a member.
        if (req.method === "POST" && p === "/signin/signup-email") {
          const f = await form(), email = String(f.get("email") || "").trim().toLowerCase().slice(0, 200);
          const back = String(f.get("back") || ""), okB = /^\/(messages|messages\/@[a-z0-9-]+|feed|feed\/p\/[0-9a-f]{12}|people|world|@[a-z0-9-]+\/|settings\/agents|agents|agents\/i\/[A-Za-z0-9_-]{11}|agents\/claim\/[A-Za-z0-9_-]{22})$/.test(back) ? back : "";
          const inv = String(f.get("invite") || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 31);
          const city = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(String(f.get("city") || "")) ? String(f.get("city")) : "";   // save1 "Email me my city"
          const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
          if (!/^[^\s@<>"']{1,64}@[^\s@<>"']+\.[a-z]{2,}$/i.test(email)) { signinPage(res, 400, "Sign up", `<h1>That email doesn't look right</h1><p><a class="btn" href="/#install">Go back</a></p>`); return; }
          // Bot trap (Oct 29: 185 sign-up emails sent on Oct 28 with 0 accounts made, from many addresses). A real form
          // post comes from our own page (Origin, or Sec-Fetch-Site on no-referrer pages) and leaves the hidden "website"
          // field empty; anything else gets the same "check your email" page and no email. A hard cap on all sign-up
          // emails per hour stops a spread-out bot from using us to mail strangers.
          if (String(f.get("website") || "") || !sameOrigin(req) || tooMany("signup-mail-all", 30)) {
            console.log("signup-email blocked", f.get("website") ? "trap" : !sameOrigin(req) ? "origin" : "cap");
            signinPage(res, 200, "Check your email", `<h1>Check your email</h1><p class="lede">If that address is right, a link is on its way. Open it on any device where you use GitHub.</p><p class="mut">Nothing there in a minute? Check spam, or <a href="/#install">try again</a>.</p>`);
            return;
          }
          const aK = "a:" + mail.hashOf(email), nK = "n:" + subnetOf(ip);
          // one link per 15 minutes is enough (it doesn't expire): a repeat gets the same "check your email" page, no email
          const quiet = junkUA(String(req.headers["user-agent"] || "")) || (!city && thrCount(aK, 15 * 60_000) >= 1);
          if (quiet) {
            console.log("signup-email skipped", thrCount(aK, 15 * 60_000) ? "recent" : "ua");
            signinPage(res, 200, "Check your email", `<h1>Check your email</h1><p class="lede">We sent a link to <b>${e(email)}</b>. Open it on any device where you use GitHub, or start without GitHub from the same email.</p><p class="mut">Nothing there? Check spam. The link in the earlier email still works.</p>`);
            return;
          }
          if (thrCount(aK, 3600_000) >= 3 || thrCount(aK, 86400_000) >= 5 || thrCount(nK, 3600_000) >= 6 || tooMany("signup-mail-ip:" + ip, 6) || tooMany("signup-mail:" + mail.hashOf(email), 3)) { signinPage(res, 429, "Sign up", `<h1>Too many tries</h1><p class="lede">Wait an hour, then try again. Or <a href="/auth/github" rel="nofollow">sign up with GitHub</a> on this device.</p>`); return; }
          const fromCareer = !!city && f.get("from") === "career";   // cg1 "b": the email unlocks the career read
          if (fromCareer) FUNNEL.track(req, "cg-email", CAREER_TEST);
          AS.remember(req, email); if (!city) FLOWS.start(req, "email", doorOf(req)); FUNNEL.track(req, "email-start", city ? "city" : okB ? "from " + okB.split("/").slice(0, 2).join("/") : "");
          const pubB = (opts.publicUrl || "https://caldera.social").replace(/\/$/, ""), qs = (o: Record<string, string>) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString(); return s ? "?" + s : ""; };
          const startBack = /^\/(messages|messages\/@[a-z0-9-]+|feed|people|world|settings\/agents|agents|agents\/i\/[A-Za-z0-9_-]{11}|agents\/claim\/[A-Za-z0-9_-]{22})$/.test(okB) ? okB : "";
          const ghLink = `${pubB}/auth/github${qs({ back: okB, invite: inv })}`, startLink = `${pubB}/start${qs({ back: startBack, invite: inv })}`;
          // an existing page with this address: its own email page, or a confirmed/verified address on a GitHub or Obsidian page
          const live = memberByEmail(email);
          const btn = (href: string, label: string) => `<p><a href="${e(href)}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#6E4FE0;color:#fff;text-decoration:none;font-weight:600">${e(label)}</a></p>`;
          let m: { subject: string; title: string; html: string; text: string };
          if (live) {
            m = existingMemberMail(live, email, okB, startBack, inv);
          } else if (city) {
            const cityUrl = `${pubB}/gh/${city}`, claim = `${pubB}/auth/github${qs({ back: "/gh/" + city })}`;
            const md = `[![My GitHub city on Caldera](${cityUrl}/badge.svg?style=card)](${cityUrl})`;
            m = { subject: `Your GitHub city: @${city}`, title: "Your GitHub city",
              html: `<p>Here is <b>@${e(city)}</b>'s public GitHub as a living city. It refreshes every day.</p>${btn(cityUrl, "Open my city")}<p>Want it to come alive, with live visitors to your sites, your AI agents over the repos they're working in, and developers who build the same things? Claim it with GitHub (about 30 seconds, read-only):</p>${btn(claim, "Claim my city with GitHub")}<p style="color:#777;font-size:13px">Read-only: your public GitHub profile and email. No access to your code or private repos.</p><p>Put it in your GitHub README (it stays up to date):</p><pre style="white-space:pre-wrap;word-break:break-all;background:#f4f4f6;padding:10px;border-radius:8px;font-size:12px">${e(md)}</pre><p style="color:#777;font-size:13px">If you didn't ask for this, ignore this email.</p>`,
              text: `Your GitHub city: ${cityUrl}\n\nClaim it with GitHub (about 30 seconds, read-only): ${claim}\n\nPut it in your README:\n${md}\n\nIf you didn't ask for this, ignore this email.` };
          } else {
            m = { subject: "Your Caldera sign-up link", title: "Finish joining Caldera",
              html: `<p>Open this on any device where you use GitHub. Your page and your city build themselves in about 10 seconds.</p>${btn(ghLink, "Continue with GitHub")}<p style="color:#777;font-size:13px">Read-only: your public GitHub profile and email. No access to your code or private repos.</p><p>No GitHub? <a href="${e(startLink)}">Make your page with ChatGPT or Claude</a>, or <a href="${e(pubB)}/#obsidian">use the Obsidian plugin</a>.</p><p style="color:#777;font-size:13px">If you didn't ask for this, ignore this email.</p>`,
              text: `Finish joining Caldera. Open this on any device where you use GitHub:\n${ghLink}\n\nRead-only: your public GitHub profile and email. No access to your code or private repos.\n\nNo GitHub? Make your page with ChatGPT or Claude: ${startLink}\n\nIf you didn't ask for this, ignore this email.` };
          }
          thrAdd(aK); thrAdd(nK);
          try { if (await mail.note({ to: email, ...m, src: "signup-email" })) FUNNEL.track(req, "email-sent", live ? "existing" : city ? "city" : "new"); }
          catch (err: any) { console.error("signup mail", err?.message); }
          if (fromCareer) { res.writeHead(303, { location: `/gh/${city}/career?full=1`, "cache-control": "no-store" }); return res.end(); }
          if (city) { signinPage(res, 200, "Check your email", `<h1>Your city is on its way</h1><p class="lede">We sent <b>@${e(city)}</b>'s city to <b>${e(email)}</b>, with the link, your README badge and a one-click way to claim it.</p><p><a class="btn" href="/gh/${e(city)}">Back to the city</a></p><p class="mut">Nothing there in a minute? Check spam.</p>`); return; }
          signinPage(res, 200, "Check your email", `<h1>Check your email</h1><p class="lede">We sent a link to <b>${e(email)}</b>. Open it on any device where you use GitHub, or start without GitHub from the same email.</p><p class="mut">Nothing there in a minute? Check spam, or <a href="/#install">try again</a>.</p>`);
          return;
        }
        if (p === "/signin/link") {   // GET shows a button (mail scanners only GET); POST uses the link, once
          const c = req.method === "POST" ? String((await form()).get("c") || "") : url.searchParams.get("c") || "";
          const row = c ? q("SELECT * FROM signin_links WHERE code_hash=?").get(hashToken(c)) as any : null;
          const pr = row && row.expires > Date.now() ? profile(row.owner) : null;
          if (!pr?.handle) { signinPage(res, 400, "Link expired", `<h1>That link expired</h1><p class="mut">Sign-in links work once, for 15 minutes. <a href="/signin">Ask for a new code</a>.</p>`); return; }
          const e = (v: string) => v.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
          if (req.method === "GET") { signinPage(res, 200, "Sign in", `<h1>Sign in as @${e(pr.handle)}</h1><p class="lede">Sign this browser in as the owner of the page. It stays signed in for a year; "Sign out" in the bar at the top of your page ends it.</p><form method="post" action="/signin/link"><input type="hidden" name="c" value="${e(c)}"><button class="btn" type="submit">Sign in on this device</button></form>`); return; }
          q("DELETE FROM signin_links WHERE code_hash=?").run(row.code_hash); CODES.linkUsed(row.code_hash);   // the code dies with the link
          FUNNEL.track(req, "auth_ok", "link"); FLOWS.ok(req, "email", pr.id, false);
          res.writeHead(303, { location: `/@${pr.handle}/`, "set-cookie": startOwner(pr.id), "cache-control": "no-store" }); return res.end();
        }
        if (req.method === "POST" && p === "/signin/pair") {
          const b = await readBody(req).catch(() => ({})) as any, pr = byHandle(String(b?.h || "").toLowerCase());
          if (!pr || modOf(pr.handle, pr.id) || hostedOf(pr.id)) return json(res, 404, { error: "Pairing is for pages made in Obsidian." });
          if (tooMany("pair-ip:" + ip, 20)) return json(res, 429, { error: "Too many codes from this network. Wait a bit." });
          const code = pairCode(), poll = crypto.randomBytes(24).toString("base64url");
          q("DELETE FROM pair_codes WHERE expires < ?").run(Date.now());
          q("INSERT INTO pair_codes VALUES (?,?,?,?,?)").run(hashToken(poll), hashToken(code), pr.id, Date.now() + 10 * 60_000, 0);
          return json(res, 200, { code, poll, expires_in: 600 });
        }
        if (req.method === "GET" && p === "/signin/pair/status") {
          const row = q("SELECT approved, expires FROM pair_codes WHERE poll_hash=?").get(hashToken(url.searchParams.get("p") || "")) as any;
          res.setHeader("cache-control", "no-store");
          return json(res, 200, { state: !row || row.expires < Date.now() ? "expired" : row.approved ? "approved" : "waiting" });
        }
        if (req.method === "POST" && p === "/signin/pair/done") {
          const pp = String((await form()).get("p") || ""), row = pp ? q("SELECT * FROM pair_codes WHERE poll_hash=?").get(hashToken(pp)) as any : null;
          const pr = row && row.approved && row.expires > Date.now() ? profile(row.owner) : null;
          if (row) q("DELETE FROM pair_codes WHERE poll_hash=?").run(row.poll_hash);   // single use
          if (!pr?.handle) { signinPage(res, 400, "Code expired", `<h1>That code expired</h1><p class="mut">Go back and get a new one.</p>`); return; }
          res.writeHead(303, { location: `/@${pr.handle}/`, "set-cookie": startOwner(pr.id), "cache-control": "no-store" }); return res.end();
        }
      }
      // the owner approves a pairing code from Obsidian (signed in with the vault's key): only codes made for their own page
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/pair$/);
      if (req.method === "POST" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        if (tooMany("approve:" + m[1], 30)) return json(res, 429, { error: "too many tries" });
        const { code } = await readBody(req) as { code?: string }, c = normCode(code);
        const row = c.length === 6 ? q("SELECT * FROM pair_codes WHERE code_hash=? AND owner=? AND expires > ? AND approved=0").get(hashToken(c), m[1], Date.now()) as any : null;
        if (!row) return json(res, 404, { error: "No waiting code like that for your page. Codes work for 10 minutes; get a fresh one on the sign-in page." });
        q("UPDATE pair_codes SET approved=1 WHERE poll_hash=?").run(row.poll_hash);
        return json(res, 200, { ok: true, handle: profile(m[1])?.handle });
      }

      if (req.method === "POST" && p === "/v1/auth/challenge") {
        const { id } = await readBody(req); const nonce = crypto.randomBytes(24).toString("base64");
        q("INSERT INTO challenges VALUES (?,?,?)").run(id, nonce, Date.now() + 5 * 60_000);
        return json(res, 200, { nonce });
      }
      if (req.method === "POST" && p === "/v1/auth/verify") {
        const env = await readBody(req) as C.Envelope;   // a "message" envelope whose body is { nonce }
        if (!C.verify(env)) return json(res, 401, { error: "bad signature" });
        const ch = q("SELECT * FROM challenges WHERE id=? AND nonce=? AND expires > ?").get(env.from, env.body?.nonce, Date.now());
        if (!ch) return json(res, 401, { error: "unknown or expired challenge" });
        q("DELETE FROM challenges WHERE (id=? AND nonce=?) OR expires < ?").run(env.from, env.body?.nonce, Date.now());   // only the used one: the plugin signs in from several requests at once
        const token = crypto.randomBytes(24).toString("hex");
        q("INSERT INTO tokens VALUES (?,?,?)").run(hashToken(token), env.from, Date.now() + 3600_000);  // only the hash is stored
        return json(res, 200, { token, expires_in: 3600 });
      }

      // daily summary email: owner subscribes (double opt-in), confirm + one-click unsubscribe links from the emails
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/email$/);
      if (m && (req.method === "GET" || req.method === "POST")) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        if (req.method === "GET") return json(res, 200, mail.status(m[1]) || { email: null, confirmed: false });
        const { email } = await readBody(req) as { email?: string | null };
        if (!email) { mail.unsubscribe(m[1]); return json(res, 200, { ok: true, off: true }); }
        try { return json(res, 200, { ok: true, message: await mail.subscribe(m[1], String(email)) }); } catch (e: any) { return json(res, 400, { error: e.message }); }
      }
      // links in emails get prefetched by mail scanners: GET only shows a button, the POST does the work
      if ((p === "/v1/email/confirm" || p === "/v1/email/unsub") && (req.method === "GET" || req.method === "POST")) {
        const t = (url.searchParams.get("t") || "").replace(/[^\w-]/g, ""), conf = p.endsWith("confirm");
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        if (req.method === "GET") return res.end(mail.page(conf ? "Confirm your daily summary" : "Unsubscribe", `<form method="post" action="${p}?t=${t}"><p>${conf ? "Send me a short Caldera summary on days something happens." : "Stop sending Caldera summary emails to this address."}</p><button class="btn" type="submit">${conf ? "Yes, subscribe me" : "Unsubscribe"}</button></form>`));
        if (conf) { const ok = mail.confirm(t); return res.end(mail.page(ok ? "You're subscribed" : "Link expired", ok ? "<p>Your daily Caldera summary starts with the next one. It only comes on days something happens, and every email has a one-click unsubscribe.</p>" : "<p>This confirmation link isn't valid any more. Ask for a new one from Caldera.</p>")); }
        mail.unsubToken(t);   // idempotent; also the RFC 8058 one-click POST from the List-Unsubscribe header
        return res.end(mail.page("You're unsubscribed", "<p>No more Caldera summary emails will go to this address. You can turn them back on any time from Caldera.</p>"));
      }

      if (p === "/v1/email/news-off" && FEATURE.route(req, res, url, p)) return;   // the feature email's one-click "no product news"
      if (p === "/v1/email/invite-unsub" && (req.method === "GET" || req.method === "POST")) {
        const t = (url.searchParams.get("t") || "").replace(/[^\w-]/g, "");
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        if (req.method === "GET") return res.end(mail.page("No more Caldera emails", `<form method="post" action="${p}?t=${t}"><p>Stop all Caldera emails to this address, including invites from people you know.</p><button class="btn" type="submit">Don't email me</button></form>`));
        mail.inviteUnsub(t);   // idempotent; also the RFC 8058 one-click POST
        return res.end(mail.page("Done", "<p>Caldera won't email this address again.</p>"));
      }
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/github-people$/);
      if (req.method === "GET" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const pr = profile(m[1]); if (!pr?.handle) return json(res, 404, { error: "publish your profile first" });
        const link = `${PUB()}/i/${encodeURIComponent(pr.handle)}${refParam(pr.handle, "?")}`;
        return json(res, 200, { people: await githubPeople(m[1]), inviteLink: link, invitesLeft: Math.max(0, mail.inviteCap - mail.invitesToday(m[1])),
          message: `I'm on Caldera, a social network for GitHub and Obsidian (my repos are a little city). Join me: ${link}` });
      }
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/github-invite$/);
      if (req.method === "POST" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const { login } = await readBody(req) as { login?: string };
        try { return json(res, 200, { ok: true, message: await githubInvite(m[1], String(login || "")) }); } catch (e: any) { return json(res, 400, { error: e.message }); }
      }

      // Owner-only activity for the private view inside Obsidian: who looked, what they read, gravity, new friends, links in.
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/activity$/);
      if (req.method === "GET" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const pr = profile(m[1]); if (!pr?.handle) return json(res, 404, { error: "publish your profile first" });
        const since = url.searchParams.get("since") || new Date(Date.now() - 86400_000).toISOString();
        const h = pr.handle as string;
        const v = q("SELECT COUNT(*) n, COUNT(DISTINCT visitor || substr(ts,1,10)) u FROM page_views WHERE handle=? AND ts > ?").get(h, since) as any;
        const pages = (q("SELECT path, COUNT(*) n FROM page_views WHERE handle=? AND ts > ? GROUP BY path ORDER BY n DESC LIMIT 8").all(h, since) as any[]).map(r => [r.path, r.n]);
        const d14 = new Date(Date.now() - 13 * 86400_000).toISOString().slice(0, 10);
        const days = (q("SELECT substr(ts,1,10) d, COUNT(*) n, COUNT(DISTINCT visitor) u FROM page_views WHERE handle=? AND ts >= ? GROUP BY d ORDER BY d").all(h, d14) as any[]).map(r => [r.d, r.n, r.u]);
        const total = (q("SELECT COUNT(*) n FROM page_views WHERE handle=?").get(h) as any).n;
        const hn = (id: string) => (profile(id)?.handle as string) || null;
        const gravity = (q("SELECT sender, reason, ts FROM gravity WHERE recipient=? AND ts > ? ORDER BY ts DESC LIMIT 20").all(m[1], since) as any[]).map(r => ({ from: hn(r.sender), reason: r.reason || "", ts: r.ts }));
        const friends = (q("SELECT b, ts, kind, why FROM friends WHERE a=? AND ts > ? ORDER BY ts DESC LIMIT 20").all(m[1], since) as any[]).map(r => ({ handle: hn(r.b), ts: r.ts, kind: r.kind || "request", why: r.why || undefined }));
        const links = C.gardenEnabled() ? (q("SELECT src_handle, src_slug, src_title, dst_slug FROM garden_links WHERE dst_handle=? AND src_handle<>? LIMIT 20").all(h, h) as any[]) : [];
        const asks = (q("SELECT title, status, ts FROM asks WHERE author=? ORDER BY ts DESC LIMIT 10").all(m[1]) as any[]);
        const pv = q("SELECT ts FROM owner_private WHERE owner=?").get(m[1]) as any;
        return json(res, 200, { emailConfirmed: mail.hasConfirmed(m[1]), since, handle: h, views: v.n, visitors: v.u, pages, days, totalViews: total, viewsAll: viewsOf(h), viewsWeek: viewsOf(h, new Date(Date.now() - 7 * DAY).toISOString()), showViews: body(pr).showViews !== false, kudos: kudosFor(m[1], since), kudosTally: Object.fromEntries(tallyOf(m[1])), gravity, friends, links, asks, privateUrl: privateFor(h), privatePushed: pv?.ts, unlock: unlockStateFor(m[1]) || {}, connections: connectionsFor(m[1]),
          messages: MSG ? { unread: MSG.unreadFor(m[1]), from: MSG.inbox(m[1]).filter(x => x.unread && x.handle).slice(0, 3).map(x => x.handle) } : undefined });
      }
      // The owner's private layer, pushed from Obsidian for their private (Tailscale-only) address. Encrypted at rest.
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/private$/);
      if (req.method === "POST" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const pr = profile(m[1]); if (!pr?.handle || !privateFor(pr.handle)) return json(res, 403, { error: "no private address is set up for this profile on this hub" });
        const { html, built, pages, v } = await readBody(req) as { html?: string; built?: string; pages?: Record<string, unknown>; v?: string };
        const newer = staleClient(m[1], "private", v); if (newer) return json(res, 409, { error: `Caldera ${newer} already pushed this; update Caldera here (you have ${v || "an older version"})` });
        if (typeof html !== "string" || html.length > 3_000_000) return json(res, 400, { error: "bad private layer" });
        const priv: Record<string, string> = {};   // private versions of whole pages (only the city, for now)
        for (const [k, v] of Object.entries(pages || {})) if (k === "city.html" && typeof v === "string" && v.length < 4_000_000) priv[k] = v;
        q("INSERT OR REPLACE INTO owner_private VALUES (?,?,?,?)").run(m[1], seal(JSON.stringify({ layer: html, pages: priv })), String(built || now()).slice(0, 40), now());
        return json(res, 200, { ok: true, url: privateFor(pr.handle) });
      }

      // live traffic: the owner registers their sites (one key per district); the hub hands back each site's server secret
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/sites$/);
      if (req.method === "POST" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const { sites, repos } = await readBody(req) as { sites?: { key?: string; project?: string; public?: boolean }[]; repos?: Record<string, string> };
        if (!Array.isArray(sites) || sites.length > 60) return json(res, 400, { error: "send up to 60 sites" });
        const keep = new Set<string>();
        for (const s of sites) {
          const key = String(s.key || ""), project = String(s.project || "").trim().slice(0, 80);
          if (!/^[a-z0-9]{12,32}$/.test(key) || !project) continue;
          const row = q("SELECT owner FROM traffic_sites WHERE key=?").get(key) as any;
          if (row && row.owner !== m[1]) continue;   // someone else's key
          if (row) q("UPDATE traffic_sites SET project=?, public=? WHERE key=?").run(project, s.public ? 1 : 0, key);
          else q("INSERT INTO traffic_sites VALUES (?,?,?,?,?,?)").run(key, m[1], project, s.public ? 1 : 0, crypto.randomBytes(18).toString("hex"), now());
          keep.add(key);
        }
        // keys that came with a merged profile aren't the plugin's to prune (their snippets are on someone's website)
        const merged = new Set((q("SELECT key FROM merged_sites").all() as any[]).map(r => r.key));
        for (const r of sitesOf(m[1])) if (!keep.has(r.key) && !merged.has(r.key)) { q("DELETE FROM traffic_sites WHERE key=?").run(r.key); q("DELETE FROM traffic WHERE key=?").run(r.key); }
        // agents: one key per owner; the repo -> district map arrives hashed (the hub never needs private repo names to place a drone)
        const rmap: Record<string, string> = {};
        for (const [h, pj] of Object.entries(repos && typeof repos === "object" ? repos : {}).slice(0, 2000)) if (/^[0-9a-f]{16}$/.test(h)) rmap[h] = String(pj).slice(0, 80);
        let ak = q("SELECT key, secret FROM agent_keys WHERE owner=?").get(m[1]) as any;
        if (!ak) { ak = { key: crypto.randomBytes(9).toString("hex"), secret: crypto.randomBytes(18).toString("hex") }; q("INSERT INTO agent_keys VALUES (?,?,?,?,?)").run(ak.key, m[1], ak.secret, JSON.stringify(rmap), now()); }
        else if (repos) q("UPDATE agent_keys SET repos=? WHERE owner=?").run(JSON.stringify(rmap), m[1]);
        return json(res, 200, { sites: q("SELECT key, project, public, secret FROM traffic_sites WHERE owner=? AND key NOT IN (SELECT key FROM merged_sites)").all(m[1]), agent: { key: ak.key, secret: ak.secret } });
      }
      m = p.match(/^\/v1\/owner\/(cal:[1-9A-HJ-NP-Za-km-z]+)\/live$/);
      if (req.method === "GET" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        return json(res, 200, liveStats(m[1], true) || { at: now(), private: true, districts: {}, events: [] });
      }
      // which build of a member's public city is current: open city pages reload when it changes (injectBuildWatch)
      m = p.match(/^\/v1\/build\/([a-z0-9-]+)$/);
      if (req.method === "GET" && m) { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" }); return res.end(JSON.stringify({ build: buildOf(m[1]) })); }
      // visitor helicopters (city renderer): unique profile visitors per day, last 7 days, for listed members only.
      // Counts only (owner and bots are never recorded in page_views); who visited is never sent. Cached 5 minutes.
      m = p.match(/^\/v1\/visits(?:\/([a-z0-9-]+))?$/);
      if (req.method === "GET" && m) {
        const hit = VISITS.get(m[1] || "*"); let out = hit && Date.now() - hit.at < 300_000 ? hit.v : null;
        if (!out && m[1]) {
          const pr = byHandle(m[1]); if (!pr || !listed(pr)) return json(res, 404, { error: "not found" });
          const d0 = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10);
          const got = new Map((q("SELECT substr(ts,1,10) d, COUNT(DISTINCT visitor) n FROM page_views WHERE handle=? AND ts >= ? GROUP BY d").all(pr.handle, d0) as any[]).map(r => [r.d, r.n as number]));
          const days: [string, number][] = []; for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); days.push([d, got.get(d) || 0]); }
          out = { days }; VISITS.set(m[1], { at: Date.now(), v: out });
        } else if (!out) {   // the world: each listed member's visitors over the last 3 days (one per visitor per day)
          const d3 = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10), mm: Record<string, number> = {};
          for (const r of q("SELECT handle, COUNT(DISTINCT visitor || substr(ts,1,10)) n FROM page_views WHERE ts >= ? AND handle IS NOT NULL GROUP BY handle").all(d3) as any[]) {
            const pr = byHandle(r.handle); if (pr && listed(pr) && r.n > 0) mm["@" + r.handle] = r.n; }
          out = { m: mm }; VISITS.set("*", { at: Date.now(), v: out });
        }
        res.writeHead(200, { "content-type": "application/json", "cache-control": "public, max-age=300", "access-control-allow-origin": "*" }); return res.end(JSON.stringify(out));
      }
      // visitor helicopters, live: POST /v1/viewing/<handle> = this browser is on the profile (heartbeat) -> the OTHER
      // people viewing it now, as opaque per-handle ids; GET /v1/viewing = per listed member, how many are viewing now
      m = p.match(/^\/v1\/viewing(?:\/([a-z0-9-]+))?$/);
      if (m && (req.method === "GET" || (req.method === "POST" && m[1]))) {
        res.setHeader("cache-control", "no-store");
        if (!m[1]) { const mm: Record<string, number> = {};
          for (const h of [...VIEWING.keys()]) { const n = viewersOf(h).length; if (!n) continue; const pr = byHandle(h); if (pr && listed(pr)) mm["@" + h] = n; if (Object.keys(mm).length >= 400) break; }
          return json(res, 200, { m: mm }); }
        const pr = byHandle(m[1]); if (!pr || !listed(pr)) return json(res, 404, { error: "not found" });
        let me = "";
        const ua = String(req.headers["user-agent"] || "");
        if (req.method === "POST" && ua && !BOT_UA.test(ua) && !ownerBar(req, pr.handle, "city.html")) {
          me = crypto.createHash("sha256").update(VIEW_SALT + new Date().toISOString().slice(0, 10) + ipOf(req) + ua).digest("hex").slice(0, 16);
          seeViewer(pr.handle, me); }
        const ids = viewersOf(pr.handle).filter(v => v !== me).map(v => crypto.createHash("sha256").update(v + ":" + pr.handle).digest("hex").slice(0, 10)).sort();
        return json(res, 200, { n: ids.length, ids: ids.slice(0, 12) });
      }
      m = p.match(/^\/v1\/live\/([a-z0-9-]+)$/);
      if (req.method === "GET" && m) {
        const pr = byHandle(m[1]); if (!pr || modOf(pr.handle, pr.id)) return json(res, 404, { error: "not found" });
        if (liveTokenOk(m[1], url.searchParams.get("t") || "")) {   // the owner's own public city page: full numbers, never cached; a bad token falls through to public levels
          res.writeHead(200, { "content-type": "application/json", "cache-control": "private, no-store", "access-control-allow-origin": "*" });
          return res.end(JSON.stringify(liveStats(pr.id, true, url.searchParams.get("since")) || { at: now(), private: true, districts: {}, events: [] }));
        }
        return json(res, 200, scrubPrivateLive(liveStats(pr.id, false, url.searchParams.get("since")), PM.modeFor(pr)) || { at: now(), districts: {} });
      }
      // the pixel: GET /v1/t/KEY.gif?k=view|signup|buy (also POST, for sendBeacon)
      m = p.match(/^\/v1\/t\/([a-z0-9]{12,32})(?:\.gif)?$/);
      if ((req.method === "GET" || req.method === "POST") && m) {
        const ua = String(req.headers["user-agent"] || ""), kind = ["signup", "buy"].includes(url.searchParams.get("k") || "") ? url.searchParams.get("k")! : "view";
        if (ua && !BOT_UA.test(ua) && q("SELECT 1 FROM traffic_sites WHERE key=?").get(m[1])) {
          const day = new Date().toISOString().slice(0, 10);
          try { record(m[1], kind, crypto.createHash("sha256").update(VIEW_SALT + day + ipOf(req) + ua).digest("hex").slice(0, 16), now(), siteToken(String(req.headers.origin || req.headers.referer || ""))); } catch { /* never break the site */ }
        }
        res.writeHead(200, { "content-type": "image/gif", "cache-control": "no-store", "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin" });
        return res.end(PIXEL);
      }
      // agents report what they're doing: POST /v1/agents/KEY  { agents: [{ id, label, machine, repo, state, task, did, tokens }] }
      m = p.match(/^\/v1\/agents\/([0-9a-f]{18})$/);
      if (req.method === "POST" && m) {
        const ak = q("SELECT owner, secret FROM agent_keys WHERE key=?").get(m[1]) as any;
        const given = Buffer.from(String(req.headers.authorization || "").replace(/^Bearer /, "")), want = Buffer.from(String(ak?.secret || "x"));
        if (!ak || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return json(res, 401, { error: "bad agent key or secret" });
        const { agents } = await readBody(req) as { agents?: any[] };
        if (!Array.isArray(agents) || agents.length > 50) return json(res, 400, { error: "send up to 50 agents" });
        const STATES = ["working", "thinking", "waiting", "idle", "done"], cut = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n);
        let n = 0; const rmap = agentRepoMap(ak.owner);
        for (const a of agents) {
          const id = cut(a?.id, 40); if (!/^[\w.:-]{4,40}$/.test(id)) continue;
          if (a.state === "gone") { q("DELETE FROM agents WHERE owner=? AND id=?").run(ak.owner, id); continue; }
          // details (label, machine, repo, task, last step) are sealed at rest; only the repo's hash stays readable, to place the drone
          const detail = seal(JSON.stringify({ label: cut(a.label, 60), machine: cut(a.machine, 40), repo: cut(a.repo, 80), task: cut(a.task, 90), did: cut(a.did, 90) }));
          // the district is resolved here, once, so both feeds can place the drone without ever holding the repo's name
          const repo = cut(a.repo, 80).trim();
          q("INSERT OR REPLACE INTO agents (owner, id, label, machine, repo, state, task, did, tokens, ts, d) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(ak.owner, id, "", "", repo ? repoHash(repo) : "", STATES.includes(a.state) ? a.state : "working",
            detail, "", Math.max(0, Math.min(1e12, Number(a.tokens) || 0)), now(), resolveDistrict(ak.owner, repo, rmap)); n++;
        }
        q("DELETE FROM agents WHERE ts < ?").run(new Date(Date.now() - DAY).toISOString());
        return json(res, 200, { ok: true, recorded: n });
      }
      // server-side events from the owner's own feed: POST /v1/t/KEY/events  { events: [{ k, ts, v }] }  with the site secret
      m = p.match(/^\/v1\/t\/([a-z0-9]{12,32})\/events$/);
      if (req.method === "POST" && m) {
        const site = q("SELECT secret FROM traffic_sites WHERE key=?").get(m[1]) as any;
        const given = Buffer.from(String(req.headers.authorization || "").replace(/^Bearer /, "")), want = Buffer.from(String(site?.secret || "x"));
        if (!site || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return json(res, 401, { error: "bad site key or secret" });
        const { events } = await readBody(req) as { events?: { k?: string; ts?: string; v?: string; h?: string }[] };
        if (!Array.isArray(events) || events.length > 1000) return json(res, 400, { error: "send up to 1000 events" });
        const lo = Date.now() - DAY, hi = Date.now() + 60_000, day = new Date().toISOString().slice(0, 10); let n = 0;
        for (const e of events) {
          const t = Date.parse(String(e.ts || "")); if (!(t > lo && t < hi)) continue;
          const kind = ["view", "signup", "buy"].includes(String(e.k)) ? String(e.k) : "view";
          const h = typeof e.h === "string" && /^[a-z0-9.-]{1,253}$/i.test(e.h) ? siteToken("https://" + e.h) : "";   // which site, when the feed says
          if (record(m[1], kind, crypto.createHash("sha256").update(VIEW_SALT + day + String(e.v || "")).digest("hex").slice(0, 16), new Date(t).toISOString(), h)) n++;
        }
        return json(res, 200, { ok: true, recorded: n });
      }

      // open friend requests, both ways: the source of truth for the plugin's "Friend requests" list (a request
      // never depends on the client having kept it); one row per person, newest request wins
      m = p.match(/^\/v1\/requests\/(cal:[1-9A-HJ-NP-Za-km-z]+)$/);
      if (req.method === "GET" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        return json(res, 200, openRequests(m[1]));
      }

      m = p.match(/^\/v1\/inbox\/(cal:[1-9A-HJ-NP-Za-km-z]+)$/);
      if (req.method === "GET" && m) {
        if (authed(req) !== m[1]) return json(res, 401, { error: "sign in as this profile" });
        const since = url.searchParams.get("since") || "1970-01-01";
        const rows = q("SELECT json FROM envelopes WHERE recipient=? AND ts > ? ORDER BY ts LIMIT 500").all(m[1], since) as any[];
        return json(res, 200, { envelopes: rows.map(r => JSON.parse(r.json)) });
      }

      if (req.method === "GET" && p === "/v1/profiles") {
        const term = "%" + (url.searchParams.get("q") || "").toLowerCase() + "%";
        const rows = q(`SELECT id, handle, name, headline, box_key FROM profiles WHERE handle IS NOT NULL AND
          (lower(name) LIKE ? OR lower(handle) LIKE ? OR lower(headline) LIKE ? OR lower(manifest) LIKE ?) ORDER BY updated DESC LIMIT 50`).all(term, term, term, term);
        return json(res, 200, { profiles: (rows as any[]).filter(r => !modOf(r.handle, r.id)) });
      }
      if (req.method === "GET" && p === "/v1/directory") {
        const term = (url.searchParams.get("q") || "").toLowerCase().trim(), tag = (url.searchParams.get("tag") || "").toLowerCase().trim(), sort = url.searchParams.get("sort") || ((term || tag) ? "relevance" : "active");
        const FLT = fleetPublic(), OLV = new Map(FLT.map(f => [f.handle, f.founding ? 2 : 1]));   // the Orpheus badge and row (FLEET.md 2 + 3); never a sort key
        const rows = (q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]).filter(listed).map(pr => {
          const b = body(pr), avatar = b.photos?.avatar ? `/@${pr.handle}/${String(b.photos.avatar).replace(/^\.?\//, "")}` : null;
          const tags = B.tagsOf(pr), rel = term || tag ? B.relevance(pr, tag, term) : 0;
          return { handle: pr.handle, name: pr.name, headline: pr.headline, avatar, topics: (b.topics || []).slice(0, 3).map((t: any) => t[0]),
            tags: tags.slice(0, 8).map(t => ({ t: t.t, kind: t.kind })), rel,
            week: weekScore(pr.manifest), gravity: gravityOf(pr.id), invited: invitedCount(pr.id), created: pr.created, updated: pr.updated, city: fs.existsSync(path.join(opts.dataDir, "profiles", pr.handle, "city.html")),
            ...(OLV.has(pr.handle) ? { orph: OLV.get(pr.handle) } : {}) };
        }).filter(r => (!term && !tag) || r.rel >= 0);
        rows.sort(sort === "new" ? (a, b) => String(b.created).localeCompare(String(a.created)) : sort === "relevance" ? (a, b) => b.rel - a.rel || b.week - a.week : (a, b) => b.week - a.week || b.gravity - a.gravity);
        const me = memberOf(req);
        return json(res, 200, { total: rows.length, profiles: rows.slice(0, 120).map(({ rel, ...r }) => r),
          fleet: FLT.slice(0, 24).map(f => ({ handle: f.handle, founding: f.founding, avatar: f.avatar, name: f.name })), fleetTotal: FLT.length, me: me ? profile(me)?.handle || null : null });
      }
      m = p.match(/^\/v1\/profiles\/(cal:[1-9A-HJ-NP-Za-km-z]+|[a-z0-9-]+)$/);
      if (req.method === "GET" && m) {
        const pr = m[1].startsWith("cal:") ? profile(m[1]) : byHandle(m[1]);
        if (!pr || modOf(pr.handle, pr.id)) return json(res, 404, { error: "not found" });
        return json(res, 200, { id: pr.id, handle: pr.handle, name: pr.name, headline: pr.headline, boxKey: pr.box_key, manifest: JSON.parse(pr.manifest) });
      }

      m = p.match(/^\/v1\/suggest\/(cal:[1-9A-HJ-NP-Za-km-z]+|[a-z0-9-]+)$/);
      if (req.method === "GET" && m) {
        const pr = m[1].startsWith("cal:") ? profile(m[1]) : byHandle(m[1]);
        if (!pr) return json(res, 404, { error: "not found" });
        return json(res, 200, { suggestions: suggestFor(pr.id, Math.max(1, Math.min(12, Number(url.searchParams.get("n")) || 3))).map(({ score, ...r }) => r) });
      }
      if (req.method === "GET" && p === "/v1/leaderboard") {
        const of = url.searchParams.get("scope") === "friends" ? url.searchParams.get("of") : null;
        return json(res, 200, { scope: of ? "friends" : "global", rows: leaderboard(of) });
      }
      if (req.method === "GET" && p === "/v1/asks") {
        settleExpiredAsks();
        const tag = url.searchParams.get("tag");
        const rows = (q("SELECT a.*, p.handle, p.name FROM asks a LEFT JOIN profiles p ON p.id=a.author WHERE a.status='open' AND a.visibility='public' ORDER BY a.ts DESC LIMIT 100").all() as any[])
          .map(a => ({ ...a, tags: JSON.parse(a.tags) })).filter(a => !tag || a.tags.includes(tag));
        return json(res, 200, { asks: rows });
      }
      if (req.method === "GET" && p === "/v1/offers") {
        const rows = (q("SELECT o.*, p.handle, p.name FROM offers o LEFT JOIN profiles p ON p.id=o.author ORDER BY o.ts DESC LIMIT 100").all() as any[]).map(o => ({ ...o, tags: JSON.parse(o.tags) }));
        return json(res, 200, { offers: rows });
      }
      m = p.match(/^\/v1\/gravity\/(cal:[1-9A-HJ-NP-Za-km-z]+)$/);
      if (req.method === "GET" && m) {
        const recent = q("SELECT g.sender, g.ts, g.reason, p.handle, p.name FROM gravity g LEFT JOIN profiles p ON p.id=g.sender WHERE g.recipient=? ORDER BY g.ts DESC LIMIT 20").all(m[1]);
        return json(res, 200, { id: m[1], gravity: gravityOf(m[1]), recent });
      }
      m = p.match(/^\/v1\/credits\/(cal:[1-9A-HJ-NP-Za-km-z]+)$/);
      if (req.method === "GET" && m) {
        settleExpiredAsks();
        return json(res, 200, { id: m[1], balance: balance(m[1]), ledger: q("SELECT * FROM ledger WHERE who=? ORDER BY ts DESC LIMIT 50").all(m[1]) });
      }
      m = p.match(/^\/v1\/friends\/(cal:[1-9A-HJ-NP-Za-km-z]+)$/);
      if (req.method === "GET" && m) {
        const rows = q("SELECT f.b AS id, p.handle, p.name, p.box_key, COALESCE(f.kind,'request') AS kind, f.why FROM friends f LEFT JOIN profiles p ON p.id=f.b WHERE f.a=?").all(m[1]);
        return json(res, 200, { friends: rows });
      }
      if ((req.method === "GET" || req.method === "HEAD") && !p.startsWith("/v1/") && /text\/html|\*\/\*/.test(String(req.headers.accept || "")) && !/\.(js|css|png|jpe?g|gif|svg|webp|ico|json|xml|txt|zip|woff2?)$/i.test(p)) {
        res.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" }); return res.end(notFoundPage());
      }
      json(res, 404, { error: "not found" });
    } catch (err: any) {
      json(res, err?.message === "too large" ? 413 : 400, { error: String(err?.message || err) });
    }
  });
  FSUG = fsModule({ q: q as any, order: () => worldNow().members.map(m => m.handle), byHandle: (h: string) => { const pr = byHandle(h); return pr && listed(pr) && !modOf(pr.handle, pr.id) ? pr : null; },
    stateOf: (me: string, to: string) => friendState(me, to).state, week: (h: string) => { try { const pr = byHandle(h); return pr ? towersOf(pr).reduce((a, t) => a + (t.week || 0), 0) : 0; } catch { return 0; } },
    avatar: (id: string) => avatarOf(id), skip: (id: string) => !!TEAM && TEAM.isTeam(id),
    add: (me: string, to: string) => { const r = friendAct(me, byHandle(to)); return r.status === 200 && r.body?.ok ? String(r.body.state || "requested") : null; }, count: upCount });
  // first-hello and kudos-received mails (engine actions fe-cal-first-hello-mail, ret-caldera-kudos-received-mail, 12-07)
  const LIFE = lifeModule({ q: q as any, order: () => worldNow().members.map(m => m.handle), byHandle: (h: string) => { const pr = byHandle(h); return pr && listed(pr) && !modOf(pr.handle, pr.id) ? pr : null; },
    profile, tags: (pr: any) => { try { return interests(pr).topics; } catch { return new Set<string>(); } },
    skip: (id: string) => (!!TEAM && TEAM.isTeam(id)) || (!!opts.founder && byHandle(opts.founder.toLowerCase())?.id === id),
    sendHello: (o, a) => mail.sendHello(o, a), sendKudos: (o, a) => mail.sendKudos(o, a), held: (o: string) => mail.marketedToday(o), count: upCount });
  if (opts.email?.send || opts.email?.resendKey) {
    const hi = () => { if (HELD("first-hello-mail")) return; LIFE.helloSweep().then(n => { if (n) console.log(`[hellomail] sent ${n}`); }).catch((e: any) => console.error("[hellomail]", e?.message)); };
    const kd = () => { if (HELD("kudos-received-mail")) return; LIFE.kudosSweep().then(n => { if (n) console.log(`[kudosmail] sent ${n}`); }).catch((e: any) => console.error("[kudosmail]", e?.message)); };
    const t0 = setTimeout(() => { hi(); kd(); }, 180_000), t1 = setInterval(hi, 6 * 3600_000), t2 = setInterval(kd, 30 * 60_000);
    for (const t of [t0, t1, t2]) (t as any).unref?.();
  }
  // Obsidian reconnect mail (ret-caldera-obsidian-reconnect-mail, 12-07): one mail per member whose vault went quiet 7+ days
  OBS = obsModule({ q: q as any, founderId: () => opts.founder ? byHandle(opts.founder.toLowerCase())?.id || null : null,
    send: (owner, handle, days) => mail.sendObsReconnect(owner, handle, days), held: (o: string) => mail.marketedToday(o), count: upCount });
  if (opts.email?.send || opts.email?.resendKey) {
    const go = () => { if (HELD("obsidian-reconnect-mail")) return; OBS!.sweep().then(n => { if (n) console.log(`[obsreconnect] sent ${n}`); }).catch((e: any) => console.error("[obsreconnect]", e?.message)); };
    const t0 = setTimeout(go, 120_000), t = setInterval(go, 6 * 3600_000); (t0 as any).unref?.(); (t as any).unref?.();
  }
  // team hello message (ret-caldera-team-hello-dm, Mike yes 12-06): from the "Caldera team" account, never the founder's; no email
  TEAM = teamModule({ q: q as any, hub: PUB(), order: () => worldNow().members.map(m => m.handle), profile,
    send: (f, t, text) => MSG ? MSG.system(f, t, text) : false, count: upCount, founderId: () => opts.founder ? byHandle(opts.founder.toLowerCase())?.id || null : null,
    newTeam: () => { const id = C.newIdentity();
      return { id: id.id, boxPublic: id.boxPublic, sealedKey: seal(JSON.stringify(id)),
        manifest: JSON.stringify(C.sign(id, "profile.manifest", { name: TEAM_NAME, handle: TEAM_HANDLE, boxKey: id.boxPublic, headline: "Notes from the people who run Caldera", listed: false })) }; },
    active: () => {   // members active this week: a post, an agent post, a meetup, or public commits (their city data)
      const m = new Map<string, Activity>(), wk = new Date(Date.now() - 7 * DAY).toISOString(), put = (id: string, a: Omit<Activity, "handle">) => { const pr = profile(id); if (pr?.handle && listed(pr) && !m.has(pr.handle)) m.set(pr.handle, { handle: pr.handle, ...a }); };
      for (const r of q("SELECT author, detail, fields FROM posts WHERE status='open' AND ts > ? ORDER BY ts DESC").all(wk) as any[]) { let t = String(r.detail || ""); if (!t) try { const f = JSON.parse(r.fields || "{}"); t = String(f.title || f.what || f.name || ""); } catch { /* bad row */ } if (t) put(r.author, { kind: "post", text: t }); }
      for (const r of q("SELECT owner, body FROM agent_posts WHERE status='ok' AND ts > ? ORDER BY ts DESC").all(wk) as any[]) if (r.body) put(r.owner, { kind: "agent", text: String(r.body) });
      try { for (const r of q("SELECT owner, text FROM meetups WHERE closed IS NULL AND ts > ? ORDER BY ts DESC").all(Date.now() - 7 * DAY) as any[]) if (r.text) put(r.owner, { kind: "meetup", text: String(r.text) }); } catch { /* no meetups table yet */ }
      for (const h of worldNow().members.map(x => x.handle)) { if (m.has(h)) continue; const pr = byHandle(h); if (!pr) continue;
        const tw = towersOf(pr).filter(t => t.week > 0).sort((a, b) => b.week - a.week); const n = tw.reduce((a, t) => a + t.week, 0);
        if (n > 0) put(pr.id, { kind: "commits", commits: n, repo: tw[0]!.repo }); }
      return m; } });
  { const go = () => { try { const n = TEAM!.run(); console.log(`[team] hello messages sent ${n}`); } catch (e: any) { console.error("[team]", e?.message); } };
    const t = setInterval(go, 3600_000), t0 = setTimeout(go, 60_000); (t as any).unref?.(); (t0 as any).unref?.(); }

  // ---------------------------------------------------------------- private owner address
  // Listens on 127.0.0.1 only; meant to sit behind `tailscale serve`, which sets Tailscale-User-Login for the
  // connecting tailnet user (clients can't reach this port directly, so they can't forge the header).
  const privateServer = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    guardLinks(req, res, [], () => {   // the same header as the public site, on the private (Tailscale) address: the owner, Private selected
      const u = new URL(req.url || "/", "http://private"), mine0 = owners[String(req.headers["tailscale-user-login"] || "").toLowerCase()];
      const pr = mine0 ? byHandle(mine0) : null, viewer = headerViewer(pr?.id || null);
      const mm = u.pathname.match(/^\/@([a-z0-9-]+)(\/.*)?$/), sub = mm && mm[2] && mm[2] !== "/" ? mm[2].slice(1).replace(/^index\.html$/, "") : "";
      const own = pr ? { view: (u.searchParams.get("view") === "public" ? "public" : "private") as "public" | "private", publicHref: `${PUB()}/@${pr.handle}/${sub}`, privateHref: `${(privateFor(pr.handle) || "").replace(/\/$/, "")}/${sub}`.replace(/\/\/$/, "/") } : null;
      return { header: appHeader({ hub: PUB(), current: "profile", viewer, own }), signedIn: true };
    });
    res.setHeader("cache-control", "no-store"); res.setHeader("x-robots-tag", "noindex, nofollow");
    try {
      const url = new URL(req.url || "/", "http://private");
      const login = String(req.headers["tailscale-user-login"] || "").toLowerCase();
      const mine = owners[login];
      if (!mine) { res.writeHead(403, { "content-type": "text/plain" }); return res.end("Private Caldera address: only the profile owner's Tailscale account can open it."); }
      if (url.pathname.startsWith("/setup/github") && await GH.privateRoute(req, res, url)) return;
      if (/^\/watch(\/(@[a-z0-9-]+\/?)?)?$/.test(url.pathname)) {   // the private city, popped out (see watchPage)
        const prw = byHandle(mine);
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": WATCH_CSP });
        return res.end(watchPage(prw?.name || "@" + mine, `/@${mine}/city.html${url.search}#mini`));
      }
      const m = url.pathname.match(/^\/@([a-z0-9-]+)(\/.*)?$/);
      if (!m) { res.writeHead(302, { location: `/@${mine}/` }); return res.end(); }
      if (m[1] !== mine) { res.writeHead(403, { "content-type": "text/plain" }); return res.end("This private address only shows your own profile."); }
      if (!m[2]) { res.writeHead(301, { location: `/@${mine}/${url.search}` }); return res.end(); }
      if (m[2] === "/build.json") {   // open private city pages poll this to reload when a newer build or private push exists
        const t = url.searchParams.get("t") || "", pr0 = byHandle(mine);
        if (!pr0 || !liveTokenOk(mine, t)) { res.writeHead(403, { "content-type": "application/json" }); return res.end("{}"); }
        const r0 = url.searchParams.get("view") === "public" ? null : q("SELECT built FROM owner_private WHERE owner=?").get(pr0.id) as any;
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); return res.end(JSON.stringify({ build: buildOf(mine, r0?.built) }));
      }
      if (m[2] === "/sf") return sfRedirect(res, url);   // the Storefronts switch (see sfRedirect)
      if (m[2] === "/live.json") {   // the private city polls this; the token in the page stops other sites reading it through your browser
        const t = url.searchParams.get("t") || "", pr0 = byHandle(mine);
        if (!pr0 || !liveTokenOk(mine, t)) { res.writeHead(403, { "content-type": "application/json" }); return res.end("{}"); }
        res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
        const pubView = url.searchParams.get("view") === "public", ls = liveStats(pr0.id, !pubView, url.searchParams.get("since"));
        return res.end(JSON.stringify((pubView ? scrubPrivateLive(ls, PM.modeFor(pr0)) : ls) || { at: now(), districts: {} }));
      }
      const dir = path.join(opts.dataDir, "profiles", mine);
      let rel = m[2].slice(1) || "index.html"; if (rel.endsWith("/")) rel += "index.html";
      if (!C.gardenEnabled() && gardenPath(rel)) { res.writeHead(404); return res.end("not found"); }
      const file = path.join(dir, path.normalize(rel));
      const pr = byHandle(mine), row = pr ? q("SELECT blob, built FROM owner_private WHERE owner=?").get(pr.id) as any : null;
      const pub = url.searchParams.get("view") === "public";
      let priv: { layer: string; pages: Record<string, string> } = { layer: "", pages: {} };
      if (row) { try { const s = unseal(row.blob); priv = s.startsWith('{"layer"') ? JSON.parse(s) : { layer: s, pages: {} }; } catch { priv = { layer: "<p>Couldn't read the private layer. Push again from Obsidian.</p>", pages: {} }; } }
      const own = !pub && priv.pages[rel];
      if (!own && (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory())) { res.writeHead(404); return res.end("not found"); }
      res.removeHeader("x-frame-options");
      const headers = { "content-type": own ? "text/html; charset=utf-8" : MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "content-security-policy": PROFILE_CSP };
      if (!own && path.extname(file).toLowerCase() !== ".html") { res.writeHead(200, headers); return fs.createReadStream(file).pipe(res); }
      let html = own || liveBlocks(mine, rel, fs.readFileSync(file, "utf8"));
      if (rel === "city.html") html = sfInject(upgradeCityScript(html), req);
      if (pub && !own && pr) html = privatePage(pr, rel, html);   // "Public view" shows exactly what visitors get
      const ago = (iso: string) => { const mn = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return mn < 60 ? `${mn} min ago` : mn < 2880 ? `${Math.floor(mn / 60)} h ago` : `${Math.floor(mn / 1440)} days ago`; };
      // the same bar as the public page signed in as owner: [Public view | Private view] in the same place, account menu on the right
      const nav = pr ? navFor(pr, "private", rel) : null;
      if (nav) nav.note = row ? `Private sections pushed from Obsidian ${ago(row.built)}. Only your Tailscale account can open this address.` : "No private sections yet: turn on the private address in Caldera settings in Obsidian.";
      const bar = nav ? calderaBar(opts.publicUrl || "https://caldera.social", mine, nav, undefined, bellFor(byHandle(mine)?.id)) : "";
      if (rel === "index.html" && !pub && row) html = html.replace("<!--caldera:owner-->", priv.layer);
      if (rel === "city.html" && pr && (sitesOf(pr.id).length || q("SELECT 1 FROM agent_keys WHERE owner=?").get(pr.id))) html = injectLive(html, { url: `live.json?t=${liveToken(mine)}${pub ? "&view=public" : ""}`, mode: pub ? "public" : "private" });
      if (rel === "city.html") html = withMapPanel(injectBuildWatch(html, `build.json?t=${liveToken(mine)}${pub ? "&view=public" : ""}`, buildOf(mine, pub ? null : row?.built)), mine);
      if (rel === "city.html" && pr) { html = cityExtras(html, pub ? null : pr.id); (headers as any)["content-security-policy"] = cityCsp(originOf(opts.privateUrl), originOf(opts.publicUrl)); }
      html = /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, b => b + bar) : bar + html;
      res.writeHead(200, headers); return res.end(html);
    } catch (err: any) { res.writeHead(500, { "content-type": "text/plain" }); res.end("error"); }
  });

  // members who joined before the private-repos setting existed keep padlocked buildings until they choose; each one with
  // private work on their public city is asked once (a personal alert pointing at Settings > Privacy)
  /** One tap from an alert: show my private repos by name. The link carries a signed, member-only token (30 days). */
  const namedLink = (owner: string) => `${PUB()}/v1/private-mode/named?t=${encodeURIComponent(actToken(owner, "pm-named", 30 * DAY))}`;
  function namedOneTap(t: string): { ok: boolean; handle?: string; hosted?: boolean } {
    const a = readAct(t); if (!a || a.h !== "pm-named") return { ok: false };
    const pr = profile(a.v); if (!pr?.handle || modOf(pr.handle, pr.id)) return { ok: false };
    PM.set(pr.id, "named"); worldCache = null;
    const acct = q("SELECT * FROM gh_accounts WHERE profile_id=? AND claimed IS NULL").get(pr.id) as any;
    if (acct) void GH.build(acct).catch((e: any) => console.error("named rebuild", pr.handle, e?.message));   // GitHub pages rebuild now; Obsidian picks it up on its next check
    try { alerts.markRead(pr.id, (q("SELECT id FROM alerts WHERE target=? AND dkey='private-named-offer'").all(pr.id) as any[]).map(r => r.id)); } catch { /* fine */ }
    return { ok: true, handle: pr.handle, hosted: !!acct };
  }
  /** Members with padlocked private repos who haven't chosen names yet: one alert offering it in one tap (once each). */
  function offerNamed() {
    let n = 0;
    for (const pr of q("SELECT * FROM profiles WHERE handle IS NOT NULL").all() as any[]) {
      if (modOf(pr.handle, pr.id) || PM.modeFor(pr) === "named") continue;
      if (String(pr.created || "") >= PM.namedSince()) continue;   // the offer is for members from before 2026-10-20; newer members choose in Settings
      if (q("SELECT 1 FROM alerts WHERE target=? AND dkey='private-named-offer'").get(pr.id)) continue;
      const c = publicCityOf(pr.handle); if (!c || !c.districts.some((d: any) => (d.repos || []).some((r: any) => r.locked))) continue;
      alerts.post({ title: "Show your private repos by name?", target: pr.id, key: "private-named-offer", by: "privacy", ctaLabel: "Show them by name", ctaUrl: namedLink(pr.id),
        body: "Your city shows private repos as grey padlocked buildings. With names on, it looks like your private view: each repo's name, language colour and activity, in its real project. Nobody can open the code, links or descriptions.\n\nOne tap turns it on. You can switch back or keep chosen repos padlocked any time in Settings > Private repos." });
      n++;
    }
    return n;
  }
  function promptPrivateChoice() {
    for (const pr of q("SELECT * FROM profiles WHERE handle IS NOT NULL AND created < ?").all(PM.since) as any[]) {
      if (PM.chosen(pr) || modOf(pr.handle, pr.id)) continue;
      const c = publicCityOf(pr.handle); if (!c || !c.districts.some((d: any) => (d.repos || []).some((r: any) => r.locked))) continue;
      if (!PM.promptOnce(pr.id)) continue;
      try { alerts.post({ title: "Choose how your private repos show", target: pr.id, key: "private-repos-choice", by: "privacy", ctaLabel: "Open Privacy settings", ctaUrl: "/settings#private-repos",
        body: "Your public city shows private repos as padlocked buildings. Names stay hidden, but visitors can still tell roughly how big and how busy that work is, and which project it sits beside.\n\nYou can keep that, make private work **anonymous** (one separate padlocked district, no sizes or activity), or **hide** it completely. Your private view always shows everything." }); } catch { /* best effort */ }
    }
  }
  setTimeout(() => { try { promptPrivateChoice(); } catch (e: any) { console.error("private repos prompt", e?.message); } }, 15_000).unref?.();
  setTimeout(() => { try { const n = offerNamed(); if (n) console.log("offered named private repos to", n); } catch (e: any) { console.error("named offer", e?.message); } }, 20_000).unref?.();

  // ---- reconnect email (Mike 2026-10-29: members whose GitHub sign-in died stop getting a city that updates). One email per
  // member, ever, to members flagged by github.ts (gh_accounts.reconnect) with a confirmed or GitHub-verified address.
  // OFF unless CALDERA_RECONNECT_MAIL=1 (or opts.email.reconnect in tests): member emails need Mike's OK first.
  async function reconnectSweep(max = 20): Promise<number> {
    const rows = q(`SELECT g.gh_id, g.profile_id, p.handle FROM gh_accounts g JOIN profiles p ON p.id=g.profile_id
      WHERE g.reconnect IS NOT NULL AND g.reconnect_mailed IS NULL AND g.claimed IS NULL AND p.handle IS NOT NULL LIMIT ?`).all(max) as any[];
    let n = 0;
    for (const r of rows) {
      if (modOf(r.handle, r.profile_id) || paperMail(r.profile_id)) continue;   // one morning mail: asked again next hour
      q("UPDATE gh_accounts SET reconnect_mailed=? WHERE gh_id=?").run(new Date().toISOString(), r.gh_id);   // before sending: never twice
      try { if (await mail.sendReconnect(r.profile_id, r.handle)) n++; } catch (e: any) { console.error("reconnect mail", r.handle, e?.message); }
    }
    return n;
  }
  const reconnectOn = opts.email?.reconnect ?? process.env.CALDERA_RECONNECT_MAIL === "1";
  if (reconnectOn && opts.email?.resendKey) { const t = setInterval(() => { reconnectSweep().then(n => { if (n) console.log("reconnect mail sent", n); }).catch(e => console.error("reconnect mail", e?.message)); }, 3600_000); t.unref?.(); }
  /** counts only, for the operator: flagged accounts, and how many of them have an address the email could go to */
  const reconnectStats = () => { const rows = q("SELECT profile_id FROM gh_accounts WHERE reconnect IS NOT NULL AND reconnect_mailed IS NULL AND claimed IS NULL").all() as any[];
    return { flagged: rows.length, reachable: rows.filter(r => mail.reconnectTo(r.profile_id)).length }; };

  return { upgradesRun: upRun, teamRun: () => TEAM ? TEAM.run() : 0, teamId: () => TEAM ? TEAM.id() : "", orpheus: ORPH, connectReport: (from?: string, weeks?: number) => EMP!.connectReport(from, weeks), stuckClaim: (o: any) => EMP.stuckClaim(o), emailPagesDaily: () => EMP.daily(), reconnect: { sweep: (max?: number) => reconnectOn ? reconnectSweep(max) : Promise.resolve(0), stats: reconnectStats, compose: mail.reconnectCompose }, ext, server, privateServer, db, admin, mail, featureMail: FEATURE, notif: () => NOTIF, feed: FEED!, messages: MSG!, guide: GUIDE, offerNamed: () => offerNamed(), digestFor, networkFor, feedReady, headerItems, privateModes: PM, promptPrivateChoice, act: { token: (v: string, h: string, ttl?: number) => actToken(v, h, ttl), read: readAct },
    /** right after a start: read the members' cities, count the growth log and draw /world once, so the first visitor does not wait for
     *  it (2 to 4 s). In steps, with room for requests between them. A step that fails is left to the first request, as before. */
    warm: async () => { const t = Date.now(), steps: [string, () => unknown][] = [["cities", () => worldNow()], ["growth", () => GROWTH?.worldState("day")], ["battle", () => BATTLE?.state()], ["world", () => worldRender(false, null)], ["streets", () => { STREET.asset(); STREET.active(); }]], took: string[] = [];
      for (const [name, f] of steps) { const s = Date.now(); try { f(); took.push(`${name} ${Date.now() - s}`); } catch (e: any) { console.error("warm", name, e?.message); } await new Promise(r => setTimeout(r, 25)); }
      return `warm in ${Date.now() - t} ms (${took.join(", ")})`; },
    listen: (port = opts.port || 8787, host = process.env.CALDERA_HOST || "127.0.0.1") => new Promise<number>(r => server.listen(port, host, () => {
      // the live AGENT_BATTLES state, for admin agent-battles-stats (the admin tool runs without the hub's env file)
      try { q("INSERT INTO hub_meta VALUES ('agent_invites_flag', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify({ on: invitesLive(), ts: Date.now() })); } catch { /* best effort */ }
      try { q("INSERT INTO hub_meta VALUES ('agent_battles_flag', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify({ flag: process.env.AGENT_BATTLES === "1" ? "all" : "allowlist", ts: Date.now() })); } catch { /* best effort */ }
      r((server.address() as any).port); })),
    listenPrivate: (port = opts.privatePort || 0) => new Promise<number>(r => privateServer.listen(port, "127.0.0.1", () => r((privateServer.address() as any).port))) };
}


/** Owner alerts for sign-ups and deletions: the first `perDay` events each UTC day are sent one by one; after that they
 *  queue and flush() sends one digest ("37 new profiles in the last hour: @a, @b, ..."). */
export function makeAlertBatcher(send: (subject: string, text: string) => void, site: string, perDay = 10, now = () => Date.now()) {
  let day = "", sent = 0; let queue: { type: string; handle?: string; name?: string; kind?: string; total: number }[] = [];
  const kindLabel = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
  const who = (h?: string) => h ? `@${h}` : "(no handle)";
  return {
    event(ev: { type: "signup" | "delete"; handle?: string; name?: string; kind?: string; total: number }) {
      const d = new Date(now()).toISOString().slice(0, 10); if (d !== day) { day = d; sent = 0; }
      if (sent < perDay) {
        sent++;
        if (ev.type === "signup") send(`New Caldera profile${ev.kind ? ` (${kindLabel(ev.kind)})` : ""}: ${who(ev.handle)} (${ev.total} total)`, `New Caldera profile: ${who(ev.handle)}${ev.name ? ` (${ev.name})` : ""}${ev.kind ? `\nType: ${kindLabel(ev.kind)}` : ""}\nTotal profiles: ${ev.total}\n${site}/@${ev.handle || ""}/?src=email-signup-alert\n\nAll profiles: ${site}/people?src=email-signup-alert` + (sent === perDay ? `\n\nThat's ${perDay} today: further sign-ups today arrive as one email an hour.` : ""));
        else send(`Caldera profile deleted: ${who(ev.handle)} (${ev.total} total)`, `Caldera profile deleted: ${who(ev.handle)}. Total profiles: ${ev.total}\n\nAll profiles: ${site}/people?sort=new&src=email-signup-alert`);
        return;
      }
      queue.push(ev);
    },
    flush() {
      if (!queue.length) return;
      const q = queue; queue = [];
      const ups = q.filter(e => e.type === "signup"), dels = q.filter(e => e.type === "delete"), total = q[q.length - 1].total;
      const subject = `${ups.length} new Caldera profile${ups.length === 1 ? "" : "s"} in the last hour${dels.length ? `, ${dels.length} deleted` : ""} (${total} total)`;
      const text = [ups.length ? `New: ${ups.map(e => who(e.handle) + (e.name ? ` (${e.name})` : "") + (e.kind ? ` [${kindLabel(e.kind)}]` : "")).join(", ")}` : "", dels.length ? `Deleted: ${dels.map(e => who(e.handle)).join(", ")}` : "", `Total profiles: ${total}`, `${site}/people?sort=new&src=email-signup-alert`].filter(Boolean).join("\n\n");
      send(subject, text);
    },
    pending: () => queue.length,
  };
}

// CLI: node dist/server.js  (env: CALDERA_DATA, PORT, CALDERA_PUBLIC_URL)
if (import.meta.url === `file://${process.argv[1]}` && /server\.js$/.test(process.argv[1] || "")) {
  // Owner alerts on signups/deletions: Telegram and/or email (Resend). Both optional, fire-and-forget.
  const tg = process.env.CALDERA_TELEGRAM_TOKEN, chat = process.env.CALDERA_TELEGRAM_CHAT, site = process.env.CALDERA_PUBLIC_URL || "https://caldera.social";
  const resend = process.env.CALDERA_RESEND_KEY, mailTo = process.env.CALDERA_NOTIFY_EMAIL, mailFrom = process.env.CALDERA_NOTIFY_FROM || "Caldera <inbox@caldera.social>";
  const warn = (what: string) => (r: Response) => { if (!r.ok) console.error(what + " notify failed", r.status); };
  // CALDERA_NOTIFY_LOG (2026-10-28, Mike: no per-profile emails): append each owner alert as one JSON line to a shared
  // alerts log (the file it names, read by the morning brief) instead of emailing it.
  const alertLog = process.env.CALDERA_NOTIFY_LOG;
  const logAlert = (subject: string, level = "info") => {
    try { fs.appendFileSync(alertLog!, JSON.stringify({ ts: new Date().toISOString(), source: "caldera", level, text: subject.replace(/ \(\d+ total\)$/, ""), link: "" }) + "\n"); }
    catch (err) { console.error("alert log error", String(err)); }
  };
  const sendAlert = (subject: string, text: string) => {
    if (alertLog) return logAlert(subject);
    if (tg && chat) fetch(`https://api.telegram.org/bot${tg}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) })
      .then(warn("telegram")).catch(err => console.error("telegram notify error", String(err)));
    if (resend && mailTo) fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + resend, "content-type": "application/json" }, body: JSON.stringify({ from: mailFrom, to: [mailTo], subject, text }) })
      .then(warn("email")).catch(err => console.error("email notify error", String(err)));
  };
  // a launch can bring hundreds of sign-ups: the first 10 a day arrive one by one, the rest as one email an hour
  const alerts = makeAlertBatcher(sendAlert, site);
  const onEvent: HubOptions["onEvent"] = alertLog || (tg && chat) || (resend && mailTo) ? (ev) => alerts.event(ev) : undefined;
  if (onEvent) setInterval(() => alerts.flush(), 3600_000).unref?.();
  const hub = createHub({ garden: process.env.CALDERA_GARDEN === "1", dataDir: process.env.CALDERA_DATA || "./data", port: Number(process.env.PORT || 8787), publicUrl: process.env.CALDERA_PUBLIC_URL || "",
    siteDir: process.env.CALDERA_SITE || undefined, trustProxy: process.env.CALDERA_TRUST_PROXY === "1", onEvent, onAlarm: (text: string, urgent: boolean) => alertLog ? logAlert(text, urgent ? "urgent" : "watch") : sendAlert(text, text), founder: process.env.CALDERA_FOUNDER || undefined, repoJob: process.env.CALDERA_REPO_JOB !== "0", tagJob: process.env.CALDERA_TAG_JOB !== "0", landJob: process.env.CALDERA_LAND_JOB !== "0", orpheusJob: process.env.CALDERA_ORPHEUS_JOB !== "0", growthJob: process.env.CALDERA_GROWTH_JOB !== "0", llmKey: process.env.CALDERA_OPENROUTER_KEY || undefined,
    email: resend ? { resendKey: resend, schedule: true } : undefined,
    // CALDERA_TAILNET_OWNERS="you@example.com:handle,..."  (Tailscale login -> Caldera handle)
    privatePort: Number(process.env.CALDERA_PRIVATE_PORT) || undefined, privateUrl: process.env.CALDERA_PRIVATE_URL || undefined,
    tailnetOwners: Object.fromEntries((process.env.CALDERA_TAILNET_OWNERS || "").split(",").map(s => s.trim().split(":")).filter(x => x.length === 2 && x[0] && x[1]).map(([l, h]) => [l.toLowerCase(), h.toLowerCase()])) });
  console.log(`private extensions loaded: ${hub.ext.loaded.length ? hub.ext.loaded.join(", ") : "none (public fallbacks)"}`);
  hub.listen().then(p => { console.log(`Caldera Hub listening on :${p}`); return hub.warm(); }).then(m => console.log(m));
  if (process.env.CALDERA_PRIVATE_PORT) hub.listenPrivate().then(p => console.log(`Caldera private owner address on 127.0.0.1:${p}`));
}
export { guideSteps, welcomeText } from "./setupguide";
export { newsToday } from "./news";
export { ORPHEUS_HANDLE, parseFeed } from "./orpheustie";
export { closenessOrder, foldLive } from "./world";
// build.mjs reads these from the built file
export { WORLD_SCRIPTS, worldCss } from "./world";
