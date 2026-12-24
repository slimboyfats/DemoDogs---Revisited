import { expect, test } from 'vitest';
import type { Handle, Renderer } from '../engine/renderer';
import type { Mat4 } from '../engine/math';
import { Flocks, type Roost } from './flocks';

/** Flocks over level ground, and where each of them was drawn last. */
function watch(...roosts: Roost[]): { flocks: Flocks; at: (t: number) => number[][] } {
  let seen: number[][] = [];
  const draw = (_: Handle, m: Mat4): void => void seen.push([m[12]!, m[13]!, m[14]!]);
  const flocks = new Flocks({ draw } as unknown as Renderer, () => 0);
  flocks.settle(roosts, () => ({ middle: [0, 0, 0] }) as unknown as Handle);
  const area = { x0: -500, y0: -500, x1: 500, y1: 500 };
  return {
    flocks,
    at(t) {
      seen = [];
      flocks.draw(t, area, () => undefined);
      return seen;
    },
  };
}
const DOVES: Roost = { kind: 'dove', x: 0, y: 0, r: 30, n: 9 };
/** As frames go by, from one moment to another. */
const pass = (at: (t: number) => number[][], from: number, to: number): number[][] => {
  for (let t = from; t < to; t += 1 / 30) at(t);
  return at(to);
};

test('they peck about on the ground till something comes near, then all of them are up', () => {
  const { flocks, at } = watch(DOVES);
  const before = pass(at, 0, 1);
  expect(before).toHaveLength(9);
  for (const [x, y, z] of before) {
    expect(Math.hypot(x!, y!)).toBeLessThan(31);
    expect(z).toBe(0);
  }
  // too far off to matter
  expect(flocks.startle(300, 0, 60, 1)).toBeNull();
  expect(pass(at, 1, 2).every((p) => p[2] === 0)).toBe(true);
  expect(flocks.startle(-50, 0, 60, 2)).toMatchObject({ x: 0, y: 0 });
  // it is only told once that they are off
  expect(flocks.startle(-50, 0, 60, 2.5)).toBeNull();
  const up = pass(at, 2, 4);
  expect(Math.min(...up.map((p) => p[2]!))).toBeGreaterThan(70);
});

test('they come down again to where they were', () => {
  const { flocks, at } = watch(DOVES);
  const before = pass(at, 0, 1);
  flocks.startle(40, 10, 30, 1);
  expect(pass(at, 1, 24)).toEqual(before);
});

test('ducks swim about, one behind the other, and small ones do not fly', () => {
  const { flocks, at } = watch({ kind: 'duck', x: 0, y: 0, r: 40, n: 6, does: 'swims' });
  const [a, b] = [pass(at, 0, 1), pass(at, 1, 3)];
  expect(a).not.toEqual(b);
  for (const p of b) expect(p[2]).toBeLessThan(0);
  flocks.startle(0, 60, 40, 3);
  const [duck, hen, ...chicks] = pass(at, 3, 5.5);
  expect(duck![2]).toBeGreaterThan(60);
  expect(hen![2]).toBeGreaterThan(60);
  for (const c of chicks) expect(c[2]).toBeLessThan(0);
});

test('vultures are up there all the time', () => {
  const { flocks, at } = watch({ kind: 'vulture', x: 0, y: 0, r: 100, n: 3, does: 'soars' });
  for (const p of pass(at, 0, 2)) expect(p[2]).toBeGreaterThan(120);
  expect(flocks.startle(0, 0, 100, 2)).toBeNull();
});
