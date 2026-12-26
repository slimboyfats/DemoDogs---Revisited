import type { Mat4 } from '../engine/math';

/** So much further each way, as a place is not told to the last digit. */
const HAIR = 0.01;

/** What `Turned.row` finds: the first of a row of blocks to look at, and the one after the last. */
export const ROW = new Int32Array(2);

/** What is left of a row, in blocks from its beginning. */
const span = new Float64Array(2);

/** Leave of the row what goes from `least` to `most`: it is at `at` where it begins, and with every
 * block `by` further. */
function keep(at: number, by: number, least: number, most: number): void {
  if (Math.abs(by) < 1e-6) {
    if (at < least - HAIR || at > most + HAIR) span[1] = -1;
    return;
  }
  const a = (least - at) / by;
  const b = (most - at) / by;
  span[0] = Math.max(span[0]!, Math.min(a, b));
  span[1] = Math.min(span[1]!, Math.max(a, b));
}

/**
 * A box that stands upright and is turned any way, for whoever wants no more of a thing than what is in
 * there (`Solid.carve`). A car's hull is an eighth of the ball about it, and a car that drives through a
 * house looks through that a hundred and twenty times a second.
 */
export class Turned {
  /** Its middle, which way it looks, how far it goes that way and across it, its foot and its top. */
  private readonly b = new Float64Array(8);

  at(x: number, y: number, a: number, long: number, wide: number, low: number, top: number): this {
    this.b.set([x, y, Math.cos(a), Math.sin(a), long, wide, low, top]);
    return this;
  }

  /** Say in `ROW` which blocks of the row `j`, `k` of a thing that stands as `m` says may have their
   * middle in it, out of those from `from` up to `to`: one too many now and then, never one too few. */
  row(m: Mat4, j: number, k: number, from: number, to: number): void {
    const { b } = this;
    const v = j + 0.5;
    const w = k + 0.5;
    const c = b[2]!;
    const d = b[3]!;
    const x = m[4]! * v + m[8]! * w + m[12]! - b[0]!;
    const y = m[5]! * v + m[9]! * w + m[13]! - b[1]!;
    span[0] = from;
    span[1] = to;
    keep(m[6]! * v + m[10]! * w + m[14]!, m[2]!, b[6]!, b[7]!);
    keep(x * c + y * d, m[0]! * c + m[1]! * d, -b[4]!, b[4]!);
    keep(x * d - y * c, m[0]! * d - m[1]! * c, -b[5]!, b[5]!);
    // (a block has its middle half a block further on)
    ROW[0] = Math.max(from, Math.floor(span[0]! - 0.5 - HAIR));
    ROW[1] = Math.min(to, Math.ceil(span[1]! + 0.5 + HAIR));
  }
}
