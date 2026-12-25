import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What is to be seen of the gold train: its smoke and steam, sparks off its wheels, and the gold that
 * flies out of a wagon. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

const GOLDS = [M.gold, M.goldLight, M.gold, M.brass, M.white] as const;

/** A wagon burst: bars and coins fly up out of it like water out of a fountain, and glitter. */
export function spills(fx: Effects, x: number, y: number, z: number, vx: number, vy: number): void {
  for (let i = 0; i < 46; i++) {
    const a = some(fx) * Math.PI * 2;
    const out = 40 + some(fx) * 190;
    fx.cubes.add({
      x: x + half(fx) * 50,
      y: y + half(fx) * 50,
      z: z + some(fx) * 24,
      vx: vx * 0.6 + Math.cos(a) * out,
      vy: vy * 0.6 + Math.sin(a) * out,
      vz: 170 + some(fx) * 260,
      size: 3 + some(fx) * 5,
      life: 0.8 + some(fx) * 0.9,
      m: GOLDS[Math.floor(some(fx) * GOLDS.length)]!,
      glow: i % 4 ? 0 : 0.35,
      fall: 460,
    });
  }
}

/** A puff out of its chimney, that hangs where it was let go: dark and thick as it works hard, white
 * as it stands there. */
export function puffs(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  hard: number,
  vx: number,
  vy: number,
): void {
  fx.cubes.add({
    x: x + half(fx) * 6,
    y: y + half(fx) * 6,
    z,
    vx: vx * 0.22 + half(fx) * 14,
    vy: vy * 0.22 + half(fx) * 14,
    vz: 46 + hard * 70,
    size: 22 + hard * 16 + some(fx) * 8,
    life: 0.9 + hard * 0.6 + some(fx) * 0.4,
    m: hard > 0.3 && some(fx) > 0.45 ? M.puffDark : M.puff,
    from: 0.35,
    drag: 1.1,
    puff: 0.85,
  });
}

/** Steam goes off to both sides of it, down by its wheels, for a place `along` it. */
export function steams(
  fx: Effects,
  x: number,
  y: number,
  a: number,
  wide: number,
  much: number,
): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (const side of [-1, 1])
    fx.cubes.add({
      x: x - s * side * wide,
      y: y + c * side * wide,
      z: 9,
      vx: -s * side * (90 + some(fx) * 120) * much,
      vy: c * side * (90 + some(fx) * 120) * much,
      vz: 14 + some(fx) * 26,
      size: 14 + some(fx) * 14,
      life: 0.45 + some(fx) * 0.4,
      m: M.puff,
      from: 0.35,
      drag: 2.6,
      puff: 0.75,
    });
}

/** Its wheels slip on the rails, or what is left of it slides over the ground: sparks. */
export function grinds(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  n: number,
): void {
  for (let i = 0; i < n; i++)
    fx.cubes.add({
      x: x + half(fx) * 10,
      y: y + half(fx) * 10,
      z,
      vx: vx + half(fx) * 170,
      vy: vy + half(fx) * 170,
      vz: 40 + some(fx) * 150,
      size: 2.2 + some(fx) * 3,
      life: 0.16 + some(fx) * 0.24,
      m: some(fx) > 0.3 ? M.fireGold : M.white,
      glow: 0.5,
      fall: 420,
    });
}
