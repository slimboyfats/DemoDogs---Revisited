import { sq } from './exact';
import { clear } from './materials';

/**
 * Where the middle of each cell is. The numbers are kept as things of their own, not as a row of
 * doubles (it starts out holding something else for that): a double handed to a shape is made
 * anew for every one of the millions of cells it is asked about, and swept up after it.
 */
const MID = ((): readonly number[] => {
  const l: unknown[] = [null];
  for (let i = 0; i < 1024; i++) l[i] = i + 0.5;
  return l as number[];
})();

type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
type Shape = (x: number, y: number, z: number, was: number) => number;
type Point = readonly [number, number, number];

/** What tells whether a place is no further than `r` from the line between two others. */
function along(a: Point, b: Point, r: number): (x: number, y: number, z: number) => boolean {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const l = sq(d[0]) + sq(d[1]) + sq(d[2]) || 1;
  return (x, y, z) => {
    const p = [x - a[0], y - a[1], z - a[2]] as const;
    const t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / l));
    const far = sq(p[0] - d[0] * t) + sq(p[1] - d[1] * t) + sq(p[2] - d[2] * t);
    return far < r * r;
  };
}

/** Ask a shape about a row of cells, from `i` on, which are `x0` up to `x1` along the thing. */
function shapeRow(
  cells: Uint8Array,
  i: number,
  x0: number,
  x1: number,
  y: number,
  z: number,
  f: Shape,
): void {
  for (let x = x0; x < x1; x++, i++) cells[i] = f(MID[x]!, y, z, cells[i]!);
}

/** And only about those that hold something. */
function paintRow(cells: Uint8Array, i: number, sx: number, y: number, z: number, f: Shape): void {
  for (let x = 0; x < sx; x++, i++) {
    const was = cells[i]!;
    if (was !== 0) cells[i] = f(MID[x]!, y, z, was);
  }
}

/** How many cells there are to a block along each side in what is being sculpted (`finely`). */
let grain = 1;

/**
 * Have something sculpted with `n` cells to a block along each side, for what is seen from near by.
 * Whoever sculpts goes on in blocks and need not know: a shape is asked about places between them as
 * well, so what is round is that much rounder, and what is one block wide stays so. Every `Volume` made
 * meanwhile is a `Fine` one; `opened` makes one like any other of it, with blocks that small.
 */
export function finely<T>(n: number, make: () => T): T {
  const was = grain;
  grain = n;
  try {
    return make();
  } finally {
    grain = was;
  }
}

/** The eight blocks that one is made of (`halved`), and how many of a kind there are among them. */
const LUMP = new Uint8Array(8);
const alike = new Uint8Array(256);

/** What most of a lump is made of, the first of those there are as many of; nothing if there is no
 * more than one block in it. */
function mostOf(lump: Uint8Array): number {
  let all = 0;
  let most = 0;
  for (let i = 0; i < 8; i++) {
    const m = lump[i]!;
    if (!m) continue;
    all++;
    const n = alike[m]! + 1;
    alike[m] = n;
    if (n > most) most = n;
  }
  let best = 0;
  for (let i = 7; i >= 0; i--) if (lump[i] && alike[lump[i]!] === most) best = lump[i]!;
  for (let i = 0; i < 8; i++) alike[lump[i]!] = 0;
  return all < 2 ? 0 : best;
}

/** Two rows of lumps' worth of cells, from `a` on, made into a row of `n` blocks from `o` on. */
function halveRow(
  cells: Uint8Array,
  out: Uint8Array,
  a: number,
  o: number,
  n: number,
  sx: number,
  layer: number,
): void {
  const l = LUMP;
  for (let k = 0; k < n; k++, a += 2, o++) {
    // from the top down, as that is what is mostly seen of it
    const b = a + layer;
    const m = cells[b + sx + 1]!;
    const m1 = cells[b + sx]!;
    const m2 = cells[b + 1]!;
    const m3 = cells[b]!;
    const m4 = cells[a + sx + 1]!;
    const m5 = cells[a + sx]!;
    const m6 = cells[a + 1]!;
    const m7 = cells[a]!;
    // nearly all of them are of one thing: air, or the inside of something
    if (((m ^ m1) | (m ^ m2) | (m ^ m3) | (m ^ m4) | (m ^ m5) | (m ^ m6) | (m ^ m7)) === 0) {
      if (m !== 0) out[o] = m;
      continue;
    }
    l[0] = m;
    l[1] = m1;
    l[2] = m2;
    l[3] = m3;
    l[4] = m4;
    l[5] = m5;
    l[6] = m6;
    l[7] = m7;
    out[o] = mostOf(l);
  }
}

