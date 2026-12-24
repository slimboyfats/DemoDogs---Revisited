import { expect, test } from 'vitest';
import { clear, M } from './materials';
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

/** The same thing half as fine, said as plainly as can be. */
const half = (v: Volume): Volume =>
  new Volume(Math.ceil(v.sx / 2), Math.ceil(v.sy / 2), Math.ceil(v.sz / 2)).shape((x, y, z) => {
    const [a, b, c] = [x, y, z].map((n) => Math.floor(n) * 2) as [number, number, number];
    const lump = [7, 6, 5, 4, 3, 2, 1, 0]
      .map((k) => v.get(a + (k & 1), b + ((k >> 1) & 1), c + (k >> 2)))
      .filter((m) => m);
    const alike = (m: number): number => lump.filter((o) => o === m).length;
    const most = lump.find((m) => lump.every((o) => alike(o) <= alike(m)));
    return lump.length < 2 ? 0 : clear(most!) ? M.sky : most!;
  });

test('half as fine it has whatever most of each lump is made of, of odd sizes too', () => {
  const some = [0, 0, M.red, M.red, M.white, M.glass, M.steel];
  for (const [x, y, z] of [
    [8, 6, 4],
    [7, 9, 5],
    [1, 1, 3],
  ] as const) {
    let n = 7;
    const v = new Volume(x, y, z).shape(() => some[(n = (n * 75 + 74) % 65537) % some.length]!);
    // and a lump of one thing among all that
    v.box(2, 2, 2, 6, 4, 4, M.black);
    expect([...v.halved().cells]).toEqual([...half(v).cells]);
  }
});

test('a box between two blocks goes to the nearer one, and never past the edge', () => {
  const v = new Volume(6, 6, 6).box(0.5, 1.4, 0, 3.6, 2.6, 1, M.red);
  expect(v.count()).toBe(3 * 2);
  for (const x of [1, 2, 3]) for (const y of [1, 2]) expect(v.get(x, y, 0)).toBe(M.red);
  expect(new Volume(4, 4, 4).box(-3, 2, 2, 9, 9, 9, M.red).count()).toBe(4 * 2 * 2);
  expect(new Volume(4, 4, 4).box(5, 0, 0, 9, 4, 4, M.red).count()).toBe(0);
});
