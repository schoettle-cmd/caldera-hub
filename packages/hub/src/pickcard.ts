/**
 * The link picture of "pick the winner", 1200x630: the question and both cities, no result and no pick.
 * The two cities are drawn by the page's own scene (pickscene.ts) on a small software canvas, so that the hub needs no browser
 * and no new package. Text goes on top with the hub's own card fonts (cards.ts toPng).
 */
import zlib from "node:zlib";
import { toPng } from "./cards";
import { cardFonts } from "./battlecard";
import { pickScene } from "./pickscene";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
type RGBA = [number, number, number, number];
const memo = new Map<string, RGBA>();
function colour(s: string): RGBA {
  const hit = memo.get(s); if (hit) return hit; let v: RGBA;
  if (s[0] === "#") { const h = s.length < 6 ? [...s.slice(1)].map(c => c + c).join("") : s.slice(1), n = (i: number) => parseInt(h.slice(i, i + 2), 16); v = [n(0), n(2), n(4), h.length > 6 ? n(6) / 255 : 1]; }
  else { const n = (s.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number); v = [n[0] || 0, n[1] || 0, n[2] || 0, n[3] ?? 1]; }
  if (memo.size > 5000) memo.clear(); memo.set(s, v); return v;
}
type Grad = { stops: [number, RGBA][]; at: (x: number, y: number) => number; addColorStop: (o: number, c: string) => void };
const grad = (at: Grad["at"]): Grad => { const stops: Grad["stops"] = []; return { stops, at, addColorStop: (o, c) => { stops.push([o, colour(c)]); } }; };
function gradAt(g: Grad, x: number, y: number): RGBA {
  const t = Math.max(0, Math.min(1, g.at(x, y))), s = g.stops; let i = 0; while (i < s.length - 2 && t > s[i + 1]![0]) i++;
  const [o0, a] = s[i]!, [o1, b] = s[Math.min(i + 1, s.length - 1)]!, k = o1 > o0 ? Math.max(0, Math.min(1, (t - o0) / (o1 - o0))) : 0;
  return [0, 1, 2, 3].map(j => a[j]! + (b[j]! - a[j]!) * k) as RGBA;
}

