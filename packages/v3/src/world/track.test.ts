import { expect, test } from 'vitest';
import { turn } from './course';
import { DEEP, left, LEVEL, SQUARE, squareVolume, type Column } from './ground';
import { forestCourse, forestGround, HALF, racingLine } from './track';

const course = forestCourse();
const ground = forestGround(course);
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

test('the ground is solid from its top down to the bottom of the deepest hole', () => {
  const v = squareVolume(ground, 2, -4, [{ x: 160, y: -220, z: 3, r: 16 }]);
  for (let y = 0; y < v.sy; y += 3)
    for (let x = 0; x < v.sx; x += 5) {
      let z = DEEP;
      while (z > 0 && !v.get(x, y, z - 1)) z--;
      expect(z).toBeGreaterThan(0);
      for (let k = 0; k < z; k++) expect(v.get(x, y, k)).toBeGreaterThan(0);
    }
});

test('a hole is as deep to a wheel as it is in the picture', () => {
  const digs = [{ x: 20, y: 10, z: 4, r: 15 }];
  const v = squareVolume(ground, 0, 0, digs, 0);
  const c: Column = { height: 0, top: 0, under: 0, deep: 0, crust: 0 };
  let lowest = LEVEL;
  for (let y = 0; y < 30; y++)
    for (let x = 0; x < SQUARE; x++) {
      ground(x + 0.5, y + 0.5, c);
      const h = left(digs, x + 0.5, y + 0.5, Math.round(c.height));
      expect(v.get(x, y, h - 1)).toBeGreaterThan(0);
      expect(v.get(x, y, h)).toBe(0);
      lowest = Math.min(lowest, h);
    }
  expect(LEVEL - lowest).toBeGreaterThan(8);
});

test('the road bends as gently over the line as anywhere: the lap is closed', () => {
  const course = forestCourse();
  for (let s = -80; s < 80; s++) expect(Math.abs(course.bend(s))).toBeLessThan(0.0005);
});
