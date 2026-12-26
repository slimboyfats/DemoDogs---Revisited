import type { Area } from '../engine/area';

/**
 * Cans for the tank in rows, one after another along a bow, two in each half of an arena: the ways where
 * there was nothing to do before are the one out of the home and the one back to it. Out one goes along the
 * ground: right behind the last of what stands before the door for everybody to smash, straight before the
 * nose, and in a bow so wide (that of a circle of 1,000 blocks or more) that a car on a boost has nearly all of
 * them, late as the thumb at it is. At first they began beside those things and turned off as sharply as a car
 * can: nine out of ten who came out drove past them, and who did turn in had three of nine. And home one goes
 * through the air: a row goes up from the ground by the middle, over all that stands about there, and comes
 * down right at the door, as high all along as one is on a road out of one's own blocks (game/roads.ts). So
 * whoever rides along it has one after another and never runs dry.
 */

/** One of them: where it hangs, and how far over the ground. */
export interface Can {
  readonly x: number;
  readonly y: number;
  readonly up: number;
}

export interface Row {
  readonly cans: readonly Can[];
  /** Whether it goes up there. */
  readonly high: boolean;
  /** All the ground it is over. */
  readonly over: Area;
}

type At = readonly [x: number, y: number];

/** How far apart they hang, on the ground and up there. */
const APART = { low: 92, high: 96 } as const;
/** The first and the last of those that go up hang so far from its ends: one has jumped by then. */
const FIRST = 70;
/** How high they go, by how whoever rides along them does with a road under them (game/roads.ts), down here and
 * where hardly anything pulls. By the middle it goes up from `first`, less and less, two thirds of what is left up
 * to `most` in `soon` blocks of way; at the door it comes down to `last`, by `steep` with each block. */
export const RISES = {
  earth: { first: 53, most: 110, soon: 270, last: 66, steep: 0.155 },
  moon: { first: 48, most: 162, soon: 370, last: 60, steep: 0.21 },
} as const;
type Rises = (typeof RISES)[keyof typeof RISES];
/** How far up those on the ground float. */
const FLOATS = 11;
/** A way is looked at in so many bits. */
const FINE = 256;

/** How high one hangs that is so far from the last one at the door and so far from the first by the middle. */
const rides = (door: number, middle: number, r: Rises): number =>
  Math.min(r.last + door * r.steep, r.most - (r.most - r.first) * Math.exp(-middle / r.soon));

function row(way: (t: number) => At, rises?: Rises): Row {
  const at: At[] = [];
  const far = [0];
  for (let i = 0; i <= FINE; i++) {
    at.push(way(i / FINE));
    if (!i) continue;
    const [[x0, y0], [x1, y1]] = [at[i - 1]!, at[i]!];
    far.push(far[i - 1]! + Math.hypot(x1 - x0, y1 - y0));
  }
  const all = far[FINE]!;
  const from = rises ? FIRST : 0;
  const n = Math.round((all - from * 2) / (rises ? APART.high : APART.low));
  const cans: Can[] = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const s = from + ((all - from * 2) * k) / n;
    while (i < FINE - 1 && far[i + 1]! < s) i++;
    const t = (s - far[i]!) / (far[i + 1]! - far[i]!);
    const [[x0, y0], [x1, y1]] = [at[i]!, at[i + 1]!];
    const up = rises ? rides(s - from, all - s - from, rises) : FLOATS;
    cans.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, up });
  }
  const [xs, ys] = [cans.map((c) => c.x), cans.map((c) => c.y)];
  const over = {
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
  };
  return { cans, high: rises !== undefined, over };
}

/** From one place to another, drawn towards a third on the way. */
const bows =
  ([ax, ay]: At, [bx, by]: At, [cx, cy]: At) =>
  (t: number): At => {
    const u = 1 - t;
    return [u * u * ax + 2 * u * t * bx + t * t * cx, u * u * ay + 2 * u * t * by + t * t * cy];
  };

/** A bend on the ground. */
export const bend = (from: At, by: At, to: At): Row => row(bows(from, by, to));

/** One that goes up and over, `from` the door to the middle. */
export const arch = (from: At, by: At, to: At, rises: Rises = RISES.earth): Row =>
  row(bows(from, by, to), rises);

/** The same in both halves, turned half round. */
export const both = (rows: readonly Row[]): Row[] =>
  rows.flatMap((r) => {
    const cans = r.cans.map(({ x, y, up }) => ({ x: -x, y: -y, up }));
    const { x0, y0, x1, y1 } = r.over;
    return [r, { ...r, cans, over: { x0: -x1, y0: -y1, x1: -x0, y1: -y0 } }];
  });
