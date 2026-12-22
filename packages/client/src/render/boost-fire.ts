import type { Car } from '@demodogs/sim';

/**
 * The fire of a boost (V3): two tongues of solid burning blocks out of the car's tail, drawn afresh
 * each frame from the clock, so they stay on the car however fast it goes and stream back smoothly.
 * They show their own colour, day or night, and light nothing round them: a pool of light on the
 * ground under a car was one thing the game was better without.
 */

/** From the nozzle to the tip. */
const HEAT = [0xe6f6ff, 0xfff8d8, 0xffe27a, 0xffb52e, 0xff7d1c, 0xe8481a] as const;
/** How long a tongue is at full burn, and the way between two of its blocks, art px. */
const LONG = 19;
const STEP = 1.05;

export type Burn = (rgb: number, x: number, y: number, z: number, rot: number, s: number) => void;

/** A cheap steady number in 0..1 for block `i` at beat `n`. */
const noise = (i: number, n: number): number => {
  const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Car `c`'s boost fire at time `t` (s), `burn` 0 to 1 of full, `k` its size on the screen; `rise`
 * is how much higher its tail is than its middle for each art px back.
 */
export function boostFire(put: Burn, c: Car, t: number, burn: number, k: number, rise = 0): void {
  if (burn <= 0.03) return;
  const cs = Math.cos(c.h);
  const sn = Math.sin(c.h);
  const tail = c.def.body.halfLength - 0.2;
  const apart = c.def.body.halfWidth * 0.52;
  const long = LONG * burn;
  // the blocks run back along the tongue; which is which goes with them, so none jumps
  const run = t * 95;
  const first = Math.ceil(-run / STEP);
  for (const side of [-1, 1])
    for (let i = first; ; i++) {
      const d = i * STEP + run;
      if (d > long) break;
      const n = i * 2 + side;
      const u = d / long;
      // it licks: longer and shorter by turns, thrown about more the further out
      if (u > 0.55 + 0.45 * noise(n, 1)) continue;
      const fat =
        (1.15 + 1.35 * Math.sin(Math.min(1, u * 2.4 + 0.25) * Math.PI * 0.6)) * (1 - u * u);
      const loose = 0.2 + u * 1.5;
      const ly = side * apart + (noise(n, 2) - 0.5) * loose + Math.sin(t * 31 + side) * u * 0.9;
      const lx = -(tail + d);
      const z = c.z + (2.1 + (noise(n, 3) - 0.35) * loose + u * 0.8 + lx * rise) * k;
      const heat = Math.min(HEAT.length - 1, Math.floor(u * 5.2 + noise(n, 4) * 1.3));
      put(
        HEAT[heat]!,
        c.x + (cs * lx - sn * ly) * k,
        c.y + (sn * lx + cs * ly) * k,
        Math.max(c.deck, z),
        c.h + noise(n, 5) * 1.5,
        Math.max(0.5, fat) * k,
      );
    }
}
