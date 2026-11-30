import { describe, expect, it } from 'vitest';
import { departures, pull } from './garage';

describe('the car flying together on the menu stand', () => {
  it('pulls a block in faster and faster, and has it home at the end of its flight', () => {
    expect(pull(0.2, 0.1)).toBe(0);
    const a = pull(0.2, 0.3);
    const b = pull(0.2, 0.4);
    const c = pull(0.2, 0.5);
    expect(b - a).toBeGreaterThan(a);
    expect(c - b).toBeGreaterThan(b - a);
    expect(pull(0.2, 0.2 + 0.42)).toBe(1);
  });

  it('builds from the floor up, and every block is home when the build is done', () => {
    const z = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const low = departures(
      z,
      z.map(() => 0),
    );
    const high = departures(
      z,
      z.map(() => 0.99),
    );
    for (let k = 1; k < z.length; k++) expect(low[k]).toBeGreaterThan(low[k - 1]!);
    // the highest, even set off last, is home by the end
    expect(high.every((f) => pull(f, 1) === 1)).toBe(true);
    expect(low.every((f) => pull(f, 0) === 0)).toBe(true);
  });
});
