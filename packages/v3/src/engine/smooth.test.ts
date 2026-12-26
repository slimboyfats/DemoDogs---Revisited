import { describe, expect, it } from 'vitest';
import { M } from './materials';
import { DIRS, meshVolume, wayOf, type Mesh } from './mesher';
import { empties, smoothed, STEPS } from './smooth';
import { Volume } from './volume';

/** What is said of a face: where its middle is, which way it looks, which way the whole of the thing goes
 * there and how much of the sky it sees, 0 to 15. */
interface Told {
  readonly at: readonly [number, number, number];
  readonly looks: readonly [number, number, number];
  readonly goes: readonly [number, number, number];
  readonly sky: number;
}

/** The same the shader makes of it (polish.ts). */
function told({ quads, faces }: Mesh): Told[] {
  const all: Told[] = [];
  for (let q = 0; q < quads.length; q += 4) {
    const [corner, shape, first] = [quads[q]!, quads[q + 1]!, quads[q + 2]!];
    const { axis, sign, u, v } = DIRS[wayOf(shape)]!;
    const [w, h] = [shape & 1023, (shape >> 10) & 1023];
    for (let i = 0; i < w * h; i++) {
      const o = (first + i) * 4;
      const [a, b] = [faces[o + 1]!, faces[o + 2]!];
      const x = ((a & 15) | ((b & 3) << 4)) / (STEPS / 2) - 1;
      const y = ((a >> 4) | ((b & 12) << 2)) / (STEPS / 2) - 1;
      const at = [corner & 1023, (corner >> 10) & 1023, (corner >> 20) & 1023];
      at[u]! += (i % w) + 0.5;
      at[v]! += Math.floor(i / w) + 0.5;
      at[axis]! += sign > 0 ? 1 : 0;
      const [looks, goes] = [
        [0, 0, 0],
        [0, 0, 0],
      ];
      looks[axis] = sign;
      goes[u] = x;
      goes[v] = y;
      goes[axis] = sign * Math.sqrt(Math.max(0, 1 - x * x - y * y));
      all.push({ at, looks, goes, sky: b >> 4 } as unknown as Told);
    }
  }
  return all;
}
const looked = (v: Volume): Told[] => told(smoothed(v, meshVolume(v, { plain: true })));
const dot = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((n, k, i) => n + k * b[i]!, 0);
const mean = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;

describe('which way the whole of a thing goes', () => {
  it('is where a side looks on what is flat', () => {
    const l = looked(new Volume(40, 40, 20).box(2, 2, 2, 38, 38, 18, M.red));
    // (its edges are round, by as much as one looks to each side)
    const inner = l.filter(
      (f) => f.looks[2] === 1 && f.at.slice(0, 2).every((v) => v > 12 && v < 28),
    );
    expect(inner.length).toBeGreaterThan(200);
    for (const f of inner) expect(dot(f.goes, f.looks)).toBeGreaterThan(0.998);
  });

  it('is out from the middle of what is round, whichever way each of its steps looks', () => {
    const c = 24;
    const ball = new Volume(48, 48, 48).shape((x, y, z) =>
      Math.hypot(x - c, y - c, z - c) < 20 ? M.chrome : 0,
    );
    const off = looked(ball).map(({ at, goes }) => {
      const out = at.map((v) => v - c);
      return dot(goes, out) / Math.hypot(...out);
    });
    // within some six degrees, as a rule, where a step by itself is up to 55 off
    expect(mean(off)).toBeGreaterThan(0.994);
    expect(Math.min(...off)).toBeGreaterThan(0.93);
  });

  it('is up the slope on what goes up in steps, on their fronts as on their tops', () => {
    // one up for every three along
    const slope = new Volume(60, 30, 30).shape((x, _, z) => (z < 4 + x / 3 ? M.red : 0));
    const way = [-1 / Math.hypot(1, 3), 0, 3 / Math.hypot(1, 3)];
    const l = looked(slope).filter(
      ({ at: [x, y, z], looks }) =>
        x > 14 && x < 46 && y > 9 && y < 21 && z > 6 && (looks[2] === 1 || looks[0] === -1),
    );
    expect(new Set(l.map((f) => f.looks.join())).size).toBe(2);
    for (const f of l) expect(dot(f.goes, way)).toBeGreaterThan(0.985);
  });

  it('never goes away from where a side looks', () => {
    // something thin, with a hole in it
    const v = new Volume(20, 20, 20).box(4, 4, 9, 16, 16, 11, M.red).box(8, 8, 9, 12, 12, 11, 0);
    for (const f of looked(v)) expect(dot(f.goes, f.looks)).toBeGreaterThan(0);
  });
});

it('is darker down in a hole than on open ground, and there it is as light as can be', () => {
  const v = new Volume(60, 60, 24).box(0, 0, 0, 60, 60, 20, M.red).box(26, 26, 4, 34, 34, 20, 0);
  const up = looked(v).filter((f) => f.looks[2] === 1);
  const down = up.filter((f) => f.at[2] === 4);
  const open = up.filter(({ at: [x, y] }) => x > 9 && x < 17 && y > 9 && y < 17);
  expect(down).toHaveLength(64);
  expect(mean(open.map((f) => f.sky))).toBe(15);
  expect(mean(down.map((f) => f.sky))).toBeLessThan(8);
});

it('says the same after its room was given back', () => {
  const v = new Volume(12, 9, 7).shape((x, y, z) => (x + y + z < 14 ? M.red : 0));
  const one = looked(v);
  empties();
  expect(looked(v)).toEqual(one);
});
