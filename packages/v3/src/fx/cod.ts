import { M } from '../engine/materials';
import type { Effects } from './effects';

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();
const oneOf = (fx: Effects, of: readonly number[]): number => of[Math.floor(some(fx) * of.length)]!;

/** Slabs of ice, the water that comes up with them, and the mist that hangs over it. */
const SLABS = [M.ice, M.iceLight, M.iceWhite, M.iceLight, M.iceDeep] as const;
const WATER = [M.iceLight, M.iceWhite, M.ice, M.snow, M.iceWhite] as const;
const MIST = [M.snow, M.puff, M.iceWhite] as const;

/** Something as big as a bus comes up through the ice, or goes down through it, that way and that
 * fast: slabs fly, and a column of water goes up. */
export function breaks(
  fx: Effects,
  x: number,
  y: number,
  r: number,
  vx: number,
  vy: number,
  much = 1,
): void {
  if (!fx.seen(x, y)) return;
  for (let i = 0; i < 46 * much; i++) {
    const a = some(fx) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const out = 70 + some(fx) * 250;
    fx.cubes.add({
      x: x + c * r * (0.5 + some(fx) * 0.5),
      y: y + s * r * (0.5 + some(fx) * 0.5),
      z: 2 + some(fx) * 8,
      vx: c * out + vx * 0.3,
      vy: s * out + vy * 0.3,
      vz: 130 + some(fx) * 330,
      size: 5 + some(fx) * some(fx) * 19,
      life: 0.9 + some(fx) * 0.9,
      m: oneOf(fx, SLABS),
      fall: 430,
    });
  }
  for (let i = 0; i < 90 * much; i++) {
    const a = some(fx) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // the nearer the middle, the higher
    const far = some(fx);
    const out = 30 + 130 * far;
    fx.cubes.add({
      x: x + c * r * far * 0.9,
      y: y + s * r * far * 0.9,
      z: some(fx) * 14,
      vx: c * out + vx * 0.4,
      vy: s * out + vy * 0.4,
      vz: 170 + (1 - far) * 420 * (0.4 + some(fx) * 0.6),
      size: 2.6 + some(fx) * some(fx) * 9,
      life: 0.8 + some(fx) * 0.8,
      m: oneOf(fx, WATER),
      fall: 430,
      from: 0.7,
    });
  }
  mists(fx, x, y, r, Math.round(16 * much));
}

function mists(fx: Effects, x: number, y: number, r: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = some(fx) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const out = 50 + some(fx) * 130;
    fx.cubes.add({
      x: x + c * r * 0.8,
      y: y + s * r * 0.8,
      z: 5 + some(fx) * 14,
      vx: c * out,
      vy: s * out,
      vz: 16 + some(fx) * 46,
      size: 15 + some(fx) * 24,
      life: 0.6 + some(fx) * 1,
      m: oneOf(fx, MIST),
      fall: 0,
      drag: 2.6,
      from: 0.35,
      soft: 0.45,
    });
  }
}

/** The water in a hole freezes over: a puff of frost, and flakes of it. */
export function frosts(fx: Effects, x: number, y: number, r: number): void {
  if (!fx.seen(x, y)) return;
  mists(fx, x, y, r, 9);
  for (let i = 0; i < 16; i++) {
    const a = some(fx) * Math.PI * 2;
    const far = r * (0.3 + some(fx) * 0.7);
    fx.cubes.add({
      x: x + Math.cos(a) * far,
      y: y + Math.sin(a) * far,
      z: 2,
      vx: half(fx) * 60,
      vy: half(fx) * 60,
      vz: 50 + some(fx) * 110,
      size: 1.6 + some(fx) * 2.6,
      life: 0.5 + some(fx) * 0.6,
      m: oneOf(fx, WATER),
      fall: 260,
      from: 0.7,
    });
  }
}

/** Something no bigger than a dog jumps out of the water, or falls into it. */
export function dives(fx: Effects, x: number, y: number, r: number): void {
  if (!fx.seen(x, y)) return;
  for (let i = 0; i < 40; i++) {
    const a = some(fx) * Math.PI * 2;
    const out = 30 + some(fx) * 90;
    fx.cubes.add({
      x: x + Math.cos(a) * r * some(fx),
      y: y + Math.sin(a) * r * some(fx),
      z: some(fx) * 6,
      vx: Math.cos(a) * out,
      vy: Math.sin(a) * out,
      vz: 90 + some(fx) * 210,
      size: 2 + some(fx) * 4,
      life: 0.5 + some(fx) * 0.6,
      m: oneOf(fx, WATER),
      fall: 400,
      from: 0.7,
    });
  }
}

/** A sail cuts through the ice, that way and that fast: it is ploughed up to both sides. */
export function ploughs(fx: Effects, x: number, y: number, vx: number, vy: number): void {
  const speed = Math.hypot(vx, vy) || 1;
  const [c, s] = [vx / speed, vy / speed];
  const much = Math.min(1, speed / 480);
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const soft = i === 3 && some(fx) < 0.5;
    const out = (50 + some(fx) * 150) * (0.4 + 0.7 * much);
    fx.cubes.add({
      x: x - s * side * 6 + half(fx) * 16 * c,
      y: y + c * side * 6 + half(fx) * 16 * s,
      z: 2 + some(fx) * 5,
      vx: vx * (0.2 + some(fx) * 0.35) - s * side * out,
      vy: vy * (0.2 + some(fx) * 0.35) + c * side * out,
      vz: soft ? 24 + some(fx) * 30 : (60 + some(fx) * 190) * (0.4 + 0.7 * much),
      size: soft ? 13 + some(fx) * 16 : 2.8 + some(fx) * some(fx) * 11,
      life: 0.45 + some(fx) * 0.6,
      m: soft ? oneOf(fx, MIST) : oneOf(fx, SLABS),
      fall: soft ? 0 : 380,
      drag: soft ? 2.2 : 0.2,
      from: soft ? 0.4 : 1,
      ...(soft ? { soft: 0.42 } : {}),
    });
  }
}
