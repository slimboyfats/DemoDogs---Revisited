import { expect, test } from 'vitest';
import { LEAST, Pace, type Speed } from './pace';

/**
 * Some seconds in front of a screen that shows `hz` pictures a second, on a phone that takes `cost`
 * milliseconds a frame at a sharpness. What it is drawn at in the end, how many a second came out
 * over the last of them, and how often the sharpness changed.
 */
function plays(
  hz: number,
  cost: (scale: number) => number,
  { speed = 'auto' as Speed, scale = 0.8, seconds = 40, fixed = false } = {},
): { scale: number; rate: number; turns: number; pace: Pace } {
  const pace = new Pace(scale, speed, fixed);
  const p = 1000 / hz;
  let turns = 0;
  let last = 0;
  const from = (seconds - 5) * 1000;
  // the screen asks at its own beat, but not while more than a frame waits to be drawn
  for (let t = p, busy = 0; t < seconds * 1000; t += p) {
    if (busy - t >= p) continue;
    const ms = pace.due(t);
    if (!ms) continue;
    if (t > from) last++;
    busy = Math.max(busy, t) + cost(pace.scale);
    if (pace.frame(ms)) turns++;
  }
  return { scale: pace.scale, rate: last / 5, turns, pace };
}

test('a quick phone gets the sharpest picture, as often as its screen can show one', () => {
  const { scale, rate } = plays(120, (s) => 6 * s * s);
  expect(scale).toBe(1);
  expect(rate).toBeCloseTo(120, 0);
});

test('one that cannot keep up with a fast screen draws a steady sixty, still sharp', () => {
  const { scale, rate, turns } = plays(120, (s) => 13 * s * s);
  expect(scale).toBe(1);
  expect(rate).toBeCloseTo(60, 0);
  expect(turns).toBeLessThan(4);
});

test('a slower one gets it as sharp as it can draw in time, and is left alone then', () => {
  const { scale, rate, turns } = plays(60, (s) => 30 * s * s, { scale: 1 });
  expect(scale).toBeLessThan(0.8);
  expect(scale).toBeGreaterThan(0.55);
  expect(rate).toBeCloseTo(60, 0);
  expect(turns).toBeLessThan(6);
});

test('a phone that cannot is given the softest there is', () => {
  expect(plays(60, () => 60).scale).toBe(LEAST);
});

test('a driver who asks for as many as there are gets them, at the price of sharpness', () => {
  const { scale, rate } = plays(120, (s) => 13 * s * s, { speed: 120 });
  expect(rate).toBeCloseTo(120, 0);
  expect(scale).toBeLessThan(0.85);
});

test('and one who asks for sixty gets no more than that', () => {
  const { rate, pace } = plays(120, () => 2, { speed: 60 });
  expect(rate).toBeCloseTo(60, 0);
  expect(pace.rate).toBe(60);
  expect(pace.fast).toBe(true);
});

test('a screen in between is not brought down to half of what it does', () => {
  expect(plays(90, () => 4).rate).toBeCloseTo(90, 0);
  expect(plays(144, () => 4, { speed: 60 }).rate).toBeCloseTo(72, 0);
});

test('a sharpness set by hand is left as it is', () => {
  expect(plays(60, () => 40, { fixed: true }).scale).toBe(0.8);
});
