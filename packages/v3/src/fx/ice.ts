import { M } from '../engine/materials';
import type { Effects } from './effects';

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();
const oneOf = (fx: Effects, of: readonly number[]): number => of[Math.floor(some(fx) * of.length)]!;

/** What is scraped off ice, and what floats about in the air after that. */
const CHIPS = [M.iceWhite, M.iceWhite, M.iceLight, M.snow, M.ice] as const;
const MIST = [M.snow, M.puff] as const;

/** A wheel goes over ice sideways: it throws up a fan of ice the way it goes, as a skate does that
 * stops: a few big blocks of it, as small ones are grit from where one sits. `much`: from 0 to 1. */
export function scrapes(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  much: number,
): void {
  const fast = Math.hypot(vx, vy) || 1;
  const [c, s] = [vx / fast, vy / fast];
  for (let i = 0; i < 1 + much; i++) {
    const out = fast * (0.55 + some(fx) * 0.5);
    const side = half(fx) * (60 + 110 * much);
    fx.cubes.add({
      x: x + half(fx) * 7,
      y: y + half(fx) * 7,
      z: z + 1 + some(fx) * 2,
      vx: c * out - s * side,
      vy: s * out + c * side,
      vz: (36 + some(fx) * 120) * (0.5 + 0.6 * much),
      size: 3 + some(fx) * 5.5,
      life: 0.35 + some(fx) * 0.35,
      m: oneOf(fx, CHIPS),
      fall: 330,
      drag: 0.6,
    });
  }
  if (some(fx) < 0.35 + 0.4 * much)
    fx.cubes.add({
      x: x + half(fx) * 8,
      y: y + half(fx) * 8,
      z: z + 3,
      vx: vx * 0.5 + half(fx) * 50,
      vy: vy * 0.5 + half(fx) * 50,
      vz: 14 + some(fx) * 34,
      size: 6 + some(fx) * 10 * (0.6 + much),
      life: 0.4 + some(fx) * 0.6,
      m: oneOf(fx, MIST),
      fall: 16,
      drag: 2.4,
      from: 0.3,
      puff: 0.8,
    });
}
