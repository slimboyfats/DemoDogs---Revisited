import { expect, test } from 'vitest';
import { Box } from './box';
import { CUT, FOUNTAIN, planOf, SQUARE } from './streets';
import { HALF } from './track';
import { townCourse } from './town';

const course = townCourse();
const plan = planOf(course);

test('boxes know what is in them, and whether they are apart', () => {
  const b = Box.between([0, 0], [100, 100], 10);
  expect(b.off(50, 50)).toBeLessThan(0);
  expect(b.off(50, 80)).toBeGreaterThan(0);
  const [x, y] = b.at(20, 5);
  expect(b.along(x, y)).toBeCloseTo(20);
  expect(b.across(x, y)).toBeCloseTo(5);
  // corner to corner two of them that are turned are nearer than their middles tell
  expect(b.apart(new Box(50, 90, 0, 20, 20))).toBe(false);
  expect(b.apart(new Box(20, 90, 0, 20, 20))).toBe(true);
});

test('every house stands on ground of its own, clear of the road, the streets and the square', () => {
  expect(plan.lots.length).toBeGreaterThan(200);
  for (const [i, { box }] of plan.lots.entries()) {
    for (const o of plan.lots.slice(i + 1)) expect(box.apart(o.box)).toBe(true);
    for (const o of [...plan.streets, SQUARE, CUT]) expect(box.apart(o)).toBe(true);
    for (const [u, v] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      const on = course.near(...box.at(u * box.long, v * box.wide));
      if (on) expect(Math.abs(on.d)).toBeGreaterThan(HALF + 30);
    }
  }
  expect(SQUARE.off(FOUNTAIN.x, FOUNTAIN.y)).toBeLessThan(-40);
});

test('who does not race there has it without grandstands, and with no house on their own ground', () => {
  const raced = plan.lots.length;
  const own = [new Box(770, -1420, 0, 130, 130), new Box(-2370, -200, 0, 150, 150)];
  // each road has a town of its own
  const theirs = planOf(townCourse(), { raced: false, grounds: own });
  expect(plan.seats.length).toBeGreaterThan(2);
  expect(theirs.seats.length).toBe(0);
  expect(theirs.lots.length).toBeGreaterThan(200);
  for (const { box } of theirs.lots) for (const o of own) expect(box.apart(o)).toBe(true);
  expect(planOf(course) === plan).toBe(true);
  expect(plan.lots.length).toBe(raced);
});

test('the short cut leaves the road where the arrows are, comes back to it further on, and is shorter', () => {
  const [into, out] = [course.near(...CUT.at(-CUT.long, 0))!, course.near(...CUT.at(CUT.long, 0))!];
  for (const p of [into, out]) expect(Math.abs(p.d)).toBeLessThan(HALF + 60);
  expect(into.s).toBeCloseTo(plan.entry.s, 0);
  const saved = course.gap(into.s, out.s) - CUT.long * 2;
  expect(saved).toBeGreaterThan(250);
  expect(saved).toBeLessThan(600);
});