/**
 * A box of blocks. Everything in the game is made of these: a cell holds the number of its material
 * (engine/materials.ts), 0 for nothing there. x runs along a thing (a car faces +x), y to its left,
 * z up. Models are sculpted into one with the tools here; when something is hit, cells are taken out
 * of it and it is meshed again.
 */
export class Volume {
  constructor(
    readonly sx: number,
    readonly sy: number,
    readonly sz: number,
    /** What each cell holds, x running first; this very array is kept. */
    readonly cells: Uint8Array = new Uint8Array(sx * sy * sz),
  ) {
    if (grain > 1 && new.target === Volume) return new Fine(sx, sy, sz, grain);
  }

  index(x: number, y: number, z: number): number {
    return x + this.sx * (y + this.sy * z);
  }

  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x: number, y: number, z: number): number {
    return this.inside(x, y, z) ? this.cells[this.index(x, y, z)]! : 0;
  }

  set(x: number, y: number, z: number, m: number): void {
    if (this.inside(x, y, z)) this.cells[this.index(x, y, z)] = m;
  }

  /** How many cells have something in them. */
  count(): number {
    const { cells } = this;
    let n = 0;
    for (let i = 0; i < cells.length; i++) if (cells[i]) n++;
    return n;
  }

  clone(): Volume {
    const v = new Volume(this.sx, this.sy, this.sz);
    v.cells.set(this.cells);
    return v;
  }

  /** What there is of it from a place on, so many cells each way. */
  part(
    [x, y, z]: readonly [number, number, number],
    [sx, sy, sz]: readonly [number, number, number],
  ): Volume {
    const v = new Volume(sx, sy, sz);
    for (let k = 0; k < sz; k++)
      for (let j = 0; j < sy; j++) {
        const from = this.index(x, y + j, z + k);
        v.cells.set(this.cells.subarray(from, from + sx), v.index(0, j, k));
      }
    return v;
  }

  /**
   * Ask a shape about every cell: it is given the cell's middle and what is there now, and gives
   * back what should be there. The whole art of a model is in these shapes. One that is about a
   * part of the thing says in which box (from one corner up to, not with, the other), as asking
   * about all of a truck to put a lamp on it takes its time.
   */
  shape(f: Shape, [x0, y0, z0, x1, y1, z1]: Box = [0, 0, 0, this.sx, this.sy, this.sz]): this {
    const { cells, sx, sy } = this;
    for (let z = z0; z < z1; z++)
      for (let y = y0; y < y1; y++)
        shapeRow(cells, x0 + sx * (y + sy * z), x0, x1, MID[y]!, MID[z]!, f);
    return this;
  }

  /** A box from one corner up to, not with, the other. What lies between two blocks goes to the
   * nearer one. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number): this {
    const [a, b, c] = [x0, y0, z0].map((v) => Math.max(0, Math.round(v))) as [
      number,
      number,
      number,
    ];
    const [d, e, f] = [Math.round(x1), Math.round(y1), Math.round(z1)];
    const wide = Math.min(this.sx, d) - a;
    if (wide <= 0) return this;
    for (let z = c; z < Math.min(this.sz, f); z++)
      for (let y = b; y < Math.min(this.sy, e); y++) {
        const from = this.index(a, y, z);
        this.cells.fill(m, from, from + wide);
      }
    return this;
  }

  /** The same box on both sides of the thing: `y0` and `y1` count from its middle outwards. */
  pair(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number): this {
    const c = this.sy / 2;
    this.box(x0, Math.round(c + y0), z0, x1, Math.round(c + y1), z1, m);
    return this.box(x0, Math.round(c - y1), z0, x1, Math.round(c - y0), z1, m);
  }

  /** A rod along an axis (0 x, 1 y, 2 z) from `a` to `b`, about a middle in the other two. */
  rod(axis: 0 | 1 | 2, a: number, b: number, c1: number, c2: number, r: number, m: number): this {
    const size = [this.sx, this.sy, this.sz] as const;
    const step = [1, this.sx, this.sx * this.sy] as const;
    const [A, U, V] = [axis, (axis + 1) % 3, (axis + 2) % 3] as [0, 1, 2];
    const from = (v: number): number => Math.max(0, Math.floor(v - 0.5));
    for (let v = from(c2 - r); v + 0.5 < c2 + r && v < size[V]; v++)
      for (let u = from(c1 - r); u + 0.5 < c1 + r && u < size[U]; u++) {
        if (sq(u + 0.5 - c1) + sq(v + 0.5 - c2) >= r * r) continue;
        for (let k = from(a); k + 0.5 < b && k < size[A]; k++)
          if (k + 0.5 > a) this.cells[k * step[A] + u * step[U] + v * step[V]] = m;
      }
    return this;
  }

  /** A rod from one point to another, its ends round; only where nothing is yet if `under`. */
  tube(a: Point, b: Point, r: number, m: number, under = false): void {
    const from = (i: 0 | 1 | 2): number => Math.floor(Math.min(a[i], b[i]) - r);
    const to = (i: 0 | 1 | 2): number => Math.ceil(Math.max(a[i], b[i]) + r);
    const there = along(a, b, r);
    for (let z = from(2); z < to(2); z++)
      for (let y = from(1); y < to(1); y++)
        for (let x = from(0); x < to(0); x++)
          if (there(x + 0.5, y + 0.5, z + 0.5) && !(under && this.get(x, y, z)))
            this.set(x, y, z, m);
  }

  /** Colour what is already there: only cells that hold something are asked. */
  paint(f: Shape): this {
    const { cells, sx, sy, sz } = this;
    for (let z = 0; z < sz; z++)
      for (let y = 0; y < sy; y++) paintRow(cells, sx * (y + sy * z), sx, MID[y]!, MID[z]!, f);
    return this;
  }

  /** Whether a filled cell can be seen from outside: one of its six neighbours is empty. */
  bare(x: number, y: number, z: number): boolean {
    return (
      !this.get(x + 1, y, z) ||
      !this.get(x - 1, y, z) ||
      !this.get(x, y + 1, z) ||
      !this.get(x, y - 1, z) ||
      !this.get(x, y, z + 1) ||
      !this.get(x, y, z - 1)
    );
  }

  /** The same thing in coarse, `n` blocks to one: whatever the middle of each lump is made of. What
   * one sees through is not there. */
  coarse(n: number): Volume {
    const v = new Volume(Math.ceil(this.sx / n), Math.ceil(this.sy / n), Math.ceil(this.sz / n));
    const mid = n >> 1;
    return v.shape((x, y, z) => {
      const [a, b, c] = [Math.floor(x) * n, Math.floor(y) * n, Math.floor(z) * n];
      const m = this.get(a + mid, b + mid, c + mid) || this.get(a, b, c);
      return clear(m) ? 0 : m;
    });
  }

  /** The same thing half as fine, eight blocks to one: each lump that has two of them in it is one,
   * of what most of it is made that shows from outside; so what is thin gets thicker, but nothing
   * has holes. */
  halved(): Volume {
    const { sx, sy, sz, cells } = this;
    const v = new Volume(Math.ceil(sx / 2), Math.ceil(sy / 2), Math.ceil(sz / 2));
    // as many of a row as have all their eight cells
    const whole = sx >> 1;
    for (let z = 0; z < sz; z += 2)
      for (let y = 0; y < sy; y += 2) {
        const o = v.index(0, y >> 1, z >> 1);
        const full = y + 1 < sy && z + 1 < sz ? whole : 0;
        halveRow(cells, v.cells, this.index(0, y, z), o, full, sx, sx * sy);
        for (let x = full; x < v.sx; x++) v.cells[o + x] = this.lump(x * 2, y, z);
      }
    return v;
  }

  /** What the eight cells from a place on, which may lie outside, make when they are one. */
  private lump(x: number, y: number, z: number): number {
    for (let k = 0; k < 8; k++)
      LUMP[7 - k] = this.get(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2));
    return mostOf(LUMP);
  }

  /** Put another volume into this one with its corner at a place; its empty cells change nothing. */
  stamp(v: Volume, ox: number, oy: number, oz: number): this {
    for (let z = 0; z < v.sz; z++)
      for (let y = 0; y < v.sy; y++)
        for (let x = 0; x < v.sx; x++) {
          const m = v.cells[v.index(x, y, z)]!;
          if (m) this.set(x + ox, y + oy, z + oz, m);
        }
    return this;
  }
}

