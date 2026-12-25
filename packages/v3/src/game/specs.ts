import type { Vec3 } from '../engine/math';

/** A gun: which part it is, where the shots leave it, and what they do. */
export interface GunSpec {
  readonly part: string;
  /** Its mouths, in the part's own blocks. */
  readonly mouths: readonly Vec3[];
  /** Seconds between shots. */
  readonly every: number;
  /** How big a bite a shot takes, how much of a round's harm it does, and how fast it flies. */
  readonly bite: number;
  readonly hurt: number;
  readonly speed: number;
  /** How far it strays, in radians. */
  readonly stray: number;
  /** Another part that has the same gun: the two take turns. */
  readonly twin?: string;
  /** What it shoots is a slow, bright lump, so many blocks across, that one can see coming. */
  readonly slug?: number;
  /** How fast it is turned, in radians a second, how far round to either side it goes, and how much
   * of the way whoever it aims at will go meanwhile it reckons with, 0 to 1. None said: very fast,
   * all the way round, and all of it. */
  readonly swings?: number;
  readonly arc?: number;
  readonly leads?: number;
}

/** How a make jumps, flips and lands: what one tells it from the others by with one's eyes shut. */
export interface Aloft {
  /** How fast it goes up, how hard it comes down and how much of that throws it up again as it lands:
   * the first two the car being 1, the last a part of 1. */
  readonly up: number;
  readonly falls: number;
  readonly bounces: number;
  /** How much faster a flip makes it, in blocks a second, and how many seconds it takes to go over. */
  readonly bursts: number;
  readonly takes: number;
}

/** What a make of vehicle is like to drive and to fight with. Lengths are blocks, times seconds. */
export interface Spec {
  /** How it goes: on wheels, tracks, legs, air, not at all, or on four paws. */
  readonly kind: 'car' | 'tank' | 'mech' | 'hover' | 'post' | 'beast';
  /** How heavy it is, the car being 1. */
  readonly mass: number;
  readonly top: number;
  /** How much of that it keeps off the road. */
  readonly rough: number;
  readonly push: number;
  readonly stop: number;
  /** How fast it turns at most, in radians a second, and how soon it follows the wheel. */
  readonly turn: number;
  readonly nimble: number;
  /** How well it holds the road sideways, and how well with the brakes on in a bend. */
  readonly grip: number;
  readonly loose: number;
  /** How hard it goes through what it hits, the car being 1. */
  readonly ram: number;
  /** How high another may be for it to roll right over it, if it is lighter too; 0: it never does. */
  readonly climbs: number;
  /** Half its length and width, and between which heights it bumps into things. */
  readonly hull: {
    readonly long: number;
    readonly wide: number;
    readonly low: number;
    readonly high: number;
  };
  /** Where it stands on the ground: front right, front left, rear right, rear left. */
  readonly feet: readonly { readonly part?: string; readonly x: number; readonly y: number }[];
  /** How big its wheels are, where it has any. */
  readonly wheel: number;
  /** Where the flames of its boost come out: behind it, or under a mech's feet. */
  readonly pipes: readonly Vec3[];
  /** How stiff it is on its springs, and how soon it stops bouncing. */
  readonly spring: number;
  readonly damp: number;
  /** How far its wheels go up and down under it. */
  readonly travel: number;
  /** How far it leans out of a bend, back as it pulls away and down as it stops, the car being 1. */
  readonly sways: number;
  /** What it is like off the ground, where one can jump. */
  readonly air: Aloft;
  /** How far one on two legs gets with a step of each, if that is not what a mech does. */
  readonly stride?: number;
  readonly gun: GunSpec;
  /** What it throws rockets with, and how many it has to begin with. */
  readonly big: Omit<GunSpec, 'stray' | 'bite' | 'hurt'> & {
    readonly r: number;
    readonly holds: number;
  };
  /** The part that holds the engine and the fuel, and where in it they are: shot out, it goes up. */
  readonly core: {
    readonly part: string;
    readonly boxes: readonly { readonly from: Vec3; readonly to: Vec3 }[];
    /** With less than this much left of one of them, or of the whole part, it is over. */
    readonly heart: number;
    readonly whole: number;
  };
  /** Parts it cannot stand without: they do not come off, but with too little left of one it goes. */
  readonly vital: readonly string[];
  /**
   * What one round and one rocket well placed do to its frame: at 1 it breaks up, whatever is left
   * of it.
   */
  readonly frail: { readonly round: number; readonly blast: number };
  /** How high its middle is: what others aim at. */
  readonly mid: number;
  /** Where on its core, in the blocks of that, a weapon out of a crate is bolted: over its nose. */
  readonly nose: Vec3;
  /** Parts nothing can hurt. */
  readonly safe: readonly string[];
}

