import { expect, test } from 'vitest';
import { linear, M, MATERIALS, materialOf } from '../engine/materials';
import { AS_IT_IS, lootOn, SWEETS, type Backdrop } from './loot';

/** Where a colour is among all there are, so that as far apart is as easy to tell apart (CIELAB). */
function lab(m: number): readonly number[] {
  const [r, g, b] = linear(materialOf(m).color);
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const apart = (a: number, b: number): number => {
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
};

/** What the open ground of each arena is made of, for the most part. */
const FLOORS: Readonly<Record<Backdrop, readonly number[]>> = {
  lawn: [M.grassLight],
  sand: [M.beach, M.beachLight],
  rock: [M.chalk, M.chalkLight, M.claret],
  ice: [M.ice, M.iceDeep],
  moon: [M.moon, M.moonPale, M.mare],
};

/** What the vehicles of both sides wear, and what they carry. */
const SIDES = [
  ...[M.sideBlue, M.sideBlueLight, M.sideOrange, M.sideOrangeLight, M.sideOrangeDark],
  ...[M.stripe, M.stripeLight],
];

test('a block one can have stands off the ground it lies on, and never says that it is somebody’s', () => {
  for (const [floor, sweets] of Object.entries(SWEETS) as [Backdrop, readonly number[]][])
    for (const m of sweets) {
      for (const ground of FLOORS[floor]) expect(apart(m, ground)).toBeGreaterThan(40);
      for (const theirs of SIDES) expect(apart(m, theirs)).toBeGreaterThan(40);
    }
});

test('gold stays gold, and all else becomes one of a few', () => {
  for (const floor of Object.keys(SWEETS) as Backdrop[]) {
    const { of } = lootOn(floor);
    expect(of[M.gold]).toBe(M.gold);
    const all = new Set<number>(SWEETS[floor]);
    for (let m = 1; m <= MATERIALS; m++)
      if (![M.gold, M.goldLight, M.brass].some((g) => g === m)) expect(all.has(of[m]!)).toBe(true);
    expect(lootOn(floor)).toBe(lootOn(floor));
  }
  expect(AS_IT_IS.of[M.red]).toBe(M.red);
});
