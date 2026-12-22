/** Small helpers for writing look shape functions. Pure; no state. */
import type { Part } from '@demodogs/shared';

/** Inside a rounded rectangle of half extents a, b and corner radius r? */
export function rr(x: number, y: number, a: number, b: number, r: number): boolean {
  const dx = Math.max(Math.abs(x) - (a - r), 0);
  const dy = Math.max(Math.abs(y) - (b - r), 0);
  return Math.abs(x) <= a && Math.abs(y) <= b && dx * dx + dy * dy <= r * r;
}

export function disc(x: number, y: number, r: number): boolean {
  return x * x + y * y <= r * r;
}

/** A stable hash of three integers to [0, 1), for texture noise in looks. */
export function hash3(x: number, y: number, z: number): number {
  let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Car bodies are all 26 x 14 cells, 9 layers; layer 0 is the undertray. */
export const CAR_CELL = { w: 26, h: 14, layers: 9 } as const;

/** Smooth noise in [0, 1): hash3 at the whole points around (x, y, z), blended between them. */
export function noise3(x: number, y: number, z: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - x0);
  const fy = s(y - y0);
  const fz = s(z - z0);
  let out = 0;
  for (let k = 0; k < 8; k++) {
    const dx = k & 1;
    const dy = (k >> 1) & 1;
    const dz = k >> 2;
    out +=
      hash3(x0 + dx, y0 + dy, z0 + dz) *
      (dx ? fx : 1 - fx) *
      (dy ? fy : 1 - fy) *
      (dz ? fz : 1 - fz);
  }
  return out;
}

/** A puff of a crown: where its middle is (x, y, z) and how big round it is. */
export type Puff = readonly [number, number, number, number];

/**
 * How deep inside a crown of round puffs a point is (below 0: outside). `squash` over 1 makes
 * the puffs flatter. Clean round shapes with nothing ragged: the plain, bold scenery is built of these.
 */
export function puffs(x: number, y: number, z: number, of: readonly Puff[], squash = 1): number {
  let inside = -9;
  for (const [cx, cy, cz, cr] of of)
    inside = Math.max(inside, cr - Math.hypot(x - cx, y - cy, (z - cz) * squash));
  return inside;
}

/**
 * Which of three tones a point of a round crown takes, 0 (in shade) to 2 (lit): by how high it is
 * between `low` and `high`, and leaning to the light at the top left, in plain bands.
 */
export function band(x: number, y: number, z: number, low: number, high: number): 0 | 1 | 2 {
  const t = (z - low) / (high - low) - (x + y) * 0.035;
  return t > 0.62 ? 2 : t > 0.3 ? 1 : 0;
}

/**
 * Leaves on a crown: `inside` is how deep in the crown the point is (`puffs`). The outside is cut
 * into sprays with gaps between them, only ever inwards, so the crown keeps its size. Gives the
 * tone of the leaf there (as `band`, a little lighter where a spray stands proud), or null for air.
 */
export function foliage(
  inside: number,
  x: number,
  y: number,
  z: number,
  low: number,
  high: number,
): 0 | 1 | 2 | null {
  if (inside < 0) return null;
  const spray = noise3(x * 0.62 + 11, y * 0.62 + 5, z * 0.62 + 3);
  const leaf = noise3(x * 1.9 + 2, y * 1.9 + 7, z * 1.9);
  // hollows between the sprays go deep, the edge of each is ragged with single leaves
  if (inside < 2.6 * Math.max(0, 0.62 - spray) + 1.5 * Math.max(0, leaf - 0.52)) return null;
  const t = (z - low) / (high - low) - (x + y) * 0.03 + (spray - 0.5) * 0.7 + (leaf - 0.5) * 0.34;
  return t > 0.66 ? 2 : t > 0.3 ? 1 : 0;
}

/**
 * The same part `k` times the size, with pixels as fine as ever: its shape is asked for at
 * every art px of the bigger thing, so curves stay round and bands stay sharp.
 */
export function grown(p: Part, k: number): Part {
  return {
    ...p,
    w: Math.ceil((p.w * k) / 2) * 2,
    h: Math.ceil((p.h * k) / 2) * 2,
    layers: Math.ceil(p.layers * k),
    fn: (x, y, z) => p.fn(x / k, y / k, z / k),
  };
}
