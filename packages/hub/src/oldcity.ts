/**
 * The five buildings that stood before today, for the two pages that draw one member's city: /street (streetscene.ts) and /pick (pick.ts).
 * The handle alone decides the order, the style, the width, the height and the seed of each: two cities look different, and one city
 * looks the same on both pages, every day. They are decoration and stand for no work.
 * It is also sent to the browser as text (streetpage.ts), so it must not use anything from outside its own body.
 */
export type OldBuilding = [style: string, w: number, floors: number, seed: number];
export function oldBuildings(handle: string): OldBuilding[] {
  let h = 2166136261; for (let i = 0; i < handle.length; i++) h = Math.imul(h ^ handle.charCodeAt(i), 16777619);
  const seed = (h >>> 0) % 9973 + 5;
  const r = () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const mix = <T>(l: T[]): T[] => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), v = l[i]!; l[i] = l[j]!; l[j] = v; } return l; };
  const kinds = ["brick", "deco", "brutal", "glass"], styles = mix([...kinds, kinds[Math.floor(r() * 4)]!]);
  // one of each size, 6 to 17 floors, so every city has a skyline and none is all low or all high
  const floors = mix([6, 8, 10, 13, 15].map(f => f + Math.floor(r() * 3)));
  return styles.map((st, i): [string, number, number, number] => [st, 38 + 2 * Math.floor(r() * 7), floors[i]!, seed + i * 17]);
}
