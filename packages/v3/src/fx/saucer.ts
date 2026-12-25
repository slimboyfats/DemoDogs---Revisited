import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What is to be seen of the cat burglar's saucer: what goes up in its light, what flies out of it as it
 * is struck, and how it comes down. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

const LOOT = [M.gold, M.goldLight, M.catShot, M.white, M.gold] as const;

/** Bits of light go up from the ground to it, faster and faster. */
export function motes(fx: Effects, x: number, y: number, z: number, high: number, r: number): void {
  const a = some(fx) * Math.PI * 2;
  const out = r * (0.5 + some(fx) * 0.5);
  const life = 0.55 + some(fx) * 0.2;
  fx.cubes.add({
    x: x + Math.cos(a) * out,
    y: y + Math.sin(a) * out,
    z: z + 2,
    vx: (-Math.cos(a) * out * 0.5) / life,
    vy: (-Math.sin(a) * out * 0.5) / life,
    vz: (high * 0.6) / life,
    size: 3 + some(fx) * 3,
    life,
    m: some(fx) > 0.4 ? M.catShot : M.white,
    glow: 0.5,
    fall: (-high * 0.8) / (life * life),
  });
}

/** It was struck: gold and sparks fly out of it all round. */
export function spills(fx: Effects, x: number, y: number, z: number): void {
  for (let i = 0; i < 34; i++) {
    const a = some(fx) * Math.PI * 2;
    const out = 90 + some(fx) * 260;
    fx.cubes.add({
      x: x + Math.cos(a) * 60,
      y: y + Math.sin(a) * 60,
      z: z + 10 + some(fx) * 30,
      vx: Math.cos(a) * out,
      vy: Math.sin(a) * out,
      vz: 40 + some(fx) * 200,
      size: 4 + some(fx) * 5,
      life: 0.6 + some(fx) * 0.6,
      m: LOOT[Math.floor(some(fx) * LOOT.length)]!,
      glow: i % 3 ? 0.1 : 0.45,
      fall: 260,
    });
  }
}

/** On its way down: black smoke and fire out of its back. */
export function smokes(fx: Effects, x: number, y: number, z: number): void {
  fx.cubes.add({
    x: x + half(fx) * 60,
    y: y + half(fx) * 60,
    z: z + 30 + half(fx) * 30,
    vx: half(fx) * 40,
    vy: half(fx) * 40,
    vz: 30 + some(fx) * 50,
    size: 34 + some(fx) * 26,
    life: 0.8 + some(fx) * 0.6,
    m: some(fx) > 0.45 ? M.puffDark : M.smoke,
    from: 0.4,
    drag: 1.2,
    puff: 0.85,
  });
  fx.cubes.add({
    x: x + half(fx) * 70,
    y: y + half(fx) * 70,
    z: z + 30 + half(fx) * 30,
    vx: half(fx) * 90,
    vy: half(fx) * 90,
    vz: 40 + some(fx) * 90,
    size: 14 + some(fx) * 14,
    life: 0.25 + some(fx) * 0.25,
    m: M.fire,
    from: 0.6,
    burnt: some(fx) * 0.3,
  });
}

/** It is down, and all that was left in it goes up like a fountain. */
export function bursts(fx: Effects, x: number, y: number): void {
  if (!fx.seen(x, y)) return;
  fx.star(x, y, 40, 40, 10);
  for (let i = 0; i < 48; i++) {
    const a = some(fx) * Math.PI * 2;
    const out = 60 + some(fx) * 230;
    fx.cubes.add({
      x: x + Math.cos(a) * 30,
      y: y + Math.sin(a) * 30,
      z: 20 + some(fx) * 30,
      vx: Math.cos(a) * out,
      vy: Math.sin(a) * out,
      vz: 150 + some(fx) * 260,
      size: 5 + some(fx) * 6,
      life: 1.1 + some(fx) * 0.9,
      m: LOOT[Math.floor(some(fx) * LOOT.length)]!,
      glow: i % 4 ? 0.1 : 0.45,
      fall: 260,
    });
  }
}
