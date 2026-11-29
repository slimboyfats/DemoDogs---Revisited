import { describe, expect, it } from 'vitest';
import { WHIP, bend } from './whip';

describe('wind running up a tree', () => {
  const out: [number, number] = [0, 0];

  it('leaves the foot where it stands', () => {
    expect(bend([3, 1, 2, 0.8, 1, 0.4], 0, out)).toEqual([0, 0]);
  });

  it('pushes the top a beat behind the foot', () => {
    // rocking at its widest now (sin = 1, cos = 0): the top is where the foot was WHIP ago
    const [x] = bend([1, 0, 1, 0, 0, 0], 1, out);
    expect(x).toBeCloseTo(1.8 * Math.cos(WHIP));
    // and the half way up is between the two
    const [mid] = bend([1, 0, 1, 0, 0, 0], 0.5, out);
    expect(mid / (0.25 * 1.8)).toBeCloseTo(Math.cos(WHIP / 2));
  });

  it('does not wave a steady lean downwind', () => {
    // no rocking, all lean: bent by the square of the height as before
    expect(bend([2, -1, 0, 0, 0, 0], 1, out)).toEqual([3.6, -1.8]);
  });
});
