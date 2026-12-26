import type { Area } from '../engine/area';

/**
 * Cans for the tank in rows, one after another along a bow, two in each half of an arena: the ways where
 * there was nothing to do before are the one out of the home and the one back to it. Out one goes along the
 * ground, in a bend one slides through. And home one goes through the air: a row goes up from the ground by
 * the middle, over all that stands about there, and comes down right at the door, as high as a road out of
 * one's own blocks is by then, whichever end that begins at (game/roads.ts). So whoever rides along it has one
 * after another and never runs dry.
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
/** How high they go in the end, and after how many blocks of way they are at two thirds of that: as a road
 * does with a jump before it, down here and where hardly anything pulls. */
export const RISES = { earth: { most: 98, soon: 215 }, moon: { most: 135, soon: 420 } } as const;
type Rises = (typeof RISES)[keyof typeof RISES];
/** The first of those that go up hangs so far along: one has jumped by then. */
const FIRST = 70;
/** How far up those on the ground float. */
const FLOATS = 11;
/** A way is looked at in so many bits. */
const FINE = 256;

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
    const up = rises ? rises.most * (1 - Math.exp(-Math.min(s, all - s) / rises.soon)) : FLOATS;
    cans.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, up: Math.max(FLOATS, up) });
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

/** One that goes up and over. */
export const arch = (from: At, by: At, to: At, rises: Rises = RISES.earth): Row =>
  row(bows(from, by, to), rises);

/** The same in both halves, turned half round. */
export const both = (rows: readonly Row[]): Row[] =>
  rows.flatMap((r) => {
    const cans = r.cans.map(({ x, y, up }) => ({ x: -x, y: -y, up }));
    const { x0, y0, x1, y1 } = r.over;
    return [r, { ...r, cans, over: { x0: -x1, y0: -y1, x1: -x0, y1: -y0 } }];
  });
