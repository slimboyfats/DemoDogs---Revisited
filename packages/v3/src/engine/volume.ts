/**
 * A box of blocks. Everything in the game is made of these: a cell holds the number of its material
 * (engine/materials.ts), 0 for nothing there. x runs along a thing (a car faces +x), y to its left,
 * z up. Models are sculpted into one with the tools here; when something is hit, cells are taken out
 * of it and it is meshed again.
 */
export class Volume {
  readonly cells: Uint8Array;

  constructor(
    readonly sx: number,
    readonly sy: number,
    readonly sz: number,
  ) {
    this.cells = new Uint8Array(sx * sy * sz);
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
    let n = 0;
    for (const c of this.cells) if (c) n++;
    return n;
  }

  clone(): Volume {
    const v = new Volume(this.sx, this.sy, this.sz);
    v.cells.set(this.cells);
    return v;
  }

  /**
   * Ask a shape about every cell: it is given the cell's middle and what is there now, and gives
   * back what should be there. The whole art of a model is in these shapes.
   */
  shape(f: (x: number, y: number, z: number, was: number) => number): this {
    let i = 0;
    for (let z = 0; z < this.sz; z++)
      for (let y = 0; y < this.sy; y++)
        for (let x = 0; x < this.sx; x++, i++)
          this.cells[i] = f(x + 0.5, y + 0.5, z + 0.5, this.cells[i]!);
    return this;
  }

  /** A box from one corner up to, not with, the other. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number): this {
    for (let z = Math.max(0, z0); z < Math.min(this.sz, z1); z++)
      for (let y = Math.max(0, y0); y < Math.min(this.sy, y1); y++)
        for (let x = Math.max(0, x0); x < Math.min(this.sx, x1); x++)
          this.cells[this.index(x, y, z)] = m;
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
    return this.shape((x, y, z, was) => {
      const p = [x, y, z];
      const u = p[(axis + 1) % 3]! - c1;
      const v = p[(axis + 2) % 3]! - c2;
      return p[axis]! > a && p[axis]! < b && u * u + v * v < r * r ? m : was;
    });
  }

  /** Colour what is already there: only cells that hold something are asked. */
  paint(f: (x: number, y: number, z: number, was: number) => number): this {
    return this.shape((x, y, z, was) => (was ? f(x, y, z, was) : 0));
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

  /** The same thing in coarse, `n` blocks to one: whatever the middle of each lump is made of. */
  coarse(n: number): Volume {
    const v = new Volume(Math.ceil(this.sx / n), Math.ceil(this.sy / n), Math.ceil(this.sz / n));
    const mid = n >> 1;
    return v.shape((x, y, z) => {
      const [a, b, c] = [Math.floor(x) * n, Math.floor(y) * n, Math.floor(z) * n];
      return this.get(a + mid, b + mid, c + mid) || this.get(a, b, c);
    });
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
