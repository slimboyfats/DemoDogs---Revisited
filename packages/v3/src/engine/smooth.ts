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

/** How many cells hold something in a room, from where it begins on each axis to where it ends. */
function full(a0: number, a1: number, b0: number, b1: number, c0: number, c1: number): number {
  const s = sums;
  const p = b0 + c0;
  const q = b1 + c0;
  const t = b0 + c1;
  const w = b1 + c1;
  const n =
    s[w + a1]! -
    s[w + a0]! -
    s[t + a1]! +
    s[t + a0]! -
    s[q + a1]! +
    s[q + a0]! +
    s[p + a1]! -
    s[p + a0]!;
  return n & 0xffff;
}

/** The three axes of what is looked at just now: the one a side looks along, and those along its faces. */
let A = lies[0];
let U = lies[1];
let V = lies[2];
/** Which way the whole of it goes at the place last asked about, on those three axes. */
const way = { a: 0, u: 0, v: 0 };

/** Have that be one long. */
function long(a: number, u: number, v: number): void {
  const l = Math.sqrt(sq(a) + sq(u) + sq(v)) || 1;
  way.a = a / l;
  way.u = u / l;
  way.v = v / l;
}

/**
 * Which way the whole of a thing goes about the middle of a face, as far as one sees who looks `far` cells to each
 * side: from where there is more of it to where there is less. The face lies before the `a`th cell of its axis, and
 * is the `u`th and the `v`th along the others.
 */
function goes(a: number, u: number, v: number, far: number): void {
  const a0 = A[a - far]!;
  const a1 = A[a]!;
  const a2 = A[a + far]!;
  const u0 = U[u - far + 1]!;
  const u1 = U[u + far]!;
  const v0 = V[v - far + 1]!;
  const v1 = V[v + far]!;
  // (the face lies between two cells on its own axis, and in the middle of one on both others)
  const wide = far * 2 - 1;
  const x = (full(a0, a1, u0, u1, v0, v1) - full(a1, a2, u0, u1, v0, v1)) / (wide * wide);
  const y =
    (full(a0, a2, u0, U[u]!, v0, v1) - full(a0, a2, U[u + 1]!, u1, v0, v1)) / (far * 2 * wide);
  const z =
    (full(a0, a2, u0, u1, v0, V[v]!) - full(a0, a2, u0, u1, V[v + 1]!, v1)) / (far * 2 * wide);
  // that room is a box and no ball, so what goes up gently would seem to do so more gently yet
  const most = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) || 1;
  const round = (k: number): number => (2 * (k / most)) / (1 + Math.abs(k / most));
  long(round(x), round(y), round(z));
}

/** The same for who looks near by and then further off: one that is level near by is level. */
function tells(a: number, u: number, v: number): void {
  goes(a, u, v, ABOUT.near);
  if (Math.abs(way.a) > 0.9999) return;
  const near = { ...way };
  goes(a, u, v, ABOUT.far);
  const alike = near.a * way.a + near.u * way.u + near.v * way.v;
  const much = Math.max(0, Math.min(1, (alike - AGREE.from) / (AGREE.all - AGREE.from)));
  const mix = (k: 'a' | 'u' | 'v'): number => near[k] + (way[k] - near[k]) * much;
  long(mix('a'), mix('u'), mix('v'));
}

/** How much of the sky there is before a face that looks that way, 0 to 15. */
function sees(a: number, u: number, v: number): number {
  let sky = 1;
  for (const { far, takes } of SHUTS) {
    const x = a + way.a * (far + 1);
    const y = u + 0.5 + way.u * (far + 1);
    const z = v + 0.5 + way.v * (far + 1);
    const n = full(
      A[Math.round(x - far)]!,
      A[Math.round(x + far)]!,
      U[Math.round(y - far)]!,
      U[Math.round(y + far)]!,
      V[Math.round(z - far)]!,
      V[Math.round(z + far)]!,
    );
    sky -= Math.max(0, n / (8 * far * far * far) - FREE) * takes;
  }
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
      if (way.a * sign < 0.08) {
        const k = LEANS / (Math.sqrt(sq(way.u) + sq(way.v)) || 1);
        way.u *= k;
        way.v *= k;
        way.a = sign * Math.sqrt(1 - LEANS * LEANS);
      }
      const x = Math.round((way.u * 0.5 + 0.5) * STEPS);
      const y = Math.round((way.v * 0.5 + 0.5) * STEPS);
      faces[o + 1] = (x & 15) | ((y & 15) << 4);
      faces[o + 2] = (sees(a, i, j) << 4) | (x >> 4) | ((y >> 4) << 2);
    }
}
