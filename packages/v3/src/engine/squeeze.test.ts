import { expect, test } from 'vitest';
import { spreads, squeezed } from './squeeze';

/** So many numbers, `of(k)` being the `k`th. */
const list = (n: number, of: (k: number) => number): Uint8Array =>
  Uint8Array.from({ length: n }, (_, k) => of(k));

/** What comes out again of some lists that were squeezed behind so many numbers. */
function again(head: readonly number[], lists: readonly Uint8Array[]): Uint8Array[] {
  const few = squeezed(head, ...lists);
  expect([...few.subarray(0, head.length)]).toEqual(head);
  let at = head.length;
  return lists.map((l) => {
    const own = new Uint8Array(l.length);
    at = spreads(few, at, own);
    return own;
  });
}

test('lists come out as they went in, one after another', () => {
  const lists = [
    list(5776, (k) => (k * k) % 37),
    list(9, () => 200),
    list(1000, (k) => (k * 167) % 256),
    list(3, (k) => 255 - k),
    list(1, () => 0),
  ];
  expect(again([7, 0, 255], lists)).toEqual(lists);
  expect(again([], [lists[2]!])).toEqual([lists[2]]);
});

test('what is there often takes little room, and what is all the same next to none', () => {
  // a column of the ground has one of some 16 sorts of light, those in the middle the most often
  const light = list(5776, (k) => {
    const roll = (n: number): number => ((k * n) % 101) / 101;
    return Math.floor((roll(17) + roll(43) + roll(89)) * 5);
  });
  expect(squeezed([], light).length).toBeLessThan(light.length / 2);
  expect(
    squeezed(
      [],
      list(5776, () => 12),
    ).length,
  ).toBeLessThan(8);
});

test('one that is there a thousand times as often as the next one is told too', () => {
  // each twice as often as the one before: the rarest would take 15 bits
  const l = list(1 << 16, (k) => 31 - Math.clz32(k + 1));
  expect(again([], [l])).toEqual([l]);
});
