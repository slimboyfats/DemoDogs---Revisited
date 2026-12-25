import type { Haze, Hour } from '../engine/afar';
import { lights, type Light } from '../engine/light';
import { normalize, type Vec3 } from '../engine/math';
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
  /** By what light the land beyond lies, where that is another than there is in the arena. */
  readonly land?: Light;
}

/** The hours an arena has, and in what order they come round there: by their places in that list. */
export interface Hours {
  readonly all: readonly Mood[];
  readonly round: readonly number[];
}

/** By which suns the land beyond lies in one or the other of them (`landOf` in engine/afar.ts). */
export function sunsOf({ all }: Hours): Vec3[] {
  return [...new Set(all.map(({ land, day }) => (land ?? day).from))];
}

/** One of them as it is out there. */
export function hourOf(hours: Hours, { sky, day, haze, land }: Mood): Hour {
  const own = land ? { day: lights(land), sun: land.from } : null;
  return { sky, sun: day.from, which: sunsOf(hours).indexOf((land ?? day).from), haze, own };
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

// ---- the stadium

const STADIUM: readonly Mood[] = [
  { name: 'sunny', day: ARENA_DAY, sky: CLEAR },
  {
    // the last match of the day: gold on the stands, and long shadows with the blue of the sky in them
    name: 'golden',
    day: low(ARENA_DAY, 0.4, {
      sun: [1, 0.79, 0.47],
      bright: 3.3,
      glint: 3.6,
      zenith: [0.27, 0.35, 0.8],
      horizon: [0.68, 0.6, 0.84],
    }),
    sky: {
      low: [0.97, 0.75, 0.72],
      warm: [1, 0.78, 0.46],
      mid: [0.82, 0.62, 0.78],
      rise: 0.17,
      high: [0.27, 0.42, 0.82],
      disc: setting(ARENA_DAY, 0.09, 0.06, [1, 0.95, 0.74]),
      glow: 0.9,
      clouds: { lit: [1, 0.87, 0.7], dull: [0.72, 0.47, 0.62], many: 0.42, banks: 14 },
    },
    haze: { from: 1700, over: 9000, air: [0.95, 0.76, 0.78] },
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
  {
    name: 'sunny',
    day: MOON_DAY,
    sky: {
      ...DARK,
    },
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
  },
  {
    // the sun goes down into the sea
    name: 'sunset',
    day: low(FAIR_DAY, 0.42, {
      sun: [1, 0.74, 0.48],
      bright: 2.7,
      glint: 3.6,
      zenith: [0.36, 0.34, 0.78],
      horizon: [0.78, 0.56, 0.8],
    }),
    sky: {
      low: [0.98, 0.68, 0.66],
      warm: [1, 0.72, 0.36],
      mid: [0.86, 0.5, 0.72],
      rise: 0.15,
      high: [0.32, 0.3, 0.72],
      disc: setting(FAIR_DAY, 0.055, 0.085, [1, 0.88, 0.5]),
      glow: 0.85,
      clouds: { lit: [1, 0.78, 0.62], dull: [0.68, 0.36, 0.58], many: 0.36, banks: 13 },
    },
    haze: { from: 1200, over: 8000, air: [0.98, 0.72, 0.7] },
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
    day: low(GULCH_DAY, 0.38, {
      sun: [1, 0.68, 0.4],
      bright: 3.2,
      glint: 3.6,
      zenith: [0.34, 0.32, 0.8],
      horizon: [0.74, 0.5, 0.8],
    }),
    sky: {
      low: [0.96, 0.6, 0.52],
      warm: [1, 0.66, 0.28],
      mid: [0.84, 0.42, 0.5],
      rise: 0.16,
      high: [0.34, 0.24, 0.56],
      disc: setting(GULCH_DAY, 0.1, 0.12, [1, 0.82, 0.42]),
      glow: 0.8,
      clouds: { lit: [1, 0.7, 0.5], dull: [0.6, 0.28, 0.44], many: 0.3, banks: 11 },
    },
    haze: { from: 800, over: 6500, air: [0.96, 0.64, 0.56] },
  },
];

// ---- the frozen lake

const FROZEN: readonly Mood[] = [
  { name: 'sunny', day: LAKE_DAY, sky: { ...CLEAR, low: [0.84, 0.92, 0.99] } },
  {
    // the tops of the mountains are pink, and the ice has all of the sky in it
    name: 'pink',
    day: low(LAKE_DAY, 0.4, {
      sun: [1, 0.76, 0.58],
      bright: 2.6,
      glint: 3.6,
      zenith: [0.3, 0.36, 0.84],
      horizon: [0.7, 0.62, 0.9],
    }),
    sky: {
      low: [0.98, 0.76, 0.8],
      warm: [1, 0.8, 0.6],
      mid: [0.78, 0.62, 0.86],
      rise: 0.18,
      high: [0.28, 0.4, 0.8],
      disc: setting(LAKE_DAY, 0.1, 0.055, [1, 0.94, 0.78]),
      glow: 0.8,
      clouds: { lit: [1, 0.86, 0.84], dull: [0.7, 0.54, 0.76], many: 0.4, banks: 13 },
    },
    haze: { from: 900, over: 6500, air: [0.94, 0.78, 0.88] },
  },
];

/** By the name an arena has where one plays in teams. */
export const HOURS = {
  arena: { all: STADIUM, round: [0, 1, 0, 2] },
  moon: { all: MOON, round: [0] },
  fair: { all: BEACH, round: [0, 1] },
  gulch: { all: CANYON, round: [0, 1] },
  lake: { all: FROZEN, round: [0, 1] },
} as const satisfies Record<string, Hours>;
