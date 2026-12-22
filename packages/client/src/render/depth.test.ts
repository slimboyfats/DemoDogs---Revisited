import { afterEach, describe, expect, it } from 'vitest';
import { clampDepth, DEPTH_DEFAULT, DEPTH_MOST, eyeOver } from './depth';
import { over, SPOT, under, walks } from './turn';

describe('the 3D camera', () => {
  afterEach(() => Object.assign(SPOT, { x: 0, y: 0, k: 0, on: false }));

  it('keeps its slider to its steps', () => {
    expect(clampDepth(-3)).toBe(0);
    expect(clampDepth(99)).toBe(DEPTH_MOST);
    expect(clampDepth(4.4)).toBe(4);
    expect(clampDepth(Number.NaN)).toBe(DEPTH_DEFAULT);
  });

  it('comes lower as the depth goes up, and is not there at none', () => {
    expect(eyeOver(1688, 780, 0)).toBe(0);
    expect(eyeOver(1688, 780, 3)).toBeGreaterThan(eyeOver(1688, 780, 7));
  });

  it('never puts the spot under the eye into the picture', () => {
    for (const [w, h] of [
      [1688, 780],
      [788, 1424],
      [1200, 1200],
    ] as const)
      for (let d = 1; d <= DEPTH_MOST; d++) expect(eyeOver(w, h, d)).toBeGreaterThan(h / 2);
  });

  it('is the plain view when off: up is up the screen', () => {
    expect(walks()).toBe(false);
    expect(over(10, 20, 5)).toEqual([10, 15]);
    expect(under(10, 15, 5)).toEqual([10, 20]);
  });

  it('leans what stands up away from the spot, and finds the ground under it again', () => {
    Object.assign(SPOT, { x: 100, y: 300, k: 1 / 400, on: true });
    expect(walks()).toBe(true);
    // on the ground a point stays where it is
    expect(over(160, 120, 0)).toEqual([160, 120]);
    // right of the spot it leans right, left of it left, and the higher the more
    expect(over(160, 120, 40)[0]).toBeGreaterThan(160);
    expect(over(40, 120, 40)[0]).toBeLessThan(40);
    expect(over(160, 120, 80)[1]).toBeLessThan(over(160, 120, 40)[1]!);
    const [x, y] = over(160, 120, 40) as [number, number];
    const back = under(x, y, 40);
    expect(back[0]).toBeCloseTo(160, 9);
    expect(back[1]).toBeCloseTo(120, 9);
  });

  it('looks as it always did over the middle of the picture', () => {
    // the spot lies as far under the middle as the eye is high: there a row up is a row up
    const h = 400;
    Object.assign(SPOT, { x: 0, y: h, k: 1 / h, on: true });
    const [x, y] = over(0, 0, 10) as [number, number];
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(-10, 0);
  });
});
