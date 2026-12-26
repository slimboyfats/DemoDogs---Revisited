import { HOLDS, SHIRTS } from '../engine/cheers';
import { joined, type Placed } from '../engine/joined';
import { M } from '../engine/materials';
import { meshVolume, type Mesh } from '../engine/mesher';
import type { Crowd } from '../engine/shaped';
import { Volume } from '../engine/volume';
import { dice, within } from './kit';
import type { DogLook } from './dog';
import { BENCHES, seat, STAND, WATCHERS } from './trackside';

/**
 * Who sits in the stands. Near by each of them is a model of its own (`fan`); from afar all those of
 * one stand are one mesh beside the stand's: dogs of a few boxes each, made for that, as the big ones
 * cut smaller are nothing but specks, and further off a painted rectangle for each. As each knows its
 * own number they hop one by one, and a wave can go through them (engine/cheers.ts).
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

/** What all of them wear under their shirts. */
export const LEGS = M.sandDark;
/** How many looks people in the crowd have, and with those who are in the colours of the two homes. */
export const LOOKS = 10;
export const DRESSED = LOOKS + HOLDS.length * WATCHERS.length;
/** Which of them somebody of the look `look` has who holds with one of the homes. */
export const holding = (look: number, home: 0 | 1): number =>
  LOOKS + home * WATCHERS.length + (look % WATCHERS.length);
/** What the `i`th of them is like, and the shirt that goes with it. */
export function dressed(i: number): readonly [DogLook, number] {
  const k = i - LOOKS;
  const dog = WATCHERS[(k < 0 ? i : k) % WATCHERS.length]!;
  return [dog, k < 0 ? SHIRTS[i % SHIRTS.length]! : HOLDS[Math.floor(k / WATCHERS.length)]!];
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
  const { fur, mask, ears } = WATCHERS[look % WATCHERS.length]!;
  const v = new Volume(6, 5, 9);
  v.box(1, 2, 0, 5, 4, 2, LEGS).box(1, 2, 2, 5, 4, 5, shirt);
  v.box(1, 1, 5, 5, 5, 8, fur).box(2, 0, 5, 4, 1, 6, mask).box(2, 1, 7, 4, 5, 8, mask);
  for (const x of [1, 4]) v.set(x, 1, 6, M.black);
  for (const x of [0, 5]) {
    if (up) v.box(x, 2, 3, x + 1, 4, 8, shirt).box(x, 2, 8, x + 1, 4, 9, fur);
    else v.box(x, 2, 2, x + 1, 4, 4, shirt).box(x, 2, 5, x + 1, 4, 8, ears);
  }
  return v;
}

/** What is painted on one who is two dozen points high in the picture, or a few: 6 blocks broad and 9
 * high as well. `faced`: with a muzzle and eyes, or so far off that those are nothing but grain. */
function painted(look: number, shirt: number, faced: boolean, x: number, z: number): number {
  const { fur, mask, ears } = WATCHERS[look % WATCHERS.length]!;
  if (z < 5) return z < 2 ? LEGS : shirt;
  if (z < 8 && !within(x, 1, 5)) return ears;
  if (z > 8 || !faced) return fur;
  const eyes = within(z, 6, 7);
  return within(x, 2, 4) ? (eyes ? fur : mask) : eyes ? M.black : fur;
}
const WIDE = 6;
const HIGH = 9;

/**
 * One of them as a rectangle that looks at the pitch, painted: and beside them and over their heads there
 * are the seats that one sees there, as many blocks of them to the left and to the right as it is to the
 * middle between them and the next one. So where a dog ends lies within the rectangle, and there a point
 * of the picture has as much of each block in it as it takes in (`FAR_FS` in engine/shaders.ts). At the
 * edge of a box it is one or the other, and a whole stand of those flickers.
 */
