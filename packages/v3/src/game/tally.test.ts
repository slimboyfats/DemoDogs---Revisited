import { describe, expect, it } from 'vitest';
import { POINTS } from './feud';
import { isTally, scores, signs, tally, type Came, type Tally } from './tally';

/** So many blocks each, as whoever they are. */
const had = (...n: number[]): Came[] => n.map((had, i) => ({ key: `${i}abcdef-and-more`, had }));

/** One round after another between the same friends. */
function plays(rounds: readonly number[][], from: Tally = tally()): Tally {
  return rounds.reduce((was, round) => scores(was, had(...round))!.next, from);
}

describe('a match among friends', () => {
  it('has a point for whoever has the most blocks, and for nobody if two have', () => {
    const first = scores(tally(), had(900, 1300, 200))!;
    expect(first).toMatchObject({ was: [0, 0, 0], now: [0, 1, 0], point: 1, won: -1, cone: -1 });
    const even = scores(first.next, had(700, 700, 10))!;
    expect(even).toMatchObject({ was: [0, 1, 0], now: [0, 1, 0], point: -1 });
    expect(even.next).toEqual(first.next);
  });

  it('is nothing for one alone', () => {
    expect(scores(tally(), had(900))).toBeNull();
    expect(scores(tally(), [])).toBeNull();
  });

  it('is won with three points, with a crown for that and a cone for whoever is last', () => {
    const before = plays([
      [9, 5, 1],
      [9, 5, 1],
      [1, 5, 9],
    ]);
    const end = scores(before, had(9, 1, 5))!;
    expect(end).toMatchObject({ now: [POINTS, 0, 1], won: 0, last: 1, cone: 1 });
    // it begins anew
    expect(end.next.has).toEqual({});
    const crew = (['bruiser', 'wasp', 'tank'] as const).map((make, i) => ({
      ...had(0, 0, 0)[i]!,
      make,
    }));
    expect([...signs(end.next, crew)]).toEqual([
      ['bruiser', 'crown'],
      ['wasp', 'cone'],
    ]);
    // the cone is off with the next point, the crown stays until somebody else has won
    const next = scores(end.next, had(1, 9, 5))!;
    expect(next.cone).toBe(-1);
    expect([...signs(next.next, crew)]).toEqual([['bruiser', 'crown']]);
    const other = scores(end.next, had(9, 1, 5))!;
    expect([...signs(other.next, crew)]).toHaveLength(2);
  });

  it('has whoever had less in the end last, of two with as many points', () => {
    const before = plays([
      [9, 1, 5],
      [9, 5, 1],
    ]);
    expect(scores(before, had(9, 3, 4))).toMatchObject({ won: 0, last: 1 });
    expect(scores(before, had(9, 4, 3))).toMatchObject({ won: 0, last: 2 });
  });

  it('keeps the points of somebody who is away for a round', () => {
    const [a, b, c] = had(9, 1, 5) as [Came, Came, Came];
    const first = scores(tally(), [a, b, c])!.next;
    const without = scores(first, [b, { ...c, had: 7 }])!.next;
    expect(scores(without, [a, b, c])!.now).toEqual([2, 0, 1]);
  });

  it('is believed only if it can be so, and is short', () => {
    const real = plays([
      [9, 5, 1],
      [1, 5, 9],
      [9, 5, 1],
      [9, 5, 1],
      [5, 9, 1],
    ]);
    expect(isTally(JSON.parse(JSON.stringify(real)))).toBe(true);
    expect(isTally(tally())).toBe(true);
    const many = Array.from({ length: 8 }, (_, i) => i);
    const all = many.map((i) => many.map((k) => Number(k === i)));
    expect(JSON.stringify(plays(all)).length).toBeLessThan(170);
    for (const odd of [
      null,
      7,
      {},
      { ...real, crown: 3 },
      { ...real, cone: 'x'.repeat(99) },
      { ...real, has: { abcdef: POINTS } },
      { ...real, has: { abcdef: -1 } },
      { ...real, has: { 'much too long': 1 } },
      { ...real, has: null },
      { ...real, has: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, 1])) },
    ])
      expect(isTally(odd)).toBe(false);
  });
});
