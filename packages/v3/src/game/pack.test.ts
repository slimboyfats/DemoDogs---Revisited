import { expect, test } from 'vitest';
import { berth, pace } from './pack';

test('they are spread about the driver, and change places as the race goes on', () => {
  const at = (t: number): number[] => Array.from({ length: 7 }, (_, i) => berth(i, 7, t));
  for (let t = 0; t < 120; t += 3)
    for (const b of at(t)) {
      expect(b).toBeGreaterThan(-200);
      expect(b).toBeLessThan(360);
    }
  const first = (t: number): number => at(t).indexOf(Math.max(...at(t)));
  expect(new Set([0, 10, 20, 30, 40, 50].map(first)).size).toBeGreaterThan(1);
});

test('who is ahead of its place eases off, who is behind finds more, and there is an end to it', () => {
  expect(pace(100, 100, false)).toBe(1);
  expect(pace(400, 100, false)).toBeLessThan(0.85);
  expect(pace(9000, 100, false)).toBe(0.5);
  expect(pace(-400, 100, false)).toBeGreaterThan(1.3);
  expect(pace(-9000, 100, false)).toBeLessThan(1.5);
});

test('nobody does anything strange where the driver looks', () => {
  expect(pace(9000, 0, true)).toBeGreaterThan(0.8);
  expect(pace(-9000, 0, true)).toBeLessThan(1.25);
});
