import { describe, expect, it } from 'vitest';
import { finely } from './kept';
import type { Vec3 } from './math';

/** Seen from behind a vehicle, 310 blocks off and a little steeply, on a picture so many points high. */
const seen = (points: number, away = 310) => {
  const at: Vec3 = [100, -40, 0];
  const tilt = (29 * Math.PI) / 180;
  const eye: Vec3 = [100, -40 - away * Math.cos(tilt), away * Math.sin(tilt)];
  return { at, eye, fine: points / (2 * Math.tan((28 * Math.PI) / 180) * away) };
};

describe('the ground right before the eye', () => {
  it('is painted as fine as it goes where a block is broad enough to tell', () => {
    // a phone at its sharpest, and a big window
    expect(finely(seen(816))).toBeGreaterThan(200);
    expect(finely(seen(816))).toBeLessThan(250);
    expect(finely(seen(1440))).toBe(340);
  });
  it('is not where the picture has too few points for that, however near the eye is', () => {
    expect(finely(seen(290))).toBe(0);
    expect(finely(seen(290, 60))).toBeGreaterThan(80);
  });
});
