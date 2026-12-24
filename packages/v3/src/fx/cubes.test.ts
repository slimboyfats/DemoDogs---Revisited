import { expect, test } from 'vitest';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { Cubes } from './cubes';

/** A renderer that only takes down what it is handed; `sees`: what of it is in its picture. */
function counter(sees: (x: number, y: number, z: number, r: number) => boolean = () => true): {
  r: Renderer;
  solid: number[][];
  soft: number[][];
} {
  const solid: number[][] = [];
  const soft: number[][] = [];
  const list = (l: number[][]) => ({ add: (...one: number[]) => l.push(one) });
  const r = { cubes: list(solid), softs: list(soft), sees } as unknown as Renderer;
  return { r, solid, soft };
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

test('smoke is a heap of see-through cubes that drift apart and thin out', () => {
  const { r, solid, soft } = counter();
  const cubes = new Cubes();
  cubes.add({ ...bit, size: 12, soft: 0.3, from: 0.2 });
  const heaps = [0, 1, 2].map(() => {
    soft.length = 0;
    cubes.step(0.3);
    cubes.draw(r);
    return {
      n: soft.length,
      wide: Math.max(...soft.map(([x, y]) => Math.hypot(x!, y!))),
      thick: soft[0]![7]!,
    };
  });
  expect(solid).toHaveLength(0);
  const [a, b, c] = heaps as [(typeof heaps)[0], (typeof heaps)[0], (typeof heaps)[0]];
  expect(a.n).toBeGreaterThan(3);
  expect(b.wide).toBeGreaterThan(a.wide);
  expect(c.wide).toBeGreaterThan(b.wide);
  expect(b.thick).toBeLessThan(a.thick);
  expect(c.thick).toBeLessThan(b.thick);
});

test('what is not in the picture is not handed over, but what may throw a shadow into it', () => {
  // the picture ends where x is 0
  const { r, solid, soft } = counter((x, _y, _z, far) => x > -far);
  const cubes = new Cubes();
  for (const x of [5, -20, -300]) {
    cubes.add({ ...bit, x });
    cubes.add({ ...bit, x, size: 12, soft: 0.3 });
  }
  cubes.step(0.1);
  cubes.draw(r);
  expect(solid.map((c) => c[0])).toEqual([5, -20]);
  expect(soft.length).toBeGreaterThan(3);
  for (const [x] of soft) expect(x).toBeGreaterThan(-10);
});

test('a full house makes room for new ones', () => {
  const cubes = new Cubes(10);
  for (let i = 0; i < 25; i++) cubes.add(bit);
  expect(cubes.count).toBe(10);
});
