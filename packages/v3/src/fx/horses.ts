import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What is to be seen of the horses that broke loose: their ride bursts, and dust under their hops. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

const GAY = [M.kerbRed, M.yellow, M.sky, M.white, M.pink] as const;
const GILT = [M.gold, M.goldLight, M.white] as const;

/** What was bright about it flies up to all sides and comes down slowly: ribbons in five colours, or
 * gold. */
export function strews(fx: Effects, x: number, y: number, z: number, gold = false): void {
  const all = gold ? GILT : GAY;
  for (let i = 0; i < (gold ? 22 : 54); i++) {
    const a = some(fx) * Math.PI * 2;
    const out = 60 + some(fx) * (gold ? 130 : 260);
    fx.cubes.add({
      x: x + half(fx) * 60,
      y: y + half(fx) * 60,
      z: z + half(fx) * 40,
      vx: Math.cos(a) * out,
      vy: Math.sin(a) * out,
      vz: 130 + some(fx) * 260,
      size: 4 + some(fx) * 5,
      life: 0.7 + some(fx) * 0.8,
      m: all[Math.floor(some(fx) * all.length)]!,
      glow: gold && i % 3 === 0 ? 0.35 : 0,
      fall: 420,
    });
  }
}

/** One comes down on its pole. */
export function lands(fx: Effects, x: number, y: number, z: number): void {
  const [m] = fx.dusts;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4 + some(fx) * 0.2) * Math.PI * 2;
    fx.cubes.add({
      x: x + Math.cos(a) * 8,
      y: y + Math.sin(a) * 8,
      z: z + 4,
      vx: Math.cos(a) * (50 + some(fx) * 40),
      vy: Math.sin(a) * (50 + some(fx) * 40),
      vz: 20 + some(fx) * 30,
      size: 9 + some(fx) * 7,
      life: 0.3 + some(fx) * 0.2,
      m,
      from: 0.5,
      drag: 3,
      puff: 0.8,
    });
  }
}