/** The middles of cells of which there are `n` to a block, in blocks. */
const between = (cells: number, n: number): Float64Array =>
  Float64Array.from({ length: cells }, (_, i) => (i + 0.5) / n);

/**
 * One with `n` cells to a block along each side: what a `Volume` is while something is sculpted
 * `finely`. All that is asked of it, and all it asks, is in blocks.
 */
export class Fine extends Volume {
  /** Which blocks are of one thing all through, as nearly all of them are: what is outside of a thing, or
   * inside of it. A shape is asked about nine places in such a one, its middle and its corners, and about
   * all the cells of it only if it has not the same to say of each. */
  private readonly even: Uint8Array;

  constructor(
    sx: number,
    sy: number,
    sz: number,
    readonly n: number,
    cells = new Uint8Array(sx * sy * sz * n * n * n),
    even?: Uint8Array,
  ) {
    super(sx, sy, sz, cells);
    this.even = even ?? new Uint8Array(sx * sy * sz).fill(1);
  }

  /** The same with those cells for its blocks. */
  opened(): Volume {
    const { sx, sy, sz, n, cells } = this;
    return new Volume(sx * n, sy * n, sz * n, cells);
  }

  /** The cell in which the middle of a block is, or what lies half a block on from any other place. */
  override index(x: number, y: number, z: number): number {
    const { sx, sy, n } = this;
    const at = (v: number): number => Math.floor((v + 0.5) * n);
    return at(x) + sx * n * (at(y) + sy * n * at(z));
  }

