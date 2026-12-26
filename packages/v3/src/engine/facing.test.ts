import { expect, test } from 'vitest';
import { facing, lit, ORDER, sidesOf, stretches, TOPS } from './facing';
import { DIRS, meshFiner, meshVolume, wayOf } from './mesher';
import { Volume } from './volume';

const square = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const names = (bits: number): string =>
  ORDER.filter((_, i) => bits & (1 << i))
    .map((d) => `${DIRS[d].sign > 0 ? '+' : '-'}${'xyz'[DIRS[d].axis]}`)
    .join(' ');

test('a mesh keeps its rectangles one direction after another', () => {
  const v = new Volume(6, 5, 4);
  for (let i = 0; i < v.cells.length; i += 3) v.cells[i] = 1;
  // (as it is from afar as well)
  for (const { quads, quadCount } of [meshVolume(v), meshFiner(v, v.halved())]) {
    const sides = sidesOf(quads);
    expect(sides.at(-1)).toBe(quadCount);
    ORDER.forEach((dir, i) => {
      for (let q = sides[i]!; q < sides[i + 1]!; q++) expect(wayOf(quads[q * 4 + 1]!)).toBe(dir);
    });
  }
});

test('from up in the south one sees the top, the south and the nearer flank', () => {
  expect(names(facing(square, 0, [10, 10, 5], 200, -400, 450))).toBe('+z -y +x');
  expect(names(facing(square, 0, [10, 10, 5], -200, -400, 450))).toBe('+z -y -x');
  // right above it no side can be ruled out: faces inside it may show
  expect(names(facing(square, 0, [10, 10, 5], 0, 0, 450))).toBe('+z -y +x -x +y');
});

test('the tops come first of all, and can be drawn by themselves', () => {
  expect(names(TOPS)).toBe('+z');
  expect(ORDER[0]).toBe(4);
});

test('a thing that is turned shows its other sides', () => {
  const round = [-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0];
  expect(names(facing(round, 0, [10, 10, 5], 200, -400, 450))).toBe('+z -x +y');
  expect(names(lit(round, 0, 0.4, -0.5, 0.7))).toBe('+z -x +y');
  expect(names(lit(square, 0, 0, 0, 1))).toBe('+z');
});

test('what lies together is drawn together, and a gap with it if that saves a run', () => {
  const said = (sides: number[], bits: number, long = 32): number[][] => {
    const out = new Int32Array(8);
    const n = stretches(sides, bits, out, long);
    return Array.from({ length: n }, (_, i) => [out[i * 2]!, out[i * 2 + 1]!]);
  };
  expect(said([0, 10, 30, 60, 100, 150, 210], 0b000111)).toEqual([[0, 60]]);
  expect(said([0, 900, 930, 960, 1900, 1950, 2110], 0b010001)).toEqual([
    [0, 900],
    [1900, 50],
  ]);
  // two of ten and fifteen with five in between are one run, but not with fifty of them
  expect(said([0, 10, 15, 30, 30, 30, 30], 0b000101)).toEqual([[0, 30]]);
  expect(said([0, 10, 60, 75, 75, 75, 75], 0b000101)).toEqual([
    [0, 10],
    [60, 15],
  ]);
  // where nothing else may be drawn, nothing is
  expect(said([0, 10, 11, 30, 30, 30, 30], 0b000101, 1)).toEqual([
    [0, 10],
    [11, 19],
  ]);
  expect(said([0, 0, 0, 0, 0, 0, 0], 63)).toEqual([]);
});
