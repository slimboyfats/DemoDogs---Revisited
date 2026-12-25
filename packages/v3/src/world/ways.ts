/** A way laid over open ground from one thing to the next. */
export interface Way {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Half as wide as it is, and how far to the side it swings on its way, to the left if that is more
   * than nothing. */
  readonly half: number;
  readonly bow: number;
}

interface Laid {
  readonly way: Way;
  /** Which way it goes, and how far. */
  readonly ux: number;
  readonly uy: number;
  readonly long: number;
}

/**
 * Ways from thing to thing: only painted, like all that lies on the ground of an arena, but they lead
 * the eye over a wide open pitch to what there is to be had at their ends.
 */
export class Ways {
  private readonly all: readonly Laid[];
  /** What `on` told last: how far along that way it is, and how far to the side of its middle. */
  along = 0;
  off = 0;
  half = 0;

  constructor(ways: readonly Way[]) {
    this.all = ways.map((way) => {
      const [x, y] = [way.to[0] - way.from[0], way.to[1] - way.from[1]];
      const long = Math.hypot(x, y);
      return { way, ux: x / long, uy: y / long, long };
    });
  }

  /** Whether a place is on one of them, or no further than `beside` from its edge. */
  on(x: number, y: number, beside = 0): boolean {
    for (const { way, ux, uy, long } of this.all) {
      const { from, half, bow } = way;
      const [u, v] = [x - from[0], y - from[1]];
      const along = u * ux + v * uy;
      if (along < 0 || along > long) continue;
      const t = along / long;
      const off = v * ux - u * uy - bow * 4 * t * (1 - t);
      if (Math.abs(off) > half + beside) continue;
      [this.along, this.off, this.half] = [along, off, half];
      return true;
    }
    return false;
  }
}
