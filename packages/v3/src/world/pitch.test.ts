import { describe, expect, it } from 'vitest';
import { FRAME } from '../models/screens';
import { Box } from './box';
import { Layout } from './layout';
import { ARENA_NAMES, worldOf } from './worlds';

describe.each(ARENA_NAMES)('the big screens of %s', (name) => {
  const { laid } = new Layout(name);
  const screens = laid.screens ?? [];

  it('are one over each home and one on each long side, alike for both sides', () => {
    expect(screens.map((s) => s.shows).sort()).toEqual([0, 1, 2, 2]);
    for (const s of screens) {
      const shows = [1, 0, 2][s.shows];
      const other = screens.find((o) => Math.hypot(o.x + s.x, o.y + s.y) < 1 && o.shows === shows);
      expect(other).toBeDefined();
      expect(Math.cos(other!.a - s.a)).toBeCloseTo(-1);
    }
  });

  it('stand behind the boards with nothing and nobody before them', () => {
    const { inside } = worldOf(name).arena!;
    for (const { x, y, a } of screens) {
      expect(inside(x, y)).toBeLessThan(0);
      const box = new Box(x, y, a, FRAME.long / 2, FRAME.deep);
      const near = (l: readonly { readonly x: number; readonly y: number }[]): number =>
        l.filter((o) => box.off(o.x, o.y) < 8).length;
      expect(near(laid.spots)).toBe(0);
      expect(near(laid.crowd)).toBe(0);
    }
  });
});
