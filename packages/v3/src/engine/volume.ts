import { sq } from './exact';
import { clear, M } from './materials';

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
  ) {}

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

  /**
   * Ask a shape about every cell: it is given the cell's middle and what is there now, and gives
   * back what should be there. The whole art of a model is in these shapes. One that is about a
   * part of the thing says in which box (from one corner up to, not with, the other), as asking
   * about all of a truck to put a lamp on it takes its time.
   */
  shape(
    f: (x: number, y: number, z: number, was: number) => number,
    [x0, y0, z0, x1, y1, z1]: Box = [0, 0, 0, this.sx, this.sy, this.sz],
  ): this {
    const { cells, sx, sy } = this;
    for (let z = z0; z < z1; z++)
      for (let y = y0; y < y1; y++)
        for (let x = x0, i = x0 + sx * (y + sy * z); x < x1; x++, i++)
          cells[i] = f(MID[x]!, MID[y]!, MID[z]!, cells[i]!);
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

  /** Colour what is already there: only cells that hold something are asked. */
  paint(f: (x: number, y: number, z: number, was: number) => number): this {
    const { cells, sx, sy, sz } = this;
    let i = 0;
    for (let z = 0; z < sz; z++)
      for (let y = 0; y < sy; y++)
        for (let x = 0; x < sx; x++, i++) {
          const was = cells[i]!;
          if (was) cells[i] = f(MID[x]!, MID[y]!, MID[z]!, was);
        }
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
   * has holes. What one sees through is the sky that is in it. */
  halved(): Volume {
    const { sx, sy, sz, cells } = this;
    const v = new Volume(Math.ceil(sx / 2), Math.ceil(sy / 2), Math.ceil(sz / 2));
    const layer = sx * sy;
    const l = LUMP;
    for (let z = 0, o = 0; z < sz; z += 2)
      for (let y = 0; y < sy; y += 2) {
        const whole = y + 1 < sy && z + 1 < sz;
        let a = (y + z * sy) * sx;
        for (let x = 0; x < sx; x += 2, a += 2, o++) {
          let same = false;
          if (whole && x + 1 < sx) {
            // from the top down, as that is what is mostly seen of it
            const b = a + layer;
            const m = (l[0] = cells[b + sx + 1]!);
            l[1] = cells[b + sx]!;
            l[2] = cells[b + 1]!;
            l[3] = cells[b]!;
            l[4] = cells[a + sx + 1]!;
            l[5] = cells[a + sx]!;
            l[6] = cells[a + 1]!;
            l[7] = cells[a]!;
            // nearly all of them are of one thing: air, or the inside of something
            same = m === l[1] && m === l[2] && m === l[3] && m === l[4];
            same &&= m === l[5] && m === l[6] && m === l[7];
          } else
            for (let k = 0; k < 8; k++)
              l[7 - k] = this.get(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2));
          const m = same ? l[0]! : mostOf(l);
          if (m) v.cells[o] = clear(m) ? M.sky : m;
        }
      }
    return v;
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
