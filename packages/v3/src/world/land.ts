import { PASS } from '../engine/renderer';
import { translation, type Mat4 } from '../engine/math';
import { meshVolume } from '../engine/mesher';
import type { Handle, Renderer } from '../engine/renderer';
import { Volume } from '../engine/volume';

/** Blocks a side of one square of ground, how deep it goes, and the level the road lies on. */
export const SQUARE = 64;
export const DEEP = 28;
export const LEVEL = 12;
/** How many blocks of its neighbours a square is meshed with, for the light along its sides. */
const PAD = 3;

const ROUGH = 4;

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

/**
 * The ground: solid blocks all the way down to the bottom of the deepest hole, kept in squares that
 * are made the first time they are asked for. What a blast takes out of it stays gone.
 */
export class Land {
  private readonly squares = new Map<string, Volume>();
  private readonly drawn = new Map<string, readonly [Handle, Handle]>();

  constructor(private readonly ground: Ground) {}

  /** The blocks of one square, `a` and `b` squares from the middle of the world. */
  square(a: number, b: number): Volume {
    const k = `${a},${b}`;
    let v = this.squares.get(k);
    if (v) return v;
    v = new Volume(SQUARE, SQUARE, DEEP);
    const c: Column = { height: LEVEL, top: 1, under: 1, deep: 1, crust: 3 };
    for (let y = 0; y < SQUARE; y++)
      for (let x = 0; x < SQUARE; x++) {
        this.ground(a * SQUARE + x + 0.5, b * SQUARE + y + 0.5, c);
        const h = Math.min(DEEP, Math.max(1, Math.round(c.height)));
        for (let z = 0; z < h; z++)
          v.cells[v.index(x, y, z)] = z === h - 1 ? c.top : z >= h - c.crust ? c.under : c.deep;
      }
    this.squares.set(k, v);
    return v;
  }

  get(x: number, y: number, z: number): number {
    const a = Math.floor(x / SQUARE);
    const b = Math.floor(y / SQUARE);
    return this.square(a, b).get(x - a * SQUARE, y - b * SQUARE, z);
  }

  /** A square with a rim of its neighbours round it. */
  private rimmed(a: number, b: number): Volume {
    const n = SQUARE + PAD * 2;
    const v = new Volume(n, n, DEEP);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const from = this.square(a + i, b + j);
        const x0 = i < 0 ? SQUARE - PAD : 0;
        const x1 = i > 0 ? PAD : SQUARE;
        const y0 = j < 0 ? SQUARE - PAD : 0;
        const y1 = j > 0 ? PAD : SQUARE;
        for (let z = 0; z < DEEP; z++)
          for (let y = y0; y < y1; y++) {
            const at = from.index(x0, y, z);
            v.cells.set(
              from.cells.subarray(at, at + x1 - x0),
              v.index(PAD + i * SQUARE + x0, PAD + j * SQUARE + y, z),
            );
          }
      }
    return v;
  }

  /** A square in coarse, `ROUGH` blocks to one: enough for what lies about to be lit by. */
  private rough(a: number, b: number): Volume {
    const from = this.square(a, b);
    const n = SQUARE / ROUGH;
    const v = new Volume(n, n, DEEP);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        for (let z = 0; z < DEEP; z++)
          v.cells[v.index(x, y, z)] =
            from.cells[from.index(x * ROUGH + (ROUGH >> 1), y * ROUGH + (ROUGH >> 1), z)]!;
    return v;
  }

  /** Make the square a place is in ready to be drawn. Gives back whether there was work to do. */
  prepare(r: Renderer, a: number, b: number): boolean {
    const k = `${a},${b}`;
    if (this.drawn.has(k)) return false;
    const mesh = meshVolume(this.rimmed(a, b), { pad: PAD, floor: false, look: 3 });
    const rough = meshVolume(this.rough(a, b), { floor: false, look: 0 });
    this.drawn.set(k, [r.upload(mesh, PASS.picture), r.upload(rough, PASS.above)]);
    return true;
  }

  /** Draw the squares within reach of a place, `wide` blocks to the sides and `deep` up and down. */
  draw(r: Renderer, x: number, y: number, wide: number, deep: number): void {
    const lo = (v: number, reach: number): number => Math.floor((v - reach) / SQUARE);
    const hi = (v: number, reach: number): number => Math.floor((v + reach) / SQUARE);
    for (let b = lo(y, deep); b <= hi(y, deep); b++)
      for (let a = lo(x, wide); a <= hi(x, wide); a++) {
        // one that was not made ahead of time is made now
        this.prepare(r, a, b);
        const h = this.drawn.get(`${a},${b}`)!;
        const m = translation(a * SQUARE, b * SQUARE, -LEVEL);
        r.draw(h[0], m);
        r.draw(h[1], spread(m));
      }
  }
}

/** The same place for a coarse square: as high, and `ROUGH` times as wide. */
function spread(m: Mat4): Mat4 {
  const w = m.slice();
  w[0] = w[5] = ROUGH;
  return w;
}
