import { expect, test } from 'vitest';
import { M } from '../engine/materials';
import type { Mesh } from '../engine/mesher';
import { PAD } from '../engine/painter';
import { inFull } from '../engine/soil';
import {
  buildSquare,
  DEEP,
  LEVEL,
  Patch,
  reachOf,
  sheetAt,
  SQUARE,
  takeOut,
  type Dig,
  type Ground,
} from './ground';
import { FOREST_WATERS, forestCourse, forestGround } from './forest';
import { HALF } from './track';

const course = forestCourse();
const ground = forestGround(course);
const line = course.stand(700);
/** A square with a piece of the road in it, and one with none. */
const [A, B] = [Math.floor(line.x / SQUARE), Math.floor((line.y + HALF) / SQUARE)];
const MEADOW = [A, B + 4] as const;

/** How high a column of a square stands: a level one says that once for all of them. */
const highOf = (heights: Uint8Array, k: number): number => heights[heights.length > 1 ? k : 0]!;

/** How high the picture of each column reaches, by its tops, and what is on it. */
function tops({ quads, quadCount, faces }: Mesh): { high: Uint8Array; made: Uint8Array } {
  const high = new Uint8Array(SQUARE * SQUARE);
  const made = new Uint8Array(SQUARE * SQUARE);
  for (let q = 0; q < quadCount * 4; q += 4) {
    if (quads[q + 1]! >>> 20 !== 4) continue;
    const [x, y, z] = [quads[q]! & 1023, (quads[q]! >> 10) & 1023, quads[q]! >>> 20];
    const [w, h] = [quads[q + 1]! & 1023, (quads[q + 1]! >> 10) & 1023];
    for (let i = 0; i < w * h; i++) {
      const k = x + (i % w) + (y + Math.floor(i / w)) * SQUARE;
      if (z < high[k]!) continue;
      expect(z).not.toBe(high[k]! - 1);
      high[k] = z + 1;
      made[k] = faces[(quads[q + 2]! + i) * 4]!;
    }
  }
  return { high, made };
}

test('the picture of a square is as high as the ground is, everywhere', () => {
  for (const [a, b] of [[A, B], MEADOW] as const) {
    const p = new Patch(SQUARE);
    ground(a * SQUARE, b * SQUARE, p);
    const square = buildSquare(ground, a, b, []);
    const { mesh, heights } = square;
    const soil = inFull(square.soil);
    const { high, made } = tops(mesh!);
    const wide = SQUARE + PAD * 2;
    let grown = 0;
    for (let k = 0; k < high.length; k++) {
      expect(highOf(heights, k)).toBe(p.height[k]);
      expect(p.height[k]).toBeGreaterThan(0);
      expect(high[k]).toBe(p.height[k]);
      expect(made[k]).toBe(p.top[k]);
      // the blades and flowers are only painted on: the painter is told how high each of them is
      const at = ((k % SQUARE) + PAD + (((k / SQUARE) | 0) + PAD) * wide) * 4;
      expect(soil[at]).toBe(p.top[k]);
      expect(soil[at + 1]! >> 4).toBe(p.tall[k]);
      expect(soil[at + 2]).toBe(p.height[k]);
      grown = Math.max(grown, p.tall[k]!);
    }
    expect(soil[3]).toBeGreaterThanOrEqual(grown);
    // a few hundred rectangles, not one a column
    expect(mesh!.quadCount).toBeLessThan(900);
  }
});

test('a place is as high whichever piece of country it is worked out with', () => {
  const bit = new Patch(8);
  for (const [a, b] of [[A, B], MEADOW, [A - 2, B - 1]] as const) {
    const { heights } = buildSquare(ground, a, b, []);
    for (const [u, v] of [
      [0, 0],
      [24, 40],
      [56, 56],
    ] as const) {
      ground(a * SQUARE + u, b * SQUARE + v, bit);
      const there = Uint8Array.from(bit.height, (_, k) =>
        highOf(heights, u + (k % 8) + (v + (k >> 3)) * SQUARE),
      );
      expect(bit.height).toEqual(there);
    }
  }
});