/** The four wheels of a car as the ground feels them. */
const four = (front: number, rear: number, wide: number): Spec['feet'] => [
  { part: 'wheel-fr', x: front, y: -wide },
  { part: 'wheel-fl', x: front, y: wide },
  { part: 'wheel-rr', x: -rear, y: -wide },
  { part: 'wheel-rl', x: -rear, y: wide },
];

/** The two barrels on a car's roof. */
const ROOF_GUN: GunSpec = {
  part: 'gun',
  mouths: [
    [24, 4.5, 5],
    [24, 7.5, 5],
  ],
  every: 0.085,
  bite: 3.4,
  hurt: 1,
  speed: 980,
  stray: 0.022,
};
/** Six small ones that go round: more rounds, each does less. */
const GATLING: GunSpec = {
  part: 'gun',
  mouths: [
    [30, 8, 9],
    [30, 6, 9],
    [30, 5, 7],
    [30, 7, 6],
    [30, 9, 7],
  ],
  every: 0.055,
  bite: 2.8,
  hurt: 0.66,
  speed: 1020,
  stray: 0.034,
};
/** Two big ones that thump. */
const twin = (up: number): GunSpec => ({
  part: 'gun',
  mouths: [
    [38, 7, 7.5 + up],
    [38, 13, 7.5 + up],
  ],
  every: 0.17,
  bite: 4.6,
  hurt: 1.9,
  speed: 920,
  stray: 0.018,
});

/** The muscle car: does everything well. What the others are is told from it. */
export const MUSCLE: Spec = {
  kind: 'car',
  mass: 1,
  top: 300,
  rough: 0.76,
  push: 210,
  stop: 420,
  turn: 3,
  nimble: 9.5,
  grip: 7.5,
  loose: 1.7,
  ram: 1,
  climbs: 0,
  hull: { long: 32, wide: 14.5, low: 6, high: 14 },
  feet: four(18, 20, 12),
  wheel: 6.5,
  pipes: [
    [-34, -6, 4],
    [-34, 6, 4],
  ],
  spring: 15,
  damp: 0.36,
  travel: 5,
  sways: 1.1,
  air: { up: 1, falls: 1, bounces: 0.45, bursts: 190, takes: 0.56 },
  gun: ROOF_GUN,
  big: { part: 'gun', mouths: [[14, 6, 7]], every: 0.7, speed: 620, r: 17, holds: 3 },
  core: {
    part: 'body',
    boxes: [
      { from: [44, 11, 5], to: [57, 21, 13] },
      { from: [10, 11, 5], to: [21, 21, 12] },
    ],
    heart: 0.5,
    whole: 0.6,
  },
  vital: [],
  frail: { round: 0.021, blast: 0.42 },
  mid: 10,
  nose: [55, 16, 16],
  safe: ['dog'],
};

/** Light, quick to turn, as fast on grass as on the road, and it bounces about. */
export const BUGGY: Spec = {
  ...MUSCLE,
  mass: 0.75,
  top: 290,
  rough: 0.95,
  push: 260,
  turn: 3.3,
  nimble: 11,
  grip: 6.6,
  ram: 0.8,
  hull: { long: 29, wide: 17, low: 6, high: 15 },
  feet: four(18, 19, 14),
  wheel: 8,
  pipes: [
    [-29, -7.5, 19],
    [-29, 7.5, 19],
  ],
  spring: 11.5,
  damp: 0.3,
  sways: 1.5,
  air: { up: 1.08, falls: 0.95, bounces: 0.66, bursts: 180, takes: 0.46 },
  gun: GATLING,
  big: { ...MUSCLE.big, mouths: [[13, 7, 11]] },
  core: {
    part: 'body',
    boxes: [{ from: [3, 11, 7], to: [14, 19, 14] }],
    heart: 0.5,
    whole: 0.55,
  },
  frail: { round: 0.025, blast: 0.48 },
  mid: 13,
  nose: [50, 15, 14],
};

/** High, strong, at home off the road, with a gun that thumps. */
export const PICKUP: Spec = {
  ...MUSCLE,
  mass: 1.6,
  top: 284,
  rough: 0.93,
  push: 215,
  turn: 2.75,
  nimble: 7.5,
  ram: 1.6,
  hull: { long: 36, wide: 16.5, low: 7, high: 17 },
  feet: four(20, 21, 13),
  wheel: 8,
  pipes: [
    [-37, -10, 7],
    [-37, 10, 7],
  ],
  spring: 12,
  damp: 0.32,
  sways: 1.4,
  air: { up: 0.98, falls: 1, bounces: 0.5, bursts: 180, takes: 0.6 },
  gun: twin(15),
  big: {
    part: 'pod',
    mouths: [
      [19, 3, 3],
      [19, 8, 3],
    ],
    every: 0.6,
    speed: 620,
    r: 17,
    holds: 4,
  },
  core: {
    part: 'body',
    boxes: [
      { from: [52, 10, 9], to: [66, 26, 18] },
      { from: [28, 9, 9], to: [44, 27, 18] },
    ],
    heart: 0.5,
    whole: 0.6,
  },
  frail: { round: 0.015, blast: 0.33 },
  mid: 14,
  nose: [61, 18, 20],
};

