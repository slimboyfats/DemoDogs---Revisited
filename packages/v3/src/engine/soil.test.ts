import { expect, test } from 'vitest';
import { Patch } from '../world/ground';
import { M } from './materials';
import { PAD, SQUARE } from './painter';
import { COLUMNS, full, inFull, isThin, thin, topOf } from './soil';

/** A stretch of ground of so many things, all of it `high`, but for where a hill is. */
function patch(kinds: number, hill = 0, high = 12): Patch {
  const p = new Patch(COLUMNS);
  p.stem = M.dryGrass;
  for (let k = 0; k < p.top.length; k++) {
    p.top[k] = 20 + ((k * 7 + (k >> 5)) % kinds);
    p.shade[k] = (k * 13) % 16;
    p.height[k] = k % 90 < 30 ? high + hill : high;
  }
  return p;
}

test('a square of few things is told thinly, and comes to the same in full', () => {
  for (const p of [patch(1), patch(16), patch(5, 3), patch(5, 0, 0)]) {
    const few = thin(p)!;
    expect(isThin(few)).toBe(true);
    // (it lies where the next one will, so it is looked at before that)
    expect(Buffer.compare(inFull(few), full(p))).toBe(0);
  }
  expect(thin(patch(1))!.length).toBeLessThan((COLUMNS * COLUMNS * 5) / 8);
});

test('one of more things, or with something growing on it, is told in full', () => {
  expect(thin(patch(17))).toBeNull();
  const grown = patch(4);
  grown.tall[COLUMNS * 9 + 4] = 3;
  expect(thin(grown)).toBeNull();
  const soil = full(grown);
  expect(isThin(soil)).toBe(false);
  expect(inFull(soil)).toBe(soil);
  expect([soil[3], soil[7]]).toEqual([3, M.dryGrass]);
});

test('what is on top of a column of the square itself is found in it', () => {
  const p = patch(11, 2);
  const few = thin(p)!;
  for (const [x, y] of [
    [0, 0],
    [63, 0],
    [5, 40],
    [63, 63],
  ] as const)
    expect(topOf(few, x + y * SQUARE)).toBe(p.top[x + PAD + (y + PAD) * COLUMNS]);
});

test('however many are asked for in between, each comes out as it is', () => {
  const lots = Array.from({ length: 500 }, (_, i) => {
    const p = patch((i % 16) + 1, i % 3);
    return [thin(p)!, full(p)] as const;
  });
  for (const turn of [0, 1, 0]) {
    const some = turn ? lots.slice(140, 190) : lots;
    for (const [few, own] of some) expect(Buffer.compare(inFull(few), own)).toBe(0);
  }
});
