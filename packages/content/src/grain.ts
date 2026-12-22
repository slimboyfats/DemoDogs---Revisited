import { hash3, noise3 } from './shapes';

/**
 * What a material is like close up, laid over its plain colour as a piece is built (looks only):
 *  - wood: long streaks along the longest way of the piece, and a darker one now and then;
 *  - stone: soft patches with a chip here and there;
 *  - rust: big blotches;
 *  - leaf: every little spray of leaves a shade of its own;
 *  - cloth: hardly anything, a weave.
 */
export type Grain = 'wood' | 'stone' | 'rust' | 'leaf' | 'cloth';

/** The materials with a grain, and how strong it is (the most a tone moves, up or down). */
export const GRAINS: Readonly<Record<string, readonly [Grain, number]>> = {
  bark: ['wood', 0.2],
  bark2: ['wood', 0.2],
  wood: ['wood', 0.13],
  wood2: ['wood', 0.13],
  dead: ['wood', 0.16],
  birch: ['wood', 0.06],
  straw: ['wood', 0.12],
  straw2: ['wood', 0.12],
  concrete: ['stone', 0.07],
  stone: ['stone', 0.09],
  stone2: ['stone', 0.1],
  rust: ['rust', 0.22],
  rust2: ['rust', 0.2],
  leaf: ['leaf', 0.13],
  leaf2: ['leaf', 0.13],
  leaf3: ['leaf', 0.11],
  pine: ['leaf', 0.13],
  pine2: ['leaf', 0.13],
  pine3: ['leaf', 0.11],
  maple: ['leaf', 0.13],
  maple2: ['leaf', 0.13],
  maple3: ['leaf', 0.11],
  lime: ['leaf', 0.13],
  lime2: ['leaf', 0.11],
  moss: ['leaf', 0.13],
  wool: ['cloth', 0.06],
  snow: ['cloth', 0.03],
};

/**
 * How much lighter (over 0) or darker a grain is at a place in a piece, -1 to 1. (x, y, z) in art
 * px; `along` is the piece's longest way: 0 for x, 1 for y, 2 for z.
 */
export function grainAt(kind: Grain, x: number, y: number, z: number, along: 0 | 1 | 2): number {
  switch (kind) {
    case 'wood': {
      const u = along === 0 ? x : along === 1 ? y : z;
      const v = along === 0 ? y : x;
      const w = along === 2 ? y : z;
      const streak = noise3(v * 2.6 + 4, w * 2.6 + 9, u * 0.35) * 2 - 1;
      const knot = noise3(v * 5.2, w * 5.2 + 3, u * 0.8 + 7);
      return streak * 0.7 - (knot > 0.78 ? 0.6 : 0);
    }
    case 'stone': {
      const patch = noise3(x * 0.7 + 5, y * 0.7, z * 0.7 + 2) * 2 - 1;
      const chip = noise3(x * 2.9, y * 2.9 + 8, z * 2.9);
      return patch * 0.75 + (chip > 0.8 ? 0.5 : chip < 0.16 ? -0.6 : 0);
    }
    case 'rust': {
      const patch = noise3(x * 0.9 + 1, y * 0.9 + 6, z * 0.9) * 2 - 1;
      return patch * 0.8 + (noise3(x * 3.1, y * 3.1, z * 3.1 + 4) - 0.5) * 0.6;
    }
    case 'leaf': {
      const spray = noise3(x * 1.1 + 3, y * 1.1 + 1, z * 1.1 + 8) * 2 - 1;
      const leaf = hash3(Math.floor(x * 2.2), Math.floor(y * 2.2), Math.floor(z * 2.2)) * 2 - 1;
      return spray * 0.5 + leaf * 0.5;
    }
    case 'cloth':
      return hash3(Math.floor(x * 3), Math.floor(y * 3), Math.floor(z * 3)) * 2 - 1;
  }
}
