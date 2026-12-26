import { expect, test } from 'vitest';
import { FLOWN } from '../engine/flights';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { Swarm } from '../engine/swarm';
import { Cubes } from './cubes';

/** A renderer that only takes down what it is handed; `sees`: what of it is in its picture. */
function counter(sees: (x: number, y: number, z: number, r: number) => boolean = () => true): {
  r: Renderer;
  puffs: number[][];
} {
  const puffs: number[][] = [];
  const list = { add: (...one: number[]) => puffs.push(one) };
  const r = { flights: { of: null }, puffs: list, sees } as unknown as Renderer;
  return { r, puffs };
}

const bit = { x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0, size: 2, life: 1, m: M.red };
const goes = (cubes: Cubes, secs: number, dt = 1 / 120): void => {
  for (let i = 0; i < Math.round(secs / dt); i++) cubes.step(dt);
};

test('a bit falls, comes to lie on the ground, and is gone after its time', () => {
  const cubes = new Cubes();
  cubes.add({ ...bit, fall: 260 });
  goes(cubes, 0.8);
  expect(cubes.count).toBe(1);
  // the middle of it, half its own height over the road
  expect(cubes.bits.where(0)[2]).toBeCloseTo(1, 0);
  goes(cubes, 0.35);
  expect(cubes.count).toBe(0);
});

test('a bit flies as it would if somebody saw to it step by step, and comes to lie on a rise', () => {
  const floor = (x: number): number => Math.max(0, Math.min(6, x * 0.1));
  for (const drag of [0, 1.7]) {
    const cubes = new Cubes(10, floor);
    cubes.add({ ...bit, vx: 90, vz: 120, life: 4, fall: 300, drag });
    let [x, z, vx, vz] = [0, 10, 90, 120];
    let [hops, lowest] = [0, Infinity];
    const dt = 1 / 2000;
    for (let i = 0; i < 700; i++) {
      vx *= 1 - drag * dt;
      vz = vz * (1 - drag * dt) - 300 * dt;
      x += vx * dt;
      z += vz * dt;
      cubes.step(dt);
      if (z > floor(x) + 1.5 && !hops) {
        const [a, , b] = cubes.bits.where(0);
        expect(Math.abs(a - x)).toBeLessThan(0.5);
        expect(Math.abs(b - z)).toBeLessThan(0.5);
      } else hops++;
    }
    for (let i = 0; i < 300; i++) {
      cubes.step(1 / 120);
      const [a, , b] = cubes.bits.where(0);
      lowest = Math.min(lowest, b - floor(a));
    }
    // it is never under the ground for longer than one looks at it
    expect(lowest).toBeGreaterThan(0.5);
    const [a, , b, ...v] = cubes.bits.where(0);
    expect(a).toBeGreaterThan(40);
    expect(b).toBeCloseTo(floor(a) + 1, 1);
    expect(v.every((n) => Math.abs(n) < 1e-6)).toBe(true);
  }
});

test('what lies there falls on once the ground under it is gone and a blast shakes it', () => {
  let level = 5;
  const cubes = new Cubes(10, () => level);
  cubes.add({ ...bit, life: 9, fall: 300 });
  goes(cubes, 1);
  expect(cubes.bits.where(0)[2]).toBeCloseTo(6, 1);
  cubes.push(3, 0, 5, 40, 210);
  level = -20;
  expect(cubes.bits.where(0)[5]).toBeGreaterThan(10);
  goes(cubes, 2);
  expect(cubes.bits.where(0)[0]).toBeLessThan(-1);
  expect(cubes.bits.where(0)[2]).toBeCloseTo(-19, 1);
});

test('thousands come and go and none is forgotten or there too long', () => {
  const cubes = new Cubes(500);
  let n = 0;
  for (let i = 0; i < 2000; i++) {
    for (let k = 0; k < 7; k++, n++)
      cubes.add({ ...bit, vz: cubes.roll() * 200, vx: n, life: 0.1 + cubes.roll(), fall: 300 });
    if (i % 90 === 0) cubes.push(0, 0, 0, 300, 200);
    cubes.step(1 / 60);
    expect(cubes.count).toBeLessThanOrEqual(500);
    for (let k = 0; k < cubes.count; k++)
      expect(cubes.bits.until(k)).toBeGreaterThan(cubes.bits.now - 0.04);
  }
  goes(cubes, 1.2);
  expect(cubes.count).toBe(0);
});

