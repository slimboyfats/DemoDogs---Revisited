import { describe, expect, it } from 'vitest';
import { inverse, lookAt, mul, perspective, type Mat4, type Vec3 } from './math';
import { aside, into, leastOf, shareOf, shiftOf, WEAVE } from './weave';

const camera = (eye: Vec3, at: Vec3): Mat4 =>
  mul(perspective(0.8, 2.6, 10, 16000), lookAt(eye, at, [0, 0, 1]));
/** Where a place in the world is on the screen, -1 to 1 each way, how deep, 0 to 1, and how far off. */
const seen = (vp: Mat4, [x, y, z]: Vec3): [number, number, number, number] => {
  const at = (r: number): number => vp[r]! * x + vp[4 + r]! * y + vp[8 + r]! * z + vp[12 + r]!;
  const w = at(3);
  return [at(0) / w, at(1) / w, (at(2) / w) * 0.5 + 0.5, w];
};
const NOW = camera([40, -90, 65], [60, 200, 20]);
const PLACES: readonly Vec3[] = [
  [50, 30, 0],
  [90, 400, 12],
  [-200, 900, 80],
  [600, 3000, 300],
];

describe('a picture put together out of the last few', () => {
  it('finds a place of the world where it was in an older one', () => {
    const was = {
      vp: camera([31, -118, 60], [70, 180, 24]),
      shift: [0.31, -0.22] as const,
      w: 1265,
      h: 490,
    };
    const m = new Float32Array(20);
    into(was, inverse(NOW), m, 4);
    for (const place of PLACES) {
      const [x, y, deep] = seen(NOW, place);
      const at = [0, 1, 2].map(
        (r) => m[4 + r]! * x + m[8 + r]! * y + m[12 + r]! * (1 - deep) + m[16 + r]!,
      );
      const [u, v] = seen(was.vp, place);
      expect(at[0]! / at[2]!).toBeCloseTo((u * 0.5 + 0.5) * was.w + 0.31, 1);
      expect(at[1]! / at[2]!).toBeCloseTo((v * 0.5 + 0.5) * was.h - 0.22, 1);
    }
  });

  it('looks at each through another part of its points', () => {
    const all = Array.from({ length: WEAVE.past + 1 }, (_, n) => shiftOf(n));
    for (const [i, [x, y]] of all.entries()) {
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(0.5);
      for (const [u, v] of all.slice(0, i)) {
        // the picture goes on beside each point with another one
        const [a, b] = [Math.abs(x - u), Math.abs(y - v)];
        expect(Math.hypot(Math.min(a, 1 - a), Math.min(b, 1 - b))).toBeGreaterThan(0.25);
      }
    }
    expect(shiftOf(WEAVE.past + 1)).toEqual(shiftOf(0));
    // and the picture is that much aside
    const moved = aside(NOW, 0.1, -0.05);
    for (const place of PLACES) {
      const [a, b] = [seen(NOW, place), seen(moved, place)];
      expect(b[0] - a[0]).toBeCloseTo(0.1, 4);
      expect(b[1] - a[1]).toBeCloseTo(-0.05, 4);
      expect(b[2]).toBeCloseTo(a[2], 6);
    }
  });

  it('knows how far off a place is by how deep it lies', () => {
    const least = leastOf(NOW);
    const much = PLACES.map((place) => {
      const [, , deep, far] = seen(NOW, place);
      return (1 - deep + least) * far;
    });
    for (const v of much) expect(v / much[0]!).toBeCloseTo(1, 2);
  });

  it('is for screens on which nobody can tell one point from the next', () => {
    expect(shareOf(1)).toBe(0);
    expect(shareOf(2)).toBe(WEAVE.share);
    expect(shareOf(2.8125)).toBe(WEAVE.share);
  });
});