/** the part of a 2D canvas that the scene uses. Whole pixels, no smoothing; only a move (no turn) is supported. */
export class SoftCanvas {
  data: Float32Array; ctx: SoftContext;
  constructor(public width: number, public height: number) { this.data = new Float32Array(width * height * 4); this.ctx = new SoftContext(this); }
  getContext() { return this.ctx; }
}
class SoftContext {
  fillStyle: string | Grad = "#000"; strokeStyle: string | Grad = "#000"; globalAlpha = 1; globalCompositeOperation = "source-over"; lineWidth = 1; lineDashOffset = 0; imageSmoothingEnabled = false;
  private dash: number[] = []; private el: number[] | null = null; private kept: any[] = [];
  constructor(private cv: SoftCanvas) {}
  save() { this.kept.push([this.fillStyle, this.strokeStyle, this.globalAlpha, this.globalCompositeOperation, this.lineWidth, this.lineDashOffset, this.dash]); }
  restore() { const s = this.kept.pop(); if (s) [this.fillStyle, this.strokeStyle, this.globalAlpha, this.globalCompositeOperation, this.lineWidth, this.lineDashOffset, this.dash] = s; }
  createLinearGradient(x0: number, y0: number, x1: number, y1: number) { const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1; return grad((x, y) => ((x - x0) * dx + (y - y0) * dy) / l); }
  createRadialGradient(_a: number, _b: number, _c: number, x1: number, y1: number, r1: number) { return grad((x, y) => Math.hypot(x - x1, y - y1) / r1); }
  setLineDash(d: number[]) { this.dash = d; }
  beginPath() { this.el = null; }
  /** the upper half of an ellipse, the only path of the scene */
  ellipse(cx: number, cy: number, rx: number, ry: number) { this.el = [cx, cy, rx, ry]; }
  private px(x: number, y: number, c: RGBA, a: number) {
    const { width: W, height: H, data: D } = this.cv; if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4, s = c[3] * a, da = D[i + 3]!, op = this.globalCompositeOperation; if (s <= 0) return;
    if (op === "lighter") { const oa = Math.min(1, s + da); for (let j = 0; j < 3; j++) D[i + j] = Math.min(255, (c[j]! * s + D[i + j]! * da) / (oa || 1)); D[i + 3] = oa; return; }
    if (op === "source-atop") { for (let j = 0; j < 3; j++) D[i + j] = c[j]! * s + D[i + j]! * (1 - s); return; }
    const oa = s + da * (1 - s); for (let j = 0; j < 3; j++) D[i + j] = (c[j]! * s + D[i + j]! * da * (1 - s)) / oa; D[i + 3] = oa;
  }
  private box(x: number, y: number, w: number, h: number) { return [Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.min(this.cv.width, Math.round(x + w)), Math.min(this.cv.height, Math.round(y + h))] as const; }
  fillRect(x: number, y: number, w: number, h: number) {
    const [x0, y0, x1, y1] = this.box(x, y, w, h), f = this.fillStyle, c = typeof f === "string" ? colour(f) : null;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.px(i, j, c || gradAt(f as Grad, i + .5, j + .5), this.globalAlpha);
  }
  clearRect(x: number, y: number, w: number, h: number) { const [x0, y0, x1, y1] = this.box(x, y, w, h); for (let j = y0; j < y1; j++) if (x1 > x0) this.cv.data.fill(0, (j * this.cv.width + x0) * 4, (j * this.cv.width + x1) * 4); }
  drawImage(im: SoftCanvas, ...a: number[]) {
    const [sx, sy, sw, sh, dx, dy, dw, dh] = a.length >= 8 ? a as [number, number, number, number, number, number, number, number] : [0, 0, im.width, im.height, a[0]!, a[1]!, a[2] ?? im.width, a[3] ?? im.height];
    const x0 = Math.round(dx), y0 = Math.round(dy), w = Math.round(dw), h = Math.round(dh), S = im.data, copy = im === this.cv ? S.slice(Math.max(0, Math.floor(sy)) * im.width * 4, (Math.floor(sy) + Math.ceil(sh)) * im.width * 4) : null, off = copy ? Math.max(0, Math.floor(sy)) : 0, src = copy || S;
    for (let j = 0; j < h; j++) { const v = Math.floor(sy + (j + .5) * sh / h); if (v < 0 || v >= im.height) continue;
      for (let i = 0; i < w; i++) { const u = Math.floor(sx + (i + .5) * sw / w); if (u < 0 || u >= im.width) continue; const k = ((v - off) * im.width + u) * 4, al = src[k + 3]!; if (al > 0) this.px(x0 + i, y0 + j, [src[k]!, src[k + 1]!, src[k + 2]!, al], this.globalAlpha); } }
  }
  fill() {
    if (!this.el) return; const [cx, cy, rx, ry] = this.el as [number, number, number, number], f = this.fillStyle, c = typeof f === "string" ? colour(f) : null;
    for (let y = Math.floor(cy - ry); y < cy; y++) { const k = 1 - ((cy - y - .5) / ry) ** 2; if (k <= 0) continue; const w = rx * Math.sqrt(k); for (let x = Math.round(cx - w); x < Math.round(cx + w); x++) this.px(x, y, c || gradAt(f as Grad, x + .5, y + .5), this.globalAlpha); }
  }
  stroke() {
    if (!this.el) return; const [cx, cy, rx, ry] = this.el as [number, number, number, number], c = colour(String(this.strokeStyle)), all = this.dash.reduce((a, b) => a + b, 0), done = new Set<number>(); let len = 0, lx = cx - rx, ly = cy;
    for (let i = 0; i <= 4000; i++) { const a = Math.PI * (1 + i / 4000), x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a); len += Math.hypot(x - lx, y - ly); lx = x; ly = y;
      if (all) { let p = (((len + this.lineDashOffset) % all) + all) % all, on = true; for (const d of this.dash) { if (p < d) break; p -= d; on = !on; } if (!on) continue; }
      const X = Math.floor(x), Y = Math.floor(y), k = Y * 65536 + X; if (done.has(k)) continue; done.add(k); this.px(X, Y, c, this.globalAlpha); }
  }
}
export const softMk = (w: number, h: number) => { const c = new SoftCanvas(Math.max(1, w | 0), Math.max(1, h | 0)); return [c, c.ctx]; };