test('the squares of the ground a bit throws its shadow on are known all the way it goes', () => {
  const cubes = new Cubes();
  cubes.add({ ...bit, vx: 200, vz: 100, life: 3, fall: 300 });
  const slope = [0.5, 0.2] as const;
  for (let i = 0; i < 60; i++) {
    cubes.bits.shades(slope);
    const [x, y, z] = cubes.bits.where(0);
    expect(cubes.bits.dusky(x - z * slope[0], y - z * slope[1])).toBe(true);
    cubes.step(1 / 60);
  }
  expect(cubes.bits.dusky(-300, 0)).toBe(false);
  goes(cubes, 3);
  expect(cubes.bits.dusky(0, 0)).toBe(false);
});

test('a puff is one thing that swells, always of the same dice, and says how far on it is', () => {
  const { r, puffs } = counter();
  const cubes = new Cubes();
  cubes.add({ ...bit, size: 12, puff: 0.3, from: 0.2 });
  for (let i = 0; i < 3; i++) {
    cubes.step(0.3);
    cubes.draw(r);
  }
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

test('what burns in an arena is white and gold until it is gone: no orange, no red and no soot', () => {
  const { r, puffs } = counter();
  const cubes = new Cubes();
  cubes.gilt = true;
  for (const burnt of [0, 0.2, 0.4]) {
    cubes.add({ ...bit, life: 0.5, puff: 1, burnt, cools: 0.3 });
    cubes.add({ ...bit, m: M.fire, burnt });
  }
  for (const m of [M.flame, M.ember]) cubes.add({ ...bit, m });
  // what would be soot in no time is smoke at once
  cubes.add({ ...bit, life: 0.5, puff: 1, burnt: 0.5, cools: 0.1 });
  for (let i = 0; i < 4; i++) {
    cubes.step(0.1);
    cubes.draw(r);
  }
  const heat = puffs.map((p) => p[6]!);
  // red is half of the way
  expect(Math.max(...heat)).toBeLessThan(0.42);
  expect(heat.filter((h) => h < 0)).toHaveLength(4);
  const { bits } = cubes;
  const paint = new Uint32Array(bits.floats.buffer);
  const gold = [M.fireHot, M.fireGold].flatMap((m) =>
    [0, 1, 2, 3].map((t) => Swarm.paint(m, t) & 0xffffff),
  );
  expect(bits.n).toBe(5);
  for (let o = 0; o < bits.n * FLOWN.SIZE; o += FLOWN.SIZE) {
    expect(bits.floats[o + FLOWN.BURNT]).toBeLessThan(0);
    expect(gold).toContain(paint[o + FLOWN.PAINT]! & 0xffffff);
  }
});

test('what is not in the picture is not handed over, but what may throw a shadow into it', () => {
  // the picture ends where x is 0
  const { r, puffs } = counter((x, _y, _z, far) => x > -far);
  const cubes = new Cubes();
  for (const x of [5, -20, -300]) cubes.add({ ...bit, x, size: 12, puff: 0.3 });
  cubes.step(0.1);
  cubes.draw(r);
  expect(puffs.map((c) => c[0])).toEqual([5, -20]);
});

test('a full house makes room for new ones', () => {
  const cubes = new Cubes(10, () => 0, 6);
  for (let i = 0; i < 25; i++) for (const puff of [0, 1]) cubes.add({ ...bit, puff });
  expect(cubes.count).toBe(16);
});

test('what has to wait is neither there nor moves until it is its turn, and then has all its time', () => {
  const cubes = new Cubes();
  cubes.add({ ...bit, vx: 10, wait: 0.5 });
  goes(cubes, 0.4);
  expect(cubes.bits.where(0)[0]).toBe(0);
  goes(cubes, 0.3);
  expect(cubes.bits.where(0)[0]).toBeCloseTo(2, 0);
  goes(cubes, 0.75);
  expect(cubes.count).toBe(1);
  goes(cubes, 0.1);
  expect(cubes.count).toBe(0);
});

test('what burns leaves a trail of smaller bits behind it, in the air it came through', () => {
  const cubes = new Cubes();
  const { bits } = cubes;
  const [N, BORN, WIDE] = [FLOWN.SIZE, FLOWN.BORN, FLOWN.WIDE];
  cubes.add({ ...bit, size: 3, life: 2, vx: 100, burnt: 0, trail: 2 });
  goes(cubes, 0.5);
  const there = Array.from({ length: bits.n - 1 }, (_, i) => i + 1).filter(
    (i) => bits.floats[i * N + BORN]! <= bits.now,
  );
  expect(there.length).toBeGreaterThan(10);
  for (const i of there) {
    expect(bits.where(i)[0]).toBeLessThanOrEqual(bits.where(0)[0] + 0.5);
    expect(bits.floats[i * N + WIDE]!).toBeLessThan(3);
  }
  // it goes out, and so does all it left
  goes(cubes, 3);
  expect(cubes.count).toBe(0);
});
