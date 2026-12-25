import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What is to be seen of blows in an arena. */

/** Something golden glints, now here, now there: about a place, so far to each side and so high. */
export function glints(fx: Effects, x: number, y: number, wide: number, high: number): void {
  if (!fx.seen(x, y)) return;
  const a = fx.cubes.roll() * Math.PI * 2;
  const size = 2 + fx.cubes.roll() * 3.4;
  fx.cubes.add({
    x: x + Math.cos(a) * wide,
    y: y + Math.sin(a) * wide,
    z: fx.cubes.roll() * high,
    vx: Math.cos(a) * 12,
    vy: Math.sin(a) * 12,
    vz: 14 + fx.cubes.roll() * 26,
    size,
    life: 0.35 + fx.cubes.roll() * 0.45,
    m: fx.cubes.roll() > 0.4 ? M.fireGold : M.white,
    glow: 0.4,
  });
}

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

/** One is so fast now that it blows up whatever it hits: a ring of white goes out behind it. */
export function clap(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  a: number,
  vx: number,
  vy: number,
): void {
  if (!fx.seen(x, y)) return;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const [side, up] = [Math.cos(t), Math.sin(t)];
    fx.cubes.add({
      x: x - s * side * 14,
      y: y + c * side * 14,
      z: Math.max(2, z + up * 14),
      vx: vx * 0.55 - s * side * 190,
      vy: vy * 0.55 + c * side * 190,
      vz: up * 190,
      size: 6,
      life: 0.26 + fx.cubes.roll() * 0.08,
      m: i % 3 ? M.white : M.petalYellow,
      glow: 0.4,
      drag: 4,
    });
  }
}

/** One is down again after a jump: what flies off to both sides of it from under its wheels, gold if it
 * came down well and rolls on, else dust. */
export function touches(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  a: number,
  { long, wide }: { readonly long: number; readonly wide: number },
  vx: number,
  vy: number,
  well: boolean,
): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const on = (i / 15 - 0.5) * 2 * long * 0.8;
    const [px, py] = [x + c * on - s * side * wide, y + s * on + c * side * wide];
    if (!well) {
      fx.dust(px, py, z, M.puff, 9);
      continue;
    }
    const out = side * (90 + fx.cubes.roll() * 130);
    fx.cubes.add({
      x: px,
      y: py,
      z: z + 3,
      vx: vx * 0.7 - s * out,
      vy: vy * 0.7 + c * out,
      vz: 50 + fx.cubes.roll() * 90,
      size: 3.4 + fx.cubes.roll() * 2.4,
      life: 0.34 + fx.cubes.roll() * 0.2,
      m: i % 3 ? M.fireGold : M.white,
      glow: 0.4,
      drag: 3,
    });
  }
}

/** A bit of the trail one that fast leaves: it stays where it is and shrinks. */
export function ribbon(fx: Effects, x: number, y: number, z: number, m: number): void {
  if (!fx.seen(x, y)) return;
  fx.cubes.add({ x, y, z, vx: 0, vy: 0, vz: 6, size: 5.4, life: 0.42, m, glow: 0.5 });
}

/** Somebody has brought a lot home, `big` up to 1: cubes in the colour of that side and golden ones go up
 * out of what is there like a fountain, and a wave runs out from under it. */
export function feast(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  r: number,
  m: number,
  big: number,
): void {
  if (!fx.seen(x, y)) return;
  const n = Math.round(24 + 90 * big);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 * 5 + fx.cubes.roll() * 0.4;
    const out = 60 + fx.cubes.roll() * (110 + 130 * big);
    fx.cubes.add({
      x: x + Math.cos(a) * r * 0.6,
      y: y + Math.sin(a) * r * 0.6,
      z: z + r * 0.8,
      vx: Math.cos(a) * out,
      vy: Math.sin(a) * out,
      vz: 130 + fx.cubes.roll() * (130 + 130 * big),
      size: 4 + fx.cubes.roll() * (4 + 4 * big),
      life: 1 + fx.cubes.roll() * 0.9,
      m: i % 3 ? m : i % 2 ? M.goldLight : M.white,
      glow: 0.3,
      fall: 260,
      drag: 0.5,
    });
  }
  fx.ring(x, y, 4, 90 + 170 * big, 0.5 + 0.3 * big);
}
