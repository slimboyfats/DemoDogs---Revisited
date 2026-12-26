import { describe, expect, it } from 'vitest';
import { BACK, FINE, LISTS, PART, PLACES, SHARES, WIDTHS } from './sown';

/** When each blade goes, as the chip works it out: the one with the most of this is the first. */
const goes = (cell: number): number =>
  ((cell % PART) * 0.7548777 + Math.floor(cell / PART) * 0.5698403) % 1;
/** Which blades lie in the square of a list. */
const square = (n: number): number[] =>
  Array.from({ length: n * n }, (_, i) => PLACES[(i % n) + Math.floor(i / n) * PART]!);

describe('the table of the blades', () => {
  it('has a place of its own for each blade of a quarter', () => {
    expect([...PLACES].sort((a, b) => a - b)).toEqual(PLACES.map((_, i) => i));
    expect(PLACES).toHaveLength(PART * PART);
  });

  it('has all of those that are left in the square of a shorter list', () => {
    for (let list = 0; list < LISTS; list++) {
      const there = new Set(square(WIDTHS[list]!));
      for (let cell = 0; cell < PART * PART; cell++)
        if (goes(cell) < SHARES[list]!) expect(there.has(cell), `${list}: ${cell}`).toBe(true);
    }
  });

  it('works out as few of them for nothing as can be', () => {
    // a chip works out four points at a time, two by two: an odd number to a side wastes the rest
    for (const n of WIDTHS) expect(n % 2).toBe(0);
    for (let list = 0; list < LISTS; list++)
      expect(SHARES[list]).toBeCloseTo((WIDTHS[list]! * WIDTHS[list]!) / PART ** 2, 1);
  });

  it('has room for each number in its bits', () => {
    expect(BACK * 2 * FINE.foot).toBeLessThanOrEqual(1 << 16);
    // it leans no further than eight blocks, and is no higher than sixteen
    expect(8 * FINE.lean).toBeLessThanOrEqual(1 << 11);
    expect(16 * FINE.tip).toBeLessThanOrEqual(1 << 14);
    // half of it is broader than three blocks only where a point of the picture is as broad as that
    expect(3 * FINE.broad).toBeLessThan(1 << 8);
  });
});
