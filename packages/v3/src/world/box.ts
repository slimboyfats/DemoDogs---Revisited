/** A stretch of floor: its middle, the way its length goes, half its length and half its breadth. */
export class Box {
  private readonly c: number;
  private readonly s: number;

  constructor(
    readonly x: number,
    readonly y: number,
    readonly a: number,
    readonly long: number,
    readonly wide: number,
  ) {
    this.c = Math.cos(a);
    this.s = Math.sin(a);
  }

  /** From one place to another. */
  static between(
    [x0, y0]: readonly [number, number],
    [x1, y1]: readonly [number, number],
    wide: number,
  ): Box {
    const a = Math.atan2(y1 - y0, x1 - x0);
    return new Box((x0 + x1) / 2, (y0 + y1) / 2, a, Math.hypot(x1 - x0, y1 - y0) / 2, wide);
  }

  /** How far a place is from its middle, the way its length goes and across that. */
  along(x: number, y: number): number {
    return (x - this.x) * this.c + (y - this.y) * this.s;
  }

  across(x: number, y: number): number {
    return (y - this.y) * this.c - (x - this.x) * this.s;
  }

  /** The place so far along it and across it. */
  at(u: number, v: number): [number, number] {
    return [this.x + u * this.c - v * this.s, this.y + u * this.s + v * this.c];
  }

  /** How far a place is outside it, less than nothing where it is in it. */
  off(x: number, y: number): number {
    return Math.max(
      Math.abs(this.along(x, y)) - this.long,
      Math.abs(this.across(x, y)) - this.wide,
    );
  }

  /** The same with so much more of it on every side. */
  grown(by: number): Box {
    return new Box(this.x, this.y, this.a, this.long + by, this.wide + by);
  }

  /** Whether there is nothing of another in it. */
  apart(o: Box): boolean {
    const [dx, dy] = [o.x - this.x, o.y - this.y];
    const c = Math.abs(Math.cos(o.a - this.a));
    const s = Math.abs(Math.sin(o.a - this.a));
    return (
      Math.abs(dx * this.c + dy * this.s) > this.long + o.long * c + o.wide * s ||
      Math.abs(dy * this.c - dx * this.s) > this.wide + o.long * s + o.wide * c ||
      Math.abs(dx * o.c + dy * o.s) > o.long + this.long * c + this.wide * s ||
      Math.abs(dy * o.c - dx * o.s) > o.wide + this.long * s + this.wide * c
    );
  }
}
