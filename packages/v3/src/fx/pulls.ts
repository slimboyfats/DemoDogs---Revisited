import { Swarm, type List } from '../engine/swarm';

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

/** What there is to pull: a list for each of its numbers. */
export interface Pulled {
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly own: Uint8Array;
}

/** The last one of a list is on its way there, as fast as number `i` of those: it is turned and tipped
 * for that, and maybe there is one more behind it, its line. `hue`: the colour of whoever pulls it;
 * `far`: how far before the eye it is. */
export function pulled(to: List, all: Pulled, i: number, hue: number, far: number): void {
  const { floats: f, bytes: b } = to;
  const o = (to.n - 1) * 8;
  const own = all.own[i]!;
  const x = f[o]!;
  const y = f[o + 1]!;
  const z = f[o + 2]!;
  if (far < NEAR) {
    const on = own + Math.abs(x + y + z) * 0.011;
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
  if (own % LINES.each) return;
  const long = Math.min(LINES.most, fast * LINES.lasts);
  const k = (0.5 * long) / Math.max(fast, 1);
  const q = to.n++ * 8;
  f[q] = x - vx * k;
  f[q + 1] = y - vy * k;
  f[q + 2] = z - vz * k;
  f[q + 3] = LINES.wide;
  f[q + 4] = turn;
  f[q + 5] = tip;
  f[q + 6] = long - LINES.wide;
  b[q + 7] = (Swarm.paint(hue, 3) | (((LINES.glows * 255) | 0) << 24)) >>> 0;
}