test('the road is flat, and lies at the level the wheels are told of, but where a brook goes over it', () => {
  const p = new Patch(8);
  let wet = 0;
  for (let s = 0; s < course.length; s += 65) {
    const at = course.stand(s, 20);
    ground(Math.floor(at.x), Math.floor(at.y), p);
    const dips = p.height.some((h) => h !== LEVEL);
    if (!dips) continue;
    wet++;
    // it goes down gently, and never so far that one would have to swim
    expect(FOREST_WATERS.inside(at.x, at.y)).toBeGreaterThan(-24);
    expect(Math.min(...p.height)).toBeGreaterThanOrEqual(LEVEL - 5);
    expect(Math.max(...p.height)).toBeLessThanOrEqual(LEVEL);
    expect(Math.max(...p.height) - Math.min(...p.height)).toBeLessThan(4);
  }
  expect(wet).toBeGreaterThan(1);
  expect(wet).toBeLessThan(6);
});

test('a hole is as deep to a wheel as it is in the picture, and burnt round its edge', () => {
  const digs: Dig[] = [
    { x: A * SQUARE + 20, y: B * SQUARE + 30, z: 4, r: 15 },
    { x: A * SQUARE + 60, y: B * SQUARE + 40, z: 2, r: 12 },
  ];
  const { mesh, heights } = buildSquare(ground, A, B, digs);
  const { high } = tops(mesh!);
  // the wheels ask about a bit of a square at a time
  const p = new Patch(8);
  let lowest = DEEP;
  let burnt = 0;
  for (let v = 0; v < SQUARE; v += 8)
    for (let u = 0; u < SQUARE; u += 8) {
      const [x0, y0] = [A * SQUARE + u, B * SQUARE + v];
      ground(x0, y0, p);
      p.whole.set(p.height);
      takeOut(p, x0, y0, digs);
      for (let k = 0; k < 64; k++) {
        const at = u + (k % 8) + (v + (k >> 3)) * SQUARE;
        expect(heights[at]).toBe(p.height[k]);
        expect(high[at]).toBe(p.height[k]);
        lowest = Math.min(lowest, p.height[k]!);
        if (p.top[k] === M.char || p.top[k] === M.ash) burnt++;
      }
    }
  expect(LEVEL - lowest).toBeGreaterThan(8);
  expect(burnt).toBeGreaterThan(300);
});

test('a hole in ice has white cracks about it that run far out, and no soot', () => {
  const [x0, y0, n] = [A * SQUARE, (B + 4) * SQUARE, SQUARE * 2];
  const hole = { x: x0 + n / 2, y: y0 + n / 2, z: LEVEL, r: 20 };
  const made = (cold: boolean): { white: number; black: number; far: number } => {
    const p = new Patch(n);
    ground(x0, y0, p);
    p.whole.set(p.height);
    takeOut(p, x0, y0, [{ ...hole, cold }]);
    let [white, black, far] = [0, 0, 0];
    for (let k = 0; k < n * n; k++) {
      if (p.top[k] === M.char || p.top[k] === M.ash) black++;
      if (p.top[k] !== M.iceWhite && p.top[k] !== M.snowShade) continue;
      white++;
      far = Math.max(far, Math.hypot((k % n) + 0.5 - n / 2, Math.floor(k / n) + 0.5 - n / 2));
    }
    return { white, black, far };
  };
  expect(made(false).white).toBe(0);
  expect(made(false).black).toBeGreaterThan(300);
  const { white, black, far } = made(true);
  expect(black).toBe(0);
  // lines, and not a white round
  expect(white).toBeGreaterThan(300);
  expect(white).toBeLessThan(Math.PI * far * far * 0.45);
  expect(far / hole.r).toBeGreaterThan(1.8);
  expect(far).toBeLessThan(reachOf({ ...hole, cold: true }) + 1);
});

test('a level square seen from every side has no picture of its own, but a sheet as high', () => {
  const level: Ground = (_x, _y, p) => {
    p.height.fill(9);
    p.top.fill(M.steel);
    p.tall.fill(0);
  };
  const { mesh, heights, tops: on } = buildSquare(level, 0, 0, [], null, true);
  expect([mesh, on, [...heights]]).toEqual([null, null, [9]]);
  // that is laid the way its picture would be, and a hole in it has one
  const sheet = sheetAt(9);
  const own = buildSquare(level, 0, 0, []).mesh!;
  expect([sheet.quads, sheet.quadCount, sheet.size]).toEqual([own.quads, 1, own.size]);
  expect(sheet.faces.length).toBe(own.faces.length);
  expect(buildSquare(level, 0, 0, [{ x: 30, y: 30, z: 0, r: 9 }], null, true).mesh).not.toBeNull();
});
