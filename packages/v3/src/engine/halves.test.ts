import { expect, test } from 'vitest';
import type { Program } from './gl';
import { Halves, type Part } from './halves';

/** A chip that takes down which parts of what is drawn on last go where, and what is drawn. */
function chip(): { halves: Halves; said: string[] } {
  const said: string[] = [];
  let on = 0;
  const does: Readonly<Record<string, (...a: readonly number[]) => void>> = {
    copyTexSubImage3D: (_, k, x, y, page, left, up, w, h) =>
      said.push(`${on}: ${left},${up} ${w}x${h} to copy ${k} at ${x},${y} of page ${page}`),
    copyTexSubImage2D: (_, k, x, y, left, up, w, h) =>
      said.push(`${on}: ${left},${up} ${w}x${h} to copy ${k} at ${x},${y}`),
    drawArrays: () => said.push(`${on} is drawn`),
  };
  let made = 0;
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_, name: string) => {
      if (name === 'createFramebuffer') return () => ++made;
      if (name === 'bindFramebuffer') return (_kind: number, to: number) => (on = to);
      if (name.startsWith('create')) return () => ({});
      return name === name.toUpperCase() ? 0 : (does[name] ?? (() => undefined));
    },
  }) as unknown as WebGL2RenderingContext;
  const p = { use: () => p, two: () => 0, four: () => 0 } as unknown as Program;
  const programs = { half: p, row: p, tryFlat: p, tryBook: p };
  return { halves: new Halves(gl, programs, { from: 1, book: 2 }, {}), said };
}

const part = (x: number, size: number, page: number): Part => ({
  x,
  y: 0,
  w: size,
  h: size,
  to: { x: 0, y: 0, page },
});
const book = { tex: {}, unit: 2, book: true };

test('all copies of some pages are worked out in one go, side by side, and each gets to its place', () => {
  const { halves, said } = chip();
  halves.lays(halves.sheet(264, 132), [part(0, 132, 7), part(132, 132, 3)], book, 5, 'taken');
  expect(said).toEqual([
    '2: 0,0 132x132 to copy 0 at 0,0 of page 7',
    '2: 132,0 132x132 to copy 0 at 0,0 of page 3',
    '3 is drawn',
    '3 is drawn',
    '3: 0,0 66x66 to copy 1 at 0,0 of page 7',
    '3: 66,0 33x33 to copy 2 at 0,0 of page 7',
    '3: 99,0 16x16 to copy 3 at 0,0 of page 7',
    '3: 115,0 8x8 to copy 4 at 0,0 of page 7',
    '3: 132,0 66x66 to copy 1 at 0,0 of page 3',
    '3: 198,0 33x33 to copy 2 at 0,0 of page 3',
    '3: 231,0 16x16 to copy 3 at 0,0 of page 3',
    '3: 247,0 8x8 to copy 4 at 0,0 of page 3',
  ]);
});

test('those of a flat picture lie about where it lies itself', () => {
  const { halves, said } = chip();
  const to = { x: 640, y: 128, page: 0 };
  const l = [{ x: 64, y: 0, w: 128, h: 64, to }];
  halves.lays(halves.sheet(512, 64), l, { tex: {}, unit: 1, book: false }, 3, 'taken');
  expect(said).toEqual([
    '2: 64,0 128x64 to copy 0 at 640,128',
    '3 is drawn',
    '3: 64,0 64x32 to copy 1 at 320,64',
    '3: 128,0 32x16 to copy 2 at 160,32',
  ]);
});

test('where the chip takes nothing over each copy is drawn where it belongs', () => {
  const { halves, said } = chip();
  halves.lays(halves.sheet(264, 264), [part(0, 264, 1)], book, 5, 'drawn');
  // the sheet beside the places themselves, which are all drawn into by the same means
  expect(said).toEqual(['1 is drawn', '3 is drawn', ...Array<string>(4).fill('1 is drawn')]);
});
