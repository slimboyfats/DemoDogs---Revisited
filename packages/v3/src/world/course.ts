/**
 * The way a road goes: once round, straights with rounds between them, walked in even steps.
 * Everything beside the road is laid out by it: how far along a place is (`s`) and how far to the
 * left (`d`).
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

const CELL = 64;

/** A corner of the way before it is rounded off: where it is, and how wide the bend goes round it. */
export type Corner = readonly [x: number, y: number, radius: number];

export interface Bend {
  /** Where it begins and ends along the road, and its middle. */
  readonly from: number;
  readonly to: number;
  readonly mid: number;
  readonly radius: number;
  /** 1 to the left, -1 to the right. */
  readonly way: 1 | -1;
  /** How far it goes round, in radians. */
  readonly angle: number;
}

export class Course {
  readonly length: number;
  readonly bends: readonly Bend[];
  private readonly step: number;
  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  private readonly grid = new Map<number, Int32Array>();

  constructor(
    corners: readonly Corner[],
    /** Half the road's width. */
    readonly half: number,
    /** How far from the line places are still told apart from open country. */
    readonly reach = 520,
    /** How far before the first bend the lap begins. */
    lead = 0,
  ) {
    const n = corners.length;
    // straight lines and rounds, walked finely, one after another
    const fine: [number, number][] = [];
    const bends: Bend[] = [];
    const arcs = corners.map(([x, y, r], i) => {
      const [px, py] = corners[(i + n - 1) % n]!;
      const [qx, qy] = corners[(i + 1) % n]!;
      const a = Math.atan2(y - py, x - px);
      const angle = turn(a, Math.atan2(qy - y, qx - x));
      const cut = r * Math.tan(Math.abs(angle) / 2);
      return { x, y, r, a, angle, cut };
    });
    let along = 0;
    let [lx, ly] = [0, 0];
    const go = (x: number, y: number): void => {
      if (fine.length) along += Math.hypot(x - lx, y - ly);
      [lx, ly] = [x, y];
      fine.push([x, y]);
    };
    const line = (x: number, y: number): void => {
      const [fx, fy] = [lx, ly];
      const k = Math.max(1, Math.ceil(Math.hypot(x - fx, y - fy) / 2));
      for (let i = 1; i <= k; i++) go(fx + ((x - fx) * i) / k, fy + ((y - fy) * i) / k);
    };
    const first = arcs[0]!;
    const start = first.cut + lead;
    go(first.x - Math.cos(first.a) * start, first.y - Math.sin(first.a) * start);
    for (const { x, y, r, a, angle, cut } of arcs) {
      line(x - Math.cos(a) * cut, y - Math.sin(a) * cut);
      const way = angle > 0 ? 1 : -1;
      const from = along;
      const cx = lx - Math.sin(a) * r * way;
      const cy = ly + Math.cos(a) * r * way;
      const k = Math.ceil((Math.abs(angle) * r) / 2);
      for (let i = 1; i <= k; i++) {
        const t = a + (angle * i) / k;
        go(cx + Math.sin(t) * r * way, cy - Math.cos(t) * r * way);
      }
      bends.push({
        from,
        to: along,
        mid: (from + along) / 2,
        radius: r,
        way,
        angle: Math.abs(angle),
      });
    }
    line(...fine[0]!);
    this.length = along;
    this.bends = bends;
    // then in even steps, as many as make a whole lap
    const steps = Math.round(along / 8);
    this.step = along / steps;
    this.xs = new Float64Array(steps);
    this.ys = new Float64Array(steps);
    let gone = 0;
    let at = 0;
    for (let i = 1; i < fine.length && at < steps; i++) {
      const [px, py] = fine[i - 1]!;
      const [x, y] = fine[i]!;
      const l = Math.hypot(x - px, y - py);
      while (at < steps && at * this.step <= gone + l) {
        const t = l ? (at * this.step - gone) / l : 0;
        this.xs[at] = px + (x - px) * t;
        this.ys[at] = py + (y - py) * t;
        at++;
      }
      gone += l;
    }
    this.sort(reach);
  }

  /** Note for every square of country which steps of the line can be the nearest to a place in it. */
  private sort(reach: number): void {
    const { xs, ys } = this;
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
    for (const [k, l] of grid) {
      const [a, b] = unkey(k);
      const mx = (a + 0.5) * CELL;
      const my = (b + 0.5) * CELL;
      let best = Infinity;
      const ds = l.map((i) => Math.hypot(xs[i]! - mx, ys[i]! - my));
      for (const d of ds) best = Math.min(best, d);
      this.grid.set(
        k,
        Int32Array.from(l.filter((_, i) => ds[i]! <= best + CELL * 1.42 + this.step)),
      );
    }
  }

  /** A place along the lap brought back into it, 0 to its length. */
  wrap(s: number): number {
    const t = s % this.length;
    return t < 0 ? t + this.length : t;
  }

  /** How far it is from one place along the lap on to another, the short way: behind is below 0. */
  gap(from: number, to: number): number {
    const d = this.wrap(to - from);
    return d > this.length / 2 ? d - this.length : d;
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
    const n = xs.length;
    for (let k = step - 1; k <= step; k++) {
      const i = (k + n) % n;
      const j = (i + 1) % n;
      const ex = xs[j]! - xs[i]!;
      const ey = ys[j]! - ys[i]!;
      const px = x - xs[i]!;
      const py = y - ys[i]!;
      const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey)));
      const qx = px - ex * t;
      const qy = py - ey * t;
      const d = qx * qx + qy * qy;
      if (d >= best) continue;
      best = d;
      out.s = (i + t) * this.step;
      out.d = Math.sqrt(d) * (ex * py - ey * px < 0 ? -1 : 1);
    }
    return best < this.reach * this.reach ? out : null;
  }

  /** The place `s` along the line and `d` to its left, and the way the road goes there. */
  stand(s: number, d = 0): Stand {
    const n = this.xs.length;
    const f = this.wrap(s) / this.step;
    const i = Math.floor(f) % n;
    const j = (i + 1) % n;
    const t = f - Math.floor(f);
    // the way it goes is taken over a few steps, so that what drives by it turns evenly
    const a = this.way(i) + turn(this.way(i), this.way(j)) * t;
    const x = this.xs[i]! + (this.xs[j]! - this.xs[i]!) * t;
    const y = this.ys[i]! + (this.ys[j]! - this.ys[i]!) * t;
    return { x: x - Math.sin(a) * d, y: y + Math.cos(a) * d, a };
  }

  /** How sharply the road bends at `s`, in radians a block, more than nothing to the left. */
  bend(s: number): number {
    const i = Math.round(this.wrap(s) / this.step);
    return turn(this.way(i - 2), this.way(i + 2)) / (4 * this.step);
  }

  private way(i: number): number {
    const n = this.xs.length;
    const a = (i - 1 + 2 * n) % n;
    const b = (i + 1 + n) % n;
    return Math.atan2(this.ys[b]! - this.ys[a]!, this.xs[b]! - this.xs[a]!);
  }
}

const key = (a: number, b: number): number => (a + 4096) * 8192 + (b + 4096);
const unkey = (k: number): [number, number] => [Math.floor(k / 8192) - 4096, (k % 8192) - 4096];

/** The short way round from one direction to another. */
export function turn(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}
