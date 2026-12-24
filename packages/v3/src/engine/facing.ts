import type { Vec3 } from './math';

/**
 * A block has six sides and one sees three of them at most. A mesh keeps its rectangles side by
 * side, one direction after another, so that whole directions that look away can be left out
 * before the graphics chip hears of them: about half of everything.
 *
 * This is the order they are kept in, by their number in `DIRS`. The eye is high up, so the tops
 * come first: what a roof hides need not be lit then. The south side, east and west come next.
 */
export const ORDER = [4, 3, 0, 1, 2, 5] as const;

/** Where each side's rectangles begin, in the order above, and where the last ones end. */
export type Sides = readonly number[];

/** Count them out of a mesh's list: the direction is in the second of each four numbers. */
export function sidesOf(quads: Uint32Array): Sides {
  const n = [0, 0, 0, 0, 0, 0];
  for (let i = 1; i < quads.length; i += 4) n[quads[i]! >>> 20]!++;
  const starts = [0];
  for (const dir of ORDER) starts.push(starts.at(-1)! + n[dir]!);
  return starts;
}

/** Bits for a direction and its opposite, by axis: its place in the order. */
const PLUS = [1 << 2, 1 << 4, 1 << 0] as const;
const MINUS = [1 << 3, 1 << 1, 1 << 5] as const;
/** The tops alone. */
export const TOPS = 1 << 0;

/**
 * Which sides of a thing may be seen from a place, one bit each. The thing's matrix is at `k` in a
 * list, three rows of four; `middle` is its middle in its own blocks, which is also how far its
 * outermost faces lie from it.
 */
export function facing(
  list: ArrayLike<number>,
  k: number,
  middle: Vec3,
  /** From the thing's middle, in the world. */
  x: number,
  y: number,
  z: number,
): number {
  let bits = 0;
  for (let a = 0; a < 3; a++) {
    const cx = list[k + a]!;
    const cy = list[k + 4 + a]!;
    const cz = list[k + 8 + a]!;
    const to = cx * x + cy * y + cz * z;
    const out = middle[a]! * (cx * cx + cy * cy + cz * cz);
    if (to > -out) bits |= PLUS[a]!;
    if (to < out) bits |= MINUS[a]!;
  }
  return bits;
}

/** Which sides light from far away falls on. */
export function lit(list: ArrayLike<number>, k: number, x: number, y: number, z: number): number {
  let bits = 0;
  for (let a = 0; a < 3; a++) {
    const to = list[k + a]! * x + list[k + 4 + a]! * y + list[k + 8 + a]! * z;
    if (to > 1e-4) bits |= PLUS[a]!;
    if (to < -1e-4) bits |= MINUS[a]!;
  }
  return bits;
}

/**
 * The stretches of a mesh to draw for a set of sides, one after another: from, how many, into
 * `out`. Gives back how many stretches there are, three at the most. Up to `room` rectangles in
 * between are drawn along with them, where that is cheaper than another call.
 */
export function stretches(sides: Sides, bits: number, out: Int32Array, room: number): number {
  let n = 0;
  let from = -1;
  let to = 0;
  for (let i = 0; i < 6; i++) {
    if (!(bits & (1 << i))) continue;
    const a = sides[i]!;
    const b = sides[i + 1]!;
    if (a === b) continue;
    if (from < 0) from = a;
    else if (a - to > room) {
      out[n * 2] = from;
      out[n * 2 + 1] = to - from;
      n++;
      from = a;
    }
    to = b;
  }
  if (from < 0) return n;
  out[n * 2] = from;
  out[n * 2 + 1] = to - from;
  return n + 1;
}
