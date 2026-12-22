import { M } from '../engine/materials';
import { meshVolume, type Mesh } from '../engine/mesher';
import { Volume } from '../engine/volume';
import { dice } from '../models/kit';

/**
 * What the ground is made of. It is solid blocks all the way down to the bottom of the deepest
 * hole, one column beside the next, so a place is known from how high its column stands. What
 * blasts have taken out is a list of digs, asked in the same way by the wheels that drop into a
 * hole and by the builders of the picture.
 */

/** Blocks a side of one square of ground, how deep it goes, and the level the road lies on. */
export const SQUARE = 64;
export const DEEP = 28;
export const LEVEL = 12;
/** How many blocks of its neighbours a square is meshed with, for the light along its sides. */
const PAD = 3;
/** How many blocks to one of the ground as it is looked at from far above. */
export const ROUGH = 4;

/** One column of ground: how high it stands and what each block of it is, from the top down. */
export interface Column {
  height: number;
  top: number;
  /** What lies under the top block, and from how far down the deep stuff begins. */
  under: number;
  deep: number;
  crust: number;
}

export type Ground = (x: number, y: number, out: Column) => void;

/** A ball taken out of the ground: its middle (`z` over the road's level) and its size. */
export interface Dig {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}

/** How far past its edge a dig still blackens the ground. */
export const SCORCH = 1.45;

/** How high a column still stands once the digs are out of it, from the bottom of the ground. */
export function left(digs: readonly Dig[], x: number, y: number, height: number): number {
  let h = height;
  for (const d of digs) {
    const dx = x - d.x;
    const dy = y - d.y;
    const far = dx * dx + dy * dy;
    // the edge of a hole is ragged, block by block
    const r = d.r + (dice(x, y, 3) - 0.5) * 2.2;
    if (r <= 0 || far >= r * r) continue;
    h = Math.min(h, Math.max(1, Math.round(LEVEL + d.z - Math.sqrt(r * r - far))));
  }
  return h;
}

/** How black a place is from the digs about it: 1 in the middle of one, 0 a way outside. */
function burnt(digs: readonly Dig[], x: number, y: number): number {
  let b = 0;
  for (const d of digs) {
    const far = Math.hypot(x - d.x, y - d.y) / d.r;
    b = Math.max(b, Math.min(1, (SCORCH - far) / (SCORCH - 0.7)));
  }
  return b;
}

/** One square as it is drawn: every block, and in coarse for the picture from above. */
export interface SquareMesh {
  readonly fine: Mesh;
  readonly rough: Mesh;
}

/** The blocks of a square with a rim of its neighbours round it, the digs taken out. */
export function squareVolume(
  ground: Ground,
  a: number,
  b: number,
  digs: readonly Dig[] = [],
  pad = PAD,
): Volume {
  const n = SQUARE + pad * 2;
  const v = new Volume(n, n, DEEP);
  const c: Column = { height: LEVEL, top: 1, under: 1, deep: 1, crust: 3 };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = a * SQUARE + i - pad + 0.5;
      const y = b * SQUARE + j - pad + 0.5;
      ground(x, y, c);
      const whole = Math.min(DEEP, Math.max(1, Math.round(c.height)));
      let h = whole;
      let { top } = c;
      if (digs.length) {
        h = left(digs, x, y, whole);
        const black = burnt(digs, x, y);
        const cut = h < whole;
        if (cut) top = h > whole - c.crust ? c.under : c.deep;
        if (black > 0) {
          const roll = dice(x, y, 5 + h);
          if (roll < black * (cut ? 0.62 : 0.8)) top = roll < black * 0.4 ? M.char : M.ash;
        }
      }
      let at = v.index(i, j, 0);
      for (let z = 0; z < h; z++, at += n * n)
        v.cells[at] = z === h - 1 ? top : z >= whole - c.crust ? c.under : c.deep;
    }
  return v;
}

export function buildSquare(
  ground: Ground,
  a: number,
  b: number,
  digs: readonly Dig[],
): SquareMesh {
  const v = squareVolume(ground, a, b, digs);
  const n = SQUARE / ROUGH;
  const r = new Volume(n, n, DEEP);
  const mid = PAD + (ROUGH >> 1);
  for (let z = 0; z < DEEP; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        r.cells[r.index(x, y, z)] = v.cells[v.index(x * ROUGH + mid, y * ROUGH + mid, z)]!;
  return {
    fine: meshVolume(v, { pad: PAD, floor: false, look: 3 }),
    rough: meshVolume(r, { floor: false, look: 0 }),
  };
}
