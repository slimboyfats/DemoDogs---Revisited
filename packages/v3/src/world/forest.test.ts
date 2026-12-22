import { expect, test } from 'vitest';
import { THINGS } from '../models/things';
import { STAND } from '../models/trackside';
import { layForest, type Country, type Spot } from './forest';
import { LEVEL, Patch } from './ground';
import { forestCourse, forestGround, HALF } from './track';

const course = forestCourse();
const ground = forestGround(course);
const p = new Patch(2);
const at = (x: number, y: number): Patch => {
  ground(Math.floor(x), Math.floor(y), p);
  return p;
};
const land: Country = {
  height: (x, y) => at(x, y).height[0]! - LEVEL,
  top: (x, y) => at(x, y).top[0]!,
};
const laid = layForest(course, land);
const of = (...names: string[]): Spot[] =>
  laid.spots.filter(({ name }) => names.some((n) => name.startsWith(n)));

test('all that stands in the forest is something there is', () => {
  for (const { name } of laid.spots) expect(THINGS, name).toHaveProperty(name);
  expect(of('tree', 'pine').length).toBeGreaterThan(300);
  expect(of('stand')).toHaveLength(6);
  expect(laid.crowd.length).toBeGreaterThan(400);
});

test('the road is clear, and stands on the ground', () => {
  for (const { name, x, y, z } of laid.spots) {
    if (name.startsWith('kerb')) continue;
    const on = course.near(x, y);
    if (on) expect(Math.abs(on.d), name).toBeGreaterThan(HALF + 14);
    expect(Math.abs(z - land.height(x, y)), name).toBeLessThan(2);
  }
});

test('no tree hides the crowd from the road', () => {
  for (const s of of('stand')) {
    const front = course.near(s.x, s.y)!;
    for (const t of of('tree', 'pine')) {
      const on = course.near(t.x, t.y);
      if (!on || Math.sign(on.d) !== Math.sign(front.d)) continue;
      if (Math.abs(course.gap(front.s, on.s)) > STAND.long / 2) continue;
      expect(Math.abs(on.d)).toBeGreaterThan(Math.abs(front.d) + STAND.deep / 2);
    }
  }
});

test('laid out twice it is the same forest', () => {
  expect(layForest(course, land)).toEqual(laid);
});
