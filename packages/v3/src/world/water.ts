import type { Area } from '../engine/area';
import { sq } from '../engine/exact';
import { SURFACE } from '../engine/water';
import { dice, waves } from '../models/kit';
import { LEVEL, type Patch } from './ground';

/**
 * The water of a world: lakes and the streams between them. It stands equally high everywhere, a
 * little under the road's level, so all there is to know of it is where it is; how deep it is comes
 * from the ground under it, and a hole dug beside it fills up. Where a stream goes over the road
 * there is a ford: the road dips, its bed is laid with stones, and one drives through.
 */

/** One of the rounds a lake is made of. */
export interface Round {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}
/** A stream, from place to place, half so wide there. */
export type Stream = readonly (readonly [x: number, y: number, half: number])[];

export { SURFACE };

/** How far out from the shore a place is still told apart from dry land. */
const FAR = 64;
/** How far from the shore a hole fills with water. */
const SEEPS = 26;
/** How softly one piece of water goes over into the next. */
const SOFT = 26;
/** Blocks from one step of a stream to the next. */
const STEP = 8;

interface Step {
  readonly x: number;
  readonly y: number;
  readonly half: number;
  /** How far down the stream it is, and which way that goes. */
  readonly s: number;
  readonly ux: number;
  readonly uy: number;
}

/** What is known of the water in a stretch of country, a number a column: how far in from the shore
 * a place is, below 0 where it is dry; how far down a stream and how far to its left; and how much
 * it is a stream there and no lake, 0 to 1. */
export class Reaches {
  readonly inside: Float32Array;
  readonly along: Float32Array;
  readonly aside: Float32Array;
  readonly runs: Float32Array;

  constructor(readonly n: number) {
    const row = (): Float32Array => new Float32Array(n * n);
    [this.inside, this.along, this.aside, this.runs] = [row(), row(), row(), row()];
  }
}

export class Waters {
  private readonly steps: readonly Step[];
  private readonly one = new Reaches(1);
  // what of it may matter in the stretch last asked about
  private rounds: Round[] = [];
  private some: Step[] = [];

  constructor(
    readonly lakes: readonly Round[],
    readonly streams: readonly Stream[],
  ) {
    this.steps = streams.flatMap(walked);
  }

  /** The stretch of country all of it lies in. */
  get about(): Area {
    const all = [...this.lakes, ...this.steps.map(({ x, y, half }) => ({ x, y, r: half }))];
    const least = (f: (l: Round) => number): number => all.reduce((a, l) => Math.min(a, f(l)), 1e9);
    return {
      x0: least((l) => l.x - l.r) - SOFT,
      y0: least((l) => l.y - l.r) - SOFT,
      x1: -least((l) => -l.x - l.r) + SOFT,
      y1: -least((l) => -l.y - l.r) + SOFT,
    };
  }

  /** Look over a stretch of `n` columns a side from a place. It says whether any of it is near. */
  over(x0: number, y0: number, n: number, out: Reaches): boolean {
    const half = n / 2;
    const [mx, my] = [x0 + half, y0 + half];
    const far = half * 1.42 + FAR + 16;
    this.rounds = this.lakes.filter((l) => sq(l.x - mx) + sq(l.y - my) < sq(l.r + far));
    this.some = this.steps.filter((l) => sq(l.x - mx) + sq(l.y - my) < sq(l.half + far));
    if (!this.rounds.length && !this.some.length) return false;
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k++) this.at(x0 + i + 0.5, y0 + j + 0.5, out, k);
    return true;
  }

  /** How far in from the shore a place is, below 0 where it is dry. */
  inside(x: number, y: number): number {
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    return this.over(cx, cy, 1, this.one) ? this.one.inside[0]! : -FAR;
  }

  /** Whether what lies lower than the water stands does fill up so far in from the shore. */
  wet(inside: number): boolean {
    return inside > -SEEPS;
  }

  private at(x: number, y: number, out: Reaches, k: number): void {
    // no shore is as round as it is drawn
    const rough = (waves(x / 41, y / 41, 71) - 0.5) * 22 + (waves(x / 12, y / 12, 72) - 0.5) * 6;
    let lake = -1e3;
    for (const l of this.rounds) {
      const d = l.r - Math.sqrt(sq(l.x - x) + sq(l.y - y));
      lake = joined(lake, d);
    }
    let best = Infinity;
    let at: Step | null = null;
    for (const l of this.some) {
      // the nearest step, a wide one counting as nearer
      const d = Math.sqrt(sq(l.x - x) + sq(l.y - y)) - l.half;
      if (d < best) [best, at] = [d, l];
    }
    let stream = -1e3;
    if (at) {
      const [px, py] = [x - at.x, y - at.y];
      out.along[k] = at.s + px * at.ux + py * at.uy;
      const aside = py * at.ux - px * at.uy;
      out.aside[k] = aside;
      stream = at.half - Math.abs(aside);
      // past its last step there is no more of it
      const on = Math.abs(px * at.ux + py * at.uy);
      if (on > STEP) stream = Math.min(stream, STEP + at.half - on);
    }
    out.runs[k] = at ? Math.min(1, Math.max(0, 0.5 + (stream - lake) / 30)) : 0;
    const some = at && at.half < 30 ? 0.55 : 1;
    out.inside[k] = Math.max(-FAR, joined(lake, stream) + rough * (at && stream > lake ? some : 1));
  }
}

/** The water under a lake that is frozen over: there is none to be seen but in its holes, and those
 * all fill up. */
