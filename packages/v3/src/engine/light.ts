import { normalize, type Vec3 } from './math';

/** The light of a day, as light and not as paint (linear): where the sun stands, what colour it and
 * the sky are. */
export interface Light {
  /** Towards the sun. */
  readonly from: Vec3;
  readonly sun: Vec3;
  readonly zenith: Vec3;
  readonly horizon: Vec3;
  /** The sun's strength on what lies square to it, and in what shines. */
  readonly bright: number;
  readonly glint: number;
  /** How much of what falls on the ground it throws back at the sides of what stands there. */
  readonly back: number;
  /** Where the ground is seen whole: how much brighter its grass is where the wind runs over it, and
   * how much its ice and snow glitter. */
  readonly breeze?: number;
  readonly glitter?: number;
}

/** A clear day in the afternoon: a warm sun, and shade that has the blue of the sky in it. What is white
 * and lies in the sun is just about white on the screen, so there is room under it for all else. */
export const NOON: Light = {
  from: normalize([-0.62, -0.5, 0.88]),
  sun: [1, 0.9, 0.71],
  zenith: [0.18, 0.33, 0.66],
  horizon: [0.55, 0.66, 0.84],
  bright: 1.6,
  glint: 3,
  back: 0.38,
};

/** The same as the shaders are given it: sun, glint, zenith, horizon, the sky on a level roof, which
 * looks at all of it from halfway up or so, and what the ground throws back. */
export function lights({ sun, zenith, horizon, bright, glint, back }: Light): Float32Array {
  const over = horizon.map((h, i) => (h + (zenith[i]! - h) * 0.38) * 0.66);
  return Float32Array.from([
    ...sun.map((v) => v * bright),
    ...sun.map((v) => v * glint),
    ...zenith,
    ...horizon,
    ...over,
    ...[back, back, back],
  ]);
}
