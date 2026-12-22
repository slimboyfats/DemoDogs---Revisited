import { expect, test } from 'vitest';
import { AWAY, turn } from './course';
import { forestCourse, HALF, racingLine } from './track';

const course = forestCourse();
const racing = racingLine(course);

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

test('the road goes once round and never kinks', () => {
  let last = course.stand(-8).a;
  let round = 0;
  for (let s = 0; s < course.length; s += 8) {
    const { a } = course.stand(s);
    expect(Math.abs(turn(last, a))).toBeLessThan(0.045);
    round += turn(last, a);
    last = a;
  }
  expect(round).toBeCloseTo(-Math.PI * 2, 1);
});

test('no two stretches of the road come near one another', () => {
  for (let s = 0; s < course.length; s += 60) {
    const p = course.stand(s);
    for (let t = 0; t < course.length; t += 60) {
      if (Math.abs(course.gap(s, t)) < 700) continue;
      const q = course.stand(t);
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(420);
    }
  }
});

test('the racing line stays on the road and moves over gently', () => {
  for (let s = 0; s < course.length; s += 10) {
    expect(Math.abs(racing(s))).toBeLessThan(HALF - 20);
    expect(Math.abs(racing(s + 10) - racing(s))).toBeLessThan(5);
  }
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
