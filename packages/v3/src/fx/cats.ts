import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What the cats' weapons and their milk look like in the air: bright, so that it can be seen
 * coming. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

/** A lump leaves a muzzle. */
export function spit(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  size: number,
): void {
  for (let i = 0; i < 5; i++)
    fx.cubes.add({
      x: x + dx * i * 2,
      y: y + dy * i * 2,
      z: z + half(fx) * 2,
      vx: dx * 70 + half(fx) * 110,
      vy: dy * 70 + half(fx) * 110,
      vz: half(fx) * 90,
      size: size * (1.5 - i * 0.2),
      life: 0.07 + some(fx) * 0.08,
      m: i < 2 ? M.fireHot : M.catShot,
    });
}

/** And finds something: it bursts into bits of itself. */
export function splat(fx: Effects, x: number, y: number, z: number, size: number): void {
  if (!fx.seen(x, y)) return;
  fx.glow(x, y, z + 2, size * 7, 0.4, 0.16, M.catShot);
  for (let i = 0; i < 9; i++) {
    const a = some(fx) * Math.PI * 2;
    const v = 50 + some(fx) * 120;
    fx.cubes.add({
      x,
      y,
      z,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vz: 20 + some(fx) * 110,
      size: size * (0.35 + some(fx) * 0.5),
      life: 0.18 + some(fx) * 0.3,
      m: i % 3 ? M.catShot : M.fireHot,
      fall: 260,
    });
  }
}

/** What a big lump leaves behind it on its way. */
export function glitter(fx: Effects, x: number, y: number, z: number, size: number): void {
  fx.cubes.add({
    x: x + half(fx) * size * 0.6,
    y: y + half(fx) * size * 0.6,
    z: z + half(fx) * size * 0.6,
    vx: half(fx) * 16,
    vy: half(fx) * 16,
    vz: 6 + some(fx) * 14,
    size: size * (0.5 + some(fx) * 0.5),
    life: 0.2 + some(fx) * 0.25,
    m: some(fx) > 0.3 ? M.catShot : M.catPink,
  });
  if (some(fx) > 0.5) return;
  fx.cubes.add({
    x,
    y,
    z,
    vx: half(fx) * 14,
    vy: half(fx) * 14,
    vz: 10 + some(fx) * 12,
    size: size * (1 + some(fx)),
    life: 0.5 + some(fx) * 0.4,
    m: M.puff,
    drag: 1,
    from: 0.4,
    soft: 0.42,
  });
}

/** A muzzle lights up before it goes off: `k` from 0 to 1 how near it is to that. */
export function charge(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  size: number,
  k: number,
  vx = 0,
  vy = 0,
): void {
  if (!fx.seen(x, y)) return;
  // the light itself, bigger and bigger
  fx.cubes.add({
    x,
    y,
    z,
    vx,
    vy,
    vz: 0,
    size: size * (0.6 + k * 1.9),
    life: 0.045,
    m: k > 0.6 ? M.fireHot : M.catEye,
  });
  const a = some(fx) * Math.PI * 2;
  const far = 16 + some(fx) * 18;
  const [ox, oy, oz] = [Math.cos(a) * far, Math.sin(a) * far, half(fx) * 20];
  fx.cubes.add({
    x: x + ox,
    y: y + oy,
    z: z + oz,
    vx: vx - ox / 0.16,
    vy: vy - oy / 0.16,
    vz: -oz / 0.16,
    size: 2 + some(fx) * 1.8,
    life: 0.16,
    m: some(fx) > 0.4 ? M.catEye : M.catShot,
  });
}

