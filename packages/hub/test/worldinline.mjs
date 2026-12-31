// cal-product-world-weight-v1: /world's parts are cached files now. For tests that read the page as one document, put them
// back inline in the old order (city data, growth and battle states, then each script), so their checks read the same content.
// The hub sends the small form of its scripts and styles (build.mjs). The checks read source text, so each part that is exactly the small
// form of one of the hub's own parts goes back as that source; anything else stays as it was sent.
import { transformSync } from "esbuild";
import { WORLD_SCRIPTS, worldCss } from "../dist/server.js";
let table;
const small = (loader, s) => [transformSync(s, { loader, minify: true, target: loader === "js" ? "es2018" : undefined, legalComments: "none", charset: "utf8" }).code, s];
const source = t => {
  table ||= new Map([...WORLD_SCRIPTS.map(s => small("js", s)), ...[0, 1, 2, 3].map(i => small("css", worldCss({ growth: true, battle: true, embed: i > 1, fleet: i % 2 > 0 })))]);
  return table.get(t) ?? t;
};
const safe = v => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
export async function inlineWorld(base, html) {
  if (!/\/world\/d\/[0-9a-f]{16}\.json/.test(html)) return html;
  const get = async u => { const r = await fetch(base + u); if (!r.ok) throw new Error(u + " " + r.status); return r.text(); };
  const css = /<link rel="stylesheet" href="(\/assets\/w\/[0-9a-f]{16}\.css)">/.exec(html);
  if (css) html = html.replace(css[0], () => ""), html = html.replace(css[0], "");
  const cssText = css ? source(await get(css[1])) : "";
  const loader = /<script>\(function\(\)\{var S=(\[[^\]]*\]),done=0[,;][\s\S]*?get\("(\/world\/d\/[0-9a-f]{16}\.json)"\)[\s\S]*?<\/script>/.exec(html);
  if (!loader) return html;
  const d = JSON.parse(await get(loader[2])), js = await Promise.all(JSON.parse(loader[1]).map(get));
  const tail = `<script type="application/json" id="city-data">${safe(d.c)}</script>\n${d.g ? `<script>window.CALDERA_GROWTH=${safe(d.g)}</script>` : ""}${d.b ? `<script>window.CALDERA_BATTLE=${safe(d.b)}</script>` : ""}\n` + js.map(t => `<script>${source(t)}</script>`).join("");
  html = html.replace(loader[0], () => tail);
  return cssText ? html.replace(/<\/head>/i, () => `<style>${cssText}</style></head>`) : html;
}
