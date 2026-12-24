import { boots } from '../models/boots';
import { catBuggy, catMech, catTank } from '../models/cats';
import { king } from '../models/king';
import { lorry } from '../models/lorry';
import { mouse } from '../models/mouse';
import { catRadar, catTower, catTurret } from '../models/posts';
import { gunWagon, milkWagon, rearWagon, rig, woolWagon } from '../models/train';
import type { Garaged } from './garage';
import { BUGGY, MECH, MUSCLE, TANK, type GunSpec, type Spec } from './specs';

/**
 * What the cats have on their side. The rules know them as they know everyone else, by a spec; what
 * they do is in minds.ts. Their rounds are big, bright and slow: one who keeps moving gets by.
 */
export const CATS = [
  'cat-tower',
  'cat-turret',
  'cat-radar',
  'cat-tank',
  'cat-mech',
  'cat-buggy',
  'cat-truck',
  'cat-mouse',
  'cat-king',
  'cat-rig',
  'cat-wagon',
  'cat-tanker',
  'cat-woolly',
  'cat-rear',
  'cat-boots',
] as const;
export type Cat = (typeof CATS)[number];
/** The big ones, of which a mission has one, at its end; what the longest of them pulls; and all the
 * others. */
export type Giant = 'cat-king' | 'cat-rig' | 'cat-boots';
export type Wagon = 'cat-wagon' | 'cat-tanker' | 'cat-woolly' | 'cat-rear';
export type Small = Exclude<Cat, Giant | Wagon>;
/** What is needed for each of the big ones. */
const BIGS: Readonly<Record<Giant, readonly Cat[]>> = {
  'cat-king': ['cat-king'],
  'cat-rig': ['cat-rig', 'cat-wagon', 'cat-tanker', 'cat-woolly', 'cat-rear'],
  'cat-boots': ['cat-boots'],
};
const ALL_BIG = Object.values(BIGS).flat();
/** The cats there are on a mission that ends with one of the big ones. */
export const catsWith = (big: Giant): readonly Cat[] => [
  ...BIGS[big],
  ...CATS.filter((c) => !ALL_BIG.includes(c)),
];

/** How well they aim, all of them: they turn their guns slowly, and shoot a little behind whoever
 * keeps moving. */
const AIMS = { swings: 3, leads: 0.6 } as const;
/** The two barrels out of a cat's mouth, on their towers and in their pits. */
const SNOUT: GunSpec = {
  part: 'gun',
  mouths: [
    [27, 2.6, 3],
    [27, 7.4, 3],
  ],
  every: 0.15,
  bite: 3,
  hurt: 3,
  speed: 300,
  stray: 0.035,
  slug: 3.4,
  ...AIMS,
  swings: 2.2,
};
const NONE: Spec['big'] = {
  part: 'body',
  mouths: [[0, 0, 0]],
  every: 9,
  speed: 300,
  r: 0,
  holds: 0,
};

/** What stands where it was built: only its head turns, and nobody pushes it about. */
const POST: Spec = {
  ...MUSCLE,
  kind: 'post',
  mass: 40,
  top: 0,
  push: 0,
  ram: 3,
  wheel: 0,
  pipes: [],
  travel: 0,
  gun: SNOUT,
  big: NONE,
  nose: [0, 0, 0],
};
const corners = (n: number): Spec['feet'] => [
  { x: n, y: -n },
  { x: n, y: n },
  { x: -n, y: -n },
  { x: -n, y: n },
];
const HEAD: Spec['core'] = {
  part: 'head',
  boxes: [{ from: [7, 16, 3], to: [21, 30, 15] }],
  heart: 0.5,
  whole: 0.55,
};

/** A gun on the shoulder of a big one: two barrels under a round shield. */
const CLAW: GunSpec = {
  part: 'claw-r',
  twin: 'claw-l',
  mouths: [
    [53, 7.4, 9],
    [53, 14.6, 9],
  ],
  every: 0.14,
  bite: 3.4,
  hurt: 3,
  speed: 300,
  stray: 0.05,
  slug: 4,
  swings: 1.6,
  arc: 1.3,
  leads: 0.7,
};
/** The same on the road train, by itself and all the way round. */
const NECK: GunSpec = {
  part: 'gun',
  mouths: CLAW.mouths,
  every: 0.15,
  bite: 3,
  hurt: 3,
  speed: 310,
  stray: 0.04,
  slug: 3.6,
  ...AIMS,
  swings: 2.4,
};

