import { expect, test } from 'vitest';
import { Flashes } from './flashes';
import type { Laid } from './yard';

const crowd = Array.from({ length: 600 }, (_, i) => ({
  ...{ look: 0, x: i * 9, y: 400, z: 20, a: 0, own: 0.5 },
}));
const laid = (l: Partial<Laid>): Laid => ({ spots: [], crowd: [], poles: [], ...l }) as Laid;

/** Where there are flashes at a time. */
function flashes(f: Flashes, t: number, cheer: number, sees = true): number[] {
  const l: number[] = [];
  const add = (...[x, , , , turn]: number[]): void => {
    if (turn) l.push(x!);
  };
  f.draw({ sees: () => sees, halos: { add } } as never, t, cheer, 0, 0);
  return l;
}

test('somebody takes a picture now and then, and some more do when there is something to see', () => {
  const f = new Flashes(laid({ crowd }));
  const [calm, wild] = [0, 1].map((c) => {
    let n = 0;
    for (let t = 0; t < 4; t += 0.05) n += flashes(f, t, c).length;
    return n / 80;
  });
  expect(calm).toBeGreaterThan(0);
  expect(calm).toBeLessThan(3);
  expect(wild).toBeGreaterThan(calm! * 2);
  // a wall of lights is what one looks at, and not what they take pictures of
  expect(wild).toBeLessThan(600 * 0.01);
});

test('they are where somebody sits, the same at the same time and others a moment later', () => {
  const f = new Flashes(laid({ crowd }));
  const now = flashes(f, 2, 1);
  for (const x of now) expect(x % 9).toBe(0);
  expect(flashes(f, 2, 1)).toEqual(now);
  expect(flashes(f, 2.5, 1)).not.toEqual(now);
  expect(flashes(f, 2, 1, false)).toEqual([]);
});

test('where nobody watches there are none', () => {
  expect(flashes(new Flashes(laid({})), 1, 1)).toEqual([]);
});

test('those on a tier have cameras too', () => {
  const scenery = [{ name: 'tier-top-blue', x: 5000, y: 0, z: 0, a: 0 }];
  const l = Array.from({ length: 40 }, (_, i) => flashes(new Flashes(laid({ scenery })), i, 1));
  const all = l.flat();
  expect(all.length).toBeGreaterThan(5);
  for (const x of all) expect(Math.abs(x - 5000)).toBeLessThan(110);
});
