import type { Swarm } from '../engine/swarm';

/** What a magnet pulls is longer the faster it goes: so many blocks for each block a second. */
const LONGER = { by: 0.0115, most: 11 } as const;
/** All that only so far from the eye, which is a little behind whoever drives. Nearer than that they
 * tumble along as they are: whoever flies on past what they broke has it all come from behind them,
 * one after another, and long ones lay there like a road of planks. */
const NEAR = 225;

/** One on its way there, at `x`, `y`, `z` and as fast as `vx`, `vy`, `vz`: `size`, `m` (which says who
 * gets it), `shines`, `tone` and `own` are how it looks, and `far` is how far before the eye it is. */
export function pulled(
  cubes: Swarm,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  size: number,
  m: number,
  shines: number,
  tone: number,
  own: number,
  far: number,
): void {
  if (far < NEAR) {
    const on = own + Math.abs(x + y + z) * 0.011;
    cubes.add(x, y, z, size, on, on * 1.3, m, shines, tone);
    return;
  }
  const flat = Math.sqrt(vx * vx + vy * vy);
  const fast = Math.sqrt(flat * flat + vz * vz);
  let turn = Math.atan2(vy, vx);
  let tip = Math.atan2(-vz, flat);
  // tipped the other way it would have no edges, as smoke has none
  if (tip < 0) [turn, tip] = [turn + Math.PI, -tip];
  cubes.add(x, y, z, size, turn, tip, m, shines, tone, Math.min(LONGER.most, fast * LONGER.by));
}
