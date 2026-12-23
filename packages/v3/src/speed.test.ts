import { expect, test } from 'vitest';
import { room, summary } from './speed';

test('a steady sixty is sixty, and its slow frames are as quick as the rest', () => {
  expect(summary(Array.from({ length: 60 }, () => 1000 / 60))).toEqual({ fps: 60, slow: 17 });
});

test('the slow frames are told by themselves, as an average hides them', () => {
  const ms = Array.from({ length: 100 }, (_, i) => (i % 10 ? 10 : 50));
  expect(summary(ms)).toEqual({ fps: 71, slow: 50 });
});

test('no frames at all are no speed at all', () => {
  expect(summary([])).toEqual({ fps: 0, slow: 0 });
});

test('how much power is left over is told by how long one picture takes by itself', () => {
  expect(room([2, 9, 2.1], 1000 / 120)).toBe(
    'One picture takes 2.1 ms of 8.3: power for 4.0 times as much',
  );
  expect(room([20, 21, 22], 1000 / 60)).toBe('One picture takes 21.0 ms of 16.7');
});
