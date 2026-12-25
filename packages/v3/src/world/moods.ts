import type { Haze, Hour } from '../engine/afar';
import { lights, type Light } from '../engine/light';
import { normalize, type Vec3 } from '../engine/math';
import { M } from '../engine/materials';
import type { Motes } from '../engine/motes';
import { CLEAR, DARK, type Sky } from '../engine/skies';
import { ARENA_DAY } from './arena';
import { FAIR_DAY } from './fair';
import { GULCH_DAY } from './gulch';
import { LAKE_DAY } from './lake';
import { MOON_DAY } from './moon';

/**
 * What hour it is in an arena, and what weather. Each has a few of them, and every round is played in
 * another one: the ground, the shadows and all that stands there are painted anew before a round as it
 * is, so another light costs nothing. The first of them is the sunny day the arena has on its card.
 *
 * Whatever hour it is, one has to see as well as by day: the ground is about as bright, and nothing
 * lies in the dark. The sun stays on the side it is on by day and only gets lower, as the slopes that
 * are painted on the ground (world/leans.ts) are lit from there.
 */
export interface Mood {
  /** What the address calls it (`?mood=`). */
  readonly name: string;
  readonly day: Light;
  readonly sky: Sky;
  /** The air before what is far off, where it is another one than the arena has by day. */
  readonly haze?: Haze;
  /** What is another way in the light the land beyond lies in: far mountains are bluer in the shade. */
  readonly land?: Partial<Omit<Light, 'from'>>;
  /** What floats in the air. */
  readonly motes?: Motes;
}

/** The hours an arena has, and in what order they come round there: by their places in that list. */
export interface Hours {
  readonly all: readonly Mood[];
  readonly round: readonly number[];
}

/** By which suns the land beyond lies in one or the other of them (`landOf` in engine/afar.ts). */
export function sunsOf({ all }: Hours): Vec3[] {
  return [...new Set(all.map(({ day }) => day.from))];
}

/** One of them as it is out there. */
export function hourOf(hours: Hours, { sky, day, haze, land, motes }: Mood): Hour {
  const own = land ? lights({ ...day, ...land }) : null;
  return { sky, sun: day.from, which: sunsOf(hours).indexOf(day.from), haze, own, motes };
}

/** Which of them it is, round after round. */
export class Days {
  constructor(
    /** How many rounds were begun in each arena, by its name. */
    private readonly been: Record<string, number> = {},
    /** The one that it always is, by its name (`?mood=`); 'none': the arena's own day. */
    private readonly asked = '',
  ) {}

  /** The hour the next round there is played at. Those who play together have the number of that round
   * from one of them, so it is the same one for all of them; while they still gather that is 1, and
   * then it is day. */
  next(name: string, { all, round }: Hours, seed?: number): Mood {
    if (this.asked) return all.find((m) => m.name === this.asked) ?? all[0]!;
    const n = seed === undefined ? (this.been[name] ?? 0) : seed >>> 5;
    return all[round[n % round.length]!]!;
  }

  /** A round has begun there. */
  passes(name: string): void {
    this.been[name] = (this.been[name] ?? 0) + 1;
  }
}

/** That light with the sun `up` blocks up for every one it is off. */
const low = (day: Light, up: number, more: Partial<Light>): Light => ({
  ...day,
  ...more,
  from: normalize([day.from[0], day.from[1], Math.hypot(day.from[0], day.from[1]) * up]),
});

/** Towards the sun of a day, but `up` high in the sky as one sees it there, in radians. */
const over = (day: Light, up: number): readonly [number, number, number] => {
  const far = Math.hypot(day.from[0], day.from[1]);
  return [(day.from[0] / far) * Math.cos(up), (day.from[1] / far) * Math.cos(up), Math.sin(up)];
};

/** The sun as it stands low over the land in the evening, and what hangs about it. */
const setting = (day: Light, up: number, big: number, color: Vec3): NonNullable<Sky['disc']> => ({
  at: over(day, up),
  color,
  big,
});

