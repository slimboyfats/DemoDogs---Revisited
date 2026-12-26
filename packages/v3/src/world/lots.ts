import { about, type Area } from '../engine/area';
import { sq } from '../engine/exact';
import { pointsOf } from '../engine/plain';
import { SQUARE } from './ground';
import { looksAt } from './pitch';
import { worldOf, type WorldName } from './worlds';

/**
 * An arena's ground in the pieces it is done in where that comes out the same each time, so that a phone
 * can keep them (work/cellar.ts): all of it as it looks from afar, in strips, and what one sees of it
 * first, where whoever drives stands while a vehicle is picked, in lots of squares.
 */

/** In how many strips the ground is looked over from afar: few enough that none is a trifle, and more
 * than there are builders. */
const STRIPS = 12;
/** So many squares are fetched at a time: with fewer there is more to be asked and answered, with more
 * the page takes in too much at once. */
const LOT = 48;

/** So far beside where one stands it may be looked at from (game/chase.ts), in blocks. */
const ASIDE = 64;

export interface Strip {
  readonly from: number;
  readonly rows: number;
}

export function stripsOf(whole: Area): readonly Strip[] {
  const [, high] = pointsOf(whole);
  const most = Math.ceil(high / STRIPS);
  return Array.from({ length: Math.ceil(high / most) }, (_, k) => ({
    from: k * most,
    rows: Math.min(most, high - k * most),
  }));
}

/** Whether a square is so near to a place that it is ever drawn, where one sees so far. */
export function isNear(a: number, b: number, x: number, y: number, sees: number): boolean {
  const far = sees + SQUARE * 0.75;
  return sq((a + 0.5) * SQUARE - x) + sq((b + 0.5) * SQUARE - y) < far * far;
}

type Where = readonly [a: number, b: number];

/** The squares about where one stands first, a lot after another; none where all of a world is kept. */
export function lotsOf(world: WorldName): readonly (readonly Where[])[] {
  const { arena } = worldOf(world);
  if (!arena?.sees) return [];
  const { x, y } = arena.poses;
  const sees = arena.sees + ASIDE;
  const { x0, y0, x1, y1 } = about(x, y, sees);
  const square = (v: number): number => Math.floor(v / SQUARE);
  const all: Where[] = [];
  for (let b = square(y0); b <= square(y1); b++)
    for (let a = square(x0); a <= square(x1); a++) if (isNear(a, b, x, y, sees)) all.push([a, b]);
  return Array.from({ length: Math.ceil(all.length / LOT) }, (_, k) =>
    all.slice(k * LOT, (k + 1) * LOT),
  );
}

/** How far off the eye is about there, and how much of it one takes in to either side, for each block
 * further off, on a screen that is as wide as any. */
const FROM = 130;
const TAKES_IN = 1.45;
const REACH = SQUARE * 0.71 + 30;

/** Those of them one has in the picture where a vehicle is picked, the nearest first. */
export function inView(world: WorldName): readonly Where[] {
  const { arena } = worldOf(world);
  if (!arena?.sees) return [];
  const { x, y, a, round } = arena.poses;
  const heading = looksAt(a, round);
  const [dx, dy] = [Math.sin(heading), Math.cos(heading)];
  const [ex, ey] = [x - dx * FROM, y - dy * FROM];
  const middle = ([p, q]: Where): readonly [number, number] => [
    (p + 0.5) * SQUARE,
    (q + 0.5) * SQUARE,
  ];
  const far = (w: Where): number => Math.hypot(middle(w)[0] - x, middle(w)[1] - y);
  return lotsOf(world)
    .flat()
    .filter((w) => {
      const [u, v] = [middle(w)[0] - ex, middle(w)[1] - ey];
      const off = u * dx + v * dy;
      return off > -REACH && Math.abs(u * dy - v * dx) < Math.max(0, off) * TAKES_IN + REACH;
    })
    .sort((p, q) => far(p) - far(q));
}