/** A great tank of milk bursts: up it goes and out it comes, all over the place. */
export function splash(fx: Effects, x: number, y: number, z: number, much: number): void {
  if (!fx.seen(x, y)) return;
  for (let i = 0; i < 150 * much; i++) {
    const a = some(fx) * Math.PI * 2;
    const v = (30 + some(fx) * 170) * Math.sqrt(much);
    fx.cubes.add({
      x: x + Math.cos(a) * 14 * much,
      y: y + Math.sin(a) * 14 * much,
      z: z + some(fx) * 26 * much,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vz: (70 + some(fx) * 210) * Math.sqrt(much),
      size: 2.6 + some(fx) * some(fx) * 9,
      life: 0.9 + some(fx) * 1.1,
      m: M.white,
      fall: 280,
    });
  }
  // and over the ground, the way it runs
  const n = Math.round(46 * much);
  for (let i = 0; i < n; i++) {
    const a = ((i + some(fx)) / n) * Math.PI * 2;
    const v = 130 + some(fx) * 190;
    fx.cubes.add({
      x: x + Math.cos(a) * 18,
      y: y + Math.sin(a) * 18,
      z: z - 4,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vz: 14 + some(fx) * 24,
      size: 5 + some(fx) * 8,
      life: 0.7 + some(fx) * 0.8,
      m: M.white,
      fall: 120,
      drag: 1.7,
    });
  }
}

/** So many tons came down there: the ground jumps up all round and falls back, and what lay on it is
 * swept out in a ring. */
export function quake(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  r: number,
  earth: number,
): void {
  if (!fx.seen(x, y)) return;
  fx.thump(x, y, z, r * 14);
  const n = Math.round(r * 2.6);
  for (let i = 0; i < n; i++) {
    const a = ((i + some(fx)) / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const v = 60 + some(fx) * 190;
    fx.cubes.add({
      x: x + c * r * 0.8,
      y: y + s * r * 0.8,
      z: z + 2,
      vx: c * v,
      vy: s * v,
      vz: 90 + some(fx) * 170,
      size: 2.5 + some(fx) * some(fx) * 8,
      life: 0.9 + some(fx) * 0.8,
      m: some(fx) > 0.25 ? earth : M.char,
      fall: 300,
    });
  }
  for (const [fast, size] of [
    [430, 9],
    [300, 13],
    [170, 17],
  ] as const) {
    const m = Math.round(r * 1.5);
    for (let i = 0; i < m; i++) {
      const a = ((i + some(fx)) / m) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const v = fast * (0.85 + some(fx) * 0.3);
      fx.cubes.add({
        x: x + c * r,
        y: y + s * r,
        z: z + 2 + some(fx) * 4,
        vx: c * v,
        vy: s * v,
        vz: 8 + some(fx) * 22,
        size: size * (0.5 + some(fx) * 0.8),
        life: 0.55 + some(fx) * 0.6,
        m: some(fx) > 0.5 ? M.puff : M.puffDark,
        fall: -3,
        drag: 3.1,
        from: 0.4,
        ...(i % 3 ? { soft: 0.55 } : {}),
      });
    }
  }
}

/** Milk that runs out of a hole in what carries it. */
export function leak(fx: Effects, x: number, y: number, z: number, vx: number, vy: number): void {
  for (let i = 0; i < 2; i++)
    fx.cubes.add({
      x: x + half(fx) * 6,
      y: y + half(fx) * 6,
      z,
      vx: vx + half(fx) * 60,
      vy: vy + half(fx) * 60,
      vz: 30 + some(fx) * 60,
      size: 2 + some(fx) * 3.5,
      life: 0.6 + some(fx) * 0.4,
      m: M.white,
      fall: 280,
    });
}

/** It has knocked its own head: stars go round over it. */
export function stars(fx: Effects, x: number, y: number, z: number, r: number, t: number): void {
  if (!fx.seen(x, y)) return;
  for (let i = 0; i < 5; i++) {
    const a = t * 5 + (i / 5) * Math.PI * 2;
    fx.cubes.add({
      x: x + Math.cos(a) * r,
      y: y + Math.sin(a) * r * 0.8,
      z: z + Math.sin(t * 7 + i) * 3,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 6.5,
      life: 0.04,
      m: i % 2 ? M.petalYellow : M.white,
      glow: 0.35,
    });
  }
}
