import { expect, test } from 'vitest';
import { AWAY } from './course';
import { forestCourse } from './forest';

const course = forestCourse();

test('a place beside the road is found again from where it stands', () => {
  for (let s = 0; s < course.length; s += 97)
    for (const d of [-60, -10, 0, 35, 140]) {
      const p = course.stand(s, d);
      const q = course.near(p.x, p.y)!;
      expect(q.d).toBeCloseTo(d, 0);
      expect(Math.abs(course.gap(q.s, s))).toBeLessThan(4);
    }
});

test('far from the road there is no place on it', () => {
  expect(course.near(9000, 9000)).toBeNull();
});

test('a whole stretch asked for at once is what its places are one by one', () => {
  const n = 41;
  const s = new Float32Array(n * n);
  const d = new Float32Array(n * n);
  for (const at of [0, 900, 2100, 3300, 4700]) {
    const p = course.stand(at, 90);
    const [x0, y0] = [Math.floor(p.x), Math.floor(p.y)];
    course.over(x0, y0, n, s, d);
    for (let k = 0; k < n * n; k += 7) {
      const q = course.near(x0 + (k % n) + 0.5, y0 + Math.floor(k / n) + 0.5);
      if (!q) expect(d[k]).toBe(AWAY);
      else {
        expect(Math.abs(d[k]! - q.d)).toBeLessThan(0.15);
        expect(Math.abs(course.gap(q.s, s[k]!))).toBeLessThan(2);
      }
    }
  }
});

test('the road bends as gently over the line as anywhere: the lap is closed', () => {
  const course = forestCourse();
  for (let s = -80; s < 80; s++) expect(Math.abs(course.bend(s))).toBeLessThan(0.0005);
});
