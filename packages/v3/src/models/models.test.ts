import { expect, test } from 'vitest';
import { M } from '../engine/materials';
import { car } from './car';
import { figure, type Vehicle } from './kit';
import { mech } from './mech';
import { tank } from './tank';

/** Material numbers run from 1 up. */
const MOST = Math.max(...Object.values(M)) + 1;

const all: Vehicle[] = [
  car({ paint: M.red, dark: M.redDark, stripe: M.black, number: 7 }),
  tank(),
  mech(),
];

for (const v of all) {
  test(`${v.name}: every part has blocks, of materials there are, and hangs on one before it`, () => {
    const before = new Set<string>();
    for (const p of v.parts) {
      expect(p.vol.count(), p.name).toBeGreaterThan(0);
      expect(Math.max(...p.vol.cells), p.name).toBeLessThan(MOST);
      if (p.on) expect(before.has(p.on), `${p.name} on ${p.on}`).toBe(true);
      expect(before.has(p.name), p.name).toBe(false);
      before.add(p.name);
      // the engine packs a block's place in ten bits an axis
      expect(Math.max(p.vol.sx, p.vol.sy, p.vol.sz)).toBeLessThan(1024);
    }
  });

  test(`${v.name}: a dog sits in it`, () => {
    expect(v.parts.some((p) => p.name === 'dog')).toBe(true);
  });
}

test('a car built twice is the same car', () => {
  const again = car({ paint: M.red, dark: M.redDark, stripe: M.black, number: 7 });
  expect(again.parts[0]!.vol.cells).toEqual(all[0]!.parts[0]!.vol.cells);
});

test('a car is slab-sided the same left and right, but for knocks and the hatch', () => {
  const body = all[0]!.parts[0]!.vol;
  let odd = 0;
  for (let z = 0; z < 15; z++)
    for (let y = 0; y < body.sy; y++)
      for (let x = 0; x < body.sx; x++)
        if (!body.get(x, y, z) !== !body.get(x, body.sy - 1 - y, z)) odd++;
  expect(odd).toBe(0);
});

test('figures are drawn from their top left', () => {
  expect(figure(7, 0, 0)).toBe(true);
  expect(figure(7, 0, 4)).toBe(false);
  expect(figure(7, 2, 4)).toBe(true);
  expect(figure(7, 3, 0)).toBe(false);
});
