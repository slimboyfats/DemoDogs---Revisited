import { expect, test } from 'vitest';
import { opens, sumUp } from './openness';

/** A block of a grid is marked so. */
const BLOCK = 64;
const [X, Y, Z] = [15, 17, 21];

/** Blocks here and there, with a rim of nothing round them. */
const cells = new Uint8Array(X * Y * Z);
for (let z = 1; z < Z - 1; z++)
  for (let y = 1; y < Y - 1; y++)
    for (let x = 1; x < X - 1; x++)
      if ((x * 7 + y * 13 + z * 5 + ((x * y * z) % 11)) % 3 === 0)
        cells[x + X * (y + Y * z)] = BLOCK;

const full = (at: readonly number[]): number => {
  const [x, y, z] = at as [number, number, number];
  return x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z && cells[x + X * (y + Y * z)]
    ? 1
    : 0;
};

/** How many blocks there are before a face, so deep and so far to its sides, counted one by one. */
function before(
  at: readonly number[],
  [axis, u, v]: readonly [number, number, number],
  sign: number,
  deep: number,
  side: number,
): number {
  let n = 0;
  for (let d = 1; d <= deep; d++)
    for (let a = -side; a <= side; a++)
      for (let b = -side; b <= side; b++) {
        const p = [...at];
        p[axis]! += d * sign;
        p[u]! += a;
        p[v]! += b;
        n += full(p);
      }
  return n;
}

test('a face sees as much of the sky as the blocks before it leave free, near by and further off', () => {
  sumUp(cells, X, Y, Z);
  const size = [X, Y, Z];
  const out = new Uint8Array(32);
  let least = 15;
  for (const axis of [0, 1, 2])
    for (const [along, across] of [
      [(axis + 1) % 3, (axis + 2) % 3],
      [(axis + 2) % 3, (axis + 1) % 3],
    ] as const)
      for (const sign of [1, -1])
        for (const w of [1, 6, size[axis]! - 2])
          for (const v of [1, 9, size[across]! - 2]) {
            const n = size[along]! - 2;
            opens(out, n, [axis, along, across], sign, [w, 1, v]);
            for (let k = 0; k < n; k++) {
              const at = [0, 0, 0];
              at[axis] = w;
              at[along] = 1 + k;
              at[across] = v;
              const near = before(at, [axis, along, across], sign, 3, 2) / (3 * 5 * 5);
              const far = before(at, [axis, along, across], sign, 10, 7) / (10 * 15 * 15);
              expect(out[k]).toBe(Math.round(Math.max(0, 1 - near * 0.5 - far * 0.62) * 15));
              least = Math.min(least, out[k]!);
            }
          }
  expect(least).toBeLessThan(12);
});
