import { describe, expect, it } from 'vitest';
import { pointing } from './hands';

describe('a pointing thumb', () => {
  it('points nowhere until it has moved', () => {
    expect(pointing(3, -4, 0.74)).toBeNull();
  });

  it('points the way it goes on the screen, up being up', () => {
    expect(pointing(40, 0, 0.74)).toBeCloseTo(0);
    expect(pointing(0, -40, 0.74)).toBeCloseTo(Math.PI / 2);
    expect(pointing(0, 40, 0.74)).toBeCloseTo(-Math.PI / 2);
  });

  it('makes up for the slant the ground is seen at', () => {
    // along a road that goes up at 45 degrees on the ground, drawn flatter than that
    expect(pointing(40, -40 * 0.74, 0.74)).toBeCloseTo(Math.PI / 4);
  });
});