  /** All the cells of a block. */
  override set(x: number, y: number, z: number, m: number): void {
    if (this.inside(x, y, z)) this.box(x, y, z, x + 1, y + 1, z + 1, m);
  }

  override clone(): Volume {
    const { sx, sy, sz, n, cells, even } = this;
    return new Fine(sx, sy, sz, n, cells.slice(), even.slice());
  }

  override shape(f: Shape, box?: Box): this {
    return this.over(f, false, box);
  }

  /** Ask a shape about every block in a box, or only about those that are not `bare` of anything. */
  private over(
    f: Shape,
    bare: boolean,
    [x0, y0, z0, x1, y1, z1]: Box = [0, 0, 0, this.sx, this.sy, this.sz],
  ): this {
    const { sx, sy, n, even, cells } = this;
    const mid = between(Math.max(x1, y1, z1) * n, n);
    for (let z = z0; z < z1; z++)
      for (let y = y0; y < y1; y++) {
        const row = sx * (y + sy * z);
        const first = sx * n * n * (y + sy * n * z);
        for (let x = x0; x < x1; x++) {
          if (bare && even[row + x] === 1 && cells[first + x * n] === 0) continue;
          if (!this.whole(row + x, x * n, y * n, z * n, mid, f))
            this.each(row + x, x * n, y * n, z * n, mid, f);
        }
      }
    return this;
  }

  /** Whether the `b`th block, its first cell being at `x`, `y`, `z`, is of one thing and stays so; then it is
   * of what a shape has to say of it. */
  private whole(b: number, x: number, y: number, z: number, mid: Float64Array, f: Shape): boolean {
    if (this.even[b] === 0) return false;
    const { cells, n } = this;
    const X = this.sx * n;
    const layer = X * this.sy * n;
    const o = x + X * y + layer * z;
    const was = cells[o]!;
    const h = n >> 1;
    const m = f(mid[x + h]!, mid[y + h]!, mid[z + h]!, was);
    const [xa, xb] = [mid[x]!, mid[x + n - 1]!];
    const [ya, yb] = [mid[y]!, mid[y + n - 1]!];
    const [za, zb] = [mid[z]!, mid[z + n - 1]!];
    const same =
      f(xa, ya, za, was) === m &&
      f(xb, yb, zb, was) === m &&
      f(xb, ya, za, was) === m &&
      f(xa, yb, zb, was) === m &&
      f(xa, yb, za, was) === m &&
      f(xb, ya, zb, was) === m &&
      f(xb, yb, za, was) === m &&
      f(xa, ya, zb, was) === m;
    if (same && m !== was)
      for (let k = 0; k < n; k++)
        for (let j = 0; j < n; j++) {
          const p = o + j * X + k * layer;
          for (let i = 0; i < n; i++) cells[p + i] = m;
        }
    return same;
  }

  /** Ask about every cell of a block. */
  private each(b: number, x: number, y: number, z: number, mid: Float64Array, f: Shape): void {
    const { cells, n } = this;
    const X = this.sx * n;
    const Y = this.sy * n;
    let first = -1;
    let even = 1;
    for (let k = z; k < z + n; k++)
      for (let j = y; j < y + n; j++) {
        const row = X * (j + Y * k);
        for (let i = x; i < x + n; i++) {
          const m = f(mid[i]!, mid[j]!, mid[k]!, cells[row + i]!);
          cells[row + i] = m;
          if (first < 0) first = m;
          else if (m !== first) even = 0;
        }
      }
    this.even[b] = even;
  }

