import type { List } from '../engine/swarm';

/** What a magnet pulls is longer the faster it goes: so many blocks for each block a second. */
const LONGER = { by: 0.0115, most: 11 } as const;
/** All that only so far from the eye, which is a little behind whoever drives. Nearer than that they
 * tumble along as they are: whoever flies on past what they broke has it all come from behind them,
 * one after another, and long ones lay there like a road of planks. */
const NEAR = 225;

/** What there is to pull: a list for each of its numbers. */
export interface Pulled {
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly own: Uint8Array;
}

/** The last one of a list is on its way there, as fast as number `i` of those: it is turned and tipped
 * for that. `far`: how far before the eye it is. */
export function pulled(to: List, all: Pulled, i: number, far: number): void {
  const { floats: f } = to;
  const o = (to.n - 1) * 8;
  if (far < NEAR) {
    const on = all.own[i]! + Math.abs(f[o]! + f[o + 1]! + f[o + 2]!) * 0.011;
    f[o + 4] = on;
    f[o + 5] = on * 1.3;
    return;
  }
  const vx = all.vx[i]!;
  const vy = all.vy[i]!;
  const vz = all.vz[i]!;
  const flat = Math.sqrt(vx * vx + vy * vy);
  const fast = Math.sqrt(flat * flat + vz * vz);
  let turn = Math.atan2(vy, vx);
  let tip = Math.atan2(-vz, flat);
  // tipped the other way it would have no edges, as smoke has none
  if (tip < 0) {
    turn += Math.PI;
    tip = -tip;
  }
  f[o + 4] = turn;
  f[o + 5] = tip;
  f[o + 6] = Math.min(LONGER.most, fast * LONGER.by);
}
