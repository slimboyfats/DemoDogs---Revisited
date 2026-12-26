import { expect, test, vi } from 'vitest';
import { M } from '../engine/materials';
import { List } from '../engine/swarm';
import { burns } from './arsenal';
import type { Loose } from './cubes';
import { Effects } from './effects';
import { pulled } from './pulls';

/** Some effects, and what they throw into the air. */
function thrown(): { fx: Effects; all: Loose[] } {
  const fx = new Effects(() => 0);
  const all: Loose[] = [];
  vi.spyOn(fx.cubes, 'add').mockImplementation((c) => void all.push(c as Loose));
  return { fx, all };
}

test('of many blasts at once the later ones are less, and one by itself is all of it again', () => {
  const { fx, all } = thrown();
  const cubes = [0, 0, 0].map(() => {
    all.length = 0;
    fx.blast(0, 0, 0, 28, M.grass);
    return all.length;
  });
  expect(cubes[1]).toBeLessThan(cubes[0]! * 0.75);
  expect(cubes[2]).toBeLessThan(cubes[1]!);
  for (let i = 0; i < 240; i++) fx.step(1 / 60);
  all.length = 0;
  fx.blast(0, 0, 0, 28, M.grass);
  expect(all.length).toBeGreaterThan(cubes[0]! * 0.9);
});

test('a house that breaks throws lumps of what it was made of, and only a little dust', () => {
  const { fx, all } = thrown();
  const made = [M.red, M.white];
  let n = 0;
  fx.cloud(0, 0, 10, () => made[n++ % 2]!, 30, 16);
  const lumps = all.filter((c) => made.includes(c.m) && !c.puff);
  expect(lumps).toHaveLength(12);
  expect(new Set(lumps.map((c) => c.m)).size).toBe(2);
  for (const c of all) if (c.puff) expect(c.life).toBeLessThanOrEqual(1);
});

test('a missile leaves a line in the colour of whoever let it go, and shuts nobody out with smoke', () => {
  const { fx, all } = thrown();
  for (let i = 0; i < 60; i++) burns(fx, [i * 12, 0, 20], 1, 0, 12, M.blue, 0.7);
  const line = all.filter((c) => c.m === M.blue);
  expect(line.length).toBeGreaterThan(60);
  expect(all.some((c) => c.puff)).toBe(false);
  for (const c of all) expect(c.life).toBeLessThan(0.7);
});

test('one in six of what a magnet pulls says whose it is, but nothing right before the eye does', () => {
  const all = {
    vx: new Float32Array(240).fill(400),
    vy: new Float32Array(240),
    vz: new Float32Array(240),
    own: Uint8Array.from({ length: 240 }, (_, i) => i),
  };
  const lines = (far: number): number => {
    const to = new List().empties(480);
    for (let i = 0; i < 240; i++) {
      to.n++;
      pulled(to, all, i, M.orange, far);
    }
    return to.n - 240;
  };
  expect(lines(400)).toBe(40);
  expect(lines(100)).toBe(0);
});