/** A length of the road train: as heavy as nine cars, and it goes where it is pulled. */
const WAGON: Spec = {
  ...MUSCLE,
  mass: 9,
  rough: 1,
  push: 170,
  stop: 220,
  turn: 1.6,
  nimble: 4,
  ram: 6,
  hull: { long: 46, wide: 23, low: 5, high: 42 },
  feet: [
    { part: 'wheel-fr', x: 29, y: -19 },
    { part: 'wheel-fl', x: 29, y: 19 },
    { part: 'wheel-rr', x: -20, y: -19 },
    { part: 'wheel-rl', x: -20, y: 19 },
  ],
  wheel: 9.5,
  pipes: [],
  spring: 9,
  damp: 0.5,
  travel: 4,
  gun: NECK,
  big: NONE,
  core: {
    part: 'body',
    boxes: [{ from: [20, 12, 12], to: [72, 36, 34] }],
    heart: 0.4,
    whole: 0.5,
  },
  frail: { round: 0.0052, blast: 0.125 },
  mid: 28,
  nose: [90, 24, 30],
};

const SPECS: Readonly<Record<Cat, Spec>> = {
  'cat-tower': {
    ...POST,
    hull: { long: 24, wide: 24, low: 0, high: 60 },
    feet: corners(21),
    core: HEAD,
    vital: ['body'],
    frail: { round: 0.04, blast: 1.2 },
    mid: 54,
  },
  'cat-turret': {
    ...POST,
    hull: { long: 27, wide: 27, low: 0, high: 30 },
    feet: corners(20),
    core: HEAD,
    frail: { round: 0.026, blast: 0.55 },
    mid: 22,
  },
  'cat-radar': {
    ...POST,
    hull: { long: 26, wide: 22, low: 0, high: 40 },
    feet: corners(20),
    gun: { ...SNOUT, part: 'body' },
    core: {
      part: 'body',
      boxes: [{ from: [16, 14, 22], to: [36, 30, 40] }],
      heart: 0.4,
      whole: 0.5,
    },
    frail: { round: 0.017, blast: 0.36 },
    mid: 30,
  },
  'cat-tank': {
    ...TANK,
    top: 150,
    push: 120,
    turn: 1.5,
    gun: { ...TANK.gun, every: 0.2, bite: 3, hurt: 3, speed: 300, stray: 0.03, slug: 3.4, ...AIMS },
    big: { ...TANK.big, every: 2.6, speed: 330, r: 17, holds: 999, slug: 6 },
    frail: { round: 0.014, blast: 0.4 },
  },
  'cat-mech': {
    ...MECH,
    top: 165,
    push: 200,
    turn: 1.8,
    gun: {
      ...MECH.gun,
      every: 0.12,
      bite: 3,
      hurt: 2.4,
      speed: 310,
      stray: 0.05,
      slug: 3,
      ...AIMS,
    },
    big: { ...MECH.big, every: 0.5, speed: 260, r: 13, holds: 999, slug: 5 },
    frail: { round: 0.014, blast: 0.38 },
  },
  'cat-buggy': {
    ...BUGGY,
    top: 285,
    gun: {
      ...BUGGY.gun,
      every: 0.13,
      bite: 2.6,
      hurt: 2,
      speed: 330,
      stray: 0.05,
      slug: 2.8,
      ...AIMS,
    },
    frail: { round: 0.045, blast: 1 },
  },
  'cat-truck': {
    ...MUSCLE,
    mass: 2.8,
    top: 178,
    push: 120,
    stop: 300,
    turn: 1.7,
    nimble: 5,
    ram: 2.2,
    hull: { long: 50, wide: 18, low: 6, high: 26 },
    feet: [
      { part: 'wheel-fr', x: 36, y: -14 },
      { part: 'wheel-fl', x: 36, y: 14 },
      { part: 'wheel-rr', x: -30, y: -14 },
      { part: 'wheel-rl', x: -30, y: 14 },
    ],
    wheel: 8.5,
    pipes: [[21 - 52, 15, 46]],
    spring: 10,
    damp: 0.4,
    gun: { ...SNOUT, part: 'body' },
    big: NONE,
    core: {
      part: 'load',
      boxes: [{ from: [6, 8, 8], to: [62, 26, 26] }],
      heart: 0.7,
      whole: 0.7,
    },
    vital: ['body'],
    frail: { round: 0.024, blast: 0.55 },
    mid: 28,
    nose: [98, 19, 20],
  },
  'cat-mouse': {
    ...MUSCLE,
    mass: 0.3,
    top: 250,
    rough: 1,
    push: 330,
    turn: 4,
    nimble: 12,
    ram: 0.3,
    hull: { long: 14, wide: 9, low: 2, high: 14 },
    feet: [
      { part: 'wheel-fr', x: 8, y: -7 },
      { part: 'wheel-fl', x: 8, y: 7 },
      { part: 'wheel-rr', x: -8, y: -7 },
      { part: 'wheel-rl', x: -8, y: 7 },
    ],
    wheel: 3.5,
    pipes: [],
    spring: 16,
    travel: 2,
    gun: { ...SNOUT, part: 'body' },
    big: NONE,
    core: {
      part: 'body',
      boxes: [{ from: [16, 7, 4], to: [30, 17, 13] }],
      heart: 0.6,
      whole: 0.6,
    },
    frail: { round: 0.2, blast: 2 },
    mid: 8,
    nose: [30, 12, 12],
    safe: [],
  },
  'cat-king': {
    ...TANK,
    kind: 'beast',
    mass: 16,
    top: 118,
    push: 90,
    stop: 160,
    turn: 0.9,
    nimble: 3,
    ram: 6,
    climbs: 0,
    hull: { long: 66, wide: 42, low: 5, high: 48 },
    feet: [
      { part: 'track-fr', x: 40, y: -33 },
      { part: 'track-fl', x: 40, y: 33 },
      { part: 'track-rr', x: -40, y: -33 },
      { part: 'track-rl', x: -40, y: 33 },
    ],
    wheel: 7,
    pipes: [
      [-68, -14, 50],
      [-68, 14, 50],
    ],
    spring: 7,
    damp: 0.5,
    gun: CLAW,
    big: {
      part: 'head',
      mouths: [[60, 39, 6]],
      every: 0.24,
      speed: 230,
      r: 16,
      holds: 999,
      slug: 7,
    },
    core: {
      part: 'milk',
      boxes: [{ from: [4, 6, 6], to: [42, 28, 30] }],
      heart: 0.45,
      whole: 0.45,
    },
    vital: ['body'],
    frail: { round: 0.0015, blast: 0.042 },
    mid: 52,
    nose: [60, 39, 6],
    safe: ['dog', 'track-rr', 'track-rl', 'track-fr', 'track-fl'],
  },
  'cat-rig': {
    ...WAGON,
    push: 240,
    // he keeps to the road at any speed, as if there were rails on it
    turn: 2.6,
    nimble: 8,
    grip: 15,
    hull: { long: 58, wide: 27, low: 5, high: 50 },
    feet: [
      { part: 'wheel-fr', x: 32, y: -19 },
      { part: 'wheel-fl', x: 32, y: 19 },
      { part: 'wheel-rr', x: -32, y: -19 },
      { part: 'wheel-rl', x: -32, y: 19 },
    ],
    pipes: [
      [-34, -17, 60],
      [-34, 17, 60],
    ],
    core: {
      part: 'body',
      boxes: [{ from: [16, 12, 12], to: [64, 36, 36] }],
      heart: 0.4,
      whole: 0.5,
    },
    frail: { round: 0.0058, blast: 0.13 },
    mid: 32,
  },
  'cat-wagon': {
    ...WAGON,
    gun: {
      ...NECK,
      mouths: [
        [52, 20.4, 6],
        [52, 25.6, 6],
      ],
    },
  },
  'cat-tanker': {
    ...WAGON,
    core: {
      part: 'load',
      boxes: [{ from: [6, 8, 8], to: [62, 26, 26] }],
      heart: 0.6,
      whole: 0.6,
    },
    vital: ['body'],
    safe: [],
    gun: { ...NECK, part: 'body' },
    frail: { round: 0.007, blast: 0.17 },
    mid: 36,
  },
  'cat-woolly': { ...WAGON, gun: { ...NECK, mouths: [[30, 17, 36]], swings: 1.8 } },
  'cat-rear': WAGON,
  'cat-boots': {
    ...MECH,
    mass: 18,
    top: 92,
    push: 120,
    stop: 200,
    turn: 1.5,
    nimble: 4,
    grip: 9,
    ram: 6,
    hull: { long: 32, wide: 42, low: 0, high: 150 },
    feet: [
      { x: 26, y: -26 },
      { x: 26, y: 26 },
      { x: -16, y: -26 },
      { x: -16, y: 26 },
    ],
    pipes: [],
    spring: 9,
    damp: 0.8,
    stride: 170,
    gun: { ...CLAW, part: 'arm-r', twin: 'arm-l' },
    big: {
      part: 'torso',
      mouths: [[74, 56, 8]],
      every: 0.24,
      speed: 230,
      r: 15,
      holds: 999,
      slug: 7,
    },
    core: {
      part: 'torso',
      boxes: [{ from: [22, 40, 12], to: [52, 72, 44] }],
      heart: 0.4,
      whole: 0.45,
    },
    vital: [],
    frail: { round: 0.0013, blast: 0.036 },
    mid: 118,
    nose: [70, 56, 30],
    safe: ['dog', 'hips', 'thigh-r', 'thigh-l', 'shin-r', 'shin-l', 'foot-r', 'foot-l'],
  },
};

