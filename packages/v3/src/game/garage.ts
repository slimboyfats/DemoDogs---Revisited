import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import { buggy } from '../models/buggy';
import { car } from '../models/car';
import { BISCUIT, BUBBLES, DUKE, MOOSE, PEPPER, PICKLE, TINY } from '../models/dog';
import { hauler } from '../models/hauler';
import { hover } from '../models/hover';
import type { Vehicle as Model } from '../models/kit';
import { mech } from '../models/mech';
import { monster } from '../models/monster';
import { pickup } from '../models/pickup';
import { racer } from '../models/racer';
import { tank } from '../models/tank';
import { CATTERY, type Cat } from './cats';
import {
  BUGGY,
  HAULER,
  HOVER,
  MECH,
  MONSTER,
  MUSCLE,
  PICKUP,
  RACER,
  TANK,
  type Spec,
} from './specs';

/** Everything there is to race with, each with its dog. Whoever is not picked drives against you. */
export const MAKES = [
  'bruiser',
  'wasp',
  'skitter',
  'mule',
  'streak',
  'hauler',
  'tank',
  'mech',
  'bigpaw',
  'puffer',
] as const;
export type Make = (typeof MAKES)[number];
/** Whatever there is a spec and a model of: what one can pick, and what the cats have. */
export type Kin = Make | Cat;

export interface Garaged {
  /** What it is called, and one line on what it is like. */
  readonly name: string;
  readonly says: string;
  /** The same for an arena, where nobody has a gun, if it is another one there. */
  readonly smashes?: string;
  /** Who drives it, and how high its voice is, Rex's being 1. */
  readonly dog: string;
  readonly voice: number;
  /** Its colour on the map and on the boards. */
  readonly color: string;
  readonly spec: Spec;
  readonly model: () => Model;
}

export const GARAGE: Readonly<Record<Kin, Garaged>> = {
  ...CATTERY,
  bruiser: {
    name: 'BRUISER',
    says: 'Does everything well.',
    dog: 'REX',
    voice: 1,
    color: '#e23a31',
    spec: MUSCLE,
    model: () => car({ paint: M.red, dark: M.redDark, stripe: M.stripe, number: 7 }),
  },
  wasp: {
    name: 'WASP',
    says: 'Lighter, livelier, stings.',
    smashes: 'Light, lively and quick off the mark.',
    dog: 'BISCUIT',
    voice: 1.35,
    color: '#ffc61a',
    spec: {
      ...MUSCLE,
      mass: 0.92,
      top: 304,
      push: 225,
      frail: { round: 0.023, blast: 0.45 },
      sways: 0.9,
      air: { ...MUSCLE.air, up: 1.05, bounces: 0.55, bursts: 205, takes: 0.46 },
    },
    model: () =>
      car({ paint: M.yellow, dark: M.yellowDark, stripe: M.stripe, number: 3, driver: BISCUIT }),
  },
  skitter: {
    name: 'SKITTER',
    says: 'Cuts over the grass as fast as the road.',
    smashes: 'Turns sharper than any of them.',
    dog: 'PICKLE',
    voice: 1.7,
    color: '#14b8ad',
    spec: BUGGY,
    model: () => buggy({ paint: M.teal, dark: M.tealDark, number: 5, driver: PICKLE }),
  },
  mule: {
    name: 'MULE',
    says: 'Two big guns, four rockets, any ground.',
    smashes: 'Strong, and still quick enough.',
    dog: 'MOOSE',
    voice: 0.72,
    color: '#ff8a1c',
    spec: PICKUP,
    model: () => pickup({ paint: M.orange, dark: M.orangeDark, number: 8, driver: MOOSE }),
  },
  streak: {
    name: 'STREAK',
    says: 'The fastest, and the first to break.',
    dog: 'PEPPER',
    voice: 1.5,
    color: '#a368ef',
    spec: RACER,
    model: () =>
      racer({ paint: M.purple, dark: M.navy, stripe: M.stripeLight, number: 1, driver: PEPPER }),
  },
  hauler: {
    name: 'HAULER',
    says: 'Hard to stop. Do not be in its way.',
    dog: 'DUKE',
    voice: 0.62,
    color: '#3f92f2',
    spec: HAULER,
    model: () =>
      hauler({ paint: M.blue, dark: M.navy, stripe: M.stripeLight, number: 4, driver: DUKE }),
  },
  tank: {
    name: 'IRONSIDE',
    says: 'Drives through walls and trees.',
    smashes: 'The heaviest. Nobody shoves it aside.',
    dog: 'MAJOR',
    voice: 0.8,
    color: '#8f9a5b',
    spec: TANK,
    model: tank,
  },
  mech: {
    name: 'STOMPER',
    says: 'Boost makes it jump over things.',
    smashes: 'Heavy, and quick on its feet.',
    dog: 'RUSTY',
    voice: 1.12,
    color: '#d9d3c4',
    spec: MECH,
    model: mech,
  },
  bigpaw: {
    name: 'BIGPAW',
    says: 'Rolls right over the others.',
    dog: 'TINY',
    voice: 1.9,
    color: '#7ddb2a',
    spec: MONSTER,
    model: () =>
      monster({
        paint: M.lime,
        dark: M.limeDark,
        second: M.purple,
        number: 9,
        driver: TINY,
      }),
  },
  puffer: {
    name: 'PUFFER',
    says: 'Floats over holes and mines.',
    smashes: 'Floats, and slides a long way.',
    dog: 'BUBBLES',
    voice: 1.25,
    color: '#ff8cc6',
    spec: HOVER,
    model: () =>
      hover({
        paint: M.pink,
        dark: M.pinkDark,
        second: M.white,
        number: 6,
        driver: BUBBLES,
      }),
  },
};

/** What the gauges on the picking screen show, 0 to 1; in an arena its weight is what it has to
 * fight with. */
export function gauges(
  { spec }: Garaged,
  arena = false,
): readonly { name: string; full: number }[] {
  const { top, push, turn, frail, gun, big, mass } = spec;
  const span = (v: number, a: number, b: number): number =>
    Math.max(0.08, Math.min(1, (v - a) / (b - a)));
  return [
    { name: 'SPEED', full: span(top + push * 0.08, 262, 340) },
    { name: 'TURNING', full: span(turn, 1.7, 3.4) },
    { name: 'ARMOUR', full: pow(span(1 / frail.round, 12, 125), 0.6) },
    arena
      ? { name: 'WEIGHT', full: pow(span(mass, 0.4, 3.4), 0.7) }
      : { name: 'GUNS', full: span(gun.hurt / gun.every + big.holds * 1.2, 9, 20) },
  ];
}
