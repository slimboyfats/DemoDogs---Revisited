import { expect, test } from 'vitest';
import type { Program } from './gl';
import { Halves } from './halves';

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

test('all copies of a page are worked out in one go, side by side, and each gets to its place', () => {
  const { halves, said } = chip();
  const into = { tex: {}, unit: 2, x: 0, y: 0, page: 7 };
  halves.page(into, 132, 5, 'taken');
  expect(said).toEqual([
    '2: 0,0 132x132 to copy 0 at 0,0 of page 7',
    '3 is drawn',
    '3: 0,0 66x66 to copy 1 at 0,0 of page 7',
    '3: 66,0 33x33 to copy 2 at 0,0 of page 7',
    '3: 99,0 16x16 to copy 3 at 0,0 of page 7',
    '3: 115,0 8x8 to copy 4 at 0,0 of page 7',
  ]);
});

test('where the chip takes nothing over each copy is drawn where it belongs', () => {
  const { halves, said } = chip();
  halves.page({ tex: {}, unit: 2, x: 0, y: 0, page: 1 }, 264, 5, 'drawn');
  // the sheet beside the places themselves, which are all drawn into by the same means
  expect(said).toEqual(['1 is drawn', '3 is drawn', ...Array<string>(4).fill('1 is drawn')]);
});
