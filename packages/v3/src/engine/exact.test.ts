import { expect, test } from 'vitest';
import { atan, atan2, cos, exp, hypot, log, pow, sin, tan } from './exact';

/** Numbers of all kinds, the same each time. */
function* numbers(n: number, wide: number): Generator<number> {
  let dice = 4711;
  for (let i = 0; i < n; i++) {
    dice = (dice * 16807) % 2147483647;
    yield (dice / 2147483647 - 0.5) * 2 * wide;
  }
}

test('what comes out is what it should be', () => {
  expect(sin(Math.PI / 6)).toBeCloseTo(0.5, 15);
  expect(cos(Math.PI / 3)).toBeCloseTo(0.5, 15);
  expect(tan(Math.PI / 4)).toBeCloseTo(1, 15);
  expect(atan(1)).toBe(Math.PI / 4);
  expect(atan(1e300)).toBe(Math.PI / 2);
  expect(exp(1)).toBeCloseTo(Math.E, 15);
  expect(log(Math.E ** 3)).toBeCloseTo(3, 14);
  expect(pow(2, 0.5)).toBeCloseTo(Math.SQRT2, 14);
  expect(hypot(3, 4)).toBe(5);
  expect(hypot(2, 3, 6)).toBe(7);
});

test('every way to look has its own direction', () => {
  for (const a of numbers(500, Math.PI)) expect(atan2(sin(a) * 7, cos(a) * 7)).toBeCloseTo(a, 14);
  expect([atan2(0, 1), atan2(1, 0), atan2(0, -1), atan2(-1, 0), atan2(0, 0)]).toEqual([
    0,
    Math.PI / 2,
    Math.PI,
    -Math.PI / 2,
    0,
  ]);
});

test('the edges hold', () => {
  expect([exp(-800), exp(0), exp(800), exp(NaN)]).toEqual([0, 1, Infinity, NaN]);
  expect([log(0), log(1), log(-1), log(Infinity)]).toEqual([-Infinity, 0, NaN, Infinity]);
  expect([pow(0, 0), pow(0, 1.5), pow(5, 0), pow(-2, 0.5)]).toEqual([1, 0, 1, NaN]);
  expect(pow(-2, 5)).toBeCloseTo(-32, 12);
  expect([sin(Infinity), cos(NaN)]).toEqual([NaN, NaN]);
});

test('they are what everything here is worked out with', () => {
  expect([Math.sin, Math.atan2, Math.hypot]).toEqual([sin, atan2, hypot]);
});

test('they are the same on every phone, down to the last digit', () => {
  // this number came out of the browser engines of an Android phone and of an iPhone
  let all = 0x811c9dc5;
  const digits = new Float64Array(1);
  const halves = new Uint32Array(digits.buffer);
  for (const x of numbers(20000, 30))
    for (const n of [
      sin(x),
      cos(x * 40),
      tan(x),
      atan(x),
      atan2(x, 7 - x),
      exp(x),
      log(Math.abs(x)),
      pow(Math.abs(x), 1.4),
      hypot(x, 3 - x, x * x),
    ]) {
      digits[0] = n;
      for (const h of halves) all = Math.imul(all ^ h, 0x01000193) >>> 0;
    }
  expect(all.toString(16)).toBe('f196be8c');
});
