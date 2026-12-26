import { expect, test } from 'vitest';
import { bite, march, parts, settle, shatter, takeOut, weigh } from './breaking';
import { M } from './materials';
import { Volume } from './volume';

/** A post four blocks thick with a big head on it, like a tree. */
const post = (): Volume =>
  new Volume(20, 20, 40).box(8, 8, 0, 12, 12, 24, M.wood).box(2, 2, 24, 18, 18, 38, M.wood);

test('a bite takes a ball of blocks out and tells of each', () => {
  const v = new Volume(20, 20, 20).box(0, 0, 0, 20, 20, 20, M.wood);
  const told: number[] = [];
  const n = bite(v, 10, 10, 20, 5, (x, y, z, m) => {
    told.push(m);
    expect(Math.hypot(x + 0.5 - 10, y + 0.5 - 10, z + 0.5 - 20)).toBeLessThan(6);
  });
  expect(told).toHaveLength(n);
  expect(v.count()).toBe(8000 - n);
  // about half a ball
  expect(n).toBeGreaterThan(180);
  expect(n).toBeLessThan(340);
});

test('stone loses less than wood to the same blow, leaves more', () => {
  const lost = (m: number): number =>
    bite(new Volume(20, 20, 20).box(0, 0, 0, 20, 20, 20, m), 10, 10, 10, 5);
  expect(lost(M.stone)).toBeLessThan(lost(M.wood) * 0.6);
  expect(lost(M.leaf)).toBeGreaterThan(lost(M.wood) * 1.5);
});

test('what is cut off from the ground comes away in one piece', () => {
  const v = post();
  const before = v.count();
  expect(settle(v.clone(), 'floor').bits).toHaveLength(0);
  v.box(8, 8, 10, 12, 12, 13, 0);
  const here = v.clone();
  const broken = settle(v, 'floor');
  expect(broken.bits).toHaveLength(1);
  const [head] = broken.bits;
  expect(head!.at).toEqual([2, 2, 13]);
  expect(head!.count + broken.weight.count).toBe(before - 48);
  // the stump is all that is left of it
  expect(v.count()).toBe(160);
  expect(broken.mesh!.size[2]).toBe(10);
  // and that is so for the page as well, whose own has lost one more of its blocks meanwhile
  here.set(3, 3, 25, 0);
  expect(takeOut(here, head!)).toBe(head!.count - 1);
  expect(here.cells).toEqual(v.cells);
});

test('of a thing on wheels the biggest part stays', () => {
  const v = new Volume(30, 4, 4).box(0, 0, 0, 20, 4, 4, M.red).box(22, 0, 0, 30, 4, 4, M.red);
  const { held, loose } = parts(v, 'most');
  expect(held.map((l) => l.length)).toEqual([320]);
  expect(loose.map((l) => l.length)).toEqual([128]);
});

test('a few blocks that hang on nothing are crumbs', () => {
  const v = new Volume(20, 4, 4).box(0, 0, 0, 10, 4, 4, M.red).box(12, 0, 0, 14, 2, 2, M.red);
  const broken = settle(v, 'floor');
  expect(broken.bits).toHaveLength(0);
  expect(broken.crumbs).toHaveLength(0);
  const up = new Volume(20, 4, 9).box(0, 0, 0, 10, 4, 4, M.red).box(12, 0, 5, 14, 2, 7, M.red);
  expect(settle(up, 'floor').crumbs).toHaveLength(8);
});

test('gone to pieces, the pieces are the whole thing', () => {
  const v = new Volume(40, 20, 12).box(0, 0, 0, 40, 20, 12, M.red);
  const bits = shatter(v, 8, 3);
  expect(bits.length).toBeGreaterThan(5);
  const sum = bits.reduce((n, b) => n + b.count, 0);
  expect(sum).toBeGreaterThan(9600 - 8 * 28);
  expect(sum).toBeLessThanOrEqual(9600);
});

test('a thing is weighed about its middle and stands on its corners', () => {
  const { middle, feet, count } = weigh(new Volume(9, 9, 9).box(2, 2, 2, 6, 6, 6, M.red));
  expect(count).toBe(64);
  expect(middle).toEqual([4, 4, 4]);
  expect(Math.min(...feet)).toBe(2);
  expect(Math.max(...feet)).toBe(6);
});

test('a way through a thing ends at the first block it meets', () => {
  const v = post();
  const hit = march(v, -10, 10, 5, 40, 10, 5)!;
  expect([hit.x, hit.y, hit.z]).toEqual([8, 10, 5]);
  expect(hit.t * 50 - 10).toBeCloseTo(8);
  // past it, over it, and starting inside it
  expect(march(v, -10, 5, 5, 40, 5, 5)).toBeNull();
  expect(march(v, 10, 10, 60, 10, 10, 45)).toBeNull();
  expect(march(v, 10, 10, 5, 40, 10, 5)!.t).toBe(0);
  // slantwise from above it meets the head first
  expect(march(v, 10, 10, 50, 11, 11, 0)!.z).toBe(37);
});
