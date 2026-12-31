/**
 * cal-product-world-weight-v1: /world's big parts as cached files.
 *   - scripts and CSS: /assets/w/<hash>.js|css, the same bytes the page used to carry inline; immutable (the hash changes with the code)
 *   - data: /world/d/<hash>.json, the city, growth and battle states of one render (the same public facts the page carried inline);
 *     the last few are kept; /world/d/now.json (or a hash that is gone) answers with the current one
 *   - the still pictures of the map (cal-product-world-still-first-v1): /assets/w/<hash>.webp, shown while the live map loads
 * Each file is compressed once (brotli and gzip) when it is first made, not per request.
 */
import crypto from "node:crypto";
import zlib from "node:zlib";
import type http from "node:http";

/** the small form of the scripts and styles, made by build.mjs; not there in a build without that step */
declare const WORLD_MIN_JSON: string;
export type MinTable = Record<string, [string, string]>;
const BUILT: MinTable = typeof WORLD_MIN_JSON === "undefined" ? {} : JSON.parse(WORLD_MIN_JSON);

/** the still pictures (src/world-still), {night-portrait: base64, ...}: checked and put here by build.mjs */
declare const WORLD_STILL_JSON: string;
const STILLS: Record<string, string> = typeof WORLD_STILL_JSON === "undefined" ? {} : JSON.parse(WORLD_STILL_JSON);
export type StillUrls = Record<"night" | "day", { p: string; w: string }>;

type Kind = "js" | "css" | "json" | "webp";
type File = { kind: Kind; body: Buffer; br: Buffer | null; gz: Buffer | null };
const TYPE: Record<Kind, string> = { js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", webp: "image/webp" };
const KEEP_DATA = 12;   // two files a render: the map, and the far lands

export function worldAssets(o: { current: () => void; min?: MinTable; stills?: Record<string, string> }) {
  const files = new Map<string, File>(), data: string[] = [], min = o.min || BUILT, small = new Map<string, string>();
  const hash = (kind: Kind, b: Buffer) => crypto.createHash("sha256").update(kind).update(b).digest("hex").slice(0, 16);
  const pack = (b: Buffer) => ({ br: zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } }), gz: zlib.gzipSync(b, { level: 6 }) });
  const pic = (name: string) => { const b64 = (o.stills || STILLS)[name]; if (!b64) return ""; const body = Buffer.from(b64, "base64"), h = hash("webp", body); files.set("webp:" + h, { kind: "webp", body, br: null, gz: null }); return `/assets/w/${h}.webp`; };
  const all: StillUrls = { night: { p: pic("night-portrait"), w: pic("night-wide") }, day: { p: pic("day-portrait"), w: pic("day-wide") } };
  /** the URLs of the 4 still pictures; null in a build without them (the page then shows the plain loading sky) */
  const still: StillUrls | null = all.night.p && all.night.w && all.day.p && all.day.w ? all : null;
  /** store a part; returns its URL */
  function put(kind: Kind, text: string): string {
    const body = Buffer.from(text), h = hash(kind, body), key = kind + ":" + h, m = kind === "json" ? undefined : min[h];
    if (m && m[0] === kind) {   // the small form has its own hash: a URL always stands for the same bytes
      let u = small.get(h);
      if (!u) { const br = Buffer.from(m[1], "base64"), b = zlib.brotliDecompressSync(br), h2 = hash(kind, b); files.set(kind + ":" + h2, { kind, body: b, br, gz: zlib.gzipSync(b, { level: 9 }) }); small.set(h, u = `/assets/w/${h2}.${kind}`); }
      return u;
    }
    if (!files.has(key)) {
      files.set(key, { kind, body, ...(body.length > 1024 ? pack(body) : { br: null, gz: null }) });
      if (kind === "json") { data.push(key); while (data.length > KEEP_DATA) files.delete(data.shift()!); }
    } else if (kind === "json") { data.splice(data.indexOf(key), 1); data.push(key); }
    return kind === "json" ? `/world/d/${h}.json` : `/assets/w/${h}.${kind}`;
  }
  function send(req: http.IncomingMessage, res: http.ServerResponse, f: File, cache: string) {
    const ae = String(req.headers["accept-encoding"] || ""), enc = f.br && /\bbr\b/.test(ae) ? "br" : f.gz && /\bgzip\b/.test(ae) ? "gzip" : "";
    const b = enc === "br" ? f.br! : enc === "gzip" ? f.gz! : f.body;
    res.writeHead(200, { "content-type": TYPE[f.kind], "cache-control": cache, "content-length": b.length, vary: "Accept-Encoding", "x-content-type-options": "nosniff", ...(enc ? { "content-encoding": enc } : {}), ...(f.kind === "json" ? { "x-robots-tag": "noindex" } : {}) });
    res.end(req.method === "HEAD" ? undefined : b);
  }
  /** true when it answered */
  function route(req: http.IncomingMessage, res: http.ServerResponse, p: string): boolean {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    let m = /^\/assets\/w\/([0-9a-f]{16})\.(js|css|webp)$/.exec(p);
    if (m) {
      let f = files.get(m[2] + ":" + m[1]); if (!f) { try { o.current(); } catch { /* none */ } f = files.get(m[2] + ":" + m[1]); }   // after a restart: one render makes the parts again
      if (!f) { res.writeHead(404, { "content-type": "text/plain", "cache-control": "no-store" }); res.end("Not here."); return true; }
      send(req, res, f, "public, max-age=31536000, immutable"); return true;
    }
    m = /^\/world\/d\/([0-9a-f]{16}|now)\.json$/.exec(p);
    if (m) {
      const f = m[1] !== "now" ? files.get("json:" + m[1]) : undefined;
      if (f) { send(req, res, f, "public, max-age=31536000, immutable"); return true; }
      try { o.current(); } catch { /* none */ }
      const last = data.length ? files.get(data[data.length - 1]!) : undefined;
      if (!last) { res.writeHead(503, { "content-type": "text/plain", "cache-control": "no-store" }); res.end("Try again."); return true; }
      send(req, res, last, "no-store"); return true;
    }
    return false;
  }
  /** a city was taken off: no kept data file still shows it */
  const dropData = () => { for (const k of data.splice(0)) files.delete(k); };
  return { put, still, route, dropData, size: () => files.size };
}
