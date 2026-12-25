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
  boxes: () => [[200, 0, 0, 2, 2, 3, M.grass]],
};
const CORNER = 12;

/** Two hours of its day: the sun high up, and low on the other side. */
const SUNS = [
  [0.5, 0.4, 0.75],
  [-0.6, -0.5, 0.2],
] as const;
/** Which way a side looks, and how much of each sun gets there, of four. */
const ways = (n: number): readonly [way: number, ...lit: number[]] => [
  n & 7,
  (n >> 3) & 7,
  (n >> 6) & 7,
];

describe('the land beyond', () => {
  const { corners, order, cake } = landOf(hills, SUNS);
  const at = new DataView(corners);
  const sides = corners.byteLength / CORNER / 4;
  const place = (side: number, k: number, c: number): number =>
    at.getInt16((side * 4 + k) * CORNER + c * 2, true);

  it('has no side that nobody can see from inside', () => {
    expect(sides).toBeGreaterThan(100);
    for (let i = 0; i < sides; i++) {
      const [x, y, z, more] = [0, 1, 2, 3].map((c) => place(i, 0, c)) as [
        number,
        number,
        number,
        number,
      ];
      const [way] = ways(more);
      if (way === 0) expect(x).toBeLessThan(inner.x1);
      if (way === 1) expect(x).toBeGreaterThan(inner.x0);
      if (way === 2) expect(y).toBeLessThan(inner.y1);
      if (way === 3) expect(y).toBeGreaterThan(inner.y0);
      if (way === 4) expect(z).toBeLessThan(hills.eyes);
    }
  });

  it('is lit by each of its suns by itself, as if there were no other', () => {
    /** How much ground there is by how much of a sun it gets, whatever it is cut into. */
    const ground = (suns: typeof SUNS | readonly [(typeof SUNS)[number]], k: number): number[] => {
      const { corners } = landOf(hills, suns);
      const at = new DataView(corners);
      const all = [0, 0, 0, 0, 0];
      for (let o = 0; o < corners.byteLength; o += CORNER * 4) {
        const [way, ...lit] = ways(at.getInt16(o + 6, true));
        const [a, b] = [0, 2].map((c) => [0, 2].map((d) => at.getInt16(o + c * CORNER + d, true)));
        if (way === 4) all[lit[k]!]! += (b![0]! - a![0]!) * (b![1]! - a![1]!);
      }
      return all;
    };
    const [high, low] = [ground(SUNS, 0), ground(SUNS, 1)];
    expect(high).toEqual(ground([SUNS[0]], 0));
    expect(low).toEqual(ground([SUNS[1]], 0));
    // and where it stands low more lies in the shade
    expect(low[0]).toBeGreaterThan(high[0]!);
  });

  it('begins a little under the edge of the world, whatever the size of its blocks', () => {
    const odd = { x0: -170, y0: -90, x1: 170, y1: 90 };
    const all = landOf({ ...hills, inner: odd, boxes: () => [] }, SUNS);
    const at = new DataView(all.corners);
    const covered = (x: number, y: number): boolean => {
      for (let o = 0; o < all.corners.byteLength; o += CORNER * 4) {
        if (ways(at.getInt16(o + 6, true))[0] !== 4) continue;
        const [a, b] = [0, 2].map((k) => [0, 2].map((c) => at.getInt16(o + k * CORNER + c, true)));
        if (x > a![0]! && x < b![0]! && y > a![1]! && y < b![1]!) return true;
      }
      return false;
    };
    for (const k of [-40.5, 3.5, 61.5]) {
      expect(covered(odd.x0 - 1.5, k)).toBe(true);
      expect(covered(odd.x1 + 1.5, k)).toBe(true);
      expect(covered(k, odd.y0 - 1.5)).toBe(true);
      expect(covered(k, odd.y1 + 1.5)).toBe(true);
    }
    expect(covered(0, 0)).toBe(false);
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
