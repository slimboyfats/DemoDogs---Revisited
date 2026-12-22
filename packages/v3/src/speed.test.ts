import { expect, test } from 'vitest';
import { Steady, summary } from './speed';

test('a lap at an even pace', () => {
  expect(summary(Array.from({ length: 60 }, () => 1000 / 60))).toEqual({ fps: 60, slow: 17 });
});

test('a few slow frames show in the slow ones more than in the pace', () => {
  const ms = [...Array.from({ length: 90 }, () => 10), ...Array.from({ length: 10 }, () => 50)];
  expect(summary(ms)).toEqual({ fps: 71, slow: 50 });
});

test('no frames at all', () => {
  expect(summary([])).toEqual({ fps: 0, slow: 0 });
});

/** What sharpness it comes to on a phone that takes `cost` a frame at full sharpness. */
function settles(cost: (scale: number) => number, frames = 4000): { scale: number; turns: number } {
  let scale = 1;
  let turns = 0;
  const steady = new Steady(scale);
  for (let i = 0; i < frames; i++) {
    const next = steady.frame(cost(scale));
    if (next === null) continue;
    scale = next;
    turns++;
  }
  return { scale, turns };
}

test('a quick phone keeps the picture sharp', () => {
  expect(settles(() => 8.3)).toEqual({ scale: 1, turns: 0 });
});

test('a slower one gets it as sharp as it can draw in time, and is left alone then', () => {
  const { scale, turns } = settles((s) => Math.max(8.3, 30 * s * s));
  expect(scale).toBeLessThan(0.8);
  expect(scale).toBeGreaterThan(0.55);
  expect(turns).toBeLessThan(6);
});

test('a phone that cannot is given the softest there is', () => {
  expect(settles(() => 60).scale).toBe(0.45);
});
