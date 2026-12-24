import { expect, test } from 'vitest';
import { Marks } from './marks';

test('a stretch goes on under the wheel that leaves it', () => {
  const m = new Marks();
  const i = m.lay(10, 20, 10, 20, 2, 0.8);
  m.drag(i, 30.25, 24.5);
  expect(m.at(i)).toEqual([10, 20, 30.25, 24.5, 2]);
  expect(m.n).toBe(1);
});

test('the oldest make room for the newest', () => {
  const m = new Marks(4);
  for (let i = 0; i < 6; i++) m.lay(i, 0, i, 9, 1, 1);
  expect(m.n).toBe(4);
  expect([0, 1, 2, 3].map((i) => m.at(i)[0])).toEqual([4, 5, 2, 3]);
});

test('where grass gets up again fewer of them stay', () => {
  const m = new Marks(8);
  m.lasts = 3;
  for (let i = 0; i < 5; i++) m.lay(i, 0, i, 9, 1, 1);
  expect(m.n).toBe(3);
  expect([0, 1, 2].map((i) => m.at(i)[0])).toEqual([3, 4, 2]);
  expect(m.age).toEqual([2, 3]);
});

test('where a hole is dug nothing is left of them, and what sticks out of it stays', () => {
  const m = new Marks();
  const inside = m.lay(-3, 0, 4, 0, 2, 1);
  const beside = m.lay(-30, 25, 30, 25, 2, 1);
  const through = m.lay(-40, 0, 12, 0, 2, 1);
  const out = m.lay(5, 0, 60, 0, 2, 1);
  m.rub(0, 0, 17);
  expect(m.at(inside)[4]).toBe(0);
  expect(m.at(beside)).toEqual([-30, 25, 30, 25, 2]);
  expect(m.at(through)).toEqual([-40, 0, -17, 0, 2]);
  expect(m.at(out)).toEqual([17, 0, 60, 0, 2]);
});

test('for a new race the road is clean', () => {
  const m = new Marks();
  m.lay(0, 0, 9, 0, 1, 1);
  m.clear();
  expect(m.n).toBe(0);
});