export class Under extends Waters {
  constructor() {
    super([], []);
  }

  override over(x0: number, y0: number, n: number, out: Reaches): boolean {
    out.inside.fill(-1);
    for (const row of [out.along, out.aside, out.runs]) row.fill(0);
    return true;
  }

  override inside(): number {
    return -1;
  }
}

/** The further in of two, a little further still where they are alike: no corner between them. */
function joined(a: number, b: number): number {
  const h = Math.max(0, SOFT - Math.abs(a - b));
  return Math.max(a, b) + (h * h) / (4 * SOFT);
}

/** A stream in even steps, bent softly through all its places. */
function walked(way: Stream): Step[] {
  const fine: [number, number, number][] = [];
  for (let i = 0; i + 1 < way.length; i++) {
    const [p, a, b, q] = [way[i - 1] ?? way[i]!, way[i]!, way[i + 1]!, way[i + 2] ?? way[i + 1]!];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = (c: 0 | 1 | 2): number =>
        0.5 *
        (2 * a[c] +
          (b[c] - p[c]) * t +
          (2 * p[c] - 5 * a[c] + 4 * b[c] - q[c]) * t * t +
          (3 * a[c] - p[c] - 3 * b[c] + q[c]) * t * t * t);
      fine.push([f(0), f(1), f(2)]);
    }
  }
  const steps: Step[] = [];
  let s = 0;
  let next = 0;
  for (let i = 1; i < fine.length; i++) {
    const [px, py] = fine[i - 1]!;
    const [x, y, half] = fine[i]!;
    const l = Math.hypot(x - px, y - py) || 1;
    s += l;
    if (s < next) continue;
    next += STEP;
    steps.push({ x, y, half, s, ux: (x - px) / l, uy: (y - py) / l });
  }
  return steps;
}

/** What a world's water lies in. */
export interface Bed {
  /** The shore, in two kinds, and how wide it is on the whole. */
  readonly shore: readonly [number, number];
  readonly wide: number;
  /** The bottom, where it is shallow and where it is deep, and the stones that lie on it. */
  readonly bottom: readonly [number, number];
  readonly stones: readonly [number, number];
  /** What the road is laid with where it goes through. */
  readonly ford: readonly [number, number];
}

/** How deep the bed lies at the most, under the water; and how deep the road goes in a ford. */
const DEEPEST = 8;
const FORD = 3;
/** How far before a ford the road begins to go down. */
const DIPS = 34;

/**
 * Lay the bed of the water in one column of a patch, or the shore beside it: `inside` blocks in from
 * where it ends, `off` blocks from the road's edge.
 */
export function lay(
  p: Patch,
  k: number,
  x: number,
  y: number,
  inside: number,
  off: number,
  b: Bed,
): void {
  const roll = dice(x, y, 61);
  const { height } = p;
  if (off < 0) {
    if (inside < -DIPS) return;
    const down = Math.min(FORD, inside < 0 ? 1 : 2 + Math.floor((inside + roll * 2) / 9));
    height[k] = LEVEL - down;
    // stones as wide as a hand, laid across the way
    const row = Math.floor(y / 9);
    const own = dice(Math.floor((x + (row & 1) * 7) / 14), row, 62);
    if (inside < -9 + own * 13) return;
    const seam = y - row * 9 < 1 || (((x + (row & 1) * 7) % 14) + 14) % 14 < 1;
    p.top[k] = seam ? b.stones[1] : own > 0.55 ? b.ford[0] : b.ford[1];
    p.shade[k] = seam ? 3 : 5 + own * 6 + roll * 3;
    p.under[k] = b.ford[1];
    return;
  }
  // near the road it is no deeper than on it
  const most = Math.min(DEEPEST, FORD + off * 0.12);
  if (inside >= 0) {
    const deep = Math.min(most, 1.4 + inside * 0.24 + (waves(x / 15, y / 15, 63) - 0.5) * 2.4);
    height[k] = LEVEL - 1 - Math.max(1, Math.round(deep));
    const t = deep / DEEPEST + (waves(x / 21, y / 21, 64) - 0.5) * 0.5 + (roll - 0.5) * 0.16;
    p.top[k] = t > 0.52 ? b.bottom[1] : b.bottom[0];
    p.shade[k] = 4 + waves(x / 6, y / 6, 65) * 6 + roll * 3;
    // stones on it, two by two
    const stone = dice(Math.floor(x / 2), Math.floor(y / 2), 66);
    if (stone > 0.955) {
      p.top[k] = b.stones[stone > 0.98 ? 1 : 0];
      height[k]!++;
      p.shade[k] = 5 + roll * 6;
    }
    p.under[k] = b.bottom[1];
    p.crust[k] = 3;
    return;
  }
  const out = -inside;
  height[k] = Math.min(height[k]!, LEVEL - 1 + Math.floor(out * 0.2 + roll * 0.4));
  const wide = b.wide * (0.45 + 1.1 * waves(x / 24, y / 24, 67)) + (roll - 0.5) * 3;
  if (out > wide) return;
  p.top[k] = waves(x / 9, y / 9, 68) + (out / wide) * 0.4 > 0.72 ? b.shore[1] : b.shore[0];
  p.under[k] = b.shore[1];
  p.crust[k] = 4;
  // wet at its edge
  p.shade[k] = Math.min(15, 3 + out * 1.5 + waves(x / 5, y / 5, 69) * 4 + roll * 2);
}
