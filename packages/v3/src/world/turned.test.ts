import { expect, test } from 'vitest';
import { ragged } from '../engine/breaking';
import type { Handle } from '../engine/renderer';
import { Volume } from '../engine/volume';
import { Solid, type Model } from './solid';
import { Turned } from './turned';

/** A number up to 1, another for each `n`. */
const some = (n: number): number => ragged(n, 7 * n + 3, 11);

/** A house with nothing in it: walls 2 thick, a roof, some windows; 60 by 44 and 36 high. */
function house(m: Float32Array, scale: number): Solid {
  const vol = new Volume(60, 44, 36);
  for (let z = 0; z < 36; z++)
    for (let y = 0; y < 44; y++)
      for (let x = 0; x < 60; x++) {
        const wall = x < 2 || y < 2 || x > 57 || y > 41 || z > 33;
        if (wall) vol.cells[vol.index(x, y, z)] = x % 9 > 5 && z % 12 > 5 ? 7 : 5;
      }
  const h = { middle: [30, 22, 18], reach: 42 * scale } as unknown as Handle;
  const count = vol.cells.reduce((n, c) => n + (c ? 1 : 0), 0);
  return new Solid({ vol, h, rough: null, count, scale } as unknown as Model, m);
}

/** Stood at 300, 400, turned by `a` and leaning over by `b`, its blocks `scale` big. */
function stood(a: number, b: number, scale: number): Float32Array {
  const [c, s, u, v] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  const x = [c * u, s * u, v];
  const y = [-s, c, 0];
  const z = [-c * v, -s * v, u];
  const m = [...x, 0, ...y, 0, ...z, 0].map((n) => n * scale);
  return Float32Array.of(...m, 300, 400, 5, 1);
}

test('a hull takes the same blocks, one after the other, whether all in the ball are asked or few', () => {
  let asked = 0;
  let few = 0;
  let went = 0;
  for (let n = 0; n < 120; n++) {
    const scale = 1 + (n % 3);
    // as things stand as a rule, and any other way
    const a = n % 2 ? (Math.PI / 2) * (n % 4) : some(n) * 7;
    const m = stood(a, n % 5 ? 0 : some(n + 500) - 0.5, scale);
    const [whole, one] = [house(m, scale), house(m, scale)];
    // where one of its blocks is: that is where somebody drives in
    let i = Math.floor(some(n + 900) * whole.vol.cells.length);
    while (!whole.vol.cells[i]) i = (i + 1) % whole.vol.cells.length;
    const [x, y, z] = whole.place(i);
    const [way, long, wide, low, top] = [some(n + 77) * 6.3, 24, 13, z - 7, z + 8];
    const [c, d] = [Math.cos(way), Math.sin(way)];
    const goes = (px: number, py: number, pz: number): boolean => {
      const [e, f] = [(px - x) * c + (py - y) * d, (px - x) * d - (py - y) * c];
      return Math.abs(e) <= long && Math.abs(f) <= wide && pz >= low && pz <= top;
    };
    const r = Math.hypot(long, wide, 9);
    const all: number[] = [];
    const some_: number[] = [];
    const tells =
      (l: number[]) =>
      (...at: [number, number, number, number]): void => {
        l.push(...at);
      };
    whole.carve(x, y, z, r, (...at) => (asked++, goes(at[0], at[1], at[2])), tells(all));
    one.carve(x, y, z, r, (...at) => (few++, goes(at[0], at[1], at[2])), tells(some_), {
      box: new Turned().at(x, y, way, long, wide, low, top),
    });
    expect(some_).toEqual(all);
    expect(one.left).toBe(whole.left);
    expect(one.vol.cells).toEqual(whole.vol.cells);
    went += all.length / 4;
  }
  expect(went).toBeGreaterThan(20000);
  // of three that were asked about one went, and now nearly all do
  expect(few).toBeLessThan(asked * 0.45);
  expect(few).toBeLessThan(went * 1.25);
});

test('who only wants windows is told of nothing else', () => {
  const s = house(stood(0.4, 0, 1), 1);
  const of = new Uint8Array(256);
  of[7] = 1;
  const panes = s.vol.cells.reduce((n, c) => n + (c === 7 ? 1 : 0), 0);
  let asked = 0;
  const goes = (_x: number, _y: number, _z: number, m: number): boolean => (asked++, m === 7);
  expect(s.carve(s.x, s.y, s.z, 99, goes, undefined, { of })).toBe(panes);
  expect(asked).toBe(panes);
  expect(s.vol.cells.includes(7)).toBe(false);
});
