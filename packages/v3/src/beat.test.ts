import { expect, it } from 'vitest';
import { Beat } from './beat';
import { STEP } from './game/game';

/** How far what is shown has got with each picture, in milliseconds, if so many go by between two. */
function shown(
  gaps: readonly number[],
  period: number,
  takes = (n: number): number => n,
): number[] {
  const beat = new Beat();
  let steps = 0;
  return gaps.map((ms) => {
    const n = takes(beat.due(ms, period, 8));
    steps += n;
    beat.took(n);
    return (steps - beat.ahead) * STEP * 1000;
  });
}
const each = (at: readonly number[]): number[] => at.slice(1).map((t, i) => t - at[i]!);

it('shows as much time with each picture as goes by, on every screen', () => {
  for (const hz of [60, 75, 90, 120, 144, 165]) {
    const ms = 1000 / hz;
    for (const by of each(shown(Array<number>(400).fill(ms), ms))) expect(by).toBeCloseTo(ms, 3);
  }
});

it('takes whole steps as they are where a picture has some', () => {
  for (const hz of [60, 59.94, 120, 119.88]) {
    const beat = new Beat();
    for (let i = 0; i < 2000; i++) {
      const n = beat.due(1000 / hz, 1000 / hz, 8);
      beat.took(n);
      expect(n).toBe(Math.round(120 / hz));
      expect(beat.ahead).toBe(0);
    }
  }
});

it('does not mind that a screen says its time in whole milliseconds', () => {
  const ms = 1000 / 90;
  const gaps = Array.from(
    { length: 3000 },
    (_, i) => Math.round((i + 1) * ms) - Math.round(i * ms),
  );
  const at = shown(gaps, ms);
  for (const by of each(at)) expect(Math.abs(by - ms)).toBeLessThan(0.3);
  expect(Math.abs(at.at(-1)! - 3000 * ms)).toBeLessThan(12);
});

it('makes up for a picture that came late at once, but not for a page that was away', () => {
  const ms = 1000 / 90;
  const at = shown([ms, ms, 3 * ms, ms, ms], ms);
  expect(at[2]! - at[1]!).toBeCloseTo(3 * ms, 3);
  expect(shown([ms, 5000, ms], ms)[1]).toBeLessThan(90);
});

it('hops nowhere where others say now and then that it goes a step further, or one less', () => {
  let i = 0;
  const ms = 1000 / 120;
  const at = shown(Array<number>(600).fill(ms), ms, (n) => n + (++i % 60 ? 0 : i % 120 ? 1 : -1));
  for (const by of each(at)) expect(Math.abs(by - ms)).toBeLessThan(ms * 0.07);
});
