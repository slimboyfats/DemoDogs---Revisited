import { expect, test } from 'vitest';
import { MAKES } from '../game/garage';
import { ofSort, PRIZES } from '../game/prizes';
import { portrayed, type Sitter } from './portraits';

const [W, H] = [62, 48];
/** Which of its points there is something on, one after another. */
const seen = (who: Sitter): boolean[] => {
  const dots = portrayed(who, W, H, 2);
  return Array.from({ length: W * H }, (_, i) => dots[i * 4 + 3]! > 0);
};

test('there is a picture of all there is to win, that fills its room and goes to no edge of it', () => {
  for (const of of PRIZES) {
    const on = seen({ of, make: 'bruiser' });
    const all = on.flatMap((is, i) => (is ? [[i % W, Math.floor(i / W)] as const] : []));
    expect(all.length / on.length).toBeGreaterThan(0.18);
    const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
    const [wide, high] = [xs, ys].map((l) => Math.max(...l) - Math.min(...l) + 1);
    expect(Math.max(wide! / W, high! / H)).toBeGreaterThan(0.9);
    expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(0);
    expect(on.slice(0, W).some(Boolean) && on.slice(-W).some(Boolean) && wide === W).toBe(false);
  }
});

test('a coat of paint is one on what one drives', () => {
  const print = (who: Sitter): number =>
    portrayed(who, W, H, 2).reduce((n, v) => (Math.imul(n, 31) + v) | 0, 7);
  for (const make of MAKES) {
    const all = [null, ...ofSort('paint')].map((of) => print({ of, make }));
    expect(new Set(all).size).toBe(all.length);
  }
  const [of] = ofSort('paint');
  const own = MAKES.map((make) => print({ of: of!, make }));
  // the first two are the same car
  expect(new Set(own).size).toBeGreaterThanOrEqual(MAKES.length - 1);
});
