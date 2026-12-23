import { describe, expect, it } from 'vitest';
import { landOf, type Beyond } from './afar';
import { M } from './materials';

const inner = { x0: -160, y0: -80, x1: 160, y1: 80 };
/** Hills that grow the further out one goes, and a box on one of them. */
const hills: Beyond = {
  inner,
  eyes: 80,
  out: 320,
  size: 16,
  haze: { from: 100, over: 100 },
  land: (x, y) => [
    Math.floor(
      Math.max(Math.abs(x) - inner.x1, Math.abs(y) - inner.y1) / 32 + (((x * 7 + y * 3) >> 4) & 1),
    ),
    M.grass,
  ],
  boxes: [[200, 0, 0, 2, 2, 3, M.grass]],
};
const CORNER = 12;

describe('the land beyond', () => {
  const { corners, order, cake } = landOf(hills, [0.5, 0.4, 0.75]);
  const at = new DataView(corners);
  const sides = corners.byteLength / CORNER / 4;
  const place = (side: number, k: number, c: number): number =>
    at.getInt16((side * 4 + k) * CORNER + c * 2, true);

  it('has no side that nobody can see from inside', () => {
    expect(sides).toBeGreaterThan(100);
    for (let i = 0; i < sides; i++) {
      const [x, y, z, way] = [0, 1, 2, 3].map((c) => place(i, 0, c)) as [
        number,
        number,
        number,
        number,
      ];
      if (way === 0) expect(x).toBeLessThan(inner.x1);
      if (way === 1) expect(x).toBeGreaterThan(inner.x0);
      if (way === 2) expect(y).toBeLessThan(inner.y1);
      if (way === 3) expect(y).toBeGreaterThan(inner.y0);
      if (way === 4) expect(z).toBeLessThan(hills.eyes);
    }
  });

  it('is cut into slices that hold every side once, each in the box of its own', () => {
    const seen = new Set<number>();
    let next = 0;
    for (const { from, n, box } of cake) {
      expect(from).toBe(next);
      next += n;
      for (let i = from; i < from + n; i += 6) {
        const side = order[i]! >> 2;
        expect(seen.has(side)).toBe(false);
        seen.add(side);
        for (let k = 0; k < 4; k++)
          for (let c = 0; c < 3; c++) {
            expect(place(side, k, c)).toBeGreaterThanOrEqual(box[c]!);
            expect(place(side, k, c)).toBeLessThanOrEqual(box[c + 3]!);
          }
      }
    }
    expect(next).toBe(order.length);
    expect(seen.size).toBe(sides);
  });
});
