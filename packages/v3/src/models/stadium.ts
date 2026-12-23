import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice, within } from './kit';
import { write } from './letters';
import { fan, FANS, seat, stand, STAND } from './trackside';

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
const LOW: Tier = { rows: 14, deep: 6, high: 5, foot: 54, from: 0, roof: 0 };
const TOP: Tier = { rows: 15, deep: 6, high: 7, foot: 24, from: 122, roof: 46 };
/** What stands before the first row, and behind the last. */
const RIM = { front: 5, back: 6 } as const;
export const depthOf = (t: Tier): number => RIM.front + t.rows * t.deep + RIM.back;
export const TIERS = {
  low: { ...LOW, at: BEHIND },
  top: { ...TOP, at: BEHIND + depthOf(LOW) * TIER - 12 },
} as const;

const LONG = STAND.long / TIER;

/** The same thing for a round corner: what is `r` from the middle of that is as broad as it was,
 * and all of it broader the further out it is. Its front is `at`, its blocks are `n` big. */
export function splayed(v: Volume, r: number, at = r, n = 1): Volume {
  const wide = (y: number): number => (at + y * n) / r;
  const long = Math.ceil((v.sx * wide(v.sy)) / 2) * 2;
  const out = new Volume(long, v.sy, v.sz);
  for (let y = 0; y < v.sy; y++) {
    const k = wide(y + 0.5);
    for (let x = 0; x < long; x++) {
      const from = Math.floor((x + 0.5 - long / 2) / k + v.sx / 2);
      if (from < 0 || from >= v.sx) continue;
      for (let z = 0; z < v.sz; z++) out.set(x, y, z, v.cells[v.index(from, y, z)]!);
    }
  }
  return out;
}

const dogs = new Map<string, Volume>();
/** Someone in the crowd, looking to the front, where y is 0; `half`: in blocks twice as big. */
function dog(look: number, shirt: number, up: boolean, half: boolean): Volume {
  const k = `${look} ${shirt} ${up} ${half}`;
  let v = dogs.get(k);
  if (!v) {
    const f = fan(FANS[look % FANS.length]!, shirt, up);
    const turned = new Volume(f.sy, f.sx, f.sz);
    for (let z = 0; z < f.sz; z++)
      for (let y = 0; y < f.sy; y++)
        for (let x = 0; x < f.sx; x++) turned.set(y, f.sx - 1 - x, z, f.get(x, y, z));
    dogs.set(k, (v = half ? turned.halved() : turned));
  }
  return v;
}

const SHIRTS = [M.red, M.blue, M.yellow, M.teal, M.white, M.orange, M.green, M.pink, M.purple];

/** The grandstand with its crowd on it, as one sees it from afar. */
export function filled(): Volume {
  const v = stand();
  for (let row = 0; row < STAND.rows; row++)
    for (let i = 0; i < 20; i++) {
      const x = 9 + i * 10;
      if (dice(i, row, 11) > 0.86 || within(x, 58, 74) || within(x, 134, 150)) continue;
      const { y, z } = seat(row);
      const n = Math.floor(dice(i, row, 21) * 9);
      v.stamp(dog(n, SHIRTS[n]!, dice(i, row, 5) > 0.45, false), x - 6, y - 8, z);
    }
  return v;
}

