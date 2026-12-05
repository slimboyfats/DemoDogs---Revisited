import { describe, expect, it } from 'vitest';
import { DEEP, deepAt, deepLead, deepPoint, deepSize, deepUnder } from './deep';

describe('the 3D chase view', () => {
  const cw = 844;
  const ch = 390;
  const ys = Math.sin((32 * Math.PI) / 180);
  const [ws, hs] = deepSize(cw, ch, ys);

  it('shows the bottom row close up and the top row from far off', () => {
    expect(deepAt(1)).toBeCloseTo(1, 9);
    expect(deepAt(0)).toBeGreaterThan(3);
    // the bottom row of the screen is the bottom of the flat picture, a narrow strip of it
    const l = deepUnder(0, ch, cw, ch, ws, hs, ys);
    const r = deepUnder(cw, ch, cw, ch, ws, hs, ys);
    expect(l[1]).toBeCloseTo(hs, 6);
    expect(r[0]! - l[0]!).toBeCloseTo(cw * DEEP.near, 6);
    // and the top row is a far wider one, from the top of it
    const t = deepUnder(0, 0, cw, ch, ws, hs, ys);
    const u = deepUnder(cw, 0, cw, ch, ws, hs, ys);
    expect(u[0]! - t[0]!).toBeGreaterThan(3 * (r[0]! - l[0]!));
    expect(t[1]).toBeGreaterThanOrEqual(-1e-6);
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
