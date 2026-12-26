import { expect, test } from 'vitest';
import { Patch } from '../world/ground';
import { greens, M } from './materials';
import { PAD, SQUARE } from './painter';
import { COLUMNS, full, inFull, inOne, isThin, LEVEL, quarters, thin, topOf } from './soil';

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

test('one that is level comes to the same in a byte a column, and half of one for how light it is', () => {
  const striped = patch(3);
  for (let k = 0; k < striped.top.length; k++) striped.top[k] = (k % COLUMNS) % 7 < 3 ? 3 : 4;
  const mown = patch(3);
  for (let k = 0; k < mown.top.length; k++) mown.top[k] = (k % COLUMNS) % 38 < 19 ? 3 : 4;
  for (const p of [patch(1), patch(16), patch(200), striped, mown]) {
    const [one, all] = [inOne(thin(p)!), full(p)];
    expect(one).toHaveLength(COLUMNS * LEVEL);
    for (let j = 0, k = 0; j < COLUMNS; j++)
      for (let i = 0; i < COLUMNS; i++, k++) {
        // (as the painter finds it: `light` in painter.ts)
        const two = one[(COLUMNS + (j >> 1)) * COLUMNS + (j & 1) * (COLUMNS >> 1) + (i >> 1)]!;
        const light = i & 1 ? two >> 4 : two & 15;
        if (one[k] !== all[k * 4] || light !== all[k * 4 + 1])
          expect.fail(`column ${k} is another one`);
      }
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

test('in which quarters of a square something grows, and none is forgotten as it is right beside one', () => {
  /** Sand, and one block of lawn on it, so far into the square: which of its quarters are green. */
  const lawn = (x: number, y: number): number => {
    const p = patch(1);
    p.top.fill(M.sand);
    p.top[x + PAD + (y + PAD) * COLUMNS] = M.grass;
    return quarters(thin(p)!, greens);
  };
  expect(lawn(-6, 20)).toBe(0);
  for (const x of [-2, 0, 20, 28, 30, 34, 40, 66, 69])
    for (const y of [-2, 0, 20, 28, 30, 34, 40, 66, 69]) {
      let want = 0;
      for (let k = 0; k < 4; k++) {
        const [u, v] = [(k & 1) * 32, (k >> 1) * 32];
        if (x >= u - 3 && x < u + 35 && y >= v - 3 && y < v + 35) want |= 1 << k;
      }
      expect(lawn(x, y), `${x}, ${y}`).toBe(want);
    }
  // one it cannot tell of has it anywhere
  const grown = patch(4);
  grown.tall[COLUMNS * 9 + 4] = 3;
  expect(quarters(full(grown), greens)).toBe(15);
});

test('grass grows on lawns, and on none of what is laid over them', () => {
  for (const m of [M.grass, M.grassLight, M.grassDark, M.moss]) expect(greens[m]).toBe(1);
  for (const m of [M.white, M.sand, M.asphalt, M.char, M.coal, M.claret, M.chalk, M.water, M.blue])
    expect(greens[m], String(m)).toBe(0);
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