// ---- what floats in the air

/** Snow, in flakes one can count. */
const SNOWS: Motes = {
  of: [M.snow],
  many: 440,
  size: 6.4,
  thick: 1,
  goes: [16, 9, -36],
  sways: 9,
  turns: 0.6,
  reach: 560,
  from: 0,
  to: 330,
};
/** Bits of paper out of the crowd, in all the colours of the fair. */
const PAPERS: Motes = {
  of: [M.kerbRed, M.yellow, M.white, M.sky, M.pink, M.leafPale],
  many: 130,
  size: 6.6,
  thick: 0.12,
  goes: [10, 14, -24],
  sways: 22,
  turns: 5,
  reach: 760,
  from: 0,
  to: 330,
};
/** Lanterns of paper that go up over the sea as it gets dark. */
const LANTERNS: Motes = {
  of: [M.orange, M.yellow, M.orange, M.kerbRed],
  many: 64,
  size: 15,
  thick: 1.25,
  goes: [9, 5, 13],
  sways: 12,
  turns: 0,
  reach: 900,
  from: 70,
  to: 620,
  glow: 0.5,
};
/** Down of the trees about the stadium, with the last sun in it. */
const DOWN: Motes = {
  of: [M.white, M.petalYellow],
  many: 110,
  size: 3.8,
  thick: 0.5,
  goes: [26, 16, -6],
  sways: 16,
  turns: 1.5,
  reach: 640,
  from: 0,
  to: 260,
  glow: 0.2,
};

// ---- the stadium

const STADIUM: readonly Mood[] = [
  { name: 'sunny', day: ARENA_DAY, sky: CLEAR },
  {
    // the last match of the day: gold on the stands, and long shadows with the blue of the sky in them
    name: 'golden',
    day: low(ARENA_DAY, 0.42, {
      sun: [1, 0.82, 0.53],
      bright: 3.2,
      glint: 3.6,
      zenith: [0.3, 0.38, 0.92],
      horizon: [0.76, 0.66, 0.98],
    }),
    sky: {
      low: [0.99, 0.78, 0.76],
      warm: [1, 0.8, 0.48],
      mid: [0.84, 0.68, 0.84],
      rise: 0.17,
      high: [0.3, 0.48, 0.88],
      disc: setting(ARENA_DAY, 0.09, 0.06, [1, 0.95, 0.74]),
      glow: 0.9,
      clouds: { lit: [1, 0.88, 0.74], dull: [0.74, 0.54, 0.72], many: 0.24, banks: 14 },
    },
    haze: { from: 1000, over: 7500, air: [0.96, 0.78, 0.84] },
    motes: DOWN,
    land: { sun: [1, 0.72, 0.56], zenith: [0.42, 0.36, 1.1], horizon: [0.9, 0.68, 1.2] },
  },
  {
    // it has just stopped raining
    name: 'rainbow',
    day: { ...ARENA_DAY, sun: [1, 0.94, 0.8], bright: 1.7, zenith: [0.2, 0.36, 0.66] },
    sky: {
      low: [0.78, 0.9, 0.96],
      warm: [0.9, 0.95, 0.93],
      mid: [0.45, 0.68, 0.86],
      rise: 0.17,
      high: [0.2, 0.44, 0.74],
      glow: 0.5,
      clouds: { lit: [0.97, 0.99, 1], dull: [0.5, 0.62, 0.76], many: 0.62, banks: 22, tall: 25 },
      bow: 0.8,
    },
  },
];

// ---- the moon

