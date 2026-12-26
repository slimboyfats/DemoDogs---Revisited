import { expect, test } from 'vitest';
import { Patch } from '../world/ground';
import { M } from './materials';
import { PAD, SQUARE } from './painter';
import { COLUMNS, full, inFull, inTwo, isThin, thin, topOf } from './soil';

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

test('a square is told thinly, and comes to the same in full', () => {
  // (the one before the last has another height every column or two, the last one is as low as it goes)
  const bumpy = patch(9);
  for (let k = 0; k < bumpy.height.length; k++) bumpy.height[k] = 9 + ((k * k) % 5 > 1 ? 1 : 0);
  for (const p of [patch(1), patch(16), patch(200), patch(5, 3), bumpy, patch(5, 0, 0)]) {
    const few = thin(p)!;
    expect(isThin(few)).toBe(true);
    // (it lies where the next one will, so it is looked at before that)
    expect(Buffer.compare(inFull(few), full(p))).toBe(0);
  }
});

test('one that is level comes to the same in two bytes a column', () => {
  const striped = patch(3);
  for (let k = 0; k < striped.top.length; k++) striped.top[k] = (k % COLUMNS) % 7 < 3 ? 3 : 4;
  for (const p of [patch(1), patch(16), patch(200), striped]) {
    const [two, all] = [inTwo(thin(p)!), full(p)];
    expect(two).toHaveLength(all.length / 2);
    for (let k = 0; k < p.top.length; k++)
      if (two[k * 2] !== all[k * 4] || two[k * 2 + 1] !== all[k * 4 + 1])
        expect.fail(`column ${k} is another one`);
  }
});

test('stripes, and rows that are as the one before, take next to no room', () => {
  const lawn = patch(1);
  for (let k = 0; k < lawn.top.length; k++) lawn.top[k] = (k % COLUMNS) % 26 < 13 ? 3 : 4;
  const bare = thin(patch(1))!.length;
  expect(bare).toBeLessThan((COLUMNS * COLUMNS * 5) / 8);
  expect(thin(lawn)!.length).toBeLessThan(bare + 16);
  expect(Buffer.compare(inFull(thin(lawn)!), full(lawn))).toBe(0);
});

test('one where that would take more, or with something growing on it, is told in full', () => {
  const wild = patch(16);
  for (let k = 0; k < wild.height.length; k++) wild.height[k] = 9 + (k % 7);
  expect(thin(wild)).toBeNull();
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
