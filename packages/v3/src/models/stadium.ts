import { SHIRTS } from '../engine/cheers';
import { M } from '../engine/materials';
import type { Crowd } from '../engine/shaped';
import { Volume } from '../engine/volume';
import { along, crowded, SEATS, type Seated } from './crowd';
import { dice, within } from './kit';
import { write } from './letters';
import { stand, STAND, WATCHERS } from './trackside';

/**
 * What shuts an arena in: boards along its edge, a ring of grandstands behind them, and over those
 * tier upon tier of seats that nobody ever gets to. The ring has round corners, so there is one of
 * each that is broader at its back.
 */

/** How big the blocks of the tiers are, and how many stands go round one corner. */
export const TIER = 2;
export const ROUND = 7;
/** How far from the middle of a corner the front of a stand is, for as many to close it. */
export const BEND = STAND.long / 2 / Math.tan(Math.PI / 4 / ROUND);
/** How far behind the front of the stands the first tier begins, and the next behind that. */
export const BEHIND = STAND.deep + 4;

/** One tier: how many rows of seats, how deep and high each is, and how high the first; how high the
 * whole of it begins. In its own blocks. */
interface Tier {
  readonly rows: number;
  readonly deep: number;
  readonly high: number;
  readonly foot: number;
  readonly from: number;
  /** How far the roof comes forward over it, 0 for none. */
  readonly roof: number;
}
const LOW: Tier = { rows: 9, deep: 9, high: 8, foot: 54, from: 0, roof: 0 };
const TOP: Tier = { rows: 10, deep: 9, high: 10, foot: 24, from: 122, roof: 46 };
/** What stands before the first row, and behind the last. */
export const RIM = { front: 5, back: 6 } as const;
export const depthOf = (t: Tier): number => RIM.front + t.rows * t.deep + RIM.back;
export const TIERS = {
  low: { ...LOW, at: BEHIND },
  top: { ...TOP, at: BEHIND + depthOf(LOW) * TIER - 12 },
} as const;

const LONG = STAND.long / TIER;

/** How much broader than one for a side a thing for a round corner is, `y` behind its front: what is
 * `r` from the middle of the corner is as broad as that, and its front is `at` from there. */
const wider = (y: number, r: number, at = r): number => (at + y) / r;
/** How long one gets that is `long` and `deep`, in its blocks, `n` big. */
const spread = (long: number, deep: number, r: number, at = r, n = 1): number =>
  Math.ceil((long * wider(deep * n, r, at)) / 2) * 2;

/** The same thing for a round corner. */
export function splayed(v: Volume, r: number, at = r, n = 1): Volume {
  const long = spread(v.sx, v.sy, r, at, n);
  const out = new Volume(long, v.sy, v.sz);
  const from = new Int16Array(long);
  for (let y = 0; y < v.sy; y++) {
    const k = wider((y + 0.5) * n, r, at);
    for (let x = 0; x < long; x++) from[x] = Math.floor((x + 0.5 - long / 2) / k + v.sx / 2);
    for (let z = 0; z < v.sz; z++) {
      const row = v.index(0, y, z);
      for (let x = 0, o = out.index(0, y, z); x < long; x++, o++) {
        const x0 = from[x]!;
        if (x0 >= 0 && x0 < v.sx) out.cells[o] = v.cells[row + x0]!;
      }
    }
  }
  return out;
}

/** Everyone on a grandstand, `r`: one of those for a corner. */
function onStand(r = 0): Crowd {
  const long = r ? spread(STAND.long, STAND.deep, r) : STAND.long;
  const all = SEATS.map(({ u, home, ...s }) => ({
    ...s,
    x: long / 2 + along(u, s.y, r),
    ...(home ? { shirt: M.jersey } : {}),
  }));
  return crowded(all, [long, STAND.deep, 100]);
}

/** How far apart they sit on a tier and how big a block of one is: they are bigger than those on the
 * stands before it, or one would not know them for dogs so far off. Between which of the blocks along
 * it one goes up. */
const APART = 20;
const BIG = 2.5;
const UPS = [25, 77] as const;

/** Who sits on a tier: most of them hold with one team, `main` being its colour. `r`: it is one for a
 * corner, its front `at` from the middle of that, and there are more of them the further up. */