const MOON: readonly Mood[] = [
  { name: 'sunny', day: MOON_DAY, sky: DARK },
  {
    // the sun has just come up over the rim: gold on whatever looks to it, and shadows for miles
    name: 'dawn',
    day: low(MOON_DAY, 0.42, {
      sun: [1, 0.85, 0.62],
      bright: 3.1,
      zenith: [0.22, 0.24, 0.66],
      horizon: [0.44, 0.4, 0.88],
    }),
    sky: {
      ...DARK,
      low: [0.5, 0.4, 0.52],
      warm: [0.5, 0.4, 0.52],
      mid: [0.07, 0.04, 0.12],
      disc: setting(MOON_DAY, 0.085, 0.05, [1, 0.93, 0.76]),
      glow: 0.8,
    },
    haze: { from: 1100, over: 6500, air: [0.5, 0.4, 0.52] },
  },
  {
    // a sky full of colours
    name: 'nebula',
    day: {
      ...MOON_DAY,
      sun: [1, 0.93, 0.95],
      zenith: [0.2, 0.12, 0.36],
      horizon: [0.28, 0.2, 0.46],
    },
    sky: {
      ...DARK,
      low: [0.42, 0.34, 0.56],
      warm: [0.42, 0.34, 0.56],
      mid: [0.09, 0.03, 0.15],
      milk: {
        of: [
          [1, 0.74, 0.86],
          [0.1, 0.62, 0.78],
          [0.86, 0.2, 0.66],
        ],
        much: 0.95,
      },
    },
    haze: { from: 1100, over: 6500, air: [0.42, 0.34, 0.56] },
  },
];

// ---- the funfair

const BEACH: readonly Mood[] = [
  {
    name: 'sunny',
    day: FAIR_DAY,
    sky: {
      ...CLEAR,
      low: [0.72, 0.92, 0.98],
      mid: [0.3, 0.7, 0.95],
      high: [0.1, 0.45, 0.88],
    },
    motes: PAPERS,
  },
  {
    // the sun goes down into the sea
    name: 'sunset',
    day: low(FAIR_DAY, 0.42, {
      sun: [1, 0.78, 0.58],
      bright: 2.7,
      glint: 3.6,
      zenith: [0.38, 0.36, 1],
      horizon: [0.95, 0.7, 1.1],
    }),
    sky: {
      low: [1, 0.72, 0.7],
      warm: [1, 0.74, 0.4],
      mid: [0.9, 0.58, 0.76],
      rise: 0.16,
      high: [0.36, 0.42, 0.84],
      disc: setting(FAIR_DAY, 0.055, 0.085, [1, 0.88, 0.5]),
      glow: 0.85,
      clouds: { lit: [1, 0.82, 0.74], dull: [0.74, 0.48, 0.72], many: 0.15, banks: 15 },
    },
    haze: { from: 1200, over: 8000, air: [1, 0.76, 0.76] },
    motes: LANTERNS,
  },
];

// ---- the canyon

const CANYON: readonly Mood[] = [
  {
    name: 'sunny',
    day: GULCH_DAY,
    sky: {
      ...CLEAR,
      low: [0.93, 0.89, 0.8],
      warm: [0.98, 0.92, 0.78],
      mid: [0.42, 0.72, 0.92],
      rise: 0.13,
      high: [0.12, 0.42, 0.82],
      clouds: { lit: [1, 1, 0.98], dull: [0.78, 0.8, 0.86], many: 0.3, banks: 10 },
    },
  },
  {
    // a huge sun stands over the rocks
    name: 'red',
    day: low(GULCH_DAY, 0.4, {
      sun: [1, 0.79, 0.54],
      bright: 2.9,
      glint: 3.6,
      zenith: [0.4, 0.38, 1.15],
      horizon: [0.9, 0.7, 1.25],
      back: 0.6,
    }),
    sky: {
      low: [1, 0.68, 0.62],
      warm: [1, 0.74, 0.36],
      mid: [0.88, 0.54, 0.7],
      rise: 0.17,
      high: [0.34, 0.38, 0.78],
      disc: setting(GULCH_DAY, 0.1, 0.12, [1, 0.86, 0.48]),
      glow: 0.8,
      clouds: { lit: [1, 0.8, 0.64], dull: [0.72, 0.44, 0.62], many: 0.16, banks: 12 },
    },
    haze: { from: 700, over: 5500, air: [0.98, 0.72, 0.7] },
    land: { sun: [1, 0.7, 0.5], zenith: [0.44, 0.36, 1.2], horizon: [0.95, 0.66, 1.35] },
  },
  {
    // the storm has gone over: the rocks blaze before a dark sky, and a rainbow stands in that
    name: 'storm',
    day: low(GULCH_DAY, 0.62, {
      sun: [1, 0.9, 0.68],
      bright: 2.15,
      zenith: [0.26, 0.35, 0.76],
      horizon: [0.52, 0.6, 0.94],
    }),
    sky: {
      low: [0.5, 0.52, 0.66],
      warm: [1, 0.93, 0.76],
      mid: [0.34, 0.38, 0.56],
      rise: 0.12,
      high: [0.26, 0.36, 0.62],
      glow: 0.4,
      clouds: { lit: [0.86, 0.84, 0.9], dull: [0.3, 0.32, 0.5], many: 0.55, banks: 20, tall: 26 },
      bow: 0.95,
    },
    haze: { from: 900, over: 9000, air: [0.6, 0.6, 0.74] },
  },
];

