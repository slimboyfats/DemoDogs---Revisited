import { expect, test } from 'vitest';
import { bendCourse, bendGround } from './bend';
import { DEEP, Land, LEVEL } from './land';

test('the ground is solid from its top down to the bottom of the deepest hole', () => {
  const land = new Land(bendGround(bendCourse()));
  for (const [a, b] of [
    [0, 0],
    [-3, 1],
    [2, -4],
  ] as const) {
    const v = land.square(a, b);
    for (let y = 0; y < v.sy; y += 7)
      for (let x = 0; x < v.sx; x += 5) {
        let z = DEEP;
        while (z > 0 && !v.get(x, y, z - 1)) z--;
        expect(z).toBeGreaterThanOrEqual(LEVEL);
        for (let k = 0; k < z; k++) expect(v.get(x, y, k)).toBeGreaterThan(0);
      }
  }
});

test('the road lies level, and a place is the same whichever square it is asked through', () => {
  const land = new Land(bendGround(bendCourse()));
  for (let x = -200; x < 0; x += 13) {
    expect(land.get(x, 0, LEVEL - 1)).toBeGreaterThan(0);
    expect(land.get(x, 0, LEVEL)).toBe(0);
  }
  expect(land.get(-1, 5, LEVEL - 1)).toBe(land.square(-1, 0).get(63, 5, LEVEL - 1));
});
