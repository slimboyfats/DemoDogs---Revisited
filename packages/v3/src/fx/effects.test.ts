import { expect, test, vi } from 'vitest';
import { M } from '../engine/materials';
import { List } from '../engine/swarm';
import { burns } from './arsenal';
import type { Loose } from './cubes';
import { ALL, Effects } from './effects';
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
  for (let i = 0; i < 60; i++)
    burns(fx, [i * 12, 0, 20], 1, 0, 12, M.blue, [M.fireHot, M.fireGold, M.flame], 0.7);
  const line = all.filter((c) => c.m === M.blue);
  expect(line.length).toBeGreaterThan(60);
  expect(all.some((c) => c.puff)).toBe(false);
  for (const c of all) expect(c.life).toBeLessThan(0.7);
});

test('what a magnet pulls is long as it flies, but nothing right before the eye is', () => {
  const all = {
    vx: new Float32Array(240).fill(400),
    vy: new Float32Array(240),
    vz: new Float32Array(240),
    own: Uint8Array.from({ length: 240 }, (_, i) => i),
  };
  const longs = (far: number): number => {
    const to = new List().empties(240);
    let n = 0;
    for (let i = 0; i < 240; i++) {
      to.n++;
      pulled(to, all, i, far);
      if (to.floats[i * 8 + 6]) n++;
    }
    return n;
  };
  expect(longs(400)).toBe(240);
  expect(longs(100)).toBe(0);
});

test('what is only for show steps back in a round: the less it matters there, the less of it and the sooner gone', () => {
  const { fx, all } = thrown();
  const show = (): { n: number; long: number } => {
    all.length = 0;
    for (let i = 0; i < 60; i++) {
      fx.skid(0, 0, 0, 100, 0);
      fx.chip(0, 0, 10, M.red);
    }
    fx.open(0, 0, 20, [M.coal, M.white], 0, 0);
    fx.confetti(0, 0, 20, 60);
    return { n: all.length, long: Math.max(...all.map((c) => c.life)) };
  };
  const race = show();
  fx.matters = () => 1;
  const mine = show();
  fx.matters = () => 0.4;
  const theirs = show();
  expect(mine.n).toBeLessThan(race.n * 0.65);
  expect(theirs.n).toBeLessThan(mine.n * 0.65);
  expect(mine.long).toBeLessThan(race.long * 0.7);
  // the show after a round is as big as ever
  fx.matters = () => ALL;
  expect(show().n).toBe(race.n);
});

test('whoever puts smoke up, there is as much less of it; fire is there whatever it is of', () => {
  const fx = new Effects(() => 0);
  const goes = (more: Partial<Loose>): number => {
    fx.clear();
    const puff = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 20, life: 1, m: M.smoke, puff: 1 };
    for (let i = 0; i < 200; i++) fx.cubes.add({ ...puff, ...more });
    return fx.cubes.count;
  };
  expect(goes({})).toBe(200);
  fx.matters = () => 0.4;
  expect(goes({})).toBeLessThan(80);
  expect(goes({ m: M.fire })).toBe(200);
  expect(goes({ burnt: 0.1 })).toBe(200);
});

test('a blast in an arena is white and gold and soon gone, and smaller where it is nobody’s business here', () => {
  const { fx, all } = thrown();
  const goes = (much: number): number => {
    fx.clear();
    all.length = 0;
    fx.matters = () => much;
    fx.blast(0, 0, 0, 28, M.grass);
    for (const c of all) {
      expect([M.char, M.ember, M.smoke].includes(c.m) && (c.burnt ?? 1) > 0.5).toBe(false);
      expect(c.life).toBeLessThan(1);
    }
    return all.reduce((sum, c) => sum + c.size, 0);
  };
  const mine = goes(1);
  expect(goes(0.4)).toBeLessThan(mine * 0.7);
});
