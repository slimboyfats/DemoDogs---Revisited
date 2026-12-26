import { expect, test } from 'vitest';
import { carries } from './breaking';
import { chops, cleave, type Cleft, type Half, type Way } from './cleave';
import { M } from './materials';
import { Volume } from './volume';

/** A house: four walls, two rooms one over the other, and a flat roof. */
const house = (): Volume =>
  new Volume(60, 70, 44)
    .box(0, 0, 0, 60, 50, 44, M.brick)
    .box(2, 2, 0, 58, 48, 20, 0)
    .box(2, 2, 22, 58, 48, 42, 0);
/** What it bears: a fifth of its walls may go. */
const bears = carries(house(), 0.2);
/** Right through the middle of it, along its long side. */
const right: Way = { x: 0, y: 25, a: 1, b: 0, wide: 15, low: 0, high: 18 };
/** One half and the other of what fell open to both sides. */
const both = (cleft: Cleft | null): [Half, Half] => cleft!.halves as [Half, Half];

test('a house somebody goes right through falls open to both sides, and nothing of it is lost', () => {
  const v = house();
  const all = v.count();
  const cleft = cleave(v, right, bears)!;
  const [left, other] = both(cleft);
  // what is under that level stays, and nothing over it
  expect(cleft.level).toBeGreaterThan(0);
  expect(cleft.stump!.size[2]).toBe(cleft.level);
  expect(v.cells.subarray(v.index(0, 0, cleft.level)).some(Boolean)).toBe(false);
  // one goes to the left of the way and one to the right, and this one is the same on both sides
  expect(left.at[1]).toBe(25);
  expect(other.at[1] + other.size[1]).toBe(25);
  expect(left.count).toBe(other.count);
  // what is missing is the hole: in two walls, about as wide and as high as whoever went through
  const hole = all - v.count() - left.count - other.count;
  expect(hole).toBeGreaterThan(2 * 2 * 26 * 16);
  expect(hole).toBeLessThan(2 * 2 * 32 * 19);
});

test('a half tips over its outer edge until something of it is on the ground', () => {
  for (const half of both(cleave(house(), right, bears))) {
    expect(half.foot).toBeCloseTo(24.5);
    // that is a wall, which lies there flat
    expect(half.lies).toBeCloseTo(Math.PI / 2);
  }
  // and a balcony all along it is there sooner
  const [left, other] = both(cleave(house().box(5, 50, 22, 55, 62, 25, M.brick), right, bears));
  expect(left.lies).toBeLessThan(1.3);
  expect(left.lies).toBeGreaterThan(0.8);
  expect(other.lies).toBeCloseTo(Math.PI / 2);
});

test('one that can bear the hole stands', () => {
  expect(cleave(house(), right, bears * 100)).toBeNull();
  expect(cleave(house(), { ...right, wide: 5, high: 8 }, bears)).toBeNull();
  // and so does one they only went by
  expect(cleave(house(), { ...right, y: -16 }, bears)).toBeNull();
});

test('a thing is cut up into big blocks, about as many as one asks for, with all of it in them', () => {
  const crate = new Volume(22, 22, 22).box(0, 0, 0, 22, 22, 22, M.wood);
  const bits = chops(crate, 8);
  expect(bits.map((b) => b.size)).toEqual(Array.from({ length: 8 }, () => [11, 11, 11]));
  expect(bits.reduce((n, b) => n + b.count, 0)).toBe(crate.count());
  // a pole goes to short ones, not to splinters
  const pole = chops(new Volume(8, 8, 80).box(0, 0, 0, 8, 8, 80, M.wood), 4);
  expect(pole.map((b) => b.size)).toEqual(Array.from({ length: 4 }, () => [8, 8, 20]));
});

test('what is hardly anything is no block', () => {
  // a box with a long thin aerial on it
  const v = new Volume(20, 20, 60)
    .box(0, 0, 0, 20, 20, 20, M.wood)
    .box(10, 10, 20, 11, 11, 60, M.steel);
  const bits = chops(v, 6);
  expect(bits.length).toBeGreaterThanOrEqual(6);
  for (const b of bits) expect(b.count).toBeGreaterThan(700);
  expect(bits.reduce((n, b) => n + b.count, 0)).toBeGreaterThanOrEqual(8000);
});
