/**
 * The way a road goes: a smooth line through a few points, walked in even steps. Everything beside
 * the road is laid out by it: how far along a place is (`s`) and how far to the left (`d`).
 */
export interface Place {
  /** How far along the line, in blocks. */
  s: number;
  /** How far to the left of it; to the right is below nothing. */
  d: number;
}

export interface Stand {
  readonly x: number;
  readonly y: number;
  /** The way the road goes there, in radians. */
  readonly a: number;
}

const STEP = 8;
const CELL = 64;

export class Course {
  readonly length: number;
  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  private readonly grid = new Map<number, Int32Array>();

  constructor(
    points: readonly (readonly [number, number])[],
    /** Half the road's width. */
    readonly half: number,
    /** How far from the line places are still told apart from open country. */
    readonly reach = 420,
  ) {
    // a line that passes through every point (Catmull-Rom), walked finely, then in even steps
    const fine: [number, number][] = [];
    const at = (i: number): readonly [number, number] => {
      if (i < 0) return mirror(points[0]!, points[1]!);
      if (i >= points.length) return mirror(points.at(-1)!, points.at(-2)!);
      return points[i]!;
    };
    for (let i = 0; i + 1 < points.length; i++)
      for (let k = 0; k < 64; k++) {
        const t = k / 64;
        const p = [0, 1].map((c) => {
          const [a, b, e, f] = [at(i - 1)[c]!, at(i)[c]!, at(i + 1)[c]!, at(i + 2)[c]!];
          return (
            b + 0.5 * t * (e - a + t * (2 * a - 5 * b + 4 * e - f + t * (3 * (b - e) + f - a)))
          );
        });
        fine.push([p[0]!, p[1]!]);
      }
    fine.push([...points.at(-1)!]);
    const xs = [fine[0]![0]];
    const ys = [fine[0]![1]];
    let left = STEP;
    for (let i = 1; i < fine.length; i++) {
      let [x, y] = fine[i - 1]!;
      const [tx, ty] = fine[i]!;
      let l = Math.hypot(tx - x, ty - y);
      while (l >= left) {
        x += ((tx - x) * left) / l;
        y += ((ty - y) * left) / l;
        l -= left;
        left = STEP;
        xs.push(x);
        ys.push(y);
      }
      left -= l;
    }
    this.xs = Float64Array.from(xs);
    this.ys = Float64Array.from(ys);
    this.length = (xs.length - 1) * STEP;
    const r = Math.ceil(reach / CELL);
    const grid = new Map<number, number[]>();
    xs.forEach((x, i) => {
      const cx = Math.floor(x / CELL);
      const cy = Math.floor(ys[i]! / CELL);
      for (let b = cy - r; b <= cy + r; b++)
        for (let a = cx - r; a <= cx + r; a++) {
          const k = key(a, b);
          const l = grid.get(k);
          if (l) l.push(i);
          else grid.set(k, [i]);
        }
    });
    // each square keeps only the steps that can be the nearest to some place in it
    for (const [k, l] of grid) {
      const [a, b] = unkey(k);
      const mx = (a + 0.5) * CELL;
      const my = (b + 0.5) * CELL;
      let best = Infinity;
      const ds = l.map((i) => Math.hypot(xs[i]! - mx, ys[i]! - my));
      for (const d of ds) best = Math.min(best, d);
      this.grid.set(k, Int32Array.from(l.filter((_, i) => ds[i]! <= best + CELL * 1.42 + STEP)));
    }
  }

  /** The nearest place on the line, or null where the road is out of reach. */
  near(x: number, y: number, out: Place = { s: 0, d: 0 }): Place | null {
    const l = this.grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (!l) return null;
    const { xs, ys } = this;
    // the nearest step first, then the exact place on the piece before it or after it
    let step = 0;
    let best = Infinity;
    for (let k = 0; k < l.length; k++) {
      const i = l[k]!;
      const px = x - xs[i]!;
      const py = y - ys[i]!;
      const d = px * px + py * py;
      if (d < best) {
        best = d;
        step = i;
      }
    }
    best = Infinity;
    for (let i = Math.max(0, step - 1); i <= step && i + 1 < xs.length; i++) {
      const ex = xs[i + 1]! - xs[i]!;
      const ey = ys[i + 1]! - ys[i]!;
      const px = x - xs[i]!;
      const py = y - ys[i]!;
      const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (STEP * STEP)));
      const qx = px - ex * t;
      const qy = py - ey * t;
      const d = qx * qx + qy * qy;
      if (d >= best) continue;
      best = d;
      out.s = (i + t) * STEP;
      out.d = Math.sqrt(d) * (ex * py - ey * px < 0 ? -1 : 1);
    }
    return best < this.reach * this.reach ? out : null;
  }

  /** The place `s` along the line and `d` to its left, and the way the road goes there. */
  stand(s: number, d = 0): Stand {
    const n = this.xs.length;
    const f = Math.min(Math.max(s / STEP, 0), n - 1.001);
    const i = Math.floor(f);
    const t = f - i;
    // the way it goes is taken over a few steps, so that what drives by it turns evenly
    const a = this.way(i) + turn(this.way(i), this.way(i + 1)) * t;
    const x = this.xs[i]! + (this.xs[i + 1]! - this.xs[i]!) * t;
    const y = this.ys[i]! + (this.ys[i + 1]! - this.ys[i]!) * t;
    return { x: x - Math.sin(a) * d, y: y + Math.cos(a) * d, a };
  }

  /** How sharply the road bends at `s`, in radians a block, more than nothing to the left. */
  bend(s: number): number {
    const i = Math.min(Math.max(Math.round(s / STEP), 0), this.xs.length - 1);
    return turn(this.way(i - 2), this.way(i + 2)) / (4 * STEP);
  }

  private way(i: number): number {
    const n = this.xs.length - 1;
    const a = Math.max(0, Math.min(n - 1, i - 1));
    const b = Math.min(n, Math.max(a + 1, i + 1));
    return Math.atan2(this.ys[b]! - this.ys[a]!, this.xs[b]! - this.xs[a]!);
  }
}

const key = (a: number, b: number): number => (a + 4096) * 8192 + (b + 4096);
const unkey = (k: number): [number, number] => [Math.floor(k / 8192) - 4096, (k % 8192) - 4096];

const mirror = (
  a: readonly [number, number],
  b: readonly [number, number],
): readonly [number, number] => [2 * a[0] - b[0], 2 * a[1] - b[1]];

/** The short way round from one direction to another. */
export function turn(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}
