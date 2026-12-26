import { describe, expect, it } from 'vitest';
import { skinOf } from './domes';

/** Which way each side looks, in the order they are told by (`N` in domes.ts). */
const WAYS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
] as const;

describe('the skin of a dome', () => {
  const cells = 6;
  const { corners, order } = skinOf(cells);
  /** Where a corner is, and what is said of its side. */
  const at = (c: number): [number, number, number, number] => {
    const [x, y, z, w] = corners.subarray(c * 4, c * 4 + 4);
    return [x!, y!, z!, w!];
  };
  const sides = Array.from({ length: order.length / 6 }, (_, i) =>
    [...order.subarray(i * 6, i * 6 + 6)].map(at),
  );
  const holds = (x: number, y: number, z: number): boolean =>
    z >= 0 && (x + 0.5) ** 2 + (y + 0.5) ** 2 + (z + 0.5) ** 2 < cells ** 2;

  it('looks outwards all over, or half of it would never be drawn', () => {
    expect(sides.length).toBeGreaterThan(100);
    for (const six of sides)
      for (const [a, b, c] of [six.slice(0, 3), six.slice(3)] as (typeof six)[]) {
        const [u, v] = [b!, c!].map((p) => [p[0] - a![0], p[1] - a![1], p[2] - a![2]]) as [
          number[],
          number[],
        ];
        const n = [0, 1, 2].map((i) => {
          const [j, k] = [(i + 1) % 3, (i + 2) % 3];
          return u[j]! * v[k]! - u[k]! * v[j]! || 0;
        });
        expect(n).toEqual(WAYS[a![3] & 7]);
      }
  });

  it('says by the last corner of both halves of a side which block that is of', () => {
    // (each side has one colour all over: the shader goes by that corner, and a chip takes the last one)
    for (const six of sides) {
      expect(six[2]).toEqual(six[5]);
      const [x, y, z, w] = six[2]!;
      const [i, j, k] = WAYS[w & 7]!;
      const [bx, by, bz] = [x - Math.max(i, 0), y - Math.max(j, 0), z - Math.max(k, 0)];
      expect(holds(bx, by, bz)).toBe(true);
      expect(holds(bx + i, by + j, bz + k)).toBe(false);
    }
  });

  it('comes layer after layer from below, as the lowest are drawn by themselves', () => {
    const tops = sides.map((six) => Math.max(...six.map((c) => c[2])));
    expect(tops[0]).toBe(1);
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThanOrEqual(tops[i - 1]!);
    expect(tops.at(-1)).toBe(cells);
  });
});
