import type { Vec3 } from '../engine/math';

/**
 * Where something long has gone: what hangs on it goes the same way after it, piece by piece, as a
 * snake does. It keeps a place every so many blocks, the last ones only.
 */
export class Trail {
  private readonly all: Float32Array;
  private readonly most: number;
  /** Which of them is the newest. */
  private last = 0;
  private now: Vec3 = [0, 0, 0];
  /** How far behind that it is shown, between two steps (`Between`). */
  late = 0;

  constructor(
    private readonly each: number,
    long: number,
  ) {
    this.most = Math.ceil(long / each) + 2;
    this.all = new Float32Array(this.most * 3);
  }

  /** It is there, its nose that way: all of it lies straight out behind that. */
  starts([x, y, z]: Vec3, a: number): void {
    const { most, each } = this;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (let i = 0; i < most; i++) this.put(i, [x - c * each * i, y - s * each * i, z]);
    this.last = 0;
    this.now = [x, y, z];
  }

  private put(i: number, p: Vec3): void {
    // the newest first, the older ones after it
    this.all.set(p, ((((this.last + i) % this.most) + this.most) % this.most) * 3);
  }

  private place(i: number): Vec3 {
    const k = ((this.last + i) % this.most) * 3;
    return [this.all[k]!, this.all[k + 1]!, this.all[k + 2]!];
  }

  /** It is a little further on. */
  goes(p: Vec3): void {
    this.now = p;
    const [x, y, z] = this.place(0);
    if (Math.hypot(p[0] - x, p[1] - y, p[2] - z) < this.each) return;
    this.last = (this.last + this.most - 1) % this.most;
    this.put(0, p);
  }

  /** Where it was so many blocks ago. */
  back(far: number): Vec3 {
    let [x, y, z] = this.now;
    let left = far + this.late;
    const { all, most, last } = this;
    for (let i = 0; i < most; i++) {
      const o = ((last + i) % most) * 3;
      const u = all[o]!;
      const v = all[o + 1]!;
      const w = all[o + 2]!;
      const l = Math.hypot(u - x, v - y, w - z);
      if (l > left) {
        const k = left / l;
        return [x + (u - x) * k, y + (v - y) * k, z + (w - z) * k];
      }
      left -= l;
      x = u;
      y = v;
      z = w;
    }
    return [x, y, z];
  }
}
