import { describe, expect, test } from 'vitest';
import { about } from '../engine/area';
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

test('no builder looks at level ground twice, whatever was dug there meanwhile', () => {
  const builder = new Slow();
  const pool = new Pool([builder as unknown as Worker]);
  const r = new Blank();
  const l = new Land('arena', ground(course), r as unknown as Renderer, pool, 130, () => LEVEL);
  /** How many jobs it is to be there, and to have them all done. */
  const jobs = (x: number): number => {
    l.want(about(x, 0, 130), x, 0, { at: [x, 0, 0], away: 60, heading: 0 });
    let n = 0;
    for (; pool.load; n++) builder.works();
    return n;
  };
  expect(jobs(0)).toBeGreaterThan(8);
  expect(r.held).toBe(1);
  const soil = l.soil(0, 0)!;
  const hole = l.dig({ x: 30, y: 30, z: 2, r: 12 });
  expect(jobs(0)).toBe(1);
  expect([l.soil(0, 0) === soil, l.height(30, 30) < -6, r.held]).toEqual([false, true, 2]);
  // it is filled in again, and nobody is asked
  l.swap(hole, null);
  expect(pool.load).toBe(0);
  expect([l.soil(0, 0) === soil, l.height(30, 30), r.held]).toEqual([true, 0, 1]);
  // somewhere else for a while and back again
  expect(jobs(1500)).toBeGreaterThan(8);
  expect(jobs(0)).toBe(0);
});

test('a world one leaves gives its lists back, and level ground elsewhere is still told of', () => {
  const [left, stays] = [land(() => LEVEL), land(() => LEVEL)];
  left.dig({ x: 40, y: 30, z: 4, r: 17 });
  expect([left.height(40, 30) < 0, left.height(400, 30), stays.height(400, 30)]).toEqual([
    true,
    0,
    0,
  ]);
  const before = left.top(400, 30);
  left.leave();
  // (all squares that are level share one list of heights)
  expect([stays.height(400, 30), stays.height(-300, 200)]).toEqual([0, 0]);
  // whoever asks once more all the same hears how it was before anybody was there
  expect([left.height(40, 30), left.top(400, 30)]).toEqual([0, before]);
});

test('a new hole has the ground made anew where it is, and not all over its square', () => {
  const r = new Blank();
  const told: { x0: number; y0: number; x1: number; y1: number }[] = [];
  Object.assign(r.kept, { spoil: (a: (typeof told)[number]) => told.push(a) });
  const l = new Land(
    'arena',
    ground(course),
    r as unknown as Renderer,
    new Pool(),
    130,
    () => LEVEL,
  );
  l.want(about(100, 100, 130), 100, 100, { at: [100, 100, 0], away: 60, heading: 0 });
  told.length = 0;
  const first = l.dig({ x: 90, y: 100, z: 4, r: 6 });
  expect(told).toHaveLength(1);
  const [a] = told;
  expect(a!.x0).toBeLessThan(90 - 10);
  expect(a!.x1).toBeGreaterThan(90 + 10);
  expect((a!.x1 - a!.x0) * (a!.y1 - a!.y0)).toBeLessThan(32 * 32);
  // the next one leaves the first alone, and one that is filled in is seen to where it was
  l.dig({ x: 115, y: 75, z: 4, r: 3 });
  expect(told).toHaveLength(2);
  expect(told[1]!.x0).toBeGreaterThan(100);
  l.swap(first, null);
  expect(told).toHaveLength(3);
  expect(told[2]).toEqual(a);
});