function onTier(t: Tier, main: number, r = 0, at = r): Crowd {
  const { rows, deep, high, foot } = t;
  const long = (r ? spread(LONG, depthOf(t), r, at, TIER) : LONG) * TIER;
  const l: Seated[] = [];
  for (let row = 0; row < rows; row++) {
    const y = (RIM.front + (row + 0.5) * deep) * TIER;
    const wide = r ? wider(y, r, at) : 1;
    const n = Math.floor((LONG * TIER * wide) / APART);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * APART + (dice(i, row, foot) - 0.5) * 3;
      // the ways up are left free, and a seat here and there
      const u = off / TIER / wide + LONG / 2;
      if (UPS.some((k) => within(u, k - 3, k + 7)) || dice(i, row, foot + 1) > 0.92) continue;
      const k = dice(i, row, foot + 2);
      const own = dice(i, row, foot + 3);
      const shirt =
        k < 0.62 ? main : k < 0.8 ? M.white : SHIRTS[Math.floor(k * 45) % SHIRTS.length]!;
      const look = Math.floor(k * 97);
      l.push({
        x: long / 2 + off,
        y,
        z: (foot + row * high) * TIER,
        // nobody all in white
        look: shirt === WATCHERS[look % WATCHERS.length]!.fur ? look + 1 : look,
        shirt,
        up: own > 0.55,
        own,
      });
    }
  }
  return crowded(l, [long, depthOf(t) * TIER, (foot + rows * high) * TIER], BIG);
}

/** Where on a tier one sits who is so far along it and so far up it, 0 to 1 each: from its middle, and
 * over its foot. Nothing for what is no tier. */
export function benches(
  name: string,
): ((along: number, up: number) => [u: number, v: number, z: number]) | null {
  const [, which] = /^tier-(low|top)/.exec(name) ?? [];
  if (!which) return null;
  const t = TIERS[which as keyof typeof TIERS];
  return (along, up) => {
    const row = Math.floor(up * t.rows);
    return [
      (along - 0.5) * (STAND.long - 20),
      (RIM.front + (row + 0.5) * t.deep - depthOf(t) / 2) * TIER,
      (t.foot + row * t.high) * TIER,
    ];
  };
}

/** One tier of seats, in the colours of whoever sits there. */
function tier(t: Tier, { roofs, seats, walls, says }: Side): Volume {
  const { rows, deep, high, foot, roof } = t;
  const back = RIM.front + rows * deep;
  const top = foot + rows * high;
  const v = new Volume(LONG, back + RIM.back, top + (roof ? 26 : 12));
  // the wall in front, a band of boards on it, and a rail
  const band = foot - 13;
  v.box(0, 0, 0, LONG, RIM.front, foot, walls);
  v.box(0, 0, foot - 1, LONG, 2, foot, M.white);
  v.box(0, 0, foot, LONG, 1, foot + 2, M.steel);
  write(says, 1, (u, w) => {
    v.set(Math.round(LONG / 2 - says.length * 3) + u, 0, band + 3 + w, M.white);
  });
  for (let row = 0; row < rows; row++) {
    const y = RIM.front + row * deep;
    const z = foot + row * high;
    v.box(0, y, 0, LONG, y + deep, z, seats);
    v.box(0, y + deep - 1, z, LONG, y + deep, z + 4, seats);
    // the ways up, in steps half as high
    for (const x of UPS) {
      v.box(x, y, z, x + 4, y + deep, z + 4, 0);
      v.box(x, y, 0, x + 4, y + deep, z, M.stone);
      v.box(x, y + (deep >> 1), z, x + 4, y + deep, z + (high >> 1), M.stone);
    }
  }
  // the wall behind them, and what is over their heads
  v.box(0, back, 0, LONG, v.sy, top + 12, walls);
  if (roof) {
    v.shape(
      (x, y, z, was) => {
        const low = top + 14 + (back - y) * 0.16;
        if (z < low || z > low + 4) return was;
        const rib = x % 26 < 2;
        if (y < back - roof + 3) return z < low + 1 ? M.lamp : roofs;
        return z < low + 1 ? (rib ? M.steelDark : M.steel) : M.white;
      },
      [0, back - roof, top + 12, LONG, v.sy, v.sz],
    );
  }
  return v;
}

/** A mast with lamps on it, high over everything. */
function mast(): Volume {
  const v = new Volume(34, 12, 200);
  v.shape((x, y, z) => {
    if (z < 168) {
      const [a, b] = [Math.abs(x - 17), Math.abs(y - 7)];
      const w = 6 - z * 0.018;
      if (a > w || b > w) return 0;
      const edge = a > w - 1.2 && b > w - 1.2;
      const step = z % 14;
      return edge || step < 1 || Math.abs((step / 14) * 2 * w - (x - 17 + w)) < 0.8 ? M.steel : 0;
    }
    if (y > 5) return y < 7 && z > 169 ? M.steelDark : 0;
    if (z < 170 || y < 3) return 0;
    const lamp = within(x % 8, 1.5, 7.5) && within((z - 170) % 8, 1.5, 7.5);
    return y < 4 ? (lamp ? M.lamp : 0) : M.steelDark;
  });
  return v;
}

export const BOARD = { long: 156, deep: 7, high: 25 } as const;
/** Paint, letters, and what they say. Those along a pitch are teal and white by turns, and nobody's: the
 * pitch ends there and that is all there is to know. Those behind a home are in its colour, but darker
 * than whoever drives by there. */
