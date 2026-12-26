import type { Mat4, Vec3 } from './math';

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
  for (let i = 1; i < quads.length; i += 4) n[(quads[i]! >>> 20) & 7]!++;
  const starts = [0];
  for (const dir of ORDER) starts.push(starts.at(-1)! + n[dir]!);
  return starts;
}

/** Bits for a direction and its opposite, by axis: its place in the order. */
const PLUS = [1 << 2, 1 << 4, 1 << 0] as const;
const MINUS = [1 << 3, 1 << 1, 1 << 5] as const;
/** The tops alone. */
export const TOPS = 1 << 0;
const [EAST, NORTH] = PLUS;
const [WEST, SOUTH, UNDER] = MINUS;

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
  // (written out, axis by axis: it is asked for everything there is in every picture)
  const ax = list[k]!;
  const ay = list[k + 4]!;
  const az = list[k + 8]!;
  const bx = list[k + 1]!;
  const by = list[k + 5]!;
  const bz = list[k + 9]!;
  const cx = list[k + 2]!;
  const cy = list[k + 6]!;
  const cz = list[k + 10]!;
  const ta = ax * x + ay * y + az * z;
  const tb = bx * x + by * y + bz * z;
  const tc = cx * x + cy * y + cz * z;
  const oa = middle[0] * (ax * ax + ay * ay + az * az);
  const ob = middle[1] * (bx * bx + by * by + bz * bz);
  const oc = middle[2] * (cx * cx + cy * cy + cz * cz);
  return (
    (ta > -oa ? EAST : 0) |
    (ta < oa ? WEST : 0) |
    (tb > -ob ? NORTH : 0) |
    (tb < ob ? SOUTH : 0) |
    (tc > -oc ? TOPS : 0) |
    (tc < oc ? UNDER : 0)
  );
}

/** The same of a thing that `m` puts there, or a picture of it with `n` of its blocks to one along each
 * side, from anywhere no more than `room` from the eye. */
export function around(m: Mat4, n: number, middle: Vec3, eye: Vec3, room: number): number {
  let bits = 0;
  const at = (i: number): number =>
    eye[i]! - (m[i]! * middle[0] + m[i + 4]! * middle[1] + m[i + 8]! * middle[2]) * n - m[i + 12]!;
  const [x, y, z] = [at(0), at(1), at(2)];
  for (let a = 0; a < 3; a++) {
    const [u, v, w] = [m[a * 4]!, m[a * 4 + 1]!, m[a * 4 + 2]!];
    const long = Math.hypot(u, v, w);
    const off = (u * x + v * y + w * z) / long;
    const half = middle[a]! * long * n + room;
    if (off > -half) bits |= PLUS[a]!;
    if (off < half) bits |= MINUS[a]!;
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

/** How many runs of so many rectangles it takes for `n` of them. */
const runs = (n: number, long: number): number => Math.ceil(n / long);

/**
 * The stretches of a mesh to draw for a set of sides, one after another: from, how many, into
 * `out`. Gives back how many stretches there are, three at the most. They are drawn in runs that
 * are `long` at the most: what lies in between two of them is drawn along where that saves one.
 */
export function stretches(sides: Sides, bits: number, out: Int32Array, long: number): number {
  let n = 0;
  let from = -1;
  let to = 0;
  for (let i = 0; i < 6; i++) {
    if (!(bits & (1 << i))) continue;
    const a = sides[i]!;
    const b = sides[i + 1]!;
    if (a === b) continue;
    if (from < 0) from = a;
    else if (a > to && runs(b - from, long) >= runs(to - from, long) + runs(b - a, long)) {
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
