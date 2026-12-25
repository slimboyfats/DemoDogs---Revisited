import { M } from '../engine/materials';
import type { Effects } from './effects';

/** What is to be seen of the icebreakers: the ice before the bow, smoke, and how one goes down. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();
const SLABS = [M.ice, M.iceLight, M.iceWhite, M.iceLight, M.snow] as const;
const WATER = [M.iceLight, M.iceWhite, M.snow, M.iceWhite] as const;
const oneOf = (fx: Effects, of: readonly number[]): number => of[Math.floor(some(fx) * of.length)]!;

/** Its bow rides up on the ice and breaks it, that way and that fast: slabs of it are thrown to both
 * sides, turning over, and water with them. */
export function bows(
  fx: Effects,
  x: number,
  y: number,
  wide: number,
  vx: number,
  vy: number,
): void {
  if (!fx.seen(x, y)) return;
  const speed = Math.hypot(vx, vy) || 1;
  const [c, s] = [vx / speed, vy / speed];
  const much = 0.4 + Math.min(1, speed / 330) * 0.6;
  for (let i = 0; i < 20 * much; i++) {
    const side = i % 2 ? 1 : -1;
    const off = side * wide * (0.35 + some(fx) * 0.6);
    const back = -some(fx) * 90;
    const out = side * (70 + some(fx) * 210);
    const on = 20 + some(fx) * 150;
    fx.cubes.add({
      x: x + c * back - s * off,
      y: y + s * back + c * off,
      z: 4 + some(fx) * 10,
      vx: c * on - s * out,
      vy: s * on + c * out,
      vz: 90 + some(fx) * 230,
      size: 5 + some(fx) * some(fx) * 17,
      life: 0.8 + some(fx) * 0.8,
      m: oneOf(fx, SLABS),
      fall: 430,
    });
  }
  for (let i = 0; i < 26 * much; i++) {
    const side = i % 2 ? 1 : -1;
    const off = side * wide * (0.5 + some(fx) * 0.5);
    const back = -some(fx) * 150;
    const out = side * (40 + some(fx) * 130);
    fx.cubes.add({
      x: x + c * back - s * off,
      y: y + s * back + c * off,
      z: 2 + some(fx) * 8,
      vx: c * 60 - s * out,
      vy: s * 60 + c * out,
      vz: 80 + some(fx) * 190,
      size: 2.6 + some(fx) * some(fx) * 8,
      life: 0.5 + some(fx) * 0.6,
      m: oneOf(fx, WATER),
      fall: 430,
      from: 0.7,
    });
  }
}

/** What comes out of its chimney: `hard`, 0 to 1, how hard it works. */
export function smokes(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  hard: number,
  vx: number,
  vy: number,
): void {
  fx.cubes.add({
    x: x + half(fx) * 5,
    y: y + half(fx) * 5,
    z,
    vx: vx * 0.35 + half(fx) * 24,
    vy: vy * 0.35 + half(fx) * 24,
    vz: 60 + hard * 90 + some(fx) * 30,
    size: 14 + hard * 16 + some(fx) * 8,
    life: 0.9 + hard * 0.7 + some(fx) * 0.5,
    m: hard > 0.5 ? (some(fx) > 0.4 ? M.char : M.ash) : M.puff,
    fall: -20,
    drag: 1.4,
    from: 0.4,
    puff: 0.7,
  });
}

/** It goes down: the water boils up about it. */
export function sinks(fx: Effects, x: number, y: number, r: number): void {
  if (!fx.seen(x, y)) return;
  for (let i = 0; i < 22; i++) {
    const a = some(fx) * Math.PI * 2;
    const far = r * (0.4 + some(fx) * 0.8);
    fx.cubes.add({
      x: x + Math.cos(a) * far,
      y: y + Math.sin(a) * far,
      z: 1 + some(fx) * 5,
      vx: Math.cos(a) * 50 * some(fx),
      vy: Math.sin(a) * 50 * some(fx),
      vz: 90 + some(fx) * 200,
      size: 4 + some(fx) * 10,
      life: 0.5 + some(fx) * 0.6,
      m: oneOf(fx, WATER),
      fall: 380,
      from: 0.6,
    });
  }
}
