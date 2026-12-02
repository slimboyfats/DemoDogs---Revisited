import { afterEach, describe, expect, it } from 'vitest';
import { aimTurn, swingTo, toView, toWorld, turned, worldBox } from './turn';

describe('the turning view', () => {
  afterEach(() => aimTurn(0, 0, 0));

  it('turns about the camera point, and back again', () => {
    aimTurn(100, 50, 0.7);
    expect(toView(100, 50)).toEqual([100, 50]);
    const v = toView(130, 20);
    const w = toWorld(v[0]!, v[1]!);
    expect(w[0]).toBeCloseTo(130, 9);
    expect(w[1]).toBeCloseTo(20, 9);
  });

  it('is nothing at all when not turned', () => {
    aimTurn(300, 200, 0);
    expect(turned()).toBe(false);
    expect(toView(12, 34)).toEqual([12, 34]);
    expect(worldBox([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  });

  it('puts the heading it swings to up the screen', () => {
    // a car going east: the view turns a quarter so east is up (screen y runs down)
    const a = swingTo(0, 0, 99);
    aimTurn(0, 0, a);
    const v = toView(10, 0);
    expect(v[0]).toBeCloseTo(0, 9);
    expect(v[1]).toBeCloseTo(-10, 9);
  });

  it('swings slowly and the short way round', () => {
    const a = swingTo(0, -Math.PI / 2, 1 / 60);
    expect(a).toBe(0);
    const b = swingTo(0, 0, 1 / 60);
    expect(b).toBeLessThan(0);
    expect(b).toBeGreaterThan(-0.05);
    // from just short of a half turn one way, it goes on round, not back
    const c = swingTo(3, -Math.PI / 2 - -3.1, 1 / 60);
    expect(Math.abs(c)).toBeGreaterThan(3);
  });

  it('a turned box holds the whole view', () => {
    aimTurn(0, 0, Math.PI / 4);
    const b = worldBox([-10, -10, 10, 10]);
    expect(b[0]).toBeCloseTo(-Math.SQRT2 * 10, 6);
    expect(b[3]).toBeCloseTo(Math.SQRT2 * 10, 6);
  });
});
