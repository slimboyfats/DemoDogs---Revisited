import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Effects } from './effects';

/** What there is to be seen of a leash between two of a side. */

/** How far apart its links are and how big, every other two of them in the colour of the side and white; how much it
 * hangs through in the middle for each block it is shorter than `taut`; how far it swings when something ran into it,
 * and how fast; and how far over the ground it stays at the least. */
const CORD = {
  every: 8.5,
  size: 7,
  less: 5.6,
  taut: 190,
  hangs: 0.1,
  most: 7,
  swings: 11,
  beats: 46,
  over: 5,
} as const;

/** How a leash is just now: its colour, how much of it is out yet, how it trembles and from where. */
export interface Cord {
  readonly m: number;
  readonly out: number;
  readonly shakes: number;
  readonly at: number;
  /** Whoever ran into it there has it drawn so far out. */
  readonly pull: Vec3;
  readonly time: number;
  readonly floor: (x: number, y: number) => number;
}

/** It runs from one place to another, link by link. */
export function cord(
  r: Renderer,
  a: Vec3,
  b: Vec3,
  { m, out, shakes, at, pull, time, floor }: Cord,
): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(dx, dy);
  if (long < 4) return;
  const n = Math.max(2, Math.round(long / CORD.every));
  const way = Math.atan2(dy, dx);
  const [sx, sy] = [-dy / long, dx / long];
  const hangs = Math.min(CORD.most, Math.max(0, CORD.taut - long) * CORD.hangs);
  // all the way there at first, and back soon
  const drawn = Math.max(0, shakes * 2.2 - 1.2);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    if (1 - k > out) continue;
    const bow = 4 * k * (1 - k);
    // the nearer to where it was struck the further it swings
    const swing =
      shakes * shakes * CORD.swings * bow * Math.sin(time * CORD.beats - Math.abs(k - at) * 12);
    const pulled = drawn * Math.min(k / Math.max(0.02, at), (1 - k) / Math.max(0.02, 1 - at));
    const [x, y] = [
      a[0] + dx * k + sx * swing + pull[0] * pulled,
      a[1] + dy * k + sy * swing + pull[1] * pulled,
    ];
    const z = Math.max(a[2] + dz * k - hangs * bow + pull[2] * pulled, floor(x, y) + CORD.over);
    const white = i % 4 > 1;
    r.cubes.add(x, y, z, white ? CORD.less : CORD.size, way, 0, white ? M.white : m, 0.35, 3);
  }
  r.pools.shade(
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    floor((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) + 0.15,
    way,
    long / 2,
    3,
    4,
    0.6,
  );
}

/** It comes off: its links fall where they are. */
export function frays(fx: Effects, a: Vec3, b: Vec3, m: number): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.min(26, Math.round(long / 14));
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    fx.cubes.add({
      x: a[0] + (b[0] - a[0]) * k,
      y: a[1] + (b[1] - a[1]) * k,
      z: a[2] + (b[2] - a[2]) * k,
      vx: (fx.cubes.roll() - 0.5) * 60,
      vy: (fx.cubes.roll() - 0.5) * 60,
      vz: 20 + fx.cubes.roll() * 40,
      size: 5.5,
      life: 0.35 + fx.cubes.roll() * 0.2,
      m: i % 2 ? M.white : m,
      fall: 260,
    });
  }
}
