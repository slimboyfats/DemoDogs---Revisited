import { describe, expect, it } from 'vitest';
import { DEEP, deepAt, deepLead, deepPoint, deepSize, deepUnder } from './deep';

describe('the 3D chase view', () => {
  const cw = 844;
  const ch = 390;
  const ys = Math.sin((32 * Math.PI) / 180);
  const [ws, hs] = deepSize(cw, ch, ys);

  it('shows the bottom row close up and the rows under the horizon from far off', () => {
    expect(deepAt(1)).toBeCloseTo(1, 9);
    // the bottom row of the screen is the bottom of the flat picture, a narrow strip of it
    const l = deepUnder(0, ch, cw, ch, ws, hs, ys);
    const r = deepUnder(cw, ch, cw, ch, ws, hs, ys);
    expect(l[1]).toBeCloseTo(hs, 6);
    expect(r[0]! - l[0]!).toBeCloseTo(cw * DEEP.near, 6);
    // the row where the picture ends is `far` times as far off, and that many times as wide
    const v = DEEP.vh + (1 - DEEP.vh) / DEEP.far;
    expect(deepAt(v)).toBeCloseTo(DEEP.far, 6);
    const t = deepUnder(0, v * ch, cw, ch, ws, hs, ys);
    const u = deepUnder(cw, v * ch, cw, ch, ws, hs, ys);
    expect(u[0]! - t[0]!).toBeCloseTo(DEEP.far * (r[0]! - l[0]!), 6);
    expect(t[1]).toBeCloseTo(0, 6);
    // the horizon is over the top of the screen (the eye is high and looks well down), and the
    // picture reaches as far as the screen's top row
    expect(DEEP.vh).toBeLessThan(0);
    expect(deepAt(0)).toBeLessThan(DEEP.far);
    expect(DEEP.car).toBeGreaterThan(DEEP.vh);
  });

  it('puts a point of the picture on the screen and finds it again', () => {
    const s = deepUnder(600, 120, cw, ch, ws, hs, ys);
    const p = deepPoint(s[0]!, s[1]!, cw, ch, ws, hs, ys);
    expect(p[0]).toBeCloseTo(600, 6);
    expect(p[1]).toBeCloseTo(120, 6);
  });

  it('holds the car where it says, in the middle across', () => {
    // the camera's point is the middle of the flat picture; the car is `lead` world units below
    const S = 3;
    const lead = deepLead(cw / S, ch / S, ys);
    const p = deepPoint(ws / 2, hs / 2 + lead * S * ys, cw, ch, ws, hs, ys);
    expect(p[0]).toBeCloseTo(cw / 2, 6);
    expect(p[1]! / ch).toBeCloseTo(DEEP.car, 6);
  });
});
