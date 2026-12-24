import { expect, test } from 'vitest';
import { MAKES } from '../game/garage';
import { GEARS, gearFor, NOTES, revs } from './engine';

test('it goes up through the gears and comes down later than it went up', () => {
  let g = 0;
  const seen = new Set<number>();
  for (let v = 0; v <= 1; v += 0.01) seen.add((g = gearFor(v, g)));
  expect(seen.size).toBe(GEARS.length);
  const edge = GEARS[1];
  expect(gearFor(edge + 0.01, 1)).toBe(2);
  expect(gearFor(edge - 0.02, 2)).toBe(2);
  expect(gearFor(edge - 0.06, 2)).toBe(1);
});

test('the revs climb in a gear and drop on the change', () => {
  expect(revs(0.39, 1)).toBeGreaterThan(revs(0.25, 1));
  expect(revs(0.41, 2)).toBeLessThan(revs(0.4, 1));
});

test('every vehicle has a voice of its own', () => {
  expect(new Set(MAKES.map((m) => JSON.stringify(NOTES[m]))).size).toBe(MAKES.length);
});
