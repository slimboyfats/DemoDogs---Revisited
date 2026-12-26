import { sq } from './exact';
import { DIRS, wayOf, type Mesh } from './mesher';
import { spent } from './spent';
import type { Volume } from './volume';

/** How many cells to each side of a face one looks to find out which way the whole of it goes there: so many,
 * and then more of them, as what is big and round has steps so long that one sees none of it in a few cells. */
const ABOUT = { near: 3, far: 8 } as const;
/** That holds as far as both are of one mind, as nothing else is about there then: from which cosine of what
 * lies between them it counts at all, and from which on it is all that counts. */
const AGREE = { from: 0.86, all: 0.96 } as const;
/** What stands before a face takes some of the sky from it: how far one looks for that, near by and further off,
 * how much it takes at the most, and what part of that room may be full before it takes any. */
const SHUTS = [
  { far: 3, takes: 0.55 },
  { far: 8, takes: 0.7 },
] as const;
const FREE = 0.04;
/** In so many steps it is told how far the whole of it leans over along a face, from all the way to the one side
 * to all the way to the other. */
export const STEPS = 63;
/** A face that looks another way than all that is about it is taken to lean over so far, and no further. */
const LEANS = 0.996;
/** No further outside of a thing than this does one ever look, in cells. */
const BEYOND = 20;

/** How many cells that hold something lie before each corner of them on all three axes, as engine/openness.ts has
 * it. Only how many there are between two of them is ever asked, and never in a room with more than there are
 * numbers here: so it does no harm that they begin anew. */
let sums = new Uint16Array(0);
/** How far along those each corner of the cells lies on an axis, from `BEYOND` cells before the first one on:
 * what lies outside of the thing is as good as its edge, as there is nothing there. */
type Lies = Int32Array;
const lies: [Lies, Lies, Lies] = [new Int32Array(0), new Int32Array(0), new Int32Array(0)];

/** Give back the room that takes. */
export function empties(): void {
  spent(sums);
  sums = new Uint16Array(0);
}

function sumUp({ cells, sx, sy, sz }: Volume): void {
  const X = sx + 1;
  const layer = X * (sy + 1);
  const all = layer * (sz + 1);
  if (sums.length < all) {
    spent(sums);
    sums = new Uint16Array(all);
  } else sums.fill(0, 0, all);
  for (let z = 0; z < sz; z++)
    for (let y = 0; y < sy; y++)
      sumRow(cells, sx * (y + sy * z), sx, X * (y + 1) + layer * (z + 1) + 1, X, layer);
  for (const [k, [size, step]] of (
    [
      [sx, 1],
      [sy, X],
      [sz, layer],
    ] as const
  ).entries())
    lies[k] = Int32Array.from(
      { length: size + 1 + BEYOND * 2 },
      (_, i) => Math.max(0, Math.min(size, i - BEYOND)) * step,
    );
}

/** One row of cells, from the `i`th on; its sums go down from `o` on. */
function sumRow(
  cells: Uint8Array,
  i: number,
  sx: number,
  o: number,
  X: number,
  layer: number,
): void {
  const s = sums;
  let row = 0;
  for (const end = i + sx; i < end; i++, o++) {
    if (cells[i] !== 0) row++;
    s[o] = row + s[o - X]! + s[o - layer]! - s[o - X - layer]!;
  }
}

/** Of a number of cells, as much as there is room for in one of those. */
const MOST = 0xffff;

/** The three axes of what is looked at just now: the one a side looks along, and those along its faces. */
let A = lies[0];
let U = lies[1];
let V = lies[2];
/** Which way the whole of it goes at the place last asked about, on those three axes. (All of this is done for each
 * of some ten thousand faces: a list like this one leaves nothing behind for a browser to clear up.) */
const way = new Float64Array(3);

/** Have that be one long. */
function long(a: number, u: number, v: number): void {
  const l = Math.sqrt(sq(a) + sq(u) + sq(v)) || 1;
  way[0] = a / l;
  way[1] = u / l;
  way[2] = v / l;
}

