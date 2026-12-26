import { describe, expect, it } from 'vitest';
import type { Camera } from './renderer';
import { foot, RIM, stirred } from './stirs';

const RADS = Math.PI / 180;
/** One's own vehicle seen from behind, as game/chase.ts does: so many times as far off as it is with
 * nothing on it, and the way it looks. */
function behind(k: number, heading: number, tilt = 26, lens = 57): Camera {
  const [x, y] = [310, -120];
  return {
    at: [x + Math.sin(heading) * 62 * k, y + Math.cos(heading) * 62 * k, 24 + 16 * k],
    away: 310 * k,
    tilt: tilt * RADS,
    heading,
    lens: lens * RADS,
    near: 10,
    far: 16000,
  };
}
const HEADINGS = Array.from({ length: 24 }, (_, i) => i * 15 * RADS);
/** Nearer as a round opens, as it is, piled up, on a phone held upright, and both with the driver's
 * own setting for further out. */
const AWAY = [0.72, 1, 1.35, 1.5, 2.1];

describe('the map of the shadows of what moves', () => {
  it("has the whole shadow of one's own vehicle, whichever way it falls and one looks", () => {
    for (const k of AWAY)
      for (const heading of HEADINGS)
        for (let sun = 0; sun < 360; sun += 15)
          for (const [high, slope] of [
            [40, 0.6],
            [62, 0.95],
            [75, 1.35],
          ] as const) {
            const cam = behind(k, heading);
            const { x0, y0, x1, y1 } = stirred(cam);
            // where the top of it lies on the ground
            const far = high * slope;
            const x = 310 + Math.cos(sun * RADS) * far;
            const y = -120 + Math.sin(sun * RADS) * far;
            // below the lower edge of the picture nobody misses it
            const back = (cam.at[0] - x) * Math.sin(heading) + (cam.at[1] - y) * Math.cos(heading);
            if (back > foot(cam)) continue;
            const rim = (x1 - x0) / RIM;
            expect(Math.min(x - x0, x1 - x, y - y0, y1 - y)).toBeGreaterThan(rim * 0.5);
          }
  });

  it('is as big however one turns, and hardly coarser than it has to be', () => {
    for (const k of AWAY) {
      const wide = HEADINGS.map((h) => {
        const { x0, x1, y0, y1 } = stirred(behind(k, h));
        expect(x1 - x0).toBeCloseTo(y1 - y0, 6);
        return x1 - x0;
      });
      expect(Math.max(...wide) - Math.min(...wide)).toBeLessThan(1e-6);
      // how much of a block a point of it is: less than half with nothing on it, and little more
      // than that as far out as one ever is
      expect(wide[0]! / 1536).toBeLessThan(k > 1.5 ? 0.57 : 0.5);
    }
    // what is seen from near by has a fine one
    const near: Camera = { ...behind(0.36, 1), tilt: 0.16, lens: 0.94 };
    const { x0, x1 } = stirred(near);
    expect(x1 - x0).toBeLessThan(330);
  });
});
