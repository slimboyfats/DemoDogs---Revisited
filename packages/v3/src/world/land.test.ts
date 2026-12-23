import { describe, expect, test } from 'vitest';
import type { Renderer } from '../engine/renderer';
import { Blank } from '../game/testing';
import { Pool } from '../work/pool';
import { arenaCourse } from './arena';
import { LEVEL, Patch, SQUARE } from './ground';
import { Land } from './land';
import { WORLD_NAMES, worldOf } from './worlds';

const course = arenaCourse();
const { ground } = worldOf('arena');

const land = (flat: boolean): Land =>
  new Land('arena', ground(course), new Blank() as unknown as Renderer, new Pool(), 400, flat);

describe.each(WORLD_NAMES.filter((name) => worldOf(name).flat))('%s', (name) => {
  test('is flat all over, as it says, and nothing grows on it', () => {
    const { arena, ground, course } = worldOf(name);
    const p = new Patch(SQUARE);
    const lay = ground(course());
    const { x0, y0, x1, y1 } = arena!.whole;
    for (let y = y0; y < y1; y += SQUARE * 3)
      for (let x = x0; x < x1; x += SQUARE * 3) {
        lay(x, y, p);
        expect(p.height.every((h) => h === LEVEL)).toBe(true);
        expect(p.tall.every((h) => h === 0)).toBe(true);
      }
  });
});

test('flat ground is told of as it is, whether its height is asked for first or what it is made of', () => {
  const [told, looked] = [land(true), land(false)];
  for (const l of [told, looked]) {
    l.dig({ x: 40, y: 30, z: 4, r: 17 });
    l.dig({ x: 70.5, y: 41, z: 2, r: 9 });
  }
  let low = 0;
  for (let y = -20; y < 90; y += 3)
    for (let x = -20; x < 120; x += 3) {
      const high = looked.height(x, y);
      if (high < 0) low++;
      if ((x + y) % 2) expect(told.top(x, y)).toBe(looked.top(x, y));
      expect(told.height(x, y)).toBe(high);
      expect(told.top(x, y)).toBe(looked.top(x, y));
    }
  expect(low).toBeGreaterThan(60);
  // and when the holes are filled in again
  for (const l of [told, looked]) l.heal();
  expect(told.height(40, 30)).toBe(0);
  expect(told.top(40, 30)).toBe(looked.top(40, 30));
});
