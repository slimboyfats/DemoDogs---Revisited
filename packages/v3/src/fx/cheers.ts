import { M } from '../engine/materials';
import type { Horn } from '../game/prizes';
import type { Effects } from './effects';

/**
 * What one sees of a horn that somebody leans on, and of somebody who has just won something. All of
 * it is clean cubes, and goes along with the vehicle it comes from.
 */

/** Where it comes from, which way that is turned and how fast it goes. */
export interface From {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly a: number;
  readonly vx: number;
  readonly vy: number;
}

const some = (fx: Effects): number => fx.cubes.roll();
const half = (fx: Effects): number => some(fx) - 0.5;

/** What the sound of each of them is made of. */
const SOUNDS: Readonly<Record<Horn, readonly number[]>> = {
  air: [M.white, M.cupSky, M.white],
  laser: [M.codSpot, M.catShot, M.codSpot],
  clown: [M.kerbRed, M.petalYellow, M.cupSky],
  whistle: [M.snow, M.puff, M.snow],
  bells: [M.goldLight, M.gold, M.goldLight],
  fanfare: [M.gold, M.cupBlue, M.goldLight],
  duck: [M.petalYellow, M.cupOrange, M.petalYellow],
};
/** Three rings of it, one in the other: how fast each goes out and how big its cubes are; each is
 * open below, and is as fine as `n`. */
const RINGS = { n: 15, open: 0.62, out: [78, 142, 206], size: [5.4, 4.8, 4.2] } as const;

/** It goes out from them in rings, broadside on to whoever comes after them. */
export function blares(fx: Effects, horn: Horn, { x, y, z, a, vx, vy }: From): void {
  const [s, c] = [Math.sin(a), Math.cos(a)];
  RINGS.out.forEach((out, k) => {
    const m = SOUNDS[horn][k]!;
    for (let i = 0; i < RINGS.n; i++) {
      const turn = Math.PI * (0.5 + (i / (RINGS.n - 1) - 0.5) * 2 * RINGS.open);
      const side = Math.cos(turn) * out;
      fx.cubes.add({
        x,
        y,
        z,
        vx: vx * 0.96 + s * side,
        vy: vy * 0.96 - c * side,
        vz: Math.sin(turn) * out,
        size: RINGS.size[k]!,
        life: 0.42,
        m,
        drag: 0.9,
        glow: 0.35,
      });
    }
  });
}

const PAPER = [M.kerbRed, M.petalYellow, M.cupSky, M.green, M.catPink, M.goldLight] as const;

/** Paper flies up to both sides of them and comes down slowly. */
export function cheers(fx: Effects, { x, y, z, a, vx, vy }: From): void {
  const [s, c] = [Math.sin(a), Math.cos(a)];
  for (let i = 0; i < 54; i++) {
    const side = i % 2 ? 1 : -1;
    const out = side * (30 + some(fx) * 95);
    fx.cubes.add({
      x: x + s * side * 14,
      y: y - c * side * 14,
      z,
      vx: vx * 0.9 + s * out + half(fx) * 60,
      vy: vy * 0.9 - c * out + half(fx) * 60,
      vz: 150 + some(fx) * 120,
      size: 3.4 + some(fx) * 2.8,
      life: 0.9 + some(fx) * 0.8,
      m: PAPER[i % PAPER.length]!,
      fall: 260,
      drag: 1,
      glow: 0.25,
    });
  }
}
