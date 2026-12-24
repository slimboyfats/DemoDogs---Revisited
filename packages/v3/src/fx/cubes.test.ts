import { expect, test } from 'vitest';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { Cubes } from './cubes';

/** A renderer that only takes down what it is handed; `sees`: what of it is in its picture. */
function counter(sees: (x: number, y: number, z: number, r: number) => boolean = () => true): {
  r: Renderer;
  solid: number[][];
  puffs: number[][];
} {
  const solid: number[][] = [];
  const puffs: number[][] = [];
  const list = (l: number[][]) => ({ add: (...one: number[]) => l.push(one) });
  const r = { cubes: list(solid), puffs: list(puffs), sees } as unknown as Renderer;
  return { r, solid, puffs };
}

const bit = { x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0, size: 2, life: 1, m: M.red };

test('a bit falls, comes to lie on the ground, and is gone after its time', () => {
  const { r, solid } = counter();
  const cubes = new Cubes();
  cubes.add({ ...bit, fall: 260 });
  for (let i = 0; i < 100; i++) cubes.step(1 / 120);
  cubes.draw(r);
  expect(cubes.count).toBe(1);
  // the middle of it, half its own height over the road
  expect(solid[0]![2]).toBeCloseTo(1, 0);
  for (let i = 0; i < 40; i++) cubes.step(1 / 120);
  expect(cubes.count).toBe(0);
});

test('a puff is one thing that swells, always of the same dice, and says how far on it is', () => {
  const { r, solid, puffs } = counter();
  const cubes = new Cubes();
  cubes.add({ ...bit, size: 12, puff: 0.3, from: 0.2 });
  for (let i = 0; i < 3; i++) {
    cubes.step(0.3);
    cubes.draw(r);
  }
  expect(solid).toHaveLength(0);
  expect(puffs).toHaveLength(3);
  const [a, b, c] = puffs as [number[], number[], number[]];
  const [WIDE, DICE, AGE, HEAT] = [3, 4, 5, 6] as const;
  expect(b[WIDE]).toBeGreaterThan(a[WIDE]!);
  expect(c[WIDE]).toBeGreaterThan(b[WIDE]!);
  expect(new Set(puffs.map((p) => p[DICE])).size).toBe(1);
  expect([a[AGE], b[AGE], c[AGE]].map((t) => t!.toFixed(1))).toEqual(['0.3', '0.6', '0.9']);
  // it never burnt
  expect(Math.max(...puffs.map((p) => p[HEAT]!))).toBeLessThan(0);
});

test('a puff that burns cools down, is soot when it was told to be, and then turns to smoke', () => {
  const { r, puffs } = counter();
  const cubes = new Cubes();
  cubes.add({ ...bit, life: 2, puff: 1, burnt: 0.2, cools: 0.5 });
  for (let i = 0; i < 19; i++) {
    cubes.step(0.1);
    cubes.draw(r);
  }
  const heat = puffs.map((p) => p[6]!);
  expect(heat[0]).toBeGreaterThan(0.2);
  for (let i = 1; i < heat.length; i++) expect(heat[i]).toBeGreaterThanOrEqual(heat[i - 1]!);
  expect(heat[3]).toBeLessThan(1);
  expect(heat[5]).toBeGreaterThan(1);
  expect(heat.at(-1)).toBe(2);
});

test('what is not in the picture is not handed over, but what may throw a shadow into it', () => {
  // the picture ends where x is 0
  const { r, solid, puffs } = counter((x, _y, _z, far) => x > -far);
  const cubes = new Cubes();
  for (const x of [5, -20, -300]) {
    cubes.add({ ...bit, x });
    cubes.add({ ...bit, x, size: 12, puff: 0.3 });
  }
  cubes.step(0.1);
  cubes.draw(r);
  expect(solid.map((c) => c[0])).toEqual([5, -20]);
  expect(puffs.map((c) => c[0])).toEqual([5, -20]);
});

test('a full house makes room for new ones', () => {
  const cubes = new Cubes(10);
  for (let i = 0; i < 25; i++) cubes.add(bit);
  expect(cubes.count).toBe(10);
});

test('what has to wait is neither there nor moves until it is its turn, and then has all its time', () => {
  const { r, solid } = counter();
  const cubes = new Cubes();
  cubes.add({ ...bit, vx: 10, wait: 0.5 });
  const there = Array.from({ length: 16 }, () => {
    solid.length = 0;
    cubes.step(0.1);
    cubes.draw(r);
    return solid[0]?.[0] ?? null;
  });
  expect(there.slice(0, 4)).toEqual([null, null, null, null]);
  // it starts from where it was put, a second later it is gone
  expect(there[5]).toBeLessThan(3);
  expect(there[13]).toBeGreaterThan(there[5]!);
  expect(there[15]).toBeNull();
});

test('what burns leaves a trail of smaller bits behind it, in the air it came through', () => {
  const { r, solid } = counter();
  const cubes = new Cubes();
  cubes.add({ ...bit, size: 3, life: 2, vx: 100, burnt: 0, trail: 2 });
  for (let i = 0; i < 60; i++) cubes.step(1 / 120);
  cubes.draw(r);
  const [first, ...rest] = solid as [number[], ...number[][]];
  expect(rest.length).toBeGreaterThan(10);
  expect(Math.max(...rest.map((c) => c[0]!))).toBeLessThanOrEqual(first[0]!);
  expect(Math.max(...rest.map((c) => c[3]!))).toBeLessThan(first[3]!);
  // it goes out, and so does all it left
  for (let i = 0; i < 400; i++) cubes.step(1 / 120);
  expect(cubes.count).toBe(0);
});
