import { expect, test } from 'vitest';
import { tuftsOf } from './blades';

/** All the tufts of a piece of land, square by square. */
const land = (many: number): number[][] =>
  Array.from({ length: 32 * 32 }, (_, i) =>
    tuftsOf(((i % 32) - 16) * 64, (Math.floor(i / 32) - 16) * 64, many),
  );
const all = (l: number[][]): number => l.reduce((n, s) => n + s.length, 0);

test('a square of sand has the same tufts whenever it is asked for', () => {
  expect(land(0.3)).toEqual(land(0.3));
  for (const s of land(0.3)) for (const k of s) expect(k).toBeLessThan(16);
});

test('there are more of them the more there are to be, and next to none if there are to be none', () => {
  expect(all(land(0.4))).toBeGreaterThan(all(land(0.2)) * 1.6);
  expect(all(land(0))).toBeLessThan(all(land(0.2)) * 0.1);
});

test('they stand in groups with bare ground between them', () => {
  const l = land(0.34).map((s) => s.length);
  const mean = l.reduce((a, b) => a + b, 0) / l.length;
  expect(mean).toBeGreaterThan(0.8);
  expect(mean).toBeLessThan(4);
  expect(l.filter((n) => n === 0).length / l.length).toBeGreaterThan(0.25);
  expect(l.filter((n) => n > mean * 2).length / l.length).toBeGreaterThan(0.08);
});