// ---- the frozen lake

const FROZEN: readonly Mood[] = [
  { name: 'sunny', day: LAKE_DAY, sky: { ...CLEAR, low: [0.84, 0.92, 0.99] }, motes: SNOWS },
  {
    // the tops of the mountains are pink, and the ice has all of the sky in it
    name: 'pink',
    day: low(LAKE_DAY, 0.4, {
      sun: [1, 0.78, 0.64],
      bright: 2.6,
      glint: 3.6,
      zenith: [0.32, 0.4, 0.94],
      horizon: [0.76, 0.68, 1.02],
    }),
    sky: {
      low: [0.98, 0.76, 0.8],
      warm: [1, 0.8, 0.6],
      mid: [0.78, 0.62, 0.86],
      rise: 0.18,
      high: [0.28, 0.4, 0.8],
      disc: setting(LAKE_DAY, 0.1, 0.055, [1, 0.94, 0.78]),
      glow: 0.8,
      clouds: { lit: [1, 0.88, 0.86], dull: [0.74, 0.6, 0.82], many: 0.22, banks: 13 },
    },
    haze: { from: 900, over: 6500, air: [0.96, 0.8, 0.88] },
    motes: SNOWS,
  },
  {
    // the lights of the north stand over the snow, and in the ice; it is as bright as by day down here
    name: 'north',
    day: low(LAKE_DAY, 0.7, {
      sun: [0.72, 0.88, 1],
      bright: 1.55,
      glint: 3,
      zenith: [0.2, 0.5, 0.62],
      horizon: [0.42, 0.62, 0.95],
    }),
    sky: {
      low: [0.36, 0.62, 0.76],
      warm: [0.46, 0.72, 0.84],
      mid: [0.12, 0.27, 0.5],
      rise: 0.2,
      high: [0.05, 0.1, 0.28],
      disc: { ...setting(LAKE_DAY, 0.13, 0.05, [0.97, 0.98, 0.93]) },
      moon: true,
      glow: 0,
      clouds: { lit: [0.62, 0.86, 0.96], dull: [0.26, 0.48, 0.66], many: 0, banks: 6, tall: 14 },
      stars: 0.9,
      lights: 0.85,
    },
    haze: { from: 700, over: 6500, air: [0.4, 0.64, 0.8] },
  },
];

/** By the name an arena has where one plays in teams. */
export const HOURS = {
  arena: { all: STADIUM, round: [0, 1, 0, 2] },
  moon: { all: MOON, round: [0, 1, 0, 2] },
  fair: { all: BEACH, round: [0, 1] },
  gulch: { all: CANYON, round: [0, 1, 0, 2] },
  lake: { all: FROZEN, round: [0, 1, 0, 2] },
} as const satisfies Record<string, Hours>;