/** That room is a box and no ball, so what goes up gently would seem to do so more gently yet: what is `k` of the
 * most that it goes any way. */
const round = (k: number): number => (2 * k) / (1 + Math.abs(k));

/**
 * Which way the whole of a thing goes about the middle of a face, as far as one sees who looks `far` cells to each
 * side: from where there is more of it to where there is less. The face lies before the `a`th cell of its axis, and
 * is the `u`th and the `v`th along the others.
 */
function goes(a: number, u: number, v: number, far: number): void {
  const s = sums;
  const a0 = A[a - far]!;
  const a1 = A[a]!;
  const a2 = A[a + far]!;
  const u0 = U[u - far + 1]!;
  const u1 = U[u]!;
  const u2 = U[u + 1]!;
  const u3 = U[u + far]!;
  const v0 = V[v - far + 1]!;
  const v1 = V[v]!;
  const v2 = V[v + 1]!;
  const v3 = V[v + far]!;
  // how many cells hold something in all of that room, up to where it begins on the axis of the face, up to the
  // face and up to where it ends: what lies between two of those is one minus the other
  const before = s[a0 + u3 + v3]! - s[a0 + u3 + v0]! - s[a0 + u0 + v3]! + s[a0 + u0 + v0]!;
  const face = s[a1 + u3 + v3]! - s[a1 + u3 + v0]! - s[a1 + u0 + v3]! + s[a1 + u0 + v0]!;
  const behind = s[a2 + u3 + v3]! - s[a2 + u3 + v0]! - s[a2 + u0 + v3]! + s[a2 + u0 + v0]!;
  // the same along both others, up to either side of the row of cells the face is in, and all of it
  const uLow =
    s[a2 + u1 + v3]! -
    s[a2 + u1 + v0]! -
    s[a0 + u1 + v3]! +
    s[a0 + u1 + v0]! -
    (s[a2 + u0 + v3]! - s[a2 + u0 + v0]! - s[a0 + u0 + v3]! + s[a0 + u0 + v0]!);
  const uHigh =
    s[a2 + u3 + v3]! -
    s[a2 + u3 + v0]! -
    s[a0 + u3 + v3]! +
    s[a0 + u3 + v0]! -
    (s[a2 + u2 + v3]! - s[a2 + u2 + v0]! - s[a0 + u2 + v3]! + s[a0 + u2 + v0]!);
  const vLow =
    s[a2 + u3 + v1]! -
    s[a2 + u0 + v1]! -
    s[a0 + u3 + v1]! +
    s[a0 + u0 + v1]! -
    (s[a2 + u3 + v0]! - s[a2 + u0 + v0]! - s[a0 + u3 + v0]! + s[a0 + u0 + v0]!);
  const vHigh =
    s[a2 + u3 + v3]! -
    s[a2 + u0 + v3]! -
    s[a0 + u3 + v3]! +
    s[a0 + u0 + v3]! -
    (s[a2 + u3 + v2]! - s[a2 + u0 + v2]! - s[a0 + u3 + v2]! + s[a0 + u0 + v2]!);
  // (the face lies between two cells on its own axis, and in the middle of one on both others)
  const wide = far * 2 - 1;
  const x = (((face - before) & MOST) - ((behind - face) & MOST)) / (wide * wide);
  const y = ((uLow & MOST) - (uHigh & MOST)) / (far * 2 * wide);
  const z = ((vLow & MOST) - (vHigh & MOST)) / (far * 2 * wide);
  const most = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) || 1;
  long(round(x / most), round(y / most), round(z / most));
}

/** The same for who looks near by and then further off: one that is level near by is level. */
function tells(a: number, u: number, v: number): void {
  goes(a, u, v, ABOUT.near);
  const x = way[0]!;
  if (Math.abs(x) > 0.9999) return;
  const y = way[1]!;
  const z = way[2]!;
  goes(a, u, v, ABOUT.far);
  const alike = x * way[0]! + y * way[1]! + z * way[2]!;
  const much = Math.max(0, Math.min(1, (alike - AGREE.from) / (AGREE.all - AGREE.from)));
  long(x + (way[0]! - x) * much, y + (way[1]! - y) * much, z + (way[2]! - z) * much);
}

