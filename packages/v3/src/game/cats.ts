import { catBuggy, catMech, catTank } from '../models/cats';
import { king } from '../models/king';
import { lorry } from '../models/lorry';
import { mouse } from '../models/mouse';
import { catRadar, catTower, catTurret } from '../models/posts';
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
] as const;
export type Cat = (typeof CATS)[number];
/** The big ones, of which a mission has one, at its end; and all the others. */
export type Giant = 'cat-king';
export type Small = Exclude<Cat, Giant>;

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
    gun: {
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
    },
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
};
