import { describe, expect, it } from 'vitest';
import { pointing, turning, veering } from './hands';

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

describe('a thumb on a picture from behind the vehicle', () => {
  it('goes straight on when it points up, and round when it points to the side', () => {
    expect(veering(0, -40)).toBeCloseTo(0);
    expect(veering(40, 0)).toBeCloseTo(Math.PI / 2);
    expect(veering(-40, 0)).toBeCloseTo(-Math.PI / 2);
  });

  it('is fine near straight on, as the ground is seen at a slant', () => {
    const a = veering(20, -40);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(Math.atan2(20, 40) * 0.75);
  });

  it('has a wheel that does little near its middle and all it can far out', () => {
    expect(turning(3)).toBe(0);
    expect(turning(12)).toBeLessThan(0.12);
    expect(turning(-90)).toBe(-1);
    expect(turning(40)).toBeCloseTo(-turning(-40));
  });
});
