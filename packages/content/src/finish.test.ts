import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '@demodogs/shared';
import { flatBench, put } from './testing';

describe('past the finish line', () => {
  // Joel saw his car go into reverse once his race was over: the brake held at a standstill
  it('a driver whose race is done pulls up and stays put, never backing off', () => {
    const w = flatBench({ car: 'car.mutt' });
    const c = w.player;
    put(c, w.oval!.cx - 400, w.oval!.cy, 0);
    for (let i = 0; i < 120; i++) w.step({ ...NO_CONTROLS, throttle: 1 });
    expect(c.vf).toBeGreaterThan(100);
    c.finished = true;
    let least = Infinity;
    for (let i = 0; i < 60 * 6; i++) {
      w.step({ ...NO_CONTROLS, throttle: 1 });
      least = Math.min(least, c.vf);
    }
    expect(least).toBeGreaterThan(-1);
    expect(Math.abs(c.vf)).toBeLessThan(16);
  });
});
