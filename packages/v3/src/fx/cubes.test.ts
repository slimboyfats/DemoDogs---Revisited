import { expect, test } from 'vitest';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { Cubes } from './cubes';

/** A renderer that only counts what it is handed. */
function counter(): { r: Renderer; solid: number[][]; soft: number[] } {
  const solid: number[][] = [];
  const soft: number[] = [];
  const r = {
    upload: () => ({}),
    draw: (_: unknown, m: Float32Array) => solid.push([...m]),
    soft: (_: unknown, size: number) => soft.push(size),
  };
  return { r: r as unknown as Renderer, solid, soft };
}

const bit = { x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0, size: 2, life: 1, m: M.red };

test('a bit falls, comes to lie on the ground, and is gone after its time', () => {
  const { r, solid } = counter();
  const cubes = new Cubes(r);
  cubes.add({ ...bit, fall: 260 });
  for (let i = 0; i < 100; i++) cubes.step(1 / 120);
  cubes.draw(r);
  expect(cubes.count).toBe(1);
  // the middle of it, half its own height over the road
  const m = solid[0]!;
  expect(m[14]! + (m[2]! + m[6]! + m[10]!) / 2).toBeCloseTo(1, 0);
  for (let i = 0; i < 40; i++) cubes.step(1 / 120);
  expect(cubes.count).toBe(0);
});

test('smoke goes to the see-through cubes and swells', () => {
  const { r, solid, soft } = counter();
  const cubes = new Cubes(r);
  cubes.add({ ...bit, soft: 0.3, from: 0.2 });
  for (let i = 0; i < 3; i++) {
    cubes.step(0.2);
    cubes.draw(r);
  }
  expect(solid).toHaveLength(0);
  expect(soft[1]).toBeGreaterThan(soft[0]!);
  expect(soft[2]).toBeGreaterThan(soft[1]!);
});

test('a full house makes room for new ones', () => {
  const cubes = new Cubes(counter().r, 10);
  for (let i = 0; i < 25; i++) cubes.add(bit);
  expect(cubes.count).toBe(10);
});