  /** So much of each block, from one corner up to the other in cells, has been filled: those of which that
   * is not all are of one thing no more, as far as one knows. */
  private fills(from: readonly number[], to: readonly number[]): void {
    const { even, sx, sy, n } = this;
    const [x0, y0, z0] = from.map((v) => Math.floor(v / n)) as [number, number, number];
    const [x1, y1, z1] = to.map((v) => Math.ceil(v / n)) as [number, number, number];
    const all = (b: number, k: number): boolean => b * n >= from[k]! && (b + 1) * n <= to[k]!;
    for (let z = z0; z < z1; z++)
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++)
          even[x + sx * (y + sy * z)] = all(x, 0) && all(y, 1) && all(z, 2) ? 1 : 0;
  }

  override box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    m: number,
  ): this {
    const { n } = this;
    const X = this.sx * n;
    const Y = this.sy * n;
    const from = [x0, y0, z0].map((v) => Math.max(0, Math.round(v * n)));
    const size = [this.sx, this.sy, this.sz];
    const to = [x1, y1, z1].map((v, i) => Math.min(size[i]! * n, Math.round(v * n)));
    if (from.some((v, i) => v >= to[i]!)) return this;
    for (let z = from[2]!; z < to[2]!; z++)
      for (let y = from[1]!; y < to[1]!; y++)
        this.cells.fill(m, X * (y + Y * z) + from[0]!, X * (y + Y * z) + to[0]!);
    this.fills(from, to);
    return this;
  }

  override pair(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    m: number,
  ): this {
    const c = this.sy / 2;
    this.box(x0, c + y0, z0, x1, c + y1, z1, m);
    return this.box(x0, c - y1, z0, x1, c - y0, z1, m);
  }

  override rod(
    axis: 0 | 1 | 2,
    a: number,
    b: number,
    c1: number,
    c2: number,
    r: number,
    m: number,
  ): this {
    const U = (axis + 1) % 3;
    const V = (axis + 2) % 3;
    const low = [0, 0, 0];
    const high = [this.sx, this.sy, this.sz];
    const about = (i: number, from: number, to: number): void => {
      low[i] = Math.max(0, Math.floor(from));
      high[i] = Math.min(high[i]!, Math.ceil(to));
    };
    about(axis, a, b);
    about(U, c1 - r, c1 + r);
    about(V, c2 - r, c2 + r);
    if (low.some((v, i) => v >= high[i]!)) return this;
    return this.shape(
      (...p) => {
        const k = p[axis]!;
        const d = sq(p[U]! - c1) + sq(p[V]! - c2);
        return k > a && k < b && d < r * r ? m : p[3];
      },
      [...low, ...high] as unknown as Box,
    );
  }

  override tube(a: Point, b: Point, r: number, m: number, under = false): void {
    const low = [0, 1, 2].map((i) => Math.max(0, Math.floor(Math.min(a[i]!, b[i]!) - r)));
    const high = [this.sx, this.sy, this.sz].map((s, i) =>
      Math.min(s, Math.ceil(Math.max(a[i]!, b[i]!) + r)),
    );
    if (low.some((v, i) => v >= high[i]!)) return;
    const there = along(a, b, r);
    this.shape((x, y, z, was) => ((under && was) || !there(x, y, z) ? was : m), [
      ...low,
      ...high,
    ] as unknown as Box);
  }

  override paint(f: Shape): this {
    return this.over((x, y, z, was) => (was === 0 ? 0 : f(x, y, z, was)), true);
  }

  /** Put another one into it that is as fine, its corner at a place. */
  override stamp(v: Volume, ox: number, oy: number, oz: number): this {
    const { n } = this;
    const [X, Y, Z] = [this.sx * n, this.sy * n, this.sz * n];
    const [a, b, c] = [ox, oy, oz].map((o) => Math.round(o * n)) as [number, number, number];
    const [w, d, h] = [v.sx * n, v.sy * n, v.sz * n];
    for (let z = Math.max(0, -c); z < h && z + c < Z; z++)
      for (let y = Math.max(0, -b); y < d && y + b < Y; y++)
        for (let x = Math.max(0, -a); x < w && x + a < X; x++) {
          const m = v.cells[x + w * (y + d * z)]!;
          if (!m) continue;
          this.cells[x + a + X * (y + b + Y * (z + c))] = m;
          const at = (cell: number): number => Math.floor(cell / n);
          this.even[at(x + a) + this.sx * (at(y + b) + this.sy * at(z + c))] = 0;
        }
    return this;
  }
}