const PAINTS = {
  board0: [M.white, M.tealDark, 'DEMODOGS'],
  board1: [M.teal, M.white, 'WOOF WOOF'],
  board2: [M.white, M.tealDark, 'FETCH IT'],
  board3: [M.teal, M.white, 'GOOD BOY'],
  'board-blue': [M.navy, M.white, 'TOP DOG'],
  'board-orange': [M.orangeDark, M.white, 'BIG DOG'],
} as const;
export type Board = keyof typeof PAINTS;
/** How many of them there are for where nobody is at home. */
export const BOARDS = 4;

/** A board along the edge: the front of it is at y = 0. */
export function board(name: Board): Volume {
  const { long, deep, high } = BOARD;
  const [paint, ink, says] = PAINTS[name];
  const v = new Volume(long, deep, high);
  v.box(0, 0, 0, long, 3, high - 1, paint).box(0, 0, high - 1, long, 4, high, M.white);
  v.box(0, 0, 0, long, 4, 2, M.steelDark);
  for (let x = 6; x < long; x += 36) v.box(x, 3, 0, x + 3, deep, high - 4, M.steelDark);
  // two blocks wide, high and deep, at an even place: so they are all there from afar, two blocks in one
  write(says, 2, (u, w) => {
    const x = 2 * Math.round(long / 4 - says.length * 3) + u;
    v.box(x, 0, 6 + 2 * w, x + 1, 2, 8 + 2 * w, ink);
  });
  for (const x of [8, long - 20])
    v.shape((a, b, c, was) => (b < 2 && within(c, 5, 21) ? bone(a - x, c - 5, ink, was) : was));
  return v;
}

/** A bone that stands on end. */
function bone(x: number, z: number, ink: number, was: number): number {
  if (!within(x, 0, 12)) return was;
  const end = Math.min(z, 16 - z);
  const knob = Math.min(Math.hypot(x - 3.5, end - 3), Math.hypot(x - 8.5, end - 3)) < 3;
  return knob || (Math.abs(x - 6) < 1.8 && end > 3) ? ink : was;
}

/** What a tier is made of: its shirts, the front of its roof, its seats, its walls, and what is written
 * on it. */
interface Side {
  readonly shirts: number;
  readonly roofs: number;
  readonly seats: number;
  readonly walls: number;
  readonly says: string;
}

/** Behind each home all is in its colour, so that one sees from anywhere which way that is, its seats
 * and walls darker than a vehicle of that side; along the sides it is white shirts on teal, which are
 * nobody's, so one sees who sits there. (Seats there are no darker than shirts: from afar the heads of so many
 * dogs flicker against dark ones.) */
const SIDES: Readonly<Record<'blue' | 'orange' | 'plain', Side>> = {
  blue: {
    shirts: M.blue,
    roofs: M.blue,
    seats: M.navy,
    walls: M.navy,
    says: 'DEMODOGS',
  },
  orange: {
    shirts: M.orange,
    roofs: M.orange,
    seats: M.orangeDark,
    walls: M.orangeDark,
    says: 'WOOF WOOF',
  },
  plain: { shirts: M.white, roofs: M.tealDark, seats: M.teal, walls: M.tealDark, says: '' },
};

/** Something of each tier there is, by its name: for a side, and for a corner (`-bend`), where its
 * front is so far from the middle of that. */
const tiers = <T>(
  make: (t: Tier, side: Side, r: number, at: number) => T,
): Record<string, () => T> =>
  Object.fromEntries(
    Object.entries(SIDES).flatMap(([name, side]) =>
      Object.entries(TIERS).flatMap(([which, t]) => [
        [`tier-${which}-${name}`, () => make(t, side, 0, 0)],
        [`tier-${which}-${name}-bend`, () => make(t, side, BEND, BEND + t.at)],
      ]),
    ),
  );

/** All of it, by name. */
export const STADIUM: Readonly<Record<string, () => Volume>> = {
  'corner-stand': () => splayed(stand(), BEND),
  ...tiers((t, side, r, at) => {
    const v = tier(t, side);
    return r ? splayed(v, r, at, TIER) : v;
  }),
  mast,
  ...Object.fromEntries((Object.keys(PAINTS) as Board[]).map((name) => [name, () => board(name)])),
};

/** Who sits on those that have a crowd on them, as one sees them from afar. */
export const CROWDS: Readonly<Record<string, () => Crowd>> = {
  stand: () => onStand(),
  'corner-stand': () => onStand(BEND),
  ...tiers((t, { shirts }, r, at) => onTier(t, shirts, r, at)),
};

/** How big the blocks of those are that have bigger ones. */
export const HUGE: Readonly<Record<string, number>> = {
  mast: 5,
  ...Object.fromEntries(
    Object.keys(STADIUM)
      .filter((n) => n.startsWith('tier'))
      .map((n) => [n, TIER]),
  ),
};
