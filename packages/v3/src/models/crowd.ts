import { HOLDS, SHIRTS } from '../engine/cheers';
import { joined, type Placed } from '../engine/joined';
import { M } from '../engine/materials';
import { meshVolume, type Mesh } from '../engine/mesher';
import type { Crowd } from '../engine/shaped';
import { Volume } from '../engine/volume';
import { dice, within } from './kit';
import type { DogLook } from './dog';
import { BENCHES, FANS, seat, STAND } from './trackside';

/**
 * Who sits in the stands. Near by each of them is a model of its own (`fan`); from afar all those of
 * one stand are one mesh beside the stand's: dogs of a few boxes each, made for that, as the big ones
 * cut smaller are nothing but specks. As each knows its own number they hop one by one, and a wave can
 * go through them (engine/cheers.ts).
 */
export interface Seated {
  /** The middle of it, from the front left corner of what it sits on, in usual blocks. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Which of the looks there are, and the shirt, if not the one that goes with that. */
  readonly look: number;
  readonly shirt?: number;
  readonly up: boolean;
  /** A number of its own, 0 to 1. */
  readonly own: number;
}

/** How many looks people in the crowd have, and with those who are in the colours of the two homes. */
export const LOOKS = 10;
export const DRESSED = LOOKS + HOLDS.length * FANS.length;
/** Which of them somebody of the look `look` has who holds with one of the homes. */
export const holding = (look: number, home: 0 | 1): number =>
  LOOKS + home * FANS.length + (look % FANS.length);
/** What the `i`th of them is like, and the shirt that goes with it. */
export function dressed(i: number): readonly [DogLook, number] {
  const k = i - LOOKS;
  const dog = FANS[(k < 0 ? i : k) % FANS.length]!;
  return [dog, k < 0 ? SHIRTS[i % SHIRTS.length]! : HOLDS[Math.floor(k / FANS.length)]!];
}

/** Everyone on a grandstand: how far along it they are is `u`, as if it was as long at its back as in
 * front. */
export interface Place extends Omit<Seated, 'x' | 'shirt'> {
  readonly u: number;
  /** Whether they hold with the home at their end. */
  readonly home: boolean;
}
/** How many of them do. */
const TRUE = 0.66;
export const SEATS: readonly Place[] = Array.from({ length: STAND.rows }, (_, row) =>
  // between the ways up, and as many as have room side by side
  BENCHES.flatMap(([from, to], part) => {
    const n = Math.floor((to - from) / 13);
    return Array.from({ length: n }, (_, i): Place | null => {
      const at = i + part * 7;
      if (dice(at, row, 11) > 0.92) return null;
      const u = from + ((i + 0.5) * (to - from)) / n;
      const { y, z } = seat(row);
      const look = Math.floor(dice(at, row, 21) * LOOKS);
      const home = dice(at, row, 41) < TRUE;
      // (the number of whoever does says which shirt goes with their look)
      const k = SHIRTS.length;
      const any = dice(at, row, 31);
      const own = home ? (Math.floor(any * 28) * k + (look % k) + 0.5) / 254 : any;
      return { u, y: y - 3, z, look, up: own > 0.55, own, home };
    });
  }),
)
  .flat()
  .filter((s) => s !== null);

/** How far from its middle that is, `y` behind the front of a stand. `r`: it is one of those that are
 * broader at the back, its front so far from the middle they stand round. */
export const along = (u: number, y: number, r = 0): number =>
  (u - STAND.long / 2) * (r ? 1 + y / r : 1);

/** One of them, 6 blocks broad and 9 high: legs and shirt, a head with a muzzle and eyes, ears down
 * its sides. It looks to where y is less; its middle is at 3, 3. */
function whole(look: number, shirt: number, up: boolean): Volume {
  const { fur, mask, ears } = FANS[look % FANS.length]!;
  const v = new Volume(6, 5, 9);
  v.box(1, 2, 0, 5, 4, 2, M.denim).box(1, 2, 2, 5, 4, 5, shirt);
  v.box(1, 1, 5, 5, 5, 8, fur).box(2, 0, 5, 4, 1, 6, mask).box(2, 1, 7, 4, 5, 8, mask);
  for (const x of [1, 4]) v.set(x, 1, 6, M.black);
  for (const x of [0, 5]) {
    if (up) v.box(x, 2, 3, x + 1, 4, 8, shirt).box(x, 2, 8, x + 1, 4, 9, fur);
    else v.box(x, 2, 2, x + 1, 4, 4, shirt).box(x, 2, 5, x + 1, 4, 8, ears);
  }
  return v;
}

/** The same for one who is a dozen points high in the picture, or two: one box with all of that painted
 * on it, eyes and all, as it costs nothing what the side of a box looks like. */
function painted(look: number, shirt: number): Volume {
  const { fur, mask, ears } = FANS[look % FANS.length]!;
  return new Volume(6, 5, 9).shape((x, y, z) => {
    if (!within(y, 1, 4)) return 0;
    if (z < 5) return z < 2 ? M.denim : shirt;
    if (z < 8 && !within(x, 1, 5)) return ears;
    if (y > 2 || z > 8) return fur;
    const eyes = within(z, 6, 7);
    return within(x, 2, 4) ? (eyes ? fur : mask) : eyes ? M.black : fur;
  });
}

/** And for one so far off that there is nothing but a head on a shirt, and some air to the next. */
function mere(look: number, shirt: number): Volume {
  const { fur } = FANS[look % FANS.length]!;
  return new Volume(6, 5, 9).box(0, 1, 0, 5, 4, 5, shirt).box(0, 1, 5, 5, 4, 9, fur);
}

/** The same mesh with none of its blocks lighter or darker than the next: where one is smaller than a
 * point of the picture that is nothing but a glitter. */
function even(m: Mesh): Mesh {
  for (let i = 2; i < m.faces.length; i += 4) m.faces[i] = (m.faces[i]! & 0xf0) | 8;
  return m;
}

/** How big the blocks of other things may be, for each of its own, where each of the looks does. */
const DOES = { whole: 0.6, painted: 1.3, mere: Infinity } as const;

/** All those of one stand as they look from afar: `long`, `deep` and `high` is what they sit on, and
 * each of their blocks is `size` big. */
export function crowded(
  l: readonly Seated[],
  [long, deep, high]: readonly [number, number, number],
  size = 2,
): Crowd {
  const all = [long, deep, high + 24].map((n) => Math.ceil(n / size));
  const seen = (does: number, make: (look: number, shirt: number, up: boolean) => Mesh) => {
    const kinds = new Map<string, Mesh>();
    const kind = (...who: readonly [look: number, shirt: number, up: boolean]): Mesh => {
      const k = who.join();
      let m = kinds.get(k);
      if (!m) kinds.set(k, (m = make(...who)));
      return m;
    };
    const at = l.map(
      ({ x, y, z, look, shirt = SHIRTS[look % SHIRTS.length]!, up, own }): Placed => ({
        mesh: kind(look % FANS.length, shirt, up),
        x: Math.round(x / size) - 3,
        y: Math.round(y / size) - 3,
        z: Math.round(z / size),
        own: 1 + Math.floor(own * 254),
      }),
    );
    return { does: does * size, size, mesh: joined(at, all as unknown as Mesh['size']) };
  };
  return [
    seen(DOES.whole, (...who) => meshVolume(whole(...who), { floor: false })),
    seen(DOES.painted, (look, shirt) => even(meshVolume(painted(look, shirt), { floor: false }))),
    seen(DOES.mere, (look, shirt) => even(meshVolume(mere(look, shirt), { floor: false }))),
  ];
}