/** What part of a room before a face that looks that way is full, its middle being so `far` off and that being how
 * far it goes to each side; what may be full of it counts for nothing. */
function shuts(a: number, u: number, v: number, far: number): number {
  const s = sums;
  const x = a + way[0]! * (far + 1);
  const y = u + 0.5 + way[1]! * (far + 1);
  const z = v + 0.5 + way[2]! * (far + 1);
  const a0 = A[Math.round(x - far)]!;
  const a1 = A[Math.round(x + far)]!;
  const u0 = U[Math.round(y - far)]!;
  const u1 = U[Math.round(y + far)]!;
  const v0 = V[Math.round(z - far)]!;
  const v1 = V[Math.round(z + far)]!;
  const n =
    s[a1 + u1 + v1]! -
    s[a0 + u1 + v1]! -
    s[a1 + u0 + v1]! +
    s[a0 + u0 + v1]! -
    s[a1 + u1 + v0]! +
    s[a0 + u1 + v0]! +
    s[a1 + u0 + v0]! -
    s[a0 + u0 + v0]!;
  return Math.max(0, (n & MOST) / (8 * far * far * far) - FREE);
}

/** How much of the sky there is before a face, 0 to 15. */
function sees(a: number, u: number, v: number): number {
  const [near, off] = SHUTS;
  const sky = 1 - shuts(a, u, v, near.far) * near.takes - shuts(a, u, v, off.far) * off.takes;
  return Math.round(Math.max(0, sky) * 15);
}

/**
 * Have the light bend over a thing of blocks as if it were smooth (engine/polish.ts): `mesh`, a picture of `vol`,
 * says of each face which way the whole of the thing goes there, in place of how dark its corners are and how much
 * lighter than the next it is. The first six bits of that are how far it leans over along `u`, the next along `v`
 * (`STEPS`): the low four of both are in a face's second byte, the others in its third, under how much of the sky
 * it sees. It is done in the lists of the picture itself.
 */
export function smoothed(vol: Volume, mesh: Mesh): Mesh {
  sumUp(vol);
  const { quads } = mesh;
  for (let q = 0; q < quads.length; q += 4)
    leans(mesh.faces, quads[q]!, quads[q + 1]!, quads[q + 2]! * 4);
  return mesh;
}

/** The faces of one rectangle, the first of them at `o`. */
function leans(faces: Uint8Array, corner: number, shape: number, o: number): void {
  const { axis, sign, u, v } = DIRS[wayOf(shape)]!;
  const wide = shape & 1023;
  const high = (shape >> 10) & 1023;
  const first = (k: number): number => ((corner >> (k * 10)) & 1023) + BEYOND;
  A = lies[axis];
  U = lies[u];
  V = lies[v];
  const a = first(axis) + (sign > 0 ? 1 : 0);
  const [u0, v0] = [first(u), first(v)];
  for (let j = v0; j < v0 + high; j++)
    for (let i = u0; i < u0 + wide; i++, o += 4) {
      tells(a, i, j);
      if (way[0]! * sign < 0.08) {
        const k = LEANS / (Math.sqrt(sq(way[1]!) + sq(way[2]!)) || 1);
        way[1]! *= k;
        way[2]! *= k;
        way[0] = sign * Math.sqrt(1 - LEANS * LEANS);
      }
      const x = Math.round((way[1]! * 0.5 + 0.5) * STEPS);
      const y = Math.round((way[2]! * 0.5 + 0.5) * STEPS);
      faces[o + 1] = (x & 15) | ((y & 15) << 4);
      faces[o + 2] = (sees(a, i, j) << 4) | (x >> 4) | ((y >> 4) << 2);
    }
}