function picture(paint: (x: number, z: number) => number, left: number, right: number): Mesh {
  const v = new Volume(left + WIDE + right, 2, HIGH + 1);
  v.box(0, 1, 0, v.sx, 2, v.sz, M.bench);
  v.shape((x, _, z) => paint(x - left, z), [left, 1, 0, left + WIDE, 2, HIGH]);
  const { quads, faces, size } = even(meshVolume(v, { floor: false }));
  const k = quads.findIndex((q, i) => i % 4 === 1 && ((q >>> 20) & 7) === FRONT) - 1;
  const side = faces.slice(quads[k + 2]! * 4).slice(0, v.sx * v.sz * 4);
  for (let i = 0; i < side.length; i += 4) if (side[i] === M.bench) side[i + 1] = SHADE;
  return {
    quads: Uint32Array.of(quads[k]!, quads[k + 1]!, 0, 0),
    quadCount: 1,
    faces: side,
    faceCount: side.length / 4,
    size,
  };
}
/** The side of a thing where y is less, by its number in `DIRS` (engine/mesher.ts). */
const FRONT = 3;
/** Something stands close about all four corners of a block: the seats lie in the shade of the crowd. By
 * that a shader knows them, too, and lets them keep their colour however far off they are. */
const SHADE = 0b01010101;

/** The same mesh with none of its blocks lighter or darker than the next: where one is smaller than a
 * point of the picture that is nothing but a glitter. */
function even(m: Mesh): Mesh {
  for (let i = 2; i < m.faces.length; i += 4) m.faces[i] = (m.faces[i]! & 0xf0) | 8;
  return m;
}

/** How big the blocks of other things may be, for each of its own, where each of the looks does. */
const DOES = { whole: 0.6, faced: 2.6, mere: Infinity } as const;

/** All those of one stand as they look from afar: `long`, `deep` and `high` is what they sit on, and
 * each of their blocks is `size` big. */
export function crowded(
  l: readonly Seated[],
  [long, deep, high]: readonly [number, number, number],
  size = 2,
): Crowd {
  const room = [long, deep, high + 24].map((n) => Math.ceil(n / size)) as unknown as Mesh['size'];
  const places = l.map(({ x, y, z }): Spot => [at(x, size), at(y, size), at(z, size)]);
  const next = between(places);
  /** One mesh of them all. Those of whom `like` says the same have theirs in common, and it begins so
   * many blocks to the left of them as `from` says. */
  const seen = (
    does: number,
    like: (i: number) => readonly unknown[],
    make: (i: number) => Mesh,
    from: (i: number) => number = () => 0,
  ) => {
    const kinds = new Map<string, Mesh>();
    const placed = l.map(({ own }, i): Placed => {
      const [x, y, z] = places[i]!;
      const kind = like(i).join();
      let mesh = kinds.get(kind);
      if (!mesh) kinds.set(kind, (mesh = make(i)));
      return { mesh, x: x - 3 - from(i), y: y - 3, z, own: 1 + Math.floor(own * 254) };
    });
    return { does: does * size, size, mesh: joined(placed, room) };
  };
  const who = l.map(({ look, shirt = SHIRTS[look % SHIRTS.length]! }): [number, number] => {
    return [look % WATCHERS.length, shirt];
  });
  const pictures = (does: number, faced: boolean) =>
    seen(
      does,
      (i) => [...who[i]!, ...next[i]!],
      (i) => picture((x, z) => painted(...who[i]!, faced, x, z), ...next[i]!),
      (i) => next[i]![0],
    );
  return [
    seen(
      DOES.whole,
      (i) => [...who[i]!, l[i]!.up],
      (i) => meshVolume(whole(...who[i]!, l[i]!.up), { floor: false }),
    ),
    pictures(DOES.faced, true),
    pictures(DOES.mere, false),
  ];
}

type Spot = readonly [x: number, y: number, z: number];
const at = (n: number, size: number): number => Math.round(n / size);

/** How many blocks of what is between two of a row go to each of them, to the left and to the right: all
 * of it together, or one where there is nobody next to them. */
function between(places: readonly Spot[]): [left: number, right: number][] {
  const shares = places.map((): [number, number] => [1, 1]);
  const last = new Map<string, number>();
  const order = places.map((_, i) => i).sort((a, b) => places[a]![0] - places[b]![0]);
  for (const i of order) {
    const [x, y, z] = places[i]!;
    const row = `${y},${z}`;
    const k = last.get(row);
    last.set(row, i);
    if (k === undefined) continue;
    const gap = Math.max(0, x - places[k]![0] - WIDE);
    if (gap > NEXT) continue;
    shares[k]![1] = gap >> 1;
    shares[i]![0] = gap - (gap >> 1);
  }
  return shares;
}
/** So far it is from one to the next at the most, or there is a seat between them that nobody has. */
const NEXT = 4;
