import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What a rocket does on its way up and down, to be looked at: from wherever in the arena one is. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

/** The flame under a rocket: white hot where it comes out, gold further on. `d`: which way it goes,
 * `long`: how far. */
export function thrust(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  [dx, dy, dz]: readonly [number, number, number],
  long: number,
): void {
  for (let i = 0; i < 3; i++) {
    const v = long * (3 + some(fx) * 2);
    const [a, b, c] = [half(fx), half(fx), half(fx)];
    fx.cubes.add({
      x: x + a * 20,
      y: y + b * 20,
      z: z + c * 12,
      vx: dx * v + a * 90,
      vy: dy * v + b * 90,
      vz: dz * v + c * 90,
      size: 17 + some(fx) * 17,
      life: 0.2 + some(fx) * 0.22,
      m: M.fire,
      from: 0.6,
      burnt: some(fx) * 0.3,
    });
  }
}

/** And what it leaves in the sky: a white line that stays for a while. */
export function wake(fx: Effects, x: number, y: number, z: number, size: number): void {
  fx.cubes.add({
    x: x + half(fx) * size * 0.4,
    y: y + half(fx) * size * 0.4,
    z: z + half(fx) * size * 0.4,
    vx: half(fx) * 30,
    vy: half(fx) * 30,
    vz: half(fx) * 30,
    size: size * (0.8 + some(fx) * 0.6),
    life: 1.5 + some(fx) * 1.1,
    m: some(fx) > 0.2 ? M.puff : M.smoke,
    drag: 0.8,
    from: 0.5,
    soft: 0.6,
  });
}

/** Where its flame strikes the ground: dust rolls out from there to every side, and fire with it. */
export function billows(fx: Effects, x: number, y: number, z: number, much: number): void {
  const a = some(fx) * Math.PI * 2;
  const v = (230 + some(fx) * 300) * much;
  fx.cubes.add({
    x: x + Math.cos(a) * 34,
    y: y + Math.sin(a) * 34,
    z: z + 10 + some(fx) * 8,
    vx: Math.cos(a) * v,
    vy: Math.sin(a) * v,
    vz: 8 + some(fx) * 44,
    size: 30 + some(fx) * 34,
    life: 0.9 + some(fx) * 0.9,
    m: some(fx) > 0.4 ? M.puff : M.moonLight,
    drag: 1.7,
    from: 0.35,
    soft: 0.6,
  });
  for (let i = 0; i < 2; i++) {
    const b = some(fx) * Math.PI * 2;
    const w = (190 + some(fx) * 260) * much;
    fx.cubes.add({
      x: x + Math.cos(b) * 22,
      y: y + Math.sin(b) * 22,
      z: z + 7,
      vx: Math.cos(b) * w,
      vy: Math.sin(b) * w,
      vz: 10 + some(fx) * 34,
      size: 13 + some(fx) * 17,
      life: 0.24 + some(fx) * 0.3,
      m: M.fire,
      drag: 1.4,
      from: 0.5,
      burnt: some(fx) * 0.35,
    });
  }
}

/** Where something is going to come down: gold rises all round the place, `wide` from its middle. */
export function awaits(fx: Effects, x: number, y: number, z: number, wide: number): void {
  const a = some(fx) * Math.PI * 2;
  fx.cubes.add({
    x: x + Math.cos(a) * wide,
    y: y + Math.sin(a) * wide,
    z: z + 5,
    vx: 0,
    vy: 0,
    vz: 26 + some(fx) * 60,
    size: 8 + some(fx) * 9,
    life: 0.8 + some(fx) * 0.7,
    m: some(fx) > 0.3 ? M.fireGold : M.white,
    glow: 0.5,
  });
}

/** It bursts, high up: a star of sparks that go out to every side and rain down after. */
export function firework(fx: Effects, x: number, y: number, z: number): void {
  fx.glow(x, y, z, 620, 1, 0.7, M.fireGold);
  fx.glow(x, y, z, 240, 1, 0.22, M.white);
  const n = 170;
  for (let i = 0; i < n; i++) {
    // evenly over a ball
    const up = 1 - (2 * i + 1) / n;
    const a = i * 2.39996;
    const flat = Math.sqrt(1 - up * up);
    const v = i % 2 ? 420 : 680 + some(fx) * 120;
    fx.cubes.add({
      x,
      y,
      z,
      vx: Math.cos(a) * flat * v,
      vy: Math.sin(a) * flat * v,
      vz: up * v,
      size: 13 + some(fx) * 12,
      life: 0.9 + some(fx) * 1,
      m: [M.fireGold, M.white, M.orange, M.sky][i & 3]!,
      glow: 0.6,
      drag: 1.6,
      fall: 60,
    });
  }
  for (let i = 0; i < 24; i++)
    fx.cubes.add({
      x: x + half(fx) * 90,
      y: y + half(fx) * 90,
      z: z + half(fx) * 90,
      vx: half(fx) * 330,
      vy: half(fx) * 330,
      vz: half(fx) * 330,
      size: 50 + some(fx) * 60,
      life: 0.8 + some(fx) * 1.2,
      m: M.puff,
      drag: 1.9,
      from: 0.4,
      soft: 0.55,
    });
}
