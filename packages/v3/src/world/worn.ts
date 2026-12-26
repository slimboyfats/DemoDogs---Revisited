import type { Area } from '../engine/area';
import type { Mat4 } from '../engine/math';

/**
 * Where a thing looks another way than its picture does, as blocks went out of it since: from the first
 * of them to the last each way, in blocks of its own. What is kept of the world about it (engine/kept.ts)
 * is made anew where that is, and not all round a house that lost a doorpost.
 */
export class Worn {
  private readonly from = [Infinity, Infinity, Infinity];
  private readonly to = [-Infinity, -Infinity, -Infinity];

  /** Whether it is nowhere at all. */
  get none(): boolean {
    return !(this.from[0]! < this.to[0]!);
  }

  /** There as well: from one block to the one after the last. */
  at(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    const { from, to } = this;
    if (x0 < from[0]!) from[0] = x0;
    if (y0 < from[1]!) from[1] = y0;
    if (z0 < from[2]!) from[2] = z0;
    if (x1 > to[0]!) to[0] = x1;
    if (y1 > to[1]!) to[1] = y1;
    if (z1 > to[2]!) to[2] = z1;
  }

  /** What it is by now, which is not told again. */
  taken(): Worn {
    const { from, to } = this;
    const w = new Worn();
    w.at(from[0]!, from[1]!, from[2]!, to[0]!, to[1]!, to[2]!);
    from.fill(Infinity);
    to.fill(-Infinity);
    return w;
  }

  /** The stretch of the ground that is over, of a thing that `m` puts where it is, and how high it goes. */
  over(m: Mat4): { floor: Area; top: number } {
    const { from, to } = this;
    const [a, b, c] = from.map((v, i) => (v + to[i]!) / 2) as [number, number, number];
    const [u, v, w] = from.map((v, i) => (to[i]! - v) / 2) as [number, number, number];
    const mid = (i: number): number => m[i]! * a + m[i + 4]! * b + m[i + 8]! * c + m[i + 12]!;
    const far = (i: number): number =>
      Math.abs(m[i]!) * u + Math.abs(m[i + 4]!) * v + Math.abs(m[i + 8]!) * w;
    return {
      floor: {
        x0: mid(0) - far(0),
        y0: mid(1) - far(1),
        x1: mid(0) + far(0),
        y1: mid(1) + far(1),
      },
      top: mid(2) + far(2),
    };
  }
}