/** RGB pixels as PNG, each pixel `z` times as large */
function png(cv: SoftCanvas, z: number): Buffer {
  const W = cv.width * z, H = cv.height * z, raw = Buffer.alloc(H * (W * 3 + 1));
  for (let y = 0; y < H; y++) for (let x = 0, o = y * (W * 3 + 1) + 1; x < W; x++) { const i = (Math.floor(y / z) * cv.width + Math.floor(x / z)) * 4; for (let j = 0; j < 3; j++) raw[o++] = Math.max(0, Math.min(255, Math.round(cv.data[i + j]!))); }
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(b) >>> 0); return Buffer.concat([l, b, c]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(W, 0); h.writeUInt32BE(H, 4); h[8] = 8; h[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", h), chunk("IDAT", zlib.deflateSync(raw, { level: 6 })), chunk("IEND", Buffer.alloc(0))]);
}

export type PickCardData = { dateShort: string; a: { h: string; col: string }; b: { h: string; col: string } };
/** the texts and boxes over the two cities (pure: a test reads it) */
export function pickCardSvg(d: PickCardData, scene: string): string {
  const mono = "'IBM Plex Mono','DejaVu Sans Mono',monospace", sans = "'Barlow Condensed','DejaVu Sans',sans-serif";
  const chip = (k: "a" | "b", cx: number) => { const s = "@" + (d[k].h.length > 20 ? d[k].h.slice(0, 19) + "\u2026" : d[k].h), fs = s.length > 15 ? 22 : 28, w = Math.round(s.length * fs * .6 + 56), x = Math.max(16, Math.min(1184 - w, cx - w / 2));
    return `<rect x="${x}" y="562" width="${w}" height="46" fill="#0a0e18" fill-opacity=".86"/><rect x="${x}" y="562" width="${w}" height="5" fill="${d[k].col}"/><rect x="${x + 14}" y="578" width="16" height="16" fill="${d[k].col}"/><text x="${x + 40}" y="596" font-family="${mono}" font-size="${fs}" font-weight="500" fill="#f4efe6">${esc(s)}</text>`; };
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1200 630" width="1200" height="630"><image x="0" y="0" width="1200" height="630" xlink:href="${scene}"/>
<text x="40" y="56" font-family="${mono}" font-size="26" font-weight="500" fill="#f4efe6">Caldera</text>
<text text-anchor="middle" font-family="${sans}" font-size="84" font-weight="600" fill="#f4efe6"><tspan x="600" y="150">Which city took</tspan><tspan x="600" y="232">less damage?</tspan></text>
<text x="600" y="284" text-anchor="middle" font-family="${mono}" font-size="20" font-weight="500" fill="#c3c8d4">Real battle of ${esc(d.dateShort)}. Pick one, then watch</text>
${chip("a", 184)}${chip("b", 1016)}</svg>`;
}
export async function pickCard(d: any): Promise<Buffer> {
  const S = (pickScene as any)({ ...d, shots: [] }, softMk), cv = new SoftCanvas(600, 315);
  S.drawScene({ c: cv.ctx, cv, W: 600, H: 315, GY: 262, CA: 92, CB: 508, RX: 58 }, 0, "og", 0);
  return toPng(pickCardSvg(d, "data:image/png;base64," + png(cv, 2).toString("base64")), 1200, { fontFiles: cardFonts() });
}