/** The fastest there is, glued to the road, lost on grass, and it does not take much. */
export const RACER: Spec = {
  ...MUSCLE,
  mass: 0.9,
  top: 318,
  rough: 0.6,
  push: 235,
  stop: 480,
  turn: 3.1,
  nimble: 11.5,
  grip: 9.5,
  ram: 0.9,
  hull: { long: 34, wide: 15.5, low: 4, high: 12 },
  feet: four(19, 21, 12),
  wheel: 6,
  pipes: [
    [-35, -2.5, 6],
    [-35, 2.5, 6],
  ],
  spring: 20,
  damp: 0.45,
  sways: 0.5,
  air: { up: 0.94, falls: 1.08, bounces: 0.25, bursts: 225, takes: 0.5 },
  gun: GATLING,
  big: { ...MUSCLE.big, mouths: [[13, 7, 11]] },
  core: {
    part: 'body',
    boxes: [
      { from: [4, 11, 4], to: [20, 23, 11] },
      { from: [48, 11, 4], to: [60, 23, 8] },
    ],
    heart: 0.5,
    whole: 0.6,
  },
  frail: { round: 0.026, blast: 0.5 },
  mid: 9,
  nose: [56, 17, 11],
};

/** A lorry without its load: slow to turn, hard to stop, and what it hits moves. */
export const HAULER: Spec = {
  ...MUSCLE,
  mass: 2.5,
  top: 280,
  rough: 0.8,
  push: 180,
  stop: 360,
  turn: 2.4,
  nimble: 6,
  grip: 7,
  ram: 2.5,
  hull: { long: 41, wide: 18, low: 6, high: 24 },
  feet: four(24, 27, 14),
  wheel: 8.5,
  pipes: [
    [-22, -12, 48],
    [-22, 12, 48],
  ],
  spring: 11,
  damp: 0.4,
  sways: 1.7,
  air: { up: 0.94, falls: 1.05, bounces: 0.3, bursts: 165, takes: 0.7 },
  gun: twin(0),
  big: {
    part: 'pod',
    mouths: [
      [19, 3, 8],
      [19, 8, 8],
      [19, 3, 3],
      [19, 8, 3],
    ],
    every: 0.5,
    speed: 600,
    r: 17,
    holds: 4,
  },
  core: {
    part: 'body',
    boxes: [
      { from: [50, 11, 12], to: [74, 27, 23] },
      { from: [27, 12, 13], to: [44, 26, 24] },
    ],
    heart: 0.5,
    whole: 0.6,
  },
  frail: { round: 0.011, blast: 0.27 },
  mid: 20,
  nose: [68, 19, 26],
};

/** On wheels as high as a car: slow to turn over, soft on its springs, and it drives right over
 * whoever is lower than it is. */
export const MONSTER: Spec = {
  ...MUSCLE,
  mass: 2.2,
  top: 284,
  rough: 0.98,
  push: 225,
  stop: 380,
  turn: 2.7,
  nimble: 7,
  grip: 7,
  ram: 2.4,
  climbs: 17.5,
  hull: { long: 34, wide: 20, low: 7, high: 27 },
  feet: four(21, 21, 16),
  wheel: 13.5,
  pipes: [
    [-34, -7, 26],
    [-34, 7, 26],
  ],
  spring: 9,
  damp: 0.26,
  travel: 10,
  sways: 2,
  air: { up: 1.07, falls: 0.92, bounces: 0.72, bursts: 165, takes: 0.68 },
  gun: GATLING,
  big: {
    part: 'pod',
    mouths: [
      [19, 3, 8],
      [19, 8, 8],
      [19, 3, 3],
      [19, 8, 3],
    ],
    every: 0.55,
    speed: 610,
    r: 17,
    holds: 4,
  },
  core: {
    part: 'body',
    boxes: [
      { from: [43, 13, 27], to: [56, 33, 36] },
      { from: [22, 13, 24], to: [36, 33, 33] },
    ],
    heart: 0.5,
    whole: 0.6,
  },
  frail: { round: 0.013, blast: 0.3 },
  mid: 33,
  nose: [58, 23, 37],
};

/** On a cushion of air: as fast over grass as over the road, over holes and mines as if they were
 * not there, and round a bend it goes wide. */
