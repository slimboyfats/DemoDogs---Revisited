import type { Vec3 } from '../engine/math';
import { M } from '../engine/materials';
import { car } from '../models/car';
import type { Vehicle as Model } from '../models/kit';
import { mech } from '../models/mech';
import { tank } from '../models/tank';

/** A gun: which part it is, where the shots leave it, and what they do. */
export interface GunSpec {
  readonly part: string;
  /** Its mouths, in the part's own blocks. */
  readonly mouths: readonly Vec3[];
  /** Seconds between shots. */
  readonly every: number;
  /** How big a bite a shot takes, and how fast it flies. */
  readonly bite: number;
  readonly speed: number;
  /** How far it strays, in radians. */
  readonly stray: number;
}

/** What a make of vehicle is like to drive and to fight with. Lengths are blocks, times seconds. */
export interface Spec {
  readonly kind: 'car' | 'tank' | 'mech';
  /** How heavy it is, the car being 1. */
  readonly mass: number;
  readonly top: number;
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
  /** Half its length and width, and between which heights it bumps into things. */
  readonly hull: {
    readonly long: number;
    readonly wide: number;
    readonly low: number;
    readonly high: number;
  };
  /** Where it stands on the ground: front right, front left, rear right, rear left. */
  readonly feet: readonly { readonly part?: string; readonly x: number; readonly y: number }[];
  /** How stiff it is on its springs, and how soon it stops bouncing. */
  readonly spring: number;
  readonly damp: number;
  readonly gun: GunSpec;
  readonly big: Omit<GunSpec, 'stray' | 'bite'> & { readonly r: number };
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
  /** Parts nothing can hurt. */
  readonly safe: readonly string[];
  readonly model: () => Model;
}

export const muscle = (paint: number, dark: number, stripe: number, number: number): Spec => ({
  kind: 'car',
  mass: 1,
  top: 300,
  push: 210,
  stop: 420,
  turn: 3,
  nimble: 9.5,
  grip: 7.5,
  loose: 1.7,
  ram: 1,
  hull: { long: 32, wide: 14.5, low: 6, high: 14 },
  feet: [
    { part: 'wheel-fr', x: 18, y: -12 },
    { part: 'wheel-fl', x: 18, y: 12 },
    { part: 'wheel-rr', x: -20, y: -12 },
    { part: 'wheel-rl', x: -20, y: 12 },
  ],
  spring: 15,
  damp: 0.36,
  gun: {
    part: 'gun',
    mouths: [
      [24, 4.5, 5],
      [24, 7.5, 5],
    ],
    every: 0.085,
    bite: 3.4,
    speed: 980,
    stray: 0.022,
  },
  big: { part: 'gun', mouths: [[14, 6, 7]], every: 1.1, speed: 620, r: 17 },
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
  safe: ['dog'],
  model: () => car({ paint, dark, stripe, number }),
});

export const heavy = (): Spec => ({
  kind: 'tank',
  mass: 3.4,
  top: 236,
  push: 150,
  stop: 360,
  turn: 2.1,
  nimble: 5,
  grip: 8,
  loose: 3,
  ram: 3,
  hull: { long: 38, wide: 21, low: 7, high: 17 },
  feet: [
    { part: 'track-r', x: 27, y: -17 },
    { part: 'track-l', x: 27, y: 17 },
    { part: 'track-r', x: -27, y: -17 },
    { part: 'track-l', x: -27, y: 17 },
  ],
  spring: 11,
  damp: 0.42,
  gun: {
    part: 'turret',
    mouths: [[34, 12, 13]],
    every: 0.11,
    bite: 3.3,
    speed: 980,
    stray: 0.02,
  },
  big: { part: 'barrel', mouths: [[48, 3.5, 3.5]], every: 1.4, speed: 820, r: 21 },
  core: { part: 'body', boxes: [{ from: [6, 14, 5], to: [22, 28, 13] }], heart: 0.5, whole: 0.65 },
  vital: [],
  frail: { round: 0.008, blast: 0.21 },
  mid: 13,
  safe: ['dog'],
  model: tank,
});

export const walker = (): Spec => ({
  kind: 'mech',
  mass: 2.6,
  top: 246,
  push: 260,
  stop: 520,
  turn: 3,
  nimble: 6,
  grip: 12,
  loose: 6,
  ram: 2.2,
  hull: { long: 15, wide: 21, low: 7, high: 40 },
  feet: [
    { x: 9, y: -12 },
    { x: 9, y: 12 },
    { x: -9, y: -12 },
    { x: -9, y: 12 },
  ],
  spring: 12,
  damp: 0.7,
  gun: { part: 'arm-l', mouths: [[42, 7, 8]], every: 0.07, bite: 3, speed: 980, stray: 0.03 },
  big: {
    part: 'rockets',
    mouths: [
      [16, 4, 5],
      [16, 10, 5],
    ],
    every: 0.9,
    speed: 600,
    r: 15,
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
  safe: ['dog'],
  model: mech,
});

export const RED = (): Spec => muscle(M.red, M.redDark, M.black, 7);
export const YELLOW = (): Spec => muscle(M.yellow, M.yellowDark, M.black, 3);
export const TEAL = (): Spec => muscle(M.teal, M.tealDark, M.white, 5);
