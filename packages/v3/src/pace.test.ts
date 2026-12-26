import { expect, test } from 'vitest';
import { LEAST, Pace, WORTH, type Speed } from './pace';

/** What it had come to with one of the pictures. */
interface Seen {
  readonly t: number;
  readonly rate: number;
  readonly scale: number;
  readonly spare: number;
}

/**
 * Some seconds in front of a screen that shows `hz` pictures a second, on a phone whose chip takes
 * `cost` milliseconds a picture at a sharpness and whose page is at work for `own`. How sharp it is
 * drawn in the end, how many a second came out over the last of them, the longest step from one
 * sharpness to the next, how often it got less sharp, and how it was with each picture.
 */
function plays(
  hz: number,
  cost: (scale: number, t: number) => number,
  {
    speed = 'auto' as Speed,
    scale = 0.8,
    seconds = 60,
    fixed = false,
    own = (t: number): number => 2 + 0 * t,
  } = {},
): {
  scale: number;
  rate: number;
  jump: number;
  falls: number;
  pace: Pace;
  seen: readonly Seen[];
} {
  const pace = new Pace(scale, speed, fixed);
  const p = 1000 / hz;
  const seen: Seen[] = [];
  let [last, jump, falls, worked] = [0, 0, 0, 0];
  const from = (seconds - 5) * 1000;
  // the screen asks at its own beat, but not while the page is busy or more than one picture waits
  for (let t = p, chip = 0, page = 0; t < seconds * 1000; t += p) {
    if (page > t || chip - t >= p) continue;
    const ms = pace.due(t);
    if (!ms) continue;
    if (t > from) last++;
    const was = pace.scale;
    pace.frame(ms, worked);
    jump = Math.max(jump, Math.abs(pace.scale - was));
    if (pace.scale < was) falls++;
    seen.push({ t, rate: pace.rate, scale: pace.scale, spare: pace.spare });
    worked = own(t);
    page = t + worked;
    chip = Math.max(chip, page) + cost(pace.scale, t);
  }
  return { scale: pace.scale, rate: last / 5, jump, falls, pace, seen };
}

/** The first picture from a moment on with which something is so. */
const first = (l: readonly Seen[], from: number, is: (s: Seen) => boolean): number =>
  (l.find((s) => s.t >= from && is(s))?.t ?? Infinity) - from;

test('a quick phone gets the sharpest picture, as often as its screen can show one', () => {
  const { scale, rate } = plays(120, (s) => 5 * s * s);
  expect(scale).toBe(1);
  expect(rate).toBeCloseTo(120, 0);
});

test('one that can nearly keep up with a fast screen is drawn a little less sharp for it', () => {
  const { scale, rate, falls } = plays(120, (s) => 9 * s * s, { seconds: 90 });
  expect(rate).toBeGreaterThan(117);
  expect(scale).toBeGreaterThan(WORTH);
  expect(scale).toBeLessThan(1);
  expect(falls).toBeLessThan(9);
});

test('one that cannot draws a steady sixty, as sharp as before', () => {
  const { scale, rate } = plays(120, (s) => 5 + 10 * s * s);
  expect(scale).toBe(1);
  expect(rate).toBeCloseTo(60, 0);
});

test('a slower one gets it as sharp as it can draw in time, and is left alone then', () => {
  const { scale, rate, falls, jump } = plays(60, (s) => 30 * s * s, { scale: 1, seconds: 120 });
  expect(scale).toBeLessThan(0.78);
  expect(scale).toBeGreaterThan(0.55);
  expect(rate).toBeGreaterThan(57);
  expect(falls).toBeLessThan(12);
  // nobody sees it change
  expect(jump).toBeLessThan(0.19);
});

test('it gets sharp again after something heavy is over', () => {
  const { scale } = plays(60, (s, t) => (t > 10_000 && t < 20_000 ? 34 : 13) * s * s);
  expect(scale).toBe(1);
});

test('a page that is late itself does not make the picture any less sharp', () => {
  const { scale, falls, rate } = plays(60, (s) => 6 * s * s, {
    scale: 1,
    own: (t) => (Math.floor(t / 100) % 3 ? 5 : 20),
  });
  expect(scale).toBe(1);
  expect(falls).toBe(0);
  expect(rate).toBeLessThan(60);
});

