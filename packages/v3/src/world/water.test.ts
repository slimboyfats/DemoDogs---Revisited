import { expect, test } from 'vitest';
import { DRY, SURFACE } from '../engine/water';
import { FOREST_WATERS, forestCourse, forestGround } from './forest';
import { buildSquare, LEVEL, SQUARE } from './ground';
import { Reaches, Under, Waters } from './water';

const pond = new Waters([{ x: 0, y: 0, r: 100 }], []);

test('it gets no shore as round as it was drawn, but one all round', () => {
  expect(pond.inside(0, 0)).toBeGreaterThan(70);
  expect(pond.inside(400, 0)).toBeLessThan(-40);
  const shore = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    let r = 0;
    while (pond.inside(Math.cos(a) * r, Math.sin(a) * r) > 0) r++;
    return r;
  });
  expect(Math.min(...shore)).toBeGreaterThan(80);
  expect(Math.max(...shore)).toBeLessThan(125);
  expect(Math.max(...shore) - Math.min(...shore)).toBeGreaterThan(5);
});

test('a place is as far in whichever stretch it is looked over with', () => {
  const r = new Reaches(16);
  pond.over(60, -8, 16, r);
  for (const [i, j] of [
    [0, 0],
    [15, 3],
    [7, 12],
  ] as const)
    expect(r.inside[i + j * 16]).toBe(Math.fround(pond.inside(60 + i, -8 + j)));
});

test('a stream says how far down it one is, and goes over into a lake without a corner', () => {
  const w = new Waters(
    [{ x: 0, y: 0, r: 90 }],
    [
      [
        [60, 0, 20],
        [300, 0, 20],
        [500, 60, 24],
      ],
    ],
  );
  const r = new Reaches(1);
  let last = -1;
  for (let x = 160; x < 460; x += 20) {
    w.over(x, x < 300 ? 0 : Math.round((x - 300) * 0.3), 1, r);
    expect(r.inside[0]).toBeGreaterThan(0);
    expect(r.along[0]).toBeGreaterThan(last);
    last = r.along[0]!;
  }
  w.over(0, 0, 1, r);
  expect(r.runs[0]).toBe(0);
  w.over(260, 0, 1, r);
  expect(r.runs[0]).toBe(1);
});

test('a sheet of water lies over a square just where the ground is lower than it stands', () => {
  const [x, y] = [-2068, -905];
  const [a, b] = [Math.floor(x / SQUARE), Math.floor(y / SQUARE)];
  const ground = forestGround(forestCourse());
  const { mesh, heights } = buildSquare(ground, a, b, [], FOREST_WATERS);
  const glass = mesh!.glass!;
  const [place, size] = glass.quads as unknown as [number, number];
  const [x0, y0] = [place & 1023, (place >> 10) & 1023];
  const [long, wide] = [size & 1023, (size >> 10) & 1023];
  let wet = 0;
  for (let j = 0; j < wide; j++)
    for (let i = 0; i < long; i++) {
      const there = glass.faces[(i + j * long) * 4 + 3] !== DRY;
      const h = heights[x0 + i + (y0 + j) * SQUARE]!;
      if (there) expect(h).toBeLessThan(LEVEL + SURFACE);
      wet += Number(there);
    }
  expect(wet).toBeGreaterThan(SQUARE * SQUARE * 0.5);
  // and there is none on dry land
  expect(buildSquare(ground, 0, 0, [], FOREST_WATERS).mesh!.glass).toBeUndefined();
});

test('under ice there is water in every hole, and none to be seen anywhere else', () => {
  const ground = forestGround(forestCourse());
  const [a, b] = [-20, 14];
  const [x, y] = [(a + 0.5) * SQUARE, (b + 0.5) * SQUARE];
  const wets = (digs: Parameters<typeof buildSquare>[3]): number => {
    const { glass } = buildSquare(ground, a, b, digs, new Under()).mesh!;
    return glass ? glass.faces.reduce((n, v, k) => n + Number(k % 4 === 3 && v !== DRY), 0) : 0;
  };
  expect(wets([])).toBe(0);
  const some = wets([{ x, y, z: LEVEL, r: 20, cold: true }]);
  expect(some).toBeGreaterThan(300);
  expect(some).toBeLessThan(Math.PI * 20 * 20);
});
