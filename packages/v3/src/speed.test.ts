import { expect, test } from 'vitest';
import { summary } from './speed';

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
