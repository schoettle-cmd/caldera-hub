// Builds the hub in two passes. Pass 1 makes server.js. It holds the final text of /world's scripts and styles (some scripts
// are the text of a function, and the names in it depend on this bundle, so no other bundle gives the same text). From it
// comes the small form of each part (minified, brotli 11: about 5 s of work, too slow for a render). Pass 2 puts that table in
// server.js as WORLD_MIN_JSON (worldassets.ts reads it). There is no extra file to deploy. A build without pass 2 still
// works: the page then sends the scripts as they are written.
import crypto from "node:crypto";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const bundle = (files, define) => esbuild.build({
  absWorkingDir: here, entryPoints: files.map(f => `src/${f}.ts`), bundle: true, platform: "node", format: "esm", target: "node22",
  outdir: "dist", packages: "external", loader: { ".css": "text" }, logLevel: "info", define,
});

/** {hash of the source text: [kind, base64 of the brotli form of the minified text]}; the key is the one worldassets.ts makes */
function worldMin(W) {
  const out = {};
  const add = (kind, src) => {
    // es2018: the scripts are plain old JavaScript; a newer target could bring in syntax that they do not use now
    const code = Buffer.from(esbuild.transformSync(src, { loader: kind, minify: true, target: kind === "js" ? "es2018" : undefined, legalComments: "none", charset: "utf8" }).code);
    const br = zlib.brotliCompressSync(code, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: code.length } });
    out[crypto.createHash("sha256").update(kind).update(Buffer.from(src)).digest("hex").slice(0, 16)] = [kind, br.toString("base64")];
  };
  for (const s of W.WORLD_SCRIPTS) if (s.length > 1024) add("js", s);
  for (const embed of [false, true]) for (const fleet of [false, true]) add("css", W.worldCss({ growth: true, battle: true, embed, fleet }));
  return out;
}

/** The still pictures of /world. Each KB makes the live map later on a slow phone, so a picture over its limit stops the build. */
function worldStills() {
  const out = {};
  for (const tone of ["night", "day"]) for (const [form, w, h, max] of [["portrait", 744, 1248, 40], ["wide", 1824, 864, 50]]) {
    const f = `src/world-still/world-still-${tone}-${form}.webp`, b = fs.readFileSync(path.join(here, f));
    if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 16) !== "WEBPVP8 ") throw new Error(f + ": not a lossy WebP");
    const W = b.readUInt16LE(26) & 0x3fff, H = b.readUInt16LE(28) & 0x3fff;
    if (W !== w || H !== h) throw new Error(`${f}: ${W}x${H}, must be ${w}x${h}`);
    if (b.length > max * 1024) throw new Error(`${f}: ${b.length} bytes, limit ${max} KB`);
    out[`${tone}-${form}`] = b.toString("base64");
  }
  return out;
}

const stills = JSON.stringify(JSON.stringify(worldStills()));
await bundle(["server"], {});
const min = worldMin(await import("./dist/server.js"));
await bundle(["server", "admin", "images", "cityextra", "listings", "own"], { WORLD_MIN_JSON: JSON.stringify(JSON.stringify(min)), WORLD_STILL_JSON: stills });
