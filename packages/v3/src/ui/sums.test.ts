import { expect, test } from 'vitest';
import type { Game } from '../game/game';
import type { Clear } from './clear';
import type { Ink } from './ink';
import { Counts } from './sums';

const [W, H] = [750, 290];

/** What is told beside the vehicle in the middle of the page while so many come to it and go home. */
function told(got: number, home: number, big = 1): number[] {
  const count = (n: number) => ({ n, stolen: 0, back: 0, raided: 0 });
  const all = { got: count(got), lost: count(0), home: count(home) };
  const me = { x: 0, y: 0, z: 0, alive: true, spec: { hull: { high: 30 } }, load: null };
  const bout = {
    over: false,
    sums: { all, taker: null, on: (k: keyof typeof all) => all[k].n > 0 },
    chains: { now: () => 1, left: () => 0, length: () => 0 },
  };
  const game = { ...{ bout, me }, shown: () => me, who: () => 0 } as unknown as Game;
  const nothing = (): void => undefined;
  const ink = {
    ...{ time: 0, big, signs: { at: nothing, stamp: nothing, box: nothing }, number: nothing },
    word: () => ({ on: 60 }),
    broad: (n: number) => String(n).length * 20,
  } as unknown as Ink;
  const tops = { low: 0, marks: [] as number[] };
  const counts = new Counts(game, ink, tops as unknown as Clear);
  counts.draw(W, H, () => [0.5, 0.5], true);
  return tops.marks;
}

test('what goes about over the picture is told where the counts are', () => {
  expect(told(0, 0)).toEqual([]);
  // the one that comes to it begins right of it and the one that goes home ends left of it, over its top
  const [x, foot, wide, high] = told(1011, 0) as [number, number, number, number];
  expect(x - wide).toBeCloseTo(W / 2 + 0.13 * H);
  expect(x + wide).toBeLessThan(W / 2 + 0.13 * H + 100);
  expect(foot).toBeLessThan(H / 2);
  expect(high).toBeGreaterThan(30);
  const [left, , half] = told(0, 1011) as [number, number, number];
  expect(left + half).toBeCloseTo(W / 2 - 0.13 * H);
  expect(told(1011, 500)).toHaveLength(8);
  // in a big window all of it is bigger, about the same middle
  const twice = told(1011, 0, 2) as [number, number, number, number];
  expect(twice[2]).toBeCloseTo(wide * 2);
  expect(twice[1] - twice[3] / 2).toBeCloseTo(foot - high / 2);
});
