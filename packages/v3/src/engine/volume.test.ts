import { expect, test } from 'vitest';
import { M } from './materials';
import { Volume } from './volume';

test('a shape is asked about the middle of every cell', () => {
  const v = new Volume(4, 4, 4).shape((x) => (x < 2 ? M.red : 0));
  expect(v.count()).toBe(32);
  expect(v.get(1, 0, 0)).toBe(M.red);
  expect(v.get(2, 0, 0)).toBe(0);
});

test('one that says in which box it is only asked about that', () => {
  const v = new Volume(9, 8, 7);
  let asked = 0;
  v.shape(
    (x, y, z) => {
      asked++;
      return Math.floor(x) + Math.floor(y) * 10 + Math.floor(z);
    },
    [2, 3, 1, 5, 5, 4],
  );
  expect(asked).toBe(3 * 2 * 3);
  expect(v.get(4, 3, 2)).toBe(4 + 30 + 2);
  expect(v.count()).toBe(asked);
});

test('a rod is round, along any of the three ways, and ends at the edge of the box', () => {
  const cut = (axis: 0 | 1 | 2): Volume =>
    new Volume(12, 12, 12).rod(axis, 2, 40, 6, 6, 4, M.steel);
  const [a, b, c] = [cut(0), cut(1), cut(2)];
  expect(a.count()).toBe(52 * 10);
  expect(b.count()).toBe(a.count());
  expect(c.count()).toBe(a.count());
  expect(a.get(1, 6, 6)).toBe(0);
  expect(a.get(2, 6, 6)).toBe(M.steel);
  expect(b.get(6, 11, 6)).toBe(M.steel);
  expect(c.get(2, 2, 6)).toBe(0);
});

test('outside the box there is nothing, and nothing can be put there', () => {
  const v = new Volume(2, 2, 2);
  v.set(-1, 0, 0, M.red);
  v.set(0, 2, 0, M.red);
  expect(v.count()).toBe(0);
  expect(v.get(9, 0, 0)).toBe(0);
});

test('a pair stands the same way on both sides of the middle', () => {
  const v = new Volume(3, 10, 3).pair(0, 2, 0, 3, 4, 1, M.red);
  for (let y = 0; y < 10; y++) expect(v.get(1, y, 0)).toBe(v.get(1, 9 - y, 0));
  expect(v.count()).toBe(12);
});

test('paint colours what is there and adds nothing', () => {
  const v = new Volume(3, 3, 3).box(0, 0, 0, 1, 3, 3, M.red);
  v.paint(() => M.black);
  expect(v.count()).toBe(9);
  expect(v.get(0, 1, 1)).toBe(M.black);
});

test('a stamp leaves its empty cells out, and a copy is a thing of its own', () => {
  const stamp = new Volume(2, 1, 1);
  stamp.set(1, 0, 0, M.white);
  const v = new Volume(4, 1, 1).box(0, 0, 0, 4, 1, 1, M.red);
  const copy = v.clone();
  v.stamp(stamp, 1, 0, 0);
  expect([...v.cells]).toEqual([M.red, M.red, M.white, M.red]);
  expect(copy.get(2, 0, 0)).toBe(M.red);
});

test('a block is bare when one of its six neighbours is gone', () => {
  const v = new Volume(5, 5, 5).box(0, 0, 0, 5, 5, 5, M.red);
  expect(v.bare(2, 2, 2)).toBe(false);
  v.set(2, 2, 3, 0);
  expect(v.bare(2, 2, 2)).toBe(true);
});

test('in coarse a thing keeps its shape and its colours', () => {
  const v = new Volume(8, 8, 8).box(0, 0, 0, 8, 8, 4, M.red).box(0, 0, 4, 4, 8, 8, M.white);
  const c = v.coarse(4);
  expect([c.sx, c.sy, c.sz]).toEqual([2, 2, 2]);
  expect([...c.cells]).toEqual([M.red, M.red, M.red, M.red, M.white, 0, M.white, 0]);
});
