import { about, type Area } from '../engine/area';
import { sq } from '../engine/exact';
import { pointsOf } from '../engine/plain';
import { SQUARE } from './ground';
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
