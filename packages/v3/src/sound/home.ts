import type { Bricks } from './taps';

/**
 * The tune one is welcomed home with. The more one brings at one go, the more of it there is to hear: a
 * little leaves it hanging in the air, a good load has it come home as well, and after the greatest of
 * all the dog at the wheel howls along. So one hears what a load was worth, and wants the rest of it.
 */

/** Seconds a step of it: eight of them are a line. */
const STEP = 0.105;
/** Line by line: at which step, how many half steps over the C above the middle one, for how many steps. */
const TUNE = [
  [
    [0, 0, 1],
    [1, 4, 1],
    [2, 7, 1],
    [3, 9, 2],
    [5, 7, 3],
  ],
  [
    [8, 9, 1],
    [9, 7, 1],
    [10, 4, 1],
    [11, 2, 2],
    [13, 0, 3],
  ],
  [
    [16, 4, 1],
    [17, 7, 1],
    [18, 12, 1],
    [19, 14, 2],
    [21, 16, 3],
  ],
] as const;
/** What is under that, an octave down: at which step, and which half step. */
const UNDER = [
  [
    [0, 0],
    [3, 5],
    [5, 0],
  ],
  [
    [8, 5],
    [11, 7],
    [13, 0],
  ],
  [
    [16, 0],
    [19, 7],
    [21, 9],
  ],
] as const;
/** The chord at the end of it all: at which step, for how many, how soon one note comes after the other. */
const LAST = { at: 24, long: 11, after: 0.32, notes: [0, 4, 7, 12, 16, 19] } as const;
/** From so many blocks on it is the first line, two of them, all three, and the chord as well. */
const FROM = [60, 150, 380, 750] as const;
/** What is less than that has the first notes of it. */
const FIRST = 3;

/** When the dog joins in, in seconds, and for how long; how high it goes and how wide its mouth is open,
 * from the first moment of that to the last. */
export const HOWLS = {
  lines: FROM.length,
  at: LAST.at * STEP + 0.12,
  lasts: 1.25,
  pitch: [
    [0, 282],
    [0.18, 525],
    [0.66, 494],
    [1, 314],
  ],
  mouth: [
    [0, 520],
    [0.2, 1250],
    [0.7, 980],
    [1, 460],
  ],
} as const;

/** How much of it so many blocks are worth: 0 for its first notes alone, one more for each line, and one
 * for the chord. */
export const linesOf = (blocks: number): number => FROM.filter((n) => blocks >= n).length;

const hertz = (half: number): number => 523.25 * 2 ** (half / 12);

/** So much of it, all at once, and for how many seconds that is. It is played on wood, as what is brought
 * is made of. */
export function welcomes({ tone, puff }: Bricks, lines: number, v: number): number {
  const strikes = (half: number, at: number, long: number, loud: number): void => {
    const f = hertz(half);
    tone(f, 0.16 + long * 0.13, 0.5 * loud, 'triangle', 1, at);
    // a bar of wood rings four times as high as well, for a moment
    tone(f * 4, 0.05, 0.14 * loud, 'sine', 1, at);
    tone(f, 0.05 + long * STEP * 0.8, 0.075 * loud, 'square', 1, at);
    puff(0.018, f * 3.2, 1.8, 0.8 * loud, 'bandpass', 1, at);
  };
  const under = (half: number, at: number, long: number, loud: number): void =>
    tone(hertz(half - 12), long, loud * v, 'triangle', 1, at);
  if (!lines) {
    for (const [at, half, long] of TUNE[0].slice(0, FIRST)) strikes(half, at * STEP, long, v);
    return FIRST * STEP;
  }
  TUNE.slice(0, lines).forEach((line, i) => {
    for (const [at, half, long] of line) strikes(half, at * STEP, long, v);
    for (const [at, half] of UNDER[i]!) under(half, at * STEP, 0.34, 0.3);
  });
  if (lines <= TUNE.length) return lines * 8 * STEP;
  const { at, long, after, notes } = LAST;
  notes.forEach((half, i) => strikes(half, (at + i * after) * STEP, long, 0.62 * v));
  under(0, at * STEP, 1.1, 0.4);
  puff(0.9, 6400, 0.8, 0.22 * v, 'highpass', 0.8, at * STEP);
  return at * STEP + HOWLS.lasts;
}
