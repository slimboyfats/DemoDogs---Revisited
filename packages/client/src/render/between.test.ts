import { makeWorld } from '@demodogs/content/testing';
import { describe, expect, it } from 'vitest';
import { Between, BETWEEN, JUMP, slide } from './between';
import type { Camera } from './scene';

describe('drawing between two ticks', () => {
  it('slides places, turns the short way and leaves a jump alone', () => {
    expect(slide(10, 14, 0.25, 0)).toBeCloseTo(11, 9);
    expect(slide(0, JUMP + 1, 0.25, 0)).toBe(JUMP + 1);
    // over the seam: from just under a half turn to just over it
    expect(Math.cos(slide(Math.PI - 0.1, -Math.PI + 0.1, 0.5, 1))).toBeCloseTo(-1, 9);
    // a clock set again is not run backwards through
    expect(slide(0.02, 5, 0.5, 2)).toBe(5);
  });

  it('draws a race between its ticks and leaves the world as the ticks made it', () => {
    const a = makeWorld({ autopilot: true });
    const b = makeWorld({ autopilot: true });
    const cam: Camera = { x: a.player.x, y: a.player.y, ox: 0, oy: 0, yaw: 0 };
    const between = new Between(a, null, cam);
    // before the first tick there is nothing to slide from
    between.put(0.5);
    expect(a.tick).toBe(0);
    let slid = 0;
    for (let i = 0; i < 900; i++) {
      const was = a.cars.map((c) => [c.x, c.y] as const);
      between.note();
      a.stepSeats([]);
      b.stepSeats([]);
      a.takeEvents();
      b.takeEvents();
      cam.x = a.player.x;
      cam.y = a.player.y;
      between.noteCamera();
      const now = a.cars.map((c) => [c.x, c.y] as const);
      const k = (i % 4) / 4;
      between.put(k);
      expect(a.time).toBeCloseTo((i + k) / 60, 9);
      expect(BETWEEN.lag).toBeCloseTo((1 - k) / 60, 9);
      a.cars.forEach((c, j) => {
        const [x0, x1] = [was[j]![0], now[j]![0]];
        if (Math.abs(x1 - x0) < JUMP && Math.hypot(x1 - x0, now[j]![1] - was[j]![1]) < JUMP)
          expect(c.x).toBeCloseTo(x0 + (x1 - x0) * k, 6);
        if (c.x !== x1) slid++;
      });
      between.back();
      expect(BETWEEN.lag).toBe(0);
      expect(cam.x).toBe(a.player.x);
      a.cars.forEach((c, j) => expect([c.x, c.y]).toEqual(now[j]));
    }
    expect(slid).toBeGreaterThan(1000);
    // to the last bit: an online race's hashes would tell
    expect(a.hash()).toBe(b.hash());
  });

  it('leaves the camera alone when it was moved by hand', () => {
    const w = makeWorld();
    const cam: Camera = { x: 0, y: 0, ox: 0, oy: 0, yaw: 0 };
    const between = new Between(w, null, cam);
    between.note();
    w.stepSeats([]);
    cam.x = 5;
    between.noteCamera();
    between.put(0.5);
    expect(cam.x).toBe(2.5);
    between.back();
    expect(cam.x).toBe(5);
    cam.x = 40;
    between.put(0.5);
    expect(cam.x).toBe(40);
    between.back();
    expect(cam.x).toBe(40);
  });
});
