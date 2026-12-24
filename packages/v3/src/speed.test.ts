import { expect, test } from 'vitest';
import { holds, room, summary, verdict } from './speed';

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

const many = (n: number, of: number): number[] => Array.from({ length: n }, () => of);

test('a speed is held if hardly a picture is late', () => {
  expect(holds(many(100, 1000 / 120), 120)).toBe(true);
  expect(holds([...many(97, 1000 / 120), ...many(3, 1000 / 60)], 120)).toBe(true);
  expect(holds([...many(80, 1000 / 120), ...many(20, 1000 / 60)], 120)).toBe(false);
  expect(holds([], 60)).toBe(false);
});

test('it says at which sharpness it is smooth, and that the chip was late', () => {
  const laps = [
    { name: 'Sharp', ms: many(100, 16.7), own: many(100, 3) },
    { name: 'Middle', ms: many(100, 8.3), own: many(100, 3) },
  ];
  expect(verdict(laps, 120)).toEqual([
    'Smooth at 120 a second: yes, Middle',
    'Smooth at 60 a second: yes, Sharp',
    "Late: the graphics chip (the game's own work is up to 3 ms)",
  ]);
});

test('it says so if the game itself was late, or nothing was', () => {
  const slow = [{ name: 'Sharp', ms: many(50, 33.3), own: many(50, 25) }];
  expect(verdict(slow, 60)).toEqual([
    'Smooth at 60 a second: no',
    "Late: the game's own work (up to 25 ms a picture)",
  ]);
  const good = [{ name: 'Sharp', ms: many(50, 16.7), own: many(50, 4) }];
  expect(verdict(good, 60)).toEqual(['Smooth at 60 a second: yes, Sharp', 'Nothing is late']);
});