/** One tier of seats full of those who hold with a team: `main` its colour, `dark` the seats'. */
function tier(t: Tier, main: number, dark: number, says: string): Volume {
  const { rows, deep, high, foot, roof } = t;
  const back = RIM.front + rows * deep;
  const top = foot + rows * high;
  const v = new Volume(LONG, back + RIM.back, top + (roof ? 26 : 12));
  // the wall in front, a band of boards on it, and a rail
  const band = foot - 13;
  v.box(0, 0, 0, LONG, RIM.front, foot, M.navy);
  v.box(0, 0, band, LONG, 1, foot - 1, M.black).box(0, 0, foot - 1, LONG, 2, foot, M.white);
  v.box(0, 0, foot, LONG, 1, foot + 2, M.steel);
  write(says, 1, (u, w) => {
    v.set(Math.round(LONG / 2 - says.length * 3) + u, 0, band + 3 + w, M.yellow);
  });
  for (let row = 0; row < rows; row++) {
    const y = RIM.front + row * deep;
    const z = foot + row * high;
    v.box(0, y, 0, LONG, y + deep, z, M.stoneDark);
    v.box(0, y, z - 1, LONG, y + deep, z, M.stone);
    v.box(0, y + deep - 1, z, LONG, y + deep, z + 3, row % 5 === 4 ? M.white : dark);
    // the ways up
    for (const x of [25, 77]) {
      v.box(x, y, z - 1, x + 4, y + deep, z, M.stoneLight);
      v.box(x, y + deep - 1, z, x + 4, y + deep, z + 3, 0);
      v.box(x, y + deep / 2, z, x + 4, y + deep, z + (high >> 1), M.stoneLight);
    }
    for (let i = 0; i < 13; i++) {
      const x = i * 8 + (dice(i, row, foot) > 0.5 ? 1 : 0);
      if (within(x + 3, 22, 32) || within(x + 3, 74, 84) || dice(i, row, foot + 1) > 0.9) continue;
      const n = dice(i, row, foot + 2);
      const shirt = n < 0.62 ? main : n < 0.8 ? M.white : SHIRTS[Math.floor(n * 45) % 9]!;
      const up = dice(i, row, foot + 3) > 0.5;
      v.stamp(dog(Math.floor(n * 97) % 5, shirt, up, true), x, y, z);
    }
  }
  // the wall behind them, and what is over their heads
  v.box(0, back, 0, LONG, v.sy, top + 12, M.navy);
  v.box(0, back - 1, top + 7, LONG, back, top + 11, main);
  if (roof) {
    v.shape(
      (x, y, z, was) => {
        const low = top + 14 + (back - y) * 0.16;
        if (z < low || z > low + 4) return was;
        const rib = x % 26 < 2;
        if (y < back - roof + 3) return z < low + 1 ? M.lamp : main;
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
const PAINTS = [
  [M.navy, M.yellow, 'DEMODOGS'],
  [M.white, M.red, 'WOOF WOOF'],
  [M.yellow, M.black, 'FETCH IT'],
  [M.red, M.white, 'GOOD BOY'],
] as const;
export const BOARDS = PAINTS.length;

/** A board along the edge: the front of it is at y = 0. */
export function board(i: number): Volume {
  const { long, deep, high } = BOARD;
  const [paint, ink, says] = PAINTS[i]!;
  const v = new Volume(long, deep, high);
  v.box(0, 0, 0, long, 3, high - 1, paint).box(0, 0, high - 1, long, 4, high, M.white);
  v.box(0, 0, 0, long, 4, 2, M.steelDark);
  for (let x = 6; x < long; x += 36) v.box(x, 3, 0, x + 3, deep, high - 4, M.steelDark);
  write(says, 2, (u, w) => {
    v.set(Math.round(long / 2 - says.length * 6) + u, 0, 6 + w, ink);
  });
  for (const x of [8, long - 20])
    v.shape((a, b, c, was) => (b < 1 && within(c, 5, 21) ? bone(a - x, c - 5, ink, was) : was));
  return v;
}

/** A bone that stands on end. */
function bone(x: number, z: number, ink: number, was: number): number {
  if (!within(x, 0, 12)) return was;
  const end = Math.min(z, 16 - z);
  const knob = Math.min(Math.hypot(x - 3.5, end - 3), Math.hypot(x - 8.5, end - 3)) < 3;
  return knob || (Math.abs(x - 6) < 1.8 && end > 3) ? ink : was;
}

const TEAMS = {
  blue: [M.blue, M.navy, 'DEMODOGS'],
  orange: [M.orange, M.orangeDark, 'WOOF WOOF'],
} as const;

/** All of it, by name; `-bend`: the one for a corner. */
export const STADIUM: Readonly<Record<string, () => Volume>> = {
  'corner-stand': () => splayed(stand(), BEND),
  ...Object.fromEntries(
    Object.entries(TEAMS).flatMap(([team, [main, dark, says]]) =>
      Object.entries(TIERS).flatMap(([name, t]) => {
        const make = (): Volume => tier(t, main, dark, says);
        return [
          [`tier-${name}-${team}`, make],
          [`tier-${name}-${team}-bend`, () => splayed(make(), BEND, BEND + t.at, TIER)],
        ] as const;
      }),
    ),
  ),
  mast,
  ...Object.fromEntries(PAINTS.map((_, i) => [`board${i}`, () => board(i)])),
};

/** Those that look another way from afar. */
export const CROWDED: Readonly<Record<string, () => Volume>> = {
  stand: filled,
  'corner-stand': () => splayed(filled(), BEND),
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
