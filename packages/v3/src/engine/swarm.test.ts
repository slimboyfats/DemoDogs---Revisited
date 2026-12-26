import { expect, test } from 'vitest';
import { M } from './materials';
import { Swarm } from './swarm';

const glows = (p: number): number => p >>> 24;

test('a cube of a side that is orange has some light of its own, so that it is no brown in the shade', () => {
  for (const m of [M.sideOrange, M.sideOrangeDark, M.sideOrangeLight])
    for (const tone of [0, 1, 2, 3]) {
      const p = Swarm.paint(m, tone);
      expect(glows(p)).toBeGreaterThan(20);
      // and yet it throws a shadow and has edges, as over a sixth of all there is it would burn
      expect(glows(p)).toBeLessThan(255 / 6);
    }
  // blue is blue in the shade as well
  for (const m of [M.sideBlue, M.sideBlueDark, M.stone, M.fireGold])
    expect(glows(Swarm.paint(m, 2))).toBe(0);
});

test('it keeps that however light or dark it is, and what shines more goes by that', () => {
  const p = Swarm.paint(M.sideOrange, 2);
  const at = M.sideOrange * 4 + 2;
  expect(glows(Swarm.shades(0.5)[at]!)).toBe(glows(p));
  expect(glows(Swarm.whiter(p, 0.5))).toBe(glows(p));
  expect(Swarm.lit(p, 0)).toBe(p);
  expect(glows(Swarm.lit(p, 200) >>> 0)).toBe(200);
  expect(Swarm.lit(p, 200) & 0xffffff).toBe(p & 0xffffff);
});
