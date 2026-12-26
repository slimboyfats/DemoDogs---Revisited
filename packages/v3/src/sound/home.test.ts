import { expect, test } from 'vitest';
import { linesOf, welcomes } from './home';

/** What it strikes for a load of so many blocks: when, and how high. */
function plays(blocks: number): { at: number; f: number }[] {
  const notes: { at: number; f: number }[] = [];
  const bricks = {
    tone: (f: number, long: number, v: number, type = 'sine', bend = 1, at = 0): void => {
      for (const n of [f, long, v, bend, at]) expect(Number.isFinite(n)).toBe(true);
      if (type === 'square') notes.push({ at, f });
    },
    puff: (): void => undefined,
  };
  const long = welcomes(bricks, linesOf(blocks), 1);
  expect(long).toBeGreaterThanOrEqual(Math.max(...notes.map((n) => n.at)));
  // the way home is not a concert
  expect(long).toBeLessThan(4);
  return notes;
}

test('the more one brings home the more of the tune there is, and it begins the same each time', () => {
  const all = [5, 60, 200, 500, 1200].map(plays);
  for (let i = 1; i < all.length; i++) {
    const [less, more] = [all[i - 1]!, all[i]!];
    expect(more.length).toBeGreaterThan(less.length);
    expect(more.slice(0, less.length)).toEqual(less);
  }
  // nothing but the greatest load of all has all of it
  expect(plays(5000)).toEqual(all[4]);
});

test('all of it is in one key', () => {
  const steps = plays(1200).map((n) => Math.round(12 * Math.log2(n.f / 523.25)));
  // five notes of an octave, that go with whatever else is played
  for (const s of steps) expect([0, 2, 4, 7, 9]).toContain(((s % 12) + 12) % 12);
});