export const HOVER: Spec = {
  ...MUSCLE,
  kind: 'hover',
  mass: 1.15,
  top: 298,
  rough: 1,
  push: 200,
  stop: 300,
  turn: 3.2,
  nimble: 8,
  grip: 3.4,
  loose: 1.3,
  ram: 0.9,
  hull: { long: 33, wide: 19, low: 6, high: 15 },
  feet: [
    { part: 'skirt-r', x: 22, y: -14 },
    { part: 'skirt-l', x: 22, y: 14 },
    { part: 'skirt-r', x: -22, y: -14 },
    { part: 'skirt-l', x: -22, y: 14 },
  ],
  wheel: 0,
  pipes: [
    [-34, -13, 20],
    [-34, 13, 20],
  ],
  spring: 8,
  damp: 0.4,
  sways: 1.2,
  air: { up: 1, falls: 0.8, bounces: 0.3, bursts: 185, takes: 0.62 },
  gun: GATLING,
  big: {
    part: 'pod',
    mouths: [
      [19, 3, 3],
      [19, 8, 3],
    ],
    every: 0.65,
    speed: 620,
    r: 17,
    holds: 3,
  },
  core: {
    part: 'body',
    boxes: [
      { from: [15, 17, 14], to: [27, 25, 25] },
      { from: [40, 13, 9], to: [56, 29, 18] },
    ],
    heart: 0.5,
    whole: 0.6,
  },
  frail: { round: 0.018, blast: 0.38 },
  mid: 15,
  nose: [54, 21, 16],
};

export const TANK: Spec = {
  kind: 'tank',
  mass: 3.4,
  top: 262,
  rough: 0.95,
  push: 165,
  stop: 360,
  turn: 2.2,
  nimble: 5,
  grip: 8,
  loose: 3,
  ram: 3,
  climbs: 0,
  hull: { long: 38, wide: 21, low: 7, high: 17 },
  feet: [
    { part: 'track-r', x: 27, y: -17 },
    { part: 'track-l', x: 27, y: 17 },
    { part: 'track-r', x: -27, y: -17 },
    { part: 'track-l', x: -27, y: 17 },
  ],
  wheel: 6.5,
  pipes: [
    [-40, -15, 15],
    [-40, 15, 15],
  ],
  spring: 11,
  damp: 0.42,
  travel: 5,
  sways: 0.8,
  air: { up: 0.93, falls: 1.12, bounces: 0.12, bursts: 160, takes: 0.7 },
  gun: {
    part: 'turret',
    mouths: [[34, 12, 13]],
    every: 0.11,
    bite: 3.3,
    hurt: 1,
    speed: 980,
    stray: 0.02,
  },
  big: { part: 'barrel', mouths: [[48, 3.5, 3.5]], every: 1, speed: 820, r: 21, holds: 5 },
  core: { part: 'body', boxes: [{ from: [6, 14, 5], to: [22, 28, 13] }], heart: 0.5, whole: 0.65 },
  vital: [],
  frail: { round: 0.008, blast: 0.21 },
  mid: 13,
  nose: [70, 22, 16],
  safe: ['dog'],
};

export const MECH: Spec = {
  kind: 'mech',
  mass: 2.6,
  top: 268,
  rough: 0.97,
  push: 280,
  stop: 520,
  turn: 3,
  nimble: 6,
  grip: 12,
  loose: 6,
  ram: 2.2,
  climbs: 0,
  hull: { long: 15, wide: 21, low: 7, high: 40 },
  feet: [
    { x: 9, y: -12 },
    { x: 9, y: 12 },
    { x: -9, y: -12 },
    { x: -9, y: 12 },
  ],
  wheel: 0,
  pipes: [
    [-6, -14, 4],
    [-6, 14, 4],
  ],
  spring: 12,
  damp: 0.7,
  travel: 5,
  sways: 1,
  air: { up: 1.07, falls: 1.05, bounces: 0.2, bursts: 170, takes: 0.52 },
  gun: {
    part: 'arm-l',
    mouths: [[42, 7, 8]],
    every: 0.07,
    bite: 3,
    hurt: 0.85,
    speed: 980,
    stray: 0.03,
  },
  big: {
    part: 'rockets',
    mouths: [
      [16, 4, 5],
      [16, 10, 5],
    ],
    every: 0.45,
    speed: 600,
    r: 15,
    holds: 5,
  },
  core: {
    part: 'torso',
    boxes: [{ from: [10, 16, 6], to: [24, 30, 18] }],
    heart: 0.5,
    whole: 0.6,
  },
  vital: ['hips', 'thigh-r', 'thigh-l', 'shin-r', 'shin-l', 'foot-r', 'foot-l'],
  frail: { round: 0.015, blast: 0.27 },
  mid: 72,
  nose: [36, 23, 24],
  safe: ['dog'],
};
