import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Effects } from './effects';

/** What is to be seen of the great cannon: its fuse, the shot, whoever flies, and the ground that
 * shakes before it comes up. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

/** Its fuse burns: sparks, more of them the shorter it gets (`k`, 0 to 1). */
export function lit(fx: Effects, [x, y, z]: Vec3, k: number): void {
  if (!fx.seen(x, y)) return;
  fx.glow(x, y, z, 26 + k * 26, 0.7, 0.08, M.fireGold);
  for (let i = 0; i < 2 + k * 4; i++)
    fx.cubes.add({
      x,
      y,
      z,
      vx: half(fx) * 230,
      vy: half(fx) * 230,
      vz: 60 + some(fx) * 190,
      size: 2.6 + some(fx) * 3.4,
      life: 0.18 + some(fx) * 0.26,
      m: some(fx) > 0.4 ? M.fireGold : M.white,
      glow: 0.7,
      fall: 420,
    });
}

/** It goes off: a tongue of fire out of its mouth, and a ring of smoke that gets wider and wider as it
 * goes on that way (`d`). */
export function fires(fx: Effects, x: number, y: number, z: number, d: Vec3): void {
  const [dx, dy, dz] = d;
  const flat = Math.hypot(dx, dy) || 1;
  // across the barrel, and up from it
  const [sx, sy] = [-dy / flat, dx / flat];
  const [ux, uy, uz] = [-dx * (dz / flat), -dy * (dz / flat), flat];
  fx.glow(x, y, z, 420, 1, 0.34, M.fireGold);
  fx.glow(x, y, z, 170, 1, 0.16, M.white);
  fx.ring(x, y, 1, 430, 0.9);
  for (let i = 0; i < 34; i++) {
    const v = 240 + some(fx) * 760;
    const [a, b] = [half(fx) * 0.62, half(fx) * 0.62];
    fx.cubes.add({
      x: x + sx * a * 30,
      y: y + sy * a * 30,
      z: z + b * 30,
      vx: (dx + sx * a + ux * b) * v,
      vy: (dy + sy * a + uy * b) * v,
      vz: (dz + uz * b) * v,
      size: 22 + some(fx) * 26,
      life: 0.24 + some(fx) * 0.32,
      m: M.fire,
      from: 0.5,
      burnt: some(fx) * 0.25,
      drag: 2.6,
      cools: 0.34,
      puff: 0.8,
    });
  }
  const n = 22;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const v = 170 + some(fx) * 20;
    fx.cubes.add({
      x: x + (sx * c + ux * s) * 20,
      y: y + (sy * c + uy * s) * 20,
      z: z + uz * s * 20,
      vx: dx * 190 + (sx * c + ux * s) * v,
      vy: dy * 190 + (sy * c + uy * s) * v,
      vz: dz * 190 + uz * s * v,
      size: 34 + some(fx) * 10,
      life: 1.5 + some(fx) * 0.5,
      m: M.puff,
      from: 0.45,
      drag: 1.5,
      puff: 0.9,
    });
  }
  // and dust off the ground all round
  for (let i = 0; i < 20; i++) {
    const t = (i / 20) * Math.PI * 2 + some(fx) * 0.2;
    const v = 260 + some(fx) * 170;
    fx.cubes.add({
      x: x - dx * 90 + Math.cos(t) * 50,
      y: y - dy * 90 + Math.sin(t) * 50,
      z: 8,
      vx: Math.cos(t) * v,
      vy: Math.sin(t) * v,
      vz: 14 + some(fx) * 34,
      size: 22 + some(fx) * 18,
      life: 0.7 + some(fx) * 0.5,
      m: M.chaff,
      from: 0.4,
      drag: 2.4,
      puff: 0.7,
    });
  }
}

/** Somebody flies: a line of white behind them, sparks in it in the colour of whoever that is, and fire
 * for as long as they are hot, `k` (0 to 1) of their way being behind them. */
export function leaves(
  fx: Effects,
  { x, y, z }: { readonly x: number; readonly y: number; readonly z: number },
  k: number,
  m: number,
): void {
  if (!fx.seen(x, y)) return;
  fx.cubes.add({
    x: x + half(fx) * 6,
    y: y + half(fx) * 6,
    z: z + 8 + half(fx) * 6,
    vx: half(fx) * 22,
    vy: half(fx) * 22,
    vz: half(fx) * 22,
    size: 20 + some(fx) * 12,
    life: 1 + some(fx) * 0.5,
    m: M.puff,
    from: 0.5,
    puff: 0.8,
  });
  fx.cubes.add({
    x: x + half(fx) * 26,
    y: y + half(fx) * 26,
    z: z + 10 + half(fx) * 22,
    vx: half(fx) * 40,
    vy: half(fx) * 40,
    vz: 0,
    size: 5 + some(fx) * 4,
    life: 0.7 + some(fx) * 0.5,
    m,
    glow: 0.5,
    fall: 130,
  });
  if (k < 0.45 && some(fx) > k * 2)
    fx.cubes.add({
      x: x + half(fx) * 14,
      y: y + half(fx) * 14,
      z: z + 6 + half(fx) * 10,
      vx: half(fx) * 60,
      vy: half(fx) * 60,
      vz: half(fx) * 60,
      size: 16 + some(fx) * 10,
      life: 0.3 + some(fx) * 0.2,
      m: M.fire,
      from: 0.6,
      burnt: some(fx) * 0.3,
    });
}

/** The ground shakes in a ring `r` wide, `much` (0 to 1): bits of it hop, and dust comes up. */
export function rumbles(fx: Effects, x: number, y: number, r: number, much: number): void {
  if (!fx.seen(x, y)) return;
  fx.jolt(x, y, 0.5 * much);
  for (let i = 0; i < 1 + much * 3; i++) {
    const a = some(fx) * Math.PI * 2;
    const far = r * (0.9 + some(fx) * 0.2);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const soft = i % 2 === 0;
    fx.cubes.add({
      x: x + c * far,
      y: y + s * far,
      z: 3,
      vx: c * (30 + some(fx) * 90),
      vy: s * (30 + some(fx) * 90),
      vz: soft ? 16 + some(fx) * 40 : 90 + some(fx) * 190 * much,
      size: soft ? 15 + some(fx) * 16 : 3 + some(fx) * 4.5,
      life: 0.5 + some(fx) * 0.5,
      m: soft ? M.puff : some(fx) > 0.5 ? M.yellow : M.black,
      fall: soft ? 0 : 420,
      drag: soft ? 1.8 : 0.2,
      from: soft ? 0.4 : 1,
      ...(soft ? { puff: 0.7 } : {}),
    });
  }
}
