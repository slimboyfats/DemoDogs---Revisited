import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What is to be seen of blows in an arena. */

/** A great thump: a star of big bright cubes that bursts out of the place, and is gone again. */
export function bang(fx: Effects, x: number, y: number, z: number, big = 1): void {
  if (!fx.seen(x, y)) return;
  const n = 26;
  for (let i = 0; i < n; i++) {
    // the points of the star fly further than what is between them
    const a = (i / n) * Math.PI * 2 + fx.cubes.roll() * 0.1;
    const point = i % 3 === 0;
    const v = (point ? 520 : 260) * big * (0.85 + fx.cubes.roll() * 0.3);
    fx.cubes.add({
      x: x + Math.cos(a) * 12,
      y: y + Math.sin(a) * 12,
      z: z + (fx.cubes.roll() - 0.3) * 16,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vz: 40 + fx.cubes.roll() * 170,
      size: (point ? 11 : 7) * big,
      life: 0.24 + fx.cubes.roll() * 0.14,
      m: point ? M.petalYellow : i % 2 ? M.white : M.orange,
      glow: 0.3,
      drag: 5,
    });
  }
}
