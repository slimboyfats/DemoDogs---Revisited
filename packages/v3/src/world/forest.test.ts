import { expect, test } from 'vitest';
import { THINGS } from '../models/things';
import { forestCourse, forestGround, layForest } from './forest';
import { LEVEL, Patch } from './ground';

import type { Lie, Spot } from './yard';

const course = forestCourse();
const ground = forestGround(course);
const p = new Patch(2);
const at = (x: number, y: number): Patch => {
  ground(Math.floor(x), Math.floor(y), p);
  return p;
};
const land: Lie = {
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
