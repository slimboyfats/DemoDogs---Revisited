import { describe, expect, it } from 'vitest';
import { Atmosphere } from './atmosphere';
import { MOODS } from './mood';

const lit = (mood: keyof typeof MOODS, dark = 0): Atmosphere => {
  const a = new Atmosphere();
  a.mood = MOODS[mood];
  a.dark = dark;
  a.snap();
  return a;
};
const bright = (c: ArrayLike<number>): number => c[0]! * 0.3 + c[1]! * 0.55 + c[2]! * 0.15;

describe('the daylight of a venue', () => {
  const noon = lit('noon');

  it.each(Object.keys(MOODS) as (keyof typeof MOODS)[])('%s keeps open ground bright', (k) => {
    const g = bright(lit(k).ground) / bright(noon.ground);
    expect(g).toBeGreaterThan(0.9);
    expect(g).toBeLessThan(1.15);
  });

  it('is gone by dusk: every venue has the same night', () => {
    const plain = lit('noon', 1);
    const other = lit('golden', 1);
    expect([...other.ground]).toEqual([...plain.ground]);
    expect([...other.reach]).toEqual([...plain.reach]);
  });

  it('throws longer shadows late in the day than at noon', () => {
    const long = (a: Atmosphere) => Math.hypot(a.reach[0]!, a.reach[1]!);
    expect(long(lit('golden'))).toBeGreaterThan(long(noon) * 1.3);
    expect(long(lit('tropic'))).toBeLessThan(long(noon));
  });
});
