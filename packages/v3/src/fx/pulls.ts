import type { Swarm } from '../engine/swarm';
import type { Loot } from './loot';

/**
 * What a magnet pulls shows who gets it: one of `each` has a line behind it in the colour of whoever
 * that is, so many blocks wide and as long as the way it goes in `lasts` seconds. More of them are a
 * tangle, fewer do not say it.
 */
const LINES = { each: 6, wide: 2.7, lasts: 0.075, most: 72, glows: 0.6 } as const;
/** And all of them are longer the faster they go: so many blocks for each block a second. */
const LONGER = { by: 0.0115, most: 11 } as const;
/** All that only so far from the eye, which is a little behind whoever drives. Nearer than that they
 * tumble along as they are: whoever flies on past what they broke has it all come from behind them,
 * one after another, and long ones lay there like a road of planks. */
const NEAR = 225;

/** One on its way there, at `x`, `y`, `z` and as fast as `vx`, `vy`, `vz`: `size`, `m` and `own` are how
 * it looks by itself and `loot` what all of them do, `hue` is the colour of whoever pulls it, and `far`
 * how far before the eye it is. */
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
  own: number,
  loot: Loot,
  hue: number,
  far: number,
): void {
  const [is, tone] = [loot.of[m]!, loot.tones[own & 3]];
  if (far < NEAR) {
    const on = own + Math.abs(x + y + z) * 0.011;
    cubes.add(x, y, z, size, on, on * 1.3, is, loot.shines, tone);
    return;
  }
  const flat = Math.sqrt(vx * vx + vy * vy);
  const fast = Math.sqrt(flat * flat + vz * vz);
  let turn = Math.atan2(vy, vx);
  let tip = Math.atan2(-vz, flat);
  // tipped the other way it would have no edges, as smoke has none
  if (tip < 0) [turn, tip] = [turn + Math.PI, -tip];
  const more = Math.min(LONGER.most, fast * LONGER.by);
  cubes.add(x, y, z, size, turn, tip, is, loot.shines, tone, more);
  if (own % LINES.each) return;
  const long = Math.min(LINES.most, fast * LINES.lasts);
  const k = (0.5 * long) / Math.max(fast, 1);
  cubes.add(
    x - vx * k,
    y - vy * k,
    z - vz * k,
    LINES.wide,
    turn,
    tip,
    hue,
    LINES.glows,
    3,
    long - LINES.wide,
  );
}
