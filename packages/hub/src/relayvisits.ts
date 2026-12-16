/** Relay (relaysos.com) AI-visit count, cookieless (MB order 12-16, Mike yes 12-15).
 *  The inline tag pings our own /rv.gif only on a visit sent by an AI assistant; the visitor's browser never contacts Relay.
 *  The hub forwards s, r, h, p server-to-server: no client IP, no client User-Agent, no cookies, no Referer.
 *  scripts/build-seo.mjs writes the same tag into the static site pages (a test checks they match). */
import https from "node:https";

export const RV_PATH = "/rv.gif";
const PIXEL = "https://relaysos.com/pixel/3ea173d6e6b8dafcb789af2f6a8de31c/ai-visit.gif";

export const RV_TAG = `<script data-rv>
/* Relay visits tag, inlined (cookieless; fires only on visits sent by an AI assistant) */
(function(){
  if (window.__relayVisits || window.__relayShopify || (window.Relay && window.Relay.track)) return;
  window.__relayVisits = 1;
  try {
    var s = null; try { s = new URL(location.href).searchParams.get('utm_source'); } catch(e) {}
    var h = ''; try { h = document.referrer ? new URL(document.referrer).hostname : ''; } catch(e) {}
    var AI = /(^|\\.)(chatgpt\\.com|openai\\.com|perplexity\\.ai|copilot\\.microsoft\\.com|gemini\\.google\\.com|claude\\.ai|grok\\.com)$/i;
    if (!((s && /chatgpt|openai|perplexity|copilot|gemini|claude|grok/i.test(s)) || (!s && AI.test(h)))) return;
    var nav = null; try { nav = (performance.getEntriesByType('navigation')[0] || {}).type || null; } catch(e) {}
    if (nav === 'reload' || nav === 'back_forward') return;
    new Image().src = "/rv.gif" + '?s=' + encodeURIComponent((s || '').slice(0, 60)) + '&r=' + encodeURIComponent(h ? 'https://' + h.slice(0, 120) + '/' : '')
      + '&h=' + encodeURIComponent(location.hostname) + '&p=' + encodeURIComponent(location.pathname.slice(0, 160));
  } catch (e) {}
})();
</script>`;

/** Put the tag in a page's <head> once. */
export function withRvTag(html: string): string {
  return html.includes("__relayVisits") ? html : html.replace(/<\/head>/i, () => RV_TAG + "\n</head>");
}

/** The forward URL: only s, r, h, p, with the tag's length caps; r keeps only a https host. */
export function rvForwardUrl(q: URLSearchParams): string {
  const s = (q.get("s") || "").slice(0, 60);
  let r = ""; try { const u = q.get("r") || ""; if (u) { const host = new URL(u).hostname.slice(0, 120); if (host) r = `https://${host}/`; } } catch { /* drop */ }
  const h = (q.get("h") || "").slice(0, 120), p = (q.get("p") || "").slice(0, 160);
  return `${PIXEL}?s=${encodeURIComponent(s)}&r=${encodeURIComponent(r)}&h=${encodeURIComponent(h)}&p=${encodeURIComponent(p)}`;
}

/** Per-IP cap (30 a minute); the IP stays in memory here and is never sent on. */
export function rvLimiter(max = 30) {
  const seen = new Map<string, { m: number; n: number }>();
  return (ip: string): boolean => {
    const m = Math.floor(Date.now() / 60_000), b = seen.get(ip);
    if (seen.size > 5000) for (const [k, v] of seen) if (v.m !== m) seen.delete(k);
    if (!b || b.m !== m) { seen.set(ip, { m, n: 1 }); return true; }
    return ++b.n <= max;
  };
}

/** Fire and forget, 3 s timeout, one try, fixed UA, no other headers. */
export function rvForward(url: string, get: typeof https.get = https.get): void {
  try {
    const r = get(url, { headers: { "user-agent": "caldera-rv/1" }, timeout: 3000 }, res => res.resume());
    r.on("timeout", () => r.destroy()); r.on("error", () => { /* dropped */ });
  } catch { /* dropped */ }
}
