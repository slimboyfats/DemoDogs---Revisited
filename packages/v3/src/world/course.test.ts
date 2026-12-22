import { expect, test } from 'vitest';
import { bendCourse, HALF, racing } from './bend';
import { turn } from './course';

const course = bendCourse();

test('a place beside the road is found again from where it stands', () => {
  for (let s = 100; s < course.length - 100; s += 97)
    for (const d of [-60, -10, 0, 35, 140]) {
      const p = course.stand(s, d);
      const q = course.near(p.x, p.y)!;
      expect(q.d).toBeCloseTo(d, 0);
      expect(Math.abs(q.s - s)).toBeLessThan(3);
    }
});

test('far from the road there is no place on it', () => {
  expect(course.near(5000, 5000)).toBeNull();
});

test('the road never kinks: its way turns evenly from step to step', () => {
  let last = course.stand(0).a;
  for (let s = 8; s < course.length; s += 8) {
    const { a } = course.stand(s);
    expect(Math.abs(turn(last, a))).toBeLessThan(0.045);
    last = a;
  }
});

test('the racing line stays on the road', () => {
  for (let s = 0; s < course.length; s += 10) expect(Math.abs(racing(s))).toBeLessThan(HALF - 20);
});
