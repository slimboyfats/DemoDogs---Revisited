import type { Make } from '../game/garage';
import { cloud } from './kit';
import type { Tint } from './liveries';

/**
 * What is painted on each make where two sides play: one bold pattern each, in two tones of its side,
 * blue with white or orange with black. From behind, some way off, a stripe narrower than four blocks
 * is not seen, so there are none.
 */

/** A painted block: how far it is from the middle of the vehicle to its front and to its left, how high
 * up, and what it is without a pattern. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly was: Tint;
}

/** Which of two stripes of a width a place is in, one after the other. */
const odd = (at: number, wide: number): boolean => (Math.floor(at / wide) & 1) === 1;
/** Whether something drawn in lines from the top has a block there, `c` from its left, `r` from its top. */
const drawn = (lines: readonly string[], c: number, r: number): boolean =>
  lines[Math.floor(r)]?.[Math.floor(c)] === '#';
/** Whether a place is on a spot, where they lie in rows, every other row half way between those of the
 * one before. */
function spotted(at: number, down: number, apart: number, r: number): boolean {
  const row = Math.round(down / apart);
  const along = at / apart + (row & 1) / 2;
  return Math.hypot((along - Math.round(along)) * apart, down - row * apart) < r;
}
const PAW = [
  '..##...##..',
  '..##...##..',
  '##..###..##',
  '##.#####.##',
  '..#######..',
  '..#######..',
  '...##.##...',
] as const;

export const SCHEMES: Readonly<Record<Make, (s: Spot) => Tint>> = {
  // two broad stripes from the nose over the roof to the tail
  bruiser: ({ y, was }) => {
    const a = Math.abs(y);
    return a > 1 && a < 6.5 ? 'trim' : was === 'trim' ? 'main' : was;
  },
  // rings round its back half, as a wasp has them, and a tip to its nose
  wasp: ({ x, y, was }) => {
    const at = x + Math.abs(y) * 0.45;
    if (at < 8) return odd(at + 3, 5) ? 'trim' : 'main';
    return x > 27 ? 'trim' : was === 'trim' ? 'main' : was;
  },
  // a cage like a stick of rock, and an arrow down its nose
  skitter: ({ x, y, z, was }) => {
    if (z > 17) return odd(z + x, 5) ? 'trim' : 'main';
    if (x > 2) return odd(x + Math.abs(y) * 1.2, 5) ? 'trim' : 'main';
    return was;
  },
  // a roof of the other colour, and a belt of it round its flanks and its tail
  mule: ({ x, y, z, was }) => {
    if (z > 27) return Math.abs(y) > 11 ? 'main' : 'trim';
    if (z > 12 && z < 17 && (Math.abs(y) > 13 || x < -28)) return 'trim';
    return was === 'trim' ? 'main' : was;
  },
  // an arrow from its nose to its tail
  streak: ({ x, y, z, was }) => {
    const a = Math.abs(y);
    if (z > 18) return a > 9 ? 'main' : 'trim';
    if (a < 2 + (34 - x) * 0.13) return 'trim';
    return was === 'trim' ? 'main' : was;
  },
  // chevrons on its back, as on whoever is to be seen on a road by night
  hauler: ({ x, y, z, was }) => {
    const a = Math.abs(y);
    if (x < -6) return odd(z + a - x * 0.6, 5) ? 'trim' : 'main';
    if (z > 38) return 'trim';
    return was;
  },
  // big patches
  tank: ({ x, y, z }) => {
    const at = cloud(x / 11 + 3, y / 11 + 5, z / 11);
    return at > 0.6 ? 'trim' : at < 0.4 ? 'dark' : 'main';
  },
  // its shoulders and its knees
  mech: ({ y, z, was }) => {
    if (Math.abs(y) > 16 && z > 60) return 'trim';
    if (z > 26 && z < 36) return 'trim';
    return was;
  },
  // a paw behind, and stripes over all of it
  bigpaw: ({ x, y, z, was }) => {
    if (x < -31 && Math.abs(y) < 9 && z > 23) return drawn(PAW, y + 5.5, 34 - z) ? 'dark' : 'trim';
    const a = Math.abs(y);
    if (z > 33 && a > 2 && a < 8) return 'trim';
    return was;
  },
  // spots all over it, as on the fish that blows itself up
  puffer: ({ x, y, z, was }) => {
    if (z < 11 || z > 27) return was;
    // down its sides as one goes outwards on top of it
    return spotted(x, Math.abs(y) - z, 13, 3.1) ? 'trim' : 'main';
  },
};
