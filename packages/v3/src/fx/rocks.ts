import { M } from '../engine/materials';
import type { Effects } from './effects';

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

/** What rocks as high as a house are made of, and what dust that makes. */
const STUFF = [M.rust1, M.rust2, M.rust2, M.rust3, M.rust4, M.rustDark] as const;
const DUST = [M.desertLight, M.puff, M.desert] as const;
/** And what is in the heart of them, so many times in a hundred. */
const ORE = [M.gold, M.teal, M.purple, M.goldLight, M.gold] as const;
const ORES = 22;
const stuff = (fx: Effects): number => {
  const all = some(fx) * 100 < ORES ? ORE : STUFF;
  return all[Math.floor(some(fx) * all.length)]!;
};

/** One of them gives way at its foot, that goes off that way: stones fly out from under it, and dust. */
export function gives(fx: Effects, x: number, y: number, r: number, a: number, much = 1): void {
  if (!fx.seen(x, y)) return;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let i = 0; i < 44 * much; i++) {
    const side = half(fx) * 2;
    const out = 60 + some(fx) * 190;
    fx.cubes.add({
      x: x - c * r * 0.6 - s * side * r,
      y: y - s * r * 0.6 + c * side * r,
      z: 4 + some(fx) * 30,
      vx: c * out * (some(fx) - 0.35) - s * side * out,
      vy: s * out * (some(fx) - 0.35) + c * side * out,
      vz: 60 + some(fx) * 190,
      size: 1.6 + some(fx) * some(fx) * some(fx) * 12,
      life: 0.7 + some(fx) * 1.1,
      m: stuff(fx),
      fall: 330,
    });
  }
  fx.cloud(x, y, 0, () => M.desertLight, r, Math.round(7 * much));
}

/** One of them is down, from its foot that far along that way and so wide: all along it rocks jump up
 * off the ground and dust rolls out to both sides. */
export function comesDown(
  fx: Effects,
  x: number,
  y: number,
  a: number,
  long: number,
  wide: number,
): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const [mx, my] = [x + (c * long) / 2, y + (s * long) / 2];
  if (!fx.seen(mx, my)) return;
  const n = Math.round(long / 2);
  for (let i = 0; i < n; i++) {
    const on = ((i + some(fx)) / n) * long;
    const side = half(fx) * 2;
    const out = (90 + some(fx) * 210) * Math.sign(side);
    // the top of it comes down the hardest
    const hard = 0.45 + (0.75 * on) / long;
    fx.cubes.add({
      x: x + c * on - s * side * wide * 0.7,
      y: y + s * on + c * side * wide * 0.7,
      z: 6 + some(fx) * wide,
      vx: c * 130 * hard * some(fx) - s * out * hard,
      vy: s * 130 * hard * some(fx) + c * out * hard,
      vz: (70 + some(fx) * 260) * hard,
      // a few great lumps, and a great many stones
      size: 1.8 + (i % 3 ? some(fx) * 4 : 4 + some(fx) * some(fx) * 18),
      life: 0.9 + some(fx) * (i % 3 ? 2 : 0.8),
      m: stuff(fx),
      fall: 360,
    });
  }
  const m = Math.round(long / 9);
  for (let i = 0; i < m; i++) {
    const on = ((i + some(fx)) / m) * long;
    const side = i % 2 ? 1 : -1;
    const v = 150 + some(fx) * 240;
    const soft = i % 3 > 0;
    fx.cubes.add({
      x: x + c * on - s * side * wide * 0.6,
      y: y + s * on + c * side * wide * 0.6,
      z: 5 + some(fx) * 12,
      vx: -s * side * v + c * 40,
      vy: c * side * v + s * 40,
      vz: 16 + some(fx) * 50,
      size: soft ? 20 + some(fx) * 26 : 7 + some(fx) * 12,
      life: 0.8 + some(fx) * 1.1,
      m: DUST[Math.floor(some(fx) * DUST.length)]!,
      fall: -4,
      drag: 3,
      from: 0.35,
      ...(soft ? { puff: 0.8 } : {}),
    });
  }
}

/** One of them comes up out of the ground: sand and stones are pushed aside all round it. */
export function comesUp(fx: Effects, x: number, y: number, r: number): void {
  if (!fx.seen(x, y)) return;
  for (let i = 0; i < 3; i++) {
    const a = some(fx) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const soft = i === 2;
    const v = 40 + some(fx) * 120;
    fx.cubes.add({
      x: x + c * r,
      y: y + s * r,
      z: 2,
      vx: c * v,
      vy: s * v,
      vz: soft ? 20 : 60 + some(fx) * 130,
      size: soft ? 14 + some(fx) * 16 : 2.5 + some(fx) * some(fx) * 9,
      life: 0.5 + some(fx) * 0.6,
      m: soft ? M.desertLight : STUFF[Math.floor(some(fx) * STUFF.length)]!,
      fall: soft ? -4 : 320,
      drag: soft ? 2.4 : 0,
      from: soft ? 0.4 : 1,
      ...(soft ? { puff: 0.8 } : {}),
    });
  }
}