test('nor does it try for twice as many for long, if it cannot keep up with that itself', () => {
  const { rate, scale } = plays(120, (s) => 4 * s * s, { own: () => 9.5 });
  expect(rate).toBeCloseTo(60, 0);
  expect(scale).toBe(1);
});

test('a phone that cannot is given the softest there is', () => {
  expect(plays(60, () => 60).scale).toBe(LEAST);
});

/** Too much for a hundred and twenty a second for some seconds, and not for sixty. */
const heavy = (_: number, t: number): number => (t > 9000 && t < 14_000 ? 13 : 5);

test.each([
  ['auto', false],
  [120, false],
  [120, true],
] as const)(
  'there are half as many as soon as there is no time for all of them, %s, by hand %s',
  (speed, fixed) => {
    const { seen } = plays(120, heavy, { speed, fixed, scale: 1, seconds: 30 });
    const falls = first(seen, 9000, ({ rate }) => rate < 100);
    expect(falls).toBeLessThan(150);
    // even ones, but for a moment every now and then in which all of them are tried again
    const l = seen.filter(({ t }) => t > 9150 && t < 14_000);
    expect(l.filter(({ rate }) => rate > 100).length).toBeLessThan(l.length / 8);
    // and all of them again soon after
    expect(first(seen, 14_000, ({ rate }) => rate > 100)).toBeLessThan(6100);
    expect(seen.at(-1)!.rate).toBe(120);
  },
);

test('all of them are tried again ever less often where there is never time for them', () => {
  const { seen } = plays(120, () => 13, { scale: 1, seconds: 240 });
  const tries = seen.filter(({ rate }, i) => i && rate > 100 && seen[i - 1]!.rate < 100);
  expect(tries.length).toBeGreaterThan(2);
  expect(tries.length).toBeLessThan(9);
  const [a, b] = tries.slice(-2);
  expect(b!.t - a!.t).toBeGreaterThan(40_000);
});

test('what can wait is less while even half as many are late, and all of it again after that', () => {
  const { seen } = plays(60, (_, t) => (t > 9000 && t < 9400 ? 24 : 12), { scale: 1, seconds: 15 });
  expect(Math.min(...seen.filter(({ t }) => t < 9000).map(({ spare }) => spare))).toBe(1);
  expect(first(seen, 9000, ({ spare }) => spare < 0.5)).toBeLessThan(150);
  expect(Math.min(...seen.map(({ spare }) => spare))).toBeGreaterThanOrEqual(0.25);
  expect(first(seen, 9400, ({ spare }) => spare > 0.85)).toBeLessThan(1500);
});

test('a visit begins with as many as the last one ended with, unless there are to be sixty', () => {
  const from = (speed: Speed, all: boolean): number => {
    const pace = new Pace(1, speed);
    // a screen that shows a hundred and twenty
    for (let i = 0; i < 100; i++) pace.due((i * 1000) / 120);
    pace.all = all;
    return pace.rate;
  };
  expect([from('auto', true), from('auto', false), from(60, true)]).toEqual([120, 60, 60]);
  expect(plays(120, (s) => 5 * s * s).pace.all).toBe(true);
  expect(plays(120, (s) => 5 + 10 * s * s).pace.all).toBe(false);
});

test('a driver who asks for as many as there are gets them, at the price of sharpness', () => {
  const { scale, rate } = plays(120, (s) => 13 * s * s, { speed: 120, seconds: 90 });
  expect(rate).toBeGreaterThan(116);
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

test('too slow for even a steady sixty on a fast screen, it is drawn less sharp until it is one', () => {
  const { scale, rate, falls } = plays(120, (s) => 20 * s * s, { scale: 1, seconds: 90 });
  expect(rate).toBeGreaterThan(58);
  expect(scale).toBeLessThan(0.95);
  expect(falls).toBeLessThan(9);
});

test('while it rests a fast screen gets sixty a second or thirty, and all of them again right after', () => {
  const { pace } = plays(120, (s) => 5 * s * s);
  const drawn = (from: number): number => {
    let n = 0;
    for (let i = 1; i <= 240; i++) if (pace.due(from + (i * 1000) / 120)) n++;
    return n;
  };
  pace.rests = true;
  expect(Math.abs(drawn(60_000) - 120)).toBeLessThan(3);
  // and half of those while nobody touches it
  pace.dozes = true;
  expect(Math.abs(drawn(62_000) - 60)).toBeLessThan(3);
  pace.rests = false;
  expect(drawn(64_000)).toBe(240);
});
