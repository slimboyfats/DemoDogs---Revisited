import { expect, test } from 'vitest';
import { identity } from '../engine/math';
import type { Swarm } from '../engine/swarm';
import { GIVES, glows, Heap, SNAPPED, SNAPS, type Piled } from './heap';
import type { Vehicle } from './vehicle';

const DT = 1 / 60;
const car = (is: Partial<Vehicle> = {}): Vehicle =>
  ({
    ...{ x: 0, y: 0, z: 0, a: 0, vz: 0, ahead: 0, spin: 0, pitch: 0, dips: 0, flying: false },
    spec: { hull: { low: 6, high: 14 } },
    frames: () => identity(),
    ...is,
  }) as unknown as Vehicle;

/** Where it puts a tower of three cubes, one over the other and a little to the side. */
function tower(heap: Heap, more: Partial<Piled> = {}): number[][] {
  const got: number[][] = [];
  const cubes = { put: (...a: number[]) => got.push(a) } as unknown as Swarm;
  const at = [10, 5, 10, 10, 5, 40, 10, 5, 70];
  heap.puts(
    cubes,
    { n: 3, at, m: [1, 1, 1], own: [32, 32, 32], top: 72, ...more },
    identity(),
    0,
    0,
    10,
  );
  return got;
}

test('what is piled up lies where its seats are as long as nothing happens to it', () => {
  const heap = new Heap();
  for (let i = 0; i < 60; i++) heap.step(car(), DT);
  expect(tower(heap).map((c) => c.slice(0, 3))).toEqual([
    [10, 5, 10],
    [10, 5, 40],
    [10, 5, 70],
  ]);
});

test('it comes apart in the air, is pressed together as one comes down, and comes to rest', () => {
  const heap = new Heap();
  const high = (): number => tower(heap)[2]![2]!;
  for (let i = 0; i < 60; i++) heap.step(car({ flying: true }), DT);
  expect(high()).toBeGreaterThan(73);
  // it falls, and then stands
  for (let i = 0; i <= 40; i++) heap.step(car({ flying: true, vz: -5 * i }), DT);
  let least = Infinity;
  for (let i = 0; i < 30; i++) {
    heap.step(car(), DT);
    least = Math.min(least, high());
  }
  expect(least).toBeLessThan(66);
  expect(least).toBeGreaterThan(70 - 60 * GIVES.tall.least - 0.01);
  for (let i = 0; i < 120; i++) heap.step(car(), DT);
  expect(high()).toBeCloseTo(70, 0);
});

test('in a bend it goes with the vehicle: it leans out a little, does not turn after it, and does not rock', () => {
  const heap = new Heap();
  const top = (): number[] => tower(heap)[2]!;
  const bend = car({ ahead: 400, spin: 3 });
  heap.step(car({ ahead: 400 }), DT);
  for (let i = 0; i < 60; i++) heap.step(bend, DT);
  // as far out as it gets: less than a cube is wide for each of the first dozen it is high
  const [x, y] = top() as [number, number];
  expect(x).toBeCloseTo(10, 1);
  expect(5 - y).toBeGreaterThan(1);
  expect(5 - y).toBeLessThan(4);
  // and as the bend is over it stands up, and goes no further than that
  const after = Array.from({ length: 60 }, () => {
    heap.step(car({ ahead: 400 }), DT);
    return top()[1]!;
  });
  expect(after[18]).toBeCloseTo(5, 0);
  expect(Math.max(...after)).toBeLessThan(5.15);
});

test('whoever is struck is white once, leans away from it, and has all of it back', () => {
  const heap = new Heap();
  const v = car();
  heap.struck(v, -30, 0, 1);
  expect(heap.flash).toBe(1);
  let far = 0;
  for (let i = 0; i < 12; i++) {
    heap.step(v, DT);
    far = Math.max(far, tower(heap)[2]![0]!);
  }
  expect(far).toBeGreaterThan(15);
  expect(heap.flash).toBe(0);
  // one blow upon another does not make it blink
  heap.struck(v, -30, 0, 1);
  expect(heap.flash).toBe(0);
  for (let i = 0; i < 120; i++) heap.step(v, DT);
  expect(tower(heap)[2]![0]).toBeCloseTo(10, 0);
  heap.struck(v, -30, 0, 1);
  expect(heap.flash).toBe(1);
});

test('whoever nothing can be done to yet lights up and dims, and is never quite without it', () => {
  const lit = Array.from({ length: 220 }, (_, i) => glows((220 - i) / 100));
  expect(Math.min(...lit.slice(0, 180))).toBeGreaterThan(0.1);
  expect(Math.max(...lit)).toBeGreaterThan(0.5);
  // each time it is brightest: twice or three times a second
  const tops = lit.filter((k, i) => k > (lit[i - 1] ?? 1) && k > (lit[i + 1] ?? 1));
  expect(tops.length).toBeGreaterThan(3);
  expect(tops.length).toBeLessThan(7);
  expect([glows(0), glows(-1)]).toEqual([0, 0]);
});

test('one that comes flies faster and faster, and is bigger for a moment once it is there', () => {
  const heap = new Heap();
  const was = [0, 0, 0, 0, 0, 0, 60, 0, 0];
  const at = (t: number): number[] => tower(heap, { was, age: [9, 9, t] })[2]!;
  const x = [0, 0.25, 0.5, 0.75, 1].map((k) => at(SNAPS.takes * k * 0.999)[0]!);
  for (let i = 1; i < 4; i++) expect(x[i]! - x[i + 1]!).toBeGreaterThan(x[i - 1]! - x[i]!);
  expect(x[4]).toBeCloseTo(10, 0);
  expect(at(SNAPS.takes + 0.001)[3]! / at(SNAPPED)[3]!).toBeCloseTo(1 + SNAPS.size, 1);
});

test('what nobody can see is left out, but not while it is apart', () => {
  const heap = new Heap();
  const hides = [2, 9, 9];
  expect(tower(heap, { hides })).toHaveLength(2);
  heap.struck(car(), -30, 0, 1);
  for (let i = 0; i < 4; i++) heap.step(car(), DT);
  expect(tower(heap, { hides })).toHaveLength(3);
});

test('for a picture between two of its steps it is as much further on as time has gone since', () => {
  const heap = new Heap();
  const x = (): number => tower(heap)[2]![0]!;
  heap.struck(car(), -30, 0, 1);
  heap.step(car(), DT);
  const was = x();
  heap.on = DT / 2;
  const half = x();
  heap.on = 0;
  heap.step(car(), DT);
  expect((half - was) / (x() - was)).toBeGreaterThan(0.35);
  expect((half - was) / (x() - was)).toBeLessThan(0.65);
});