const one = (
  cat: Cat,
  name: string,
  dog: string,
  voice: number,
  color: string,
  model: Garaged['model'],
): Garaged => ({ name, says: '', dog, voice, color, spec: SPECS[cat], model });

export const CATTERY: Readonly<Record<Cat, Garaged>> = {
  'cat-tower': one('cat-tower', 'WATCHTOWER', 'SCRATCH', 1.3, '#b05cff', catTower),
  'cat-turret': one('cat-turret', 'GUN PIT', 'SOOT', 1.1, '#b05cff', catTurret),
  'cat-radar': one('cat-radar', 'RADAR', 'WHISKERS', 1.5, '#ff5fae', catRadar),
  'cat-tank': one('cat-tank', 'PROWLER', 'CLAWS', 0.8, '#8a3fe0', catTank),
  'cat-mech': one('cat-mech', 'STALKER', 'SHADOW', 0.9, '#8a3fe0', catMech),
  'cat-buggy': one('cat-buggy', 'SCAMPER', 'GINGER', 1.6, '#b05cff', catBuggy),
  'cat-truck': one('cat-truck', 'MILK LORRY', 'CREAM', 1.2, '#ffffff', lorry),
  'cat-mouse': one('cat-mouse', 'CLOCKWORK MOUSE', 'SQUEAK', 2.4, '#d0d0d0', mouse),
  'cat-king': one('cat-king', 'KING MITTENS', 'KING MITTENS', 0.55, '#ff2f7e', king),
  'cat-rig': one('cat-rig', 'LONG TOM', 'LONG TOM', 0.5, '#ff2f7e', rig),
  'cat-wagon': one('cat-wagon', 'GUN WAGON', 'LONG TOM', 0.7, '#ff2f7e', gunWagon),
  'cat-tanker': one('cat-tanker', 'MILK WAGON', 'LONG TOM', 0.7, '#ffffff', milkWagon),
  'cat-woolly': one('cat-woolly', 'WOOL THROWER', 'LONG TOM', 0.7, '#ff2f7e', woolWagon),
  'cat-rear': one('cat-rear', 'TAIL END', 'LONG TOM', 0.7, '#ff2f7e', rearWagon),
  'cat-boots': one('cat-boots', 'GENERAL BOOTS', 'GENERAL BOOTS', 0.5, '#ff2f7e', boots),
};
