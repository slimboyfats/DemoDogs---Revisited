import { afterEach, describe, expect, it } from 'vitest';
import { aimTurn, Swing, swingTo, toView, toWorld, turned, worldBox } from './turn';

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

  it('snap holds dead still through a bend, then makes one quick quarter turn', () => {
    const g = new Swing();
    g.snap(0, 1);
    const at = g.yaw;
    // the road bends well off east but not yet a new way: the picture does not move at all
    for (let i = 0; i < 120; i++) g.step(0.9, 1 / 60, 1);
    expect(g.yaw).toBe(at);
    // the road now runs south: one quarter turn, done within a second, then still
    let t = 0;
    while (Math.abs(g.yaw - (at - Math.PI / 2)) > 0.02 && t < 120) {
      g.step(Math.PI / 2, 1 / 60, 1);
      t++;
    }
    expect(t).toBeLessThan(60);
    const done = g.step(Math.PI / 2, 1 / 60, 1);
    for (let i = 0; i < 60; i++) g.step(Math.PI / 2 + 0.3, 1 / 60, 1);
    expect(Math.abs(g.yaw - done)).toBeLessThan(0.02);
  });

  it('smooth swings slower than full', () => {
    const g = new Swing();
    const f = new Swing();
    const at = g.snap(0, 2);
    f.snap(0, 3);
    for (let i = 0; i < 30; i++) {
      g.step(1.2, 1 / 60, 2);
      f.step(1.2, 1 / 60, 3);
    }
    expect(Math.abs(g.yaw - at)).toBeGreaterThan(0);
    expect(Math.abs(g.yaw - at)).toBeLessThan(Math.abs(f.yaw - at));
    expect(Math.abs(g.yaw - at)).toBeLessThanOrEqual(0.55 * 0.5 + 1e-9);
  });

  it('chase follows faster than full', () => {
    const g = new Swing();
    const f = new Swing();
    const at = g.snap(0, 4);
    f.snap(0, 3);
    for (let i = 0; i < 30; i++) {
      g.step(1.2, 1 / 60, 4);
      f.step(1.2, 1 / 60, 3);
    }
    expect(Math.abs(g.yaw - at)).toBeGreaterThan(Math.abs(f.yaw - at));
  });
});
