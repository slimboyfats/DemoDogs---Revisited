import { describe, expect, test } from 'vitest';
import type { Renderer } from '../engine/renderer';
import { Blank, Slow } from '../game/testing';
import { Pool } from '../work/pool';
import { arenaCourse } from './arena';
import { SURFACE } from '../engine/water';
import { HIGHEST, LEVEL, Patch, SQUARE, type Lies } from './ground';
import { Land } from './land';
import { WORLD_NAMES, worldOf } from './worlds';

const course = arenaCourse();
const { ground } = worldOf('arena');

const land = (lies?: Lies): Land =>
  new Land('arena', ground(course), new Blank() as unknown as Renderer, new Pool(), 400, lies);

describe.each(WORLD_NAMES.filter((name) => worldOf(name).lies))('%s', (name) => {
  test('is as high everywhere as it says, and nothing grows on it', () => {
    const { arena, ground, course, lies } = worldOf(name);
    const p = new Patch(SQUARE);
    const lay = ground(course());
    const { x0, y0, x1, y1 } = arena!.whole;
    for (let y = y0; y < y1; y += SQUARE * 3)
      for (let x = x0; x < x1; x += SQUARE * 3) {
        lay(x, y, p);
        expect(
          p.height.every((h, k) => h === lies!(x + (k % SQUARE), y + Math.floor(k / SQUARE))),
        ).toBe(true);
        expect(p.tall.every((h) => h === 0)).toBe(true);
        // what flies over that does not ask (game/scrap.ts)
        expect(p.height.every((h) => h <= LEVEL + HIGHEST)).toBe(true);
      }
  });
});

test('no water stands over it', () => {
  expect(SURFACE).toBeLessThan(HIGHEST);
});

test('flat ground is told of as it is, whether its height is asked for first or what it is made of', () => {
  const [told, looked] = [land(() => LEVEL), land()];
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

test('the ground one is to be at all of a sudden is built before one is there', () => {
  const builder = new Slow();
  const pool = new Pool([builder as unknown as Worker]);
  const l = new Land('arena', ground(course), new Blank() as unknown as Renderer, pool, 130);
  expect(l.soil(12, 1)).toBeNull();
  l.expects(800, 100, worldOf('arena').arena!.whole);
  while (pool.load) builder.works();
  expect(l.soil(12, 1)).not.toBeNull();
  expect(l.soil(0, 1)).toBeNull();
});
