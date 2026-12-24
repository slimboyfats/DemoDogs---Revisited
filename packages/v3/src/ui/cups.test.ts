import { describe, expect, it } from 'vitest';
import type { Cup, Result } from '../game/cup';
import { GARAGE, MAKES, type Make } from '../game/garage';
import { roundOf, standing } from './cups';

const solo = (who: string): Result => ({ who, had: [...who].map(() => 0), on: '', sides: [] });
const teams = (a: number, b: number): Result => ({
  who: '0123',
  had: [0, 0, 0, 0],
  on: '0011',
  sides: [a, b],
});
const [one, two, , four] = MAKES;
const dog = (k: number): string => GARAGE[MAKES[k]!].dog;
const says = (done: Result[], make: Make = one): string => {
  const cup: Cup = { from: done[0]!.on ? 'arena' : 'solo', done };
  return standing(cup, make, (m) => GARAGE[m].dog);
};

describe('how one stands in a cup is said in a sentence', () => {
  it('where everyone is for themselves', () => {
    const first = solo('01234567');
    expect(says([first])).toBe(`1ST in the cup, 2 ahead of ${dog(1)}.`);
    expect(says([first], four)).toBe(`4TH in the cup, 1 behind ${dog(2)}.`);
    expect(says([first, solo('10234567')])).toBe(`2ND in the cup, level with ${dog(1)}.`);
    expect(says(Array<Result>(4).fill(first))).toMatch(
      /ahead of .*\. The last round counts double\.$/,
    );
    expect(says(Array<Result>(5).fill(first))).toBe(`The cup is yours, 12 ahead of ${dog(1)}.`);
    expect(says(Array<Result>(5).fill(first), two)).toBe(`${dog(0)} has won the cup.`);
  });

  it('where there are sides', () => {
    expect(says([teams(9, 1)])).toBe('You lead 1 to 0.');
    expect(says([teams(9, 1)], four)).toBe('BLUE leads 1 to 0.');
    expect(says([teams(9, 1), teams(1, 5)])).toBe('It is 1 all, and you have more blocks.');
    expect(says([teams(9, 1), teams(1, 5)], four)).toBe('It is 1 all, and BLUE has more blocks.');
    expect(says([teams(3, 3)])).toBe('It is 0 all.');
    expect(says(Array<Result>(5).fill(teams(1, 9)))).toBe('ORANGE has won the cup.');
  });

  it('and which round is next', () => {
    expect(roundOf({ from: 'solo', done: [] })).toBe('ROUND 1 OF 5');
    expect(roundOf({ from: 'solo', done: [solo('01')] })).toBe('ROUND 2 OF 5');
  });
});
