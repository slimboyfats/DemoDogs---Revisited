import { expect, test } from 'vitest';
import type { Handle, Renderer } from '../engine/renderer';
import { Volume } from '../engine/volume';
import type { Area } from '../engine/area';
import { Solid, type Model } from './solid';
import type { Worn } from './worn';

/** A block of a house, 40 by 30 and 50 high, a quarter turned round, with its corner at 100, 200. */
function house(): Solid {
  const vol = new Volume(40, 30, 50);
  vol.cells.fill(5);
  const h = { middle: [20, 15, 25], reach: 40 } as unknown as Handle;
  const model = { vol, h, rough: null, count: vol.cells.length, scale: 1 } as unknown as Model;
  const m = Float32Array.of(0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 130, 200, 12, 1);
  return new Solid(model, m);
}

/** What is to be done anew once it looks as it does now. */
function redone(s: Solid, worn?: Worn): { floor: Area; top: number } {
  let told = { floor: { x0: 0, y0: 0, x1: 0, y1: 0 }, top: 0 };
  const kept = {
    spoil: (floor: Area, top: number): void => {
      told = { floor, top };
    },
  };
  s.spoil({ kept } as unknown as Renderer, worn);
  return told;
}

test('a thing that lost a few blocks has only what is about those done anew', () => {
  const s = house();
  const all = redone(s);
  expect(all).toEqual({ floor: { x0: 100, y0: 200, x1: 130, y1: 240 }, top: 62 });

  const gone: [number, number, number][] = [];
  expect(s.bite(104, 210, 20, 6, (x, y, z) => gone.push([x, y, z]))).toBeGreaterThan(50);
  const worn = s.worn.taken();
  const { floor, top } = redone(s, worn);
  for (const [x, y, z] of gone) {
    expect(x > floor.x0 && x < floor.x1 && y > floor.y0 && y < floor.y1).toBe(true);
    expect(z).toBeLessThan(top);
  }
  expect((floor.x1 - floor.x0) * (floor.y1 - floor.y0)).toBeLessThan(sq(18));
  expect(top).toBeLessThan(30);
  // it is told once, and then it is the next one's turn
  expect(s.worn.none).toBe(true);
  expect(redone(s, s.worn.taken())).toEqual(all);
});

test('blocks that only become others count, and those that were hit one after another all do', () => {
  const s = house();
  s.alter(110, 205, 15, 3, (_x, _y, _z, m) => (m === 5 ? 6 : m));
  expect(s.worn.none).toBe(false);
  s.bite(125, 235, 55, 3);
  const { floor, top } = redone(s, s.worn.taken());
  expect(floor.x0).toBeLessThan(109);
  expect(floor.y0).toBeLessThan(204);
  expect(floor.x1).toBeGreaterThan(125);
  expect(floor.y1).toBeGreaterThan(235);
  expect(top).toBeGreaterThan(55);
});

const sq = (v: number): number => v * v;
